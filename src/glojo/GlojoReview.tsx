import { useState } from 'react';
import { CardView } from '@/components/CardView';
import { getCardIllustrationUrl } from '@/components/cardArtRegistry';
import { getColorDef } from '@/engine';
import type { CardRarity, ManaColor } from '@/engine/types';
import { useLocale } from '@/i18n/Locale';
import { filterReviewCards, glojoColors, glojoRarities, reviewCards } from './reviewCards';
import './glojoReview.css';

export function GlojoReview({ onExit }: {onExit:()=>void}) {
  const { t } = useLocale();
  const [color, setColor] = useState<ManaColor | ''>('');
  const [rarity, setRarity] = useState<CardRarity | ''>('');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState('');
  const filtered = filterReviewCards(color,rarity,query);
  const illustrated = reviewCards.filter(({card})=>getCardIllustrationUrl(card.id)).length;
  const active = filtered.find(({card})=>card.id===selected);
  return <main className="glojo-review">
    <header><div><small>PROJECT ARCANE TCG</small><h1>{t('ตรวจชุดการ์ด GLOJO','GLOJO Card Review')}</h1>
      <p>{t('มุมมองตรวจทานชุดการ์ด GLOJO ที่รวมเข้าสู่คลังการ์ดที่เล่นได้แล้ว แสดงข้อมูลต้นฉบับและหมายเหตุประกอบการตรวจทาน','Review catalog for GLOJO cards integrated into the playable card pool. Displays source review metadata and provisional notes.')}</p></div>
      <button type="button" onClick={onExit}>{t('กลับหน้าหลัก','Back to Lobby')}</button>
    </header>
    <div className="glojo-filters">
      <label>{t('ค้นหา','Search')} <input aria-label={t('ค้นหา','Search')} value={query} onChange={e=>setQuery(e.target.value)} placeholder={t('ชื่อหรือรหัสการ์ด','Card name or ID')}/></label>
      <label>{t('สี','Color')} <select aria-label={t('สี','Color')} value={color} onChange={e=>setColor(e.target.value as ManaColor|'')}>
        <option value="">{t('ทุกสี','All colors')}</option>
        {glojoColors.map(c=><option key={c} value={c}>{t(getColorDef(c).name,getColorDef(c).nameEn)}</option>)}
      </select></label>
      <label>{t('แรริตี้','Rarity')} <select aria-label={t('แรริตี้','Rarity')} value={rarity} onChange={e=>setRarity(e.target.value as CardRarity|'')}>
        <option value="">{t('ทุกระดับ','All rarities')}</option>
        {glojoRarities.map(r=><option key={r} value={r}>{r}</option>)}
      </select></label>
    </div>
    <p className="glojo-count" aria-live="polite">{filtered.length} / {reviewCards.length} {t('ใบ','cards')} · {t('มีภาพต้นฉบับ','Illustrated')} {illustrated} / {reviewCards.length}</p>
    {active && <aside className="glojo-detail">
      <strong>{active.card.name} <small>{active.card.id.toUpperCase()}</small></strong>
      <p lang="th">{active.card.description}</p>
      <p>{t('ใส่ซ้ำสูงสุด','Deck limit')} {active.copyLimit} · {active.pendingTiming?t('ยังไม่กำหนดประเภทเวท','Spell timing pending'):active.card.type}</p>
      {active.note&&<p lang="th">{active.note}</p>}
    </aside>}
    <div className="glojo-cards">
      {filtered.map(({card,pendingTiming})=><button key={card.id} className="glojo-tile" type="button" onClick={()=>setSelected(card.id)}
        data-review-id={card.id} data-review-color={card.color} data-review-rarity={card.rarity} aria-pressed={selected===card.id}>
        <CardView card={card} size="sm" paintedFrame readOnlyPreview/>
        <span>{card.id.toUpperCase()}</span>{pendingTiming&&<small>{t('รอระบุจังหวะร่าย','Timing pending')}</small>}
      </button>)}
    </div>
  </main>;
}
