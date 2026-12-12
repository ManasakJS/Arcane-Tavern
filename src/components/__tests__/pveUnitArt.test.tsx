import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { findCardDefView, getCollectibleCards } from '@/engine/cardRegistry';
import { getPveObjectiveSpec, pveObjectiveCardDefs } from '@/engine/pveObjectiveCatalog';
import { PVE_NPC_MATCHES } from '@/engine/pveNpcMatches';
import { CardArtSvg } from '../CardArtSvg';
import { getCardIllustrationUrl } from '../cardArtRegistry';

afterEach(cleanup);

it('covers every exclusive campaign objective unit without adding any to deckbuilding', () => {
  const unitIds = new Set(PVE_NPC_MATCHES.flatMap(({ id }) => {
    const unit = getPveObjectiveSpec(id)?.unit;
    return unit ? [unit.cardId] : [];
  }));
  expect(unitIds.size).toBe(20);
  expect(unitIds).toEqual(new Set(pveObjectiveCardDefs.map(({ id }) => id)));
  const deckbuildingIds = new Set(getCollectibleCards().map(({ id }) => id));
  for (const id of unitIds) {
    expect(deckbuildingIds.has(id), id).toBe(false);
    expect(findCardDefView(id), id).toMatchObject({ id, type: 'CREATURE', collectible: false });
  }
});

it.each(pveObjectiveCardDefs.map(({ id, art }) => [id, art] as const))
('%s renders its original full-bleed illustration', (id, art) => {
  const src = getCardIllustrationUrl(id);
  expect(src).toBeTruthy();
  expect(src).toContain(`${id}.webp`);
  const { container } = render(<CardArtSvg art={art} cardId={id} framed />);
  const painted = container.querySelector('[data-art-fill="cover-full"]');
  expect(painted?.querySelector('img')?.getAttribute('src')).toBe(src);
  expect(painted?.querySelector('.art-edge-fill')).toBeNull();
  cleanup();
  const board = render(<CardArtSvg art={art} cardId={id} />);
  expect(board.container.querySelector('img.object-cover')?.getAttribute('src')).toBe(src);
});
