import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getCardDef } from '@/engine';
import type { CardDefinition } from '@/engine/types';
import { CardView } from '../CardView';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('CardView rules auto-fit and zero-scrollbar layout', () => {
  it('uses overflow-hidden without tabIndex on large card rules boxes', () => {
    for (const paintedFrame of [false, true]) {
      const { container, unmount } = render(
        <CardView card={getCardDef('paradox_drake')} size="lg" paintedFrame={paintedFrame} />,
      );
      const rulesEl = container.querySelector('.rarity-rules') as HTMLElement;
      expect(rulesEl).toBeTruthy();
      expect(rulesEl.className).toContain('overflow-hidden');
      expect(rulesEl.className).not.toContain('overflow-y-auto');
      expect(rulesEl.getAttribute('tabindex')).toBeNull();
      unmount();
    }
  });

  it('hides redundant activatedAbility and fieldAura boxes when description exists, keeping fallback when empty', () => {
    const paradox = render(<CardView card={getCardDef('paradox_drake')} size="lg" paintedFrame />);
    expect(paradox.container.querySelector('.rarity-rules')?.textContent).not.toContain('สกิล:');
    paradox.unmount();

    const citadel = render(<CardView card={getCardDef('golden_citadel_field')} size="lg" paintedFrame />);
    const citadelText = citadel.container.querySelector('.rarity-rules')?.textContent ?? '';
    expect(citadelText).not.toContain('สกิล:');
    expect(citadelText).not.toContain('Field Aura:');
    citadel.unmount();

    const paradoxDef = getCardDef('paradox_drake');
    const futureFallbackCard: CardDefinition = {
      ...paradoxDef,
      id: 'future_empty_desc_card',
      description: '',
      activatedAbility: {
        ...paradoxDef.activatedAbility!,
        description: 'สกิลทดสอบสำหรับการ์ดที่ยังไม่มีคำอธิบายหลัก',
      },
    };
    render(<CardView card={futureFallbackCard} size="lg" paintedFrame />);
    expect(screen.getByText(/สกิลทดสอบสำหรับการ์ดที่ยังไม่มีคำอธิบายหลัก/)).toBeTruthy();
  });

  it('shrinks font size dynamically on overflow and falls back to clean line-clamp for ultra-long future cards', () => {
    // 1) Simulate moderate overflow at 11px that fits at 9.25px
    const descHeightsByFs: Record<string, number> = {
      '11px': 92,
      '10px': 78,
      '9.25px': 64,
    };
    const scrollSpy = vi
      .spyOn(HTMLElement.prototype, 'scrollHeight', 'get')
      .mockImplementation(function (this: HTMLElement) {
        if (this.classList.contains('rarity-rules')) {
          const fs = this.style.getPropertyValue('--card-rules-fs') || '11px';
          return descHeightsByFs[fs] ?? 54;
        }
        return 40;
      });
    const clientSpy = vi
      .spyOn(HTMLElement.prototype, 'clientHeight', 'get')
      .mockImplementation(function (this: HTMLElement) {
        return this.classList.contains('rarity-rules') ? 68 : 40;
      });

    const first = render(<CardView card={getCardDef('paradox_drake')} size="lg" paintedFrame />);
    const rulesEl = first.container.querySelector('.rarity-rules') as HTMLElement;
    expect(rulesEl.style.getPropertyValue('--card-rules-fs')).toBe('9.25px');
    expect(rulesEl.getAttribute('data-rules-compact')).toBe('true');
    expect(rulesEl.getAttribute('data-rules-clamped')).toBeNull();
    first.unmount();

    // 2) Simulate extreme future card text that still overflows at minimum 7.5px
    scrollSpy.mockImplementation(function (this: HTMLElement) {
      if (this.classList.contains('rarity-rules')) return 120;
      if (this.classList.contains('rarity-description')) return 96;
      return 0;
    });
    clientSpy.mockImplementation(function (this: HTMLElement) {
      return this.classList.contains('rarity-rules') ? 68 : 40;
    });

    const ultraLongCard: CardDefinition = {
      ...getCardDef('glo-clr-wht-03'),
      id: 'future_ultra_long',
      description: 'เอฟเฟกต์ยาวพิเศษ '.repeat(30),
    };
    const second = render(<CardView card={ultraLongCard} size="lg" paintedFrame />);
    const clampedRules = second.container.querySelector('.rarity-rules') as HTMLElement;
    const descEl = second.container.querySelector('.rarity-description') as HTMLElement;
    expect(clampedRules.style.getPropertyValue('--card-rules-fs')).toBe('7.5px');
    expect(clampedRules.getAttribute('data-rules-clamped')).toBe('true');
    expect(descEl.style.display).toBe('-webkit-box');
    expect(Number(descEl.style.webkitLineClamp)).toBeGreaterThanOrEqual(1);
    second.unmount();
  });
});
