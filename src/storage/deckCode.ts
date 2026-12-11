import type { CardDefinition } from '../engine/types';
import { validateCustomDeck } from './customDecks';

const PREFIX = 'ARCANE1:';
export const MAX_DECK_CODE_LENGTH = 4096;

type DeckCodeResult =
  | { ok: true; name: string; cardIds: string[] }
  | { ok: false; reason: 'format' }
  | { ok: false; reason: 'rules'; errors: string[] };

export function encodeDeckCode(name: string, cardIds: readonly string[]): string {
  const json = JSON.stringify([name.trim().slice(0, 120), cardIds]);
  const bytes = new TextEncoder().encode(json);
  const ascii = Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
  return PREFIX + btoa(ascii).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeDeckCode(
  raw: string,
  getCardDef: (id: string) => CardDefinition,
  locale: 'th' | 'en' = 'th',
): DeckCodeResult {
  const code = raw.trim();
  if (!code.startsWith(PREFIX) || code.length > MAX_DECK_CODE_LENGTH) return { ok: false, reason: 'format' };
  const encoded = code.slice(PREFIX.length);
  if (!/^[A-Za-z0-9_-]+$/.test(encoded)) return { ok: false, reason: 'format' };

  try {
    const binary = atob(encoded.replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const value: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (!Array.isArray(value) || value.length !== 2) return { ok: false, reason: 'format' };
    const [name, cardIds]: [unknown, unknown] = [value[0], value[1]];
    if (typeof name !== 'string' || name.length > 120 || !Array.isArray(cardIds) ||
        cardIds.length > 100 || !cardIds.every((id): id is string => typeof id === 'string' && id.length <= 120)) {
      return { ok: false, reason: 'format' };
    }

    const validation = validateCustomDeck(cardIds, getCardDef, locale);
    if (!validation.valid) return { ok: false, reason: 'rules', errors: validation.errors };
    return { ok: true, name: name.trim(), cardIds };
  } catch {
    return { ok: false, reason: 'format' };
  }
}
