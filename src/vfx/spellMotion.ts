import {drawRedLiteSpell,redLiteLifetime} from './redLite';
import {drawMillionYear,millionYearDuration} from './millionYearVfx';
import {grayResultDuration} from './grayResultSummary';
import {drawGrayV2Cinematic,grayV2Duration} from './grayV2Cinematic';
import {drawArmory,drawFriedRice,ARMORY_MS,RICE_MS,COLORLESS_REDUCED_MS} from './colorlessLegendary';
import{drawHeroicMonument,monumentDuration}from './heroicMonument';
import {drawMidasCastle,castleDuration} from './midasCastle';
import {drawExcalibur,EXCALIBUR_MS,EXCALIBUR_REDUCED_MS} from './excalibur';
import {drawMobilize,MOBILIZE_MS,MOBILIZE_REDUCED_MS} from './royalMobilization';
import {drawImperialCommand,IMPERIAL_MS,IMPERIAL_REDUCED_MS} from './imperialCommand';
import {drawUnclothedKing,kingDuration} from './unclothedKing';
import {drawNoRetreat,NO_RETREAT_MS,NO_RETREAT_REDUCED_MS} from './noRetreat';
import {drawContractPulse,CONTRACT_PULSE_MS} from './bloodContract';
import {drawRestlessDead,RESTLESS_DEAD_MS,RESTLESS_DEAD_REDUCED_MS} from './restlessDead';
import {drawBloodArmy,BLOOD_ARMY_MS,BLOOD_ARMY_REDUCED_MS} from './bloodArmy';
import {drawSkeletonSword,SKELETON_SWORD_MS,SKELETON_SWORD_REDUCED_MS} from './skeletonSword';
import {drawVampireManor,manorDuration} from './vampireManor';
import {drawNecropolis,necropolisDuration} from './forgottenNecropolis';
import {drawSkeletonArmy,SKELETON_ARMY_MS,SKELETON_ARMY_REDUCED_MS} from './skeletonArmy';
import {drawMadness,madnessDuration} from './madnessInfusion';
import {drawEdenGarden,GARDEN_ENTER_MS,GARDEN_TAP_MS,GARDEN_BANK_MS,GARDEN_REDUCED_MS} from './edenGarden';
import {drawTofuFarewell,FAREWELL_MS,FAREWELL_REDUCED_MS} from './tofuFarewell';
import {drawEdenEdict,EDICT_MS,EDICT_REDUCED_MS} from './edenEdict';
import {drawCathedralJudgment,drawJudgmentShot,JUDGMENT_INTRO_MS,JUDGMENT_REDUCED_MS} from './cathedralJudgment';
import {drawWildWrath,WILD_WRATH_MS,WILD_WRATH_REDUCED_MS} from './wildWrath';
import {drawForestWrath,WRATH_MS,WRATH_REDUCED_MS} from './forestWrath';
import {ARMORY_SIGNATURE_MS,armorySignature,drawArmorySignature} from './armorySignature';
import {armoryFxFor,drawArmorySpell} from './armorySpellFx';
import {drawSpellParticles, SPELL_PARTICLE_LIFETIME, type ParticleBudget} from './spellParticles';
import { LEDGER_DURATION_MS, drawSevenCities } from './sevenCities';
import { drawNamedSpell } from './namedSpellFx';
import {drawLegendaryMeteor, LEGENDARY_METEOR_MS} from './legendaryMeteor';
import { TIME_DUEL_MS,drawTimeDuel } from './timeDuel';
import { COSMIC_RESET_MS, drawCosmicReset } from './cosmicReset';
import { TIME_CHAOS_MS, drawTimeChaos } from './timeChaos';
import { TIME_FIELD_MS, drawTimeField } from './timeField';
import { FOREST_RECLAIM_MS, drawForestReclaim } from './forestReclaim';
import { PRIMEVAL_FOREST_MS, drawPrimevalForest } from './primevalForest';
import { SIN_JUDGE_MS, drawSinJudge } from './sinJudge';
import { drawArcaneCodex, ARCANE_CODEX_MS } from './arcaneCodex';
import { ARCANE_SPHERE_MS, drawArcaneSphere } from './arcaneSphere';
import { drawHydraOnslaught, HYDRA_ONSLAUGHT_MS } from './hydraOnslaught';
import { greenLegendaryDuration } from './greenLegendaryNative';
import { drawHydraFeast, HYDRA_FEAST_MS } from './hydraFeast';
import { drawPurpleBlackHole, PURPLE_BLACK_HOLE_MS } from './purpleBlackHole';
import {drawHedgehogHaven,drawHavenLaceration,HAVEN_MS,HAVEN_REDUCED_MS,HAVEN_LACERATION_MS} from './hedgehogHaven';
import {drawAncientGrove,GROVE_MS,GROVE_REDUCED_MS} from './ancientGrove';
import {drawAnimalBarrow,BARROW_MS,BARROW_REDUCED_MS} from './animalBarrow';
import {drawWildGathering,WILD_GATHERING_MS,WILD_GATHERING_REDUCED_MS} from './wildGathering';
import {drawNaturalSelection,NATURAL_SELECTION_MS,NATURAL_SELECTION_REDUCED_MS} from './naturalSelection';
import {drawFrostwaterStorm,drawFrostwaterSword,drawFrostwaterSummary,frostwaterStormLifetime,FROSTWATER_SWORD_MS,FROSTWATER_SWORD_REDUCED_MS} from './frostwaterSwords';
import { drawHellSun,HELL_SUN_MS,HELL_SUN_REDUCED_MS } from './hellSun';
import { drawInfernalPillar, INFERNAL_PILLAR_MS, INFERNAL_PILLAR_REDUCED_MS } from './infernalPillars';
import { drawSolarWall,drawSolarWallHit,SOLAR_WALL_MS,SOLAR_WALL_REDUCED_MS,SOLAR_WALL_HIT_MS } from './solarWall';
import { drawFateSun,FATE_SUN_MS,FATE_SUN_REDUCED_MS } from './fateOfSun';
import { drawSunDice, SUN_DICE_MS, SUN_DICE_REDUCED_MS } from './sunDice';
import { drawDoomBlackHole, DOOM_BLACK_HOLE_MS } from './doomBlackHole';
import { drawGrayTimeSpell, GRAY_TIME_FX_MS, TEMPORAL_DRAGON_BREATH_MS } from './grayTimeSpellFx';
import { TEMPORAL_DRAGON_BREATH_ID } from './legendaryRefresh';
import { drawGreenSpell, greenMotionLifetime } from './greenSpellFx';
import { drawEffekseerCue } from './effekseerSprites';
import type { SpellCue } from './spellShowcase';
import type { FxQuality, Point } from './types';
import atlasUrl from './spell-atlas.webp';
import accentsUrl from './spell-accents.webp';

const TAU = Math.PI * 2;
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };
const out = (x: number) => 1 - (1 - clamp(x)) ** 3;
const fade = (t: number, attack: number, release = .45) =>
  smooth(t / attack) * (1 - smooth((t - release) / (1 - release)));
const flash = (color: string, alpha: number) => color + Math.round(clamp(alpha) * 255).toString(16).padStart(2, '0');

const tile = { comet: 0, seal: 1, shield: 2, tendril: 3, frost: 4, rift: 5,
  flame: 6, surf: 7, fork: 8, shards: 9, leaves: 10, smoke: 11 } as const;
type Tile = keyof typeof tile;
let atlas: HTMLImageElement | undefined;
let accents: HTMLImageElement | undefined;
const tinted = new Map<string, HTMLCanvasElement>();

export function prepareSpellAtlas() {
  if (atlas || typeof Image === 'undefined') return;
  atlas = new Image(); atlas.decoding = 'async'; atlas.src = atlasUrl;
  accents = new Image(); accents.decoding = 'async'; accents.src = accentsUrl;
}

const atlasFallback: Partial<Record<Tile, Tile>> = {
  flame: 'comet', surf: 'tendril', shards: 'frost', leaves: 'tendril', smoke: 'rift',
};

function texture(t: Tile, ink: string): HTMLCanvasElement | undefined {
  const src = tile[t] >= 6;
  const image = src ? accents : atlas;
  if (!image?.complete || !image.naturalWidth) {
    const fallback = atlasFallback[t];
    return fallback ? texture(fallback, ink) : undefined;
  }
  const key = t + ink;
  const existing = tinted.get(key);
  if (existing) return existing;
  const buf = document.createElement('canvas');
  const ctx = buf.getContext('2d');
  if (!ctx) return;
  const sw = image.naturalWidth / 3, sh = image.naturalHeight / 2;
  buf.width = 192;
  buf.height = 192;
  const i = tile[t] % 6;
  ctx.drawImage(image, i % 3 * sw, Math.floor(i / 3) * sh, sw, sh, 0, 0, 192, 192);
  // Feather the cell edge: the source glow may touch its neighbors in the atlas.
  if (src) {
    ctx.globalCompositeOperation = 'destination-in';
    for (const [dx, dy] of [[192, 0], [0, 192]]) {
      const edge = ctx.createLinearGradient(0, 0, dx, dy);
      edge.addColorStop(0, '#0000'); edge.addColorStop(.08, '#000');
      edge.addColorStop(.92, '#000'); edge.addColorStop(1, '#0000');
      ctx.fillStyle = edge;
      ctx.fillRect(0, 0, 192, 192);
    }
  }
  ctx.globalCompositeOperation = 'source-atop';
  ctx.globalAlpha = src ? .79 : .66;
  ctx.fillStyle = ink;
  ctx.fillRect(0, 0, 192, 192);
  // Limit color variants while retaining frequently reused elemental textures.
  if (tinted.size >= 48) tinted.delete(tinted.keys().next().value!);
  tinted.set(key, buf);
  return buf;
}

function stamp(ctx: CanvasRenderingContext2D, sprite: HTMLCanvasElement | undefined, x: number, y: number,
  w: number, h: number, angle: number, alpha: number) {
  if (!sprite || alpha <= .01) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.globalAlpha = clamp(alpha);
  ctx.drawImage(sprite, -w / 2, -h / 2, w, h);
  ctx.restore();
}

function arc(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, angle: number,
  start: number, end: number, color: string, width: number, alpha: number) {
  if (alpha < .012 || rx <= 0 || ry <= 0) return;
  ctx.lineWidth = width;
  ctx.strokeStyle = flash(color, alpha);
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, angle, start, end);
  ctx.stroke();
}

function halo(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha: number) {
  if (alpha < .012 || r <= 0) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, flash(color, alpha));
  g.addColorStop(.34, flash(color, alpha * .40));
  g.addColorStop(1, flash(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

const noise = (n: number) => {
  const v = Math.imul((n ^ (n >>> 16)), 0x45d9f3b);
  return ((v ^ v >>> 16) >>> 0) / 4294967296;
};

function motes(ctx: CanvasRenderingContext2D, c: SpellCue, t: number, span: number, lift: boolean, small: boolean) {
  for (let i = 0; i < (small ? 6 : 18); i++) {
    const k = (c.seed + i * 16807) | 0;
    const q = clamp((t - noise(k + 71) * .25) / .75);
    if (q <= 0 || q >= 1) continue;
    const angle = i * 2.39996 + noise(k) * .75 + (lift ? q * 2.4 : 0);
    const d = span * (.18 + noise(k + 142) * .76) * (lift ? .5 + q * .4 : out(q));
    const px = c.at.x + Math.cos(angle) * d;
    const py = c.at.y + Math.sin(angle) * d * (c.width ? .14 : .59) - (lift ? q * span * .58 : 0);
    const a = fade(q, .15, .28) * (.36 + noise(k + 213) * .60);
    const size = .8 + noise(k + 471) * (small ? 1.8 : 2.7) * (1 - q * .76);
    const lead = i % 6 === 0 && !small;
    if (lead) halo(ctx, px, py, 4.0 + size * 2.6, c.glow, a * .32);
    ctx.fillStyle = flash(lead ? c.core : i % 3 === 0 ? c.accent : c.core, a);
    ctx.beginPath();
    const shard = c.motif === 'frost' || c.motif === 'vine' || c.motif === 'steel';
    const tail = c.motif === 'fire' || c.motif === 'lightning' || c.motif === 'time';
    ctx.ellipse(px, py, size * (tail ? 2.9 : shard ? 2.1 : 1), size * (shard ? .49 : .75), angle, 0, TAU);
    ctx.fill();
  }
}

/** The crest leads the dust; both are derived from absolute time, not frame rate. */
export function impactEnvelope(t: number) {
  const life = clamp(t);
  return {
    radius: .12 + .88 * (1 - (1 - life) ** 2.15),
    edge: fade(life, .12, .23) * (1 - .25 * life),
    dust: fade((life - .13) / .87, .20, .53),
  };
}

function pressureWave(ctx: CanvasRenderingContext2D, c: SpellCue, t: number,
  span: number, height: number, small: boolean, tilt = 0) {
  if (t <= 0 || t >= 1) return;
  const { radius, edge, dust } = impactEnvelope(t);
  const wide = c.impact === 'sweep';
  const twist = c.seed % 27 / 27 * Math.PI;
  const bands = small ? 1 : wide ? 3 : 2;
  ctx.save();
  ctx.translate(c.at.x, c.at.y + (wide ? height * .20 : 0));
  ctx.rotate(tilt);
  for (let band = 0; band < bands; band++) {
    const u = radius * (1-band*.17);
    const gloss = edge * (band === 0 ? 1 : band===1 ? .53 : .29);
    const rx = span * u;
    const ry = height * u;
    // Curved ribbons carry a translucent body, a hot irregular crest and a late
    // layer of dust. Element-specific ripples avoid a uniform neon outline.
    const waves = c.motif === 'water' ? 3 : c.motif === 'fire' ? 8 :
      c.motif === 'frost' ? 6 : c.motif === 'shadow' ? 5 : c.motif === 'lightning' ? 11 : 4;
    const segments=small?2:3;
    for(let j=0;j<segments;j++){
      const start=j*TAU/segments+twist+(band?-.16:0);
      const arclen=(small?2.39:1.91)*(.83+noise(c.seed+j*113)*.23);
      const subdivisions=small?11:20;
      const pts=Array.from({length:subdivisions+1},(_,i)=>{
        const u=i/subdivisions,a=start+u*arclen,envelope=Math.sin(u*Math.PI);
        const ripple=Math.sin(a*waves+6*t-band*.52),wrinkle=.034*Math.cos(a*(waves+5)-12*t);
        const r=1+.069*ripple+wrinkle;
        return {x:Math.cos(a)*rx*r,y:Math.sin(a)*ry*r,
          z:envelope*(1.3+5.8*Math.max(0,ripple))*gloss};
      });
      ctx.beginPath();
      pts.forEach((p,i)=>i?ctx.lineTo(p.x,p.y-p.z):ctx.moveTo(p.x,p.y-p.z));
      for(let i=pts.length-1;i>=0;i--)ctx.lineTo(pts[i].x,pts[i].y+pts[i].z*.74);
      ctx.closePath();
      const g=ctx.createLinearGradient(0,-ry,0,ry);
      g.addColorStop(0,flash(c.glow,gloss*.19));g.addColorStop(.47,flash(c.glow,gloss*.63));
      g.addColorStop(1,flash(j%2?c.accent:c.core,gloss*.52));
      ctx.fillStyle=g;ctx.fill();
      ctx.beginPath();
      pts.forEach((p,i)=>i?ctx.lineTo(p.x,p.y-p.z*.56):ctx.moveTo(p.x,p.y-p.z*.56));
      ctx.strokeStyle=flash(j%2?c.accent:c.core,gloss*.88);ctx.lineWidth=(small?1.05:1.77)*(1-t*.52);ctx.stroke();
    }
  }

  const scatter = small ? 7 : wide ? 18 : 15;
  for (let i = 0; i < scatter; i++) {
    const seed = c.seed + i * 5257;
    const q = (t - .11 - noise(seed + 17) * .18) / .83;
    if (q <= 0 || q >= 1) continue;
    const theta = i * 2.399963 + (noise(seed + 73) - .5) * .4;
    const bend = theta + (noise(seed + 99) - .5) * q * .38;
    const drift = (.17 + out(q) * .87) * (.72 + noise(seed + 116) * .42);
    const px = Math.cos(bend) * span * drift;
    const py = Math.sin(bend) * height * drift - (wide ? .21 : .42) * height * q * q;
    const vivid = i % 5 === 0;
    const size = (vivid ? 2.05 : .83) * (.74 + noise(seed + 118) * .70) * (1 - q * .73);
    const a = dust * fade(q, .13, .31) * (.68 + noise(seed + 33) * .32);
    if (vivid && !small) halo(ctx, px, py, size * 4.6, c.glow, a * .32);
    ctx.fillStyle = flash(vivid ? c.core : c.accent, a);
    ctx.beginPath();
    ctx.ellipse(px, py, size * (vivid ? 1.85 : 1.24), size * .66,
      Math.atan2(Math.sin(theta) * height, Math.cos(theta) * span), 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function bolt(ctx: CanvasRenderingContext2D, c: SpellCue, t: number, r: number, small: boolean) {
  const { at, from = at } = c;
  const dx = at.x - from.x, dy = at.y - from.y;
  const d = Math.hypot(dx, dy);
  const bend = Math.min(111, d * .31) * (c.seed % 2 ? 1 : -1);
  const nx = -dy / Math.max(1, d) * bend, ny = dx / Math.max(1, d) * bend;
  const lightning = c.motif === 'lightning';
  const flight = lightning ? .31 : .43;
  const path = (q: number) => {
    const curve = Math.sin(Math.PI * q);
    const ripple = c.motif === 'water' ? Math.sin(q * TAU * 2) * curve * .28 : 0;
    const jag = lightning ? Math.sin(q * 95) * (.11 + .12 * Math.cos(q * 39)) * curve : 0;
    return { x: from.x + dx * q + nx * (curve + ripple + jag), y: from.y + dy * q + ny * (curve + ripple + jag) };
  };
  if (t < flight + .20 && d > 15) {
    const head = smooth(t / flight);
    const tail = smooth((t - .19) / flight);
    const alpha = smooth(t / .075) * (1 - smooth((t - flight) / .20));
    const n = small ? 11 : lightning ? 35 : 21;
    let last: Point | undefined;
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const pos = path(tail + (head - tail) * u);
      if (last) {
        const a = alpha * u * u;
        ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(pos.x, pos.y);
        ctx.strokeStyle = flash(c.glow, a * .45); ctx.lineWidth = 7 * u + 2; ctx.stroke();
        ctx.strokeStyle = flash(i % 4 === 0 ? c.accent : c.core, a * .88); ctx.lineWidth = 2.3 * u + .5; ctx.stroke();
      }
      last = pos;
    }
    const p = path(head), back = path(Math.max(0, head - .03));
    const heading = Math.atan2(p.y - back.y, p.x - back.x);
    halo(ctx, p.x, p.y, r * .45, c.glow, .31 * alpha);
    if (!lightning) stamp(ctx, texture(c.motif === 'shadow' ? 'smoke' : c.motif === 'water' ? 'surf' : 'comet', c.glow),
      p.x, p.y, r * 1.42, r * .80, heading, .89 * alpha);
    else {
      const length = Math.min(r * 1.5, (head - tail) * d * .55);
      if (length > 12) stamp(ctx, texture('fork', c.accent), p.x - Math.cos(heading) * length * .25,
        p.y - Math.sin(heading) * length * .25, length, length * .65, heading, alpha * .80);
    }
  }
  const hit = clamp((t - flight + .04) / (1 - flight + .04));
  if (!hit) return;
  const a = fade(hit, .13, .20);
  halo(ctx, at.x, at.y, r * (1 + hit * .16), c.glow, a * .45);
  if (c.impact === 'hit') pressureWave(ctx, c, hit, r * 1.71, r * .98, small,
    Math.atan2(dy, dx) * .17);
  const spread = r * (.3 + out(hit) * 1.14);
  const burst = lightning ? 'shards' : c.motif === 'fire' ? 'flame'
    : c.motif === 'frost' ? 'shards' : c.motif === 'water' ? 'surf' : c.motif === 'shadow' ? 'smoke' : 'rift';
  const shards = small ? 2 : 4;
  for (let i = 0; i < shards; i++) {
    const theta = i * TAU / shards + (c.seed % 31) * .12;
    const reach = spread * (.18 + .56 * out(hit));
    stamp(ctx, texture(burst, i % 2 ? c.accent : c.glow), at.x + Math.cos(theta) * reach,
      at.y + Math.sin(theta) * reach * .74, r * .84 * (1 + hit * .3), r * .90, theta + Math.PI / 2,
      a * (.83 - i * .08));
  }
  motes(ctx, c, hit, r * 1.52, false, small);
}

/** A traveling field has a charge, a wave front, and a soft trail at every x. */
export function fieldWavePhase(t: number, lane: number, split = false) {
  const position = split ? Math.abs(lane) : (lane + 1) * .5;
  return (t - .07 - position * .35) / .58;
}

// One or two focal crests, staggered medium forms, and small accents.
// Low FX keeps the lead beats and drops background ones, rather than flattening the wave.
const rowScales = [.35, .74, .46, 1.42, .66, .37, .87, .49, 1.16, .52];
const rowPositions = [-.96, -.75, -.58, -.36, -.09, .09, .29, .46, .67, .91];
const lowRow = [0, 2, 3, 6, 8];
const localScales = [.49, 1.29, .61, .31];
const localPositions = [-.71, -.27, .25, .69];

export function spellWaveBeats(seed: number, local: boolean, low: boolean) {
  const sizes = local ? localScales : rowScales;
  const slots = local ? localPositions : rowPositions;
  const direction = seed % 2 ? -1 : 1;
  return (local && low ? [0, 1, 2] : low ? lowRow : sizes.map((_, j) => j)).map(j => {
    const id = seed + j * 10603;
    return {
      id,
      lane: (slots[j] + (noise(id + 2) - .5) * .088) * direction,
      size: sizes[j] * (.91 + noise(id + 21) * .18),
      delay: (noise(id + 103) - .47) * .064,
      lean: (noise(id + 184) - .52) * .48,
    };
  });
}

function elementalGrain(ctx: CanvasRenderingContext2D, cue: SpellCue, seed: number, startX: number,
  startY: number, s: number, phase: number, small: boolean, primary: boolean) {
  if (phase <= 0 || phase >= 1) return;
  const fire = cue.motif === 'fire';
  const water = cue.motif === 'water' || cue.motif === 'frost';
  const shadow = cue.motif === 'shadow';
  const direction = noise(seed + 12) * 2 - 1;
  const speed = .64 + noise(seed + 87) * .78;
  const px = startX + s * (out(phase) * direction * (water ? 1.23 : .80) +
    Math.sin((phase * 2.6 + noise(seed + 18)) * Math.PI) * phase * .22);
  const py = startY + s * speed * (water
    ? -2.4 * phase + 2.63 * phase * phase
    : -out(phase) * (fire ? 1.47 : shadow ? .77 : 1.02));
  const a = fade(phase, fire ? .14 : .24, water ? .42 : .32) *
    (.50 + .43 * noise(seed + 31));
  const size = (primary ? 2.12 : .67) * (.68 + noise(seed + 102) * .77) * (1 - phase * .72);
  if (primary && !small) halo(ctx, px, py, size * (fire ? 5.2 : 3.75), cue.glow, a * .39);
  ctx.fillStyle = flash(primary ? cue.core : cue.accent, a);
  ctx.beginPath();
  const angle = Math.atan2(water ? -1.8 + phase * 4 : -1.8, direction);
  if (fire && primary && !small) {
    // Tapered ember rather than an opaque dot.
    ctx.moveTo(px + Math.cos(angle) * size, py + Math.sin(angle) * size);
    ctx.quadraticCurveTo(px + size, py + size, px - Math.cos(angle) * size * 3.3, py - Math.sin(angle) * size * 3.3);
    ctx.quadraticCurveTo(px - size, py - size, px + Math.cos(angle) * size, py + Math.sin(angle) * size);
  } else {
    ctx.ellipse(px, py, size * (water && primary ? 1.48 : 1), size * (shadow ? .55 : .71), angle, 0, TAU);
  }
  ctx.fill();
  if (primary && water && !small) {
    ctx.fillStyle = flash(cue.core, a * .70);
    ctx.beginPath();
    ctx.ellipse(px - size * .38, py - size * .38, size * .36, size * .26, angle, 0, TAU);
    ctx.fill();
  }
}

function fieldWave(ctx: CanvasRenderingContext2D, cue: SpellCue, t: number, radius: number, small: boolean) {
  const { x, y } = cue.at;
  const span = Math.max(radius, (cue.width ?? radius * 2) * .5);
  const height = Math.min(small ? 37 : 54, Math.max(26, span * .27));
  const fire = cue.motif === 'fire';
  const water = cue.motif === 'water';
  const shadow = cue.motif === 'shadow';
  const frost = cue.motif === 'frost';
  const sprite: Tile = fire ? 'flame' : water ? 'surf' : shadow ? 'smoke' : frost ? 'frost'
    : cue.motif === 'vine' ? 'leaves' : 'seal';
  // Restrict attention to the correct row or flank. The composition rises
  // inside that region rather than using a translucent overlay on the board.
  ctx.beginPath();
  ctx.rect(x - span * 1.22, y - height * 1.46, span * 2.44, height * 2.34);
  ctx.clip();

  // A weaker backwash follows the leading flame/crest, only for forceful casts.
  if (cue.impact === 'sweep') pressureWave(ctx, cue, (t - .20) / .76, span * 1.02, height * .87, small);
  const beats = spellWaveBeats(cue.seed, span < 75, small);
  for (const beat of beats) {
    const { id: seed, lane: u } = beat;
    const q = fieldWavePhase(t, fire && cue.seed % 2 ? -u : u, shadow) - beat.delay;
    if (q <= 0 || q >= 1) continue;
    const focal = beat.size > 1;
    const fadeOut = fade(q, .25, focal ? .29 : .16);
    const drift = out(q);
    const reach = span * .91;
    const crestX = x + u * reach + (water ? Math.sin(q * Math.PI) * height * .31 : 0);
    const size = height * beat.size * (fire ? .88 : .95);
    const crestY = y + height * (.39 - .49 * drift) + (water ? Math.sin(u * 5 - t * 10) * height * .17 : 0);

    if (shadow) {
      // A dark opening surrounded by moving violet filaments, not a purple ring.
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      halo(ctx, crestX, crestY + size * .22, size * 1.13, '#0b0619', fadeOut * .45);
      ctx.restore();
      ctx.beginPath();
      ctx.moveTo(crestX - size, crestY + size * .5);
      ctx.bezierCurveTo(crestX - size * .53, crestY - size * .08, crestX + size * .28,
        crestY + size * .29, crestX + size * .96, crestY - size * .38);
      ctx.strokeStyle = flash(seed % 2 ? cue.accent : cue.glow, fadeOut * .54);
      ctx.lineWidth = small ? 2.1 : 3;
      ctx.stroke();
    } else if (fire || water) {
      // Curved tapered shape with a translucent body, so it reads without art.
      ctx.save();
      ctx.translate(crestX, crestY);
      const shade = ctx.createLinearGradient(0, size * .72, 0, -size);
      shade.addColorStop(0, flash(cue.glow, 0));
      shade.addColorStop(.42, flash(cue.glow, fadeOut * (fire ? .68 : .47)));
      shade.addColorStop(.87, flash(seed % 3 ? cue.accent : cue.core, fadeOut * .78));
      shade.addColorStop(1, flash(cue.core, 0));
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.moveTo(-size * .82, size * .58);
      if (fire) {
        ctx.bezierCurveTo(-size * .05, size * .29, -size * .53, -size * .45, size * .43, -size * (1 + q * .18));
        ctx.bezierCurveTo(-size * .08, -size * .24, size * .62, -size * .03, size * .45, size * .58);
      } else {
        ctx.bezierCurveTo(-size * .23, size * .54, -size * .05, -size * .97, size * .78, -size * .54);
        ctx.bezierCurveTo(size * .42, -size * .39, size * .26, -size * .22, size * .93, size * .56);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    const wide = (water || shadow ? 3.1 : fire ? 1.62 : 1.70) * size * (.82 + drift * .24);
    const tall = (fire ? 2.45 : water ? 1.67 : shadow ? 1.71 : 1.46) * size;
    const rotation = beat.lean + (fire ? (u + .12) * .22 : water ? u * .20 - .15 : shadow ? u * .55 : u * .23);
    const tint = fire ? (focal || seed % 3 !== 1 ? cue.glow : '#f9a046')
      : seed % 3 === 1 ? cue.accent : cue.glow;
    if (fire && focal && !small) halo(ctx, crestX, y + height * .32, size * .72, cue.glow, fadeOut * .29);
    stamp(ctx, texture(sprite, tint), crestX, crestY, wide, tall, rotation, fadeOut * (fire || water ? .89 : .76));

    const grains = small ? 2 : focal ? 7 : beat.size < .5 ? 3 : 5;
    for (let j = 0; j < grains; j++) {
      const id = seed + j * 799;
      const phase = (q - .05 - noise(id + 99) * .28) / .72;
      const baseX = crestX + (noise(id + 61) - .5) * size * 1.35;
      elementalGrain(ctx, cue, id, baseX, y + size * .32, size, phase, small, j === 0 || (focal && j === 2));
      if (!small && frost && j === 0) {
        stamp(ctx, texture('shards', cue.glow), baseX, y - 18 * out(phase), 20 + size * .13,
          20 + size * .13, phase * 1.9, fade(clamp(phase), .2, .37) * .56);
      }
    }

  }
}

function shieldForm(ctx: CanvasRenderingContext2D, c: SpellCue, t: number, r: number, small: boolean) {
  const x = c.at.x, y = c.at.y - 5;
  const charge = smooth(t / .26);
  const opacity = fade(t, .16, .40);
  const size = r * (.71 + charge * .26);
  for (const side of [-1, 1]) {
    const q = smooth((t - (side === 1 ? .035 : 0)) / .24);
    const over = out(t);
    const sx = side * size * (.19 + .81 * q);
    const glint = ctx.createLinearGradient(x, y - size, x, y + size);
    glint.addColorStop(0, flash(c.core, opacity * .88));
    glint.addColorStop(.56, flash(c.glow, opacity * .83));
    glint.addColorStop(1, flash(c.accent, opacity * .38));
    ctx.beginPath();
    ctx.moveTo(x + side * size * .07, y - size * .95);
    ctx.bezierCurveTo(x + sx * .48, y - size * .60, x + sx * .88, y - size * .68, x + sx, y - size * .43);
    ctx.bezierCurveTo(x + sx * .98, y + size * .30, x + sx * .61, y + size * .66, x, y + size * .86);
    ctx.strokeStyle = flash(c.glow, opacity * .23);
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.strokeStyle = glint;
    ctx.lineWidth = small ? 2.1 : 3;
    ctx.stroke();
    const gloss = fade(t, .27, .41);
    halo(ctx, x + side * size * (.14 + over * .67), y - size * (.72 - over * .46), size * .29, c.accent, gloss * .33);
  }
  stamp(ctx, texture('shield', c.glow), x, y, size * 2.2, size * 2.14, (1 - charge) * .08, opacity * .79);
  motes(ctx, c, t, size * .91, true, small);
}

function risingWeave(ctx: CanvasRenderingContext2D, c: SpellCue, t: number, r: number, small: boolean) {
  const { x, y } = c.at;
  const span = c.width ? Math.min(c.width * .45, r * 4.4) : r;
  const count = c.width ? (small ? 3 : 5) : 2;
  for (let i = 0; i < count; i++) {
    const q = clamp((t - i * .055) / (1 - i * .055));
    const progress = out(q);
    const opacity = fade(q, .25, .37);
    const center = c.width ? x + (i / (count - 1) * 2 - 1) * span * .91 : x;
    const root = y + r * .67;
    const xdir = i % 2 ? -1 : 1;
    const variation = noise(c.seed + i * 5321);
    const amplitude = r * (c.width ? .27 : .61) * (.75 + variation * .68) * xdir;
    const height = r * (1.58 + variation * .63);
    let tip = { x: center, y: root };
    let before = tip;
    ctx.beginPath();
    ctx.moveTo(center, root);
    for (let j = 1; j <= 18; j++) {
      const u = progress * j / 18;
      before = tip;
      tip = {
        x: center + Math.sin(u * TAU * .94 + q * 2.6 + i * .60) * amplitude * Math.sin(u * Math.PI),
        y: root - u * height,
      };
      ctx.quadraticCurveTo(before.x, before.y, (before.x + tip.x) / 2, (before.y + tip.y) / 2);
    }
    const g = ctx.createLinearGradient(center, root, center, root - r * 2.10);
    g.addColorStop(0, flash(c.glow, opacity * .10));
    g.addColorStop(.34, flash(c.glow, opacity * .82));
    g.addColorStop(.82, flash(i % 2 ? c.accent : c.core, opacity * .87));
    g.addColorStop(1, flash(c.core, opacity * .31));
    ctx.strokeStyle = flash(c.glow, opacity * .21);
    ctx.lineWidth = small ? 6 : 10;
    ctx.stroke();
    ctx.strokeStyle = g;
    ctx.lineWidth = (small ? 1.8 : 3.3) * (.68 + variation * .51);
    ctx.stroke();
    const leaf = c.motif === 'vine' ? 'leaves' : c.motif === 'water' ? 'surf' : 'shards';
    stamp(ctx, texture(leaf, i % 2 ? c.accent : c.glow),
      tip.x, tip.y, r * (.56 + variation * .45), r * (.51 + variation * .42),
      Math.atan2(tip.y - before.y, tip.x - before.x) + Math.PI * .30, opacity * .84);
  }
  if (!c.width) {
    stamp(ctx, texture(c.motif === 'vine' ? 'tendril' : 'seal', c.glow),
      x, y - 12 - out(t) * 15, r * 1.60, r * 1.62, t * .22 - .08, fade(t, .26, .32) * .55);
  }
  motes(ctx, c, t, span, true, small);
}

/** A small readable visual verb, added only at a confirmed anchor.
 * Non-damaging spells never display a pressure hit or fake damage number. */
function castSignature(ctx:CanvasRenderingContext2D,c:SpellCue,t:number,r:number,small=false){
  if (!c.signature || c.signature==='impact' || c.signature==='surge') return;
  const f=fade(t,.22,.40),p=out(t),x=c.at.x,y=c.at.y;
  if(f<.012)return;
  ctx.save();ctx.translate(x,y);
  const signature=c.signature;
  if(signature==='restore'||signature==='bloom'){
    // A muted base halo with petal-like light rising out of it.
    arc(ctx,0,r*.46,r*(.44+.47*p),r*.23,0,0,TAU,c.accent,1.7,f*.64);
    const n=small?4:9;
    for(let i=0;i<n;i++){
      const q=clamp((t-i*.019)/.85),a=i*2.4+q*2.2;
      const xx=Math.cos(a)*r*(.16+.70*q),yy=r*(.38-1.27*q)+Math.sin(a)*r*.19;
      const d=1.15+noise(c.seed+i*32)*4.1;
      ctx.fillStyle=flash(i%3?c.accent:c.core,fade(q,.20,.30)*.81);
      ctx.beginPath();ctx.ellipse(xx,yy,d,d*.45,a,0,TAU);ctx.fill();
    }
    if(signature==='restore'&&!small) halo(ctx,0,-p*14,r*.77,c.core,f*.26);
  } else if(signature==='mana'||signature==='insight'){
    // Cards unfurl; mana gems contract towards the anchor instead.
    const n=small?3:5;
    for(let i=0;i<n;i++){
      const q=smooth((t-i*.047)/.49),a=i*TAU/n+c.seed%5;
      ctx.save();ctx.translate(Math.cos(a)*r*(signature==='mana'?1.06-.80*q:.19+.75*q),
        Math.sin(a)*r*.56-r*.24*q);ctx.rotate(signature==='mana'?t*1.7+a:-.17+(i-n*.5)*.13*q);
      const d=5.6+(i%3)*1.6;
      ctx.beginPath();
      if(signature==='mana'){ctx.moveTo(0,-d);ctx.lineTo(d*.66,0);ctx.lineTo(0,d);ctx.lineTo(-d*.66,0);ctx.closePath();}
      else ctx.roundRect(-d*.57,-d*.80,d*1.14,d*1.61,2);
      ctx.fillStyle=flash(c.glow,f*.24);ctx.fill();
      ctx.strokeStyle=flash(i%2?c.accent:c.core,f*.84);ctx.lineWidth=1.45;ctx.stroke();ctx.restore();
    }
  } else if(signature==='rift'){
    // Inward-folding portals have two lips and leave the center unobscured.
    const rad=r*(.31+.59*p);
    for(const flip of [-1,1]) {
      const dx=flip*r*(.20+.17*p);
      ctx.beginPath();ctx.moveTo(0,-rad*.82);
      ctx.bezierCurveTo(dx*1.45,-rad*.41,dx*1.15,rad*.39,0,rad*.82);
      ctx.bezierCurveTo(dx*1.85,rad*.40,dx*1.98,-rad*.26,0,-rad*.82);
      ctx.fillStyle=flash(c.glow,f*.50);ctx.fill();
      ctx.strokeStyle=flash(c.accent,f*.64);ctx.lineWidth=1.52;ctx.stroke();
    }
  } else if(signature==='bind'||signature==='countdown'){
    // Staggered closing arcs read as a lock or timer, not a damage explosion.
    const n=signature==='countdown'?3:small?2:4;
    const open=1-.33*smooth(t/.76);
    for(let i=0;i<n;i++){
      const a=i*TAU/n+(signature==='countdown'?-1:1)*t*.95;
      arc(ctx,0,0,r*open,r*.62*open,0,a,a+TAU/n*.69,i%2?c.accent:c.core,1.8,f*.74);
      const dx=Math.cos(a)*r*open,dy=Math.sin(a)*r*.62*open;
      ctx.beginPath();ctx.moveTo(dx,dy-3.5);ctx.lineTo(dx+3.5,dy);ctx.lineTo(dx,dy+3.5);ctx.lineTo(dx-3.5,dy);ctx.closePath();
      ctx.fillStyle=flash(c.core,f*.85);ctx.fill();
    }
  } else {
    const n=small?1:2;
    for(let i=0;i<n;i++)arc(ctx,0,r*.35,r*(.51+.45*p-i*.16),r*(.22+i*.075),i*.25,0,TAU,i?c.accent:c.core,1.4,f*(.67-i*.19));
  }
  ctx.restore();
}

export function drawSpellMotion(ctx: CanvasRenderingContext2D, c: SpellCue, elapsed: number, quality: FxQuality,
  reduced: boolean, compact: boolean, particleBudget?:ParticleBudget, authoredBackground=false) {
  if(c.cinematic==='grayV2'){drawGrayV2Cinematic(ctx,c,elapsed,compact||quality==='low',reduced);return;}
  if (c.green) {
    drawGreenSpell(ctx,c,elapsed,compact||quality==='low',reduced,authoredBackground);
    return;
  }
  if(c.cinematic==='returnArmory'&&c.armoryMark){drawArmory(ctx,c.at,c.width??400,c.armoryMark,elapsed,compact||quality==='low',reduced);return;}
  if(c.cinematic==='friedRice'&&c.riceMark){drawFriedRice(ctx,c.at,c.width??400,c.riceMark,elapsed,compact||quality==='low',reduced);return;}
  if (c.cinematic === 'sevenCities') {
    drawSevenCities(ctx,c,elapsed,reduced,compact||quality==='low');
    return;
  }
  if (c.cinematic === 'timeDuel') {
    drawTimeDuel(ctx,c,elapsed,reduced,compact||quality==='low');
    return;
  }
  if (c.cinematic === 'cosmicReset') {
    drawCosmicReset(ctx,c,elapsed,reduced,compact||quality==='low');
    return;
  }
  if (c.cinematic === 'timeChaos') {
    drawTimeChaos(ctx,c,elapsed,reduced,compact||quality==='low');
    return;
  }
  if (c.cinematic === 'timeField') {
    drawTimeField(ctx,c,elapsed,reduced,compact||quality==='low');
    return;
  }
  if (c.cinematic === 'forestReclaim') {
    drawForestReclaim(ctx,c.at,c.width??400,c.forestMarks??[],elapsed,reduced,compact||quality==='low');
    return;
  }
  if (c.cinematic === 'primevalForest') {
    drawPrimevalForest(ctx,c.at,c.width??400,c.primevalMarks??[],elapsed,reduced,compact||quality==='low');
    return;
  }
  if (c.cinematic === 'sinJudge') {
    drawSinJudge(ctx,c.at,c.width??400,c.verdict??{marks:[],heal:0,backlash:0},elapsed,reduced,compact||quality==='low');
    return;
  }
  if (c.cinematic === 'arcaneCodex') {
    drawArcaneCodex(ctx,c.at,c.codexTargets,c.width??400,elapsed,reduced,compact||quality==='low');
    return;
  }
  if (c.cinematic === 'arcaneSphere') {
    drawArcaneSphere(ctx, c.at, c.width ?? 400, c.sphereMana ?? 20, c.sphereHits ?? [], elapsed, reduced, compact || quality === 'low');
    return;
  }
  if (c.cinematic === 'hydraOnslaught') {
    drawHydraOnslaught(ctx, c.at, c.hydraStrikes ?? [], elapsed, reduced, compact || quality === 'low');
    return;
  }
  if (c.cinematic === 'hydraFeast') {
    drawHydraFeast(ctx, c.at, c.from, c.width ?? 400, c.hydraConsumed ?? 0, elapsed, reduced, compact||quality==='low', c.hydraStrikes,authoredBackground);
    return;
  }
  if (c.cinematic === 'grayTime') {
    drawGrayTimeSpell(ctx, c, elapsed, reduced, !compact && quality!=='low');
    return;
  }
  if (c.cinematic === 'purpleBlackHole') {
    drawPurpleBlackHole(ctx,c.at,c.width??400,c.doomInfall??[],elapsed,!compact&&quality!=='low',reduced,c.seed);
    return;
  }
  if(c.cinematic==='contractPulse'&&c.contractMark){drawContractPulse(ctx,c.contractMark,elapsed,compact||quality==='low',reduced);return;}
  if(c.cinematic==='restlessDead'&&c.restlessMark){drawRestlessDead(ctx,c.at,c.width??400,c.restlessMark,elapsed,compact||quality==='low',reduced);return;}
  if(c.cinematic==='bloodArmy'&&c.bloodArmyMark){drawBloodArmy(ctx,c.at,c.width??400,c.bloodArmyMark,elapsed,compact||quality==='low',reduced);return;}
  if(c.cinematic==='skeletonSword'&&c.swordMark){drawSkeletonSword(ctx,c.at,c.width??400,c.swordMark,elapsed,compact||quality==='low',reduced);return;}
  if(c.cinematic==='vampireManor'&&c.manorMark){drawVampireManor(ctx,c.at,c.width??400,c.manorMark,elapsed,compact||quality==='low',reduced);return;}
  if(c.cinematic==='forgottenNecropolis'&&c.necropolisMark){drawNecropolis(ctx,c.at,c.width??400,c.necropolisMark,elapsed,compact||quality==='low',reduced);return;}
  if(c.cinematic==='millionYear'&&c.millionYearMark){drawMillionYear(ctx,c.at,c.width??400,c.millionYearMark,elapsed,compact||quality==='low',reduced);return;}
  if(c.cinematic==='heroicMonument'&&c.monumentMark){drawHeroicMonument(ctx,c.at,c.width??400,c.monumentMark,elapsed,compact||quality==='low',reduced);return;}
  if(c.cinematic==='midasCastle'&&c.castleMark){drawMidasCastle(ctx,c.at,c.width??400,c.castleMark,elapsed,compact||quality==='low',reduced);return;}
  if(c.cinematic==='excalibur'&&c.excaliburMark){drawExcalibur(ctx,c.at,c.width??400,c.excaliburMark,elapsed,compact||quality==='low',reduced);return;}
  if(c.cinematic==='royalMobilization'&&c.mobilizeMark){drawMobilize(ctx,c.at,c.width??400,c.mobilizeMark,elapsed,compact||quality==='low',reduced);return;}
  if(c.cinematic==='imperialCommand'&&c.imperialMark){drawImperialCommand(ctx,c.at,c.width??400,c.imperialMark,elapsed,compact||quality==='low',reduced);return;}
  if(c.cinematic==='unclothedKing'&&c.kingMark){drawUnclothedKing(ctx,c.at,c.width??400,c.kingMark,elapsed,compact||quality==='low',reduced);return;}
  if(c.cinematic==='noRetreat'&&c.noRetreatMark){drawNoRetreat(ctx,c.at,c.width??400,c.noRetreatMark,elapsed,compact||quality==='low',reduced);return;}
  if(c.cinematic==='skeletonArmy'&&c.armyMark){drawSkeletonArmy(ctx,c.at,c.width??400,c.armyMark,elapsed,compact||quality==='low',reduced);return;}
  if(c.cinematic==='madnessInfusion'&&c.madnessMark){drawMadness(ctx,c.at,c.width??400,c.madnessMark,elapsed,compact||quality==='low',reduced);return;}
  if(c.cinematic==='edenGarden'&&c.gardenMark){drawEdenGarden(ctx,c.at,c.width??400,c.gardenMark,elapsed,compact||quality==='low',reduced);return;}
  if(c.cinematic==='tofuFarewell'&&c.farewellMark){drawTofuFarewell(ctx,c.at,c.width??400,c.farewellMark,elapsed,compact||quality==='low',reduced);return;}
  if(c.cinematic==='edenEdict'&&c.edictMark){drawEdenEdict(ctx,c.at,c.width??400,c.edictMark,elapsed,compact||quality==='low',reduced);return;}
  if(c.cinematic==='cathedralJudgment'&&c.judgmentMark){drawCathedralJudgment(ctx,c.at,c.width??400,c.judgmentMark,elapsed,compact||quality==='low',reduced);return;}
  if(c.cinematic==='judgmentShot'&&c.judgmentShot&&c.from){drawJudgmentShot(ctx,c.from,c.at,c.judgmentShot,elapsed,compact||quality==='low',reduced);return;}
  if(c.cinematic==='wildWrath'&&c.wildWrathMark){drawWildWrath(ctx,c.at,c.width??400,c.wildWrathMark,elapsed,compact||quality==='low',reduced);return;}
  if(c.cinematic==='forestWrath'&&c.wrathMark){drawForestWrath(ctx,c.at,c.width??400,c.wrathMark,elapsed,compact||quality==='low',reduced);return;}
  if(c.cinematic==='hedgehogHaven'&&c.havenMark){drawHedgehogHaven(ctx,c.at,c.width??400,c.havenMark,elapsed,compact||quality==='low',reduced);return;}
  if(c.cinematic==='havenLaceration'){drawHavenLaceration(ctx,c.at,elapsed,reduced);return;}
  if(c.cinematic==='ancientGrove'&&c.groveMark){drawAncientGrove(ctx,c.at,c.width??400,c.groveMark,elapsed,compact||quality==='low',reduced);return;}
  if(c.cinematic==='animalBarrow'&&c.barrowMark){drawAnimalBarrow(ctx,c.at,c.width??400,c.barrowMark,elapsed,compact||quality==='low',reduced);return;}
  if(c.cinematic==='wildGathering'&&c.wildGathering){drawWildGathering(ctx,c.at,c.width??400,c.wildGathering,elapsed,compact||quality==='low',reduced);return;}
  if(c.cinematic==='naturalSelection'&&c.naturalSelection){drawNaturalSelection(ctx,c.at,c.width??400,c.naturalSelection,elapsed,compact||quality==='low',reduced);return;}
  if(c.cinematic==='frostwaterStorm'&&c.frostwaterMark){if(c.frostwaterMark.summary){drawFrostwaterSummary(ctx,c.frostwaterMark,elapsed,reduced);return;}drawFrostwaterStorm(ctx,c.at,c.width??400,c.frostwaterMark.status,elapsed,compact||quality==='low',reduced,c.frostwaterMark);return;}
  if(c.cinematic==='frostwaterSword'&&c.frostwaterMark){const m=c.frostwaterMark;drawFrostwaterSword(ctx,c.at,c.from??c.at,m.status,m.index,m.applied,elapsed,compact||quality==='low',reduced);return;}
  if(c.cinematic==='hellSun'){drawHellSun(ctx,c.at,c.width??400,c.hellSunRows??[],elapsed,compact||quality==='low',reduced);return;}
  if(c.cinematic==='infernalPillar'&&c.pillarMark){drawInfernalPillar(ctx,c.at,c.width??70,c.pillarMark,elapsed,compact||quality==='low',reduced);return;}
  if(c.cinematic==='solarWall'){drawSolarWall(ctx,c.at,c.width??400,elapsed,compact||quality==='low',reduced);return;}
  if(c.cinematic==='solarWallHit'&&c.solarWallPenalty){drawSolarWallHit(ctx,c.at,c.from,c.solarWallPenalty,elapsed,compact||quality==='low',reduced);return;}
  if(c.cinematic==='fateSun'&&c.fateCoin){
    drawFateSun(ctx,c.at,c.width??400,c.fateCoin,elapsed,compact||quality==='low',reduced);
    return;
  }
  if(c.cinematic==='sunDice'&&c.sunDiceFace!==undefined){
    drawSunDice(ctx,c.at,c.width??400,c.sunDiceFace,elapsed,compact||quality==='low',reduced);
    return;
  }
  if (c.cinematic === 'doomBlackHole') {
    drawDoomBlackHole(ctx, c.at, c.width ?? 400, c.doomInfall ?? [], elapsed, compact || quality === 'low', reduced);
    return;
  }
  if (c.cinematic === 'legendaryMeteor' && !reduced) {
    const small = compact || quality === 'low';
    drawLegendaryMeteor(ctx, c.at, elapsed, small);
    drawSpellParticles(ctx,c,elapsed,small,particleBudget);
    return;
  }
  if(!reduced && c.redLite && drawRedLiteSpell(ctx,c,elapsed,compact||quality==='low'))return;
  const signatureArmory = armorySignature(c);
  const particleElapsed = signatureArmory === 'blade' ? elapsed - 300 : elapsed;
  const t = elapsed / (reduced ? 390 : signatureArmory ? ARMORY_SIGNATURE_MS : armoryFxFor(c) ? 1110 : c.kind === 'wave' ? 960 : c.kind === 'bolt' ? 790 : 870);
  const small = compact || quality === 'low';
  if (t < 0 || t >= 1) {
    if (!reduced&&elapsed>0) drawSpellParticles(ctx,c,particleElapsed,small,particleBudget);
    return;
  }
  const r = (small ? 44 : 61) * c.scale;
  const { x, y } = c.at;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.globalCompositeOperation = 'screen';
  if (reduced) {
    // No moving, scaling, or strobing in reduced motion.
    const f = fade(t, .18, .41);
    arc(ctx, x, y, c.width ? Math.min(c.width * .43, 240) : r, c.width ? 20 : r * .58, 0, 0, TAU, c.accent, 1.5, f * .66);
  } else if(drawArmorySignature(ctx,c,t,small)) {
    // Card-specific timing and material; ordinary damage/armor events stay independent.
  } else if(drawArmorySpell(ctx,c,t,small)) {
    // The material and separate native plates replace the generic emblem.
  } else if (drawNamedSpell(ctx, c, t, small)) {
    // A verified card-specific Effekseer atlas replaces the generic shape.
  } else if (c.kind === 'bolt') {
    drawEffekseerCue(ctx,c,t,r,small);
    bolt(ctx, c, t, r, small);
  } else if (c.kind === 'wave') {
    drawEffekseerCue(ctx,c,t,r,small);
    fieldWave(ctx, c, t, r, small);
  } else if (c.kind === 'shield') {
    const baked=drawEffekseerCue(ctx,c,t,r,small);
    ctx.globalAlpha=baked?.77:1;
    shieldForm(ctx, c, t, r, small);
    if(!small) castSignature(ctx,c,t,r);
  } else if (c.kind === 'growth') {
    drawEffekseerCue(ctx,c,t,r,small);
    risingWeave(ctx, c, t, r, small);
    if(!c.width) castSignature(ctx,c,t,r,small);
  } else {
    const f = fade(t, .23, .39);
    const rise = out(t);
    drawEffekseerCue(ctx,c,t,r,small);
    if (c.impact === 'hit') pressureWave(ctx, c, (t - .13) / .82, r * 1.34, r * .68, small);
    const shape = c.motif === 'frost' ? 'frost' : c.kind === 'veil' ? 'smoke' : 'seal';
    stamp(ctx, texture(shape, c.glow), x, y - 8 - rise * 17, r * (1.50 + .66 * rise),
      r * (1.39 + rise * .40), (t - .5) * .64, f * .85);
    stamp(ctx, texture(c.motif === 'frost' ? 'shards' : 'rift', c.accent), x, y + 10,
      r * (1 + rise), r * (.50 + .64 * rise), t * -.39, f * .45);
    motes(ctx, c, t, r, true, small);
    castSignature(ctx,c,t,r,small);
  }
  ctx.restore();
  if(!reduced) drawSpellParticles(ctx,c,particleElapsed,small,particleBudget);
}

export const SPELL_MOTION_LIFETIME = SPELL_PARTICLE_LIFETIME;

export const spellMotionLifetime = (cue: SpellCue, reduced:boolean) => cue.redLite&&!reduced?redLiteLifetime(cue.redLite):cue.cinematic==='millionYear'?millionYearDuration(reduced):cue.cinematic==='grayV2'?grayV2Duration(cue.grayV2Mark,reduced):cue.cinematic==='timeDuel'?grayResultDuration(reduced?390:TIME_DUEL_MS,reduced,cue.grayResult?.length):cue.cinematic==='timeChaos'?grayResultDuration(reduced||!cue.chaosWaves?390:TIME_CHAOS_MS,reduced,cue.grayResult?.length):cue.cinematic==='returnArmory' ? (reduced?COLORLESS_REDUCED_MS:ARMORY_MS) : cue.cinematic==='friedRice' ? (reduced?COLORLESS_REDUCED_MS:RICE_MS) : cue.cinematic==='heroicMonument' ? monumentDuration(cue.monumentMark?.mode??'enter',reduced) : cue.cinematic==='midasCastle' ? castleDuration(cue.castleMark?.mode??'enter',reduced) : cue.cinematic==='excalibur' ? (reduced?EXCALIBUR_REDUCED_MS:EXCALIBUR_MS) : cue.cinematic==='royalMobilization' ? (reduced?MOBILIZE_REDUCED_MS:MOBILIZE_MS) : cue.cinematic==='imperialCommand' ? (reduced?IMPERIAL_REDUCED_MS:IMPERIAL_MS) : cue.cinematic==='unclothedKing' ? kingDuration(cue.kingMark?.mode??'max',reduced) : cue.cinematic==='noRetreat' ? (reduced?NO_RETREAT_REDUCED_MS:NO_RETREAT_MS) : cue.cinematic==='contractPulse' ? (reduced?430:CONTRACT_PULSE_MS) : cue.cinematic==='restlessDead' ? (reduced?RESTLESS_DEAD_REDUCED_MS:RESTLESS_DEAD_MS) : cue.cinematic==='bloodArmy' ? (reduced?BLOOD_ARMY_REDUCED_MS:BLOOD_ARMY_MS) : cue.cinematic==='skeletonSword' ? (reduced?SKELETON_SWORD_REDUCED_MS:SKELETON_SWORD_MS) : cue.cinematic==='vampireManor' ? manorDuration(cue.manorMark?.mode??'enter',reduced) : cue.cinematic==='forgottenNecropolis' ? necropolisDuration(cue.necropolisMark?.mode??'enter',reduced) : cue.cinematic==='skeletonArmy' ? (reduced?SKELETON_ARMY_REDUCED_MS:SKELETON_ARMY_MS) : cue.cinematic==='madnessInfusion' ? madnessDuration(cue.madnessMark?.outcome??'empty',reduced) : cue.cinematic==='edenGarden' ? (cue.gardenMark?.mode==='bank'?GARDEN_BANK_MS:reduced?GARDEN_REDUCED_MS:cue.gardenMark?.mode==='enter'?GARDEN_ENTER_MS:GARDEN_TAP_MS) : cue.cinematic==='tofuFarewell' ? (reduced?FAREWELL_REDUCED_MS:FAREWELL_MS) : cue.cinematic==='edenEdict' ? (reduced?EDICT_REDUCED_MS:EDICT_MS) : cue.cinematic==='cathedralJudgment' ? (reduced?JUDGMENT_REDUCED_MS:JUDGMENT_INTRO_MS) : cue.cinematic==='judgmentShot' ? (cue.judgmentShot?.flight??240)+360 : cue.cinematic==='wildWrath' ? (reduced?WILD_WRATH_REDUCED_MS:WILD_WRATH_MS) : cue.cinematic==='forestWrath' ? (reduced?WRATH_REDUCED_MS:WRATH_MS) : cue.cinematic==='hedgehogHaven' ? (reduced?HAVEN_REDUCED_MS:HAVEN_MS) : cue.cinematic==='havenLaceration' ? HAVEN_LACERATION_MS : cue.cinematic==='ancientGrove' ? (reduced?GROVE_REDUCED_MS:GROVE_MS) : cue.cinematic==='animalBarrow' ? (reduced?BARROW_REDUCED_MS:BARROW_MS) : cue.cinematic==='wildGathering' ? (reduced?WILD_GATHERING_REDUCED_MS:WILD_GATHERING_MS) : cue.cinematic==='naturalSelection' ? (reduced?NATURAL_SELECTION_REDUCED_MS:NATURAL_SELECTION_MS) : cue.cinematic==='frostwaterStorm' ? frostwaterStormLifetime(cue.frostwaterMark,reduced) : cue.cinematic==='frostwaterSword' ? (reduced?FROSTWATER_SWORD_REDUCED_MS:FROSTWATER_SWORD_MS) : cue.cinematic==='hellSun' ? (reduced?HELL_SUN_REDUCED_MS:HELL_SUN_MS) : cue.cinematic==='infernalPillar' ? (reduced?INFERNAL_PILLAR_REDUCED_MS:INFERNAL_PILLAR_MS) : cue.cinematic==='solarWall' ? (reduced?SOLAR_WALL_REDUCED_MS:SOLAR_WALL_MS) : cue.cinematic==='solarWallHit' ? SOLAR_WALL_HIT_MS : cue.cinematic==='fateSun' ? (reduced?FATE_SUN_REDUCED_MS:FATE_SUN_MS) : cue.cinematic==='sunDice' ? (reduced?SUN_DICE_REDUCED_MS:SUN_DICE_MS) : reduced ? 390 : cue.green ? (cue.green.kind==='sanctuary'?greenLegendaryDuration('sanctuary-arrival',greenMotionLifetime('sanctuary')):greenMotionLifetime(cue.green.kind)) : cue.cinematic === 'sevenCities' ? LEDGER_DURATION_MS : cue.cinematic === 'cosmicReset' ? COSMIC_RESET_MS : cue.cinematic === 'timeField' ? TIME_FIELD_MS : cue.cinematic === 'forestReclaim' ? (cue.forestMarks?.length ? FOREST_RECLAIM_MS : 390) : cue.cinematic === 'primevalForest' ? PRIMEVAL_FOREST_MS : cue.cinematic === 'sinJudge' ? SIN_JUDGE_MS : cue.cinematic === 'arcaneCodex' ? ARCANE_CODEX_MS : cue.cinematic === 'arcaneSphere' ? ARCANE_SPHERE_MS : cue.cinematic === 'hydraOnslaught' ? (cue.hydraStrikes?.length ? HYDRA_ONSLAUGHT_MS : 390) : cue.cinematic === 'hydraFeast' ? (cue.hydraConsumed ? greenLegendaryDuration('hydra-feast',HYDRA_FEAST_MS) : 390) : cue.cinematic === 'legendaryMeteor' ? LEGENDARY_METEOR_MS : cue.cinematic === 'purpleBlackHole' ? PURPLE_BLACK_HOLE_MS : cue.cinematic === 'doomBlackHole' ? DOOM_BLACK_HOLE_MS : cue.cinematic === 'grayTime' ? (cue.cardId===TEMPORAL_DRAGON_BREATH_ID ? TEMPORAL_DRAGON_BREATH_MS : GRAY_TIME_FX_MS) : SPELL_MOTION_LIFETIME;
