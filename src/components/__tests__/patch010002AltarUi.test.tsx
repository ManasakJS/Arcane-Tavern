import {act,fireEvent,render,screen,cleanup} from '@testing-library/react';
import {afterEach,describe,expect,it,vi} from 'vitest';
import {createCardPractice} from '@/engine/cardPractice';
import {useGameStore} from '@/store/useGameStore';
import {LocaleProvider} from '@/i18n/Locale';
import {GameBoard} from '../GameBoard';

vi.mock('../arena3d',async(importOriginal)=>{
  const actual=await importOriginal<typeof import('../arena3d')>();
  return {...actual,Arena3DCanvas:()=>null,SunMoonDial:()=>null,CombatEmblem3DOverlay:()=>null};
});
const original=useGameStore.getState();
afterEach(()=>{cleanup();act(()=>useGameStore.setState(original,true));});

describe('Patch 0.10002 Altar HUD',()=>{
  it('renders actual Altar occupying its own slot, inspect without casting, and clears it after resolution',()=>{
    const s=createCardPractice('million-year-004',53)!;
    s.players.player.altars=[{cardId:'million-year-004',instanceId:'amber'},null,null];
    s.players.ai.altars=[null,{cardId:'ccr-blue-141',instanceId:'grade-f',remaining:3},null];
    act(()=>useGameStore.setState({gameState:s,displayState:s,gameMode:'BOT',isAnimating:false,settings:{...original.settings,fxQuality:'low'}}));
    const view=render(<LocaleProvider><GameBoard/></LocaleProvider>);
    const own=view.container.querySelector('[data-board-side="player"][data-slot-kind="ALTAR"][data-slot-index="0"] button');
    const opposing=view.container.querySelector('[data-board-side="ai"][data-slot-kind="ALTAR"][data-slot-index="1"] button');
    expect(own).toBeTruthy();expect(opposing?.textContent).toContain('3/4');
    fireEvent.click(own!);
    expect(useGameStore.getState().inspectedCard).toMatchObject({source:'ALTAR',cardId:'million-year-004',ownerId:'player'});
    expect(screen.getByRole('dialog').textContent).toMatch(/เสียงเพรียกแห่งมหาอำพัน|Ancient Amber/);
    const next={...s,players:{...s.players,player:{...s.players.player,altars:[null,null,null]}}};
    act(()=>useGameStore.setState({displayState:next,gameState:next,inspectedCard:null}));
    expect(view.container.querySelector('[data-board-side="player"][data-slot-kind="ALTAR"][data-slot-index="0"] button')).toBeNull();
  });
});
