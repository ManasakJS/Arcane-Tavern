# Arcane Tavern v3 — Online PvP, Mobile Dual-Orientation & MTGA 3D Tactical CCG

เกมการ์ดสะสม 2D/3D-Tilted Tabletop ระบบต่อสู้ 5 สีสไตล์ Magic: The Gathering (MTG Arena Inspired) ที่พัฒนาด้วย React 18 + TypeScript + Framer Motion + HTML5 Canvas 2D VFX + Authoritative Node.js WebSocket Server โดยแยก **Pure Game Engine (`src/engine/`)** ออกจากทั้ง Client UI และ Server อย่างสมบูรณ์ รองรับทั้ง **แบทเทิลออนไลน์ (Online PvP)**, **เล่นกับบอท (Vs AI)** และ **เล่นบนมือถือ/แท็บเล็ตแบบ Dual-Orientation + PWA**

---

## ฟีเจอร์เด่นในเวอร์ชัน v3 (Online PvP + Mobile/Tablet + PWA)

- **โหมดแบทเทิลออนไลน์แบบ Server-Authoritative (`server/`, `src/net/onlineClient.ts`, `OnlineLobbyModal.tsx`):**
  - **Quick Match (จับคู่อัตโนมัติ) & Private Room (รหัสห้อง 6 หลัก):** สร้างห้องส่วนตัวคัดลอกรหัสส่งให้เพื่อน หรือกดค้นหาคู่ต่อสู้แบบเรียลไทม์ พร้อมแสดงจำนวนผู้เล่นออนไลน์/คิวสดจากเซิร์ฟเวอร์
  - **Fog-of-War (`server/projection.ts`):** เซิร์ฟเวอร์จำลองมุมมองเฉพาะฝั่งผู้เล่น (`player` ↔ `ai` seat mirroring) และซ่อนการ์ดบนมือ/กองจั่วของคู่ต่อสู้เป็น `HIDDEN_CARD_ID` (`'hidden_card'`) ป้องกันการดักดูข้อมูลฝั่งตรงข้าม
  - **Reconnect ภายใน 60 วินาที & Turn Timer บนเซิร์ฟเวอร์:** บันทึก Session Token ลง `sessionStorage` (`arcane_tavern_ws_session`) เพื่อต่อกลับเข้าแมตช์เดิมอัตโนมัติหากรีเฟรชหรือเน็ตหลุด พร้อมตัวนับถอยหลังเมื่อคู่ต่อสู้หลุด และปุ่ม **ขอรีแมตช์ (Rematch)** หลังจบเกม
  - **Repository Seam (`server/repositories/`):** แยกสัญญา `IPlayerRepository` / `IMatchRepository` (`InMemoryPlayerRepository`, `InMemoryMatchRepository`) รองรับการต่อยอดฐานข้อมูล PostgreSQL, Ranked MMR, PvE และระบบเปิดซองการ์ด (Card Packs) ในอนาคต
- **รองรับมือถือ & แท็บเล็ตเต็มรูปแบบ (Dual-Orientation + PWA):**
  - **Viewport Detection (`src/hooks/useViewportMode.ts`):** ปรับ UI อัตโนมัติตาม Portrait (`<768px`), Compact Landscape (มือถือแนวนอน `height <= 520px`), Tablet และ Desktop
  - **Tap-to-Inspect & Touch Gestures (`MobileCardSheet.tsx`, `HandFan.tsx`, `CardView.tsx`):** แตะการ์ดบนมือ/สนาม/Relic เพื่อดูข้อมูลและกดสั่งร่าย/โจมตี/บล็อก/ใช้สกิลได้ด้วยนิ้วเดียว หรือลากการ์ดจากมือขึ้นเหนือสนาม (`touch-action: none`) เพื่อวางช่อง 0–6 / เล็งเป้า พร้อม Tab สลับคลังการ์ด ↔ เด็คใน `DeckBuilderModal.tsx`
  - **PWA Ready (`public/manifest.json`, `public/icon.svg`, `index.html`):** รองรับ `viewport-fit=cover` และ Add to Home Screen แบบ `standalone`

---

## ฟีเจอร์หลักของระบบการเล่น v2/v3 (MTGA 3D Battlefield & 5-Color GDD)

- **30 Starting Life + ระบบเกราะ (Hero & Creature Armor):**
  - ฮีโร่เริ่มต้นที่ **30 Life** (`STARTING_HERO_HP = 30`) พร้อมค่าเกราะ (`armor`) ทั้งบนตัวฮีโร่และครีเจอร์ (`baseArmor` / `GAIN_ARMOR` / `X_GAIN_ARMOR` / Relic aura) เกราะจะดูดซับความเสียหายปกติก่อนหัก HP ยกเว้นความเสียหายแบบเจาะเกราะ (`piercing`: `Poison`, `Bleeding`, `Fatigue`)
- **5 สีมานา + Multi-Color Guilds & Color-Separated Mana Pools (`src/engine/mana.ts`, `src/data/colors.ts`):**
  - รองรับ 5 สีหลัก (`WHITE`, `BLUE`, `BLACK`, `RED`, `GREEN`) พร้อมการ์ดผสมสองสี (`MULTI`) และไร้สี (`COLORLESS`)
  - **คลังมานาแยกตามสี (`manaPool` / `maxManaPool`):** สูงสุดสีละ **40** (`MAX_MANA_PER_COLOR = 40`) ทุกต้นเทิร์นเข้าสู่ขั้น `MANA_PICK` เพื่อเลือกเพิ่ม Land สีที่ต้องการพร้อม **Turn-Bracket Scaling** (`+1` รอบ 1–9, `+2` รอบ 10–19, `+3` รอบ 20–29, `+4` รอบ 30+) และ **Auto-Tap อัจฉริยะ (`spendManaAutoTap`)**
- **สนามรบเชิงกลยุทธ์ 10 ช่อง (`src/engine/positioning.ts`):**
  - **7 ช่องครีเจอร์ (`MAX_CREATURE_SLOTS = 7`, index `0–6`):** รองรับตำแหน่ง **Flank** (`0` และ `6`), **Center** (`3`), และ **Adjacent Aura** (`slotIndex ± 1`)
  - **3 ช่อง Relic (`MAX_RELIC_SLOTS = 3`, `MAX_TOTAL_SLOTS = 10`):** โซนวางสิ่งประดิษฐ์ (`RELIC`) เพื่อส่งออร่าประจำสีและเปิดใช้สกิลกดใช้
- **สถานะชีวภาพ, Combat Wear, วัฏจักร Day/Night, Graveyard & Blue X-Mana (`src/engine/status.ts`):**
  - `Poison`, `Bleeding`, `Laceration`, White `Combat Wear`, วัฏจักร `Day / Night` (สลับทุก 2 รอบเต็ม), Black Graveyard Reanimate & Sacrifice, Blue `X`-Mana (`XCostPickerModal.tsx`)
- **การ์ด 82 ใบ, 10 เด็คมาตรฐาน 30 ใบ & Custom Multi-Color Deck Builder:**
  - `src/data/cards.json`: **82 นิยามการ์ด** (76 Collectible + 6 Non-collectible/Tokens)
  - `src/data/decks.json`: **10 เด็คสำเร็จรูปชุดละ 30 ใบ** (5 Mono + 5 Dual-Color Guilds) พร้อม **Custom Multi-Color Deck Builder** (`localStorage` คีย์ `arcane_tavern_custom_decks_v2`)

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, TypeScript, Vite, PWA Manifest (`public/manifest.json`) |
| Backend / Realtime | Node.js HTTP + `ws` WebSocket Server (`server/`), `esbuild` ESM Bundle |
| Styling & Icons | Tailwind CSS (3D Perspective + Responsive Mobile Layouts), Lucide React |
| Animations & VFX | Framer Motion, HTML5 Canvas 2D (60fps Particle Engine) |
| State, Storage & Audio | Zustand, `localStorage` / `sessionStorage`, Web Audio API (25 cues) |
| Testing | Vitest, jsdom, Testing Library |

---

## การติดตั้งและรันบนเครื่อง (Local Development)

- ต้องมี **Node.js 18+**

```bash
# 1. ติดตั้ง Dependencies
npm install

# 2. รัน Server WebSocket (http://localhost:3001 + ws://localhost:3001/ws)
npm run dev:server

# 3. รัน Vite Frontend Dev Server อีกเทอร์มินัล (http://localhost:5173/ พร้อม proxy /ws และ /api)
npm run dev
```

> หมายเหตุ: หากต้องการเล่นเฉพาะโหมดบอท (`Vs AI`) สามารถรันแค่ `npm run dev` ได้ทันที

### คำสั่ง Build, Run Production & Quality Gate

```bash
# ตรวจ TypeScript Typecheck (Client + Server)
npx tsc --noEmit
npx tsc -p tsconfig.server.json --noEmit

# รัน Automated Tests ทั้งหมด (Engine, Store, VFX, Server)
npm test -- --run

# Build ทั้ง Frontend (dist/) และ Backend (dist-server/index.mjs)
npm run build:all

# รัน Production Server (เสิร์ฟทั้ง dist/ และ WebSocket /ws บนพอร์ตเดียว)
npm run start
```

---

## การ Deploy ขึ้น Render (Node Web Service)

โปรเจกต์ปรับไฟล์ [render.yaml](./render.yaml) ให้รันเป็น **Node Web Service** เดียวที่ให้บริการทั้งหน้าเว็บ Static (`dist/`), Health Check (`/api/health`) และ WebSocket (`/ws`) บนพอร์ตเดียวกัน:

1. **แบบ Blueprint (แนะนำ):**
   - ไปที่ Render Dashboard → **New +** → **Blueprint** → เชื่อมต่อ Repository `ManasakJS/Arcane-Tavern`
   - Render จะอ่านค่าจาก `render.yaml` ให้อัตโนมัติ (`runtime: node`, `buildCommand: npm ci --include=dev && npm run build:all`, `startCommand: npm run start`, `NODE_ENV=production`)
2. **แบบสร้าง Web Service ด้วยตนเอง:**
   - **Environment / Runtime:** `Node`
   - **Build Command:** `npm ci --include=dev && npm run build:all`
   - **Start Command:** `npm run start`
   - **Health Check Path:** `/api/health`

---

## โครงสร้างโปรเจกต์ (Project Structure)

```text
Arcane-Tavern/
├── AGENT_RULES.md                 # กติกาพื้นฐานเดิมของโปรเจกต์
├── PROJECT.md                     # คู่มือสถาปัตยกรรม v3, Server Protocol, Mobile & การแบ่งงาน
├── README.md                      # เอกสารหลัก ฟีเจอร์ v3 การรัน Local และ Deploy
├── render.yaml                    # Render Blueprint สำหรับ Node Web Service (HTTP + WS)
├── tsconfig.json                  # TypeScript config สำหรับ Client (src/)
├── tsconfig.server.json           # TypeScript config สำหรับ Server (server/)
├── package.json
├── public/
│   ├── icon.svg                   # ไอคอน PWA
│   └── manifest.json              # Web App Manifest (standalone)
├── server/                        # Authoritative Node.js + ws Multiplayer Server
│   ├── index.ts                   # HTTP Static Server + /api/health + WebSocket /ws + Heartbeat
│   ├── protocol.ts                # ClientMessage / ServerMessage types & HIDDEN_CARD_ID
│   ├── projection.ts              # Seat mirroring & Fog-of-War redaction
│   ├── deckValidator.ts           # Server-side 30-card deck validation
│   ├── roomManager.ts             # Matchmaking queue, 6-char rooms, 60s reconnect, turn timers
│   ├── repositories/
│   │   ├── types.ts               # IPlayerRepository & IMatchRepository interfaces
│   │   └── inMemoryRepository.ts  # In-memory implementation (seam สำหรับ Postgres/Ranked/Packs)
│   └── __tests__/                 # projection.test.ts & roomManager.test.ts
└── src/
    ├── assets/mtga/               # Hybrid SVG assets 7 ไฟล์ + barrel export
    ├── data/                      # colors.ts, cards.json (82 ใบ), decks.json (10 เด็ค × 30 ใบ)
    ├── storage/customDecks.ts     # CRUD เด็คอิสระใน localStorage + validateCustomDeck
    ├── net/onlineClient.ts        # WebSocket client, 20s PING, backoff reconnect & sessionStorage
    ├── hooks/useViewportMode.ts   # Dual-orientation & touch viewport detector
    ├── engine/                    # 100% Pure TypeScript (ห้าม import React/DOM/ws/http)
    ├── vfx/                       # 60fps HTML5 Canvas 2D Particle Engine & Color-Strike VFX
    ├── store/                     # Zustand store (BOT + ONLINE modes, Event Queue, inspectedCard)
    ├── audio/sfx.ts               # Web Audio API synthesizer (25 cues)
    ├── App.tsx                    # Root shell, auto-reconnect on mount, pointer/touch handling
    ├── index.css                  # 3D Tilted Tabletop CSS & Day/Night mood overlays
    └── components/                # React + Framer Motion UI components
        ├── LobbyScreen.tsx        # Dual-mode CTA (Online PvP / Vs AI) + 10 เด็ค + Custom Decks
        ├── OnlineLobbyModal.tsx   # Quick Match, Private Room 6 หลัก, Live status & Display Name
        ├── MobileCardSheet.tsx    # Bottom/side action sheet สำหรับแตะดู/สั่งการการ์ดบนมือถือ
        ├── DeckBuilderModal.tsx   # จัดเด็ค 30 ใบ (Mobile 2-Tab + Desktop 2-Column)
        └── ...                    # GameBoard, Battlefield, HandFan, CardView, Modals, ฯลฯ
```

---

## การควบคุมพื้นฐาน (Controls)

- **เดสก์ท็อป (Desktop):**
  - ลากการ์ดจากมือลงช่องครีเจอร์ (`0–6`) หรือ Relic (`0–2`), คลิกการ์ดเพื่อเลือกเป้า / ค่า `X`, คลิกขวาหรือกด `Esc` เพื่อยกเลิก
- **มือถือ & แท็บเล็ต (Mobile & Tablet):**
  - **แตะการ์ด (`Tap-to-Inspect`):** แตะการ์ดบนมือ สนาม หรือ Relic เพื่อเปิด `MobileCardSheet` อ่านรายละเอียดและกดปุ่มดำเนินการ (`ร่ายการ์ด` / `โจมตี` / `บล็อก` / `ใช้สกิล`) หรือแตะการ์ดที่เลือกซ้ำ/ลากขึ้นจากมือเพื่อร่ายตรง

---

## เอกสารเพิ่มเติม

- อ่าน [PROJECT.md](./PROJECT.md) สำหรับคู่มือสถาปัตยกรรม v3 (Online WebSocket Protocol, Fog-of-War, Repository Seam, Dual-Orientation Mobile & QA)
- อ่าน [AGENT_RULES.md](./AGENT_RULES.md) สำหรับบริบทตั้งต้นของโปรเจกต์
