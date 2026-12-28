import {render} from '@testing-library/react';
import {describe,it,expect} from 'vitest';
import {createCardPractice} from '@/engine/cardPractice';
import {dispatchAction} from '@/engine/reducer';
import {SOLAR_WALL_ID} from '@/vfx/solarWall';
import {Battlefield} from '../Battlefield';
import type {ArenaProjectedAnchors,ScreenRect} from '../arena3d';

const rect=(left:number,top:number,width:number,height:number):ScreenRect=>({left,top,width,height,cx:left+width/2,cy:top+height/2});
const row=(y:number)=>Array.from({length:7},(_,i)=>rect(60+i*106,y,92,130));
const altarRow=(y:number)=>Array.from({length:3},(_,i)=>rect(60+i*106,y,65,60));
const projected:ArenaProjectedAnchors={
 stageWidth:900,stageHeight:600,boardRect:rect(40,80,820,440),aiRowRect:rect(60,120,742,130),playerRowRect:rect(60,340,742,130),
 creatures:{ai:row(120),player:row(340)},altarSlots:{ai:altarRow(40),player:altarRow(480)},fields:{ai:rect(810,120,65,105),player:rect(810,340,65,105)},decks:{ai:rect(25,120,30,60),player:rect(25,340,30,60)},graveyards:{ai:rect(25,190,30,60),player:rect(25,410,30,60)},
};
describe('Solar Wall persistent divider',()=>{
 it.each([false,true])('appears for exactly three turns and never takes input (projected=%s)',projectedMode=>{
  const s=createCardPractice(SOLAR_WALL_ID,42)!;
  s.players.player.hand=[{cardId:SOLAR_WALL_ID,instanceId:'wall'}];s.players.player.manaPool.RED=s.players.player.maxManaPool.RED=30;
  const cast=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'wall'}).state;
  const props={isDraggingCard:false,projectedAnchors:projectedMode?projected:null};
  const view=render(<Battlefield gameState={s} {...props}/>);
  expect(view.container.querySelector('[data-solar-wall-present]')).toBeNull();
  for(let i=0;i<3;i++){
    view.rerender(<Battlefield gameState={{...cast,turnNumber:cast.turnNumber+i}} {...props}/>);
    expect(view.container.querySelectorAll('[data-solar-wall-present]')).toHaveLength(1);
    const wall=view.container.querySelector('[data-solar-wall-present]')!;
    expect(wall.getAttribute('aria-hidden')).toBe('true');
    expect(wall.querySelector('img.solar-wall-core')?.getAttribute('src')).toContain('solar-wall-seal.webp');
    if(projectedMode)expect((wall as HTMLElement).style.top).toBe('295px');
  }
  view.rerender(<Battlefield gameState={{...cast,turnNumber:cast.turnNumber+3}} {...props}/>);
  expect(view.container.querySelector('[data-solar-wall-present]')).toBeNull();
 });
});
