# Arcane Tavern — 2D Collectible Card Game

เกมการ์ดสะสม 2 มิติระบบต่อสู้ 5 สีสไตล์ Magic: The Gathering (MTG) ที่พัฒนาด้วย React + TypeScript + Framer Motion + HTML5 Canvas 2D VFX โดยแยก **Pure Game Engine (`src/engine/`)** ออกจาก UI อย่างสมบูรณ์ เพื่อให้ง่ายต่อการทดสอบ ต่อยอดระบบสี/คีย์เวิร์ด/การ์ดใหม่ และร่วมกันพัฒนาเป็นทีม

---

## ฟีเจอร์เด่นในเวอร์ชันปัจจุบัน

- **ระบบ 5 สีมานา (5 MTG Mana Colors + Colorless) ใน `src/data/colors.ts`:**
  - **แสงสว่าง (`WHITE` — ภาคีแสงสว่าง):** เน้น `VIGILANCE`, `LIFELINK`, `FLYING`, บัฟกองทัพ และการ์ดตำนาน `มหาเทวทูตออเรเลีย` (`archangel_aurelia`)
  - **อาร์เคน (`BLUE` — อาร์เคนกระแสน้ำ):** เน้น `FLYING`, แท็ปควบคุมศัตรู (`TAP_MINION` / `TAP_ALL_ENEMIES`), ส่งกลับขึ้นมือ (`BOUNCE_MINION`), จั่วการ์ด และ `เลวีอาธานแห่งพายุ` (`leviathan_tempest`)
  - **ความมืด (`BLACK` — จ้าวรัตติกาล):** เน้น `DEATHTOUCH`, ดูดพลังชีวิต (`DRAIN_TARGET`), เวททำลายครีเจอร์ (`DESTROY_MINION`) และ `จ้าวอเวจีมาลาคอร์` (`dreadlord_malakor`)
  - **เปลวเพลิง (`RED` — เปลวเพลิงผลาญ):** เน้น `HASTE`, `FIRST_STRIKE`, สายฟ้าฟาด/เผาผลาญ, กวาดล้างสนาม และ `มังกรนรกอเวจี` (`inferno_hellkite`)
  - **พงไพร (`GREEN` — ผู้พิทักษ์พงไพร):** เน้นเร่งมานา (`GAIN_MAX_MANA`), `REACH`, `TRAMPLE`, เสริมพลังฉับพลัน และ `อสูรยักษ์สันโลก` (`worldspine_behemoth`)
  - **ไร้สี (`COLORLESS`):** การ์ดกลางสำหรับเสริมโครงสร้างเด็คทุกสี
- **ระบบต่อสู้ 5 ขั้นตอนแบบ MTG (`src/engine/combat.ts`):**
  - ลำดับเทิร์น `MAIN_1` → `DECLARE_ATTACKERS` → `DECLARE_BLOCKERS` → `COMBAT_TRICKS` → `COMBAT_DAMAGE` (คำนวณความเสียหาย 2 จังหวะคือ `FIRST_STRIKE` แล้วตามด้วย `REGULAR` ผ่าน `resolveCombatDamage`) → `MAIN_2`
  - รองรับการ **Tap / Untap**, **Multi-Block** (ส่งหลายตัวรุมบล็อกผู้บุก 1 ตัว พร้อมเส้นเชื่อมโยงบนกระดานจาก `CombatLinksOverlay.tsx`), หน้าต่างร่าย **Instant** (`COMBAT_TRICKS`) ระหว่างต่อสู้ และการฟื้นฟูพลังชีวิตครีเจอร์ที่รอด + ล้างบัฟชั่วคราวตอนจบเทิร์น (`END_OF_TURN_CLEANUP`)
- **ชุดการ์ด 43 นิยาม & 5 Starter Decks (20 ใบ/เด็ค):**
  - `src/data/cards.json`: 43 นิยามการ์ด (Collectible 39 ใบ: `WHITE` 7, `BLUE` 7, `BLACK` 7, `RED` 7, `GREEN` 7, `COLORLESS` 4 + Non-collectible 4 ใบ ได้แก่ `the_coin`, `squire_token`, `wolf_pup_token`, `obsidian_titan`) ครอบคลุม 3 ประเภทการ์ด: `CREATURE`, `INSTANT`, `SORCERY`
  - `src/data/decks.json`: 5 เด็คเริ่มต้นประจำสี (`white_deck`, `blue_deck`, `black_deck`, `red_deck`, `green_deck`) ชุดละ 20 ใบ พร้อมการ์ดระดับ `LEGENDARY` ประจำสีละ 1 ใบ
- **กฎหลักและ 9 MTG Keywords (+ ETB):**
  - **20 Life** (`STARTING_HERO_HP = 20`), Mana 1–10 (`MAX_MANA_CAP = 10`), บอร์ดสูงสุด 7 ใบ/ฝั่ง (`MAX_BOARD_SIZE = 7`), มือสูงสุด 10 ใบ (`MAX_HAND_SIZE = 10`, เกินเผาการ์ด), **Mulligan** ต้นเกม (ผู้เริ่มก่อน 3 ใบ / ผู้เล่นคนที่สอง 4 ใบ + ได้ `the_coin`), และ **Fatigue**
  - คีย์เวิร์ด: `FLYING`, `REACH`, `TRAMPLE`, `FIRST_STRIKE`, `VIGILANCE`, `LIFELINK`, `DEATHTOUCH`, `HASTE`, และ `ETB` (Enter the Battlefield)
- **1v1 vs Heuristic AI (`Normal` / `Hard`):** AI ที่คำนวณการเลือกตัวบุก การจัด **Multi-Block** (`FIRST_STRIKE` / `DEATHTOUCH` / `FLYING` / `REACH`), การใช้ **Combat Tricks** ระหว่างต่อสู้ และการจู่โจมปิดเกม พร้อมโหมด **Opponent Card Reveal** โชว์ภาพการ์ดที่ AI เพิ่งเล่นทางซ้ายบน
- **Canvas 2D Particle VFX & Color-Strike Engine:**
  - เอฟเฟกต์พาร์ติเคิล 60fps และโมดูล **Color-Strike** (`colorCombat.ts`, `flameSparks.ts`, `strikeParticles.ts` พร้อม Sprite/VFX assets `.webp`) รองรับสไตล์การโจมตีเฉพาะตามสีมานาทั้ง 5 สี + `COLORLESS` รวมถึงสายฟ้าแตกแขนง, เกล็ดน้ำแข็ง, ละอองฮีล, ระเบิดตอนตาย, สะเก็ดไฟโรงเตี๊ยม พร้อมปุ่ม **`FX: สูง / เบา`**
  - ลากการ์ดวางแทรกช่องซ้าย-ขวาบนสนาม (`boardIndex`), เลือก/ลากตัวบล็อกจับคู่กับผู้บุก พร้อมเส้นเชื่อม **CombatLinksOverlay**, **Place-First ETB** (วางครีเจอร์ลงช่องสนามก่อนแล้วค่อยเลือกเป้าหมาย กด `Esc`/คลิกขวาดีดคืนมือได้), เสียงสังเคราะห์ **Web Audio API** (18 เสียง พร้อมปุ่ม Mute), **Action Log**, **How to Play**, และ **Toggle จับเวลาเทิร์น 60 วินาที (Burning Rope)**

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, TypeScript, Vite |
| Styling & Icons | Tailwind CSS, Lucide React |
| Animations & VFX | Framer Motion, HTML5 Canvas 2D (60fps) |
| State & Audio | Zustand, Web Audio API |
| Testing | Vitest, jsdom, Testing Library |

---

## การติดตั้งและรันบนเครื่อง (Local Development)

- ต้องมี **Node.js 18+**

```bash
# 1. ติดตั้ง Dependencies
npm install

# 2. รันเซิร์ฟเวอร์พัฒนา (http://localhost:5173/)
npm run dev
```

### คำสั่งตรวจสอบคุณภาพโค้ด (Quality Gate)

```bash
# ตรวจ TypeScript Typecheck
npx tsc --noEmit

# รัน Automated Tests ทั้งหมด (11 suites ใน src/engine, src/store, src/vfx)
npm test -- --run

# Build สำหรับ Production (สร้างโฟลเดอร์ dist/)
npm run build
```

---

## การ Deploy ขึ้น Render (Static Site)

โปรเจกต์เตรียมไฟล์ [render.yaml](./render.yaml) ไว้ให้แล้ว สามารถ Deploy บน [Render](https://render.com/) ได้ 2 วิธี:

1. **แบบ Blueprint (แนะนำ):**
   - ไปที่ Render Dashboard → **New +** → **Blueprint** → เชื่อมต่อ Repository `ManasakJS/Arcane-Tavern`
   - Render จะอ่านค่าจาก `render.yaml` ให้อัตโนมัติ (`runtime: static`, Build Command `npm install --include=dev && npm run build`, Publish Path `dist`, SPA rewrite `/* -> /index.html`)
2. **แบบสร้าง Static Site ด้วยตนเอง:**
   - **Build Command:** `npm install --include=dev && npm run build`
   - **Publish Directory:** `dist`
   - **Redirect/Rewrite Rule:** Source `/*` → Destination `/index.html` (`Rewrite`)

---

## โครงสร้างโปรเจกต์ (Project Structure)

```text
Arcane-Tavern/
├── AGENT_RULES.md                 # กติกาพื้นฐานเดิมของโปรเจกต์
├── PROJECT.md                     # คู่มือสถาปัตยกรรมและการแบ่งงานสำหรับทีม
├── README.md                      # เอกสารเริ่มต้นและการ Deploy
├── render.yaml                    # Render Blueprint สำหรับ Static Site
├── package.json
└── src/
    ├── data/
    │   ├── colors.ts              # นิยาม 5 สีมานา (WHITE / BLUE / BLACK / RED / GREEN) & Starter Deck mapping
    │   ├── cards.json             # นิยามการ์ด 43 ใบ (39 Collectible + 4 Non-collectible; 5 Color Legendaries)
    │   └── decks.json             # เด็คเริ่มต้นประจำสี 5 ชุด (20 ใบ/เด็ค)
    ├── engine/                    # 100% Pure TypeScript (ห้าม import React/DOM/Zustand/VFX)
    │   ├── types.ts               # Core types (ManaColor, CardColor, CardType, Keyword, TurnStep, CombatState)
    │   ├── events.ts              # GameEvent union (25 events) สำหรับ Event Queue
    │   ├── rng.ts                 # Mulberry32 deterministic PRNG
    │   ├── cardRegistry.ts        # Loader & helper สำหรับ cards.json / decks.json
    │   ├── validation.ts          # กฎตรวจ Target, Flying/Reach, Tap/Summoning Sickness, Mana, Board/Hand Cap
    │   ├── effects.ts             # Effect resolution, Death sweep, Turn start, End-of-turn cleanup
    │   ├── combat.ts              # MTG 5-step combat & First Strike/Regular damage resolution
    │   ├── reducer.ts             # createMatch (20 Life) & dispatchAction
    │   ├── ai.ts                  # MTG-aware Heuristic AI (Normal / Hard) พร้อม Multi-Block & Combat Tricks
    │   ├── index.ts               # Barrel exports (รวม getColorDef / getAllColors / getStarterDeckForColor)
    │   └── __tests__/             # 6 Engine test suites (ai, data_integrity, engine_rules, instants_effects, mtg_combat, mulligan_coin_fatigue)
    ├── vfx/                       # 60fps HTML5 Canvas 2D Particle Engine & Color-Strike VFX
    │   ├── types.ts               # VfxElement & VfxCommand union (รวม COLOR_STRIKE)
    │   ├── domCoords.ts           # DOM target coordinate lookup สำหรับการ์ด/ฮีโร่/ฝั่งสนาม
    │   ├── vfxBus.ts              # Event bus & card-to-element VFX resolver
    │   ├── particleEngine.ts      # 60fps Canvas 2D particle renderer & sprite preloader
    │   ├── colorCombat.ts         # Color-specific strike visuals & lunge motion ทั้ง 5 สี + COLORLESS
    │   ├── flameSparks.ts         # Procedural ember/flame sparks & impact glow สำหรับ RED / ไฟ
    │   ├── strikeParticles.ts     # Procedural strike motes แยกฟิสิกส์ตามสีมานา
    │   ├── *.webp                 # Sprite & effect textures (color-strikes, sharp-claws, flame-bolt, flame-ring)
    │   ├── index.ts               # Barrel exports
    │   └── __tests__/             # 4 VFX test suites (colorCombat, flameSparks, strikeParticles, vfx)
    ├── store/
    │   ├── useGameStore.ts        # Zustand store, Event Queue, Place-First ETB, Combat selection, Timer
    │   └── __tests__/             # 1 Store test suite (store.test.ts)
    ├── audio/
    │   └── sfx.ts                 # Procedural Web Audio API synthesizer (18 sounds)
    └── components/                # React + Framer Motion UI components (20 files)
        ├── HeroAvatarSvg.tsx      # Illustrated SVG Emblems ประจำ 5 สีมานา
        ├── HeroPortrait.tsx       # Portrait + 20 Life badge + Deck/Hand counts
        ├── HeroSelectModal.tsx    # Modal เลือกสีมานาผู้เล่นและคู่ต่อสู้ AI หลังจบเกม
        ├── OpponentCardReveal.tsx # แสดงภาพการ์ดที่ AI เพิ่งเล่น
        ├── LobbyScreen.tsx        # หน้าหลักเลือก 1 ใน 5 สีมานา + Mana Curve + AI Config
        ├── MulliganModal.tsx      # หน้าเปลี่ยนการ์ดต้นเกม
        ├── GameBoard.tsx          # กระดานหลัก, Combat phase buttons, Shake controls & Concede confirmation
        ├── Battlefield.tsx        # กระดาน 2 ฝั่ง + Phase bar + Preview Creature Place-First + Drop slot
        ├── CombatLinksOverlay.tsx # SVG Overlay แสดงเส้นเชื่อมผู้บุก–ตัวบล็อก (รวม Multi-Block)
        ├── HandFan.tsx            # มือการ์ดแบบพัดโค้ง + Velocity Drag / Click
        ├── CardView.tsx           # เฟรมการ์ด 2D (6 สีรวม Colorless) & Board Creature token (Tap/Keywords)
        ├── CardArtSvg.tsx         # Procedural SVG illustration ครบทุกใบ
        ├── ManaTray.tsx           # คริสตัลมานา 10 เม็ด + Deck/Fatigue badge
        ├── TargetingArrow.tsx     # ลูกศร SVG Bezier สำหรับเล็งเป้าและจับคู่บล็อก
        ├── VfxCanvas.tsx          # Full-screen Canvas overlay + ResizeObserver
        ├── FloatingEffects.tsx    # Turn Banner & Card Burn alert
        ├── TurnRope.tsx           # เชือกไหม้ 15 วินาทีสุดท้าย
        ├── ActionLog.tsx          # บันทึกเหตุการณ์การต่อสู้ (auto-scroll)
        ├── HowToPlayModal.tsx     # คู่มือวิธีเล่น MTG 5 สีและ 9 คีย์เวิร์ด
        └── GameOverModal.tsx      # สรุปสถิติหลังจบเกม + Rematch / เปลี่ยนสีมานา
```

---

## การควบคุมพื้นฐาน (Controls)

- **ลงการ์ด / จัดตำแหน่ง:** คลิกหรือลากการ์ดจากมือลงช่องซ้าย-ขวาบนสนาม (สำหรับครีเจอร์ที่มี `ETB` แบบเลือกเป้า สามารถวางลงสนามก่อนแล้วค่อยเลือกเป้า กด `Esc` หรือคลิกขวาเพื่อดีดกลับเข้ามือได้)
- **ขั้นประกาศบุก (`DECLARE_ATTACKERS`):** กดเข้าสู่ขั้นต่อสู้ จากนั้นคลิกครีเจอร์ฝ่ายเราเพื่อสลับเลือกโจมตี หรือกด **`โจมตีทั้งหมด`** แล้วยืนยันการบุก
- **ขั้นประกาศบล็อก (`DECLARE_BLOCKERS`):** คลิกหรือลากครีเจอร์ฝ่ายเราที่ยังไม่ Tap ไปยังผู้บุกของศัตรู (รองรับ Multi-Block และคลิกตัวที่กำลังบล็อกอยู่เพื่อยกเลิก)
- **ขั้นหน้าต่าง Instant (`COMBAT_TRICKS`):** ร่ายการ์ดประเภท `INSTANT` เพื่อพลิกสถานการณ์ก่อนคำนวณดาเมจ หรือกดผ่าน (`Pass`) เพื่อเข้าสู่การปะทะ
- **ยกเลิกการเล็งเป้า:** คลิกขวา หรือกดปุ่ม `Esc`
- **ดูรายละเอียดการ์ด:** นำเมาส์ไปวางบนการ์ดในมือ สนาม รายการเด็ค หรือป้าย `คู่ต่อสู้เล่นการ์ด`

---

## เอกสารเพิ่มเติม

- อ่าน [PROJECT.md](./PROJECT.md) สำหรับคู่มือสถาปัตยกรรม การแบ่งหน้าที่ในทีม และวิธีเพิ่มสี/การ์ด/คีย์เวิร์ดใหม่
- อ่าน [AGENT_RULES.md](./AGENT_RULES.md) สำหรับบริบทตั้งต้นของโปรเจกต์
