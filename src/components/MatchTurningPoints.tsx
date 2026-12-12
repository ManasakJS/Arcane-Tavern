import { useId, useMemo, useState } from 'react';
import { ChevronDown, Flag, Sparkles } from 'lucide-react';
import { findCardDef } from '@/engine';
import type { CardDefinition, PlayerId } from '@/engine/types';
import { useGameStore } from '@/store/useGameStore';
import { summarizeMatch } from '@/store/matchRecap';
import { cardText, useLocale } from '@/i18n/Locale';

const sides = ['player', 'ai'] as const;
const emptyRecap = { highlights: [], leaders: [] };

interface Props {
  opponentLabel: string;
  onInspect: (card: CardDefinition, trigger: HTMLButtonElement) => void;
}

export function MatchTurningPoints({ opponentLabel, onInspect }: Props) {
  const { locale, t } = useLocale();
  const entries = useGameStore(state => state.recapLog);
  const [open, setOpen] = useState(false);
  const { highlights, leaders } = useMemo(() => open ? summarizeMatch(entries) : emptyRecap, [entries, open]);
  const panel = useId();
  const sideName = (side: PlayerId) => side === 'player' ? t('คุณ', 'You') : opponentLabel;
  const cardButton = (id: string, caption?: string) => {
    const card = findCardDef(id);
    if (!card) return null;
    const { name } = cardText(locale, card);
    return (
      <button key={id} type="button" className="match-recap-card" aria-label={t(`ดูการ์ด ${name}`, `View card ${name}`)}
        onClick={event => onInspect(card, event.currentTarget)}>
        <span>{name}</span>{caption && <small>{caption}</small>}
      </button>
    );
  };
  return (
    <section className="match-recap" aria-label={t('สรุปจุดเปลี่ยน', 'Match turning points')}>
      <button className="match-recap-toggle" type="button" aria-expanded={open} aria-controls={panel} onClick={() => setOpen(!open)}>
        <Flag aria-hidden="true" />
        <span>{t('สรุปจุดเปลี่ยน', 'Match turning points')}</span>
        <ChevronDown className="match-recap-chevron" aria-hidden="true" />
      </button>
      <div id={panel} hidden={!open} className="match-recap-body">
        <p className="match-recap-note">{t('อ้างอิงจากเหตุการณ์ที่บันทึกได้ในแมตช์นี้', 'Based on events recorded in this match.')}</p>
        {highlights.length === 0 && leaders.length === 0 && (
          <p>{t('ยังไม่มีจุดเปลี่ยนให้สรุปในแมตช์นี้', 'No turning points recorded for this match.')}</p>
        )}
        {highlights.length > 0 && (
          <ol className="match-recap-timeline">
            {highlights.map(point => {
              const facts = sides.flatMap(side => {
                const name = sideName(side);
                return [
                  point.heroDamage[side] ? t(`${name} เสีย HP ฮีโร่ ${point.heroDamage[side]}`, `${name}: ${point.heroDamage[side]} hero HP lost`) : null,
                  point.heroHeal[side] ? t(`${name} ฟื้น HP ฮีโร่ ${point.heroHeal[side]}`, `${name}: ${point.heroHeal[side]} hero HP restored`) : null,
                  point.removed[side] ? t(`ครีเชอร์ของ ${name} ออกจากสนาม ${point.removed[side]} ตัว`, `${name}: ${point.removed[side]} creatures removed`) : null,
                ].filter(Boolean);
              });
              return (
                <li key={point.turn}>
                  <strong>{t(`เทิร์น ${point.turn}`, `Turn ${point.turn}`)}</strong>
                  <div className="match-recap-details">
                    <p>{facts.join(' · ')}</p>
                    {point.cardIds.length > 0 && <div className="match-recap-cards">{point.cardIds.map(id => cardButton(id))}</div>}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        {leaders.length > 0 && <>
          <h4><Sparkles aria-hidden="true" />{t('การ์ดที่ทำดาเมจและฮีลสูงสุด', 'Top damage and healing cards')}</h4>
          <div className="match-recap-leaders">
            {sides.map(side => {
              const rows = leaders.filter(card => card.side === side);
              return rows.length > 0 && (
                <div key={side}>
                  <strong>{sideName(side)}</strong>
                  <div className="match-recap-cards">
                    {rows.map(row => (
                      <div key={row.kind}>{cardButton(row.cardId, row.kind === 'damage'
                        ? t(`ดาเมจ ${row.amount}`, `${row.amount} damage`)
                        : t(`ฟื้น HP ${row.amount}`, `${row.amount} HP restored`))}</div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </>}
      </div>
    </section>
  );
}
