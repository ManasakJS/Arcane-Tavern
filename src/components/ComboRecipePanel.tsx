import { ArrowRight, Check, Layers, Plus, Sparkles } from '@/components/ArcaneIcons';
import { getCardComboInfo } from '@/engine/comboRecipes';
import type { CardDefinition } from '@/engine/types';
import { cardText, useLocale } from '@/i18n/Locale';
import { getCardIllustrationUrl } from './cardArtRegistry';
import { ManaCostPips } from './CardView';

export interface ComboCardDeckAction {
  onAdd: () => void;
  copies: number;
  copyLimit: number;
  total: number;
  deckLimit: number;
}

interface ComboRecipePanelProps {
  card: CardDefinition;
  compact?: boolean;
  onInspectCard?: (target: CardDefinition) => void;
  getCardDeckAction?: (target: CardDefinition) => ComboCardDeckAction | undefined;
}

function ComboMiniThumb({ card, size }: { card: CardDefinition; size: 'sm' | 'md' }) {
  const url = getCardIllustrationUrl(card.id, { fitted: true });
  const dim = size === 'sm' ? 'h-8 w-10 rounded' : 'h-12 w-16 rounded-md';
  return (
    <div
      className={`${dim} shrink-0 overflow-hidden border border-tavern-gold/45 bg-slate-900`}
      style={card.art?.bgGradient ? { background: card.art.bgGradient } : undefined}
      aria-hidden="true"
    >
      {url ? (
        <img src={url} alt="" className="h-full w-full object-cover" loading="lazy" />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-amber-200/80">
          <Sparkles className="h-3.5 w-3.5" />
        </div>
      )}
    </div>
  );
}

function ComboCardTile({
  target,
  onInspectCard,
  deckAction,
  highlight,
}: {
  target: CardDefinition;
  onInspectCard?: (card: CardDefinition) => void;
  deckAction?: ComboCardDeckAction;
  highlight?: boolean;
}) {
  const { locale, t } = useLocale();
  const { name } = cardText(locale, target);
  const addBlockedReason = deckAction
    ? deckAction.total >= deckAction.deckLimit
      ? t('เด็คเต็ม', 'Deck full')
      : deckAction.copies >= deckAction.copyLimit
        ? t('ครบโควต้า', 'Max copies')
        : undefined
    : undefined;

  const content = (
    <div className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
      <ComboMiniThumb card={target} size="md" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold leading-snug text-tavern-parchment">{name}</p>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-tavern-parchment/75">
          <ManaCostPips manaCost={target.manaCost} size="sm" />
          {!target.collectible && (
            <span className="rounded bg-amber-950/80 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200">
              {t('โทเคนคอมโบ', 'Combo Token')}
            </span>
          )}
          {deckAction && (
            <span
              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                deckAction.copies > 0
                  ? 'border border-emerald-400/40 bg-emerald-950/70 text-emerald-200'
                  : 'border border-amber-400/40 bg-amber-950/70 text-amber-200'
              }`}
            >
              {deckAction.copies > 0 && <Check className="h-2.5 w-2.5" aria-hidden="true" />}
              {deckAction.copies > 0
                ? t(`ในเด็ค ${deckAction.copies}/${deckAction.copyLimit}`, `In deck ${deckAction.copies}/${deckAction.copyLimit}`)
                : t('ยังไม่มีในเด็ค', 'Not in deck')}
            </span>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div
      className={`flex items-center justify-between gap-2 rounded-xl border p-2 transition-colors ${
        highlight
          ? 'border-amber-400/65 bg-amber-950/35'
          : 'border-tavern-gold/35 bg-black/30 hover:border-tavern-gold-bright/70'
      }`}
    >
      {onInspectCard ? (
        <button
          type="button"
          onClick={() => onInspectCard(target)}
          aria-label={t(`ดูรายละเอียดการ์ดคู่คอมโบ ${name}`, `Inspect combo card ${name}`)}
          className="flex min-w-0 flex-1 items-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tavern-gold-bright"
        >
          {content}
        </button>
      ) : (
        content
      )}
      {deckAction && (
        <button
          type="button"
          disabled={Boolean(addBlockedReason)}
          onClick={deckAction.onAdd}
          title={addBlockedReason}
          aria-label={t(`เพิ่มคู่คอมโบ ${name} เข้าเด็ค`, `Add combo partner ${name} to deck`)}
          className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg border border-amber-300/75 bg-amber-300 px-2.5 py-1.5 text-xs font-bold text-amber-950 enabled:hover:bg-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-100 disabled:opacity-45"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{addBlockedReason ?? t('เพิ่ม', 'Add')}</span>
        </button>
      )}
    </div>
  );
}

function CompactCardChip({ target, highlight }: { target: CardDefinition; highlight?: boolean }) {
  const { locale } = useLocale();
  const { name } = cardText(locale, target);
  return (
    <div
      className={`flex min-w-0 items-center gap-2 rounded-lg border px-2 py-1 ${
        highlight
          ? 'border-amber-400/60 bg-amber-950/45'
          : 'border-tavern-gold/35 bg-black/35'
      }`}
    >
      <ComboMiniThumb card={target} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-bold leading-tight text-tavern-parchment">{name}</p>
        <div className="mt-0.5 flex items-center gap-1">
          <ManaCostPips manaCost={target.manaCost} size="sm" />
        </div>
      </div>
    </div>
  );
}

export function ComboRecipePanel({
  card,
  compact = false,
  onInspectCard,
  getCardDeckAction,
}: ComboRecipePanelProps) {
  const { t } = useLocale();
  const combo = getCardComboInfo(card.id);
  if (!combo) return null;

  if (compact) {
    return (
      <div
        className="mt-2 rounded-xl border border-amber-400/40 bg-amber-950/25 p-2 text-xs text-tavern-parchment"
        aria-label={t('สูตรคอมโบในมือ', 'Hand combo recipe')}
      >
        <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-amber-200">
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
          <span>{t('คอมโบในมือ', 'Hand Combo')}</span>
        </div>

        {combo.kind === 'STACK' ? (
          <div className="space-y-1">
            <p className="text-[11px] leading-snug text-tavern-parchment/90">
              {t(
                `ได้รับใบนี้เพิ่มจะรวมสแต็กอัตโนมัติ (ขั้น ${combo.currentStage}/${combo.maxStage})`,
                `Receiving another copy auto-stacks (Stage ${combo.currentStage}/${combo.maxStage}).`,
              )}
            </p>
            {combo.nextStage && (
              <div className="flex items-center gap-1.5">
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <CompactCardChip target={combo.nextStage} highlight />
                </div>
              </div>
            )}
          </div>
        ) : combo.role === 'INGREDIENT' ? (
          <div className="space-y-1.5">
            <div>
              <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-amber-200/80">
                {t('เล่นคู่กับ', 'Pairs with')}
              </p>
              <div className="space-y-1">
                {combo.partners.map((partner) => (
                  <CompactCardChip key={partner.id} target={partner} />
                ))}
              </div>
            </div>
            <div>
              <p className="mb-1 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-amber-200/80">
                <ArrowRight className="h-3 w-3 text-amber-300" aria-hidden="true" />
                <span>{t('รวมบนมือเป็น', 'Combines into')}</span>
              </p>
              <CompactCardChip target={combo.result} highlight />
            </div>
          </div>
        ) : (
          <div>
            <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-amber-200/80">
              {t('รวมจากการ์ด', 'Combined from')}
            </p>
            <div className="space-y-1">
              {combo.ingredients.map((item) => (
                <CompactCardChip key={item.id} target={item} />
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <section
      aria-labelledby="combo-recipe-panel-heading"
      className="deck-card-detail__combo rounded-xl border border-amber-400/45 bg-gradient-to-br from-amber-950/35 to-stone-950/85 p-3.5"
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-amber-400/25 pb-2">
        <h3
          id="combo-recipe-panel-heading"
          className="flex items-center gap-1.5 text-sm font-bold text-tavern-gold-bright"
        >
          <Sparkles className="h-4 w-4 text-amber-300" aria-hidden="true" />
          <span>{t('สูตรคอมโบในมือ', 'Hand Combo Recipe')}</span>
        </h3>
        <span className="text-[11px] text-tavern-parchment/75">
          {combo.kind === 'STACK'
            ? t(`สแต็กอัตโนมัติสูงสุด ${combo.maxStage} ใบ`, `Auto-stacks up to ${combo.maxStage} copies`)
            : t('รวมอัตโนมัติเมื่ออยู่บนมือพร้อมกัน', 'Auto-combines when held together in hand')}
        </span>
      </div>

      {combo.kind === 'STACK' ? (
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-200">
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {t(
                `ลำดับการรวมสแต็ก (ใบนี้คือขั้น ${combo.currentStage}/${combo.maxStage})`,
                `Stack progression (Stage ${combo.currentStage}/${combo.maxStage})`,
              )}
            </span>
          </div>
          <div className="grid gap-2">
            {combo.stages.map((stage, idx) => {
              const isCurrent = stage.id === card.id;
              return (
                <div key={stage.id} className="flex items-center gap-2">
                  <span
                    className={`w-6 shrink-0 text-center text-xs font-extrabold ${
                      isCurrent ? 'text-amber-300' : 'text-tavern-parchment/60'
                    }`}
                  >
                    #{idx + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <ComboCardTile
                      target={stage}
                      highlight={isCurrent}
                      onInspectCard={isCurrent ? undefined : onInspectCard}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : combo.role === 'INGREDIENT' ? (
        <div className="space-y-3">
          <div>
            <p className="mb-1.5 text-xs font-bold text-amber-200">
              {t(
                `เล่นคู่กับ (${combo.partners.length} ใบ)`,
                `Pairs with (${combo.partners.length})`,
              )}
            </p>
            <div className="space-y-2">
              {combo.partners.map((partner) => (
                <ComboCardTile
                  key={partner.id}
                  target={partner}
                  onInspectCard={onInspectCard}
                  deckAction={partner.collectible ? getCardDeckAction?.(partner) : undefined}
                />
              ))}
            </div>
          </div>

          <div>
            <p className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-amber-200">
              <ArrowRight className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              <span>{t('รวมบนมือเป็น', 'Combines into')}</span>
            </p>
            <ComboCardTile
              target={combo.result}
              highlight
              onInspectCard={onInspectCard}
            />
          </div>
        </div>
      ) : (
        <div>
          <p className="mb-1.5 text-xs font-bold text-amber-200">
            {t(
              `รวมจากการ์ด (${combo.ingredients.length} ใบ)`,
              `Combined from (${combo.ingredients.length} cards)`,
            )}
          </p>
          <div className="space-y-2">
            {combo.ingredients.map((item) => (
              <ComboCardTile
                key={item.id}
                target={item}
                onInspectCard={onInspectCard}
                deckAction={item.collectible ? getCardDeckAction?.(item) : undefined}
              />
            ))}
          </div>
        </div>
      )}

      {onInspectCard && (
        <p className="mt-2.5 text-[11px] text-tavern-parchment/65">
          {t(
            'คลิกที่การ์ดด้านบนเพื่อดูรายละเอียดและเอฟเฟกต์ของใบนั้นได้ทันที',
            'Click any card above to inspect its full details.',
          )}
        </p>
      )}
    </section>
  );
}
