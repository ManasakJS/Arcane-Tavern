import {useEffect,useRef} from 'react';
import type {GameState} from '@/engine/types';
import {BLOOD_CONTRACT} from '@/engine/manorBloodContract';
import {contractOpeningOwners,drawContractOpening,warmBloodContract,CONTRACT_INTRO_MS,CONTRACT_REDUCED_MS} from '@/vfx/bloodContract';
const revealed=new Set<string>();
export function BloodContractIntro({state,practiceCardId,ready=true}:{state:GameState;practiceCardId:string|null;ready?:boolean}){
 const ref=useRef<HTMLCanvasElement>(null);
 const owners=contractOpeningOwners(state,practiceCardId),key=owners.join(','),
 practice=practiceCardId===BLOOD_CONTRACT;
 useEffect(()=>{
  if(!ready)return;
  const cv=ref.current;if(!cv||!key||document.hidden)return;
  const matchKey=state.matchId+(practice?':practice':'');
  if(revealed.has(matchKey))return;
  const c=cv.getContext('2d');if(!c)return;
  warmBloodContract();const reduced=!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const visualMark={};let raf=0;const start=performance.now();let began=false;
  const tick=(now:number)=>{
   const w=cv.clientWidth||window.innerWidth,h=cv.clientHeight||window.innerHeight,dpr=Math.min(window.devicePixelRatio||1,w<640?1:2);
   if(cv.width!==Math.round(w*dpr)||cv.height!==Math.round(h*dpr)){cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr);}
   c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,w,h);
   const ms=now-start;if(ms>=(reduced?CONTRACT_REDUCED_MS:CONTRACT_INTRO_MS)||document.hidden)return;
   if(!began){began=true;revealed.add(matchKey);if(revealed.size>96){const first=revealed.values().next().value;if(first!==undefined)revealed.delete(first);}}
   drawContractOpening(c,w,h,key.split(',') as ('player'|'ai')[],ms,reduced,practice,visualMark);
   raf=requestAnimationFrame(tick);
  };
  raf=requestAnimationFrame(tick);return()=>{cancelAnimationFrame(raf);c.clearRect(0,0,cv.width,cv.height);};
 },[state.matchId,key,practice,ready]);
 return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 h-screen w-screen z-[60]" />;
}
