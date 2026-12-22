import {Flame} from 'lucide-react';
import type {CardDefinition} from '@/engine';
import {useLocale} from '@/i18n/Locale';
const POWER_BY_CARD:Readonly<Partial<Record<string,readonly string[]>>>={
  'dec13-ember-007':['Inferno'],'dec13-ember-009':['Detonate'],'dec13-ember-012':['Detonate'],
  'dec13-ember-013':['Afterburn'],'dec13-ember-014':['Detonate'],'dec13-ember-018':['Detonate'],
  'dec13-ember-025':['Meltdown'],
  'gbr-v2-red-014':['Afterburn'],'gbr-v2-red-055':['Afterburn'],'gbr-v2-red-058':['Afterburn'],'gbr-v2-red-093':['Afterburn'],'gbr-v2-red-094':['Inferno','Afterburn'],'gbr-v2-red-126':['Inferno','Afterburn'],
};
export function EmberCardTags({card}:{card:CardDefinition}){
  const {t}=useLocale();
  if(!card.id.startsWith('dec13-ember-')&&!card.id.startsWith('gbr-v2-red-'))return null;
  const tags:{name:string;description:string}[]=[];
  if(card.emberOverheat)tags.push({name:`Overheat ${card.emberOverheat}`,description:card.id==='gbr-v2-red-073'?t('จ่าย HP เท่านั้น และต้องเหลือ HP อย่างน้อย 1','HP only, leaving at least 1 HP.'):t('เลือกจ่าย Flame หรือ HP ฮีโร่เต็มจำนวนเพื่อเปิดเอฟเฟกต์เพิ่ม การจ่าย HP ไม่นับเป็นดาเมจ','Pay the full cost in either Flame or hero HP. The HP payment is not damage.')});
  if(card.emberMoltenArmor)tags.push({name:`Molten Armor ${card.emberMoltenArmor}`,description:card.id==='gbr-v2-red-124'?t('มอบ Burn เมื่อสร้างดาเมจโดยตรงแก่ครีเชอร์ ไม่จำกัดครั้ง','Applies Burn on direct damage to creatures, no turn limit.'):t('เมื่อดาเมจต่อสู้ถึง HP ตัวนี้ มอบ Burn แก่ครีเชอร์ต้นทาง ครั้งเดียวต่อเทิร์น','When combat damage reaches this creature’s HP, Burn the source creature once per turn.')});
  if(card.emberDesperation)tags.push({name:`Desperation ${card.emberDesperation}`,description:t('มีผลเมื่อ HP ฮีโร่เราไม่เกินเกณฑ์','Active at or below the stated hero HP.')});
  for(const name of POWER_BY_CARD[card.id]??[]){
    const description=name==='Detonate'?t('ลบ Burn แล้วทำดาเมจ 2 ต่อสแต็ก จำกัดตามเพดานการ์ด','Remove Burn and deal two damage per stack, within the card’s cap.'):
      name==='Afterburn'?t('ทำงานครั้งเดียวเมื่อเริ่มเทิร์นเจ้าของถัดไป ถ้ายังอยู่บนสนาม','Triggers once at the start of the next owner turn, if still on the board.'):
      name==='Inferno'?t('ทำงานเมื่อฝั่งศัตรูติด Burn รวมอย่างน้อย 5 สแต็ก','Active while the enemy side has at least five total Burn stacks.'):
      t('เมื่อจบเทิร์นเราและฮีโร่มี Burn อย่างน้อย 5 สแต็กขณะเตาหลอมอยู่','At your end of turn with at least five Burn stacks on your hero while the Sunforge remains.');
    tags.push({name,description});
  }
  if(!tags.length)return null;
  return <div className="mb-1 flex flex-wrap justify-center gap-0.5" aria-label={t('คีย์เวิร์ดจักรวรรดิเถ้าถ่าน','Last Ember keywords')}>
    {tags.map(({name,description})=><span key={name} title={description}
      className="inline-flex items-center gap-0.5 rounded border border-orange-300 bg-red-950 px-1 text-[8px] font-bold text-orange-100">
      <Flame className="h-2 w-2" aria-hidden="true"/>{name}</span>)}
  </div>;
}
