import { getAiRuntimeSync, loadAiRuntime } from '../store/lobbyLazyModules';
import { learnReplayProfile, type NumericReplayDecision,type NumericReplayMatch } from '../engine/replayPreferenceLearner.mjs';
import type { BotReplayProfile } from '../engine/botReplayProfile';
import type { CardInstance, GameAction, GameState, MinionInstance, PlayerId, PlayerState, TargetRef } from '../engine/types';

const KEY='arcane-local-bot-replay-v1';
const MAX_GAMES=20;
const MAX_DECISIONS=6;
const MIN_TRAINING_GAMES=12;
type Saved={enabled:true;sets:NumericReplayMatch[];profile?:BotReplayProfile};
type Snapshot={view:GameState;observed:GameAction};
type StoragePort=Pick<Storage,'getItem'|'setItem'|'removeItem'>;
const flip=(id:PlayerId):PlayerId=>id==='player'?'ai':'player';
const flipPair=<T>(x:Record<PlayerId,T>):Record<PlayerId,T>=>({player:x.ai,ai:x.player});
const masked=(cards:CardInstance[],prefix:string)=>cards.map((_,i)=>({cardId:'squire_token',instanceId:'forecast-'+prefix+'-'+i}));
function flipMinion(m:MinionInstance):MinionInstance {
  return {...m,ownerId:flip(m.ownerId),darkChainsCasters:m.darkChainsCasters?.map(flip),
    pendingEndTurnArmor:m.pendingEndTurnArmor?.map(a=>({...a,ownerId:flip(a.ownerId)}))};
}

/** Only a local player's legal main-phase choices are eligible. This never
 * reads hidden opponents' card identities or any deck order. */
export function viewPlayerReplayDecision(s:GameState):GameState {
  function view(player:PlayerState,as:PlayerId):PlayerState {
    return {...player,id:as,hero:{...player.hero,playerId:as},
      field:player.field&&{...player.field,ownerId:as},board:player.board.map(m=>m&&flipMinion(m)),
      phasedOut:player.phasedOut.map(p=>({...p,minion:flipMinion(p.minion)})),
      whiteZones:player.whiteZones?.map(z=>({...z,caster:flip(z.caster)})),
      hand:as==='ai'?player.hand:masked(player.hand,'opponent-hand'),
      deck:masked(player.deck,as+'-deck')};
  }
  return {...s,matchId:'bot-replay-local',rngState:Math.imul(s.turnNumber+1,0x45d9f3b)>>>0,
    activePlayer:flip(s.activePlayer),firstPlayer:flip(s.firstPlayer),
    lastFieldPlayedBy:s.lastFieldPlayedBy&&flip(s.lastFieldPlayedBy),
    pendingBoardKeepChoice:undefined,pendingDrawHandChoice:undefined,combat:null,
    players:{ai:view(s.players.player,'ai'),player:view(s.players.ai,'player')},
    whiteCovenants:s.whiteCovenants?.map(x=>({...x,caster:flip(x.caster)})),
    searingCenterAuras:s.searingCenterAuras?.map(x=>({...x,sourcePlayerId:flip(x.sourcePlayerId)})),
    clock:{...s.clock,activeClockPlayer:s.clock.activeClockPlayer&&flip(s.clock.activeClockPlayer),
      remainingMs:flipPair(s.clock.remainingMs),ownerTurnElapsedMs:s.clock.ownerTurnElapsedMs&&flipPair(s.clock.ownerTurnElapsedMs)},
    stats:{...s.stats,cardsPlayed:flipPair(s.stats.cardsPlayed),damageDealt:flipPair(s.stats.damageDealt),
      minionsDestroyed:flipPair(s.stats.minionsDestroyed)}};
}

const flipTarget=(t:TargetRef|undefined)=>t?.kind==='HERO'?{...t,playerId:flip(t.playerId)}:t;
function playerMainAction(a:GameAction):GameAction|undefined {
  if(a.type==='TICK_CLOCK'||a.playerId!=='player')return;
  if(a.type==='PLAY_CARD')return {...a,playerId:'ai',target:flipTarget(a.target),
    boardSlotPair:a.boardSlotPair&&{...a.boardSlotPair,side:a.boardSlotPair.side==='BOTH'?'BOTH':flip(a.boardSlotPair.side)}};
  if(a.type==='ACTIVATE_ABILITY'||a.type==='USE_GRAVEYARD_RESOURCE')return {...a,playerId:'ai',target:flipTarget(a.target)};
  if(a.type==='ENTER_COMBAT'||a.type==='END_TURN')return {...a,playerId:'ai'};
}
const actionKey=(a:GameAction)=>JSON.stringify(a,(_key,v:unknown)=>v&&typeof v==='object'&&!Array.isArray(v)
  ? Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))):v);

export function selectLocallyApprovedProfile(sets:NumericReplayMatch[],previous?:BotReplayProfile):BotReplayProfile|undefined {
  if(sets.length<MIN_TRAINING_GAMES)return previous;
  try{
    const trial=learnReplayProfile({version:1,matches:sets});
    const h=trial.report.holdout;
    if(h.matches>=3 && h.decisions>=6 && h.learnedCorrect>=h.baselineCorrect+2 &&
        h.learnedMatchMeanAccuracy>=h.baselineMatchMeanAccuracy+0.08)return trial.profile;
  }catch{ /* Invalid samples never activate new weights. */ }
  return previous;
}

export function createLocalBotReplayLearner(
  getStorage:()=>StoragePort|undefined=()=>typeof localStorage!=='undefined'?localStorage:undefined,
  defer:(work:()=>void)=>void=work=>{setTimeout(work,32);},
) {
  let loaded=false;
  let saved:Saved|undefined;
  let generation=0;
  let match:string|undefined;
  let samples:Snapshot[]=[];
  let observedTurn=-1;
  const listeners=new Set<()=>void>();
  function read() {
    if(loaded)return saved;
    loaded=true;
    try{
      const contents=getStorage()?.getItem(KEY);
      const v=contents&&JSON.parse(contents) as Saved;
      if(v&&v.enabled===true&&Array.isArray(v.sets)&&v.sets.length<=MAX_GAMES)saved=v;
    }catch{ /* Browser private mode/storage restrictions leave learning disabled. */ }
    return saved;
  }
  function save(next:Saved|undefined){
    saved=next; loaded=true;
    try { if(next)getStorage()?.setItem(KEY,JSON.stringify(next)); else getStorage()?.removeItem(KEY); }
    catch{ /* in-memory this session only */ }
    for(const notify of listeners)notify();
  }
  function discard(){match=undefined;samples=[];observedTurn=-1;}
  return {
    enabled:()=>Boolean(read()),
    subscribe(notify:()=>void){listeners.add(notify);return ()=>{listeners.delete(notify);};},
    status:()=>({enabled:Boolean(read()),matches:saved?.sets.length??0,active:Boolean(saved?.profile)}),
    profile:()=>read()?.profile,
    setEnabled(on:boolean){
      generation++;discard();
      if(on)save({enabled:true,sets:[]}); else save(undefined);
    },
    discard,
    record(s:GameState,a:GameAction) {
      if(!read()||s.phase!=='PLAYING'||s.activePlayer!=='player'||s.pendingBoardKeepChoice||s.pendingDrawHandChoice||
         (s.turnStep!=='MAIN_1'&&s.turnStep!=='MAIN_2'))return;
      const observed=playerMainAction(a); if(!observed)return;
      if(match!==s.matchId){discard();match=s.matchId;}
      if(samples.length>=MAX_DECISIONS || s.turnNumber===observedTurn)return;
      samples.push({view:viewPlayerReplayDecision(s),observed});observedTurn=s.turnNumber;
    },
    finish(result:GameState){
      if(!read()||result.phase!=='GAME_OVER'||match!==result.matchId)return;
      const queue=samples;discard();
      // Do not train on concessions, clock expiry, or obviously unsuccessful games.
      if(result.winner!=='PLAYER_WIN'||result.endReason!=='HP_ZERO'||!queue.length)return;
      const epoch=generation;
      const decisions:NumericReplayDecision[]=[];
      function processNext(){
        if(epoch!==generation||!saved)return;
        const aiRuntime=getAiRuntimeSync();
        if(!aiRuntime){
          void loadAiRuntime().then(()=>{if(epoch===generation&&saved)defer(processNext);}).catch(()=>{});
          return;
        }
        const entry=queue.shift();
        if(entry){
          try{
            const options=aiRuntime.inspectReplayTurnOptions(entry.view,entry.view.aiDifficulty);
            const key=actionKey(entry.observed);
            const preferredIndex=options.findIndex(row=>actionKey(row.action)===key);
            if(options.length>=2&&preferredIndex>=0)decisions.push({candidates:options.map(row=>row.features),preferredIndex});
          }catch{ /* An unsupported turn is not a training signal. */ }
          defer(processNext);return;
        }
        if(!decisions.length)return;
        const sets=[...saved.sets,{decisions}].slice(-MAX_GAMES);
        const profile=selectLocallyApprovedProfile(sets,saved.profile);
        save({enabled:true,sets,profile});
      }
      defer(processNext);
    },
  };
}

export const localBotReplay=createLocalBotReplayLearner();
