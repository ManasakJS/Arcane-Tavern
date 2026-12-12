import { readFileSync, writeFileSync } from 'node:fs';
import { getDeckPreset, getCollectibleCards, getCardDef } from '../src/engine/cardRegistry';
import { maxCopiesPerCard } from '../src/engine/deckRules';
import { validateCustomDeck } from '../src/storage/customDecks';
import plans from '../src/data/bot-preset-plans.json';

const lists = [
  ['variant_white_cleanse','variant_white_light_vault','variant_white_glass_dome','yw_bastion','variant_white_black_lifedrain','variant_white_tofu','variant_white_scarred_wings','variant_white_black_lifedrain','variant_white_scarred_wings','white_deck'],
  ['yellow_deck','variant_yellow_white_walls','yellow_deck','pair_yellow_black','variant_yellow_artillery','variant_yellow_white_walls','yg_chronomech','variant_yellow_artillery','variant_yellow_green_lanes','yellow_deck'],
  ['variant_blue_rebound','blue_deck','variant_blue_codex','variant_blue_rebound','pair_blue_green','variant_blue_red_air','variant_blue_rebound','variant_blue_gray_snowball','variant_blue_waterblades','blue_deck'],
  ['variant_green_hydra','variant_green_venom','pair_black_green','variant_green_hydra','green_deck','variant_green_white_tall','pair_black_green','variant_green_quills','green_deck','green_deck'],
  ['variant_red_kiln_siege','variant_red_forgedeath','pair_red_gray','pair_blue_red','variant_red_forgedeath','variant_red_kiln_siege','red_deck','br_bloodflame','variant_red_kiln_siege','red_deck'],
  ['black_deck','variant_black_manor','variant_black_ossuary','variant_black_pestilence','variant_black_ossuary','variant_yellow_black_skeletal_bastion','variant_black_gray_hourglass_rites','variant_black_ossuary','black_deck','variant_black_manor'],
  ['variant_gray_train','variant_gray_phasing','variant_gray_clockbank','gray_deck','pair_blue_gray','variant_gray_train','variant_gray_phasing','variant_black_gray_hourglass_rites','variant_gray_clockbank','variant_gray_phasing'],
];
const anchors: readonly (string | null)[][] = [
  [null,null,null,null,null,null,null,null,'dec11-white-053','dec11-white-051'],
  ['glo-yel-016',null,'glo-ctl-yel-05',null,'glo-pdf-yel-catapult-crew','glo-ctl-yel-05',null,'glo-pdf-yel-barrage',null,'glo-yel-015'],
  ['dec11-blue-048',null,null,'dec11-blue-048',null,null,'dec11-blue-059',null,'dec12-blue-020','dec11-blue-042'],
  ['dec11-grn-hydra-egg',null,null,'dec11-grn-nestguard-hydra','elven_scout',null,null,'dec11-grn-king-hedgehog','worldspine_behemoth','glo-grn-015'],
  [null,null,null,null,'red-rework-mobile-forge','meteor_cataclysm','red-rework-phoenix',null,'ex-red-029','ex-red-028'],
  [null,'dec12-black-044',null,null,'dec12-black-025',null,null,'dec12-black-032','dec12-purple-eresa-day','dec12-black-086'],
  ['dec12-gray-036',null,null,null,null,'dec12-gray-036',null,'dec12-gray-034','dec12-gray-031','dec12-gray-058'],
];
const hp = [25,30,35,40,45,52,60,70,85,100];
const thresholds = [6,6,5,5,4,4,4]; // zero-based first Hard stage
const story = JSON.parse(readFileSync(process.argv[2] ?? 'src/data/pve-campaign-story.json', 'utf8')) as {number:number; stages:{id:string;npc:string}[]}[];
const collection = getCollectibleCards();
const used = new Set<string>();
const hash = (s:string) => [...s].reduce((n,k)=>Math.imul(n^k.charCodeAt(0),16777619)>>>0,2166136261);
const output = story.flatMap((ch,i)=>ch.stages.map((stage,j)=>{
  const source=lists[i][j], base=getDeckPreset(source);
  const plan=plans[source as keyof typeof plans];
  const ids=[...base.cardIds], colors=validateCustomDeck(ids,getCardDef).colors;
  const contains=(id:string)=>ids.includes(id);
  const anchor=anchors[i][j];
  const keyCards=[...new Set([...(anchor ? [anchor] : []),...plan.keyCards.filter(contains)])];
  const count=(id:string)=>ids.filter(x=>x===id).length;
  const legal=(id:string)=>{
    const card=getCardDef(id);
    return card.collectible&&!card.retired&&!card.graveyardOnly&&
      (card.colors??[]).every(c=>colors.includes(c))&&
      (card.color==='COLORLESS'||card.color==='MULTI'||colors.includes(card.color));
  };
  if(anchor&&!contains(anchor)){
    if(!legal(anchor))throw Error('Invalid signature '+anchor+' for '+stage.id);
    const a=getCardDef(anchor);
    const choices=ids.map((id,index)=>({id,index,card:getCardDef(id)}))
      .filter(x=>!keyCards.includes(x.id))
      .sort((x,y)=>(Number(y.card.type===a.type)*15-Math.abs(y.card.cost-a.cost))-(Number(x.card.type===a.type)*15-Math.abs(x.card.cost-a.cost)));
    if(!choices.length)throw Error('No slot for '+anchor);
    ids[choices[0].index]=anchor;
  }
  // Stage-specific substitutions preserve the preset's colors, type balance,
  // key combo pieces and curve; early rounds prioritize accessible creatures.
  const want=j<3?4:j<7?3:2;
  const swapped = new Set<number>();
  for(let k=0;k<want||used.has(ids.slice().sort().join(','));k++){
    if(k>12)throw Error('Unable to form unique deck '+stage.id);
    const options=ids.map((id,index)=>({id,index,card:getCardDef(id)}))
      .filter(x=>!keyCards.includes(x.id)&&!swapped.has(x.index))
      .sort((a,b)=>{
        const weight=(x:typeof a)=> (j<3?(x.card.cost>5?200:0)+(x.card.rarity==='LEGENDARY'?250:0):0)+hash(stage.id+'-'+k+'-'+x.id+'-'+x.index)%100;
        return weight(b)-weight(a);
      });
    let found=false;
    for(const card of options){
      const replacements=collection.filter(c=>c.id!==card.id&&!keyCards.includes(c.id)&&legal(c.id)&&c.type===card.card.type&&
        Math.abs(c.cost-card.card.cost)<=(j<3?3:2)&&
        count(c.id)<maxCopiesPerCard(c.rarity)&&!['LEGENDARY','EPIC'].includes(c.rarity))
        .sort((a,b)=>{
          const rank=(c:typeof a)=> Math.abs(c.cost-card.card.cost)*20+(j<3?c.cost*7:0)+hash(stage.id+'-'+k+'-'+c.id)%35;
          return rank(a)-rank(b);
        });
      if(!replacements.length)continue;
      ids[card.index]=replacements[0].id;swapped.add(card.index);found=true;break;
    }
    if(!found)throw Error('Not enough valid substitutions for '+stage.id);
  }
  const check=validateCustomDeck(ids,getCardDef);
  if(!check.valid||String(check.colors)!==String(colors))throw Error(stage.id+': '+check.errors.join('; '));
  if(keyCards.some(id=>!contains(id)))throw Error('Missing combo card '+stage.id);
  used.add(ids.slice().sort().join(','));
  return {id:stage.id,npc:stage.npc,chapter:ch.number,stage:j+1,hp:hp[j],
    difficulty:j<thresholds[i]?'normal':'hard',basePresetId:source,colors,styles:plan.styles,keyCards,cardIds:ids};
}));
if(output.length!==70||used.size!==70)throw Error('Expected 70 distinct PvE NPCs');
writeFileSync('src/data/pve-npc-decks.json', JSON.stringify(output,null,2)+'\n');
