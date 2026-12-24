// Keep selection and in-battle readout aligned with the four actual milestone
// branches in resolveGrayV2TimelinePower. No reward or assignment is chosen here.
import {grayV2TimelineOptions,type GrayV2TimelinePower} from '@/engine/grayV2Timeline';

export function grayV2TimelinePowerPresentation(power:GrayV2TimelinePower,stage:number){
 const name=grayV2TimelineOptions.find(option=>option.id===power)!;
 const last=stage===3;
 let detailTh:string,detailEn:string;
 switch(power){
  case 'ROAR':
   detailTh=`ครีเชอร์ฝ่ายเราทุกตัว +${stage+2}/+${stage+2} ถาวร`;
   detailEn=`All allied creatures permanently gain +${stage+2}/+${stage+2}`;
   break;
  case 'JESTER':
   detailTh=`สุ่มรับ Common, Rare, Epic อย่างละ ${stage+1} ใบ${last?' และ Legendary 1 ใบ':''} ทุกใบค่าร่าย 1`;
   detailEn=`Gain ${stage+1} random cards of each Common, Rare and Epic${last?', plus 1 Legendary':''}; all cost 1`;
   break;
  case 'IDLE':
   detailTh=`AI เล่นแทน 1 เทิร์นฝ่ายเรา; สุ่มรับการ์ด ${stage+3} ใบ (${last?'มีโอกาสได้ Legendary':'ไม่รวม Legendary'})`;
   detailEn=`AI plays for one of your turns; gain ${stage+3} random cards (${last?'Legendary possible':'no Legendary'})`;
   break;
  case 'GIANTS':{
   const min=[1,2,3,5][stage],max=[3,4,5,7][stage],armorMin=stage+3,armorMax=stage+5;
   detailTh=`สุ่มเฟสครีเชอร์ฝ่ายเรา ${min}–${max} ตัวเท่าที่ทำได้ 1 เทิร์น; สุ่มเรียกยักษ์แทนเท่าจำนวนที่เฟสได้ (เกราะ ${armorMin}–${armorMax} ต่อตัว)`;
   detailEn=`Randomly phase ${min}–${max} allied creatures for one turn, as available; summon a random giant for each phased creature (${armorMin}–${armorMax} armor each)`;
   break;
  }
 }
 return {...name,detailTh,detailEn};
}
