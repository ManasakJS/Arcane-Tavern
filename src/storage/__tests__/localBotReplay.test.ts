import {beforeEach,expect,it,vi} from 'vitest';
import {createMatch,createEmptyManaPool} from '../../engine';
import {createLocalBotReplayLearner,viewPlayerReplayDecision} from '../localBotReplay';

const store = () => {
  const data = new Map<string,string>();
  return {getItem:(key:string)=>data.get(key)??null,setItem:(key:string,value:string)=>{data.set(key,value);},
    removeItem:(key:string)=>{data.delete(key);}, data};
};
function scene() {
 const s=createMatch({playerDeckId:'black_deck',aiDeckId:'red_deck',seed:98,aiDifficulty:'hard'}).state;
 s.phase='PLAYING'; s.turnStep='MAIN_1'; s.activePlayer='player';
 s.players.player.manaPool={...createEmptyManaPool(),BLACK:5};
 s.players.player.hand=[{cardId:'abyssal_martyr',instanceId:'private-a'},{cardId:'venom_viper',instanceId:'private-b'}];
 s.players.ai.hand=[{cardId:'lightning_bolt',instanceId:'hidden-opponent'}];
 return s;
}
beforeEach(()=>vi.useRealTimers());

it('does not retain records when disabled and projects only the human perspective',()=>{
  const kv=store(), brain=createLocalBotReplayLearner(()=>kv,work=>work());
  const s=scene();
  brain.record(s,{type:'PLAY_CARD',playerId:'player',instanceId:'private-a',slotIndex:0});
  brain.finish({...s,phase:'GAME_OVER',winner:'PLAYER_WIN',endReason:'HP_ZERO'});
  expect(kv.data.size).toBe(0);
  const view=viewPlayerReplayDecision(s);
  expect(view.activePlayer).toBe('ai');
  expect(view.players.ai.hand[0].instanceId).toBe('private-a');
  expect(JSON.stringify(view.players.player.hand)).not.toMatch(/hidden-opponent|lightning_bolt/);
  expect(view.players.ai.deck.every((c:{cardId:string})=>c.cardId==='squire_token')).toBe(true);
});

it('clears consent, samples and pending work when learning is switched off',()=>{
 const kv=store(), queued:(()=>void)[]=[];
 const brain=createLocalBotReplayLearner(()=>kv,work=>queued.push(work));
 const s=scene();
 brain.setEnabled(true);
 brain.record(s,{type:'PLAY_CARD',playerId:'player',instanceId:'private-a',slotIndex:0});
 brain.finish({...s,phase:'GAME_OVER',winner:'PLAYER_WIN',endReason:'HP_ZERO'});
 expect(queued.length).toBeGreaterThan(0);
 brain.setEnabled(false);
 for(const task of queued)task();
 expect(brain.enabled()).toBe(false);
 expect(brain.profile()).toBeUndefined();
 expect(kv.data.size).toBe(0);
});

it('automatically stores numeric choices from a winning match and skips losing matches',async()=>{
 const {inspectReplayTurnOptions}=await import('../../engine/ai');
 const kv=store(), brain=createLocalBotReplayLearner(()=>kv,work=>work());
 const s=scene();
 brain.setEnabled(true);
 const chosen=inspectReplayTurnOptions(viewPlayerReplayDecision(s),'hard')[0].action;
 expect(chosen.type).toBe('PLAY_CARD');
 if(chosen.type!=='PLAY_CARD')throw Error('Expected a creature play');
 const observed={...chosen,playerId:'player'} as const;
 brain.record(s,observed);
 brain.finish({...s,phase:'GAME_OVER',winner:'AI_WIN',endReason:'HP_ZERO'});
 expect(brain.status().matches).toBe(0);
 brain.record(s,observed);
 brain.finish({...s,phase:'GAME_OVER',winner:'PLAYER_WIN',endReason:'HP_ZERO'});
 expect(brain.status()).toEqual({enabled:true,matches:1,active:false});
 const data=[...kv.data.values()][0];
 expect(data).toContain('preferredIndex');
 expect(data).not.toMatch(/private-a|private-b|hidden-opponent|martyr|viper|gameState|matchId|hand|deck/);
});

it('activates bounded weights only with enough wins and better held-out decisions',async()=>{
 const {selectLocallyApprovedProfile}=await import('../localBotReplay');
 const candidate=(safety:number,baselineScore:number)=>({damage:0,board:0,manaReserve:0,safety,baselineScore});
 const match=(preferredIndex:number)=>({decisions:Array.from({length:2},()=>({
   candidates:[candidate(1,10),candidate(-1,11)],preferredIndex,
 }))});
 const examples=Array.from({length:12},()=>match(0));
 expect(selectLocallyApprovedProfile(examples.slice(0,11))).toBeUndefined();
 expect(selectLocallyApprovedProfile(examples)?.weights.safety).toBeGreaterThan(0);
 expect(selectLocallyApprovedProfile(examples.map((row,i)=>i%4===3?match(1):row))).toBeUndefined();
});
