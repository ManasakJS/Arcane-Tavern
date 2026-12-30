import {cleanup,render,screen} from '@testing-library/react';
import {afterEach,expect,it} from 'vitest';
import {createMatch,getCardDef,type FieldInstance} from '@/engine';
import {useGameStore} from '@/store/useGameStore';
import {MIDAS_CASTLE_ID} from '@/engine/midasCampaignRules';
import {FieldZone} from '../FieldZone';
import {BattlefieldCardPreview} from '../BattlefieldCardPreview';
import {MobileCardSheet} from '../MobileCardSheet';

function fixture(){
 const state=createMatch({playerDeckId:'variant_yellow_muster',aiDeckId:'yellow_deck',aiDifficulty:'normal',seed:231}).state;
 const field:FieldInstance={instanceId:'castle',cardId:MIDAS_CASTLE_ID,biome:'CITADEL',ownerId:'player',tapped:false,activatedUsedThisTurn:false};
 state.players.player.field=field;state.players.player.midasMoltenGold=46;state.players.player.midasCastleBurn=9;
 return {state,field};
}
afterEach(cleanup);
it.each([false,true])('shows actual Gold and Burn counters on both board layouts (3D=%s)',render3DOverlay=>{
 const {state,field}=fixture();const host=render(<FieldZone playerId="player" field={field} gameState={state} isHumanPriority={false} render3DOverlay={render3DOverlay}/>);
 expect(host.container.querySelector('[data-midas-molten="46"]')?.textContent).toContain('46/100');
 expect(host.container.querySelector('[data-midas-burn="9"]')?.textContent).toContain('9/12');
 host.rerender(<FieldZone playerId="player" field={null} gameState={state} isHumanPriority={false} render3DOverlay={render3DOverlay}/>);
 expect(host.container.querySelector('[data-midas-burn]')).toBeNull();
});
it('includes actual counters in desktop and mobile detail views',()=>{
 const {state,field}=fixture();
 const a=render(<BattlefieldCardPreview card={getCardDef(MIDAS_CASTLE_ID)} field={field} gameState={state}/>);
 expect(a.container.textContent).toContain('46/100');expect(a.container.textContent).toContain('9/12');a.unmount();
 const original=useGameStore.getState();
 useGameStore.setState({gameState:state,displayState:state,inspectedCard:{cardId:field.cardId,ownerId:field.ownerId,source:'FIELD',instanceId:field.instanceId}});
 try{
  const host=render(<MobileCardSheet/>);expect(screen.getByText(/ทองหลอมเหลว 46\/100/)).toBeTruthy();expect(screen.getByText('Burn 9/12')).toBeTruthy();host.unmount();
 }finally{useGameStore.setState(original);}
});
