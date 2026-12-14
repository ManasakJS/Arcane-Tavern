import {settleProfiles, type PvpMatch} from '../pvpGold';
import { accountProgress, pveReceipt, settleVerifiedMatch, validMidasPvpGoldCredit } from './accountProgress';
import { MAX_STAGE, type PveProgress, type PveMatchResult } from '../../src/engine/pveProgress';
import type { Firestore } from 'firebase-admin/firestore';
import {
  DeckLimitError,
  MAX_CUSTOM_DECKS_PER_USER,
  type DeckSyncResult,
  type IDeckRepository,
  type IPlayerRepository,
  type MatchOutcome,
  type MidasPvpGoldCredit,
  type PlayerProfile,
  type StoredCustomDeck,
  type StoredPveMatch,
  type PveRun,
  type VerifiedPveMatch,
} from './types';

const DEFAULT_MMR = 1000;
const DEFAULT_WIN_DELTA = 25;
const DEFAULT_LOSS_DELTA = -25;

function cloneDeck(deck: StoredCustomDeck): StoredCustomDeck {
  return {
    ...deck,
    colors: [...deck.colors],
    cardIds: [...deck.cardIds],
    isCustom: true,
  };
}

function sortDecks(decks: Iterable<StoredCustomDeck>): StoredCustomDeck[] {
  return Array.from(decks, cloneDeck).sort(
    (a, b) => b.updatedAt - a.updatedAt || a.id.localeCompare(b.id),
  );
}

export class FirestorePlayerRepository implements IPlayerRepository {
  constructor(private readonly db: Firestore) {}

  async upsertGuest(playerId: string, displayName: string): Promise<PlayerProfile> {
    const docRef = this.db.collection('users').doc(playerId);
    const sanitizedName = displayName.trim().slice(0, 24) || 'Guest';

    return this.db.runTransaction(async (tx) => {
      const snap = await tx.get(docRef);
      const now = Date.now();
      if (snap.exists) {
        const existing = snap.data() as PlayerProfile;
        const updated: PlayerProfile = {
          ...existing,
          ...accountProgress(existing),
          id: playerId,
          displayName: sanitizedName,
          updatedAt: now,
        };
        tx.set(docRef, updated, { merge: true });
        return { ...updated };
      }

      const created: PlayerProfile = {
        id: playerId,
        displayName: sanitizedName,
        mmr: DEFAULT_MMR,
        wins: 0,
        losses: 0,
        draws: 0,
        ...accountProgress(),
        createdAt: now,
        updatedAt: now,
      };
      tx.set(docRef, created);
      return { ...created };
    });
  }

  async getProfile(playerId: string): Promise<PlayerProfile | null> {
    const ref = this.db.collection('users').doc(playerId);
    return this.db.runTransaction(async tx => {
      const snap = await tx.get(ref);
      if (!snap.exists) return null;
      const data = snap.data() as PlayerProfile;
      const grant = accountProgress(data);
      if (!data.starterGoldGranted) tx.set(ref, grant, { merge: true });
      return { ...data, ...grant, id: playerId };
    });
  }

  // One server-issued ticket per account, replaced when the next match starts.
  private activeRun(playerId: string) {
    return this.db.collection('users').doc(playerId).collection('pveSessions').doc('active');
  }

  async savePveRun(playerId: string, run: PveRun) {
    await this.activeRun(playerId).set(run);
  }

  async loadPveRun(playerId: string) {
    const snap = await this.activeRun(playerId).get();
    return snap.exists ? snap.data() as PveRun : null;
  }

  async recordVerifiedPveMatch(playerId: string, match: VerifiedPveMatch): Promise<PveMatchResult | null> {
    const ref = this.db.collection('users').doc(playerId);
    const logRef = ref.collection('pveMatchLogs').doc(match.runId);
    return this.db.runTransaction(async tx => {
      const [snap, log] = await Promise.all([tx.get(ref), tx.get(logRef)]);
      if (!snap.exists) return null;
      const data = snap.data() as PlayerProfile;
      const {pveProgress} = accountProgress(data);
      if (log.exists) return pveReceipt(pveProgress, log.data() as StoredPveMatch);
      const result = settleVerifiedMatch(pveProgress, match);
      if (result.advanced || !data.starterGoldGranted) {
        tx.set(ref, { starterGoldGranted: true, pveProgress: result.progress, updatedAt: Date.now() }, { merge: true });
      }
      tx.set(logRef, {...match, advanced:result.advanced, goldAwarded:result.goldAwarded});
      return result;
    });
  }

  async getVerifiedPveMatch(playerId: string, runId: string): Promise<PveMatchResult | null> {
    const ref = this.db.collection('users').doc(playerId);
    return this.db.runTransaction(async tx => {
      const log = await tx.get(ref.collection('pveMatchLogs').doc(runId));
      if (!log.exists) return null;
      const profile = await tx.get(ref);
      if (!profile.exists) return null;
      return pveReceipt(accountProgress(profile.data() as PlayerProfile).pveProgress, log.data() as StoredPveMatch);
    });
  }

  async choosePveEnding(playerId: string, ending: NonNullable<PveProgress['ending']>) {
    const ref = this.db.collection('users').doc(playerId);
    return this.db.runTransaction(async tx => {
      const snap = await tx.get(ref);
      if (!snap.exists) return null;
      const progress = accountProgress(snap.data() as PlayerProfile).pveProgress;
      if (progress.clearedStages !== MAX_STAGE) return null;
      const pveProgress = { ...progress, ending: progress.ending ?? ending };
      tx.set(ref, { starterGoldGranted: true, pveProgress, updatedAt: Date.now() }, { merge: true });
      return pveProgress;
    });
  }

  async settlePvp(match: PvpMatch) {
    if (match.players[0] === match.players[1]) return null;
    const receipt = this.db.collection('pvpMatchRewards').doc(match.settlementId);
    const refs = match.players.map(uid => this.db.collection('users').doc(uid));
    return this.db.runTransaction(async tx => {
      if ((await tx.get(receipt)).exists) return null;
      const first = await tx.get(refs[0]);
      const second = await tx.get(refs[1]);
      if (!first.exists || !second.exists) return null;
      const {changes,awards} = settleProfiles(match,[first.data() as PlayerProfile,second.data() as PlayerProfile]);
      refs.forEach((ref,i) => tx.set(ref,changes[i],{merge:true}));
      tx.set(receipt,{...match,awards,createdAt:Date.now()});
      return awards;
    });
  }

  async creditMidasPvpGold(playerId: string, reward: MidasPvpGoldCredit): Promise<boolean> {
    if (!validMidasPvpGoldCredit(reward)) return false;
    const userRef = this.db.collection('users').doc(playerId);
    const receiptRef = this.db.collection('pvpMidasRewards').doc(reward.settlementId);
    return this.db.runTransaction(async tx => {
      const receipt = await tx.get(receiptRef);
      if (receipt.exists) return false;
      const user = await tx.get(userRef);
      if (!user.exists) return false;
      const {pveProgress,starterGoldGranted} = accountProgress(user.data() as PlayerProfile);
      const gold = pveProgress.gold + reward.amount;
      if (!Number.isSafeInteger(gold)) return false;
      const updatedAt = Date.now();
      tx.set(userRef,{starterGoldGranted,pveProgress:{...pveProgress,gold},updatedAt},{merge:true});
      tx.set(receiptRef,{matchId:reward.matchId,winnerUid:playerId,amount:reward.amount,createdAt:updatedAt});
      return true;
    });
  }

  async recordMatchResult(
    playerId: string,
    outcome: MatchOutcome,
    mmrDelta?: number,
  ): Promise<PlayerProfile | null> {
    const docRef = this.db.collection('users').doc(playerId);
    const delta =
      mmrDelta ??
      (outcome === 'WIN' ? DEFAULT_WIN_DELTA : outcome === 'LOSS' ? DEFAULT_LOSS_DELTA : 0);

    return this.db.runTransaction(async (tx) => {
      const snap = await tx.get(docRef);
      if (!snap.exists) return null;
      const existing = snap.data() as PlayerProfile;
      const now = Date.now();
      const updated: PlayerProfile = {
        ...existing,
        id: playerId,
        wins: (existing.wins ?? 0) + (outcome === 'WIN' ? 1 : 0),
        losses: (existing.losses ?? 0) + (outcome === 'LOSS' ? 1 : 0),
        draws: (existing.draws ?? 0) + (outcome === 'DRAW' ? 1 : 0),
        mmr: Math.max(0, (existing.mmr ?? DEFAULT_MMR) + delta),
        updatedAt: now,
      };
      tx.set(docRef, updated, { merge: true });
      return { ...updated };
    });
  }
}

interface UserDecksDoc {
  decks?: Record<string, StoredCustomDeck>;
  updatedAt?: number;
}

export class FirestoreDeckRepository implements IDeckRepository {
  constructor(private readonly db: Firestore) {}

  private docRef(uid: string) {
    return this.db.collection('userDecks').doc(uid);
  }

  async listDecks(uid: string): Promise<StoredCustomDeck[]> {
    const snap = await this.docRef(uid).get();
    if (!snap.exists) return [];
    const data = snap.data() as UserDecksDoc | undefined;
    if (!data?.decks || typeof data.decks !== 'object') return [];
    return sortDecks(Object.values(data.decks));
  }

  async saveDeck(uid: string, deck: StoredCustomDeck): Promise<StoredCustomDeck[]> {
    const ref = this.docRef(uid);
    return this.db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const existing = (snap.exists ? (snap.data() as UserDecksDoc)?.decks : undefined) ?? {};
      const nextDecks: Record<string, StoredCustomDeck> = { ...existing };

      if (!Object.prototype.hasOwnProperty.call(nextDecks, deck.id)) {
        if (Object.keys(nextDecks).length >= MAX_CUSTOM_DECKS_PER_USER) {
          throw new DeckLimitError(MAX_CUSTOM_DECKS_PER_USER);
        }
      }

      nextDecks[deck.id] = cloneDeck(deck);
      tx.set(ref, {
        decks: nextDecks,
        updatedAt: Date.now(),
      });
      return sortDecks(Object.values(nextDecks));
    });
  }

  async deleteDeck(uid: string, deckId: string): Promise<StoredCustomDeck[]> {
    const ref = this.docRef(uid);
    return this.db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return [];
      const existing = (snap.data() as UserDecksDoc)?.decks ?? {};
      if (!Object.prototype.hasOwnProperty.call(existing, deckId)) {
        return sortDecks(Object.values(existing));
      }
      const nextDecks: Record<string, StoredCustomDeck> = { ...existing };
      delete nextDecks[deckId];
      tx.set(ref, {
        decks: nextDecks,
        updatedAt: Date.now(),
      });
      return sortDecks(Object.values(nextDecks));
    });
  }

  async syncDecks(uid: string, localDecks: StoredCustomDeck[]): Promise<DeckSyncResult> {
    const ref = this.docRef(uid);
    return this.db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const existing = (snap.exists ? (snap.data() as UserDecksDoc)?.decks : undefined) ?? {};
      const nextDecks: Record<string, StoredCustomDeck> = { ...existing };

      let importedCount = 0;
      let skippedLimitCount = 0;

      for (const deck of localDecks) {
        if (Object.prototype.hasOwnProperty.call(nextDecks, deck.id)) {
          continue;
        }
        if (Object.keys(nextDecks).length >= MAX_CUSTOM_DECKS_PER_USER) {
          skippedLimitCount += 1;
          continue;
        }
        nextDecks[deck.id] = cloneDeck(deck);
        importedCount += 1;
      }

      if (importedCount > 0 || !snap.exists) {
        tx.set(ref, {
          decks: nextDecks,
          updatedAt: Date.now(),
        });
      }

      return {
        decks: sortDecks(Object.values(nextDecks)),
        importedCount,
        skippedLimitCount,
      };
    });
  }
}
