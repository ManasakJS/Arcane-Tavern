import { describe, expect, it } from 'vitest';
import { getCardDef } from '../engine/cardRegistry';
import deckCards from '../data/cards.json';
import { cardText, translate } from './Locale';

describe('Arcane display language', () => {
  it('has English names and rules for every card and token', () => {
    for (const { id } of deckCards) {
      const card = getCardDef(id);
      const english = cardText('en', card);
      expect(english.name, id).toBe(card.nameEn);
      expect(english.description, id).toMatch(/[A-Za-z]/);
      expect(english.description, id).not.toMatch(/[ก-๛]/);
      expect(cardText('th', card)).toEqual({ name: card.name, description: card.description });
      for (const extra of [card.fieldAura, card.activatedAbility, card.dayBonus, card.nightBonus, card.positionRule, card.lowHpBonus, card.resourceUpgrade]) {
        if (!extra) continue;
        expect(translate('en', extra.description), id).not.toMatch(/[ก-๛]/);
        expect(translate('th', extra.description), id).toBe(extra.description);
      }
    }
  });

  it('leaves existing English labels and Thai-mode mixed labels untouched', () => {
    expect(translate('th', 'แบทเทิลออนไลน์ (Online PvP)')).toBe('แบทเทิลออนไลน์ (Online PvP)');
    expect(translate('en', 'แบทเทิลออนไลน์ (Online PvP)')).toBe('Online PvP');
    expect(translate('th', 'Flying')).toBe('Flying');
    expect(translate('en', 'Flying')).toBe('Flying');
  });

  it('translates all static and parameterized Thai validation rejection reasons in EN mode', () => {
    const staticReasons = [
      'ไม่พบสิ่งมีชีวิตเป้าหมายบนสนาม',
      'เป้าหมายต้องมี HP ไม่เกินครึ่งหนึ่ง',
      'เป้าหมายต้องบาดเจ็บ',
      'เป้าหมายต้องไม่มีเกราะ',
      'เป้าหมายต้องมีครีเชอร์ร่วมฝั่งอยู่ติดกัน',
      'เป้าหมายต้องมีความสามารถแบบกดใช้',
      'เป้าหมายต้องอยู่ช่องริม',
      'เป้าหมายต้องอยู่ช่อง Center',
      'เป้าหมายต้องเหนื่อยล้า',
      'เป้าหมายต้องเป็นตัวบล็อกที่ยืนยันแล้ว',
      'ไม่พบข้อมูลเป้าหมาย',
      'เป้าหมายค่าร่ายสูงเกินกำหนด',
      'เป้าหมายต้องไม่ใช่โทเคน',
      'เป้าหมายต้องเป็นตัวที่ประกาศโจมตีแล้ว',
      'การ์ดนี้ไม่ต้องการเป้าหมาย',
      'เป้าหมายต้องเป็นสิ่งมีชีวิตบนสนามเท่านั้น',
      'ต้องเลือกฮีโร่ฝ่ายตัวเองเท่านั้น',
      'ไม่สามารถเลือกฮีโร่ฝ่ายตัวเองเป็นเป้าหมายได้',
      'ต้องเลือกสิ่งมีชีวิตฝ่ายศัตรูเท่านั้น',
      'ต้องเลือกสิ่งมีชีวิตฝ่ายตัวเองเท่านั้น',
      'เป้าหมายไม่ตรงเงื่อนไข',
      'เป้าหมายต้องอยู่ติดช่องว่างฝั่งเดิม',
      'ต้องเป็นกลางวันและมีครีเชอร์ ATK ถึงเกณฑ์บนสนาม',
      'ต้องทำให้ครีเชอร์เหนื่อยเพื่อจ่ายค่าความสามารถ',
    ];
    for (const reason of staticReasons) {
      const en = translate('en', reason);
      expect(en, reason).not.toMatch(/[ก-๛]/);
      expect(en, reason).toMatch(/[A-Za-z]/);
      expect(translate('th', reason), reason).toBe(reason);
    }

    const dynamicCases: [string, string][] = [
      [
        'ไม่สามารถทำลายการ์ดระดับ LEGENDARY ได้ (จำกัดสูงสุด EPIC)',
        'Cannot destroy LEGENDARY cards (max EPIC).',
      ],
      [
        'ไม่สามารถทำลายยูนิตค่าร่าย 6 ได้ (จำกัดค่าร่ายสูงสุด 4)',
        'Cannot destroy a 6-cost unit (max cost 4).',
      ],
      ['เป้าหมายต้องมี HP ปัจจุบันไม่เกิน 3', 'Target must have 3 current HP or less.'],
      ['เป้าหมายต้องมี ATK ปัจจุบันตั้งแต่ 4 ขึ้นไป', 'Target must have at least 4 current ATK.'],
      ['เป้าหมายต้องติดสถานะ poison', 'Target must have the poison status.'],
      [
        'เป้าหมายต้องติดอย่างน้อยหนึ่งสถานะ: burn, poison',
        'Target must have at least one status: burn, poison.',
      ],
      ['เป้าหมายต้องมี FLYING', 'Target must have FLYING.'],
      [
        'ยังไม่สามารถเปลี่ยนช่วงเวลากลางวัน/กลางคืนได้ (คูลดาวน์อีก 1 รอบ)',
        'Cannot change Day/Night yet (1 round cooldown remaining).',
      ],
      [
        'ยังไม่สามารถเปลี่ยนช่วงเวลากลางวัน/กลางคืนได้ (คูลดาวน์อีก 2 รอบ)',
        'Cannot change Day/Night yet (2 rounds cooldown remaining).',
      ],
      ['ใช้ทรัพยากร อะไหล่ ครบจำนวนต่อเทิร์นแล้ว', 'Reached the per-turn limit for Scrap.'],
      ['ทรัพยากร หยดน้ำ ไม่เพียงพอ (ต้องการ 2)', 'Not enough Water Drop (requires 2).'],
    ];

    for (const [th, expectedEn] of dynamicCases) {
      expect(translate('en', th), th).toBe(expectedEn);
      expect(translate('th', th), th).toBe(th);
    }
  });
});
