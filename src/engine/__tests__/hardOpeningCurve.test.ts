import {createMatch,computeAiMulligan,computeNextAiAction,createEmptyManaPool} from '..';
import {expect,it} from 'vitest';

function setup() {
 const state=createMatch({playerDeckId:'green_deck',aiDeckId:'pair_blue_red',seed:734,aiDifficulty:'hard'}).state;
 state.players.ai.deckColors=['BLUE','RED'];
 state.players.ai.manaPool=createEmptyManaPool();
 state.players.ai.maxManaPool=createEmptyManaPool();
 return state;
}

it('Hard keeps consecutive early creatures and redraws cheap cards its chosen color line cannot support',()=>{
 const s=setup();
 s.players.ai.hand=[
  {cardId:'ember_goblin',instanceId:'red1'},{cardId:'spark_striker',instanceId:'red2'},
  {cardId:'frost_mage',instanceId:'blue3'},{cardId:'wind_drake',instanceId:'blue3b'},
 ];
 expect(computeAiMulligan(s)).toEqual(['blue3','blue3b']);
 expect(computeAiMulligan(s,'ai','normal')).toEqual([]);
});

it('Hard redraws the same opening cards regardless of hidden cards',()=>{
 const s=setup();
 s.players.ai.hand=[
  {cardId:'ember_goblin',instanceId:'red1'},{cardId:'cinder_raider',instanceId:'red2'},
  {cardId:'cloud_seer',instanceId:'blue2'},{cardId:'aqua_shifter',instanceId:'blue2b'},
 ];
 const redraw=computeAiMulligan(s,'ai','hard');
 expect(redraw).not.toHaveLength(0);
 s.players.ai.deck=s.players.ai.deck.map(c=>({...c,cardId:'sky_griffin'}));
 s.players.player.deck=s.players.player.deck.map(c=>({...c,cardId:'magma_berserker'}));
 s.players.player.hand=s.players.player.hand.map(c=>({...c,cardId:'lightning_bolt'}));
 expect(computeAiMulligan(s,'ai','hard')).toEqual(redraw);
});

it('keeps the existing mana-pick policy for both difficulties',()=>{
 const s=setup();
 s.phase='PLAYING';s.turnStep='MANA_PICK';s.activePlayer='ai';s.roundNumber=1;
 s.players.ai.hand=['spark_striker','cloud_seer','cloud_seer','lightning_bolt']
  .map((cardId,i)=>({cardId,instanceId:'known'+i}));
 expect(computeNextAiAction(s,'normal')).toMatchObject({type:'PICK_TURN_MANA',color:'RED'});
 expect(computeNextAiAction(s,'hard')).toMatchObject({type:'PICK_TURN_MANA',color:'RED'});
});
