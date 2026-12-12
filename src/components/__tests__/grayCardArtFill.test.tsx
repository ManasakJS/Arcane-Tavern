import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { CardArtSvg } from '../CardArtSvg';
import { getCardIllustrationUrl } from '../cardArtRegistry';

const art = {theme:'temporal', emblem:'hourglass', bgGradient:'linear-gradient(#123,#254)', accentColor:'#9cb4d2'} as const;
afterEach(cleanup);
it.each(Array.from({length:59},(_,i)=>`dec12-gray-${String(i+1).padStart(3,'0')}`))('%s has full-bleed painted artwork', cardId=>{
  const source=getCardIllustrationUrl(cardId,{fitted:true});
  expect(source).toBeTruthy();
  const {container}=render(<CardArtSvg art={art} cardId={cardId} framed className="w-full h-full" />);
  const view=container.querySelector('[data-art-fill="cover-full"]');
  expect(view?.querySelector('.art-foreground')?.getAttribute('src')).toBe(source);
  expect(view?.querySelector('.art-edge-fill')).toBeNull();
  expect(view?.querySelector('.art-edge-reflection')).toBeNull();
});
