# Arcane Tavern v2 — MTGA 3D Tactical Collectible Card Game

เกมการ์ดสะสม 2D/3D-Tilted Tabletop ระบบต่อสู้ 5 สีสไตล์ Magic: The Gathering (MTG Arena Inspired) ที่พัฒนาด้วย React 18 + TypeScript + Framer Motion + HTML5 Canvas 2D VFX โดยแยก **Pure Game Engine (`src/engine/`)** ออกจาก UI อย่างสมบูรณ์ เพื่อให้ง่ายต่อการทดสอบ ต่อยอดระบบสี มานา คีย์เวิร์ด กลไกสนาม และร่วมกันพัฒนาเป็นทีม

---

## ฟีเจอร์เด่นในเวอร์ชัน v2 (MTGA 3D Tilted Battlefield & 5-Color GDD Expansion)

- **30 Starting Life + ระบบเกราะ (Hero & Creature Armor):**
  - ฮีโร่เริ่มต้นที่ **30 Life** (`STARTING_HERO_HP = 30`) พร้อมค่าเกราะ (`armor`) ทั้งบนตัวฮีโร่และครีเจอร์ (`baseArmor` / `GAIN_ARMOR` / `X_GAIN_ARMOR` / Relic aura) เกราะจะดูดซับความเสียหายปกติก่อนหัก HP ยกเว้นความเสียหายแบบเจาะเกราะ (`piercing`: `Poison`, `Bleeding`, `Fatigue`)
- **5 สีมานา + Multi-Color Guilds & Color-Separated Mana Pools (`src/engine/mana.ts`, `src/data/colors.ts`):**
  - รองรับ 5 สีหลัก (`WHITE`, `BLUE`, `BLACK`, `RED`, `GREEN`) พร้อมการ์ดผสมสองสี (`MULTI`) และไร้สี (`COLORLESS`)
  - **คลังมานาแยกตามสี (`manaPool` / `maxManaPool`):** สูงสุดสีละ **40** (`MAX_MANA_PER_COLOR = 40`) ทุกต้นเทิร์นเข้าสู่ขั้น `MANA_PICK` เพื่อเลือกเพิ่ม Land สีที่ต้องการพร้อม **Turn-Bracket Scaling**:
    - รอบที่ `1–9`: `+1` | รอบที่ `10–19`: `+2` | รอบที่ `20–29`: `+3` | รอบที่ `30+`: `+4` (คำนวณผ่าน `getTurnManaGain`)
  - **Auto-Tap อัจฉริยะ (`spendManaAutoTap`) & MTGA Land Stacks (`LandRow.tsx`):** จ่ายสีบังคับก่อนแล้วจึงเลือกแตะ Land ที่มีเหลือมากที่สุด (สงวนสีหลักของเด็คเมื่อเสมอกัน) แสดงผลเป็นกองการ์ด Land 5 สีที่หมุน Tap พร้อมตัวเลือก **`Auto-Pick สีหลัก`**
- **สนามรบเชิงกลยุทธ์ 10 ช่อง (`src/engine/positioning.ts`):**
  - **7 ช่องครีเจอร์ (`MAX_CREATURE_SLOTS = 7`, index `0–6`):** รองรับตำแหน่ง **Flank** (ช่องริมซ้าย/ขวา `0` และ `6`), **Center** (ช่องกลาง `3`), และ **Adjacent Aura** (บัฟให้ครีเจอร์ข้างเคียง `slotIndex ± 1`) สามารถลากวางหรือคลิกเลือกช่องลงได้อิสระ (`SLOT_PICK`)
  - **3 ช่อง Relic (`MAX_RELIC_SLOTS = 3`, `MAX_TOTAL_SLOTS = 10`):** โซนวางสิ่งประดิษฐ์ (`RELIC`) ใน `RelicZone.tsx` เพื่อส่งออร่าประจำสีและเปิดใช้สกิลกดใช้
- **สถานะชีวภาพ, Combat Wear, วัฏจักร Day/Night, Graveyard & Blue X-Mana (`src/engine/status.ts`):**
  - **Biological Statuses:** `Poison` (สร้างความเสียหายเจาะเกราะตอนจบเทิร์นของเจ้าตัว), `Bleeding` (สร้างความเสียหายเจาะเกราะทุกครั้งที่ประกาศบุกหรือบล็อก), และ `Laceration` (เพิ่มความเสียหายที่ได้รับ + ลดผลการฮีลตามจำนวนสแต็ก)
  - **White `Combat Wear`:** ครีเจอร์พลังโจมตี/พลังชีวิตสูงบางใบของสีขาวจะเสื่อมสลายค่าพลัง (`-0/-1`, `-1/-0`, `-1/-1`) หลังการโจมตีหรือป้องกัน
  - **วัฏจักร `Day / Night` (สลับทุก 2 รอบเต็ม):** สลับบรรยากาศสนามและปลดล็อกโบนัส `dayBonus` (Daybreak) / `nightBonus` (Nightfall) พร้อมการ์ดที่สั่งเปลี่ยนช่วงเวลาได้ทันที (`SET_TIME_OF_DAY`)
  - **Black Graveyard Reanimate & Sacrifice:** ติดตามการ์ดตกสุสานจริงใน `graveyard[]` เปิดดูได้ผ่าน `GraveyardModal.tsx` และปลุกชีพครีเจอร์กลับสู่สนามด้วย `REANIMATE_CREATURE` หรือสังเวยเพื่อผลพิเศษ (`SACRIFICE_FRIENDLY_FOR`)
  - **Blue `X`-Mana & Activated Abilities:** การ์ดและ Relic ที่มี `hasX` หรือ `activatedAbility` สามารถปรับค่า `X` ได้ผ่าน `XCostPickerModal.tsx` พร้อมพรีวิว Land ที่จะถูก Auto-Tap และผลลัพธ์แบบเรียลไทม์
- **การ์ด 82 ใบ, 10 เด็คมาตรฐาน 30 ใบ & Custom Multi-Color Deck Builder:**
  - `src/data/cards.json`: **82 นิยามการ์ด** (76 Collectible + 6 Non-collectible/Tokens ได้แก่ `the_coin`, `squire_token`, `wolf_pup_token`, `skeleton_token`, `ember_spark_token`, `obsidian_titan`) แยกตามสี `WHITE` 14, `BLUE` 13, `BLACK` 14, `RED` 14, `GREEN` 14, `MULTI` 5, `COLORLESS` 8 และแยกตามประเภท `CREATURE` 55, `INSTANT` 10, `SORCERY` 10, `RELIC` 7
  - `src/data/decks.json`: **10 เด็คสำเร็จรูปชุดละ 30 ใบ** (`DECK_SIZE = 30`) — 5 เด็คสีเดี่ยว (`white_deck`, `blue_deck`, `black_deck`, `red_deck`, `green_deck`) และ 5 เด็คกิลด์สองสี (`wu_aegis`, `ub_abyss`, `br_bloodflame`, `rg_wildfire`, `gw_sunfang`) พร้อมการ์ด `LEGENDARY` ประจำสีและกิลด์รวม 10 ใบ
  - **Custom Multi-Color Deck Builder (`DeckBuilderModal.tsx`, `src/storage/customDecks.ts`):** จัดเด็ค 30 ใบผสมสีอิสระ (ซ้ำได้สูงสุด 2 ใบ, `LEGENDARY` สูงสุด 1 ใบ) กราฟ Mana Curve, สัดส่วนสี, โหลด Preset เป็นต้นแบบ และบันทึกลง `localStorage` (`arcane_tavern_custom_decks_v2`)
- **MTGA 3D Tilted Tabletop UI, Hybrid SVG Assets & 60fps VFX:**
  - กระดานเอียง 3 มิติ (`perspective: 1350px` + `rotateX(13deg)` ใน `src/index.css`) ปูด้วยลายหินแกะสลักและเอฟเฟกต์แสง Day/Night
  - **Hybrid SVG Assets (`src/assets/mtga/`):** 7 SVG ศิลป์แบบเลเยอร์ (`arena-stone-bg.svg`, `card-back.svg`, `land-plains.svg`, `land-island.svg`, `land-swamp.svg`, `land-mountain.svg`, `land-forest.svg`) ร่วมกับภาพการ์ด SVG เฉพาะตัวครบทั้ง 44 `art.emblem` ใน `CardArtSvg.tsx`
  - **MTGA HUD & Audio/VFX:** เหรียญฮีโร่ทรงกลม + แถบ `Turn-Phase Pips` 6 ขั้น (`Mana → M1 → Atk → Blk → Tricks → M2`) + ระบบ **Emotes** (`HeroPortrait.tsx`), กองไลบรารี/สุสาน (`DeckGraveyardPile.tsx`), เสียงสังเคราะห์ Web Audio API **25 คิวเสียง** (`src/audio/sfx.ts`), และระบบ VFX 60fps (`COLOR_STRIKE` รองรับ `MULTI`, `ARMOR_SHIELD`, `STATUS_PROC`, `REANIMATE_RISE`, `DAY_NIGHT_SHIFT`, `LAND_TAP_SHIMMER`)

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, TypeScript, Vite |
| Styling & Icons | Tailwind CSS (3D Perspective + CSS Gradients), Lucide React |
| Animations & VFX | Framer Motion, HTML5 Canvas 2D (60fps Particle Engine) |
| State, Storage & Audio | Zustand, Browser `localStorage` (`customDecks`), Web Audio API |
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

# รัน Automated Tests ทั้งหมด (14 suites / 73 tests ใน src/engine, src/store, src/vfx)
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
├── PROJECT.md                     # คู่มือสถาปัตยกรรม v2 และการแบ่งงานสำหรับทีม
├── README.md                      # เอกสารเริ่มต้น ฟีเจอร์ v2 และการ Deploy
├── render.yaml                    # Render Blueprint สำหรับ Static Site
├── package.json
└── src/
    ├── assets/
    │   └── mtga/                  # Hybrid SVG assets 7 ไฟล์ + barrel export (index.ts)
    │       ├── arena-stone-bg.svg
    │       ├── card-back.svg
    │       ├── land-plains.svg / land-island.svg / land-swamp.svg / land-mountain.svg / land-forest.svg
    │       └── index.ts
    ├── data/
    │   ├── colors.ts              # 5 สีมานา, LAND_INFO (Plains..Forest) & GUILD_PAIRS (5 กิลด์)
    │   ├── cards.json             # นิยามการ์ด 82 ใบ (76 Collectible + 6 Non-collectible/Tokens)
    │   └── decks.json             # 10 เด็คมาตรฐานชุดละ 30 ใบ (5 Mono + 5 Dual-Color Guilds)
    ├── storage/
    │   └── customDecks.ts         # CRUD เด็คอิสระใน localStorage + validateCustomDeck (30 ใบ)
    ├── engine/                    # 100% Pure TypeScript (13 non-test modules; ห้าม import React/DOM/Zustand/VFX)
    │   ├── types.ts               # Core v2 types & constants (30 HP, 40 mana/color, 7+3 slots, 30-card deck)
    │   ├── events.ts              # GameEvent union (35 events) สำหรับ Event Queue
    │   ├── rng.ts                 # Mulberry32 deterministic PRNG
    │   ├── cardRegistry.ts        # Loader & helper สำหรับ cards.json / decks.json
    │   ├── mana.ts                # Turn-bracket mana scaling, CanAfford/MaxX, Auto-Tap & turn-start untap
    │   ├── status.ts              # Armor + Laceration damage/heal, Bleeding, Poison, Combat Wear, Day/Night
    │   ├── positioning.ts         # 7-slot creature lanes (Flank/Center/Adjacent), 3 relic slots & effective stats
    │   ├── validation.ts          # Target, Ability, X-Cost, Flying/Reach, Tap/Summoning Sickness, Board/Relic Cap
    │   ├── effects.ts             # Effect resolution (28 variants), Death sweep, Graveyard, Relics, Turn start
    │   ├── combat.ts              # MTG 5-step combat, Bleeding triggers, First Strike/Regular, Combat Wear
    │   ├── reducer.ts             # createMatch & dispatchAction (รวม Day/Night 2-round auto-flip)
    │   ├── ai.ts                  # MTG v2 Heuristic AI (Smart Mana Pick, Lane Positioning, X/Relics, Guilds)
    │   ├── index.ts               # Barrel exports
    │   └── __tests__/             # 9 Engine test suites (49 tests)
    ├── vfx/                       # 60fps HTML5 Canvas 2D Particle Engine & Color-Strike VFX
    │   ├── types.ts               # VfxElement & VfxCommand union (COLOR_STRIKE, ARMOR_SHIELD, STATUS_PROC, ฯลฯ)
    │   ├── domCoords.ts           # Screen-space DOM coordinate lookup (Cards, Heroes, Slots, Relics, Lands)
    │   ├── vfxBus.ts              # Event bus & card-to-element VFX resolver
    │   ├── particleEngine.ts      # 60fps Canvas 2D renderer, Day/Night ambient motes & sprite preloader
    │   ├── colorCombat.ts         # Color-specific strike visuals & lunge motion (5 สี + COLORLESS + MULTI)
    │   ├── flameSparks.ts         # Procedural ember/flame sparks & impact glow
    │   ├── strikeParticles.ts     # Procedural strike motes แยกฟิสิกส์ตาม CardColor (รวม MULTI)
    │   ├── *.webp                 # Sprite & effect textures (color-strikes, sharp-claws, flame-bolt, flame-ring)
    │   ├── index.ts               # Barrel exports
    │   └── __tests__/             # 4 VFX test suites (18 tests)
    ├── store/
    │   ├── useGameStore.ts        # Zustand store, Event Queue, Slot/Ability/X-Picker, Emotes, Graveyard, Custom Decks
    │   └── __tests__/             # 1 Store test suite (store.test.ts — 6 tests)
    ├── audio/
    │   └── sfx.ts                 # Procedural Web Audio API synthesizer (25 cues)
    ├── App.tsx                    # Root shell, pointer tracking (CARD_TARGET / SLOT_PICK / ABILITY_TARGET / BLOCK_TARGET)
    ├── index.css                  # 3D Tilted Tabletop CSS, Day/Night mood overlays, faceted MTGA buttons
    └── components/                # React + Framer Motion UI components (26 files)
        ├── LobbyScreen.tsx        # เลือก 10 เด็คมาตรฐาน + Custom Decks + AI Difficulty + เปิด Deck Builder
        ├── DeckBuilderModal.tsx   # หน้าจัดเด็ค 30 ใบหลายสี (Filter, Mana Curve, Copy caps, Preset template, localStorage)
        ├── HeroSelectModal.tsx    # Modal เลือกเด็คผู้เล่นและ AI หลังจบเกม + Auto-Pick Mana
        ├── MulliganModal.tsx      # หน้าเปลี่ยนการ์ดต้นเกม (3/4 ใบ + the_coin)
        ├── GameBoard.tsx          # กระดาน 3 มิติ, HUD กลางวัน/กลางคืน, Hover stats, ปุ่ม Phase & Controls
        ├── Battlefield.tsx        # กระดาน 7 ช่อง (Flank/Center/Adjacent aura) + Slot Pick + Drag Drop
        ├── LandRow.tsx            # แถวกอง Land 5 สีแบบ MTGA + ตัวเลือก MANA_PICK (+1..+4) & Auto-Pick
        ├── RelicZone.tsx          # โซน Relic 3 ช่อง + สกิลกดใช้ + SLOT_PICK
        ├── DeckGraveyardPile.tsx  # กองไลบรารี (`card-back.svg`) และกองสุสานที่คลิกเปิดดูได้
        ├── GraveyardModal.tsx     # Modal ตรวจสอบการ์ดทั้งหมดในสุสานของแต่ละฝั่ง
        ├── XCostPickerModal.tsx   # Modal เลือกค่า X พร้อมพรีวิว Land Auto-Tap และผลลัพธ์
        ├── HeroPortrait.tsx       # เหรียญฮีโร่ทรงกลม + Life 30/Armor/Status + 6-Step Phase Pips + Emotes
        ├── HeroAvatarSvg.tsx      # Illustrated SVG Emblems ประจำสีมานา
        ├── HandFan.tsx            # มือการ์ดพัดโค้ง + Drag ลงช่องสนาม 0–6 / Relic 0–2 + OpponentHandBar
        ├── CardView.tsx           # เฟรมการ์ด 2D (Multi-Color Mana Pips, Split MULTI, Relic) & BoardMinionToken
        ├── CardArtSvg.tsx         # Procedural SVG illustration ครบทั้ง 44 emblems
        ├── ManaTray.tsx           # ตัวนับคลังมานา 5 สี + ค่ารวม & Fatigue badge
        ├── CombatLinksOverlay.tsx # SVG Overlay เชื่อมผู้บุก–ตัวบล็อกบนสนาม 7 ช่อง
        ├── TargetingArrow.tsx     # ลูกศร SVG Bezier สำหรับเล็งเป้า สกิล และจับคู่บล็อก
        ├── VfxCanvas.tsx          # Full-screen Canvas overlay + ResizeObserver
        ├── FloatingEffects.tsx    # Turn Banner, Card Burn alert & Floating Damage/Heal/Armor badges
        ├── TurnRope.tsx           # เชือกไหม้ 15 วินาทีสุดท้าย
        ├── ActionLog.tsx          # บันทึกเหตุการณ์การต่อสู้
        ├── OpponentCardReveal.tsx # แสดงภาพการ์ดที่ AI เพิ่งเล่น
        ├── HowToPlayModal.tsx     # คู่มือวิธีเล่น v2 (30 Life, Armor, 5-Color Mana, 7+3 Slots, Statuses, Day/Night, X)
        └── GameOverModal.tsx      # สรุปสถิติหลังจบเกม + Rematch / เปลี่ยนเด็ค
```

---

## การควบคุมพื้นฐาน (Controls)

- **ขั้นเลือกมานา (`MANA_PICK`):** กดเลือกสี Land 1 ใน 5 สีที่แถว `LandRow` เพื่อเพิ่มมานาถาวร (`+1` ถึง `+4` ตามรอบ) หรือเปิดสวิตช์ `Auto-Pick สีหลัก` เพื่อเลือกสีอัตโนมัติ
- **ลงการ์ด / จัดตำแหน่ง 10 ช่อง:** ลากการ์ดครีเจอร์หรือ Relic จากมือไปวางยังช่องที่ต้องการโดยตรง (`0–6` สำหรับครีเจอร์ หรือ `0–2` สำหรับ Relic) หรือคลิกการ์ดเพื่อเข้าโหมดเลือกช่อง (`SLOT_PICK`) และเลือกเป้า (`CARD_TARGET`)
- **ใช้ค่า `X` และสกิล (`ACTIVATE_ABILITY`):** การ์ดที่มี `X` จะเปิด `XCostPickerModal` เพื่อปรับค่า `X`; ครีเจอร์หรือ Relic ที่มีสกิลกดใช้จะมีปุ่ม **`ใช้สกิล`** หรือกรอบแสงเรืองรองให้กดใช้งานได้ระหว่าง Main Phase
- **ขั้นต่อสู้ (`DECLARE_ATTACKERS` / `DECLARE_BLOCKERS` / `COMBAT_TRICKS`):** คลิกเลือกผู้บุก (ระวังสถานะ `Bleeding` และ `Combat Wear`), จับคู่ตัวบล็อก (รองรับ Multi-Block), และร่าย `INSTANT` ในช่วง `COMBAT_TRICKS`
- **ยกเลิก / ตรวจสุสาน:** กด `Esc` หรือคลิกขวาเพื่อยกเลิกการเล็งเป้า/เลือกช่อง; คลิกที่กองสุสานข้างสนามเพื่อเปิด `GraveyardModal`

---

## เอกสารเพิ่มเติม

- อ่าน [PROJECT.md](./PROJECT.md) สำหรับคู่มือสถาปัตยกรรม v2 กฎเอนจิน การแบ่งหน้าที่ในทีม และวิธีต่อยอด
- อ่าน [AGENT_RULES.md](./AGENT_RULES.md) สำหรับบริบทตั้งต้นของโปรเจกต์
