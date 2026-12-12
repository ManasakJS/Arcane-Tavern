import type { BotReplayCandidate, BotReplayProfile } from './botReplayProfile';
export type NumericReplayDecision={candidates:BotReplayCandidate[];preferredIndex:number};
export type NumericReplayMatch={decisions:NumericReplayDecision[]};
type Metrics={matches:number;decisions:number;baselineCorrect:number;learnedCorrect:number;
baselineAccuracy:number;learnedAccuracy:number;baselineMatchMeanAccuracy:number;learnedMatchMeanAccuracy:number};
export function learnReplayProfile(data:{version:1;matches:NumericReplayMatch[]}):
{profile:BotReplayProfile;report:{train:Metrics;holdout:Metrics}};
