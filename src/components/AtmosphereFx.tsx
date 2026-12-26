import { drawAuthoredEpic, drawAuthoredIce, ICE_STORM_ID, ICE_STORM_MS, surfaceForCreatureSlots, warmAuthoredSpell, warmIceStorm, type SpellBounds } from '@/vfx/authoredBattleSpells';
import { prepareEffekseerLayer } from '@/vfx/effekseerSprites';
import { useEffect, useRef } from 'react';
import { getOpponentId, type GameEvent, type PlayerId } from '@/engine';
import { useGameStore } from '@/store/useGameStore';
import {allowLegendaryEvent} from '@/vfx/legendaryAnimationPolicy';
import { drawMeteorCataclysm, prepareCataclysmGrains, METEOR_DURATION_MS } from '@/vfx/meteorImpactFx';

const palette = {
  sweep: ['255,152,47', '255,226,143'],
  meteor: ['255,111,74', '255,211,142'],
  inferno: ['243,74,37', '255,189,87'],
  wildfire: ['255,175,53', '255,241,149'],
  blood: ['223,61,112', '255,166,178'],
  frost: ['91,206,250', '190,247,255'],
  day: ['244,172,66', '255,225,144'],
  night: ['112,151,255', '202,207,255'],
} as const;
type Style = keyof typeof palette;
type Cue = { style: Style; side?: PlayerId; cinematicMeteor?: boolean; cinematicIce?: boolean };
type Scene = Cue & { started: number; geometry?: { key: string; board: SpellBounds; occupied: SpellBounds[] } };

export function atmosphereCue(event: GameEvent): Cue | undefined {
  if (event.type === 'TIME_OF_DAY_CHANGED') return { style: event.to === 'DAY' ? 'day' : 'night' };
  if (event.type === 'METEOR_IMPACT') return { style: 'meteor', ...(event.cardId==='meteor_cataclysm' ? { cinematicMeteor:true } : {}) };
  if (event.type === 'SPELL_CAST') {
    if (event.cardId === ICE_STORM_ID) return { style: 'frost', cinematicIce: true };
    if (event.cardId === 'flame_sweep') return { style: 'sweep', side: getOpponentId(event.playerId) };
  }
  if (event.type === 'BATTLECRY_TRIGGERED') {
    const style = event.cardId === 'inferno_hellkite' ? 'inferno'
      : event.cardId === 'wildfire_behemoth' ? 'wildfire'
      : event.cardId === 'leviathan_tempest' ? 'frost' : null;
    if (style) return { style, side: getOpponentId(event.playerId) };
  }
  if (event.type === 'ABILITY_ACTIVATED' && event.cardId === 'bloodflame_reaver' &&
      event.abilityId === 'blood_pact_burn' && event.target?.kind === 'MINION') {
    return { style: 'blood', side: getOpponentId(event.playerId) };
  }
}

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const smooth = (n: number) => {
  const u = clamp(n);
  return u * u * (3 - 2 * u);
};
const stage = (t: number, begin: number, end: number) => smooth((t - begin) / (end - begin));
const noise = (n: number) => {
  const v = Math.sin(n * 753.7) * 5131.7;
  return v - Math.floor(v);
};
const rgba = (rgb: string, a: number) => `rgba(${rgb},${clamp(a)})`;

function draw(ctx: CanvasRenderingContext2D, scene: Scene, x: number, y: number, w: number, h: number, t: number, low: boolean, sprite?: HTMLImageElement) {
  const [color, core] = palette[scene.style];
  const center = x + w / 2;
  const middle = y + h / 2;
  const span = Math.min(w, h * 3.6);
  const strength = low ? .58 : 1;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';

  const stamp = (cx: number, cy: number, width: number, height: number, opacity: number, angle = 0, reverse = false) => {
    if (!sprite?.complete || !sprite.naturalWidth || opacity <= .01) return;
    const scale = Math.min(width / sprite.naturalWidth, height / sprite.naturalHeight);
    const sw = sprite.naturalWidth * scale;
    const sh = sprite.naturalHeight * scale;
    ctx.save();
    ctx.globalAlpha = clamp(opacity * strength);
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    if (reverse) ctx.scale(-1, 1);
    ctx.drawImage(sprite, -sw / 2, -sh / 2, sw, sh);
    ctx.restore();
  };

  const light = (cx: number, cy: number, rx: number, ry: number, alpha: number) => {
    if (alpha <= .01) return;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(rx, ry);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, rgba(core, alpha * strength * .59));
    g.addColorStop(.37, rgba(color, alpha * strength * .35));
    g.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  };

  const ripple = (cx: number, cy: number, rx: number, ry: number, alpha: number) => {
    if (alpha <= .01) return;
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2);
    ctx.strokeStyle = rgba(color, alpha * strength * .27);
    ctx.lineWidth = low ? 4 : 8;
    ctx.stroke();
    ctx.strokeStyle = rgba(core, alpha * strength);
    ctx.lineWidth = low ? 1.3 : 2.1;
    ctx.stroke();
  };

  const sparks = (cx: number, cy: number, age: number, seed: number, amount: number, spread = 1) => {
    if (age <= 0 || age >= 1) return;
    for (let i = 0; i < (low ? Math.ceil(amount / 3) : amount); i++) {
      const n = i + seed * 11;
      const lag = noise(n * 2 + 8) * .28;
      const u = clamp((age - lag) / (1 - lag));
      const opacity = stage(u, 0, .09) * (1 - stage(u, .12, 1)) * strength;
      if (opacity <= .018) continue;
      const a = noise(n * 3 + 3) * Math.PI * 2;
      const k = 1 - (1 - u) ** 2.4;
      const r = (.18 + noise(n * 5 + 1) * .82) * span * spread;
      const xx = Math.cos(a) * r;
      const yy = Math.sin(a) * r * .43;
      const sx = cx + xx * k;
      const sy = cy + yy * k + h * .16 * u * u;
      const tail = .012 + noise(n * 4 + 2) * .085 * (1 - u);
      ctx.beginPath();
      ctx.moveTo(sx - xx * tail, sy - yy * tail);
      ctx.lineTo(sx, sy);
      ctx.lineWidth = .9 + noise(n * 7) * 1.9;
      ctx.lineCap = 'round';
      ctx.strokeStyle = rgba(i % 3 === 0 ? core : color, opacity * .91);
      ctx.stroke();
    }
  };

  const impact = (cx: number, cy: number, start: number, size: number, seed: number) => {
    const u = (t - start) / (1 - start);
    if (u <= 0 || u >= 1) return;
    const speed = 1 - (1 - u) ** 2.65;
    const fade = (1 - u) ** 1.48 * stage(u, 0, .09);
    light(cx, cy, span * (.07 + .27 * speed) * size, h * (.12 + .26 * speed) * size, fade * .76);
    ripple(cx, cy, span * (.035 + .31 * speed) * size, h * (.025 + .27 * speed) * size, fade * .86);
    if (!low) ripple(cx, cy, span * (.027 + .24 * speed) * size, h * (.02 + .2 * speed) * size, fade * .32);
    sparks(cx, cy, u, seed, 21, .32 * size);
  };

  if (!scene.side && scene.style !== 'meteor') {
    const p = stage(t, .02, .91);
    const opacity = stage(t, .02, .32) * (1 - stage(t, .52, 1));
    const cy = middle + h * (scene.style === 'night' ? -.04 : .04) * (1 - p);
    light(center, cy, w * (.18 + .34 * p), h * (.22 + .22 * p), opacity * .37);
    stamp(center, cy, w * (.35 + .58 * p), h * (.50 + .54 * p), opacity * .98, (1 - p) * .14);
    ripple(center, cy, w * (.13 + .35 * p), h * (.10 + .24 * p), opacity * .60);
    if (!low) ripple(center, cy, w * (.095 + .33 * p), h * (.055 + .19 * p), opacity * .36);
    sparks(center, cy, (t - .18) / .82, 8, 40, .7);
  } else if (scene.style === 'sweep' || scene.style === 'frost') {
    const frost = scene.style === 'frost';
    const p = stage(t, .02, .74);
    const alpha = stage(t, .015, .2) * (1 - stage(t, .57, .97));
    const head = (v: number) => x + w * (frost ? .98 - .96 * v : .02 + .96 * v);
    const cy = middle - h * .13 * Math.sin(Math.PI * p);
    const width = Math.min(w * .79, h * 3.8);
    const height = h * 1.18;
    light(head(p), cy, width * .54, h * .46, alpha * .54);
    if (!low) stamp(head(stage(t - .07, .02, .74)), cy + h * .12, width * .85, height, alpha * .39, frost ? .13 : -.08, frost);
    stamp(head(p), cy, width, height, alpha, frost ? .06 : -.09, frost);
    for (let i = 0; i < 3; i++) impact(head(.28 + .24 * i), middle, .29 + .12 * i, frost ? .70 : .8, 2 + i);
  } else if (scene.style === 'meteor') {
    for (let i = 0; i < (low ? 2 : 3); i++) {
      const start = .05 + .15 * i;
      const arrival = start + .37;
      const u = stage(t, start, arrival);
      const cx = x + w * (.22 + i * (low ? .54 : .28));
      const cy = middle + (i % 2 - .5) * h * .24;
      const alpha = stage(t, start, start + .16) * (1 - stage(t, arrival, arrival + .22));
      const falling = u ** 1.4;
      stamp(cx - span * .29 * (1 - falling), cy - h * .85 * (1 - falling), span * (.39 + .12 * u), h * 1.45, alpha);
      impact(cx, cy, arrival - .035, i === 1 ? 1.17 : .86, i + 5);
    }
  } else if (scene.style === 'wildfire') {
    for (let i = 0; i < 3; i++) {
      const start = .10 + i * .105;
      const p = stage(t, start, .82);
      const alpha = stage(t, start, start + .22) * (1 - stage(t, .66, 1));
      const cx = x + w * (.16 + .34 * i);
      stamp(cx, middle, Math.min(w * .34, h * 1.65) * (.49 + p * .51), h * (.38 + .82 * p), alpha, -.10 + i * .12);
      impact(cx, middle, start + .16, .82, i + 9);
    }
  } else {
    const blood = scene.style === 'blood';
    const p = stage(t, .07, .84);
    const alpha = stage(t, .04, .28) * (1 - stage(t, .60, 1));
    const height = h * (blood ? 1.54 : 1.53);
    light(center, middle, span * .6, h * .72, alpha * (blood ? .54 : .80));
    if (!low) stamp(center, middle + h * .18, span * (.52 + .62 * p), height, alpha * .36, blood ? -.12 : .08);
    stamp(center, middle, span * (.55 + .64 * p), height * (.66 + .34 * p), alpha, (blood ? -.26 : .13) * (1 - p));
    for (let i = 0; i < 3; i++) {
      impact(x + w * [.5, .24, .76][i], middle, .25 + i * .10, i === 0 ? 1.45 : .85, i + 13);
    }
  }
  ctx.restore();
}

export function AtmosphereFx({ quality }: { quality: 'low' | 'high' }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const cv = ref.current;
    const host = cv?.parentElement;
    const ctx = cv?.getContext('2d');
    if (!cv || !host || !ctx) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    const scenes: Scene[] = [];
    if (!reduce.matches && quality === 'high') { warmIceStorm(); warmAuthoredSpell('meteor-epic'); }
    const sprites = new Map<Style, HTMLImageElement>();
    const loadSprite = (style: Style) => {
      if (sprites.has(style)) return;
      const image = new Image();
      image.decoding = 'async';
      image.src = `${import.meta.env.BASE_URL}fx/atmosphere/${style}.webp`;
      sprites.set(style, image);
    };
    if (quality === 'high' && !reduce.matches) {
      for (const style of Object.keys(palette) as Style[]) loadSprite(style);
    }
    let frame: number | undefined;
    let lastDraw = -Infinity;
    const stop = () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = undefined;
      lastDraw = -Infinity;
      scenes.length = 0;
    };
    const clear = () => ctx.clearRect(0, 0, cv.width, cv.height);
    const tick = (now: number) => {
      frame = undefined;
      if (document.hidden || reduce.matches) { stop(); clear(); return; }
      if (quality === 'low' && now - lastDraw < 32) {
        frame = requestAnimationFrame(tick);
        return;
      }
      lastDraw = now;
      const root = host.getBoundingClientRect();
      const dpr = quality === 'high' ? Math.min(devicePixelRatio, 1.75) : 1;
      const cw = Math.max(1, Math.round(root.width * dpr));
      const ch = Math.max(1, Math.round(root.height * dpr));
      if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      clear();
      for (let i = 0; i < scenes.length;) {
        const scene = scenes[i];
        const duration = scene.cinematicMeteor ? METEOR_DURATION_MS : scene.cinematicIce ? ICE_STORM_MS : !scene.side ? 1430 : scene.style === 'inferno' ? 1130 : 940;
        const t = Math.max(0, (now - scene.started) / duration);
        if (t >= 1) { scenes.splice(i, 1); continue; }
        i++;
        const lane = scene.side && host.querySelector(`[data-board-side="${scene.side}"]:not([data-slot-kind])`);
        const rect = lane ? lane.getBoundingClientRect() : root;
        // Let the effect spill across cards and the central gutter, with no per-card clipping.
        const pad = scene.side ? Math.min(15, rect.height * .12) : 0;
        if (scene.cinematicMeteor || scene.cinematicIce) {
          const key = root.width + ':' + root.height;
          if (!scene.geometry || scene.geometry.key !== key) {
            const slots = Array.from(host.querySelectorAll('[data-slot-kind="CREATURE"]'));
            const board = surfaceForCreatureSlots(slots.map(s=>s.getBoundingClientRect()),root)
              ?? {x:0,y:0,w:root.width,h:root.height};
            const occupied = scene.cinematicIce ? slots.flatMap(slot => {
              const unit = slot.querySelector('[data-target-kind="MINION"]');
              if (!unit) return [];
              const bounds = unit.getBoundingClientRect();
              return bounds.width>0 && bounds.height>0 ? [{x:bounds.left-root.left,y:bounds.top-root.top,w:bounds.width,h:bounds.height}] : [];
            }) : [];
            scene.geometry = {key,board,occupied};
          }
          const {board,occupied} = scene.geometry;
          const compact = quality==='low' || Math.min(root.width,root.height)<440;
          if (scene.cinematicMeteor) {
            if (!drawAuthoredEpic(ctx,board,t,compact)) drawMeteorCataclysm(ctx,board,t,compact);
          } else if (!drawAuthoredIce(ctx,board,occupied,t,compact)) {
            draw(ctx,scene,board.x,board.y,board.w,board.h,t,compact,sprites.get('frost'));
          }
        } else {
          draw(ctx, scene, rect.left - root.left, rect.top - root.top - pad, rect.width, rect.height + pad * 2, t, quality === 'low', sprites.get(scene.style));
        }
      }
      if (scenes.length) frame = requestAnimationFrame(tick);
    };

    const unsub = useGameStore.subscribe((next, before) => {
      if (next.gameState?.matchId !== before.gameState?.matchId) {
        stop();
        clear();
      }
      if(next.settings.disableLegendaryAnimations&&!before.settings.disableLegendaryAnimations){
        for(let i=scenes.length-1;i>=0;i--)if(scenes[i].cinematicIce||scenes[i].cinematicMeteor)scenes.splice(i,1);
      }
      if (!next.activeEvent || next.activeEvent === before.activeEvent || document.hidden || reduce.matches || !allowLegendaryEvent(next.settings.disableLegendaryAnimations,next.activeEvent)) return;
      if ((next.activeEvent.type==='SPELL_CAST'||next.activeEvent.type==='METEOR_IMPACT')&&next.activeEvent.cardId==='meteor_cataclysm') {
        prepareEffekseerLayer('meteor');prepareEffekseerLayer('burst');prepareCataclysmGrains();
        if(quality==='high'){prepareEffekseerLayer('fire');prepareEffekseerLayer('smoke');}
      }
      const cue = atmosphereCue(next.activeEvent);
      if (!cue) return;
      loadSprite(cue.style);
      if (scenes.length >= 3) scenes.shift();
      scenes.push({ ...cue, started: performance.now() });
      if (frame === undefined) frame = requestAnimationFrame(tick);
    });
    const onVisibility = () => {
      if (document.hidden) { stop(); clear(); }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      unsub();
      document.removeEventListener('visibilitychange', onVisibility);
      stop();
      clear();
    };
  }, [quality]);

  return <canvas ref={ref} data-atmosphere-fx aria-hidden="true" className="pointer-events-none absolute inset-0 z-30 h-full w-full" />;
}
