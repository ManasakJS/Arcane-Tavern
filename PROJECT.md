# PROJECT.md — Architecture & Team Collaboration Guide (v2)

เอกสารนี้รวบรวมโครงสร้างสถาปัตยกรรม กติกาการแยกส่วนโค้ด กลไกหลักของ **Arcane Tavern v2 (MTGA 3D Tilted Battlefield & 5-Color GDD Expansion)** แนวทางแบ่งงานในทีม และคู่มือการต่อยอดสำหรับผู้ร่วมพัฒนาทุกคน

---

## 1. ภาพรวมสถาปัตยกรรม (Core Architecture)

โปรเจกต์ยึดหลัก **Strict Separation of Concerns** เพื่อให้ตรรกะของเกมทดสอบได้ง่าย 100% แยกขาดจากระบบเรนเดอร์ 3D-Tilted UI และพร้อมขยายสู่ระบบการ์ด กฎเกม หรือโหมดออนไลน์ในอนาคต:

```mermaid
flowchart TD
    UI["React UI + 3D Tabletop + Framer Motion (src/components/)"]
    Assets["Hybrid SVG Assets (src/assets/mtga/)"]
    VFX["Canvas 2D Particle & Color-Strike Engine (src/vfx/)"]
    Store["Zustand Store & Event Queue Animator (src/store/)"]
    Storage["LocalStorage Custom Decks (src/storage/customDecks.ts)"]
    Audio["Web Audio Synthesizer (src/audio/sfx.ts)"]
    Engine["Pure TS v2 Game Engine (src/engine/)"]
    AI["MTG v2 Heuristic AI (src/engine/ai.ts)"]
    Data["Data-Driven Colors, Cards & Guild Decks (src/data/)"]

    UI -->|"User Intent (Click / Drag / Slot / X)"| Store
    UI -->|"Reads Textures"| Assets
    UI -->|"Build/Load Custom Decks"| Storage
    Store -->|"Syncs Custom Decks"| Storage
    Store -->|"dispatchAction(state, action)"| Engine
    Engine -->|"Reads Definitions"| Data
    Engine -->|"Returns { state, events[] }"| Store
    Store -->|"Step-by-step animation queue"| UI
    Store -->|"Emits VfxCommands via vfxBus"| VFX
    Store -->|"Triggers 25 SFX cues"| Audio
    AI -->|"Evaluates mana, lanes, status & combat"| Engine
    Store -->|"AI Turn & Priority steps"| AI
```

### กฎเหล็กของสถาปัตยกรรม
1. **Pure Game Engine (`src/engine/` & `src/data/colors.ts`):**
   - ห้าม `import` `react`, `react-dom`, `framer-motion`, `zustand`, `vfx` หรืออ้างอิง DOM (`window`, `document`, `localStorage`, `HTMLCanvasElement`, `CanvasRenderingContext2D`) เด็ดขาด (มี Test ใน [src/engine/__tests__/data_integrity.test.ts](./src/engine/__tests__/data_integrity.test.ts) สแกนทุกไฟล์ใน `src/engine/`)
   - ทุก Transition ต้องเป็น Pure Function และ Deterministic ผ่าน `rngState` (Mulberry32) ที่เก็บไว้ใน `GameState`
2. **Sequential Event Queue (`src/engine/events.ts`):**
   - ทุก Action ที่ส่งผ่าน `dispatchAction(state, action)` จะคืน `{ state, events }` (`GameEvent` 35 ชนิด)
   - UI เล่นแอนิเมชัน เสียง SFX (`25` คิวเสียงใน `src/audio/sfx.ts`) และพาร์ติเคิลตามคิว `GameEvent[]` ทีละขั้นผ่าน `useGameStore`
3. **v2 Turn Pipeline & Core Constants (`src/engine/types.ts`, `mana.ts`, `status.ts`, `positioning.ts`, `combat.ts`, `reducer.ts`):**
   - `TurnStep` แบ่งเป็น 6 ขั้น: `MANA_PICK` → `MAIN_1` → `DECLARE_ATTACKERS` → `DECLARE_BLOCKERS` → `COMBAT_TRICKS` → `MAIN_2` (พร้อมขั้นคำนวณดาเมจ `FIRST_STRIKE` ตามด้วย `REGULAR`)
   - กฎหลัก: `STARTING_HERO_HP = 30`, `MAX_MANA_PER_COLOR = 40`, `MAX_CREATURE_SLOTS = 7`, `MAX_RELIC_SLOTS = 3`, `MAX_TOTAL_SLOTS = 10`, `DECK_SIZE = 30`, `MAX_HAND_SIZE = 10`
   - **Color-Separated Mana (`src/engine/mana.ts`):** แยก `manaPool` / `maxManaPool` / `tappedLands` ราย 5 สี (`WHITE`, `BLUE`, `BLACK`, `RED`, `GREEN`) เติมตามช่วงรอบ `getTurnManaGain` (`+1` รอบ 1–9, `+2` รอบ 10–19, `+3` รอบ 20–29, `+4` รอบ 30+) และจ่ายผ่าน `spendManaAutoTap`
   - **Tactical Lanes & Relics (`src/engine/positioning.ts`):** คำนวณพลังสุทธิผ่าน `getEffectiveCreatureStats` โดยรวมบัฟจาก `FLANK` (slot `0`/`6`), `CENTER` (slot `3`), `ADJACENT_AURA` (`slotIndex ± 1`), `RelicAura` และ `DayBonus` / `NightBonus`
   - **Statuses, Armor, Combat Wear & Day/Night (`src/engine/status.ts` & `reducer.ts`):**
     - `Armor` ดูดซับดาเมจปกติก่อน HP (`applyDamageWithArmorAndLaceration`)
     - `Poison` (เจาะเกราะตอนจบเทิร์น), `Bleeding` (เจาะเกราะเมื่อประกาศบุก/บล็อก), `Laceration` (เพิ่มดาเมจที่โดน + ลดผลการฮีล)
     - `CombatWear` ลดพลัง/HP ถาวรเมื่อโจมตีหรือบล็อก (`resolveCombatWear`)
     - `Day / Night` สลับอัตโนมัติทุก **2 รอบเต็ม** (`dayNightRoundsElapsed >= 2`) หรือจากผลการ์ด `SET_TIME_OF_DAY`
   - **Graveyard & X-Mana (`src/engine/effects.ts` & `validation.ts`):** ครีเจอร์ที่ไม่ใช่ Token และเวทที่ร่ายแล้วจะเข้าสู่ `graveyard[]` ของเจ้าของ รองรับ `REANIMATE_CREATURE`, `SACRIFICE_FRIENDLY_FOR`, `ACTIVATE_ABILITY` และค่า `hasX` (`getMaxAffordableX`, `getEffectiveXCost` รวมส่วนลด `xDiscount` ยามราตรี)
4. **3D Tilted Tabletop & 60fps Canvas VFX Isolation (`src/index.css`, `src/vfx/`, `VfxCanvas.tsx`):**
   - กระดานเอียง 3 มิติด้วย `.arena-perspective-stage` (`perspective: 1350px`) และ `.arena-tabletop-3d` (`rotateX(13deg) scale(1.03)`) โดย `domCoords.ts` ใช้ `getBoundingClientRect()` ใน Screen Space เพื่อยิง VFX และ `CombatLinksOverlay` / `TargetingArrow` ให้ตรงตำแหน่งเป๊ะ
   - `ParticleEngine` ทำงานใน `requestAnimationFrame` ล้วนโดยไม่เรียก React `setState` รายเฟรม รองรับ `COLOR_STRIKE` (รวม `'MULTI'`), `ARMOR_SHIELD`, `STATUS_PROC`, `REANIMATE_RISE`, `DAY_NIGHT_SHIFT`, `LAND_TAP_SHIMMER` และละอองบรรยากาศกลางวัน/กลางคืน (`setTimeOfDay`)
5. **Data-Driven & Custom Storage (`src/data/`, `src/storage/customDecks.ts`):**
   - ข้อมูลการ์ด เด็ค สี และ Land อ่านผ่าน `getCardDef`, `getDeckPreset`, `getColorDef`, `getAllColors`, `LAND_INFO`, `GUILD_PAIRS`
   - เด็คที่ผู้เล่นจัดเองจัดเก็บใน `localStorage` ภายใต้คีย์ `arcane_tavern_custom_decks_v2` และตรวจสอบความถูกต้องผ่าน `validateCustomDeck`

---

## 2. การแบ่งโมดูลและหน้าที่ในทีม (Team Ownership Map)

เพื่อลด Merge Conflict เมื่อช่วยกันพัฒนาหลายคน สามารถแบ่งความรับผิดชอบตามขอบเขตไฟล์ได้ดังนี้:

| บทบาทในทีม | โฟลเดอร์ / ไฟล์หลัก | หน้าที่ความรับผิดชอบ |
|---|---|---|
| **Game Designer & Balance** | `src/data/colors.ts`, `src/data/cards.json`, `src/data/decks.json`, `src/storage/customDecks.ts` | ออกแบบการ์ด 5 สี / Guilds / Relics, ปรับสมดุล Cost/ManaCost/Armor/Statuses/PositionRule และจัดเด็ค 30 ใบ |
| **Core Engine & AI Dev** | `src/engine/*` (ยกเว้น `__tests__/`) | พัฒนา `mana.ts`, `status.ts`, `positioning.ts`, MTG Combat (`combat.ts`), `effects.ts`, `reducer.ts` และ `ai.ts` |
| **State & Audio Dev** | `src/store/useGameStore.ts`, `src/audio/sfx.ts` | จัดการ Event Queue animation timing, `SLOT_PICK` / `ABILITY_TARGET` / `xPicker`, `GraveyardModal`, `Emotes`, Custom Decks และ 25 เสียง SFX |
| **VFX & Graphics Dev** | `src/assets/mtga/*`, `src/vfx/*`, `src/components/VfxCanvas.tsx`, `CardArtSvg.tsx`, `HeroAvatarSvg.tsx` | Hybrid SVG textures, 44 card emblems, 60fps Canvas VFX (`colorCombat.ts`, `strikeParticles.ts`, `flameSparks.ts`) และ Day/Night ambient motes |
| **UI & Interaction Dev** | `src/components/*` (ที่เหลือ), `src/App.tsx`, `src/index.css` | 3D Tabletop, `LandRow`, `RelicZone`, `DeckBuilderModal`, `XCostPickerModal`, `GraveyardModal`, Drag-and-Drop และ Modals |
| **QA & Test Engineer** | `src/engine/__tests__/*`, `src/store/__tests__/*`, `src/vfx/__tests__/*` | เขียนเทสต์กฎเกม v2 จำลอง AI-vs-AI (Mono + Guild), ตรวจ Store/VFX และรัน Quality Gate ก่อน Merge |

---

## 3. คู่มือสำหรับผู้ร่วมพัฒนา (Developer How-To)

### 3.1 การเพิ่มการ์ดใหม่หรือปรับสมดุลการ์ด
แก้ไขที่ [src/data/cards.json](./src/data/cards.json) โดยต้องตรงตาม `CardDefinition` ใน [src/engine/types.ts](./src/engine/types.ts):

- `color`: `'WHITE' | 'BLUE' | 'BLACK' | 'RED' | 'GREEN' | 'COLORLESS' | 'MULTI'` และระบุ `colors: ManaColor[]` (เช่น `["WHITE", "BLUE"]`)
- `manaCost`: `{ colored: Partial<Record<ManaColor, number>>, generic: number, hasX?: boolean }` โดย `cost` ต้องเท่ากับผลรวม `sum(colored) + generic`
- `type`: `'CREATURE' | 'INSTANT' | 'SORCERY' | 'RELIC'`
- `rarity`: `'COMMON' | 'RARE' | 'LEGENDARY'` (`LEGENDARY` ใส่ได้สูงสุด 1 ใบ/เด็ค; การ์ดทั่วไปสูงสุด 2 ใบ/เด็ค)
- `keywords`: `'HASTE'`, `'FLYING'`, `'REACH'`, `'TRAMPLE'`, `'FIRST_STRIKE'`, `'VIGILANCE'`, `'LIFELINK'`, `'DEATHTOUCH'`, `'ETB'`, `'CHARGE'`
- `targetRequirement`: `'NONE' | 'ANY' | 'ANY_MINION' | 'ENEMY' | 'ENEMY_MINION' | 'FRIENDLY_MINION'` (ต้องสอดคล้องกับ `effects` และ `activatedAbility.effects`)
- **ฟีเจอร์เสริมระดับ v2:** `baseArmor`, `combatWear`, `onDamageStatuses` (`poison`/`bleeding`/`laceration`), `positionRule` (`FLANK`/`CENTER`/`ADJACENT_AURA`), `dayBonus`, `nightBonus`, `activatedAbility`, `relicAura`
- ใช้คำว่า **"ครีเจอร์"** ในคำอธิบายภาษาไทยเสมอ (ห้ามใช้คำว่า "มินเนียน" — ตรวจอัตโนมัติใน `data_integrity.test.ts`)
- จากนั้นนำ `id` การ์ดไปจัดใน [src/data/decks.json](./src/data/decks.json) โดยรักษาจำนวน **30 ใบ/เด็ค** (`DECK_SIZE = 30`)

### 3.2 การเพิ่มกลไก คีย์เวิร์ด หรือสถานะใหม่
1. **`src/engine/types.ts` & `src/engine/events.ts`** — เพิ่ม Type/Effect/Event ใหม่
2. **`src/engine/mana.ts`, `status.ts`, `positioning.ts`, `validation.ts`, `effects.ts`, `combat.ts`, `reducer.ts`** — เพิ่มตรรกะคำนวณแบบ Pure TS
3. **`src/engine/ai.ts`** — อัปเดตการประเมินค่าใน Heuristic AI ให้รู้จักเล่นและรับมือกลไกใหม่
4. **`src/vfx/*`, `src/audio/sfx.ts`, `src/store/useGameStore.ts`, `src/components/*`** — เชื่อม Visual Event Queue, VFX, SFX และ UI
5. **`src/engine/__tests__/*`, `src/store/__tests__/*`, `src/vfx/__tests__/*`** — เขียนเทสต์ตามรูปแบบ AAA (Arrange, Act, Assert)

---

## 4. ชุดทดสอบอัตโนมัติ (Test Suites Inventory)

ปัจจุบันมี **14 Test Suites (73 Tests)** กระจายตามโมดูลหลัก:
- **Engine (`src/engine/__tests__/` — 9 suites, 49 tests):**
  - `data_integrity.test.ts` (3 tests) — ตรวจ `cards.json` (82 ใบ / 76 collectible), `decks.json` (10 เด็ค × 30 ใบ), `colors.ts` (`LAND_INFO` / `GUILD_PAIRS`), และสแกน Pure TS Engine
  - `mana_multicolor.test.ts` (4 tests) — ทดสอบ Turn-bracket scaling (`+1/+2/+3/+4`), เพดาน 40/สี, Auto-Tap, Multi-color & X-cost
  - `status_armor_daynight.test.ts` (6 tests) — ทดสอบ Armor absorption, Poison piercing EOT, Bleeding on attack/block, Laceration, White Combat Wear และวงจร Day/Night 2 รอบ
  - `positioning_relics_graveyard.test.ts` (4 tests) — ทดสอบ 7 ช่องสนาม (`Flank`/`Center`/`Adjacent`), 3 ช่อง Relic, Graveyard & Black Reanimate และ Blue X-Activated Ability
  - `engine_rules.test.ts` (6 tests) — ตรวจ 30 HP, `MANA_PICK`, Validation, Board/Relic Cap, Target rules, Card effects
  - `mtg_combat.test.ts` (8 tests) — ทดสอบ 5-step combat, `FIRST_STRIKE`, `TRAMPLE`, `DEATHTOUCH`, `LIFELINK`, `FLYING`/`REACH`, `VIGILANCE`, Multi-Block
  - `instants_effects.test.ts` (3 tests) — ทดสอบ `INSTANT`, `SORCERY`, `TAP`, `BOUNCE`, `DESTROY`, `DRAIN`, Color Ramp
  - `mulligan_coin_fatigue.test.ts` (7 tests) — ทดสอบ Mulligan, `the_coin`, Hand Burn และ Fatigue
  - `ai.test.ts` (8 tests) — ทดสอบ v2 AI Mana Pick, Lane Positioning, X/Abilities, Combat Tricks และรัน Stress Test AI-vs-AI ครบทั้ง 10 เด็ค (Mono + Guilds) 20 เกมเต็มโดยไม่มี Illegal Action
- **Store (`src/store/__tests__/` — 1 suite, 6 tests):**
  - `store.test.ts` — ทดสอบ Event Queue, `MANA_PICK`, `SLOT_PICK`, `XCostPicker`, `Emotes`, Custom Decks และ AI turn orchestration
- **VFX (`src/vfx/__tests__/` — 4 suites, 18 tests):**
  - `colorCombat.test.ts` (4 tests) — ทดสอบ Color-Strike styles, frames และ motion ทั้ง 5 สี + `COLORLESS` + `MULTI`
  - `flameSparks.test.ts` (7 tests) — ทดสอบสมการประกายไฟและการวาด `flameSparks`
  - `strikeParticles.test.ts` (2 tests) — ทดสอบฟิสิกส์อนุภาค `strikeParticles` แยกตามสีรวม `MULTI`
  - `vfx.test.ts` (5 tests) — ทดสอบ `vfxBus`, `resolveCardVfxElement`, `ParticleEngine` และ `VfxCanvas`

---

## 5. ขอบเขตปัจจุบัน vs แผนพัฒนาต่อยอด (Roadmap)

### สถานะปัจจุบัน (Arcane Tavern v2 — Playable MTGA 3D + 5-Color GDD)
- 1v1 vs MTG v2 Heuristic AI (`Normal` / `Hard`) บน 10 เด็คมาตรฐาน (5 Mono + 5 Dual-Color Guilds) หรือ Custom Decks 30 ใบ
- 30 Life + Hero/Creature Armor, 5-Color Separated Mana (สูงสุด 40/สี, `+1..+4`/รอบ), Auto-Tap & MTGA Land Stacks
- สนาม 10 ช่อง (7 Creature Lanes + 3 Relic Slots) พร้อม `Flank`/`Center`/`Adjacent Aura`
- `Poison`, `Bleeding`, `Laceration`, White `Combat Wear`, `Day / Night` 2-round cycle, Black Reanimate, Blue X-Abilities
- MTGA 3D Tilted Stone Tabletop, Hybrid SVG Assets, Deck Builder (`localStorage`), Graveyard Modal, Emotes และ 14 Test Suites (73 Tests)

### ไอเดียสำหรับต่อยอดร่วมกัน (Next Phases)
- **Deck Sharing & Import/Export:** แชร์รหัสเด็ค (Deck Code) ข้ามเครื่องนอกเหนือจาก `localStorage`
- **Keywords & Mechanics เพิ่มเติม:** `DOUBLE_STRIKE`, `MENACE`, `HEXPROOF`, `WARD`, `SCRY`
- **Custom Illustrated Art:** อัปเกรดภาพการ์ดและฉากสนามเป็น Raster / Painted 2D Art เต็มรูปแบบ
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
