import {expect,it} from 'vitest';
import {getCardDef} from '@/engine/cardRegistry';
import {getLegendarySummon,fitLegendarySprite,summonChoreography,LEGENDARY_SUMMON_DURATION,VAMPIRE_MANOR_MAID_ID} from '../legendarySummon';
it('uses ordinary Legendary still art and dissolve for this Rare only',()=>{
  const card = getCardDef(VAMPIRE_MANOR_MAID_ID);
  expect(card).toMatchObject({rarity:'RARE',cost:2,attack:1,health:3});
  const effect=getLegendarySummon(card.id);
  expect(effect?.url).toContain('dec12-black-044');
  expect(effect?.styles[0].key).toBe('BLACK');
  expect(summonChoreography(LEGENDARY_SUMMON_DURATION).alpha).toBe(0);
  expect(getLegendarySummon('squire_token')).toBeNull();
});

it('fits the full body without stretching or clipping the face or shoes',()=>{
  const factor = getLegendarySummon(VAMPIRE_MANOR_MAID_ID)!.spriteScale;
  expect(factor).toBeLessThan(1);
  for(const [width,height] of [[390,844],[844,390]]) {
    const full = fitLegendarySprite({x:width-8,y:80},512,768,width,height,factor);
    const standard = fitLegendarySprite({x:width-8,y:80},512,768,width,height);
    expect(full.w/full.h).toBeCloseTo(512/768);
    expect(full.h).toBeLessThan(standard.h);
    expect(full.y-full.h).toBeGreaterThanOrEqual(8);
    expect(full.x+full.w/2).toBeLessThanOrEqual(width-8);
  }
});
