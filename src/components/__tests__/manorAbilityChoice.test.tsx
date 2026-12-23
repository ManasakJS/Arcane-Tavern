import {act,cleanup,fireEvent,render,screen,within} from '@testing-library/react';
import {afterEach,describe,expect,it,vi} from 'vitest';
import {createMatch,type FieldInstance} from '@/engine';
import {useGameStore} from '@/store/useGameStore';
import {FieldZone} from '../FieldZone';
import {MobileCardSheet} from '../MobileCardSheet';
const original=useGameStore.getState();
afterEach(()=>{cleanup();act(()=>useGameStore.setState(original,true));});
const fixture=()=>{
 const state=createMatch({playerDeckId:'black_deck',aiDeckId:'green_deck',aiDifficulty:'normal',seed:1}).state;
 state.phase='PLAYING';state.turnStep='MAIN_1';state.activePlayer='player';state.players.player.hero.hp=20;
 const field:FieldInstance={instanceId:'manor',cardId:'dec12-black-051',ownerId:'player',biome:'STONE',tapped:false,activatedUsedThisTurn:false};
 state.players.player.field=field;return {state,field};
};
describe('Vampire Manor explicit activation choice',()=>{
 it.each([false,true])('opens a choice on board instead of spending HP automatically, 3D=%s',render3DOverlay=>{
  const {state,field}=fixture(),activate=vi.fn();
  render(<FieldZone playerId="player" field={field} gameState={state} isHumanPriority render3DOverlay={render3DOverlay} onActivateField={activate}/>);
  fireEvent.click(screen.getByRole('button',{name:/Field คฤหาสน์แวมไพร์/}));
  expect(activate).not.toHaveBeenCalled();
  let dialog=screen.getByRole('dialog',{name:'เลือกความสามารถคฤหาสน์แวมไพร์'});
  expect(within(dialog).getByText(/เลขคู่/)).toBeTruthy();
  expect(within(dialog).getByText(/เลขคี่/)).toBeTruthy();
  fireEvent.click(within(dialog).getByRole('button',{name:/ยกเลิก/}));
  expect(activate).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:/Field คฤหาสน์แวมไพร์/}));
  dialog=screen.getByRole('dialog',{name:'เลือกความสามารถคฤหาสน์แวมไพร์'});
  fireEvent.click(within(dialog).getByRole('button',{name:/เอวานเจลีน/}));
  expect(activate).toHaveBeenCalledTimes(1);expect(activate).toHaveBeenCalledWith(field,expect.any(Object),'manor-evangeline');
  expect(screen.queryByRole('dialog',{name:'เลือกความสามารถคฤหาสน์แวมไพร์'})).toBeNull();
 });
 it('respects the shared once-per-turn limit and does not offer a stale choice',()=>{
  const {state,field}=fixture(),activate=vi.fn();
  const view=render(<FieldZone playerId="player" field={field} gameState={state} isHumanPriority onActivateField={activate}/>);
  fireEvent.click(screen.getByRole('button',{name:/Field คฤหาสน์แวมไพร์/}));
  field.activatedUsedThisTurn=true;
  view.rerender(<FieldZone playerId="player" field={field} gameState={state} isHumanPriority onActivateField={activate}/>);
  expect(screen.queryByRole('dialog',{name:'เลือกความสามารถคฤหาสน์แวมไพร์'})).toBeNull();
  expect(activate).not.toHaveBeenCalled();
 });
 it('mobile inspector opens the same explicit picker; Valerian is only selected after confirmation',()=>{
  const {state,field}=fixture(),activate=vi.fn();
  act(()=>useGameStore.setState({gameState:state,displayState:state,inspectedCard:{source:'FIELD',cardId:field.cardId,instanceId:field.instanceId,ownerId:'player'},interaction:{mode:'IDLE'},isAnimating:false,activateAbility:activate}));
  render(<MobileCardSheet/>);
  fireEvent.click(screen.getByRole('button',{name:/เลือกความสามารถคฤหาสน์/}));
  expect(activate).not.toHaveBeenCalled();
  const dialog=screen.getByRole('dialog',{name:'เลือกความสามารถคฤหาสน์แวมไพร์'});
  fireEvent.click(within(dialog).getByRole('button',{name:/วาเลเรียน/}));
  expect(activate).toHaveBeenCalledTimes(1);expect(activate).toHaveBeenCalledWith('FIELD',field.instanceId,'manor-valerian');
 });
});
