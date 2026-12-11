import { describe,expect,it } from 'vitest';
import { meteorFrame, METEOR_IMPACT_T, METEOR_DURATION_MS } from '../meteorImpactFx';
const board={x:62,y:108,w:840,h:305};
describe('Meteor Cataclysm presentation',()=>{
 it('builds a falling impact from above the board and starts the wave before damage feedback',()=>{
   const early=meteorFrame(board,.04);
   expect(early.rock.y).toBeLessThan(board.y);
   expect(meteorFrame(board,.19).rock.y).toBeGreaterThan(early.rock.y);
   expect(meteorFrame(board,METEOR_IMPACT_T).rock).toMatchObject({x:early.center.x,y:early.center.y});
   expect(METEOR_IMPACT_T*METEOR_DURATION_MS).toBeLessThan(450);
 });
 it('reaches both creature rows and the board edges in portrait and landscape',()=>{
   for(const b of [board,{x:4,y:200,w:382,h:440}]){
     const wave=meteorFrame(b,.75).wave;
     expect(wave.rx).toBeGreaterThan(b.w/2);
     expect(wave.ry).toBeGreaterThan(b.h/2);
   }
 });
 it('starts the visual without a full-screen flash and finishes without smolder',()=>{
   expect(meteorFrame(board,.15).impact).toBe(0);
   expect(meteorFrame(board,.43).impact).toBeGreaterThan(.5);
   expect(meteorFrame(board,1).impact).toBe(0);
 });
});
