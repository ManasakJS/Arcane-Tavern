import { getDatabase, get, onDisconnect, onValue, ref, remove, runTransaction, set, type DatabaseReference } from 'firebase/database';
import { getFirebaseAuth } from '../auth/firebaseClient';
import { RoomManager } from '../../server/roomManager';
import type { ClientMessage, ServerMessage } from '../../server/protocol';

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const invitePattern = /^[A-HJ-NP-Z2-9]{12}$/;
const publicMessages = new Set(['HELLO', 'ROOM_JOIN', 'ACTION', 'QUERY_PLAY_OPTIONS', 'PING', 'EMOTE', 'REMATCH_REQUEST', 'LEAVE_MATCH']);
const signalingTimeout = 8_000;
const inviteDuration = 10 * 60_000;
type Room = { owner: string; offer: string; createdAt: number; answer?: { uid: string; sdp: string } };
type Join = Extract<ClientMessage, { type: 'ROOM_JOIN' }>;
type Create = Extract<ClientMessage, { type: 'ROOM_CREATE' }>;

export function newInvite(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), b => alphabet[b & 31]).join('');
}

function encodedSize(s: string): number {
  return new TextEncoder().encode(s).byteLength;
}

export function peerMessage(raw: string, internalCode: string, joined: boolean): ClientMessage | null {
  if (raw.length > 32768 || encodedSize(raw) > 32768) return null;
  try {
    const msg = JSON.parse(raw) as ClientMessage;
    if (!msg || !publicMessages.has(msg.type)) return null;
    if (!joined && msg.type !== 'HELLO' && msg.type !== 'ROOM_JOIN' && msg.type !== 'PING') return null;
    if (msg.type === 'HELLO') return { type: 'HELLO', displayName: msg.displayName };
    if (msg.type === 'ROOM_JOIN') {
      return joined ? null : { type: 'ROOM_JOIN', roomCode: internalCode, displayName: msg.displayName, deck: msg.deck };
    }
    return msg;
  } catch { return null; }
}

function withDeadline<T>(work: Promise<T>, ms = signalingTimeout): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('หมดเวลาเชื่อมต่อ ลองใหม่อีกครั้ง')), ms);
    work.then(value => { clearTimeout(timer); resolve(value); }, err => { clearTimeout(timer); reject(err); });
  });
}

async function gather(pc: RTCPeerConnection, desc: RTCSessionDescriptionInit): Promise<string> {
  await pc.setLocalDescription(desc);
  if (pc.iceGatheringState !== 'complete') {
    await new Promise<void>(resolve => {
      const done = () => {
        clearTimeout(timer);
        pc.removeEventListener('icegatheringstatechange', changed);
        resolve();
      };
      const changed = () => { if (pc.iceGatheringState === 'complete') done(); };
      const timer = setTimeout(done, 6_000);
      pc.addEventListener('icegatheringstatechange', changed);
      changed();
    });
  }
  const sdp = pc.localDescription?.sdp;
  if (!sdp || sdp.length > 16000 || !sdp.includes('a=candidate:')) throw new Error('หาเส้นทางเชื่อมต่อไม่ได้');
  return sdp;
}

function firebaseSignal() {
  const auth = getFirebaseAuth();
  const uid = auth?.currentUser?.uid;
  if (!auth || !uid) throw new Error('เข้าสู่ระบบ Firebase ก่อนสร้างหรือเข้าห้อง');
  const databaseUrl = import.meta.env.VITE_FIREBASE_DATABASE_URL;
  if (!databaseUrl) throw new Error('ยังไม่ได้ตั้งค่า Realtime Database สำหรับห้องเพื่อน');
  return { uid, db: getDatabase(auth.app, databaseUrl) };
}

export function attachPeer(socket: WebSocket): void {
  const manager = new RoomManager({ requireAuthForStats: true });
  let invite: string | null = null;
  let pendingCreate: ((m: ServerMessage) => void) | null = null;
  let mode: 'local' | 'host' | 'guest' = 'local';
  let generation = 0;
  let remoteId: string | null = null;
  let pc: RTCPeerConnection | null = null;
  let channel: RTCDataChannel | null = null;
  let published: DatabaseReference | null = null;
  let unsubscribe: (() => void) | null = null;
  let roomTimer: ReturnType<typeof setTimeout> | null = null;
  let displayName = 'Guest';

  const deliver = (m: ServerMessage) => {
    if (socket.readyState !== 1 || m.type === 'PVP_REWARD' || m.type === 'MIDAS_PVP_GOLD') return;
    if (m.type === 'ROOM_CREATED' && pendingCreate) { pendingCreate(m); return; }
    if (m.type === 'ERROR' && pendingCreate) { pendingCreate(m); return; }
    if (m.type === 'MATCH_START' && invite) m = { ...m, roomCode: invite };
    socket.onmessage?.(new MessageEvent('message', { data: JSON.stringify(m) }));
  };
  const fail = (err: unknown) => deliver({ type: 'ERROR', code: 'ROOM_NOT_FOUND',
    message: err instanceof Error && !err.message.includes('PERMISSION_DENIED') ? err.message : 'เชื่อมต่อห้องไม่ได้ กรุณาลองใหม่' });
  const clearInvite = () => {
    unsubscribe?.(); unsubscribe = null;
    if (roomTimer) clearTimeout(roomTimer);
    roomTimer = null;
    const record = published; published = null;
    if (record) void remove(record).catch(() => {});
  };
  const stopPeer = () => {
    generation++;
    clearInvite();
    const oldChannel = channel; channel = null;
    const oldPc = pc; pc = null;
    oldChannel?.close();
    oldPc?.close();
    if (remoteId) { manager.unregisterConnection(remoteId); remoteId = null; }
    invite = null;
    mode = 'local';
  };
  const managerSend = (id: string, msg: ClientMessage) => manager.handleMessage(id, JSON.stringify(msg));
  let localId = '';
  const makePeer = () => {
    const c = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
    const dc = c.createDataChannel('arcane', { negotiated: true, id: 0, ordered: true });
    pc = c; channel = dc;
    c.onconnectionstatechange = () => {
      if (pc === c && c.connectionState === 'failed') dc.close();
    };
    return { c, dc };
  };

  function openHostLink(dc: RTCDataChannel, internalCode: string) {
    let joined = false;
    remoteId = manager.registerConnection({
      send(raw) {
        const msg = JSON.parse(raw) as ServerMessage;
        if (dc.readyState !== 'open' || msg.type === 'PVP_REWARD' || msg.type === 'MIDAS_PVP_GOLD') return;
        dc.send(msg.type === 'MATCH_START' ? JSON.stringify({ ...msg, roomCode: invite }) : raw);
        if (msg.type === 'MATCH_START') { joined = true; clearInvite(); }
      },
      close() { dc.close(); },
    });
    dc.onmessage = e => {
      if (typeof e.data !== 'string' || !remoteId) return;
      const m = peerMessage(e.data, internalCode, joined);
      if (m) {
        try { managerSend(remoteId, m); }
        catch { dc.close(); }
      }
    };
    dc.onclose = () => {
      if (channel !== dc) return;
      if (remoteId) { manager.unregisterConnection(remoteId); remoteId = null; }
      if (!joined) { stopPeer(); fail(new Error('ผู้เข้าห้องเชื่อมต่อไม่สำเร็จ กรุณาสร้างห้องใหม่')); }
    };
  }

  async function host(msg: Create) {
    stopPeer();
    const { uid, db } = firebaseSignal();
    const current = generation;
    const { c, dc } = makePeer();
    const offer = await gather(c, await c.createOffer());
    if (current !== generation) return;
    const created = await new Promise<ServerMessage>(resolve => {
      pendingCreate = resolve;
      managerSend(localId, msg);
      pendingCreate = null;
    });
    if (created.type !== 'ROOM_CREATED') { stopPeer(); deliver(created); return; }
    const code = newInvite();
    const roomRef = ref(db, 'sparkRooms/' + code);
    invite = code; mode = 'host';
    dc.onopen = () => { if (channel === dc) openHostLink(dc, created.roomCode); };
    await withDeadline(set(roomRef, { owner: uid, offer, createdAt: Date.now() } satisfies Room));
    if (current !== generation) { void remove(roomRef).catch(() => {}); return; }
    published = roomRef;
    void onDisconnect(roomRef).remove().catch(() => {});
    let applied = false;
    unsubscribe = onValue(ref(db, 'sparkRooms/' + code + '/answer'), snap => {
      const answer = snap.val() as Room['answer'];
      if (applied || !answer || answer.uid === uid || typeof answer.sdp !== 'string') return;
      applied = true;
      void c.setRemoteDescription({ type: 'answer', sdp: answer.sdp }).catch(() => {
        if (current === generation) { stopPeer(); fail(new Error('ข้อมูลเชื่อมต่อจากเพื่อนไม่ถูกต้อง')); }
      });
    }, () => { if (current === generation) { stopPeer(); fail(new Error('อ่านข้อมูลห้องไม่ได้')); } });
    roomTimer = setTimeout(() => {
      if (current === generation) { stopPeer(); fail(new Error('รหัสห้องหมดอายุ กรุณาสร้างห้องใหม่')); }
    }, inviteDuration);
    deliver({ ...created, roomCode: code });
  }

  async function join(msg: Join) {
    stopPeer();
    const code = msg.roomCode;
    if (!invitePattern.test(code)) throw new Error('กรอกรหัสห้อง 12 ตัวให้ถูกต้อง');
    const { uid, db } = firebaseSignal();
    const current = generation;
    const root = 'sparkRooms/' + code;
    const room = (await withDeadline(get(ref(db, root)))).val() as Room | null;
    if (current !== generation) return;
    if (!room || Date.now() - room.createdAt > inviteDuration || typeof room.offer !== 'string') throw new Error('ไม่พบห้องหรือรหัสหมดอายุ');
    if (room.owner === uid) throw new Error('ใช้บัญชีคนละบัญชีกับเจ้าของห้อง');
    if (room.answer) throw new Error('ห้องเต็มแล้ว');
    const { c, dc } = makePeer();
    mode = 'guest'; invite = code;
    dc.onmessage = e => {
      if (typeof e.data !== 'string' || e.data.length > 1_500_000) return;
      try {
        const response = JSON.parse(e.data) as ServerMessage;
        if (response?.type === 'MATCH_START' && roomTimer) { clearTimeout(roomTimer); roomTimer = null; }
        deliver(response);
      } catch { /* ignore malformed data */ }
    };
    dc.onopen = () => {
      if (channel !== dc) return;
      dc.send(JSON.stringify({ type: 'HELLO', displayName }));
      dc.send(JSON.stringify(msg));
    };
    dc.onclose = () => {
      if (channel !== dc) return;
      const duringMatch = roomTimer === null;
      stopPeer();
      if (duringMatch) deliver({ type: 'MATCH_CLOSED', reason: 'เจ้าของห้องตัดการเชื่อมต่อ' });
      else fail(new Error('เชื่อมต่อกับเจ้าของห้องไม่ได้'));
    };
    await c.setRemoteDescription({ type: 'offer', sdp: room.offer });
    const sdp = await gather(c, await c.createAnswer());
    if (current !== generation) return;
    roomTimer = setTimeout(() => {
      if (current === generation) { stopPeer(); fail(new Error('เชื่อมต่อโดยตรงไม่ได้ ลองเปลี่ยนเครือข่ายแล้วเข้าห้องใหม่')); }
    }, 25_000);
    const answer = await withDeadline(runTransaction(ref(db, root + '/answer'),
      previous => previous === null ? { uid, sdp } : undefined, { applyLocally: false }));
    if (current === generation && !answer.committed) throw new Error('ห้องเต็มแล้ว');
  }

  Object.assign(socket, {
    readyState: 1,
    send(raw: string) {
      const msg = JSON.parse(raw) as ClientMessage;
      if (msg.type === 'HELLO') {
        displayName = msg.displayName;
        managerSend(localId, { type: 'HELLO', displayName });
        return;
      }
      if (msg.type === 'ROOM_CREATE' || msg.type === 'ROOM_JOIN') {
        const task = msg.type === 'ROOM_CREATE' ? host(msg) : join(msg);
        const active = generation;
        void task.catch(err => { if (active === generation) { managerSend(localId, { type: 'LEAVE_MATCH' }); stopPeer(); fail(err); } });
        return;
      }
      if (msg.type === 'RECONNECT' || msg.type === 'QUEUE_JOIN') return;
      if (mode === 'guest') {
        if (channel?.readyState === 'open') channel.send(raw);
        if (msg.type === 'LEAVE_MATCH') stopPeer();
      } else {
        managerSend(localId, msg);
        if ((msg.type === 'LEAVE_MATCH' || msg.type === 'QUEUE_LEAVE') && mode === 'host') stopPeer();
      }
    },
    close() {
      Object.assign(socket, { readyState: 3 });
      stopPeer();
      manager.dispose();
      socket.onclose?.(new CloseEvent('close'));
    },
  });
  localId = manager.registerConnection({ send: raw => deliver(JSON.parse(raw) as ServerMessage) });
  socket.onopen?.(new Event('open'));
}
