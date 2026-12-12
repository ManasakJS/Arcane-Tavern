import {expect,it} from 'vitest';
import { createMatch,createEmptyManaPool } from '..';
import { inspectReplayTurnOptions } from '../ai';
import {replayScoreAdjustment,type BotReplayFeatures} from '../botReplayProfile';

it('keeps replay preferences bounded and off by default',()=>{
  const features:BotReplayFeatures={damage:1,board:1,manaReserve:1,safety:1};
  expect(replayScoreAdjustment(undefined,features)).toBe(0);
  expect(replayScoreAdjustment({version:1,weights:features},features)).toBe(4);
  expect(replayScoreAdjustment({version:1,weights:{...features,damage:2}},features)).toBe(0);
});

it('exports only allowed features and ignores hidden card changes during replay inspection',()=>{
  const s=createMatch({aiDeckId:'yellow_deck',playerDeckId:'red_deck',seed:812,aiDifficulty:'hard'}).state;
  s.phase='PLAYING'; s.activePlayer='ai'; s.turnStep='MAIN_1';
  s.players.ai.manaPool={...createEmptyManaPool(),BLACK:5};
  s.players.ai.hand=[{cardId:'abyssal_martyr',instanceId:'a'},{cardId:'venom_viper',instanceId:'b'}];
  s.players.player.hand=[{cardId:'lightning_bolt',instanceId:'hidden-a'}];
  const before=inspectReplayTurnOptions(s,'hard');
  expect(before.length).toBeGreaterThanOrEqual(2);
  s.players.player.hand=[{cardId:'counterspell',instanceId:'hidden-b'}];
  for(const p of Object.values(s.players))p.deck=p.deck.map(card=>({...card,cardId:'squire_token'}));
  const after=inspectReplayTurnOptions(s,'hard');
  expect(after).toEqual(before);
  for(const row of after){
    expect(Object.keys(row.features).sort()).toEqual(['baselineScore','board','damage','manaReserve','safety']);
    expect(Object.values(row.features).every(Number.isFinite)).toBe(true);
  }
});

it('creates numeric replay training rows and does not export local hand or identifiers',async()=>{
  const {curateBotReplay}=await import('../../../scripts/bot-replay-curate');
  expect(()=>curateBotReplay({version:1,matches:[]} as never)).toThrow(/consented/);
  const state=createMatch({aiDeckId:'black_deck',playerDeckId:'red_deck',seed:812,aiDifficulty:'hard'}).state;
  state.phase='PLAYING';state.activePlayer='ai';state.turnStep='MAIN_1';state.matchId='private-match-identifier';
  state.players.ai.manaPool={...createEmptyManaPool(),BLACK:5};
  state.players.ai.hand=[{cardId:'abyssal_martyr',instanceId:'private-a'},{cardId:'venom_viper',instanceId:'private-b'}];
  const options=inspectReplayTurnOptions(state,'hard');
  const result=curateBotReplay({version:1,consented:true,matches:[{decisions:[{state,observed:options[0].action,difficulty:'hard'}]}]});
  expect(result.matches).toHaveLength(1);
  expect(result.matches[0].decisions[0].preferredIndex).toBe(0);
  expect(JSON.stringify(result)).not.toMatch(/private|martyr|viper|hand|deck/);
});
