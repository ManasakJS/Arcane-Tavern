# Arcane Tavern — 2D Collectible Card Game

เกมการ์ดสะสม 2 มิติสไตล์ Hearthstone ที่พัฒนาด้วย React + TypeScript + Framer Motion + HTML5 Canvas 2D VFX โดยแยก **Pure Game Engine (`src/engine/`)** ออกจาก UI อย่างสมบูรณ์ เพื่อให้ง่ายต่อการทดสอบ ต่อยอดระบบคลาส/การ์ดใหม่ และร่วมกันพัฒนาเป็นทีม

---

## ฟีเจอร์เด่นในเวอร์ชันปัจจุบัน

- **3 คลาสฮีโร่พร้อมภาพ SVG Portrait และพลังฮีโร่เฉพาะตัว:**
  - **จอมเวท (Mage):** พลังฮีโร่ `ลูกไฟพิฆาต` (2 Mana: ทำดาเมจ 1 หน่วยแก่เป้าหมายใดก็ได้) + การ์ดตำนาน `มหาจอมเวทโซลาริส`
  - **นักรบ (Warrior):** พลังฮีโร่ `ตั้งโล่ป้องกัน` (2 Mana: ได้รับเกราะป้องกัน Armor +2 หน่วยแบบกดใช้ทันที) + การ์ดตำนาน `ราชันย์เกราะเหล็ก`
  - **นักบวช (Priest):** พลังฮีโร่ `ฟื้นฟูแสงศักดิ์สิทธิ์` (2 Mana: ฟื้นฟู HP 2 หน่วยแก่เป้าหมายใดก็ได้) + การ์ดตำนาน `เทวทูตเซราฟีนา`
- **ระบบเกราะป้องกัน (Armor Mechanic):** เกราะดูดซับความเสียหายจากการโจมตี เวทมนตร์ และ Fatigue ก่อนหัก HP พร้อมป้ายโล่เงินและเสียงโล่กระทบ
- **ชุดการ์ด 37 นิยาม & 3 Class Starter Decks (20 ใบ/เด็ค):** ประกอบด้วยการ์ดกลาง Neutral, การ์ด Signature ประจำคลาส 6 ใบ, การ์ดระดับตำนานคลาสละ 1 ใบ (`LEGENDARY`), `The Coin` และ 2 Tokens
- **กฎหลักครบเครื่อง:** Hero HP 30, Mana 1–10, บอร์ดสูงสุด 7 ใบ/ฝั่ง, มือสูงสุด 10 ใบ (เกินเผาการ์ด), **Mulligan** ต้นเกม, **The Coin**, **Fatigue**, คีย์เวิร์ด `TAUNT` / `CHARGE` / `BATTLECRY` และ **Spells**
- **1v1 vs Heuristic AI (`Normal` / `Hard`):** AI ฉลาดตามคลาสฮีโร่ (Warrior สะสมเกราะ, Priest ฮีลตัวเจ็บ, Mage เก็บตกตัวเลือด 1 / เช็ก Lethal) พร้อมโหมด **Opponent Card Reveal** โชว์ภาพการ์ดที่ AI เพิ่งเล่นทางซ้ายบน
- **Canvas 2D Particle VFX & Full Drag-and-Drop:**
  - เอฟเฟกต์พาร์ติเคิล 60fps (ไฟ, สายฟ้าแตกแขนง, เกล็ดน้ำแข็ง, ละอองฮีล, โล่เกราะ, ระเบิดตอนตาย, สะเก็ดไฟโรงเตี๊ยม) พร้อมปุ่ม **`FX: สูง / เบา`**
  - ลากการ์ดวางแทรกช่องซ้าย-ขวาบนสนาม (`boardIndex`), ลากมินเนี่ยน/Hero Power โจมตีโดยตรง, **Place-First Battlecry** (วางมินเนี่ยนลงช่องสนามก่อนแล้วค่อยยิงลูกศรเลือกเป้า กด `Esc`/คลิกขวาดีดคืนมือได้), เสียงสังเคราะห์ **Web Audio API** (มีปุ่ม Mute), **Action Log**, **How to Play**, และ **Toggle จับเวลาเทิร์น 60 วินาที (Burning Rope)**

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

- ต้องมี **Node.js 18+** (ทดสอบผ่านบน Node v26 / npm 11)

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

# รัน Automated Tests ทั้งหมด (8 suites / 43 tests)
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
├── AGENT_RULES.md                 # กติกาหลักและสถาปัตยกรรมที่ห้ามละเมิด
├── PROJECT.md                     # คู่มือสถาปัตยกรรมและการแบ่งงานสำหรับทีม
├── README.md                      # เอกสารเริ่มต้นและการ Deploy
├── render.yaml                    # Render Blueprint สำหรับ Static Site
├── package.json
└── src/
    ├── data/
    │   ├── heroes.ts              # นิยาม 3 คลาสฮีโร่ (MAGE / WARRIOR / PRIEST) & Hero Powers
    │   ├── cards.json             # นิยามการ์ด 37 ใบ (รวม 3 Class Legendaries)
    │   └── decks.json             # เด็คเริ่มต้นประจำคลาส 3 ชุด (20 ใบ/เด็ค)
    ├── engine/                    # 100% Pure TypeScript (ห้าม import React/DOM/Zustand/VFX)
    │   ├── types.ts               # Core types, HeroClass, Armor, GameState & GameAction
    │   ├── events.ts              # GameEvent union (20 events) สำหรับ Event Queue
    │   ├── rng.ts                 # Mulberry32 deterministic PRNG
    │   ├── cardRegistry.ts        # Loader & helper สำหรับ cards.json / decks.json
    │   ├── validation.ts          # กฎตรวจ Target, TAUNT, Hero Power, Mana, Board/Hand Cap
    │   ├── effects.ts             # Armor absorption, Effect resolution, Death sweep, Turn start
    │   ├── reducer.ts             # createMatch & dispatchAction
    │   ├── ai.ts                  # Class-aware Heuristic AI (Normal / Hard)
    │   ├── index.ts               # Barrel exports
    │   └── __tests__/             # Unit & simulation tests (Vitest)
    ├── vfx/                       # 60fps HTML5 Canvas 2D Particle Engine & DOM Coords
    │   ├── types.ts
    │   ├── domCoords.ts
    │   ├── vfxBus.ts
    │   ├── particleEngine.ts
    │   ├── index.ts
    │   └── __tests__/
    ├── store/
    │   ├── useGameStore.ts        # Zustand store, Event Queue, Place-First, Opponent Reveal, Timer
    │   └── __tests__/
    ├── audio/
    │   └── sfx.ts                 # Procedural Web Audio API synthesizer (16 sounds)
    └── components/                # React + Framer Motion UI components
        ├── HeroAvatarSvg.tsx      # Illustrated SVG Hero Portraits (Mage / Warrior / Priest)
        ├── HeroPortrait.tsx       # Portrait + Silver Shield Armor badge + Class Hero Power
        ├── HeroSelectModal.tsx    # Modal เลือกคลาสฮีโร่เมื่อเปลี่ยนตัวหลังจบเกม
        ├── OpponentCardReveal.tsx # แสดงภาพการ์ดที่ AI เพิ่งเล่น
        ├── LobbyScreen.tsx        # หน้าหลัก "เลือกฮีโร่ของคุณ" + Mana Curve + AI Config
        ├── MulliganModal.tsx      # หน้าเปลี่ยนการ์ดต้นเกม
        ├── GameBoard.tsx          # กระดานหลัก, Shake controls & Concede confirmation
        ├── Battlefield.tsx        # กระดาน 2 ฝั่ง + Preview Minion Place-First + Drop slot
        ├── HandFan.tsx            # มือการ์ดแบบพัดโค้ง + Velocity Drag / Click
        ├── CardView.tsx           # เฟรมการ์ด 2D (รวมกรอบ Legendary) & Board Minion token
        ├── CardArtSvg.tsx         # Procedural SVG illustration ครบทุกใบ
        ├── ManaTray.tsx           # คริสตัลมานา 10 เม็ด + Deck/Fatigue badge
        ├── TargetingArrow.tsx     # ลูกศร SVG Bezier ตามธาตุ/คลาส
        ├── VfxCanvas.tsx          # Full-screen Canvas overlay + ResizeObserver
        ├── FloatingEffects.tsx    # Turn Banner & Card Burn alert
        ├── TurnRope.tsx           # เชือกไหม้ 15 วินาทีสุดท้าย
        ├── ActionLog.tsx          # บันทึกเหตุการณ์การต่อสู้ (auto-scroll)
        ├── HowToPlayModal.tsx     # คู่มือวิธีเล่นสำหรับผู้เล่นใหม่
        └── GameOverModal.tsx      # สรุปสถิติหลังจบเกม + Rematch / เปลี่ยนฮีโร่
```

---

## การควบคุมพื้นฐาน (Controls)

- **ลงการ์ด / จัดตำแหน่ง:** คลิกหรือลากการ์ดจากมือลงช่องซ้าย-ขวาบนสนาม (สำหรับมินเนี่ยน Battlecry แบบเลือกเป้า สามารถลากลงสนามก่อนแล้วค่อยเลือกเป้า กด `Esc` หรือคลิกขวาเพื่อดีดกลับเข้ามือได้)
- **โจมตี / ใช้พลังฮีโร่:** คลิกหรือลากค้างจากมินเนี่ยนฝั่งเรา / ปุ่มพลังฮีโร่ ไปยังเป้าหมาย (สำหรับ **นักรบ** กดปุ่ม `ตั้งโล่ป้องกัน` เพื่อรับเกราะ +2 ทันที)
- **ยกเลิกการเล็งเป้า:** คลิกขวา หรือกดปุ่ม `Esc`
- **ดูรายละเอียดการ์ด:** นำเมาส์ไปวางบนการ์ดในมือ สนาม รายการเด็ค หรือป้าย `คู่ต่อสู้เล่นการ์ด`

---

## เอกสารเพิ่มเติม

- อ่าน [PROJECT.md](./PROJECT.md) สำหรับคู่มือสถาปัตยกรรม การแบ่งหน้าที่ในทีม และวิธีเพิ่มคลาส/การ์ด/คีย์เวิร์ดใหม่
- อ่าน [AGENT_RULES.md](./AGENT_RULES.md) สำหรับข้อกำหนดด้านสถาปัตยกรรมหลัก
