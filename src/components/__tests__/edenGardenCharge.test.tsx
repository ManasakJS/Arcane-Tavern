import {cleanup,render,screen} from '@testing-library/react';
import {afterEach,expect,it} from 'vitest';
import {createMatch,getCardDef,type FieldInstance} from '@/engine';
import {useGameStore} from '@/store/useGameStore';
import {EDEN_GARDEN_ID} from '@/vfx/edenLegendaryNative';
import {FieldZone} from '../FieldZone';
import {BattlefieldCardPreview} from '../BattlefieldCardPreview';
import {MobileCardSheet} from '../MobileCardSheet';

const label=(n:number)=>`พลังรักษาที่สวนกักเก็บ ${n}/80`;
const fixture=()=>{
  const state=createMatch({playerDeckId:'white_deck',aiDeckId:'green_deck',aiDifficulty:'normal',seed:231}).state;
  const field:FieldInstance={instanceId:'eden-garden',cardId:EDEN_GARDEN_ID,biome:'SANCTUARY',ownerId:'player',tapped:false,activatedUsedThisTurn:false};
  state.players.player.field=field;
  return {state,field};
};
afterEach(cleanup);

it.each([false,true])('shows the live Garden reserve on board (3D=%s)',render3DOverlay=>{
  const {state,field}=fixture();
  const face=(f:FieldInstance)=> <FieldZone playerId="player" field={f} gameState={state} isHumanPriority={false} render3DOverlay={render3DOverlay}/>;
  const host=render(face(field));
  expect(screen.getByTitle(label(0)).textContent).toContain('0/80');
  host.rerender(face({...field,edenGardenStoredHealing:80}));
  expect(screen.getByTitle(label(80)).textContent).toContain('80/80');
});

it('shows the reserve on desktop only for the hovered board instance',()=>{
  const card=getCardDef(EDEN_GARDEN_ID);
  const host=render(<BattlefieldCardPreview card={card}/>);
  expect(screen.queryByTitle(label(0))).toBeNull();
  host.rerender(<BattlefieldCardPreview card={card} edenGardenCharges={18}/>);
  expect(screen.getByTitle(label(18)).textContent).toContain('18/80');
});

it('shows the current reserve in the mobile Field inspector',()=>{
  const {state,field}=fixture();
  const original=useGameStore.getState();
  field.edenGardenStoredHealing=28;
  useGameStore.setState({gameState:state,displayState:state,inspectedCard:{cardId:field.cardId,ownerId:field.ownerId,source:'FIELD',instanceId:field.instanceId}});
  const host=render(<MobileCardSheet/>);
  try {
    expect(screen.getByTitle(label(28)).textContent).toContain('28/80');
  } finally {
    host.unmount();
    useGameStore.setState(original);
  }
});
