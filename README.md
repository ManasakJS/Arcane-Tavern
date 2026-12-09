# Arcane Tavern — 3D Tactical CCG (7 Colors, Online PvP & GLOJO Expansion)

เกมการ์ดสะสมเชิงกลยุทธ์แบบ 3D Tabletop (MTG Arena Inspired) พัฒนาด้วย **React 18 + TypeScript + Three.js (`@react-three/fiber`) + Framer Motion + HTML5 Canvas 2D VFX + Authoritative Node.js WebSocket Server** โดยแยก **Pure Game Engine (`src/engine/`)** ออกจาก Client UI และ Server อย่างสมบูรณ์ รองรับทั้ง **Online PvP**, **เล่นกับบอท (`Vs AI`)**, **โหมดฝึกสอน (Guided Tutorial)**, **ภาษาไทย/อังกฤษ (`TH`/`EN`)** และ **มือถือ/แท็บเล็ตแบบ Dual-Orientation + PWA**

---

## ฟีเจอร์เด่นของระบบปัจจุบัน

- **ระบบ 7 สีมานา & 7 ทรัพยากรสุสาน (`src/data/colors.ts`, `src/engine/mana.ts`):**
  - **7 สีหลัก:** `YELLOW` (เหลือง), `WHITE` (ขาว), `BLUE` (ฟ้า), `BLACK` (ดำ), `RED` (แดง), `GREEN` (เขียว) และ `GRAY` (เทา — กาลเวลา/Phasing/Echoes) พร้อมการ์ดผสมสองสี (`MULTI`) และไร้สี (`COLORLESS`)
  - **7 Graveyard Resources:** เมื่อครีเจอร์ตกสุสานจะสะสมทรัพยากรตามสี (`scrap`, `light`, `water_drop`, `corpse`, `flame`, `fertilizer`, `time`) เพื่อกดใช้สกิลเฉพาะทางจาก `GraveyardResourceBar` (เช่น เพิ่ม Armor, ฟื้นฟู HP, จั่วการ์ด, บัพ ATK/HP, หรือต่อเวลา Chess Clock +10s)
  - **คลังมานาแยกตามสี:** สูงสุดสีละ **40** (`MAX_MANA_PER_COLOR = 40`), Turn-Bracket Scaling (`+1` รอบ 1–9, `+2` รอบ 10–19, `+3` รอบ 20–29, `+4` รอบ 30+) และ Auto-Tap อัจฉริยะ (`spendManaAutoTap`)
- **สนามรบ 3D (Three.js / React Three Fiber) & ระบบ Field Biome (`src/components/arena3d/`):**
  - กระดาน 3D เต็มรูปแบบ (**26 ไฟล์** ใน `src/components/arena3d/`) พร้อมแสงเงาวัฏจักร **Day / Night** (`SunMoonDial`), คุณภาพ `high`/`medium`/`low`, การจัดการ WebGL context loss และ 8 Field Biomes (`STONE`, `OCEAN`, `VOLCANO`, `FOREST`, `CITADEL`, `SANCTUARY`, `NECROPOLIS`, `CHRONOS`)
  - **สนามรบ 8 ช่อง/ฝั่ง:** **7 ช่องครีเจอร์** (`MAX_CREATURE_SLOTS = 7`, index `0–6` รองรับ Flank/Center/Adjacent Aura) + **1 ช่อง Field** (`MAX_FIELD_SLOTS = 1`)
- **การ์ด 320 นิยาม (306 Collectible), 16 เด็คมาตรฐาน & GLOJO Expansion:**
  - `src/data/cards.json`: **121 ใบ** (116 Collectible + 5 Tokens)
  - `src/data/glojo-cards.json`: **199 ใบ** (190 Collectible + 9 Tokens/Support) + **138 dynamic `glo-echo-*` tokens** ที่สร้างใน `src/engine/cardRegistry.ts` (อ่านรายละเอียดที่ [docs/glojo-release-notes.md](./docs/glojo-release-notes.md))
  - **16 เด็คสำเร็จรูป × 30 ใบ** (`src/data/decks.json`: 7 Mono + `gray_chrono_deck` + 8 Dual-Color Guilds) + **Custom Deck Builder** (`arcane_tavern_custom_decks_v3`, จำกัด copy ตามความหายาก `COMMON 4 / RARE 3 / EPIC 2 / LEGENDARY 1`)
  - **338 ภาพประกอบ `.webp`** (`src/components/card-art/`) พร้อม **Painted Rarity Frames** (`COMMON` / `RARE` / `EPIC` / `LEGENDARY`)
- **Chess Clock, Action Log, Guided Tutorial & TH/EN i18n:**
  - **Chess Clock (`ChessClockBar.tsx`):** นาฬิการวมฝั่งละ 15 นาที (`900_000 ms`) และ Turn Guideline 90 วินาที (`90_000 ms`) พร้อมขยายเวลาด้วย Graveyard Time Resource
  - **Action Log (`ActionLog.tsx`):** บันทึกเหตุการณ์สำคัญของแมตช์แบบอ่านง่าย
  - **Guided Tutorial (`src/tutorial/`):** โหมดฝึกสอนแบบโต้ตอบทีละขั้นผ่านกฎจริงของ Engine
  - **i18n (`src/i18n/`):** รองรับการสลับภาษา **TH / EN** ทั้งเมนูและคำอธิบาย/แจ้งเตือนการเล็งเป้า
- **โหมดแบทเทิลออนไลน์ Server-Authoritative (`server/`, `src/net/onlineClient.ts`):**
  - **Quick Match & Private Room (รหัส 6 หลัก)** พร้อมแสดงสถานะผู้เล่นออนไลน์สด
  - **Fog-of-War (`server/projection.ts`):** Mirror ที่นั่ง `player` ↔ `ai` และซ่อนการ์ดคู่ต่อสู้เป็น `HIDDEN_CARD_ID` (`'hidden_card'`)
  - **60s Reconnect, Turn Timers & Rematch:** เก็บ Session Token ใน `sessionStorage` (`arcane_tavern_ws_session`) เพื่อกลับเข้าแมตช์อัตโนมัติ
- **Mobile Dual-Orientation & PWA (`src/hooks/useViewportMode.ts`, `MobileCardSheet.tsx`, `public/manifest.json`):**
  - ปรับเลย์เอาต์อัตโนมัติสำหรับ Desktop, Tablet, Mobile Portrait และ Compact Landscape พร้อม `MobileCardSheet` และ Touch Drag-to-Play

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend & UI | React 18, TypeScript, Vite, Tailwind CSS, Lucide React, PWA Manifest |
| 3D Arena | Three.js (`three`), React Three Fiber (`@react-three/fiber`), `@react-three/drei` |
| Animations & VFX | Framer Motion, HTML5 Canvas 2D Particle Engine (`src/vfx/`) |
| Backend / Realtime | Node.js HTTP + `ws` WebSocket Server (`server/`), `esbuild` ESM Bundle |
| State, Storage & Audio | Zustand, `localStorage` / `sessionStorage`, Web Audio API (30 cues) |
| Testing | Vitest, jsdom, Testing Library (`src/test/setup.ts` polyfill) |

---

## การติดตั้งและรันบนเครื่อง (Local Development)

- ต้องมี **Node.js 18+** (บน Windows PowerShell ใช้ `npm.cmd` และ `npx.cmd`)

```powershell
# 1. ติดตั้ง Dependencies
npm.cmd install

# 2. รัน Server WebSocket (http://localhost:3001 + ws://localhost:3001/ws)
npm.cmd run dev:server

# 3. รัน Vite Frontend Dev Server อีกเทอร์มินัล (http://localhost:5173/ พร้อม proxy /ws และ /api)
npm.cmd run dev
```

> หมายเหตุ: หากเล่นเฉพาะโหมดบอท (`Vs AI`) หรือโหมดฝึกสอน (`Tutorial`) สามารถรันเพียง `npm.cmd run dev` ได้ทันที

### คำสั่ง Build, Run Production & Quality Gate

```powershell
# ตรวจ TypeScript Typecheck (Client + Pure Engine/Server)
npx.cmd tsc --noEmit
npx.cmd tsc -p tsconfig.server.json --noEmit

# รัน Automated Tests ทั้งหมด (57 ไฟล์ / 511 เคส)
npm.cmd test -- --run

# Build ทั้ง Frontend (dist/) และ Backend (dist-server/index.mjs)
npm.cmd run build:all

# รัน Production Server (เสิร์ฟทั้ง dist/ และ WebSocket /ws บนพอร์ตเดียว)
npm.cmd run start
```

---

## การ Deploy ขึ้น Render (Node Web Service)

โปรเจกต์ใช้ [render.yaml](./render.yaml) รันเป็น **Node Web Service** เดียวสำหรับ Static SPA (`dist/`), Health Check (`/api/health`) และ WebSocket (`/ws`):

1. **แบบ Blueprint:** เชื่อมต่อ Repository ที่ Render Dashboard → **New +** → **Blueprint** (`buildCommand: npm ci --include=dev && npm run build:all`, `startCommand: npm run start`, `NODE_ENV=production`)
2. **แบบ Manual Web Service:** Runtime `Node`, Health Check Path `/api/health`

---

## โครงสร้างโปรเจกต์ (Project Structure)

```text
Arcane-Tavern/
├── GEMINI.md                      # Project-level rules & Quality Gate สำหรับ AI Agent
├── PROGRESS.md                    # Living Context: สถานะปัจจุบัน, File Index, Audit Log & Backlog
├── PROJECT.md                     # คู่มือสถาปัตยกรรม, Protocol, Team Map & Roadmap
├── AGENT_RULES.md                 # เอกสารอ้างอิงประวัติ Phase 1 MVP (redirects to GEMINI/PROGRESS)
├── README.md                      # เอกสารหลักของโปรเจกต์
├── render.yaml                    # Render Blueprint (HTTP + WebSocket)
├── tsconfig.json                  # TypeScript config สำหรับ Client (src/)
├── tsconfig.server.json           # TypeScript config สำหรับ Server + Pure src/engine/ (exclude tests)
├── vitest.config.ts               # Vitest config (jsdom + src/test/setup.ts)
├── docs/                          # เอกสารกลไก GLOJO Expansion 5 ไฟล์ (รวม glojo-release-notes.md)
├── public/                        # PWA icon.svg, manifest.json, atmosphere fx
├── server/                        # Authoritative Node.js + ws Multiplayer Server
│   ├── index.ts                   # Static SPA server + /api/health + /ws + Heartbeat
│   ├── protocol.ts                # ClientMessage / ServerMessage & HIDDEN_CARD_ID
│   ├── projection.ts              # Seat mirroring & Fog-of-War redaction
│   ├── deckValidator.ts           # Server-side 30-card deck validation
│   ├── roomManager.ts             # Matchmaking, 6-char rooms, 60s reconnect, turn timers
│   ├── repositories/              # IPlayerRepository / IMatchRepository (InMemory seam)
│   └── __tests__/                 # projection.test.ts & roomManager.test.ts
└── src/
    ├── assets/                    # Hybrid MTGA SVGs, Tavern backdrops, match-end & tree art
    ├── data/                      # colors.ts, cards.json (121), glojo-cards.json (199), decks.json (16)
    ├── engine/                    # 100% Pure TypeScript (ห้าม import React/DOM/Store/VFX/ws)
    ├── glojo/                     # GLOJO source data, review helper & GlojoReview UI
    ├── tutorial/                  # Guided interactive match tutorial (guidedMatch.ts, TutorialScreen.tsx)
    ├── i18n/                      # Locale.tsx (TH/EN), menu/card EN dictionaries & dynamic validator i18n
    ├── net/onlineClient.ts        # WebSocket client, 20s PING, backoff reconnect & sessionStorage
    ├── storage/customDecks.ts     # CRUD เด็คอิสระใน localStorage + validateCustomDeck
    ├── hooks/useViewportMode.ts   # Dual-orientation & touch viewport detector
    ├── store/useGameStore.ts      # Zustand store (BOT + ONLINE modes, Event Queue, Chess Clock)
    ├── vfx/                       # HTML5 Canvas 2D Particle Engine & Color-Strike VFX
    ├── audio/sfx.ts               # Web Audio API synthesizer (30 cues)
    ├── test/setup.ts              # In-memory localStorage polyfill สำหรับ Node 26 / Vitest
    ├── App.tsx                    # Root shell, auto-reconnect, pointer/targeting cancellation
    └── components/                # React + Framer Motion UI & Three.js 3D Arena
        ├── arena3d/               # 26 ไฟล์ Three.js/R3F (Arena3DCanvas, FieldBiomeTerrain3D, DayNightLighting3D, ฯลฯ)
        ├── card-art/              # 338 ภาพประกอบการ์ด (.webp)
        └── ...                    # GameBoard, Battlefield, HandFan, CardView, ChessClockBar, ActionLog, Modals
```

---

## การควบคุมพื้นฐาน (Controls)

- **เดสก์ท็อป (Desktop):** ลากการ์ดจากมือลงช่องครีเจอร์ (`0–6`) หรือช่อง `Field`, คลิกเลือกเป้าหมาย / ค่า `X` / Graveyard Resource, คลิกขวาหรือกด `Esc` เพื่อยกเลิกการเล็งเป้า
- **มือถือ & แท็บเล็ต (Mobile & Tablet):** แตะการ์ด (`Tap-to-Inspect`) เพื่อเปิด `MobileCardSheet` อ่านกฎและกดสั่งร่าย/โจมตี/บล็อก/ใช้สกิล หรือลากการ์ดขึ้นจากมือเพื่อร่ายตรง

---

## เอกสารเพิ่มเติม

- [PROGRESS.md](./PROGRESS.md) — สถานะล่าสุด, Module Index, Bug Audit Log และ Open Notes
- [PROJECT.md](./PROJECT.md) — สถาปัตยกรรมเชิงลึก, Team Ownership Map และแนวทางต่อยอด
- [GEMINI.md](./GEMINI.md) — กฎการทำงานของ AI Agent และ Quality Gate ประจำโปรเจกต์
- [docs/glojo-release-notes.md](./docs/glojo-release-notes.md) — รายละเอียดการ์ดชุดเสริม GLOJO และกติกาเสริม ([AGENT_RULES.md](./AGENT_RULES.md) เป็นบันทึกประวัติ Phase 1)
