export type BotReplayFeatures = {
  damage:number;
  board:number;
  manaReserve:number;
  safety:number;
};

export type BotReplayProfile = {
  version:1;
  weights:BotReplayFeatures;
};

export type BotReplayCandidate = BotReplayFeatures & {baselineScore:number};

const features=['damage','board','manaReserve','safety'] as const;
export const limitReplayFeature=(value:number)=>Math.max(-1,Math.min(1,value));

/** Zero by default. A bad or unapproved profile cannot leak data or cast an illegal action. */
export function replayScoreAdjustment(profile:BotReplayProfile|undefined,candidate:BotReplayFeatures):number {
  if (!profile || profile.version!==1 || !profile.weights ||
      features.some(key=>!Number.isFinite(profile.weights[key])||Math.abs(profile.weights[key])>1)) return 0;
  return 4*limitReplayFeature(features.reduce((sum,key)=>sum+profile.weights[key]*limitReplayFeature(candidate[key]),0));
}
