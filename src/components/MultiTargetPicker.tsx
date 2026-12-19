import React, { useEffect, useRef, useState } from 'react';
import {
  canPlayCard, getBoardSlotPairOptions, getCardDef, getEffectiveCreatureStats, getMultiCreatureSelections,
  type BoardSlotPair, type GameState, type SelectedCreatureRef,
} from '@/engine';
import { Check, Shield, Swords } from '@/components/ArcaneIcons';
import { sfx } from '@/audio/sfx';
import { cardText, useLocale } from '@/i18n/Locale';
import { isPlayerPriority, useGameStore } from '@/store/useGameStore';
import { CardView } from './CardView';
import './MultiTargetPicker.css';

type Picker = NonNullable<ReturnType<typeof useGameStore.getState>['multiTargetPicker']>;

export function MultiTargetPicker({ state }: { state: GameState | null }) {
  const picker = useGameStore((s) => s.multiTargetPicker);
  const cancel = useGameStore((s) => s.cancelMultiTargetPicker);
  const ready = Boolean(state && picker && !state.pendingDrawHandChoice && isPlayerPriority(state) &&
    canPlayCard(state, 'player', picker.instanceId, picker.xValue, picker.slotIndex).valid);
  useEffect(() => { if (picker && !ready) cancel(); }, [picker, ready, cancel]);
  if (!picker || !state || !ready) return null;
  return getCardDef(picker.cardId).boardSlotPair
    ? <BoardSlotPairDialog key={picker.instanceId} state={state} picker={picker}/>
    : <SelectionDialog key={picker.instanceId} state={state} picker={picker} />;
}

function SelectionDialog({ state, picker }: { state: GameState; picker: Picker }) {
  const { locale, t } = useLocale();
  const cancel = useGameStore((s) => s.cancelMultiTargetPicker);
  const playCard = useGameStore((s) => s.playCard);
  const [selected, setSelected] = useState<SelectedCreatureRef[]>([]);
  const dialog = useRef<HTMLDialogElement>(null);
  const def = getCardDef(picker.cardId);
  const rule = def.multiCreatureTargets!;
  const groups = getMultiCreatureSelections(state, 'player', picker.instanceId);
  const legalIds = new Set(groups.flatMap((group) => group.map((target) => target.instanceId)));
  const ordered = rule.orderedRoles;
  const emperor=def.id==='dec13-ember-014';
  const ritual=def.id==='dec13-ember-017';
  const emperorCount=emperor?(groups[0]?.length??0):0;
  const isPrefix = (prefix: SelectedCreatureRef[], group: SelectedCreatureRef[]) =>
    prefix.every((item, index) => item.instanceId === group[index]?.instanceId);
  let current = selected.filter((target) => legalIds.has(target.instanceId));
  if (ordered) {
    // Never promote a stale optional choice into the mandatory position.
    if (!selected[0] || !groups.some((group) => isPrefix(selected.slice(0, 1), group))) current = [];
    else if (!groups.some((group) => isPrefix(selected, group))) current = selected.slice(0, 1);
  }
  const isSubset = (subset: SelectedCreatureRef[], group: SelectedCreatureRef[]) =>
    subset.every((item) => group.some((entry) => item.instanceId === entry.instanceId));
  const matches = ordered ? isPrefix : isSubset;
  const canFinish = groups.some((group) => group.length === current.length && matches(current, group));

  useEffect(() => {
    const elem = dialog.current;
    if (!elem) return;
    if (typeof elem.showModal === 'function') elem.showModal();
    else elem.setAttribute('open', '');
    return () => { if (typeof elem.close === 'function') elem.close(); };
  }, []);

  const updateCardTilt = (event: React.PointerEvent<HTMLButtonElement>, enabled: boolean) => {
    if (!enabled || event.pointerType === 'touch') return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
    event.currentTarget.style.setProperty('--tilt-x', `${(-ny * 10).toFixed(2)}deg`);
    event.currentTarget.style.setProperty('--tilt-y', `${(nx * 10).toFixed(2)}deg`);
  };

  const resetCardTilt = (event: React.PointerEvent<HTMLButtonElement>) => {
    event.currentTarget.style.removeProperty('--tilt-x');
    event.currentTarget.style.removeProperty('--tilt-y');
  };

  const enemyMinions = state.players.ai.board.flatMap((minion) =>
    minion && legalIds.has(minion.instanceId) ? [minion] : [],
  );
  const allyMinions = state.players.player.board.flatMap((minion) =>
    minion && legalIds.has(minion.instanceId) ? [minion] : [],
  );

  const renderSideZone = (side: 'ai' | 'player', minions: typeof enemyMinions) => {
    if (minions.length === 0) return null;
    const isEnemy = side === 'ai';
    const owner = isEnemy ? t('ศัตรู', 'Enemy') : t('ฝ่ายเรา', 'Ally');
    const selectedOnSide = minions.filter((m) =>
      current.some((target) => target.instanceId === m.instanceId),
    ).length;

    return (
      <section
        data-target-side={side}
        aria-label={isEnemy ? t('ฝั่งศัตรู', 'Enemy Side') : t('ฝั่งเรา', 'Your Side')}
        className={`mtp-zone ${isEnemy ? 'mtp-zone--enemy' : 'mtp-zone--ally'}`}
      >
        <header className="mtp-zone__header">
          <span className="mtp-zone__title">
            {isEnemy ? <Swords className="w-3.5 h-3.5" /> : <Shield className="w-3.5 h-3.5" />}
            <span>{isEnemy ? t('ฝั่งศัตรู', 'Enemy Side') : t('ฝั่งเรา', 'Your Side')}</span>
          </span>
          <span className="mtp-zone__count">
            {selectedOnSide > 0
              ? t(`เลือกแล้ว ${selectedOnSide}`, `Selected ${selectedOnSide}`)
              : t(`${minions.length} เป้าหมาย`, `${minions.length} targets`)}
          </span>
        </header>

        <div className="mtp-card-stage">
          {minions.map((minion, idx) => {
            const selectedIndex = current.findIndex((target) => target.instanceId === minion.instanceId);
            const active = selectedIndex >= 0;
            const candidate: SelectedCreatureRef = { kind: 'MINION', instanceId: minion.instanceId };
            const next = active
              ? ordered
                ? current.slice(0, selectedIndex)
                : current.filter((target) => target.instanceId !== minion.instanceId)
              : [...current, candidate];
            const enabled = active || groups.some((group) => matches(next, group));
            const card = getCardDef(minion.cardId);
            const stats = getEffectiveCreatureStats(state, minion);
            const slot = t('ช่อง', 'Slot') + ' ' + (minion.slotIndex + 1);
            const badgeLabel = ordered
              ? selectedIndex === 0
                ? rule.sacrificeFirstForHalfBaseStats
                  ? t('สังเวย', 'Sacrifice')
                  : t('หลัก', 'Primary')
                : rule.sacrificeFirstForHalfBaseStats
                ? t('รับพลัง', 'Recipient')
                : t('เสริม', 'Secondary')
              : rule.sacrificeAllSelected ? t('สังเวย','Sacrifice') : `#${selectedIndex + 1}`;

            return (
              <button
                type="button"
                key={minion.instanceId}
                aria-pressed={active}
                disabled={!enabled}
                aria-label={`${cardText(locale, card).name}, ${owner}, ${slot}`}
                style={{ '--float-delay': `${((idx % 5) * 0.22).toFixed(2)}s` } as React.CSSProperties}
                onPointerEnter={(e) => {
                  if (enabled && e.pointerType === 'mouse') sfx.play('hover');
                }}
                onPointerMove={(e) => updateCardTilt(e, enabled)}
                onPointerLeave={resetCardTilt}
                onClick={() => {
                  sfx.play('click');
                  setSelected(next);
                }}
                className="mtp-card-btn"
              >
                {active && (
                  <span className="mtp-badge">
                    <Check className="w-3 h-3" />
                    <span>{badgeLabel}</span>
                  </span>
                )}
                <div className="mtp-card-body">
                  <CardView
                    card={card}
                    size="sm"
                    paintedFrame
                    readOnlyPreview
                    selected={active}
                    attackOverride={stats.attack}
                    healthOverride={stats.health}
                    maxHealthOverride={stats.maxHealth}
                    armorOverride={stats.armor}
                    statusesOverride={minion.statuses}
                  />
                </div>
                <span className="mtp-card-shadow" aria-hidden="true" />
                <span className="mtp-slot-pill">{slot}</span>
              </button>
            );
          })}
        </div>
      </section>
    );
  };

  return (
    <dialog
      ref={dialog}
      aria-labelledby="multi-target-title"
      aria-describedby="multi-target-copy"
      aria-modal="true"
      onCancel={(event) => {
        event.preventDefault();
        sfx.play('click');
        cancel();
      }}
      className="mtp-dialog w-[calc(100%-1rem)] max-w-4xl max-h-[90dvh] overflow-y-auto tavern-scroll rounded-2xl border-2 border-tavern-gold-bright text-tavern-parchment p-4 sm:p-5"
    >
      <h2 id="multi-target-title" className="font-display font-extrabold text-lg sm:text-xl text-tavern-gold-bright">
        {t('เลือกครีเชอร์เป้าหมาย', 'Choose target creatures')}: {cardText(locale, def).name}
      </h2>
      <p id="multi-target-copy" className="text-sm mt-1 text-tavern-parchment/85">
        {emperor ? t(`เลือกสังเวยครีเชอร์ฝ่ายเรา ${emperorCount} ตัว • ฮีโร่เสีย ${(2-emperorCount)*4} HP สำหรับจำนวนที่ขาด`,`Sacrifice ${emperorCount} allies • Your hero loses ${(2-emperorCount)*4} HP for the missing creatures`)
          : ritual ? t('เลือกครีเชอร์ฝ่ายเราที่ไม่ใช่โทเคน 1 ตัวเพื่อสังเวย และครีเชอร์ศัตรู 1 ตัวเพื่อรับดาเมจ', 'Choose one non-token ally to sacrifice and one enemy creature to take damage')
          : rule.sacrificeAllSelected ? t(`เลือกสังเวยครีเชอร์ฝ่ายเรา ${rule.max} ตัว`, `Choose ${rule.max} friendly creatures to sacrifice`)
          : rule.coordinatedClash ? t('เลือกครีเชอร์ฝ่ายเราที่พร้อมสู้ 1–3 ตัว และศัตรู 1 ตัว','Choose 1–3 ready allies and one enemy')
          : rule.sacrificeFirstForHalfBaseStats ? t(
          'เลือกตัวที่จะสังเวยก่อน แล้วเลือกตัวที่จะรับ ATK และ HP',
          'Choose the creature to sacrifice first, then the creature that receives the stats.',
        ) : ordered ? t(
          'เลือกเป้าหมายหลักก่อน แล้วเลือกเป้าหมายเสริมได้อีก 1 ตัว',
          'Choose the required primary target first, then up to one optional secondary target.',
        ) : rule.opposingPair ? t('เลือกฝ่ายเรา 1 ตัวและศัตรู 1 ตัว', 'Choose one ally and one enemy') : rule.min === rule.max
          ? t(`เลือก ${rule.max} ตัว`, `Choose exactly ${rule.max}`)
          : t(`เลือก ${rule.min}–${rule.max} ตัว`, `Choose ${rule.min}–${rule.max}`)}
        {ordered && !ritual && !rule.sacrificeFirstForHalfBaseStats && (
          <span className="block text-xs mt-1">
            {t('หลัก', 'Primary')}: {ordered.primary.side === 'ENEMY' ? t('ศัตรู', 'Enemy') : t('ฝ่ายเรา', 'Ally')}
            {ordered.primary.filter?.requiredStatus === 'wet' && ' · Wet'}
            {' • '}{t('เสริม', 'Secondary')}: {ordered.optional.side === 'ENEMY' ? t('ศัตรู', 'Enemy') : t('ฝ่ายเรา', 'Ally')}
          </span>
        )}
        {rule.adjacent && t(' • ต้องอยู่ช่องติดกัน', ' • Use adjacent slots')}
        {!rule.adjacent && rule.sameRow && t(' • ต้องอยู่ในแถวเดียวกัน', ' • Use the same row')}
      </p>
      {ordered && (
        <p aria-live="polite" className="mt-1.5 text-xs font-semibold text-amber-200">
          {current.length === 0
            ? (rule.sacrificeFirstForHalfBaseStats ? t('กำลังเลือก: ตัวสังเวย','Selecting: Sacrifice') : t('กำลังเลือก: เป้าหมายหลัก', 'Selecting: Primary target'))
            : current.length === 1
              ? (rule.sacrificeFirstForHalfBaseStats ? t('กำลังเลือก: ตัวรับพลัง','Selecting: Recipient') : t('กำลังเลือก: เป้าหมายเสริม (ข้ามได้)', 'Selecting: Optional secondary target'))
              : t('เลือกครบแล้ว', 'Both targets selected')}
        </p>
      )}
      <div className="mtp-zones">
        {renderSideZone('ai', enemyMinions)}
        {enemyMinions.length > 0 && allyMinions.length > 0 && (
          <div className="mtp-divider" aria-hidden="true">
            <span className="mtp-divider__gem" />
          </div>
        )}
        {renderSideZone('player', allyMinions)}
      </div>
      <p aria-live="polite" className="text-sm text-center font-semibold tabular-nums">
        {t(`เลือกแล้ว ${current.length}/${rule.max}`, `Selected ${current.length}/${rule.max}`)}
      </p>
      <div className="mt-3 flex justify-end gap-2">
        <button
          type="button"
          onClick={() => {
            sfx.play('click');
            cancel();
          }}
          autoFocus
          className="px-3.5 py-2 rounded-lg bg-stone-800/90 hover:bg-stone-700 border border-stone-600/60 text-sm font-semibold transition-colors"
        >
          {t('ยกเลิก', 'Cancel')}
        </button>
        <button
          type="button"
          disabled={!canFinish}
          onClick={() => {
            sfx.play('click');
            playCard(picker.instanceId, { targets: current, xValue: picker.xValue, slotIndex: picker.slotIndex });
          }}
          className="px-4 py-2 rounded-lg bg-gradient-to-b from-amber-300 to-amber-500 hover:brightness-110 text-black text-sm font-bold shadow-md disabled:opacity-45 transition-all"
        >
          {current.length === 0 ? t('ร่ายโดยไม่เลือกเป้าหมาย', 'Cast with no targets') : t('ยืนยันและร่าย', 'Confirm and cast')}
        </button>
      </div>
    </dialog>
  );
}


function BoardSlotPairDialog({ state, picker }: { state: GameState; picker: Picker }) {
  const { locale, t } = useLocale();
  const cancel = useGameStore((s) => s.cancelMultiTargetPicker);
  const playCard = useGameStore((s) => s.playCard);
  const [selected, setSelected] = useState<BoardSlotPair>();
  const dialog = useRef<HTMLDialogElement>(null);
  const def = getCardDef(picker.cardId);
  const groups = getBoardSlotPairOptions('player', def.boardSlotPair!, state);
  const specialSlot = def.boardSlotPair?.scope === 'ENEMY_CENTER_OR_FLANK';
  const fieldPick=def.boardSlotPair?.scope === 'TAPPED_FIELD';
  const costPick=def.boardSlotPair?.scope === 'DECK_COST_LABEL';
  const singleSlot = fieldPick || specialSlot || def.boardSlotPair?.scope.endsWith('_SINGLE');

  useEffect(() => {
    const elem = dialog.current;
    if (!elem) return;
    if (typeof elem.showModal === 'function') elem.showModal();
    else elem.setAttribute('open', '');
    return () => { if (typeof elem.close === 'function') elem.close(); };
  }, []);

  return <dialog ref={dialog} aria-labelledby="slot-pair-title" aria-describedby="slot-pair-copy" aria-modal="true"
    onCancel={(event) => { event.preventDefault(); cancel(); }}
    className="w-[calc(100%-1rem)] max-w-2xl max-h-[90dvh] overflow-y-auto tavern-dialog tavern-wood-bg rounded-2xl border-2 border-tavern-gold-bright text-tavern-parchment p-4 backdrop:bg-black/75">
    <h2 id="slot-pair-title" className="font-display font-extrabold text-lg text-tavern-gold-bright">
      {costPick ? t('เลือกค่าร่าย','Choose a mana cost') : fieldPick ? t('เลือก Field ที่ Tap อยู่','Choose a tapped Field') : singleSlot ? (specialSlot?t('เลือกช่องกลางหรือช่องริม','Choose Center or Flank'):t('เลือกช่อง','Choose a slot')) : t('เลือกช่องติดกัน', 'Choose adjacent slots')}: {cardText(locale, def).name}
    </h2>
    <p id="slot-pair-copy" className="text-sm mt-1">
      {costPick ? t('เลือกค่าร่าย 0–12 หากพบการ์ดจะย้ายไปตำแหน่งที่สาม','Choose a mana cost from 0 to 12. A match moves to third from the top.') : fieldPick ? t('เลือก Field ที่ต้องการ Untap หนึ่งใบ','Select one Field to untap.') : singleSlot ? t('เลือกหนึ่งช่อง ช่องว่างก็เลือกได้','Choose one slot. Empty slots are legal.') : t('เลือกคู่ช่องในสนาม ช่องว่างก็เลือกได้', 'Choose a pair of board slots. Empty slots are legal.')}
    </p>
    <div className={costPick?'grid grid-cols-4 sm:grid-cols-5 gap-2 my-3':'grid grid-cols-1 sm:grid-cols-2 gap-2 my-3'}>
      {groups.map((pair) => {
        const active = selected?.side === pair.side && selected.startIndex === pair.startIndex;
        if(costPick)return <button type="button" key={pair.startIndex} aria-pressed={active} onClick={()=>setSelected(pair)}
          className="border border-amber-900 rounded py-2 font-bold text-center focus-visible:ring-2 aria-pressed:ring-2 ring-amber-400">{pair.startIndex}</button>;
        const owner = pair.side === 'BOTH'
          ? (pair.startIndex === 0 ? t('ริมซ้ายทั้งสองฝั่ง', 'Both left flanks') : t('ริมขวาทั้งสองฝั่ง', 'Both right flanks'))
          : pair.side === 'player' ? t('ฝ่ายเรา', 'Ally') : t('ฝั่งศัตรู', 'Enemy');
        const rows = pair.side === 'BOTH' ? (['player', 'ai'] as const) : [pair.side];
        const field = fieldPick && pair.side!=='BOTH' ? state.players[pair.side].field : undefined;
        const creatures = field ? cardText(locale,getCardDef(field.cardId)).name : rows.map((side) => state.players[side].board.slice(pair.startIndex, pair.startIndex + (singleSlot ? 1 : 2))
          .map((minion) => minion ? cardText(locale, getCardDef(minion.cardId)).name : t('ว่าง', 'Empty')).join(' / ')).join(' • ');
        return <button type="button" key={`${pair.side}-${pair.startIndex}`} aria-pressed={active}
          onClick={() => setSelected(pair)} className="border border-amber-900 rounded p-2 text-left focus-visible:ring-2 aria-pressed:ring-2 ring-amber-400">
          <span className="block font-semibold">{owner} · {fieldPick ? 'Field' : `${t('ช่อง', 'Slots')} ${pair.startIndex+1}`}{!singleSlot && `–${pair.startIndex + 2}`}</span>
          <span className="block text-xs">{creatures}</span>
        </button>;
      })}
    </div>
    <div className="mt-3 flex justify-end gap-2">
      <button type="button" onClick={cancel} autoFocus className="px-3 py-2 rounded bg-stone-800">{t('ยกเลิก', 'Cancel')}</button>
      <button type="button" disabled={!selected}
        onClick={() => selected && playCard(picker.instanceId, { boardSlotPair: selected, xValue: picker.xValue })}
        className="px-3 py-2 rounded bg-amber-300 text-black font-bold disabled:opacity-50">{t('ยืนยันและร่าย', 'Confirm and cast')}</button>
    </div>
  </dialog>;
}
