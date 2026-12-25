// @vitest-environment node
import {describe,it,expect} from 'vitest';
import {createCardPractice} from '../../src/engine/cardPractice';
import {placeMinionInSlot} from '../../src/engine/effects';
import {getCardDef} from '../../src/engine/cardRegistry';
import {eggId} from '../../src/engine/millionYearCampaign';
import {projectStateForSeat} from '../projection';

describe('Million Year seat projection',()=>{
  it('mirrors delayed slot targets, devour casters, and per-side damage history without exposing enemy egg rolls',()=>{
    const s=createCardPractice(eggId,32)!;
    s.players.ai.myrJobs=[{kind:'tail',left:1,side:'player',slots:[2]}];
    const m=placeMinionInSlot(s,'player',getCardDef(eggId),'public-egg',3);
    m.myrEgg={initialTurns:20,remainingTurns:0};m.myrHatch='million-year-001';
    m.millionYearDevourMarks=[{casterId:'ai',sourceId:'mark'}];m.myrHurt={ai:3,player:2};
    s.players.player.hand.push({cardId:eggId,instanceId:'secret-egg',myrEgg:{initialTurns:20,remainingTurns:15},myrHatch:'million-year-002'});
    const p=projectStateForSeat(s,'ai'),own=p.players.player,enemy=p.players.ai;
    expect(own.myrJobs?.[0].side).toBe('ai');
    expect(enemy.board[3]?.millionYearDevourMarks?.[0].casterId).toBe('player');
    expect(enemy.board[3]?.myrHurt).toEqual({player:3,ai:2});
    expect(enemy.board[3]?.myrHatch).toBeUndefined();
    expect(enemy.hand.some(c=>c.cardId===eggId||c.myrEgg!==undefined||c.myrHatch!==undefined)).toBe(false);
    expect(s.players.player.board[3]?.myrHatch).toBe('million-year-001');
  });
  it('only choice owner receives private Million Year options, even for AI-seat projection',()=>{
    const s=createCardPractice('million-year-016',32)!;
    const prompt={owner:'ai',cardId:'million-year-016',source:'spell',kind:'dig',options:['hand/0']} as const;
    s.pendingBoardKeepChoice={casterId:'ai',playerId:'ai',sourceInstanceId:'spell',casterCardId:'million-year-016',limit:1,outcome:'GRAY_MODE_CHOICE',eligibleInstanceIds:['hand/0'],myr:{...prompt,options:[...prompt.options]}};
    const own=projectStateForSeat(s,'ai').pendingBoardKeepChoice!;
    expect(own.playerId).toBe('player');expect(own.myr?.owner).toBe('player');expect(own.myr?.options).toEqual(['hand/0']);
    const other=projectStateForSeat(s,'player').pendingBoardKeepChoice!;
    expect(other.eligibleInstanceIds).toBeUndefined();expect(other.myr).toBeUndefined();
  });
});
