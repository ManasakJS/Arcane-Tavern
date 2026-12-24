import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { getCardDef } from '@/engine';
import { LocaleProvider, cardText, localeKey } from '@/i18n/Locale';
import { DeckCardDetail } from '../DeckCardDetail';
import { BattlefieldCardPreview } from '../BattlefieldCardPreview';

afterEach(() => {
  cleanup();
  localStorage.removeItem(localeKey);
});

describe('RelatedCardsPanel QoL UI', () => {
  it('renders tabbed options, both abilities, direct tokens, collapsible reward pool, and click-to-inspect on Vampire Manor', () => {
    localStorage.setItem(localeKey, 'th');
    const manor = getCardDef('dec12-black-051');
    const valServant = getCardDef('manor-v2-058');
    const evaServant = getCardDef('manor-v2-059');

    render(
      <LocaleProvider>
        <DeckCardDetail card={manor} onClose={() => {}} />
      </LocaleProvider>,
    );

    const dialog = screen.getByRole('dialog');
    // Shows BOTH activated abilities in Card effects section
    const effects = within(dialog).getByRole('region', { name: 'เอฟเฟกต์การ์ด' });
    expect(effects.textContent).toContain('รับใช้วาเลเรียน');
    expect(effects.textContent).toContain('รับใช้เอวานเจลีน');

    // Shows Related Cards section with 2 option tabs
    const related = within(dialog).getByRole('region', { name: 'โทเคน & การ์ดที่ได้รับ' });
    const tabs = within(related).getAllByRole('tab');
    expect(tabs).toHaveLength(2);
    expect(tabs[0]!.getAttribute('aria-selected')).toBe('true');

    // Tab 1 shows Valerian Blood Servant token directly, while 17-card even pool starts collapsed
    expect(within(related).getByText(cardText('th', valServant).name)).toBeTruthy();
    const evenToggle = within(related).getByRole('button', { name: /การ์ดคฤหาสน์แวมไพร์ \(ค่าร่ายเลขคู่\)/ });
    expect(evenToggle.getAttribute('aria-expanded')).toBe('false');

    // Expanding shows the even-cost Manor cards
    fireEvent.click(evenToggle);
    expect(evenToggle.getAttribute('aria-expanded')).toBe('true');
    expect(within(related).getByText('พ่อบ้านคนสนิทของวาเลเรียนคฤหาสน์แวมไพร์')).toBeTruthy();

    // Switching to Tab 2 shows Evangeline Blood Servant and collapsed odd pool
    fireEvent.click(tabs[1]!);
    expect(tabs[1]!.getAttribute('aria-selected')).toBe('true');
    expect(within(related).getByText(cardText('th', evaServant).name)).toBeTruthy();
    const oddToggle = within(related).getByRole('button', { name: /การ์ดคฤหาสน์แวมไพร์ \(ค่าร่ายเลขคี่\)/ });
    expect(oddToggle.getAttribute('aria-expanded')).toBe('false');

    // Clicking the token inspects it in-place with Back button
    fireEvent.click(within(related).getByRole('button', { name: `ดูรายละเอียด ${cardText('th', evaServant).name}` }));
    expect(within(dialog).getByRole('heading', { name: cardText('th', evaServant).name })).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: `กลับไปที่ ${cardText('th', manor).name}` }));
    expect(within(dialog).getByRole('heading', { name: cardText('th', manor).name })).toBeTruthy();
  });

  it('shows compact direct tokens and concise pool count in BattlefieldCardPreview without cluttering', () => {
    localStorage.setItem(localeKey, 'th');
    const manor = getCardDef('dec12-black-051');
    const valServant = getCardDef('manor-v2-058');
    const evaServant = getCardDef('manor-v2-059');

    render(
      <LocaleProvider>
        <BattlefieldCardPreview card={manor} />
      </LocaleProvider>,
    );

    const panel = screen.getByLabelText('โทเคนและการ์ดที่ได้รับ');
    expect(within(panel).getByText(cardText('th', valServant).name)).toBeTruthy();
    expect(within(panel).getByText(cardText('th', evaServant).name)).toBeTruthy();
    expect(within(panel).getByText('การ์ดคฤหาสน์แวมไพร์ (ค่าร่ายเลขคู่)')).toBeTruthy();
    expect(within(panel).getByText('การ์ดคฤหาสน์แวมไพร์ (ค่าร่ายเลขคี่)')).toBeTruthy();
    // Large pool is NOT expanded inside compact in-match hover preview
    expect(within(panel).queryByText('พ่อบ้านคนสนิทของวาเลเรียนคฤหาสน์แวมไพร์')).toBeNull();
  });
});
