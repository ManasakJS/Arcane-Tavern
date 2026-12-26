import type { PlayerId } from '@/engine';
import type { VfxPreset } from './types';

export type CutsceneExitTransition = 'ember-bloom' | 'frost-bloom' | 'fade';

export interface CardCutsceneDef {
  readonly cardId: string;
  /** Primary video asset path under `public/` (e.g. `/vfx/cutscenes/gbr-v2-red-126.mp4`). */
  readonly videoUrl: string;
  /** Optional secondary format fallback (e.g. `.webm`). */
  readonly fallbackVideoUrl?: string;
  readonly titleTh: string;
  readonly titleEn: string;
  readonly subtitle: string;
  /** Hex accent color for ember/aura glow & title underline. */
  readonly accentColor: string;
  /** Normalized playback fraction (0..1) fallback when `titleRevealSec` is not set. */
  readonly titleRevealAt: number;
  /** Exact timestamp (seconds) to reveal the cinematic title card (overrides `titleRevealAt`). */
  readonly titleRevealSec?: number;
  /** Optional start trim in seconds to skip static opening frames. */
  readonly trimStartSec?: number;
  /** Optional end trim in seconds to exit right after the climax beat into board ETB impact. */
  readonly trimEndSec?: number;
  /** Optional subtle playback speed multiplier (e.g. 1.06 for tighter TCG pacing). */
  readonly playbackRate?: number;
  /** Optional climax timestamp (seconds) that triggers impact rumble + radial flash. */
  readonly climaxBeatSec?: number;
  /** Exit transition style into the 3D arena. */
  readonly exitTransition: CutsceneExitTransition;
  /** Hard safety watchdog timeout (ms) so a stalled media load can never freeze gameplay. */
  readonly maxDurationMs: number;
  /** Cross-fade duration (ms) when transitioning back to the 3D arena for ETB impact. */
  readonly fadeOutMs: number;
}

export interface CardCutsceneRequest {
  readonly id: number;
  readonly def: CardCutsceneDef;
  readonly playerId: PlayerId;
  readonly instanceId: string;
}

export type CardCutsceneStatus = 'completed' | 'skipped' | 'fallback';

export interface CardCutsceneResult {
  readonly status: CardCutsceneStatus;
}

/**
 * Central registry of Legendary video cutscenes.
 * Drop a video file into `public/vfx/cutscenes/<cardId>.mp4` and register it here.
 * If the video file is missing or fails to load, gameplay automatically falls back to the 2D intro.
 */
const PUBLIC_BASE = (import.meta.env?.BASE_URL ?? '/').replace(/\/?$/, '/');

export function resolvePublicVfxUrl(relativePath: string): string {
  return `${PUBLIC_BASE}${relativePath.replace(/^\/+/, '')}`;
}

// Each Grok creature has independently choreographed source footage and title.
const GROK_CREATURES = {
  'gbr-v2-red-124': { titleTh: 'วัลคาเรียน เตาหลอมนิรันดร์', titleEn: 'VALKARIAN, ETERNAL FURNACE', accentColor: '#ff9b36', titleRevealSec: 1.2, climaxBeatSec: 3.42 },
  'gbr-v2-red-125': { titleTh: 'อัซราธ จักรพรรดิแห่งเถ้าถ่าน', titleEn: 'AZRATH, EMPEROR OF ASH', accentColor: '#ef6040', titleRevealSec: 1.1, climaxBeatSec: 2.46 },
  'gbr-v2-red-126': { titleTh: 'กอร์วาธ ผู้ทำลายล้างโลก', titleEn: 'GORVATH, WORLD DESTROYER', accentColor: '#ff5a2a', titleRevealSec: 1.2, climaxBeatSec: 3.05 },
  'dec11-blue-035': { titleTh: 'มหาจอมเวทอาร์เคน', titleEn: 'GRAND ARCANE ARCHMAGE', accentColor: '#8db7ff', titleRevealSec: 1.18, climaxBeatSec: 3.13 },
  'dec11-blue-038': { titleTh: 'เลวีอาธานแห่งท้องทะเล', titleEn: 'LEVIATHAN OF THE SEAS', accentColor: '#38d5c8', titleRevealSec: 1.08, climaxBeatSec: 2.45 },
  'dec11-blue-042': { titleTh: 'เมธิดาคลื่นหิมะ', titleEn: 'MERIDA OF THE SNOW TIDE', accentColor: '#b9edff', titleRevealSec: 1.1, climaxBeatSec: 2.52 },
  'dec11-blue-065': { titleTh: 'ยักษ์ภูเขาน้ำแข็ง', titleEn: 'GIANT ICE MOUNTAIN', accentColor: '#91d9ff', titleRevealSec: 1.12, climaxBeatSec: 3.05 },
  'gbr-v2-blue-151': { titleTh: 'ซิงหลิง มหาจอมยุทธ์หญิงผู้ใช้ดาบเหมันต์วารี', titleEn: 'XINGLING, MASTER OF FROSTWATER SWORDS', accentColor: '#38bdf8', titleRevealSec: 1.17, climaxBeatSec: 2.5 },
  'gbr-v2-blue-154': { titleTh: 'ดาบวารีเหมันต์', titleEn: 'FROSTWATER SWORD', accentColor: '#83ddff', titleRevealSec: 1.0, climaxBeatSec: 3.42 },
  'dec12-gray-026': { titleTh: 'มหาจอมเวทเหนือกาลเวลาอิลอนไทม์', titleEn: 'ILONTIME, ARCHMAGE BEYOND TIME', accentColor: '#aec4e0', titleRevealSec: 1.1, climaxBeatSec: 2.72 },
  'dec12-gray-031': { titleTh: 'มังกรเหนือกาลเวลาโครนอส', titleEn: 'CHRONOS, DRAGON BEYOND TIME', accentColor: '#b4bfd4', titleRevealSec: 1.15, climaxBeatSec: 3.04 },
  'dec12-gray-058': { titleTh: 'เจ้าสาว AFK', titleEn: 'AFK BRIDE', accentColor: '#d7d5e2', titleRevealSec: 1.22, climaxBeatSec: 3.08 },
  'dec13-time-007': { titleTh: 'มังกรโบราณผู้หลับใหล', titleEn: 'ANCIENT SLEEPING DRAGON', accentColor: '#b6cfed', titleRevealSec: 1.05, climaxBeatSec: 3.5 },
  'dec13-time-007-awaken': { titleTh: 'มังกรโบราณตื่นขึ้น', titleEn: 'THE ANCIENT DRAGON AWAKENS', accentColor: '#c6e0ff', titleRevealSec: 1.6, climaxBeatSec: 3.45 },
  'glo-grn-014': { titleTh: 'ไฮดรา', titleEn: 'HYDRA', accentColor: '#8de6a5', titleRevealSec: 1.1, climaxBeatSec: 3.1 },
  'dec11-grn-king-hedgehog': { titleTh: 'ราชาเม่น', titleEn: 'KING HEDGEHOG', accentColor: '#e2c86d', titleRevealSec: 1.18, climaxBeatSec: 2.8 },
  'dec13-green-001': { titleTh: 'เต่ายักษ์สันโลก', titleEn: 'WORLDSPINE COLOSSUS TURTLE', accentColor: '#b7d88a', titleRevealSec: 1.1, climaxBeatSec: 3.3 },
  'dec13-green-015': { titleTh: 'เอลฟ์ร่างจุติราชินีไฮดร้า', titleEn: 'HYDRA QUEEN INCARNATE', accentColor: '#a3e6ac', titleRevealSec: 1.2, climaxBeatSec: 3.04 },
  'dec13-green-016': { titleTh: 'เอลฟ์โดนสิ่งสู่', titleEn: 'POSSESSED ELF', accentColor: '#a5d5b1', titleRevealSec: 1.1, climaxBeatSec: 3.35 },
  "core-white-v2-146": { titleTh: "ออเรเลีย มารดาแห่งวิหารศักดิ์สิทธิ์", titleEn: "AURELIA, MOTHER OF THE SACRED CATHEDRAL", accentColor: "#f6e8bc", titleRevealSec: 1.10, climaxBeatSec: 2.90 },
  "core-white-v2-152": { titleTh: "อัสราเอล ผู้ตัดสินสุดท้ายแห่งวิหารศักดิ์สิทธิ์", titleEn: "ASRAEL, FINAL ARBITER OF THE SACRED CATHEDRAL", accentColor: "#f4d480", titleRevealSec: 1.15, climaxBeatSec: 3.05 },
  "dec11-white-044": { titleTh: "โดมแก้วแห่งวิหารศักดิ์สิทธิ์", titleEn: "GLASS DOME OF THE CATHEDRAL", accentColor: "#d2a9fc", titleRevealSec: 1.20, climaxBeatSec: 3.20 },
  "dec11-white-051": { titleTh: "มหาเทวทูตออเรเลีย แห่งวิหารศักดิ์สิทธิ์", titleEn: "AURELIA, ARCHANGEL OF THE CATHEDRAL", accentColor: "#e0b3e7", titleRevealSec: 1.10, climaxBeatSec: 3.35 },
  "dec11-white-053": { titleTh: "เรมีเอลมหาเทวทูตแห่งอีเดน", titleEn: "REMIEL, ARCHANGEL OF EDEN", accentColor: "#e7e2ff", titleRevealSec: 1.15, climaxBeatSec: 2.90 },
  "dec11-white-055": { titleTh: "อาเรล ผู้พิทักษ์คำปฏิญาณ", titleEn: "AREL, GUARDIAN OF THE OATH", accentColor: "#ead8b5", titleRevealSec: 1.20, climaxBeatSec: 3.05 },
  "dec13-eden-025": { titleTh: "เมนูเต้าหู้ตุ๋นโลหิตมังกร", titleEn: "DRAGONBLOOD-BRAISED TOFU", accentColor: "#e76d59", titleRevealSec: 1.10, climaxBeatSec: 3.20 },
  "dec13-eden-026": { titleTh: "เมนูเต้าหู้ทองคำทรงเครื่อง", titleEn: "GOLDEN TOFU SUPREME", accentColor: "#f5dc81", titleRevealSec: 1.15, climaxBeatSec: 3.35 },
  "dec13-eden-027": { titleTh: "เมนูเต้าหู้เห็ดทรัฟเฟิล", titleEn: "TRUFFLE TOFU", accentColor: "#b8d3a5", titleRevealSec: 1.20, climaxBeatSec: 2.90 },
  "dec13-eden-028": { titleTh: "เมนูเต้าหู้ตุ๋นจักรพรรดิ", titleEn: "EMPEROR’S STEWED TOFU", accentColor: "#f4daa1", titleRevealSec: 1.10, climaxBeatSec: 3.05 },
  "dec13-eden-031": { titleTh: "ราเกล ผู้ดูแลความยุติธรรม มหาเทวทูตแห่งอีเดน", titleEn: "RAQUEL, ARCHANGEL OF EDEN’S JUSTICE", accentColor: "#b8d4ff", titleRevealSec: 1.15, climaxBeatSec: 3.20 },
  "black-v2-158": { titleTh: "ร่างจำแลงเลือดแวมไพร์", titleEn: "VAMPIRIC BLOOD AVATAR", accentColor: "#ee448f", titleRevealSec: 1.10, climaxBeatSec: 2.90 },
  "manor-v2-005": { titleTh: "วาเลเรียนผู้แฝงตัวเป็นพนักงานทั่วไป", titleEn: "VALERIAN IN DISGUISE", accentColor: "#a79594", titleRevealSec: 1.15, climaxBeatSec: 3.05 },
  "dec12-black-033": { titleTh: "จ้าวแห่งความโกลาหล DOOM", titleEn: "DOOM, LORD OF CHAOS", accentColor: "#ec5cbd", titleRevealSec: 1.20, climaxBeatSec: 3.20 },
  "dec12-black-086": { titleTh: "วาเลเรียน เจ้าชายคฤหาสน์แวมไพร์", titleEn: "VALERIAN, PRINCE OF VAMPIRE MANOR", accentColor: "#bd3360", titleRevealSec: 1.10, climaxBeatSec: 3.35 },
  "dec12-black-035": { titleTh: "ราชินีโครงกระดูก", titleEn: "SKELETON QUEEN", accentColor: "#62b9ac", titleRevealSec: 1.15, climaxBeatSec: 2.90 },
  "dec12-black-031": { titleTh: "ดาเรส ผู้สำรวจสุสาน", titleEn: "DARES, GRAVEYARD EXPLORER", accentColor: "#bc8f67", titleRevealSec: 1.20, climaxBeatSec: 3.05 },
  "dec13-purple-001": { titleTh: "เอวานเจลีน ชายาเจ้าชายวาเลเรียน", titleEn: "EVANGELINE, CONSORT OF VALERIAN", accentColor: "#d54a79", titleRevealSec: 1.10, climaxBeatSec: 3.20 },
  "dec13-purple-002": { titleTh: "เอวานเจลีนผู้แฝงตัวกับมนุษย์", titleEn: "EVANGELINE IN HUMAN DISGUISE", accentColor: "#ad8096", titleRevealSec: 1.15, climaxBeatSec: 3.35 },
  "dec13-purple-018": { titleTh: "ราชินีโลหิตเน่า", titleEn: "ROTTEN BLOOD QUEEN", accentColor: "#a197a3", titleRevealSec: 1.20, climaxBeatSec: 2.90 },
  "glo-yel-014": { titleTh: "อัศวินวีรชน", titleEn: "อัศวินวีรชน", accentColor: "#f4d586", titleRevealSec: 1.10, climaxBeatSec: 2.90 },
  "glo-yel-015": { titleTh: "นักรบระดับตำนาน", titleEn: "นักรบระดับตำนาน", accentColor: "#e5b857", titleRevealSec: 1.15, climaxBeatSec: 3.05 },
  "glo-yel-023": { titleTh: "จักรพรรดิแห่งสมรภูมิ", titleEn: "จักรพรรดิแห่งสมรภูมิ", accentColor: "#f2c96e", titleRevealSec: 1.20, climaxBeatSec: 3.20 },
  "dec13-midas-001": { titleTh: "กษัตริย์ทองคำไมดาส", titleEn: "MIDAS, THE GOLDEN KING", accentColor: "#ffcf65", titleRevealSec: 1.10, climaxBeatSec: 3.35 },
  "dec13-midas-036": { titleTh: "ราชินิ อาเธอเรีย เพนทากอน", titleEn: "QUEEN AETHERIA PENTAGON", accentColor: "#f3d697", titleRevealSec: 1.15, climaxBeatSec: 2.90 },
  "dec13-midas-039": { titleTh: "นักรบโล่ระดับตำนาน", titleEn: "LEGENDARY SHIELD WARRIOR", accentColor: "#e7be64", titleRevealSec: 1.20, climaxBeatSec: 3.05 },
  "dec13-midas-046": { titleTh: "นักธนูระดับตำนาน", titleEn: "LEGENDARY ARCHER", accentColor: "#fad27a", titleRevealSec: 1.10, climaxBeatSec: 3.20 },
  "million-year-token-amargasaurus": { titleTh: "อมาร์กาซอรัส หนามเพชร", titleEn: "AMARGASAURUS, DIAMOND SPINES", accentColor: "#c0d68b", titleRevealSec: 1.10, climaxBeatSec: 2.90 },
  "million-year-001": { titleTh: "ไททันแรนโนซอรัส ราชันเหนือกาลเวลา", titleEn: "TYRANNOSAURUS, SOVEREIGN OF AGES", accentColor: "#cca15d", titleRevealSec: 1.15, climaxBeatSec: 3.05 },
  "million-year-002": { titleTh: "คาร์คาโรดอนโทซอรัส ทรราชเขี้ยวโลหิต", titleEn: "CARCHARODONTOSAURUS, BLOODFANG TYRANT", accentColor: "#d58d62", titleRevealSec: 1.20, climaxBeatSec: 3.20 },
  "million-year-token-mosasaurus": { titleTh: "โมซาซอรัส อสูรห้วงลึก", titleEn: "MOSASAURUS", accentColor: "#95cde8", titleRevealSec: 1.10, climaxBeatSec: 3.35 },
  "million-year-token-baryonyx": { titleTh: "แบริออนิกซ์ เขี้ยวลาวา", titleEn: "BARYONYX", accentColor: "#e6af64", titleRevealSec: 1.15, climaxBeatSec: 2.90 },
  "million-year-token-megaraptor": { titleTh: "เมก้า แร็พเตอร์", titleEn: "MEGA RAPTOR", accentColor: "#c9a6d2", titleRevealSec: 1.20, climaxBeatSec: 3.05 },
  "ex-neutral-033": { titleTh: "อัลดัน ผู้เฝ้าเส้นทางค้า", titleEn: "ALDAN, KEEPER OF THE ROAD", accentColor: "#dacbb5", titleRevealSec: 1.10, climaxBeatSec: 3.20 },
  "ex-neutral-034": { titleTh: "โคลอสซัสเมืองสัญญา", titleEn: "COLOSSUS OF THE ACCORD", accentColor: "#c1c8d5", titleRevealSec: 1.15, climaxBeatSec: 3.35 },
} as const;

const CINEMATIC_FORM_PAIRS = [
  ['dec13-green-015', 'dec13-green-016'],
  ['dec12-black-086', 'manor-v2-005'],
  ['dec13-purple-001', 'dec13-purple-002'],
] as const;
export interface CinematicCreatureForm { readonly instanceId: string; readonly cardId: string; readonly ownerId: PlayerId; }

/** A registered alternate form is a cinematic only when the same physical creature truly changes form. */
export function actualCreatureFormCinematic(fromId: string, toId?: string): string | undefined {
  if (!toId || fromId === toId || !isGrokCreatureCutscene(toId)) return undefined;
  return CINEMATIC_FORM_PAIRS.some(([a,b]) => (a === fromId && b === toId) || (b === fromId && a === toId)) ? toId : undefined;
}

export function collectCreatureFormCinematics(before: readonly CinematicCreatureForm[], after: readonly CinematicCreatureForm[]): CinematicCreatureForm[] {
  const priorById = new Map(before.map(m => [m.instanceId,m]));
  return after.filter(m => {
    const prior=priorById.get(m.instanceId);
    return !!prior && prior.ownerId===m.ownerId && !!actualCreatureFormCinematic(prior.cardId,m.cardId);
  });
}

export const ANCIENT_DRAGON_AWAKEN_CUTSCENE = 'dec13-time-007-awaken';

/** Map only real engine events to their cinematic; wake attempts without a success event have no video. */
export function creatureCinematicIdForEvent(event: {type: string; cardId?: string}): string | undefined {
  if (event.type === 'TIME_DRAGON_AWAKENED') return ANCIENT_DRAGON_AWAKEN_CUTSCENE;
  if (event.type === 'MINION_SUMMONED') return event.cardId;
  return undefined;
}

export function isGrokCreatureCutscene(cardId: string): boolean {
  return Object.prototype.hasOwnProperty.call(GROK_CREATURES, cardId);
}

/** Desktop stays at 720p; phones and compact touch tablets load only 360p. */
export function grokCreatureCutsceneUrl(cardId: string, userAgent = '', mobileHint = false, coarse = false, width = 1280, height = 720): string {
  const mobile = mobileHint || /Android|iPhone|iPad|iPod|Mobile/i.test(userAgent) || (coarse && Math.min(width, height) < 900);
  return resolvePublicVfxUrl(`vfx/cutscenes/${cardId}${mobile ? '-mobile' : ''}.mp4`);
}

function grokVideoUrl(cardId: string): string {
  return typeof window === 'undefined' ? grokCreatureCutsceneUrl(cardId) : grokCreatureCutsceneUrl(
    cardId, navigator.userAgent,
    Boolean((navigator as Navigator & { userAgentData?: { mobile?: boolean } }).userAgentData?.mobile),
    Boolean(window.matchMedia?.('(pointer: coarse)').matches),
    window.innerWidth, window.innerHeight,
  );
}

const grokCreatureCutscenes = Object.fromEntries(
  Object.entries(GROK_CREATURES).map(([cardId, scene]): [string, CardCutsceneDef] => [cardId, {
    cardId, videoUrl: grokVideoUrl(cardId), ...scene,
    subtitle: cardId === ANCIENT_DRAGON_AWAKEN_CUTSCENE ? 'AWAKENING' : 'LEGENDARY CREATURE',
    titleRevealAt: scene.titleRevealSec / 5,
    trimStartSec: 0, trimEndSec: 4.95, playbackRate: 1,
    exitTransition: cardId.includes('-blue-') ? 'frost-bloom' : cardId.includes('-red-') ? 'ember-bloom' : 'fade', maxDurationMs: 9000, fadeOutMs: 720,
  }]),
);

export const CARD_CUTSCENES: Readonly<Record<string, CardCutsceneDef>> = {
  ...grokCreatureCutscenes,

};

export function getCardCutscene(cardId: string): CardCutsceneDef | null {
  return CARD_CUTSCENES[cardId] ?? null;
}

/** Repeated copies summoned within one event batch share one cinematic; each game event still resolves. */
export function hasPlayedGrokCreatureInBatch(cardId: string, playedCards: ReadonlySet<string>): boolean {
  return isGrokCreatureCutscene(cardId) && playedCards.has(cardId);
}

export interface CutscenePolicyOptions {
  readonly vfxPreset?: VfxPreset;
  readonly disableLegendaryAnimations?: boolean;
  readonly reducedMotion?: boolean;
  readonly instantMode?: boolean;
  readonly documentHidden?: boolean;
}

export function shouldPlayCardCutscene(cardId: string, opts: CutscenePolicyOptions = {}): boolean {
  if (!getCardCutscene(cardId)) return false;
  if (opts.instantMode || opts.disableLegendaryAnimations) return false;
  if (opts.vfxPreset === 'minimal') return false;
  if (opts.reducedMotion) return false;
  if (opts.documentHidden) return false;
  return true;
}

// Preload cache so registered cutscenes buffer ahead of time (e.g. when drawn into hand)
// and start on frame 1 with zero network stutter.
const warmedVideos = new Map<string, HTMLVideoElement>();

export function warmCardCutscene(cardId: string): void {
  if (typeof document === 'undefined') return;
  const def = getCardCutscene(cardId);
  if (!def) return;
  const warmed = warmedVideos.get(def.cardId);
  if (warmed) {
    warmedVideos.delete(def.cardId);
    warmedVideos.set(def.cardId, warmed);
    return;
  }
  // Never accumulate a complete catalogue of detached video decoders.
  if (warmedVideos.size >= 3) {
    const oldest = warmedVideos.keys().next().value;
    if (oldest !== undefined) {
      const stale = warmedVideos.get(oldest);
      warmedVideos.delete(oldest);
      try { stale?.pause(); stale?.removeAttribute('src'); stale?.load(); } catch { /* best effort */ }
    }
  }
  try {
    const video = document.createElement('video');
    video.preload = 'auto';
    video.muted = true;
    video.playsInline = true;
    video.src = def.videoUrl;
    video.load();
    warmedVideos.set(def.cardId, video);
  } catch {
    // Preloading is strictly best-effort.
  }
}

export function clearWarmedCutscenes(): void {
  for (const video of warmedVideos.values()) {
    try {
      video.pause();
      video.removeAttribute('src');
      video.load();
    } catch {
      // Best-effort cleanup.
    }
  }
  warmedVideos.clear();
}

export function getWarmedCutsceneCount(): number {
  return warmedVideos.size;
}

type CutsceneListener = (active: CardCutsceneRequest | null) => void;

let nextCutsceneSeq = 1;
let activeRequest: CardCutsceneRequest | null = null;
let activeResolver: ((result: CardCutsceneResult) => void) | null = null;
const listeners = new Set<CutsceneListener>();
// Passive observers do not count as a mounted video player.
const activityObservers = new Set<() => void>();
export function subscribeCutsceneActivity(listener: () => void): () => void {
  activityObservers.add(listener);
  return () => { activityObservers.delete(listener); };
}
export function isGrokCreatureCutsceneActive(): boolean {
  return !!activeRequest && isGrokCreatureCutscene(activeRequest.def.cardId);
}

// Bounded set of MINION_SUMMONED event IDs whose video cutscene actually played,
// so VfxCanvas suppresses its overlapping 2D legendary intro (while still running on fallback).
const playedEventIds = new Set<string>();
const MAX_PLAYED_EVENT_IDS = 64;

function notifyListeners(): void {
  for (const observer of activityObservers) { try { observer(); } catch { /* passive UI observer */ } }
  for (const listener of listeners) {
    try {
      listener(activeRequest);
    } catch {
      // UI listener errors must never block event queue resolution.
    }
  }
}

export function subscribeCardCutscene(listener: CutsceneListener): () => void {
  listeners.add(listener);
  listener(activeRequest);
  return () => {
    listeners.delete(listener);
  };
}

export function getActiveCardCutscene(): CardCutsceneRequest | null {
  return activeRequest;
}

/**
 * Triggers a registered card video cutscene and resolves once it completes, is skipped,
 * or falls back (missing file / error / no overlay mounted).
 */
export function playCardCutscene(params: {
  cardId: string;
  playerId: PlayerId;
  instanceId: string;
}): Promise<CardCutsceneResult> {
  const def = getCardCutscene(params.cardId);
  if (!def || listeners.size === 0) {
    return Promise.resolve({ status: 'fallback' });
  }

  // Resolve any superseded cutscene cleanly before starting the next one.
  if (activeResolver) {
    const prevResolve = activeResolver;
    activeResolver = null;
    activeRequest = null;
    prevResolve({ status: 'skipped' });
  }

  return new Promise<CardCutsceneResult>((resolve) => {
    const request: CardCutsceneRequest = {
      id: nextCutsceneSeq++,
      def,
      playerId: params.playerId,
      instanceId: params.instanceId,
    };
    activeRequest = request;
    activeResolver = resolve;
    notifyListeners();
  });
}

export function finishCardCutscene(requestId: number, status: CardCutsceneStatus): void {
  if (!activeRequest || activeRequest.id !== requestId) return;
  const resolve = activeResolver;
  activeRequest = null;
  activeResolver = null;
  notifyListeners();
  resolve?.({ status });
}

export function cancelActiveCutscene(): void {
  if (!activeRequest) return;
  const resolve = activeResolver;
  activeRequest = null;
  activeResolver = null;
  notifyListeners();
  resolve?.({ status: 'skipped' });
}

export function markCutscenePlayedForEvent(eventId: string): void {
  if (playedEventIds.size >= MAX_PLAYED_EVENT_IDS) {
    const oldest = playedEventIds.values().next().value;
    if (oldest !== undefined) playedEventIds.delete(oldest);
  }
  playedEventIds.add(eventId);
}

export function wasCutscenePlayedForEvent(eventId: string): boolean {
  return playedEventIds.has(eventId);
}

export function clearPlayedCutsceneEvents(): void {
  playedEventIds.clear();
}
