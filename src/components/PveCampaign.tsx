import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import campaignStory from '../data/pve-campaign-story.json';
import { findCardDefView } from '../engine/cardRegistry';
import { createPveNpcMatch, PVE_NPC_MATCHES } from '../engine/pveNpcMatches';
import { preloadMatchEngine, registerPveNpcSync } from '../store/lobbyLazyModules';
registerPveNpcSync({ PVE_NPC_MATCHES, createPveNpcMatch });
void preloadMatchEngine();
import { getPveObjectiveSpec } from '../engine/pveObjectiveCatalog';
import { PVE_CHAPTER_GOLD, PVE_STAGES_PER_CHAPTER, readPveProgress } from '../engine/pveProgress';
import { useLocale } from '../i18n/Locale';
import './PveCampaign.css';

type Beat = { speaker: string; text: string; frame?: number };
type Episode = {
  id: string; number: number; npc: string; title: string; dialogue: string; objective: string;
  role: string; beats?: Beat[];
};
type Chapter = { number: number; id: string; theme: string; color: string; leader: string; story: string; stages: Episode[] };

export type PveCampaignProps = {
  account?: boolean;
  accountEnding?: CampaignEnding;
  onEnding?: (choice: CampaignEnding) => Promise<void>;
  saving?: boolean;
  onRetry?: () => void;
  onDismiss?: () => void;
  clearedStages: number;
  gold: number;
  deckName: string;
  onStart: (npcId: string) => void;
  onClose: () => void;
  initialNpcId?: string;
  launchError?: string;
  matchResult?: { npcId: string; won: boolean; goldAwarded?: number };
};

type CampaignEnding = 'dawn' | 'one-more-night';
const endingKey = 'arcane-pve-campaign-ending-v1';

function readEnding(): CampaignEnding | undefined {
  try {
    const value = localStorage.getItem(endingKey);
    return value === 'dawn' || value === 'one-more-night' ? value : undefined;
  } catch {
    return undefined;
  }
}

const endingStory: Record<CampaignEnding, { title: string; titleEn: string; text: string; textEn: string }> = {
  dawn: {
    title: 'รุ่งอรุณที่ไม่มีวันย้อน', titleEn: 'A dawn that cannot be undone',
    text: 'เจ้าสาววางมือจากเฟือง ระฆังตีบอกเช้าเป็นครั้งแรก ประตูเมืองเปิดรับแสง ผู้รอดชีวิตทยอยข้ามกำแพง ส่วนชื่อของคนที่ไม่กลับมา เราจารึกไว้ในวิหารแทนการลบคืนที่เสียพวกเขาไป',
    textEn: 'The Bride lets go of the gears. The bell rings for morning for the first time, and the gates open to the light. The survivors walk beyond the walls. We carve the names of those who did not return in the sanctuary, rather than erase the night we lost them.',
  },
  'one-more-night': {
    title: 'อีกหนึ่งคืนให้คนที่ยังกลับไม่ถึง', titleEn: 'One more night for those still out there',
    text: 'เจ้าสาวยั้งระฆังอีกครั้งเดียว เรากลับไปรับขบวนสุดท้ายจากรอยแยก เมื่อทุกคนขึ้นรถ เฟืองเงินที่ยื้อเมืองไว้แตกในมือนาง รุ่งเช้าจึงมาถึงพร้อมคนที่เกือบถูกทิ้ง และนาฬิกาเรือนนั้นจะไม่ย้อนให้ใครอีก',
    textEn: 'The Bride holds back the bell once more. We go back through the rift for the last train. When every passenger is aboard, the silver gear that held the city together breaks in her hand. Dawn comes with the ones we nearly left behind, and the clock will turn back for no one again.',
  },
};

const chapters = campaignStory as Chapter[];
const tones = ['#f6dfae', '#efba67', '#80d9f4', '#a9cf7c', '#ff9369', '#da9fee', '#c3d6df'];
const byNpc = new Map(PVE_NPC_MATCHES.map((npc) => [npc.id, npc]));
const base = `${import.meta.env.BASE_URL}pve/`;
const background = (id: string) => `url("${base}maps/${id}.webp")`;
const pad = (n: number) => String(n).padStart(2, '0');
const ordinal = (chapter: Chapter, episode: Episode) => (chapter.number - 1) * PVE_STAGES_PER_CHAPTER + episode.number;

function segmentStyle(index: number, tone: string): CSSProperties {
  const row = (cols: number) => Math.floor(index / cols) + 1;
  const col = (cols: number) => row(cols) % 2 ? (index % cols) + 1 : cols - (index % cols);
  const shift = [0, -18, 11, -14, 6, -8, 16, -18, 14, -8][index] ?? 0;
  return {
    '--pve-tone': tone,
    '--pve-row': row(5), '--pve-col': col(5),
    '--pve-phone-row': row(2), '--pve-phone-col': col(2),
    '--pve-shift': `${shift}px`, '--pve-phone-shift': `${shift * .35}px`,
  } as CSSProperties;
}

function EpisodePortrait({ episode, frame, chapterId }: { episode: Episode; frame: number; chapterId: string }) {
  const [fallback, setFallback] = useState(0);
  const attempts = [...new Set([frame, ...(frame === 3 ? [1] : []), 0])];
  const fallbackIcon = fallback >= attempts.length;
  const src = fallbackIcon ? `${base}icons/${chapterId}.webp`
    : `${base}npc/${chapterId}/${pad(episode.number)}-${attempts[fallback]}.webp`;
  return (
    <img src={src} alt={episode.npc} decoding="async"
      className={`pve-campaign__portrait${fallbackIcon ? ' pve-campaign__portrait--fallback' : ''}`}
      onError={() => { if (!fallbackIcon) setFallback((step) => step + 1); }} />
  );
}

export default function PveCampaign({ account,accountEnding,onEnding,saving,onRetry,onDismiss,clearedStages, gold, deckName, onStart, onClose, initialNpcId, launchError, matchResult }: PveCampaignProps) {
  const { t } = useLocale();
  const progress = readPveProgress({ clearedStages, gold });
  const [chapterNumber, setChapterNumber] = useState(() => chapters.find((ch) =>
    ch.stages.some((episode) => episode.id === initialNpcId || episode.id === matchResult?.npcId))?.number ?? 0);
  const chapter = chapters.find((ch) => ch.number === chapterNumber && progress.clearedStages >= (ch.number - 1) * PVE_STAGES_PER_CHAPTER);
  const [selected, setSelected] = useState<Episode>();
  const [dialogueIndex, setDialogueIndex] = useState(0);
  const [localEnding, setEnding] = useState<CampaignEnding | undefined>(() => account ? undefined : readEnding());
  const ending = account ? accountEnding : localEnding;
  const [choosing,setChoosing] = useState(false);
  const goldLabel = account ? t('ทองบัญชี','Account Gold') : t('ทอง PvE ในเครื่อง','Local PvE Gold');
  const returnFocus = useRef<HTMLButtonElement | null>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const previousButton = useRef<HTMLButtonElement | null>(null);
  const mapRef = useRef<HTMLDivElement>(null);
  const routeRef = useRef<SVGSVGElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const restoredFocus = useRef(false);

  useEffect(() => {
    const npcId = initialNpcId ?? matchResult?.npcId;
    if (!npcId || !chapter || restoredFocus.current) return;
    const episode = Array.from(scrollRef.current?.querySelectorAll<HTMLButtonElement>('[data-npc-id]') ?? [])
      .find((button) => button.dataset.npcId === npcId && !button.disabled);
    if (episode) {
      restoredFocus.current = true;
      episode.focus();
    }
  }, [chapter, initialNpcId, matchResult?.npcId]);

  useLayoutEffect(() => {
    const map = mapRef.current;
    const svg = routeRef.current;
    if (!chapter || !map || !svg) return;
    const trace = () => {
      const box = map.getBoundingClientRect();
      const points = Array.from(map.querySelectorAll<HTMLElement>('.pve-campaign__medallion'), (item) => {
        const r = item.getBoundingClientRect();
        return [r.x + r.width / 2 - box.x, r.y + r.height / 2 - box.y];
      });
      if (!box.width || !box.height || !points.length) return;
      const path = points.map(([x, y], i) => {
        if (i === 0) return `M${x},${y}`;
        const [prevX, prevY] = points[i - 1];
        const middleX = (prevX + x) / 2;
        return `C${middleX},${prevY} ${middleX},${y} ${x},${y}`;
      }).join(' ');
      svg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
      svg.querySelectorAll('path').forEach((item) => item.setAttribute('d', path));
    };
    trace();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', trace);
      return () => window.removeEventListener('resize', trace);
    }
    const observer = new ResizeObserver(trace);
    observer.observe(map);
    return () => observer.disconnect();
  }, [chapter]);

  useEffect(() => {
    if (!selected) return;
    const d = dialogRef.current;
    if (d && !d.open) {
      if (typeof d.showModal === 'function') d.showModal();
      else d.setAttribute('open', '');
    }
  }, [selected]);

  function closeDialogue() {
    setDialogueIndex(0);
    if (typeof dialogRef.current?.close === 'function') dialogRef.current.close();
    setSelected(undefined);
    previousButton.current?.focus();
  }

  function chooseEnding(choice: CampaignEnding) {
    if (ending || progress.clearedStages !== chapters.length * PVE_STAGES_PER_CHAPTER) return;
    if (account) {
      if (!onEnding || choosing) return;
      setChoosing(true);
      void onEnding(choice).finally(() => setChoosing(false));
      return;
    }
    setEnding(choice);
    try { localStorage.setItem(endingKey, choice); } catch { /* Ending can still be read this session. */ }
  }

  const beats = selected?.beats?.length ? selected.beats : selected ? [{ speaker: selected.npc, text: selected.dialogue }] : [];
  const dialogueComplete = beats.length > 0 && dialogueIndex >= beats.length;
  const displayedIndex = Math.min(dialogueIndex, beats.length - 1);
  const beat = beats[displayedIndex];
  const frame = beats.slice(0, displayedIndex + 1).reverse().find((line) => line.frame !== undefined)?.frame ?? 0;
  const info = selected ? byNpc.get(selected.id) : undefined;
  const objective = selected ? getPveObjectiveSpec(selected.id) : undefined;
  const cardCounts = new Map<string, number>();
  info?.cardIds.forEach((id) => cardCounts.set(id, (cardCounts.get(id) ?? 0) + 1));

  return (
    <div className="pve-campaign" ref={scrollRef}>
      <div className="pve-campaign__shell">
        <header className="pve-campaign__header">
          <div className="pve-campaign__heading">
            <img src={`${base}icons/campaign.webp`} alt="" />
            <div><small>PROJECT ARCANE TCG · PVE CAMPAIGN</small><h1>{t('คืนที่โลกไม่ยอมจบ', 'The Night That Would Not End')}</h1></div>
          </div>
          <div className="pve-campaign__header-side">
            <output aria-label={goldLabel}>{goldLabel} <b>{progress.gold.toLocaleString()}</b></output>
            <button type="button" onClick={onClose}>{t('กลับโรงเตี๊ยม', 'Back to Tavern')}</button>
          </div>
        </header>

        {saving && <p role="status" className="pve-campaign__notice">{t('กำลังซิงก์กับบัญชี…','Syncing account…')}</p>}
        {onRetry && <div role="alert" className="pve-campaign__notice">
          {t('ยังไม่ได้บันทึกผลด่านนี้ โปรดลองใหม่ก่อนปิดเกม','Stage not saved yet. Retry before closing.')}
          <button type="button" onClick={onRetry}>{t('ลองบันทึกใหม่','Retry save')}</button>
          <button type="button" onClick={onDismiss}>{t('ทิ้งผลที่ยังไม่ได้บันทึก','Discard unsaved result')}</button>
        </div>}
        {matchResult && (
          <p className={`pve-campaign__notice${matchResult.won ? ' is-won' : ''}`} role="status">
            {matchResult.won ? t('ชนะการต่อสู้', 'Battle won') : t('ยังไม่ผ่านด่านนี้ ลองใหม่ได้', 'Episode not cleared. Try again.')}
            {!!matchResult.goldAwarded && matchResult.goldAwarded > 0 && <> · +{matchResult.goldAwarded} {t('ทอง PvE', 'PvE Gold')}</>}
          </p>
        )}

        {progress.clearedStages === chapters.length * PVE_STAGES_PER_CHAPTER && (!chapter || chapter.id === 'gray') && (
          <section className="pve-campaign__ending" aria-labelledby="pve-ending-title">
            <small>EPILOGUE · {t('แคมเปญจบแล้ว', 'Campaign completed')}</small>
            <h2 id="pve-ending-title">{ending ? t(endingStory[ending].title, endingStory[ending].titleEn)
              : t('เสียงระฆังครั้งสุดท้าย', 'The last bell')}</h2>
            {ending ? <p role="status">{t(endingStory[ending].text, endingStory[ending].textEn)}</p>
              : <>
                <p>{t('เจ้าสาวส่งกุญแจเฟืองให้เจ้า “จะให้ระฆังดังเมื่อไหร่ คราวนี้เจ้าเลือกเอง”',
                  'The Bride hands you the winding key. “This time, you decide when the bell rings.”')}</p>
                <div className="pve-campaign__ending-options">
                  <button type="button" disabled={choosing} onClick={() => chooseEnding('dawn')}>{t('ปล่อยให้รุ่งเช้ามาถึง', 'Let dawn come')}</button>
                  <button type="button" disabled={choosing} onClick={() => chooseEnding('one-more-night')}>{t('ยืดคืนอีกครั้งเพื่อช่วยคนที่เหลือ', 'Hold the night once more to rescue the others')}</button>
                </div>
              </>}
          </section>
        )}

        {!chapter ? (
          <>
            <p className="pve-campaign__intro">{t('เลือก Chapter แล้วเดินทางผ่าน Episode ตามลำดับ ชนะบอสเพื่อเปิดบทถัดไป', 'Choose a chapter and follow its episodes. Defeat its boss to unlock the next chapter.')}</p>
            <nav className="pve-campaign__chapters" aria-label={t('เลือก Chapter', 'Choose a chapter')}>
              {chapters.map((ch, i) => {
                const locked = progress.clearedStages < i * PVE_STAGES_PER_CHAPTER;
                const cleared = Math.max(0, Math.min(PVE_STAGES_PER_CHAPTER, progress.clearedStages - i * PVE_STAGES_PER_CHAPTER));
                return (
                  <button key={ch.id} className="pve-campaign__chapter" type="button" disabled={locked}
                    style={{ '--pve-tone': tones[i], '--pve-art': background(ch.id) } as CSSProperties}
                    onClick={(event) => {
                      returnFocus.current = event.currentTarget;
                      setChapterNumber(ch.number);
                      scrollRef.current?.scrollTo?.(0, 0);
                      requestAnimationFrame(() => backRef.current?.focus());
                    }}>
                    <img src={`${base}icons/${ch.id}.webp`} alt="" />
                    <span className="pve-campaign__chapter-copy">
                      <small>CHAPTER {pad(ch.number)} · {ch.color}</small><strong>{ch.theme}</strong>
                      <span>{ch.leader} · {PVE_CHAPTER_GOLD[i]} {t('ทอง', 'Gold')}</span>
                    </span>
                    <span className="pve-campaign__chapter-state">{locked ? t('ล็อก', 'Locked') : `${cleared}/${PVE_STAGES_PER_CHAPTER} ${cleared === PVE_STAGES_PER_CHAPTER ? '✓' : '→'}`}</span>
                  </button>
                );
              })}
            </nav>
          </>
        ) : (
          <section className="pve-campaign__chapter-view" aria-label={chapter.theme}>
            <div className="pve-campaign__map-header">
              <button type="button" ref={backRef} onClick={() => {
                setChapterNumber(0);
                requestAnimationFrame(() => {
                  // The chapter list remounts; restore focus to its new equivalent.
                  const buttons = scrollRef.current?.querySelectorAll<HTMLButtonElement>('.pve-campaign__chapter');
                  (buttons?.[chapter.number - 1] ?? returnFocus.current)?.focus();
                });
              }}>← {t('กลับหน้า Chapter', 'Back to chapters')}</button>
              <span>{Math.max(0, Math.min(PVE_STAGES_PER_CHAPTER, progress.clearedStages - (chapter.number - 1) * PVE_STAGES_PER_CHAPTER))}/{PVE_STAGES_PER_CHAPTER} Episode · {t('รางวัลบอส', 'Boss reward')} {PVE_CHAPTER_GOLD[chapter.number - 1]} {t('ทอง', 'Gold')}</span>
            </div>
            <div className="pve-campaign__chapter-title">
              <small>CHAPTER {pad(chapter.number)} · {chapter.color}</small>
              <h2><img src={`${base}icons/${chapter.id}.webp`} alt="" />{chapter.theme}</h2>
              <p>{chapter.story}</p>
            </div>
            <div className="pve-campaign__map" ref={mapRef}
              style={{ '--pve-tone': tones[chapter.number - 1], '--pve-art': background(chapter.id) } as CSSProperties}>
              <svg aria-hidden="true" className="pve-campaign__route" ref={routeRef} preserveAspectRatio="none"><path /><path /></svg>
              <div className="pve-campaign__episodes" aria-label={t('สิบ Episode ของบทนี้', 'Ten episodes in this chapter')}>
                {chapter.stages.map((episode, i) => {
                  const stage = ordinal(chapter, episode);
                  const boss = episode.number === PVE_STAGES_PER_CHAPTER;
                  const state = stage <= progress.clearedStages ? 'cleared' : stage === progress.clearedStages + 1 ? 'next' : 'locked';
                  const badge = boss ? 'boss' : state === 'next' ? 'available' : state;
                  return (
                    <button type="button" key={episode.id} className={`pve-campaign__episode${boss ? ' is-boss' : ''}`}
                      disabled={state === 'locked'} data-stage-state={state} data-npc-id={episode.id} style={segmentStyle(i, tones[chapter.number - 1])}
                      onClick={(event) => { previousButton.current = event.currentTarget; setDialogueIndex(0); setSelected(episode); }}>
                      <span className="pve-campaign__medallion" style={{ backgroundImage: `url("${base}medallions/${badge}.webp")` }}>{pad(episode.number)}</span>
                      <strong>{episode.title}</strong>
                      <small>{state === 'locked' ? t('ล็อก', 'Locked') : state === 'cleared' ? t('✓ ผ่านแล้ว', '✓ Cleared')
                        : t('▶ ด่านถัดไป', '▶ Next episode')}{boss && <> · {t('บอส', 'Boss')}</>}</small>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {selected && beat && chapter && (
          <dialog ref={dialogRef} className="pve-campaign__dialog" aria-labelledby="pve-episode-title"
            style={{ '--pve-tone': tones[chapter.number - 1], '--pve-art': background(chapter.id) } as CSSProperties}
            onCancel={(event) => { event.preventDefault(); closeDialogue(); }}>
            <div className="pve-campaign__dialog-top">
              <small>CHAPTER {pad(chapter.number)} · EPISODE {pad(selected.number)}{selected.number === PVE_STAGES_PER_CHAPTER && ' · LEGENDARY'}</small>
              <button type="button" onClick={closeDialogue}>{t('ปิด', 'Close')}</button>
            </div>
            <h2 id="pve-episode-title">{selected.title}</h2>
            <p>{selected.npc}{info && <> · {info.hp} HP · {info.difficulty === 'hard' ? 'Hard' : 'Normal'}</>}</p>
            <div className="pve-campaign__dialogue">
              <EpisodePortrait key={`${selected.id}:${frame}`} episode={selected} frame={frame} chapterId={chapter.id} />
              <div aria-live="polite" aria-atomic="true" className="pve-campaign__beat">
                <small>{beat.speaker} · {displayedIndex + 1}/{beats.length}</small>
                <blockquote>{beat.text}</blockquote>
              </div>
            </div>
            <div className="pve-campaign__dialogue-buttons">
              <button type="button" disabled={dialogueComplete}
                onClick={() => setDialogueIndex((index) => Math.min(index + 1, beats.length))}>
                {dialogueComplete ? t('อ่านบทสนทนาครบแล้ว', 'Dialogue complete')
                  : displayedIndex === beats.length - 1 ? t('อ่านจบแล้ว', 'Finish dialogue')
                  : t('บทพูดถัดไป', 'Next line')}
              </button>
            </div>
            <div className="pve-campaign__mission">
              <p><b>{t('ภารกิจ', 'Objective')}:</b> {objective?.label ?? selected.objective}</p>
              {objective && <p>{objective.description}</p>}
              <p><b>{t('เด็คของคุณ', 'Your deck')}:</b> {deckName || '—'}</p>
              {!!cardCounts.size && <details>
                <summary>{t('ดูรายชื่อการ์ดของ NPC', 'View NPC deck')} ({info?.cardIds.length})</summary>
                <ul>{Array.from(cardCounts, ([id, count]) => <li key={id}>{count}× {findCardDefView(id)?.name ?? id}</li>)}</ul>
              </details>}
            </div>
            {launchError && <p className="pve-campaign__launch-error" role="alert">{launchError}</p>}
            <button type="button" className="pve-campaign__launch" disabled={!dialogueComplete || !deckName}
              onClick={() => {
                if (dialogueComplete && ordinal(chapter, selected) <= progress.clearedStages + 1 && deckName) onStart(selected.id);
              }}>
              {t('เริ่มต่อสู้', 'Start battle')}
            </button>
          </dialog>
        )}
      </div>
    </div>
  );
}
