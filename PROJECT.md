# PROJECT.md — Architecture & Team Collaboration Guide

เอกสารนี้รวบรวมโครงสร้างสถาปัตยกรรม กติกาการแยกส่วนโค้ด แนวทางแบ่งงานในทีม และคู่มือการต่อยอด **Arcane Tavern (MTG 5-Color Combat Edition)** สำหรับผู้ร่วมพัฒนาทุกคน

---

## 1. ภาพรวมสถาปัตยกรรม (Core Architecture)

โปรเจกต์ยึดหลัก **Strict Separation of Concerns** เพื่อให้ตรรกะของเกมทดสอบได้ง่าย 100% แยกขาดจากระบบเรนเดอร์ และพร้อมขยายสู่ระบบการ์ด/กฎเกม/โหมดออนไลน์ในอนาคต:

```mermaid
flowchart TD
    UI["React UI + Framer Motion (src/components/)"]
    VFX["Canvas 2D Particle & Color-Strike Engine (src/vfx/)"]
    Store["Zustand Store & Event Queue Animator (src/store/)"]
    Audio["Web Audio Synthesizer (src/audio/sfx.ts)"]
    Engine["Pure TS Game Engine & MTG Combat (src/engine/)"]
    AI["MTG-Aware Heuristic AI (src/engine/ai.ts)"]
    Data["Data-Driven Colors, Cards & Decks (src/data/)"]

    UI -->|"User Intent (Click / Drag)"| Store
    Store -->|"dispatchAction(state, action)"| Engine
    Engine -->|"Reads Definitions"| Data
    Engine -->|"Returns { state, events[] }"| Store
    Store -->|"Step-by-step animation queue"| UI
    Store -->|"Emits VfxCommands via vfxBus"| VFX
    Store -->|"Triggers SFX per GameEvent"| Audio
    AI -->|"Evaluates combat, multi-block & tricks"| Engine
    Store -->|"AI Turn & Priority steps"| AI
```

### กฎเหล็กของสถาปัตยกรรม
1. **Pure Game Engine (`src/engine/` & `src/data/colors.ts`):**
   - ห้าม `import` `react`, `react-dom`, `framer-motion`, `zustand`, `vfx` หรืออ้างอิง DOM (`window`, `document`, `localStorage`, `HTMLCanvasElement`, `CanvasRenderingContext2D`) เด็ดขาด (มี Test ใน [src/engine/__tests__/data_integrity.test.ts](./src/engine/__tests__/data_integrity.test.ts) คอยตรวจสแกนอัตโนมัติ)
   - ทุก Transition ต้องเป็น Pure Function และ Deterministic ผ่าน `rngState` (Mulberry32) ที่เก็บไว้ใน `GameState`
2. **Sequential Event Queue (`src/engine/events.ts`):**
   - ทุก Action ที่ส่งผ่าน `dispatchAction(state, action)` จะคืน `{ state, events }` (`GameEvent` 25 ชนิด)
   - UI จะเล่นแอนิเมชัน เสียง SFX (`18` เสียง) และพาร์ติเคิลตามคิว `GameEvent[]` ทีละขั้นผ่าน `useGameStore`
3. **MTG 5-Step Turn & Combat Pipeline (`src/engine/combat.ts` & `src/engine/types.ts`):**
   - `TurnStep` แบ่งเป็น 5 ขั้นหลัก: `MAIN_1` → `DECLARE_ATTACKERS` → `DECLARE_BLOCKERS` → `COMBAT_TRICKS` → `MAIN_2` พร้อมขั้นตอนคำนวณดาเมจต่อสู้ (`COMBAT_DAMAGE` ผ่าน `resolveCombatDamage` ที่แยกช่วง `FIRST_STRIKE` และ `REGULAR` เพื่อปล่อยอีเวนต์ `COMBAT_STRIKE`)
   - กฎหลัก: `STARTING_HERO_HP = 20`, `MAX_MANA_CAP = 10`, `MAX_BOARD_SIZE = 7`, `MAX_HAND_SIZE = 10`, End-of-Turn Cleanup ฟื้นฟู HP ครีเจอร์ที่รอดชีวิตและล้างบัฟชั่วคราว
4. **60fps Canvas VFX Isolation (`src/vfx/` & `VfxCanvas.tsx`):**
   - `ParticleEngine` ทำงานใน `requestAnimationFrame` ล้วนโดยไม่เรียก React `setState` รายเฟรม เพื่อรักษาเฟรมเรตลื่น 60fps
   - แยกเอฟเฟกต์การโจมตีตามสีมานาไว้ใน `colorCombat.ts`, `flameSparks.ts`, และ `strikeParticles.ts`
5. **Data-Driven (`src/data/colors.ts`, `cards.json`, `decks.json`):**
   - ห้าม Hardcode ค่าสเตตัสการ์ดหรือข้อมูลสีมานาใน UI Components ทุกส่วนต้องอ่านผ่าน `getCardDef`, `getDeckPreset`, `getColorDef`, `getAllColors` และ `getStarterDeckForColor`

---

## 2. การแบ่งโมดูลและหน้าที่ในทีม (Team Ownership Map)

เพื่อลด Merge Conflict เมื่อช่วยกันพัฒนาหลายคน สามารถแบ่งความรับผิดชอบตามขอบเขตไฟล์ได้ดังนี้:

| บทบาทในทีม | โฟลเดอร์ / ไฟล์หลัก | หน้าที่ความรับผิดชอบ |
|---|---|---|
| **Game Designer & Balance** | `src/data/colors.ts`, `src/data/cards.json`, `src/data/decks.json` | ออกแบบเอกลักษณ์ 5 สีมานา การ์ด `CREATURE`/`INSTANT`/`SORCERY` การ์ด `LEGENDARY` ปรับสมดุล Cost/ATK/HP และจัดเด็ค 20 ใบ |
| **Core Engine & AI Dev** | `src/engine/*` (ยกเว้น `__tests__/`) | พัฒนา MTG Combat (`combat.ts`), Keyword/Effect ใหม่, กติกา Validation/Cleanup และปรับความฉลาด AI (Multi-Block / Combat Tricks) |
| **State & Audio Dev** | `src/store/useGameStore.ts`, `src/audio/sfx.ts` | จัดการ Event Queue animation timing, Place-First ETB, Combat selection, Opponent Reveal, Turn Timer และเสียง SFX |
| **VFX & Graphics Dev** | `src/vfx/*`, `src/components/VfxCanvas.tsx`, `CardArtSvg.tsx`, `HeroAvatarSvg.tsx` | พาร์ติเคิล Canvas 2D, โมดูล Color-Strike (`colorCombat.ts`, `flameSparks.ts`, `strikeParticles.ts`), SVG ภาพการ์ด และ Emblem ประจำ 5 สี |
| **UI & Interaction Dev** | `src/components/*` (ที่เหลือ), `src/App.tsx`, `src/index.css` | Framer Motion, Drag-and-Drop, `CombatLinksOverlay.tsx`, `TargetingArrow.tsx` และหน้าจอทั้งหมด |
| **QA & Test Engineer** | `src/engine/__tests__/*`, `src/store/__tests__/*`, `src/vfx/__tests__/*` | เขียนเทสต์กฎเกมใหม่ จำลอง AI-vs-AI, ตรวจ VFX/Store และรัน Quality Gate ก่อน Merge |

---

## 3. คู่มือสำหรับผู้ร่วมพัฒนา (Developer How-To)

### 3.1 การเพิ่มการ์ดใหม่หรือปรับสมดุลการ์ด
แก้ไขที่ [src/data/cards.json](./src/data/cards.json) โดยต้องตรงตาม `CardDefinition` ใน [src/engine/types.ts](./src/engine/types.ts):

- `color`: `'WHITE' | 'BLUE' | 'BLACK' | 'RED' | 'GREEN' | 'COLORLESS'`
- `rarity`: `'COMMON' | 'RARE' | 'LEGENDARY'` (`LEGENDARY` ใส่ได้สูงสุด 1 ใบ/เด็ค)
- `type`: `'CREATURE'` (ต้องมี `attack` และ `health`), `'INSTANT'` (ร่ายได้ทั้ง Main และช่วง `COMBAT_TRICKS`), หรือ `'SORCERY'` (ร่ายได้เฉพาะ `MAIN_1` / `MAIN_2`)
- `keywords`: `'FLYING'`, `'REACH'`, `'TRAMPLE'`, `'FIRST_STRIKE'`, `'VIGILANCE'`, `'LIFELINK'`, `'DEATHTOUCH'`, `'HASTE'`, `'ETB'`
- `targetRequirement`: `'NONE' | 'ANY' | 'ANY_MINION' | 'ENEMY' | 'ENEMY_MINION' | 'FRIENDLY_MINION'`
- `effects`: อาร์เรย์ของ `CardEffect` (`DAMAGE`, `HEAL_HERO`, `HEAL_TARGET`, `DRAIN_TARGET`, `BUFF_MINION`, `TEMP_BUFF_MINION`, `BUFF_ALL_FRIENDLY`, `DRAW_CARDS`, `SUMMON_TOKEN`, `AOE_ENEMY_MINIONS`, `AOE_ALL_ENEMIES`, `GAIN_TEMP_MANA`, `GAIN_MAX_MANA`, `TAP_MINION`, `TAP_ALL_ENEMIES`, `BOUNCE_MINION`, `DESTROY_MINION`)
- จากนั้นนำ `id` การ์ดไปจัดใน [src/data/decks.json](./src/data/decks.json) โดยรักษาจำนวน **20 ใบ/เด็ค**, ซ้ำได้ไม่เกิน 2 ใบ (และ 1 ใบสำหรับ `LEGENDARY`) และต้องตรงสี `color` ของเด็ค (หรือ `COLORLESS`)

### 3.2 การเพิ่มคีย์เวิร์ดหรือกลไกต่อสู้ใหม่
1. **`src/engine/types.ts` & `src/data/colors.ts`** — เพิ่ม `Keyword`, `CardEffect` หรือปรับนิยาม `ColorIdentityDefinition`
2. **`src/engine/events.ts`** — เพิ่ม `GameEvent` ใหม่ (ถ้า UI/VFX ต้องเล่นแอนิเมชันเฉพาะ)
3. **`src/engine/validation.ts`, `effects.ts`, `combat.ts`, `reducer.ts`** — เพิ่มการตรวจ Target/Blocker, การคำนวณดาเมจ/สถานะ และ Event emission
4. **`src/engine/ai.ts`** — สอนให้ Heuristic AI รู้จักประเมินคีย์เวิร์ด/Combat Trick ใหม่
5. **`src/vfx/*`, `src/store/useGameStore.ts`, `src/components/*`** — เชื่อม VFX (`colorCombat.ts`, `flameSparks.ts`, `strikeParticles.ts`, `vfxBus.ts`), SFX, เส้นเชื่อม `CombatLinksOverlay.tsx` และ UI
6. **`src/engine/__tests__/*`, `src/store/__tests__/*`, `src/vfx/__tests__/*`** — เขียนเทสต์ตามรูปแบบ AAA (Arrange, Act, Assert)

---

## 4. ชุดทดสอบอัตโนมัติ (Test Suites Inventory)

ปัจจุบันมี **11 Test Suites** กระจายตามโมดูลหลัก:
- **Engine (`src/engine/__tests__/` — 6 suites):**
  - `ai.test.ts` — ทดสอบการตัดสินใจของ AI, Multi-Block, Combat Tricks
  - `data_integrity.test.ts` — ตรวจความถูกต้องของ `cards.json` (43 ใบ), `decks.json` (5 เด็ค × 20 ใบ), `colors.ts` (5 สี) และตรวจกฎ Pure TS Engine
  - `engine_rules.test.ts` — ตรวจ Validation, Board/Hand Cap, Target rules, Card effects
  - `instants_effects.test.ts` — ทดสอบ `INSTANT`, `SORCERY`, `TAP`, `BOUNCE`, `DESTROY`, `DRAIN`, Ramp
  - `mtg_combat.test.ts` — ทดสอบ 5-step combat, `FIRST_STRIKE`, `TRAMPLE`, `DEATHTOUCH`, `LIFELINK`, `FLYING`/`REACH`, `VIGILANCE`, Multi-Block
  - `mulligan_coin_fatigue.test.ts` — ทดสอบ Mulligan, `the_coin`, Hand Burn และ Fatigue
- **Store (`src/store/__tests__/` — 1 suite):**
  - `store.test.ts` — ทดสอบ Event Queue, Interaction/Place-First, AI turn orchestration และ Timer
- **VFX (`src/vfx/__tests__/` — 4 suites):**
  - `colorCombat.test.ts` — ทดสอบ Color-Strike styles, frames และ motion ทั้ง 5 สี + `COLORLESS`
  - `flameSparks.test.ts` — ทดสอบสมการประกายไฟและการวาด `flameSparks`
  - `strikeParticles.test.ts` — ทดสอบฟิสิกส์อนุภาค `strikeParticles` แยกตามสี
  - `vfx.test.ts` — ทดสอบ `vfxBus`, `resolveCardVfxElement` และ `ParticleEngine`

---

## 5. ขอบเขตปัจจุบัน vs แผนพัฒนาต่อยอด (Roadmap)

### สถานะปัจจุบัน (Playable MTG 5-Color Prototype + VFX)
- 1v1 Single Player vs MTG-Aware Heuristic AI (`Normal` / `Hard`)
- 5 Mana Colors (`WHITE`, `BLUE`, `BLACK`, `RED`, `GREEN`) พร้อม Illustrated SVG Emblems, 20 Life และการ์ด `LEGENDARY` ประจำสีละ 1 ใบ
- 43 Card Definitions (39 Collectible + 4 Non-collectible) & 5 Starter Decks (20 ใบ/เด็ค), Mulligan, `the_coin`, Fatigue, Hand Burn
- 5-step MTG Combat (`MAIN_1`, `DECLARE_ATTACKERS`, `DECLARE_BLOCKERS`, `COMBAT_TRICKS`, `COMBAT_DAMAGE`, `MAIN_2`) พร้อม 9 คีย์เวิร์ด (+ `ETB`), Multi-Block และ `CombatLinksOverlay.tsx`
- Canvas 2D Particle & Color-Strike VFX (`FX: สูง/เบา`), Full Drag-and-Drop, Place-First ETB และ Opponent Card Reveal

### ไอเดียสำหรับต่อยอดร่วมกัน (Next Phases)
- **Deck Builder:** หน้าจัดเด็ค 20 ใบเอง + คัดกรองตามสีมานา (หรือ Multi-Color) + บันทึก/แชร์ Deck Code
- **Keywords & Mechanics เพิ่มเติม:** `DOUBLE_STRIKE`, `MENACE`, `HEXPROOF`, `WARD`, `SCRY`
- **Custom Artwork:** เปลี่ยนจาก Procedural SVG เป็นภาพประกอบ 2D ของทีมศิลป์
- **Multiplayer:** ยก Pure Engine (`src/engine/`) ไปรันบน Node.js / WebSocket Server เป็น Authoritative Server

---

## 6. Git Workflow & Quality Gate

1. **ตั้งชื่อ Branch ตามงาน:** `feat/<feature>`, `balance/<card-or-deck>`, `fix/<bug>`, `docs/<topic>`
2. **ห้าม Merge หากยังไม่ผ่านคำสั่งตรวจรับทั้งหมด:**
   ```powershell
   npx tsc --noEmit; npm test -- --run; npm run build
   ```
   ทุกคำสั่งต้องผ่าน **0 Errors / 0 Failed Tests / 0 Skipped Tests** ก่อนเปิด Pull Request
3. **Render Deployment:** การ Push ขึ้น Branch หลักที่เชื่อมกับ Render (`render.yaml`) จะ Build และอัปเดตหน้าเว็บให้อัตโนมัติ
