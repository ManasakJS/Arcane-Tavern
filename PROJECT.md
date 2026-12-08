# PROJECT.md — Architecture & Team Collaboration Guide

เอกสารนี้รวบรวมโครงสร้างสถาปัตยกรรม กติกาการแยกส่วนโค้ด แนวทางแบ่งงานในทีม และคู่มือการต่อยอด **Arcane Tavern** สำหรับผู้ร่วมพัฒนาทุกคน

---

## 1. ภาพรวมสถาปัตยกรรม (Core Architecture)

โปรเจกต์ยึดหลัก **Strict Separation of Concerns** ตาม [AGENT_RULES.md](./AGENT_RULES.md) เพื่อให้ตรรกะของเกมทดสอบได้ง่าย 100% แยกขาดจากระบบเรนเดอร์ และพร้อมขยายสู่ระบบการ์ด/กฎเกม/โหมดออนไลน์ในอนาคต:

```mermaid
flowchart TD
    UI["React UI + Framer Motion (src/components/)"]
    VFX["Canvas 2D Particle Engine (src/vfx/)"]
    Store["Zustand Store & Event Queue Animator (src/store/)"]
    Audio["Web Audio Synthesizer (src/audio/sfx.ts)"]
    Engine["Pure TS Game Engine (src/engine/)"]
    AI["Class-Aware Heuristic AI (src/engine/ai.ts)"]
    Data["Data-Driven Heroes, Cards & Decks (src/data/)"]

    UI -->|"User Intent (Click / Drag)"| Store
    Store -->|"dispatchAction(state, action)"| Engine
    Engine -->|"Reads Definitions"| Data
    Engine -->|"Returns { state, events[] }"| Store
    Store -->|"Step-by-step animation queue"| UI
    Store -->|"Emits VfxCommands via vfxBus"| VFX
    Store -->|"Triggers SFX per GameEvent"| Audio
    AI -->|"Reads valid targets & evaluates board"| Engine
    Store -->|"AI Turn steps"| AI
```

### กฎเหล็กของสถาปัตยกรรม
1. **Pure Game Engine (`src/engine/` & `src/data/heroes.ts`):**
   - ห้าม `import` `react`, `react-dom`, `framer-motion`, `zustand`, `vfx` หรืออ้างอิง DOM (`window`, `document`, `localStorage`) เด็ดขาด (มี Test ใน `src/engine/__tests__/data_integrity.test.ts` คอยตรวจสแกนอัตโนมัติ)
   - ทุก Transition ต้องเป็น Pure Function และ Deterministic ผ่าน `rngState` (Mulberry32) ที่เก็บไว้ใน `GameState`
2. **Sequential Event Queue (`src/engine/events.ts`):**
   - ทุก Action ที่ส่งผ่าน `dispatchAction(state, action)` จะคืน `{ state, events }`
   - UI จะเล่นแอนิเมชัน เสียง SFX และพาร์ติเคิลตามคิว `GameEvent[]` ทีละขั้นผ่าน `useGameStore`
3. **60fps Canvas VFX Isolation (`src/vfx/` & `VfxCanvas.tsx`):**
   - `ParticleEngine` ทำงานใน `requestAnimationFrame` ล้วนโดยไม่เรียก React `setState` รายเฟรม เพื่อรักษาเฟรมเรตลื่น 60fps
4. **Data-Driven (`src/data/heroes.ts`, `cards.json`, `decks.json`):**
   - ห้าม Hardcode ค่าสเตตัสการ์ดหรือพลังฮีโร่ใน UI Components ทุกส่วนต้องอ่านผ่าน `getCardDef`, `getDeckPreset` และ `getHeroClassDef`

---

## 2. การแบ่งโมดูลและหน้าที่ในทีม (Team Ownership Map)

เพื่อลด Merge Conflict เมื่อช่วยกันพัฒนาหลายคน สามารถแบ่งความรับผิดชอบตามขอบเขตไฟล์ได้ดังนี้:

| บทบาทในทีม | โฟลเดอร์ / ไฟล์หลัก | หน้าที่ความรับผิดชอบ |
|---|---|---|
| **Game Designer & Balance** | `src/data/heroes.ts`, `src/data/cards.json`, `src/data/decks.json` | ออกแบบคลาสใหม่ การ์ด Signature / Legendary ปรับสมดุล Cost/ATK/HP และจัดเด็ค 20 ใบ |
| **Core Engine & AI Dev** | `src/engine/*` (ยกเว้น `__tests__/`) | เพิ่ม Keyword/Effect ใหม่ กติกาเกม ระบบ Armor/Validation และปรับความฉลาด AI |
| **State & Audio Dev** | `src/store/useGameStore.ts`, `src/audio/sfx.ts` | จัดการ Event Queue animation timing, Place-First, Opponent Reveal, Turn Timer และเสียง SFX |
| **VFX & Graphics Dev** | `src/vfx/*`, `src/components/VfxCanvas.tsx`, `CardArtSvg.tsx`, `HeroAvatarSvg.tsx` | พาร์ติเคิล Canvas 2D, SVG ภาพการ์ด และ SVG Portrait ประจำคลาส |
| **UI & Interaction Dev** | `src/components/*` (ที่เหลือ), `src/App.tsx`, `src/index.css` | Framer Motion, Drag-and-Drop, Targeting Arrow และหน้าจอทั้งหมด |
| **QA & Test Engineer** | `src/engine/__tests__/*`, `src/store/__tests__/*`, `src/vfx/__tests__/*` | เขียนเทสต์กฎเกมใหม่ จำลอง AI-vs-AI และรัน Quality Gate ก่อน Merge |

---

## 3. คู่มือสำหรับผู้ร่วมพัฒนา (Developer How-To)

### 3.1 การเพิ่มการ์ดใหม่หรือปรับสมดุลการ์ด
แก้ไขที่ [src/data/cards.json](./src/data/cards.json) โดยต้องตรงตาม `CardDefinition` ใน [src/engine/types.ts](./src/engine/types.ts):

- `cardClass`: `'NEUTRAL' | 'MAGE' | 'WARRIOR' | 'PRIEST'`
- `rarity`: `'COMMON' | 'RARE' | 'LEGENDARY'` (`LEGENDARY` ใส่ได้สูงสุด 1 ใบ/เด็ค)
- `type`: `'MINION'` (ต้องมี `attack` และ `health`) หรือ `'SPELL'`
- `keywords`: `'TAUNT'`, `'CHARGE'`, `'BATTLECRY'`
- `targetRequirement`: `'NONE' | 'ANY' | 'ANY_MINION' | 'ENEMY' | 'ENEMY_MINION' | 'FRIENDLY_MINION'`
- `effects`: อาร์เรย์ของ `CardEffect` (`DAMAGE`, `HEAL_HERO`, `HEAL_TARGET`, `GAIN_ARMOR`, `BUFF_MINION`, `BUFF_ALL_FRIENDLY`, `DRAW_CARDS`, `SUMMON_TOKEN`, `AOE_ENEMY_MINIONS`, `AOE_ALL_ENEMIES`, `GAIN_TEMP_MANA`)
- จากนั้นนำ `id` การ์ดไปจัดใน [src/data/decks.json](./src/data/decks.json) โดยรักษาจำนวน **20 ใบ/เด็ค**, ซ้ำได้ไม่เกิน 2 ใบ (และ 1 ใบสำหรับ `LEGENDARY`) และตรงคลาสกับ `heroClass` ของเด็ค (หรือ `NEUTRAL`)

### 3.2 การเพิ่มคลาสฮีโร่หรือ Keyword ใหม่
1. **`src/engine/types.ts` & `src/data/heroes.ts`** — เพิ่ม `HeroClass`, `Keyword`, `CardEffect` และนิยาม `HeroPowerDefinition`
2. **`src/engine/events.ts`** — เพิ่ม `GameEvent` ใหม่ (ถ้า UI/VFX ต้องเล่นแอนิเมชันเฉพาะ)
3. **`src/engine/validation.ts`, `effects.ts`, `reducer.ts`** — เพิ่มการตรวจ Target, การหัก Armor/HP และ Event emission
4. **`src/engine/ai.ts`** — สอนให้ Heuristic AI รู้จักใช้ Hero Power/กลไกใหม่
5. **`src/vfx/*`, `src/store/useGameStore.ts`, `src/components/*`** — เชื่อม VFX, SFX, SVG Portrait และ UI
6. **`src/engine/__tests__/*` & `src/store/__tests__/*`** — เขียนเทสต์ตามรูปแบบ AAA (Arrange, Act, Assert)

---

## 4. ขอบเขตปัจจุบัน vs แผนพัฒนาต่อยอด (Roadmap)

### สถานะปัจจุบัน (Playable Prototype + Classes & VFX)
- 1v1 Single Player vs Class-Aware Heuristic AI (`Normal` / `Hard`)
- 3 Hero Classes (`Mage`, `Warrior`, `Priest`) พร้อม Illustrated SVG Portraits, Hero Powers เฉพาะตัว, Armor Mechanic และการ์ด `LEGENDARY` ประจำคลาส
- 37 Card Definitions & 3 Starter Decks (20 ใบ/เด็ค), Mulligan, The Coin, Fatigue, Hand Burn
- Canvas 2D Particle VFX (`FX: สูง/เบา`), Target-Seeking Dash, Full Drag-and-Drop, Place-First Battlecry และ Opponent Card Reveal

### ไอเดียสำหรับต่อยอดร่วมกัน (Next Phases)
- **Deck Builder:** หน้าจัดเด็ค 20 ใบเอง + คัดกรองตามคลาส + บันทึก/แชร์ Deck Code
- **Keywords เพิ่มเติม:** `DIVINE_SHIELD`, `DEATHRATTLE`, `LIFESTEAL`, `STEALTH`, `FREEZE`
- **Custom Artwork:** เปลี่ยนจาก Procedural SVG เป็นภาพประกอบ 2D ของทีมศิลป์
- **Multiplayer:** ยก Pure Engine (`src/engine/`) ไปรันบน Node.js / WebSocket Server เป็น Authoritative Server

---

## 5. Git Workflow & Quality Gate

1. **ตั้งชื่อ Branch ตามงาน:** `feat/<feature>`, `balance/<card-or-deck>`, `fix/<bug>`, `docs/<topic>`
2. **ห้าม Merge หากยังไม่ผ่านคำสั่งตรวจรับทั้งหมด:**
   ```powershell
   npx tsc --noEmit; npm test -- --run; npm run build
   ```
   ทุกคำสั่งต้องผ่าน **0 Errors / 0 Failed Tests / 0 Skipped Tests** ก่อนเปิด Pull Request
3. **Render Deployment:** การ Push ขึ้น Branch หลักที่เชื่อมกับ Render (`render.yaml`) จะ Build และอัปเดตหน้าเว็บให้อัตโนมัติ
