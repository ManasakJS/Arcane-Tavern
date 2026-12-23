// @vitest-environment node
import {expect,it} from 'vitest';
import {createMatch} from '../../src/engine/reducer';
import {computeProjectedPlayOptions} from '../playOptions';
import {projectStateForSeat} from '../projection';
it('projects W7 grave candidates for chooser only and flips queued choice ownership',()=>{
 const {state:s}=createMatch({playerDeckId:'white_deck',aiDeckId:'white_deck',aiDifficulty:'normal',seed:7});
 s.phase='PLAYING';s.players.ai.board.fill(null);
 s.players.ai.graveyard=[{cardId:'dec11-white-002',instanceId:'eligible'},{cardId:'dec11-white-051',instanceId:'expensive'},{cardId:'w7-white-001',instanceId:'retired'}];
 s.pendingBoardKeepChoice={outcome:'W7_RETURN',playerId:'ai',casterId:'ai',sourceInstanceId:'spell',limit:1,graveCost:4,eligibleInstanceIds:['eligible','expensive','retired']};
 s.w7QueuedChoices=[{outcome:'W7_BUFF',playerId:'ai',casterId:'ai',sourceInstanceId:'buff',limit:1,eligibleInstanceIds:['ally']}];
 const projected=projectStateForSeat(s,'ai');
 expect(projected.pendingBoardKeepChoice?.playerId).toBe('player');expect(projected.w7QueuedChoices?.[0].playerId).toBe('player');
 expect(s.w7QueuedChoices[0].playerId).toBe('ai');
 const choice=computeProjectedPlayOptions(s,'ai').boardKeepChoice;
 expect(choice?.outcome).toBe('W7_RETURN');expect(choice?.cardCandidates.map(c=>c.instanceId)).toEqual(['eligible']);expect(choice?.min).toBe(0);expect(choice?.max).toBe(1);
 expect(computeProjectedPlayOptions(s,'player').boardKeepChoice).toBeUndefined();
});
