import {describe,expect,it} from 'vitest';
import whiteCampaign from '../../data/w7-campaign-cards.json';
import {getAllCards,getAllDecks,getCardDef,getCollectibleCards,getRandomCollectibleCards} from '../cardRegistry';
import {isCollectionCardVisible,isDeckCardAvailable} from '../deckVisibility';
import {createCardPractice} from '../cardPractice';
import {PVE_NPC_MATCHES} from '../pveNpcMatches';
import {validateDeckSubmission} from '../../../server/deckValidator';

describe('Retired White Campaign',()=>{
 const ids=new Set(whiteCampaign.map(c=>c.id));
 it('archives all forty definitions by stable ID while hiding them from the Collection, all deck and random pools, and practice',()=>{
  expect(ids.size).toBe(40);
  for(const id of ids){
   const c=getCardDef(id);
   expect(c.color,id).toBe('WHITE');
   expect(c.cardSet,id).toBe('CAMPAIGN');
   expect(c.retired,id).toBe(true);
   expect(isCollectionCardVisible(c),id).toBe(false);
   expect(isDeckCardAvailable(c),id).toBe(false);
   expect(createCardPractice(id),id).toBeNull();
  }
  expect(getCollectibleCards().some(c=>ids.has(c.id))).toBe(false);
  expect(getRandomCollectibleCards().some(c=>ids.has(c.id))).toBe(false);
  expect(getAllCards().filter(c=>ids.has(c.id))).toHaveLength(40);
  expect(getAllCards().filter(c=>c.color==='WHITE'&&c.cardSet==='CAMPAIGN'&&!c.retired)).toHaveLength(0);
 });
 it('leaves normal White and Black Campaign cards legal, and every preset and PvE deck free of W7',()=>{
  const normal=getCardDef('dec11-white-002'),otherCampaign=getCardDef('manor-v2-013');
  expect(isDeckCardAvailable(normal)).toBe(true);
  expect(isDeckCardAvailable(otherCampaign)).toBe(true);
  expect(isCollectionCardVisible(otherCampaign)).toBe(true);
  for(const d of [...getAllDecks(),...PVE_NPC_MATCHES]){
   expect(d.cardIds,d.id).toHaveLength(40);
   expect(d.cardIds.some(id=>ids.has(id)),d.id).toBe(false);
  }
 });
 it('rejects old custom deck slots server-side without rewriting the saved list',()=>{
  const preset=getAllDecks()[0]!,cardIds=[...preset.cardIds.slice(1),'w7-white-001'];
  const submission={deckId:'old-custom',cardIds};
  expect(()=>validateDeckSubmission(submission)).toThrow(/retired/i);
  expect(submission.cardIds).toHaveLength(40);
  expect(submission.cardIds[39]).toBe('w7-white-001');
 });
});
