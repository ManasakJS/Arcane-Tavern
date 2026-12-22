import blackManorV2 from '@/data/black-manor-v2-cards.json';
import blackManorV2Retired from '@/data/black-manor-v2-retired.json';
import sheetDec20Retired from '@/data/dec20-sheet-retired.json';
import coreColorBatchTwentyTwo from '@/data/core-color-batch-twenty-two-cards.json';
import coreColorBatchTwentyOne from '@/data/core-color-batch-twenty-one-cards.json';
import coreColorBatchTwenty from '@/data/core-color-batch-twenty-cards.json';
import coreColorBatchNineteen from '@/data/core-color-batch-nineteen-cards.json';
import coreColorBatchEighteen from '@/data/core-color-batch-eighteen-cards.json';
import coreColorBatchSeventeen from '@/data/core-color-batch-seventeen-cards.json';
import coreColorBatchSixteen from '@/data/core-color-batch-sixteen-cards.json';
import coreColorBatchFifteen from '@/data/core-color-batch-fifteen-cards.json';
import coreColorBatchFourteen from '@/data/core-color-batch-fourteen-cards.json';
import coreColorBatchThirteen from '@/data/core-color-batch-thirteen-cards.json';
import coreColorBatchTwelve from '@/data/core-color-batch-twelve-cards.json';
import coreColorBatchEleven from '@/data/core-color-batch-eleven-cards.json';
import coreColorBatchTenNew from '@/data/core-color-batch-ten-cards.json';
import coreColorBatchNine from '@/data/core-color-batch-nine-cards.json';
import coreColorBatchEight from '@/data/core-color-batch-eight-cards.json';
import coreColorBatchSeven from '@/data/core-color-batch-seven-cards.json';
import coreColorBatchSix from '@/data/core-color-batch-six-cards.json';
import coreColorBatchFive from '@/data/core-color-batch-five-cards.json';
import coreColorBatchFour from '@/data/core-color-batch-four-cards.json';
import coreColorBatchThree from '@/data/core-color-batch-three-cards.json';
import coreColorBatchTwo from '@/data/core-color-batch-two-cards.json';
import coreColorTen from '@/data/core-color-ten-cards.json';
import coreColorFollowup from '@/data/core-color-followup-cards.json';
import coreColorSpells from '@/data/core-color-spell-wave-cards.json';
import soulHarvestCards from '@/data/core-color-soul-harvest-cards.json';
import timeCards from '@/data/dec13-time-cards.json';
import emberCards from '@/data/dec13-ember-cards.json';
import whiteEdenCards from '@/data/dec13-eden-cards.json';
import frostWave from '@/data/dec13-frost-cards.json';
import greenWave from '@/data/dec13-green-cards.json';
import greenRetired from '@/data/dec13-green-retired.json';
import purplePainWave from '@/data/dec13-purple-pain-cards.json';
import purpleManorWave from '@/data/dec13-purple-manor-cards.json';
import midasCards from '@/data/dec13-midas-cards.json';
import midasQueen from '@/data/dec13-midas-queen-cards.json';
import midasSupport from '@/data/dec13-midas-support-cards.json';
import grayRetired from '@/data/dec12-gray-retired.json';
import grayCore from '@/data/dec12-gray-core-cards.json';
import grayAdvanced from '@/data/dec12-gray-advanced-cards.json';
import grayTrain from '@/data/dec12-gray-train-cards.json';
import grayTempo from '@/data/dec12-gray-tempo-cards.json';
import grayChaos from '@/data/dec12-gray-chaos-cards.json';
import grayClockControl from '@/data/dec12-gray-clock-control-cards.json';
import grayDragon from '@/data/dec12-gray-dragon-cards.json';
import grayTimeline from '@/data/dec12-gray-timeline-cards.json';
import grayDragonEyes from '@/data/dec12-gray-dragon-eyes-cards.json';
import grayBride from '@/data/dec12-gray-bride-cards.json';
import glojoRetired from "@/data/dec12-glojo-black-retired.json";
import glojoBlackWave from "@/data/dec12-glojo-black-wave-cards.json";
import glojoStaging from '@/data/dec12-glojo-staging-cards.json';
import {expect,it} from 'vitest';
import { coverageCues } from './spellCoverageCue';
import {getAllCards,getCardDef,type GameEvent} from '@/engine';
import {type SpellCue,type SpellAnchors} from '../spellShowcase';
import {getParticleProfile,particleBeat,particleQuota,newParticleBudget,PARTICLE_HIGH_LIMIT,PARTICLE_COMPACT_LIMIT} from '../spellParticles';
const anchors:SpellAnchors={hero:s=>({x:s==='player'?120:680,y:s==='player'?390:200}),board:s=>({x:400,y:s==='player'?390:200,width:560}),
 target:()=>({x:615,y:201}),owner:()=> 'ai',flanks:s=>[125,680].map(x=>({x,y:s==='player'?390:200,width:90}))};
const all=getAllCards().filter(c=>!c.retired&&!c.graveyardOnly&&!c.startOfGameContract&&['INSTANT','SORCERY'].includes(c.type));
const cue:SpellCue={kind:'bolt',at:{x:600,y:220},from:{x:100,y:400},glow:'#ef7134',accent:'#ffa863',core:'#ffe8cd',
  motif:'fire',seed:194,scale:1.15,delay:0,signature:'impact',impact:'hit'};
it('gives every playable spell a nonempty particle composition',()=>{
 const removed = [...new Set([...glojoRetired,...grayRetired,...greenRetired,...sheetDec20Retired,...blackManorV2Retired])].map(getCardDef).filter(c=>!c.graveyardOnly&&['INSTANT','SORCERY'].includes(c.type)).length;
 expect(all).toHaveLength(291-removed+[...blackManorV2,...glojoStaging,...glojoBlackWave,...purpleManorWave,...purplePainWave,...grayCore,...grayAdvanced,...grayTrain,...grayTempo,...grayChaos,...grayClockControl,...grayDragon,...grayTimeline,...grayDragonEyes,...grayBride,...midasCards,...midasQueen,...midasSupport,...greenWave,...frostWave,...whiteEdenCards,...emberCards,...timeCards,...soulHarvestCards,...coreColorSpells,...coreColorFollowup,...coreColorTen,...coreColorBatchTwo,...coreColorBatchThree,...coreColorBatchFour,...coreColorBatchFive,...coreColorBatchSix,...coreColorBatchSeven,...coreColorBatchEight, ...coreColorBatchNine, ...coreColorBatchTenNew, ...coreColorBatchEleven, ...coreColorBatchTwelve, ...coreColorBatchThirteen, ...coreColorBatchFourteen, ...coreColorBatchFifteen, ...coreColorBatchSixteen, ...coreColorBatchSeventeen, ...coreColorBatchEighteen, ...coreColorBatchNineteen, ...coreColorBatchTwenty, ...coreColorBatchTwentyOne,...coreColorBatchTwentyTwo].filter(c=>!('retired' in c && c.retired)&&!('graveyardOnly' in c && c.graveyardOnly)&&!('startOfGameContract' in c && c.startOfGameContract)&&['INSTANT','SORCERY'].includes(c.type)).length);
 const forms=new Set<string>();
 for(const card of all){
  const cast:Extract<GameEvent,{type:'SPELL_CAST'}>={type:'SPELL_CAST',id:'particle-'+card.id,playerId:'player',cardId:card.id,instanceId:'c',
   ...(card.targetRequirement==='NONE'?{}:{target:{kind:'MINION',instanceId:'t'}})};
  const cues=coverageCues(card,cast,anchors);
  expect(cues.length,card.id).toBeGreaterThan(0);
  for(const fx of cues){const p=getParticleProfile(fx);forms.add(p.form);
   expect(p.high,card.id).toBeGreaterThanOrEqual(18);
   expect(p.compact,card.id).toBeGreaterThanOrEqual(7);
  }
 }
 expect(forms.size).toBeGreaterThanOrEqual(8);
});
it('spends a fixed frame-wide draw budget with a light compact mode',()=>{
 for(const max of [PARTICLE_HIGH_LIMIT,PARTICLE_COMPACT_LIMIT]){
  const credit=newParticleBudget(max===PARTICLE_COMPACT_LIMIT);
  let drawn=0;
  for(let i=0;i<14;i++)drawn+=particleQuota(cue,max===PARTICLE_COMPACT_LIMIT,credit);
  expect(drawn).toBe(max);
  expect(credit.remaining).toBe(0);
 }
});
it('gives a projectile a trail without displaying a premature hit',()=>{
 expect(particleBeat(cue,130).burst).toBe(0);
 expect(particleBeat(cue,130).flight).toBeGreaterThan(0);
 expect(particleBeat(cue,480).burst).toBeGreaterThan(0);
 expect(particleBeat({...cue,cinematic:'legendaryMeteor'},380).burst).toBe(0);
 expect(particleBeat({...cue,cinematic:'legendaryMeteor'},640).burst).toBeGreaterThan(0);
 expect(particleBeat(cue,1250).burst).toBe(0);
});

it('keeps particle scan, atlas and fling paths off when a cast is reduced motion',async()=>{
 const {drawSpellMotion}=await import('../spellMotion');
 const calls:string[]=[];
 const mock=new Proxy({}, {get:(_,key)=>()=>calls.push(String(key))}) as CanvasRenderingContext2D;
 const credit=newParticleBudget(false);
 drawSpellMotion(mock,{...cue,cinematic:'legendaryMeteor'},120,'high',true,false,credit);
 expect(credit.remaining).toBe(PARTICLE_HIGH_LIMIT);
 expect(calls).not.toContain('drawImage');
 expect(calls).not.toContain('rotate');
});
