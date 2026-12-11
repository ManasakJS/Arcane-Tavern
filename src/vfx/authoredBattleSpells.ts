import type { Point } from './types';

/** Alpha-only atlas cells from the approved Blender assets. No board art or UI is baked in. */
const descriptors = {
  'meteor-legend': [336, 195],
  'meteor-epic': [352, 198],
  'ice-wind': [326, 142],
  'ice-crystal': [126, 114],
} as const;
type Layer = keyof typeof descriptors;
export type SpellBounds = { x: number; y: number; w: number; h: number };
type ElementBounds = Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom' | 'width' | 'height'>;
const images = new Map<Layer, HTMLImageElement>();
const clamp = (n: number) => Math.max(0, Math.min(1, n));
const smooth = (n: number) => { const t = clamp(n); return t*t*(3-2*t); };

export const ICE_STORM_MS = 1550;
export const ICE_STORM_ID = 'dec11-blue-029';

export function warmAuthoredSpell(layer: Layer) {
  if (images.has(layer) || typeof Image === 'undefined') return;
  const image = new Image();
  image.decoding = 'async';
  image.src = import.meta.env.BASE_URL + 'fx/effekseer/blender-v1-' + layer + '.webp';
  images.set(layer, image);
}

export function warmIceStorm() {
  warmAuthoredSpell('ice-wind');
  warmAuthoredSpell('ice-crystal');
}

function drawAtlas(ctx:CanvasRenderingContext2D, name:Layer, t:number, b:SpellBounds, small:boolean, opacity=1) {
  const im = images.get(name);
  if (!im?.complete || !im.naturalWidth) return false;
  if (opacity <= .008) return true;
  const [w,h] = descriptors[name];
  const at = clamp(t)*19;
  const index = Math.floor(at);
  const fraction = small ? 0 : at-index;
  const draw = (i:number,a:number) => {
    if (a <= .008) return;
    ctx.globalAlpha = a;
    ctx.drawImage(im,(i % 5)*w,Math.floor(i/5)*h,w,h,b.x,b.y,b.w,b.h);
  };
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  draw(index,opacity*(1-fraction));
  if (fraction > .008) draw(Math.min(19,index+1),opacity*fraction);
  ctx.restore();
  return true;
}

/** Use the same impact anchor as the original targeted cue, not the opposing row. */
export function authoredLegendaryBounds(at:Point, small:boolean):SpellBounds {
  const w = small ? 350 : 570;
  const h = w*720/1280;
  return {x:at.x-w*.5,y:at.y-h*427/720,w,h};
}

export function drawAuthoredLegendary(ctx:CanvasRenderingContext2D, at:Point, t:number, small:boolean) {
  warmAuthoredSpell('meteor-legend');
  return drawAtlas(ctx,'meteor-legend',t,authoredLegendaryBounds(at,small),small,1-smooth((t-.79)/.21));
}

/** Surface crop takes both ranks in update view, independently of global canvas aspect. */
export function surfaceForCreatureSlots(slots:ElementBounds[], host:Pick<DOMRect,'left'|'top'>):SpellBounds | null {
  const visible = slots.filter(r => r.width > 0 && r.height > 0 && Number.isFinite(r.left) && Number.isFinite(r.top));
  if (!visible.length) return null;
  const left = Math.min(...visible.map(r => r.left));
  const top = Math.min(...visible.map(r => r.top));
  return {x:left-host.left,y:top-host.top,w:Math.max(...visible.map(r => r.right))-left,h:Math.max(...visible.map(r => r.bottom))-top};
}

export function drawAuthoredEpic(ctx:CanvasRenderingContext2D,b:SpellBounds,t:number,small:boolean) {
  warmAuthoredSpell('meteor-epic');
  const w = b.w*1.18;
  const h = Math.max(w*.45,b.h*1.48);
  return drawAtlas(ctx,'meteor-epic',t,{
    x:b.x+(b.w-w)/2,y:b.y+b.h/2-h*376/720,w,h,
  },small,1-smooth((t-.77)/.23));
}

export function drawAuthoredIce(ctx:CanvasRenderingContext2D, board:SpellBounds, occupied:SpellBounds[],t:number,small:boolean) {
  warmIceStorm();
  const windPad = board.w*.06;
  const wind = drawAtlas(ctx,'ice-wind',t/.55,{
    x:board.x-windPad,y:board.y-board.h*.14,w:board.w+2*windPad,h:board.h*1.29,
  },small,smooth((t+.04)/.11)*(1-smooth((t-.40)/.25)));
  // The wind sheet contains no crystallized units. Anchor separate crystals to real cards only.
  for (const c of (t>=.39 ? occupied : [])) {
    const w = c.w*(small?1.62:1.74),h = c.h*(small?1.19:1.28);
    drawAtlas(ctx,'ice-crystal',(t-.39)/.61,{x:c.x+(c.w-w)/2,y:c.y+(c.h-h)/2+3,w,h},small,
      .94*smooth((t-.39)/.22)*(1-smooth((t-.76)/.24)));
  }
  return wind;
}
