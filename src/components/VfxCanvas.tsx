import { hasBakedSpellIntro, warmLegendaryIntro, drawLegendaryIntro, MIDAS_NATIVE_PROP_IDS } from '@/vfx/legendaryRefresh';
import { ICE_STORM_ID } from '@/vfx/authoredBattleSpells';
import {armoryFxFor, prepareArmorySpell} from '@/vfx/armorySpellFx';
import {newParticleBudget, prepareSpellParticles} from '@/vfx/spellParticles';
import { prepareNamedSpell, usesNamedSpell } from '@/vfx/namedSpellFx';
import { warmLegendaryMeteor } from '@/vfx/legendaryMeteor';
import { LEDGER_ID, isLedgerMobileDevice, prefersLedgerHD, warmSevenCities } from '@/vfx/sevenCities';
import { TIME_DUEL_ID,warmTimeDuel } from '@/vfx/timeDuel';
import { COSMIC_RESET_ID, warmCosmicReset } from '@/vfx/cosmicReset';
import { TIME_CHAOS_ID, warmTimeChaos } from '@/vfx/timeChaos';
import { TIME_FIELD_ID, warmTimeField } from '@/vfx/timeField';
import { FOREST_RECLAIM_ID, warmForestReclaim } from '@/vfx/forestReclaim';
import { PRIMEVAL_FOREST_ID, warmPrimevalForest } from '@/vfx/primevalForest';
import { SIN_JUDGE_ID, warmSinJudge } from '@/vfx/sinJudge';
import { ARCANE_CODEX_ID, warmArcaneCodex } from '@/vfx/arcaneCodex';
import { ARCANE_SPHERE_ID, warmArcaneSphere } from '@/vfx/arcaneSphere';
import { HYDRA_ONSLAUGHT_ID, warmHydraOnslaught } from '@/vfx/hydraOnslaught';
import { HYDRA_FEAST_ID, warmHydraFeast } from '@/vfx/hydraFeast';
import { DOOM_SPELL_ID, warmDoomBlackHole } from '@/vfx/doomBlackHole';
import { warmGrayTimeSpell } from '@/vfx/grayTimeSpellFx';
import { effekseerLayerFor, prepareEffekseerLayer } from '@/vfx/effekseerSprites';
import { useEffect, useRef } from 'react';
import { useGameStore } from '@/store/useGameStore';
import { getGuardAnchor, ParticleEngine } from '@/vfx';
import { vfxBus } from '@/vfx';
import type { FxQuality } from '@/vfx';
import { readViewportMode } from '@/hooks/useViewportMode';
import { drawGuardCrests, type GuardCrest } from './GuardCrestFx';
import { getSlotCenter, getTargetCenter } from '@/vfx/domCoords';
import {
  drawLegendarySummon, getLegendarySummon, legendaryParticles,
  LEGENDARY_SUMMON_DURATION, prepareLegendaryImage, type LegendarySummon,
} from '@/vfx/legendarySummon';
import type { PlayerId } from '@/engine/types';
import { drawSpellMotion, prepareSpellAtlas, spellMotionLifetime } from '@/vfx/spellMotion';
import type { SpellCue } from '@/vfx/spellShowcase';
import type { Point } from '@/vfx/types';
import { drawEresaShift, eresaShiftDuration, eresaShifts, prepareEresaShift, type EresaShift } from '@/vfx/eresaShift';
import { ERESA_DAY, ERESA_NIGHT } from '@/engine/glojoConfirmed';

type SummonFx = {
  instanceId: string; side: PlayerId; slot: number; queuedAt: number;
  summon: LegendarySummon; image?: HTMLImageElement;
  particles: ReturnType<typeof legendaryParticles>; startedAt?: number; at?: Point;
};


export function VfxCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<ParticleEngine | null>(null);
  const wakeRef = useRef<(() => void) | null>(null);
  const fxQuality = useGameStore((s) => s.settings.fxQuality) ?? 'high';
  const qualityRef = useRef<FxQuality>(fxQuality);

  useEffect(() => {
    qualityRef.current = fxQuality;
    engineRef.current?.setQuality(fxQuality);
    wakeRef.current?.();
  }, [fxQuality]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = (() => {
      try {
        return canvas.getContext('2d');
      } catch {
        return null;
      }
    })();
    if (!ctx) return;

    const engine = new ParticleEngine();
    engine.setQuality(qualityRef.current);
    engine.preloadColorArtwork();
    engineRef.current = engine;

    let viewportW = canvas.clientWidth || window.innerWidth;
    let viewportH = canvas.clientHeight || window.innerHeight;

    const updateViewport = () => {
      const compact = readViewportMode().isMobile;
      engine.setCompactCombat(compact);
      const dpr = Math.min(window.devicePixelRatio || 1, compact ? 1 : 2);
      viewportW = canvas.clientWidth || window.innerWidth;
      viewportH = canvas.clientHeight || window.innerHeight;
      const targetW = Math.floor(viewportW * dpr);
      const targetH = Math.floor(viewportH * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      engine.setViewport(viewportW, viewportH);
      wakeRef.current?.();
    };

    updateViewport();
    window.addEventListener('resize', updateViewport);

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        updateViewport();
      });
      resizeObserver.observe(document.documentElement);
      resizeObserver.observe(canvas);
    }

    const spellFx: Array<{ cue: SpellCue; start: number }> = [];
    const midasProps: Array<{id:string;side:'player'|'ai';start:number}> = [];
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const narrativeFxMobile = () => isLedgerMobileDevice(navigator.userAgent,
      Boolean(window.matchMedia?.('(pointer: coarse)').matches), navigator.maxTouchPoints > 0,
      (navigator as Navigator & {userAgentData?: {mobile?: boolean}}).userAgentData?.mobile);
    const narrativeWantsHD = () => prefersLedgerHD(qualityRef.current, narrativeFxMobile(), Boolean(reduceMotion?.matches));
    const warmHeldCinematics = (state: ReturnType<typeof useGameStore.getState>) => {
      const hand = state.gameState?.players.player.hand;
      if (document.hidden || reduceMotion?.matches || !hand) return;
      const high=narrativeWantsHD();
      if(high&&hand.some(card=>card.cardId===LEDGER_ID))warmSevenCities(true);
      const inspectedId=state.practiceCardId ?? state.inspectedCard?.cardId ?? state.hoveredCard?.cardId;
      if(inspectedId&&hand.some(card=>card.cardId===inspectedId))warmLegendaryIntro(inspectedId,high);
    };
    warmHeldCinematics(useGameStore.getState());
    const unsubscribe = vfxBus.subscribe((cmd) => {
      if (document.hidden) return;
      if (cmd.type === 'SPELL_SHOWCASE') {
        const cues = cmd.cues.filter(cue => reduceMotion?.matches || cue.cardId!==ICE_STORM_ID).slice(0,8);
        if (!cues.length) return; // The full Ice Storm cue is owned by AtmosphereFx.
        const now = performance.now();
        if (!reduceMotion?.matches) {
          prepareSpellAtlas();
          for (const cue of cues) {
            warmLegendaryIntro(cue.cardId,narrativeWantsHD());
            if (cue.cinematic === 'doomBlackHole') { warmDoomBlackHole(); continue; }
            if(cue.cinematic==='sevenCities'){warmSevenCities(narrativeWantsHD());continue;}
            if(cue.cinematic==='timeDuel'){warmTimeDuel();continue;}
            if (cue.cinematic === 'cosmicReset') { warmCosmicReset(narrativeWantsHD()); continue; }
            if (cue.cinematic === 'timeChaos') { if(cue.chaosWaves)warmTimeChaos(); continue; }
            if (cue.cinematic === 'timeField') { warmTimeField(); continue; }
            if (cue.cinematic === 'forestReclaim') { if(cue.forestMarks?.length) warmForestReclaim(); continue; }
            if (cue.cinematic === 'primevalForest') { warmPrimevalForest(); continue; }
            if (cue.cinematic === 'sinJudge') { warmSinJudge(); continue; }
            if (cue.cinematic === 'arcaneCodex') { warmArcaneCodex(); continue; }
            if (cue.cinematic === 'arcaneSphere') { warmArcaneSphere(); continue; }
            if (cue.cinematic === 'hydraOnslaught') { if (cue.hydraStrikes?.length) warmHydraOnslaught(); continue; }
            if (cue.cinematic === 'hydraFeast') { if (cue.hydraConsumed) warmHydraFeast(); continue; }
            if (cue.cinematic === 'grayTime') { warmGrayTimeSpell(cue.cardId); continue; }
            prepareSpellParticles(cue);
            if (cue.cinematic === 'legendaryMeteor') warmLegendaryMeteor();
            else {
              if(armoryFxFor(cue)) prepareArmorySpell(cue);
              else if (usesNamedSpell(cue)) prepareNamedSpell(cue.cardId);
              prepareEffekseerLayer(effekseerLayerFor(cue));
            }
          }
        }
        for (const cue of cues) spellFx.push({ cue, start: now + cue.delay });
        if (spellFx.length > 14) spellFx.splice(0, spellFx.length - 14);
        wake();
        return;
      }
      if (cmd.type === 'CLEAR_ALL') spellFx.length = midasProps.length = 0;
      engine.spawn(cmd);
      wake();
    });

    const crests: GuardCrest[] = [];
    const summonFx: SummonFx[] = [];
    const shifts: Array<EresaShift & { start: number }> = [];
    const seenSummons = new Set<string>();
    const unsubscribeSummons = useGameStore.subscribe((next, previous) => {
      if (next.practiceCardId!==previous.practiceCardId||next.gameState?.players.player.hand!==previous.gameState?.players.player.hand||next.inspectedCard!==previous.inspectedCard||next.hoveredCard!==previous.hoveredCard) warmHeldCinematics(next);
      if (next.gameState?.matchId !== previous.gameState?.matchId) {
        shifts.length = 0;
        summonFx.length = 0;
        spellFx.length = midasProps.length = 0;
        seenSummons.clear();
      }
      if (!document.hidden && next.displayState !== previous.displayState) {
        for (const shift of eresaShifts(previous.displayState, next.displayState)) {
          if (!reduceMotion?.matches) prepareEresaShift();
          if (shifts.length >= 4) shifts.shift();
          shifts.push({ ...shift, start: performance.now() });
          wake();
        }
      }
      const event = next.activeEvent;
      if (document.hidden || !event || event.id === previous.activeEvent?.id) return;
      if (!reduceMotion?.matches && (event.type==='FIELD_PLAYED'||event.type==='SCHEDULED_SPELL_IMPACT'||event.type==='SPELL_CAST') &&
          MIDAS_NATIVE_PROP_IDS.has(event.cardId) && (event.cardId!=='dec13-midas-037'||event.type==='SCHEDULED_SPELL_IMPACT')){
        warmLegendaryIntro(event.cardId,narrativeWantsHD());
        if(midasProps.length>=3)midasProps.shift();
        midasProps.push({id:event.cardId,side:event.playerId,start:performance.now()});
        wake();
      }
      if (event.type === 'CARD_PLAYED' && !reduceMotion?.matches) {
        warmLegendaryIntro(event.cardId,narrativeWantsHD());
        if(event.cardId===LEDGER_ID)warmSevenCities(narrativeWantsHD());
        if(event.cardId===TIME_DUEL_ID)warmTimeDuel();
        if (event.cardId === COSMIC_RESET_ID) warmCosmicReset(narrativeWantsHD());
        if (event.cardId === TIME_CHAOS_ID) warmTimeChaos();
        if (event.cardId === TIME_FIELD_ID) warmTimeField();
        if (event.cardId === FOREST_RECLAIM_ID) warmForestReclaim();
        if (event.cardId === PRIMEVAL_FOREST_ID) warmPrimevalForest();
        if (event.cardId === SIN_JUDGE_ID) warmSinJudge();
        if (event.cardId === ARCANE_CODEX_ID) warmArcaneCodex();
        if (event.cardId === ARCANE_SPHERE_ID) warmArcaneSphere();
        if (event.cardId === HYDRA_ONSLAUGHT_ID) warmHydraOnslaught();
        if (event.cardId === HYDRA_FEAST_ID) warmHydraFeast();
        if (event.cardId === DOOM_SPELL_ID) warmDoomBlackHole();
        warmGrayTimeSpell(event.cardId);
        prepareLegendaryImage(getLegendarySummon(event.cardId)?.url);
      } else if (event.type === 'MINION_SUMMONED' && !seenSummons.has(event.id)) {
        if (!reduceMotion?.matches && (event.cardId === ERESA_DAY || event.cardId === ERESA_NIGHT)) prepareEresaShift();
        const summon = getLegendarySummon(event.cardId);
        if(summon?.nativeId)warmLegendaryIntro(summon.nativeId,narrativeWantsHD());
        if (!summon) return;
        if(seenSummons.size >= 128) seenSummons.delete(seenSummons.values().next().value!);
        seenSummons.add(event.id);
        if (summonFx.length >= 3) summonFx.shift();
        summonFx.push({ instanceId: event.instanceId, side: event.playerId,
          slot: event.slotIndex ?? event.boardIndex, summon,
          image: reduceMotion?.matches ? undefined : prepareLegendaryImage(summon.url),
          particles: legendaryParticles(event.id), queuedAt: performance.now() });
        wake();
      }
    });

    const unsubscribeGuard = useGameStore.subscribe((next, previous) => {
      if (next.gameState?.matchId !== previous.gameState?.matchId) crests.length = 0;
      if (document.hidden || next.damagedTargets === previous.damagedTargets) return;
      for (const event of next.damagedTargets) {
        if (event.kind !== 'guard' || previous.damagedTargets.some(({ id }) => id === event.id)) continue;
        const at = getGuardAnchor(event.target);
        if (at) {
          if (crests.length >= 6) crests.shift();
          crests.push({ id: event.id, at, age: 0 });
        }
      }
      wake();
    });

    let rafId: number | undefined;
    let lastTime = performance.now();
    let hadActiveFrame = false;

    const hasWork = () =>
      engine.getActiveCount() > 0 || crests.length > 0 || summonFx.length > 0 || spellFx.length > 0 || midasProps.length > 0 || shifts.length > 0 || engine.isAmbientEnabled();

    function wake() {
      if (rafId !== undefined || document.hidden || (!hasWork() && !hadActiveFrame)) return;
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(tick);
    }

    const onVisibility = () => {
      if (!document.hidden) {
        wake();
        return;
      }
      if (rafId !== undefined) window.cancelAnimationFrame(rafId);
      rafId = undefined;
      crests.length = summonFx.length = spellFx.length = midasProps.length = shifts.length = 0;
      engine.clear();
      if (hadActiveFrame) ctx.clearRect(0, 0, viewportW, viewportH);
      hadActiveFrame = false;
    };

    const tick = (nowMs: number) => {
      rafId = undefined;
      if (document.hidden) return;
      const dtSec = Math.min(0.05, Math.max(0, (nowMs - lastTime) / 1000));
      lastTime = nowMs;

      const isActive = hasWork();

      if (isActive) {
        engine.step(dtSec, nowMs);
        ctx.clearRect(0, 0, viewportW, viewportH);
        engine.render(ctx);
        const compactSpellFx = Math.min(viewportW, viewportH) < 560;
        const particleBudget = newParticleBudget(compactSpellFx || qualityRef.current === 'low');
        for (let i = spellFx.length - 1; i >= 0; i--) {
          const fx = spellFx[i], age = nowMs - fx.start;
          const reduce = Boolean(reduceMotion?.matches);
          if (age >= spellMotionLifetime(fx.cue, reduce)) spellFx.splice(i, 1);
          else drawSpellMotion(ctx, fx.cue, age, qualityRef.current, reduce,
            (fx.cue.cardId&&(fx.cue.cardId===LEDGER_ID||hasBakedSpellIntro(fx.cue.cardId))) ? narrativeFxMobile() : compactSpellFx, particleBudget);
        }
        for(let i=midasProps.length-1;i>=0;i--){
          const fx=midasProps[i],t=(nowMs-fx.start)/2400;
          if(t>=1||reduceMotion?.matches){midasProps.splice(i,1);continue;}
          const w=Math.min(viewportW*.87,viewportH*1.18,655),h=w*9/16;
          const field=fx.id==='dec13-midas-013'?getSlotCenter(fx.side,0,'FIELD'):null;
          const x=Math.min(viewportW-w/2-6,Math.max(w/2+6,field?.x??viewportW/2));
          const y=Math.min(viewportH-h/2-6,Math.max(h/2+6,field?.y??viewportH*.5));
          drawLegendaryIntro(ctx,fx.id,t,{x,y,w,h},false,narrativeWantsHD());
        }
        for (let i = summonFx.length - 1; i >= 0; i--) {
          const fx = summonFx[i];
          // Store publishes before React commits the new card. Use the actual card
          // center when available; never guess from raw grid indices or mouse position.
          if (!fx.at) {
            const at = getTargetCenter({ kind: 'MINION', instanceId: fx.instanceId }) ??
              (nowMs - fx.queuedAt > 72 ? getSlotCenter(fx.side, fx.slot, 'CREATURE') : null);
            if (at && at.x > 0 && at.y > 0 && at.x < viewportW && at.y < viewportH) {
              fx.at = at;
              fx.startedAt = nowMs;
            } else if (nowMs - fx.queuedAt > 260) summonFx.splice(i, 1);
          }
          if (!fx.at || fx.startedAt === undefined) continue;
          const age = (nowMs - fx.startedAt) / 1000;
          if (age >= (reduceMotion?.matches ? .45 : LEGENDARY_SUMMON_DURATION)) {
            summonFx.splice(i, 1);
            continue;
          }
          drawLegendarySummon(ctx, fx.summon, fx.image, fx.particles, fx.at, age, viewportW, viewportH,
            qualityRef.current, Boolean(reduceMotion?.matches));
        }
        for (let i = shifts.length - 1; i >= 0; i--) {
          const fx = shifts[i], age = nowMs - fx.start;
          const reduce = Boolean(reduceMotion?.matches);
          if (age >= eresaShiftDuration(reduce)) { shifts.splice(i, 1); continue; }
          const at = getTargetCenter({ kind: 'MINION', instanceId: fx.instanceId });
          if (at && at.x > 0 && at.y > 0 && at.x < viewportW && at.y < viewportH) drawEresaShift(ctx, at, age, fx.intoNight,
            compactSpellFx || qualityRef.current === 'low', reduce, viewportW, viewportH);
        }
        drawGuardCrests(ctx, crests, qualityRef.current);
        for (let i = crests.length - 1; i >= 0; i--) {
          crests[i].age += dtSec;
          if (crests[i].age >= 0.46) crests.splice(i, 1);
        }
        hadActiveFrame = true;
      } else if (hadActiveFrame) {
        ctx.clearRect(0, 0, viewportW, viewportH);
        hadActiveFrame = false;
      }

      if (hasWork() || hadActiveFrame) rafId = window.requestAnimationFrame(tick);
    };

    wakeRef.current = wake;
    document.addEventListener('visibilitychange', onVisibility);
    wake();

    return () => {
      if (rafId !== undefined) window.cancelAnimationFrame(rafId);
      wakeRef.current = null;
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('resize', updateViewport);
      resizeObserver?.disconnect();
      unsubscribe();
      unsubscribeGuard();
      unsubscribeSummons();
      engine.clear();
      engineRef.current = null;
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 w-screen h-screen z-40"
    />
  );
}
