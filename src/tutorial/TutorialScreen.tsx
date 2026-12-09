import { useEffect, useRef, useState } from 'react';
import { getCardDef, getColorDef, getEffectiveCreatureStats, getResourceMeta, MANA_COLOR_ORDER, type PlayerId } from '@/engine';
import { cardText, useLocale } from '@/i18n/Locale';
import { ManaCrest } from '@/components/ManaCrest';
import { CardView } from '@/components/CardView';
import { activeLesson, advanceGuide, lessons, startGuide, type Control, type Copy } from './guidedMatch';
import './tutorial.css';

const phaseText = {
  MANA_PICK: ['เลือกมานา', 'Mana Pick'], MAIN_1: ['ช่วงหลัก 1', 'Main 1'],
  DECLARE_ATTACKERS: ['เลือกตัวโจมตี', 'Attackers'], DECLARE_BLOCKERS: ['เลือกตัวบล็อก', 'Blockers'],
  COMBAT_TRICKS: ['ตอบโต้', 'Combat Tricks'], MAIN_2: ['ช่วงหลัก 2', 'Main 2'],
} as const;
const formatClock=(ms:number)=>`${Math.floor(ms/60000)}:${String(Math.floor(ms/1000)%60).padStart(2,'0')}`;

export function TutorialScreen({onExit}: {onExit:()=>void}) {
  const {locale,t}=useLocale();
  const [guide,setGuide]=useState(startGuide);
  const [error,setError]=useState(false);
  const [showGrave,setShowGrave]=useState(false);
  const title=useRef<HTMLHeadingElement>(null);
  const allowed=useRef<HTMLButtonElement>(null);
  const board=useRef<HTMLDivElement>(null);
  const step=activeLesson(guide);
  const s=guide.state, player=s.players.player;
  const tr=(copy:Copy)=>t(...copy);
  useEffect(()=>{ title.current?.focus({preventScroll:true}); },[]);
  useEffect(()=>{
    const button=allowed.current, panel=board.current;
    if (!button || !panel) return;
    // Reveal controls in a scrollable lane or hand on small screens without
    // scrolling the instruction panel out of view.
    const strip=button.closest<HTMLElement>('[data-scroll-strip]');
    if (!strip) return;
    const a=button.getBoundingClientRect(), b=strip.getBoundingClientRect();
    if(a.left<b.left) strip.scrollLeft+=a.left-b.left-8;
    else if(a.right>b.right) strip.scrollLeft+=a.right-b.right+8;
  },[guide.index]);

  function click(control:Control) {
    if(!step || step.control!==control || error) return;
    try {
      const next=advanceGuide(guide,step.id);
      if(control==='graveyard') setShowGrave(true);
      if(control==='resource:YELLOW') setShowGrave(false);
      setGuide(current=>current===guide?next:current);
    } catch {
      setError(true);
    }
  }
  function props(control:Control, isPrimary = true) {
    const enabled=isPrimary && !error && step?.control===control;
    return { type:'button' as const, disabled:!enabled, onClick:()=>click(control),
      ref:enabled?allowed:undefined, 'data-guide-control':control, 'data-guided':enabled?'true':undefined,
      'aria-describedby':enabled?'practice-detail':undefined };
  }
  const primaryHandInstance=(id:string)=>player.hand.find(card=>card.cardId===id&&card.instanceId===id)?.instanceId ?? player.hand.find(card=>card.cardId===id)?.instanceId;
  const name=(id:string)=>cardText(locale,getCardDef(id)).name;
  const zone=(side:PlayerId)=>{
    const actor=s.players[side];
    return <div className="practice-lanes" data-scroll-strip>
      {actor.board.map((c,i)=>{
        const stats=c?getEffectiveCreatureStats(s,c):null;
        const selected=(c && s.combat?.attackers.includes(c.instanceId)) ||
          (side==='player' && ((step?.id==='assign' && i===3) || Object.values(s.combat?.blockers??{}).some(ids=>c && ids.includes(c.instanceId))));
        const label=c?name(c.cardId):t(`ช่อง ${i+1}`,`Lane ${i+1}`);
        return <button key={i} {...props(side==='player'?`lane:${i}`:`enemy:${i}`)} type="button"
          className={`practice-lane ${i===0||i===6?'practice-flank':i===3?'practice-center':''}`}
          aria-label={`${side==='player'?t('ฝ่ายเรา','Friendly'):t('ฝ่ายตรงข้าม','Enemy')}: ${label}`}
          data-selected={selected?'true':undefined}>
          {c && stats?<><strong>{label}</strong><span>{stats.attack} ⚔ · {c.health} ♥</span>
            <small>{[c.tapped&&'Tap',c.statuses.sleep>0&&'Sleep',c.statuses.burn>0&&'Burn',c.armor>0&&`${c.armor} Armor`].filter(Boolean).join(' · ')}</small></>:<>
            <span aria-hidden="true">{i+1}</span><small>{i===0||i===6?'FLANK':i===3?'CENTER':'•'}</small></>}
        </button>;
      })}
    </div>;
  };
  const hero=(side:PlayerId)=>{
    const a=s.players[side];
    const label=side==='ai'?t('ฮีโร่ฝ่ายตรงข้าม','Enemy hero'):t('ฮีโร่ของคุณ','Your hero');
    const info=<><ManaCrest color={a.hero.color} className="w-7 h-7"/><strong>{label}</strong><span>♥ {a.hero.hp} · {t('เกราะ','Armor')} {a.hero.armor}</span>
      {a.hero.statuses.burn>0&&<span>Burn {a.hero.statuses.burn}</span>}<span className="practice-clock">{formatClock(s.clock.remainingMs[side])}</span></>;
    return side==='ai'?<button {...props('enemyHero')} className="practice-hero" aria-label={label}>{info}</button>:<div className="practice-hero">{info}</div>;
  };
  return (
    <main className="practice" aria-labelledby="practice-title">
      <div className="practice-coach">
        <header className="practice-header"><h1 id="practice-title" tabIndex={-1} ref={title}>{t('ฝึกเล่นทีละขั้น','Guided Practice')}</h1>
          <button type="button" className="practice-exit" onClick={onExit}>{step?t('จบบทฝึก','End Tutorial'):t('กลับหน้าหลัก','Back to Lobby')}</button>
        </header>
        <section className="practice-dialog" aria-labelledby="practice-step" aria-live="polite" aria-atomic="true">
          <div className="practice-progress">
            <span>{step ? t(`ขั้น ${guide.index+1} / ${lessons.length}`,`Step ${guide.index+1} / ${lessons.length}`) : t('ฝึกครบแล้ว','Tutorial complete')}</span>
            <progress value={step?guide.index+1:lessons.length} max={lessons.length} aria-label={t('ความคืบหน้าบทฝึก','Tutorial progress')}/>
          </div>
          <h2 id="practice-step">{error?t('บทฝึกหยุดชั่วคราว','Tutorial interrupted'):step?tr(step.title):t('ชนะแล้ว!','You won!')}</h2>
          <p id="practice-detail">{error?t('กลับหน้าหลักได้เลย หรือเริ่มบทฝึกใหม่','Return to the lobby or restart the tutorial.'):step?tr(step.detail):t('คุณผ่านบทฝึกแล้ว พร้อมลองเล่นกับบอทหรือเพื่อนในแมตช์จริง','You finished the tutorial. Try a regular match against the AI or a friend.')}</p>
          {error?<button type="button" onClick={()=>{setError(false);setShowGrave(false);setGuide(startGuide());}}>{t('เริ่มใหม่','Restart')}</button>:null}
          {step?.control==='command'&&step.button&&<button {...props('command')} className="practice-command">{tr(step.button)}</button>}
          {step?.control==='x:2'&&<div className="practice-choice">
            {[0,1,2,3].map(x=>x===2?<button key={x} {...props('x:2')}>X = 2</button>:<button key={x} type="button" disabled>X = {x}</button>)}
          </div>}
        </section>
      </div>
      <div ref={board} className="practice-board" data-night={s.timeOfDay==='NIGHT'} data-biome={player.field?.biome??'STONE'}>
        <div className="practice-phase">
          <span>{s.timeOfDay==='DAY'?t('☀ กลางวัน','☀ Day'):t('☾ กลางคืน','☾ Night')}</span>
          <span>{s.phase==='MULLIGAN'?'Mulligan':s.phase==='GAME_OVER'?t('จบเกม','Game over'):tr(phaseText[s.turnStep])}</span>
          <span>{t(`รอบ ${s.roundNumber}`,`Round ${s.roundNumber}`)}</span>
        </div>
        <div className="practice-side">{hero('ai')}
          {s.players.ai.field&&<span className="practice-field">{name(s.players.ai.field.cardId)}</span>}
        </div>
        {zone('ai')}
        <div className="practice-middle" aria-hidden="true">◆</div>
        {zone('player')}
        <div className="practice-side">{hero('player')}
          {player.field&&<button {...props('field')} className="practice-field"><strong>{name(player.field.cardId)}</strong><small>{player.field.tapped?'Tap':t('ใช้ความสามารถ','Activate ability')}</small></button>}
          <button {...props('graveyard')} className="practice-pile">{t('สุสาน','Graveyard')} · {player.graveyard.length}</button>
        </div>
        {showGrave&&<div className="practice-grave" role="region" aria-label={t('การ์ดในสุสาน','Graveyard cards')}>
          <strong>{t('การ์ดในสุสาน','Graveyard cards')}</strong><span>{player.graveyard.map(c=>name(c.cardId)).join(' · ')}</span>
        </div>}
        {(s.turnStep==='MANA_PICK'||s.phase==='MULLIGAN')&&<div className="practice-mana" aria-label={t('เลือกมานา','Mana choice')}>
          {MANA_COLOR_ORDER.map(color=>{
            const d=getColorDef(color);
            return <button key={color} {...props(`mana:${color}`)} aria-label={t(`เลือกมานาสี${d.name}`,`Pick ${d.nameEn} mana`)}>
              <ManaCrest color={color} className="w-6 h-6"/><span>{t(d.name,d.nameEn)}</span>
            </button>;
          })}
        </div>}
        {s.phase!=='MULLIGAN'&&<div className="practice-mana" aria-label={t('มานาคงเหลือ','Available mana')}>
          {MANA_COLOR_ORDER.map(color=><span className="practice-pip" key={color} title={t(getColorDef(color).name,getColorDef(color).nameEn)}>
            <ManaCrest color={color} className="w-5 h-5"/>{player.manaPool[color]}
          </span>)}
        </div>}
        <div className="practice-mana practice-resources" aria-label={t('ทรัพยากรสุสาน','Graveyard Resources')}>
          {MANA_COLOR_ORDER.map(color=>{
            const r=getResourceMeta(color);
            return <button key={color} {...props(`resource:${color}`)} title={t(r.name,r.nameEn)}>
              <ManaCrest color={color} className="w-5 h-5"/><span>{t(r.name,r.nameEn)} · {player.resources[color]}</span>
            </button>;
          })}
        </div>
      </div>
      <section className="practice-hand-wrap" aria-label={t('มือของคุณ','Your hand')}>
        <h2>{t('มือของคุณ','Your hand')} · {player.hand.length}</h2>
        <div className="practice-hand" data-scroll-strip>
          {player.hand.map(c=><button key={c.instanceId} {...props(`hand:${c.cardId}`,primaryHandInstance(c.cardId)===c.instanceId)} aria-label={name(c.cardId)} className="practice-card"
            data-selected={step?.id==='confirm-hand'&&c.cardId==='volcanic_burst'?'true':undefined}>
            <CardView cardId={c.cardId} size="xs" paintedFrame readOnlyPreview/>
          </button>)}
        </div>
      </section>
    </main>
  );
}
