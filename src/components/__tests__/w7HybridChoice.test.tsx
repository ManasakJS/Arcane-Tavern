import {act,fireEvent,render,screen} from '@testing-library/react';
import {afterEach,expect,it,vi} from 'vitest';
import {buildCardScenario} from '@/engine/cardPractice';
import {getCardDef,placeMinionInSlot} from '@/engine';
import {LocaleProvider} from '@/i18n/Locale';
import {useGameStore} from '@/store/useGameStore';
import {BoardKeepChoiceModal} from '../BoardKeepChoiceModal';
const original=useGameStore.getState();
afterEach(()=>act(()=>useGameStore.setState(original,true)));
it('offers only legitimate grave cards, supports declining and submits exact instance ID',()=>{
 const s=buildCardScenario(getCardDef('w7-white-010'),71)!;s.players.player.board.fill(null);
 s.players.player.graveyard=[{cardId:'dec11-white-002',instanceId:'chosen'},{cardId:'dec11-white-031',instanceId:'other'},{cardId:'dec11-white-051',instanceId:'too-expensive'},{cardId:'w7-white-001',instanceId:'retired'}];
 s.pendingBoardKeepChoice={outcome:'W7_RETURN',playerId:'player',casterId:'player',sourceInstanceId:'source',casterCardId:'w7-white-010',limit:1,graveCost:4,eligibleInstanceIds:['chosen','other','too-expensive','retired']};
 const resolve=vi.fn();act(()=>useGameStore.setState({resolveBoardKeepChoice:resolve,isAnimating:false,gameMode:'BOT'}));
 render(<LocaleProvider><BoardKeepChoiceModal state={s}/></LocaleProvider>);
 const [a,b,submit]=screen.getAllByRole('button') as HTMLButtonElement[];
 expect(screen.getAllByRole('button')).toHaveLength(3);expect(submit.disabled).toBe(false);
 fireEvent.click(b);expect(a.disabled).toBe(true);fireEvent.click(submit);expect(resolve).toHaveBeenCalledWith(['other']);
});
it('requires a real eligible target for mandatory Chime bonus',()=>{
 const s=buildCardScenario(getCardDef('w7-white-038'),71)!;s.players.player.board.fill(null);
 const a=placeMinionInSlot(s,'player',getCardDef('w7-white-001'),'a',0);
 const b=placeMinionInSlot(s,'player',getCardDef('w7-white-002'),'b',1);
 s.pendingBoardKeepChoice={outcome:'W7_BUFF',playerId:'player',casterId:'player',sourceInstanceId:'source',casterCardId:'w7-white-038',limit:1,casterMustMaximize:true,w7Untap:true,eligibleInstanceIds:[a.instanceId,b.instanceId]};
 const resolve=vi.fn();act(()=>useGameStore.setState({resolveBoardKeepChoice:resolve,isAnimating:false,gameMode:'BOT'}));
 render(<LocaleProvider><BoardKeepChoiceModal state={s}/></LocaleProvider>);
 const [one,two,submit]=screen.getAllByRole('button') as HTMLButtonElement[];
 expect(submit.disabled).toBe(true);fireEvent.click(two);expect(one.disabled).toBe(true);fireEvent.click(submit);expect(resolve).toHaveBeenCalledWith(['b']);
});
