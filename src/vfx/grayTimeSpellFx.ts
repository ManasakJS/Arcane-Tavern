import type { GameEvent, PlayerId } from '@/engine';
import type { Point } from './types';
import type { SpellAnchors, SpellCue } from './spellShowcase';

const width = 320, height = 192, columns = 6, frames = 30;
export const GRAY_TIME_FX_MS = 1667;
export const GRAY_CLAW_ID = 'dec12-gray-051';

const variants = {
  'dec12-gray-027': { scope: 'row', accent: '#e2bc72', core: '#ecf7ff', glow:'#83b9ff' },
  'dec12-gray-029': { scope: 'hero', accent: '#f7cd90', core: '#fcf3da', glow:'#90a9ff' },
  'dec12-gray-032': { scope: 'offer', accent: '#ffd395', core: '#fef7e6', glow:'#86bff7' },
  'dec12-gray-033': { scope: 'reset', accent: '#ffd594', core: '#fdf2dc', glow:'#94cfff' },
  'dec12-gray-036': { scope: 'row', accent: '#ffd18a', core: '#eef6ff', glow:'#8cadf7' },
  'dec12-gray-051': { scope: 'board', accent: '#c0eaff', core: '#ecfbff', glow:'#a17ef5' },
  'dec12-gray-052': { scope: 'board', accent: '#c3f5ff', core: '#f1feff', glow:'#64c5fb' },
  'dec12-gray-059': { scope: 'board', accent: '#e7c2ff', core: '#fff1ff', glow:'#8d8bff' },
} as const;
type TimeId = keyof typeof variants;
type Scope = typeof variants[TimeId]['scope'];
const isTimeId = (id: string | undefined): id is TimeId =>
  id != null && Object.prototype.hasOwnProperty.call(variants, id);
const keepDecoded = 3;
const atlas = new Map<TimeId, HTMLImageElement>();

/** Assets are decoded on first use, not part of initial load. A four-spell sequence
 * cannot retain eight decoded textures on a low-memory phone. */
export function warmGrayTimeSpell(id?: string) {
  if (!isTimeId(id) || typeof Image === 'undefined') return;
  const old = atlas.get(id);
  if (old) {
    atlas.delete(id);
    atlas.set(id, old);
    return old;
  }
  const image = new Image();
  image.decoding = 'async';
  image.src = import.meta.env.BASE_URL + 'fx/blender-gray-' + id.slice(-3) + '.webp';
  atlas.set(id,image);
  if (atlas.size > keepDecoded) {
    const oldest = atlas.keys().next();
    if (!oldest.done) atlas.delete(oldest.value);
  }
  return image;
}

const mid = (a: Point | null,b: Point | null): Point | null =>
  a && b ? {x:(a.x+b.x)/2,y:(a.y+b.y)/2} : a ?? b;
const opponent = (side: PlayerId): PlayerId => side === 'player' ? 'ai' : 'player';
const visualSeed = (id: string) => Array.from(id).reduce((v,c) => Math.imul(v,31) + c.charCodeAt(0), 0) >>> 0;

function cueFor(id: TimeId, owner: PlayerId, sourceId: string, anchors: Pick<SpellAnchors,'hero'|'board'>): SpellCue | undefined {
  const {scope,glow,accent,core} = variants[id];
  const own = anchors.board(owner), foe = anchors.board(opponent(owner));
  const center = mid(own,foe);
  // A negotiation is not a heal, and a hero reset is not a board strike. Keep
  // both cues free of engine impact, damage particles, and card hit reactions.
  const at = scope === 'row' ? own : scope === 'hero' ? anchors.hero(owner) ?? own
    : scope === 'offer' ? mid(own, anchors.hero(owner)) ?? center : center;
  if (!at) return;
  const size = scope === 'row' ? own?.width : scope === 'hero' ? 168
    : scope === 'offer' ? 238 : Math.max(own?.width ?? 0,foe?.width ?? 0);
  return {
    cinematic:'grayTime', kind:scope === 'hero' || scope === 'offer' || scope === 'reset' ? 'ritual' : 'wave',
    signature:scope === 'hero' || scope === 'reset' ? 'restore' : scope === 'offer' ? 'invoke' : 'rift',
    motif:'time', cardId:id, at, width:size || 360, delay:0, scale:1.16, glow,accent,core, seed:visualSeed(sourceId),
  };
}

/** undefined means an ordinary spell; [] means a handled schedule with no hit before impact. */
export function planGrayTimeSpellCast(
  cast: Pick<Extract<GameEvent,{type:'SPELL_CAST'}>,'cardId'|'id'|'playerId'>,
  anchors: Pick<SpellAnchors,'hero'|'board'>,
): SpellCue[] | undefined {
  if (!isTimeId(cast.cardId)) return;
  if (cast.cardId === GRAY_CLAW_ID) return [];
  const cue = cueFor(cast.cardId,cast.playerId,cast.id,anchors);
  return cue ? [cue] : [];
}

export function planGrayClawImpact(
  event: { readonly cardId:string; readonly playerId:PlayerId; readonly id:string },
  anchors: Pick<SpellAnchors,'hero'|'board'>,
): SpellCue | undefined {
  return event.cardId === GRAY_CLAW_ID ? cueFor(GRAY_CLAW_ID,event.playerId,event.id,anchors) : undefined;
}

const bounds = (x: number, lo: number, hi: number) => Math.min(Math.max(x,lo),Math.max(lo,hi));
const isSmall = (scope: Scope) => scope === 'hero' || scope === 'offer';
export function drawGrayTimeSpell(ctx:CanvasRenderingContext2D,cue:SpellCue,elapsed:number,reduced:boolean) {
  if (!isTimeId(cue.cardId)) return;
  const {scope} = variants[cue.cardId];
  const t = elapsed / (reduced ? 390 : GRAY_TIME_FX_MS);
  if (t<0 || t>=1) return;
  const vw = ctx.canvas?.clientWidth || ctx.canvas?.width || 960;
  const vh = ctx.canvas?.clientHeight || ctx.canvas?.height || 540;
  const nominal = cue.width ?? 360;
  const maxW = Math.min(vw*.98,vh*(scope === 'row' ? 1.76 : 1.56));
  const w = Math.min(maxW,Math.max(isSmall(scope) ? 145 : 246,nominal * (scope === 'row' ? 1.19 : 1.08)));
  const h = w * height / width * (scope === 'row' ? .75 : .96);
  const x = bounds(cue.at.x,w*.51,vw-w*.51);
  const y = bounds(cue.at.y,h*.51,vh-h*.51);
  const img = reduced ? undefined : atlas.get(cue.cardId);
  ctx.save();
  if (img?.complete && img.naturalWidth === width*columns && img.naturalHeight === height*Math.ceil(frames/columns)) {
    // This is one texture read per frame, no post process / scene / particles on the phone.
    const i = Math.min(frames-1, Math.floor(t*frames));
    ctx.drawImage(img,(i%columns)*width,Math.floor(i/columns)*height,width,height,x-w*.5,y-h*.5,w,h);
  } else {
    // Static geometry fades rather than moving or pulsing, also used when images are cold.
    const alpha = Math.sin(Math.PI*t)*.78;
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = cue.glow;
    ctx.lineWidth = 1.65;
    ctx.beginPath();ctx.ellipse(x,y,w*.35,h*.26,0,0,Math.PI*2);ctx.stroke();
    ctx.strokeStyle = cue.accent;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.ellipse(x,y,w*.29,h*.207,0,0,Math.PI*2);ctx.stroke();
  }
  ctx.restore();
}
