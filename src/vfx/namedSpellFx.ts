import type { SpellCue } from './spellShowcase';

const namedStyles = {
  'dec11-white-052': {sprite:'eden-warning',width:198,lift:-30},
  'dec11-white-054': {sprite:'seven-bells',width:252,lift:-33},
  radiant_smite: { sprite: 'sword', width: 164, lift: -40 },
  'ex-multi-029': { sprite: 'frost-cage', width: 152, lift: -19 },
  'glo-ctl-grn-14': { sprite: 'roots', width: 147, lift: -18 },
  'ex-gray-011': { sprite: 'watch', width: 145, lift: -22 },
  radiant_aegis_x: { sprite: 'shield', width: 149, lift: -32 },
  'red-rework-charcoal-kiln': { sprite: 'furnace', width: 166, lift: -44 },
} as const;

type Style = { sprite: string; width: number; lift: number };
export const namedSpellStyle = (id?: string): Style | undefined =>
  id && Object.prototype.hasOwnProperty.call(namedStyles,id) ? namedStyles[id as keyof typeof namedStyles] : undefined;
const atlas = new Map<string, HTMLImageElement>();
const fellBack = new WeakSet<SpellCue>();

export function usesNamedSpell(cue:SpellCue) {
  switch(cue.cardId){
    case 'dec11-white-052': return cue.kind==='ritual';
    case 'dec11-white-054': return cue.kind==='wave'||cue.kind==='ritual';
    case 'radiant_smite': return cue.kind==='bolt' && cue.impact==='hit';
    case 'ex-multi-029': return cue.kind==='veil' && cue.signature==='rift';
    case 'glo-ctl-grn-14': return cue.kind==='wave' && cue.width!==undefined && cue.width<=150;
    case 'ex-gray-011': return cue.kind==='ritual' && cue.signature==='countdown';
    case 'radiant_aegis_x': return cue.kind==='shield' && cue.signature==='ward';
    case 'red-rework-charcoal-kiln': return cue.kind==='ritual' && cue.signature==='mana';
    default: return false;
  }
}
const tile = 144, frames = 24, cols = 6;
export function prepareNamedSpell(id?: string) {
  const style=namedSpellStyle(id);
  if (!style || typeof Image === 'undefined') return;
  const known = atlas.get(style.sprite); if (known) return known;
  const art = new Image(); art.decoding = 'async';
  art.src = import.meta.env.BASE_URL + 'fx/effekseer/named-' + style.sprite + '.webp';
  atlas.set(style.sprite, art);
  return art;
}

/** The native layer replaces, not overlays, the usual circle/veil. Its
 * transparent composition leaves room for the owner and card details. */
export function drawNamedSpell(ctx:CanvasRenderingContext2D,cue:SpellCue,t:number,compact:boolean):boolean {
  if(!usesNamedSpell(cue)||fellBack.has(cue))return false;
  const style=namedSpellStyle(cue.cardId), art=prepareNamedSpell(cue.cardId);
  if(!style||!art)return false;
  if (!art.complete || art.naturalWidth!==cols*tile || art.naturalHeight!==4*tile) {
    // Let the atlas finish decoding during the short anticipation window.
    // Skip switching mid-cast if the file is slow or unavailable.
    if(!art.complete && t<.13)return true;
    fellBack.add(cue);return false;
  }
  let frame=Math.min(frames-1,Math.max(0,Math.floor(t*(frames-1))));
  if (compact) frame-=frame%2;
  const extent=Math.min(style.width,cue.width ? cue.width*1.35 : style.width)*(compact?.73:1);
  ctx.save();
  ctx.globalCompositeOperation='source-over';
  ctx.drawImage(art,tile*(frame%cols),tile*Math.floor(frame/cols),tile,tile,
    cue.at.x-extent*.5,cue.at.y-extent*.5+style.lift*(compact?.75:1),extent,extent);
  ctx.restore();
  return true;
}
