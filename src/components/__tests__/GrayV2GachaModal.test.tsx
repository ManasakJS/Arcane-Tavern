import {act,fireEvent,render,screen} from '@testing-library/react';
import {afterEach,describe,expect,it,vi} from 'vitest';
import {createMatch} from '@/engine';
import {LocaleProvider} from '@/i18n/Locale';
import {useGameStore} from '@/store/useGameStore';
import {BoardKeepChoiceModal} from '../BoardKeepChoiceModal';

const original=useGameStore.getState();
afterEach(()=>act(()=>useGameStore.setState(original,true)));
function fixture(seconds:number){
 const {state}=createMatch({playerDeckId:'green_deck',aiDeckId:'green_deck',aiDifficulty:'normal',seed:8});
 state.phase='PLAYING';state.clock.remainingMs.player=seconds*1000;
 state.pendingBoardKeepChoice={casterId:'player',playerId:'player',sourceInstanceId:'gacha',casterCardId:'gray-v2-124',
   limit:1,outcome:'GRAY_MODE_CHOICE',casterMustMaximize:true,eligibleInstanceIds:['gray-gacha-stop','gray-gacha-pay'],grayV2GachaPaid:40};
 return state;
}
describe('Gray V2 Gacha choice UX',()=>{
 it('displays actual chance after the previous failed rolls and submits exactly one payment',()=>{
   const resolve=vi.fn();act(()=>useGameStore.setState({resolveBoardKeepChoice:resolve,isAnimating:false,gameMode:'BOT'}));
   render(<LocaleProvider><BoardKeepChoiceModal state={fixture(120)}/></LocaleProvider>);
   expect(screen.getByText(/จ่ายสะสม 40 วินาที.*50%|Paid 40s.*50%/)).toBeTruthy();
   const [stop,pay,confirm]=screen.getAllByRole('button') as HTMLButtonElement[];
   expect(stop.disabled).toBe(false);expect(pay.disabled).toBe(false);expect(confirm.disabled).toBe(true);
   fireEvent.click(pay);fireEvent.click(confirm);expect(resolve).toHaveBeenCalledTimes(1);expect(resolve).toHaveBeenCalledWith(['gray-gacha-pay']);
 });
 it('disables stale pay action if time drops under cost but leaves stop available',()=>{
   const resolve=vi.fn();act(()=>useGameStore.setState({resolveBoardKeepChoice:resolve,isAnimating:false,gameMode:'BOT'}));
   render(<LocaleProvider><BoardKeepChoiceModal state={fixture(9)}/></LocaleProvider>);
   const [stop,pay,confirm]=screen.getAllByRole('button') as HTMLButtonElement[];
   expect(pay.disabled).toBe(true);expect(stop.disabled).toBe(false);fireEvent.click(stop);fireEvent.click(confirm);
   expect(resolve).toHaveBeenCalledWith(['gray-gacha-stop']);
 });
});
