import { test } from 'vitest';
import assert from 'node:assert/strict';
import {createW7State, awardNaturalFaith, addW7Faith, spendW7Faith, loseW7Faith, ringW7, addW7Sin, judgmentW7, isW7Card} from '../w7Mechanics';
test('Faith triggers independently once per turn, actual healing only; source state immutable',()=>{
 const initial=createW7State();
 const noHeal=awardNaturalFaith(initial,'HEAL',1,false);assert.equal(noHeal,initial);
 let s=awardNaturalFaith(initial,'HEAL',1,true);
 assert.equal(awardNaturalFaith(s,'HEAL',1,true),s);
 s=awardNaturalFaith(s,'BLOCK_SURVIVED',1,true);
 s=awardNaturalFaith(s,'PEACEFUL_END',1,true);
 assert.equal(s.faith,3); assert.equal(initial.faith,0);
 assert.equal(awardNaturalFaith(s,'HEAL',2,true).faith,4);
});
test('Faith cap and spending, no negative/invented credit',()=>{
 let s=addW7Faith(createW7State(),99);assert.equal(s.faith,10);
 s=awardNaturalFaith(s,'HEAL',4,true);s=spendW7Faith(s,3);
 assert.equal(awardNaturalFaith(s,'HEAL',4,true).faith,7);
 assert.throws(()=>spendW7Faith(s,8));assert.throws(()=>spendW7Faith(s,-1));
 assert.equal(loseW7Faith(createW7State()).faith,0);
});
test('Bell cap 3 over both turns; passes exact thresholds; ring 7 wraps with overflow',()=>{
 let a=ringW7(createW7State(),2,1);assert.equal(a.state.ring,2);
 let b=ringW7(a.state,3,1);assert.equal(b.accepted,1);assert.deepEqual(b.chimes,[{threshold:3,cycle:0}]);
 assert.equal(ringW7(b.state,2,1).accepted,0);
 let c=ringW7(b.state,3,2);assert.equal(c.state.ring,6);assert.deepEqual(c.chimes,[{threshold:5,cycle:0}]);
 let d=ringW7(c.state,3,3);assert.equal(d.state.ring,2);assert.equal(d.state.ringCycle,1);assert.deepEqual(d.chimes,[{threshold:7,cycle:0}]);
 assert.equal(ringW7(d.state,1,4).chimes[0].cycle,1);
});
test('Sin is capped and Judgments consume only sufficient tokens',()=>{
 assert.equal(addW7Sin(2,5),3);assert.equal(judgmentW7(3,2),1);
 assert.throws(()=>judgmentW7(1,2));assert.throws(()=>judgmentW7(2,0));
});
test('W7 ID scope is exactly 40 cards',()=>{
 for(let i=1;i<=40;i++)assert.equal(isW7Card('w7-white-'+String(i).padStart(3,'0')),true);
 for(const id of ['w7-white-000','w7-white-041','w7-white-100','white-001','glo-echo-w7-white-001'])assert.equal(isW7Card(id),false);
});
