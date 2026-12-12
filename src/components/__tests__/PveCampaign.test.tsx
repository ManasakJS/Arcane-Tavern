import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LocaleProvider } from '@/i18n/Locale';
import PveCampaign from '../PveCampaign';
function mount(props: Partial<React.ComponentProps<typeof PveCampaign>> = {}) {
  const onStart = vi.fn();
  const onClose = vi.fn();
  render(<LocaleProvider><PveCampaign deckName="ปราการสุริยัน" clearedStages={0} gold={0} onStart={onStart} onClose={onClose} {...props} /></LocaleProvider>);
  return { onStart, onClose };
}

describe('PvE campaign interface', () => {
  it('shows seven painted chapters, locks later ones, and only launches an eligible Episode after dialogue', () => {
    const { onStart } = mount();
    const navigation = within(screen.getByRole('navigation', {name:'เลือก Chapter'}));
    const chapters = navigation.getAllByRole('button');
    expect(chapters).toHaveLength(7);
    expect((chapters[0] as HTMLButtonElement).disabled).toBe(false);
    expect(chapters.slice(1).every((el) => (el as HTMLButtonElement).disabled)).toBe(true);
    fireEvent.click(chapters[0]);
    const episodes = within(screen.getByLabelText('สิบ Episode ของบทนี้')).getAllByRole('button');
    expect(episodes).toHaveLength(10);
    expect((episodes[1] as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(episodes[1]);
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(episodes[0]);
    const modal = within(screen.getByRole('dialog'));
    expect(modal.getByText(/25 HP · Normal/)).toBeTruthy();
    expect(modal.getByText(/ปราการสุริยัน/)).toBeTruthy();
    const startMatch = modal.getByRole('button', {name:'เริ่มต่อสู้'}) as HTMLButtonElement;
    expect(startMatch.disabled).toBe(true);
    expect(modal.queryByRole('button', {name:/ข้าม|ฟังบทสนทนา/})).toBeNull();
    const portrait = modal.getByRole('img', {name:'ผู้เฝ้าตะเกียงอีดา'});
    expect(portrait.getAttribute('src')).toMatch(/white\/01-0.webp$/);
    for (let i = 1; i < 6; i++) {
      expect(startMatch.disabled).toBe(true);
      fireEvent.click(modal.getByRole('button', {name:'บทพูดถัดไป'}));
      expect(modal.getByText(new RegExp(`${i + 1}/6`))).toBeTruthy();
      if (i === 2) expect(modal.getByRole('img', {name:'ผู้เฝ้าตะเกียงอีดา'}).getAttribute('src')).toMatch(/white\/01-1.webp$/);
    }
    expect(startMatch.disabled).toBe(true);
    expect(onStart).not.toHaveBeenCalled();
    fireEvent.click(modal.getByRole('button', {name:'อ่านจบแล้ว'}));
    expect(startMatch.disabled).toBe(false);
    fireEvent.click(startMatch);
    expect(onStart).toHaveBeenCalledTimes(1);
    expect(onStart).toHaveBeenCalledWith('white-01');
  });

  it('resets a cleared Episode’s dialogue when closed and reopened', () => {
    const { onStart } = mount({ clearedStages: 1, initialNpcId:'white-01' });
    const stage = screen.getByRole('button', {name:/ตะเกียงดวงสุดท้าย/});
    fireEvent.click(stage);
    let modal = within(screen.getByRole('dialog'));
    for (let i = 1; i < 6; i++) fireEvent.click(modal.getByRole('button', {name:'บทพูดถัดไป'}));
    fireEvent.click(modal.getByRole('button', {name:'อ่านจบแล้ว'}));
    expect((modal.getByRole('button', {name:'เริ่มต่อสู้'}) as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(modal.getByRole('button', {name:'ปิด'}));
    fireEvent.click(stage);
    modal = within(screen.getByRole('dialog'));
    expect(modal.getByText(/1\/6/)).toBeTruthy();
    expect((modal.getByRole('button', {name:'เริ่มต่อสู้'}) as HTMLButtonElement).disabled).toBe(true);
    expect(onStart).not.toHaveBeenCalled();
  });

  it('returns to the prior chapter and displays a real result, earned gold and replay states', () => {
    const { onClose } = mount({ clearedStages:10, gold:100, initialNpcId:'white-10', matchResult:{npcId:'white-10',won:true,goldAwarded:100} });
    expect(screen.getByText(/ชนะการต่อสู้/).textContent).toMatch(/ชนะการต่อสู้.*\+100/);
    expect(screen.getByLabelText('ทอง PvE ในเครื่อง').textContent).toContain('100');
    const episodes = within(screen.getByLabelText('สิบ Episode ของบทนี้')).getAllByRole('button');
    expect(episodes.every((el) => !((el as HTMLButtonElement).disabled))).toBe(true);
    expect(episodes[9].getAttribute('data-stage-state')).toBe('cleared');
    fireEvent.click(screen.getByRole('button',{name:/กลับหน้า Chapter/}));
    const chapters = within(screen.getByRole('navigation',{name:'เลือก Chapter'})).getAllByRole('button');
    expect((chapters[1] as HTMLButtonElement).disabled).toBe(false);
    expect((chapters[2] as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button',{name:'กลับโรงเตี๊ยม'}));
    expect(onClose).toHaveBeenCalledOnce();
  });
  it('shows two local narrative options only after the last boss and records the chosen ending', () => {
    localStorage.removeItem('arcane-pve-campaign-ending-v1');
    mount({clearedStages:70, gold:1750, initialNpcId:'gray-10'});
    expect(screen.getByRole('button',{name:'ปล่อยให้รุ่งเช้ามาถึง'})).toBeTruthy();
    fireEvent.click(screen.getByRole('button',{name:'ยืดคืนอีกครั้งเพื่อช่วยคนที่เหลือ'}));
    expect(localStorage.getItem('arcane-pve-campaign-ending-v1')).toBe('one-more-night');
    expect(screen.getByRole('heading',{name:'อีกหนึ่งคืนให้คนที่ยังกลับไม่ถึง'})).toBeTruthy();
    expect(screen.getByLabelText('ทอง PvE ในเครื่อง').textContent).toContain('1,750');
  });

});
