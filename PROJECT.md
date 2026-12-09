# PROJECT.md — Architecture & Team Collaboration Guide

เอกสารนี้รวบรวมโครงสร้างสถาปัตยกรรม กติกาการแยกส่วนโค้ด กลไกของ **Arcane Tavern (7-Color Engine + Three.js 3D Arena + Authoritative Online PvP + GLOJO Expansion + Dual-Orientation Mobile/PWA)** แนวทางแบ่งงานในทีม และคู่มือการต่อยอดสำหรับผู้พัฒนาทุกคน (ดูสถานะล่าสุดแบบสั้นได้ที่ [PROGRESS.md](./PROGRESS.md))

---

## 1. ภาพรวมสถาปัตยกรรม (Core Architecture)

โปรเจกต์ยึดหลัก **Strict Separation of Concerns** โดยให้ **Pure Game Engine (`src/engine/`)** เป็นศูนย์กลางกฎเกมร่วมกันทั้งฝั่ง Client (`BOT` / `Tutorial`) และฝั่ง Server (`ONLINE` PvP):

```mermaid
flowchart TD
    UI["React UI + Dual-Orientation Mobile/PWA (src/components/, src/hooks/)"]
    Arena3D["Three.js / R3F 3D Arena & Biomes (src/components/arena3d/)"]
    Tut["Guided Tutorial (src/tutorial/)"]
    I18n["TH/EN i18n & Dynamic Validator Translation (src/i18n/)"]
    VFX["Canvas 2D Particle & Color-Strike Engine (src/vfx/)"]
    Store["Zustand Store & Event Queue Animator (src/store/useGameStore.ts)"]
    Net["OnlineClient WebSocket (src/net/onlineClient.ts)"]
    Server["Authoritative Node + ws Server (server/index.ts, roomManager.ts)"]
    Proj["Seat Mirroring & Fog-of-War (server/projection.ts)"]
    Repo["Repository Seam (server/repositories/)"]
    Engine["Pure TS Game Engine (src/engine/)"]
    AI["Heuristic AI (src/engine/ai.ts)"]
    Data["Data-Driven Colors, Cards, GLOJO & Decks (src/data/, src/glojo/)"]

    UI --> Arena3D
    UI --> I18n
    UI -->|"User Intent / Touch Sheet"| Store
    Tut -->|"Step-by-Step Rules"| Engine
    Store -->|"BOT Mode: dispatchAction"| Engine
    Store -->|"BOT Mode: AI Turn"| AI
    AI --> Engine
    Store <-->|"ONLINE Mode: ClientMessage / ServerMessage"| Net
    Net <-->|"ws:// or wss:// /ws"| Server
    Server -->|"Authoritative dispatchAction"| Engine
    Server -->|"Redacts opponent hand/deck"| Proj
    Server -->|"Saves player/match stats"| Repo
    Engine -->|"Reads Definitions"| Data
    Store -->|"Emits VfxCommands"| VFX
```

### กฎเหล็กของสถาปัตยกรรม
1. **Pure Game Engine (`src/engine/` & `src/data/colors.ts`):**
   - ห้าม `import` `react`, `react-dom`, `framer-motion`, `zustand`, `vfx`, `ws`, `node:http`, `src/storage/` หรืออ้างอิง DOM (`window`, `document`, `localStorage`) เด็ดขาด
   - กฎนี้ถูกบังคับตรวจด้วย [tsconfig.server.json](./tsconfig.server.json) ซึ่งคอมไพล์ `server/**/*.ts` และ production `src/engine/**/*.ts` (`exclude: ["src/engine/__tests__/**"]`)
   - ทุก Transition เป็น Pure Function และ Deterministic ผ่าน `rngState` (Mulberry32) ที่เก็บไว้ใน `GameState` เพื่อให้รันได้ทั้งใน Browser และ Node.js Server
2. **Authoritative Multiplayer Server & Fog-of-War (`server/`):**
   - **`server/index.ts`:** เสิร์ฟ Static SPA (`dist/`), `/api/health` และ WebSocket `/ws` บน HTTP Server เดียวกัน พร้อม Heartbeat และ Path-Traversal Guard
   - **`server/protocol.ts`:** กำหนด `ClientMessage` / `ServerMessage` และ `HIDDEN_CARD_ID = 'hidden_card'`
   - **`server/projection.ts`:** แปลงมุมมอง `GameState` และ `GameEvent[]` (`projectStateForSeat`, `projectEventsForSeat`, `remapActionFromClient`) ให้ผู้รับเป็น `'player'` เสมอ และแทนที่ `cardId` บนมือ/กองจั่วของคู่ต่อสู้ด้วย `HIDDEN_CARD_ID`
   - **`server/roomManager.ts`:** จัดการคิว Quick Match, ห้องส่วนตัวรหัส 6 หลัก, 60s Reconnect Grace Timer, Server Turn Timer, Rate-limit Emotes และ Rematch
   - **`server/deckValidator.ts`:** ตรวจสอบความถูกต้องของเด็ค 30 ใบและ copy caps (`COMMON 4 / RARE 3 / EPIC 2 / LEGENDARY 1`) บนเซิร์ฟเวอร์เสมอ
   - **`server/repositories/`:** `IPlayerRepository` และ `IMatchRepository` (`InMemoryPlayerRepository`, `InMemoryMatchRepository`) เป็น Seam สำหรับต่อ PostgreSQL, Ranked MMR และ Card Packs
3. **Client Net, Store & Test Environment (`src/net/`, `src/store/`, `src/test/`):**
   - **`onlineClient.ts`:** ส่ง `PING` ทุก 20 วินาที, Exponential Backoff Reconnect สูงสุด 10 ครั้ง และส่ง `RECONNECT` อัตโนมัติจาก `sessionStorage` (`arcane_tavern_ws_session`)
   - **`useGameStore.ts`:** รองรับ `gameMode: 'BOT' | 'ONLINE'`, เชื่อม Event Queue (รวมถึงการ chain 0-event ONLINE updates อย่างปลอดภัย), Chess Clock และล็อก `activeAiSessionId` กัน AI loop ซ้อน
   - **`src/test/setup.ts`:** ติดตั้ง in-memory `localStorage` polyfill ให้ Vitest (`jsdom`) ทำงานได้เสถียรบน Node 26+
4. **3D Arena, Tutorial, GLOJO & i18n (`src/components/arena3d/`, `src/tutorial/`, `src/glojo/`, `src/i18n/`):**
   - **`arena3d/`:** จัดการทรัพยากร Three.js/WebGL (รวมถึง `disposeCardTextureCache()` เมื่อ unmount หรือ `webglcontextlost`) และปรับระดับตาม `fxQuality`
   - **`i18n/`:** แปลทั้ง UI เมนู คำอธิบายการ์ด และข้อความปฏิเสธเป้าหมายจาก `validation.ts` ผ่าน dictionary + `translateDynamicEn()`

---

## 2. การแบ่งโมดูลและหน้าที่ในทีม (Team Ownership Map)

| บทบาทในทีม | โฟลเดอร์ / ไฟล์หลัก | หน้าที่ความรับผิดชอบ |
|---|---|---|
| **Game Designer & Balance** | `src/data/` (`colors.ts`, `cards.json`, `glojo-cards.json`, `decks.json`), `src/glojo/`, `docs/glojo-*.md` | ออกแบบการ์ด 7 สี / GLOJO / Fields / Graveyard Resources และจัดสมดุลเด็ค 30 ใบ |
| **Core Engine & AI Dev** | `src/engine/*` (ยกเว้น `__tests__/`) | พัฒนา Pure TS Rules, MTG Combat, Phasing, Dual Keep/Draw Choices, Statuses และ Heuristic AI |
| **Multiplayer Server Dev** | `server/*` | พัฒนา WebSocket Server, Fog-of-War Projection, RoomManager, Deck Validator และ Repository Seam |
| **Client Net & Store Dev** | `src/net/onlineClient.ts`, `src/store/useGameStore.ts`, `src/storage/customDecks.ts`, `src/hooks/useViewportMode.ts`, `src/audio/sfx.ts` | เชื่อม WS Protocol, Event Queue Animator, Dual-mode State, Chess Clock, Custom Decks และ Audio (30 cues) |
| **3D Arena & VFX Dev** | `src/components/arena3d/*`, `src/vfx/*`, `src/assets/*`, `src/components/card-art/*` | Three.js 3D Arena, Field Biomes, Day/Night Lighting, Canvas 2D VFX, Card Illustrations & Painted Frames |
| **UI, Tutorial & i18n Dev** | `src/components/*` (ที่เหลือ), `src/tutorial/*`, `src/i18n/*`, `src/App.tsx`, `public/` | Lobby, GameBoard, ActionLog, ChessClockBar, MobileCardSheet, Guided Tutorial, EN/TH Localization, PWA |
| **QA & Test Engineer** | `src/test/setup.ts`, `src/engine/__tests__/*`, `src/store/__tests__/*`, `src/components/__tests__/*`, `src/vfx/__tests__/*`, `server/__tests__/*`, `src/glojo/*.test.ts`, `src/tutorial/*.test.ts`, `src/i18n/*.test.ts` | เขียน regression tests, รักษา pure-engine test boundary และรัน Quality Gate |

---

## 3. คู่มือสำหรับผู้ร่วมพัฒนา (Developer How-To)

### 3.1 การรันพัฒนาแบบ Full-Stack (Frontend + WebSocket Server)
1. รัน Backend WebSocket Server (พอร์ต `3001`):
   ```powershell
   npm.cmd run dev:server
   ```
2. รัน Vite Dev Server (พอร์ต `5173`, Proxy `/ws` → `ws://localhost:3001` และ `/api` → `http://localhost:3001`):
   ```powershell
   npm.cmd run dev
   ```
3. ทดสอบ PvP ในเครื่องโดยเปิด Browser 2 หน้าต่าง (หรือ Incognito 1 หน้าต่าง เพื่อแยก `sessionStorage` ของแต่ละผู้เล่น)

### 3.2 การขยาย Repository Seam (เช่น PostgreSQL / Ranked MMR)
- สร้างคลาสใหม่ที่ implement `IPlayerRepository` และ `IMatchRepository` จาก [server/repositories/types.ts](./server/repositories/types.ts)
- ส่ง instance เข้า `createAppServer({ roomManagerConfig: { playerRepo, matchRepo } })` ใน [server/index.ts](./server/index.ts)

### 3.3 การเพิ่มการ์ดหรือกลไกใหม่
1. แก้ไข `src/data/cards.json` / `src/data/glojo-cards.json` / `src/data/decks.json` (รักษา 30 ใบ/เด็ค, copy caps `COMMON 4 / RARE 3 / EPIC 2 / LEGENDARY 1`, และอัปเดต `src/i18n/card-descriptions.en.json` หากมีคำอธิบาย EN)
2. หากเพิ่ม `GameAction`, `GameEvent` หรือ targeting requirement ใหม่ ให้ตรวจสอบทั้ง `src/engine/`, [server/projection.ts](./server/projection.ts), [src/store/useGameStore.ts](./src/store/useGameStore.ts) และคำแปลใน [src/i18n/](./src/i18n/)

---

## 4. ขอบเขตปัจจุบัน vs แผนพัฒนาต่อยอด (Roadmap)

### สถานะปัจจุบัน (2026-12-09)
- **7-Color MTGA Engine:** 30 Life + Armor, 7-Color Mana (`+1..+4`/รอบ), 7 Graveyard Resources, 8-Slot Battlefield (`7` Creature + `1` Field), Statuses (`Poison`/`Bleeding`/`Laceration`/`Burn`/`Wet`/`Freeze`/`Sleep`/`Combat Wear`), `Day/Night` & Phasing
- **การ์ด & เด็ค:** 320 defined cards (306 collectible, รวม GLOJO Expansion) + 138 dynamic `glo-echo-*` tokens, 338 WebP illustrations, 16 preset 30-card decks + Custom Deck Builder
- **3D Arena & UX:** Three.js 3D Arena (26 ไฟล์, 8 Biomes), Chess Clock, Action Log, Guided Interactive Tutorial, TH/EN i18n, Mobile Dual-Orientation + PWA
- **Online PvP:** Quick Match, 6-char Private Room, Fog-of-War, 60s Reconnect, Server Turn Timers, Emotes, Rematch

### แผนพัฒนาต่อยอด (Future Phases)
- **Complete GLOJO EN Localization:** เติมคำอธิบาย EN (194 ใบ) และ `nameEn` (158 ใบ) ให้ครบ 100%
- **PostgreSQL Persistence & Auth:** เชื่อม `IPlayerRepository` / `IMatchRepository` สำหรับบัญชีผู้เล่น, Ranked MMR และประวัติแมตช์
- **PvE Adventure, Card Packs & Deck Sharing:** โหมดแคมเปญ ระบบซองการ์ด และ Import/Export Deck Code

---

## 5. Git Workflow & Quality Gate

1. **ตั้งชื่อ Branch ตามงาน:** `feat/<feature>`, `balance/<card-or-deck>`, `fix/<bug>`, `docs/<topic>`
2. **ห้าม Merge/ส่งมอบ หากยังไม่ผ่านคำสั่งตรวจรับทั้งหมด (Windows PowerShell ใช้ `.cmd`):**
   ```powershell
   npx.cmd tsc --noEmit; npx.cmd tsc -p tsconfig.server.json --noEmit; npm.cmd test -- --run; npm.cmd run build:all
   ```
   ทุกคำสั่งต้องผ่าน **0 Errors / 0 Failed Tests / 0 Skipped Tests** (ห้ามสั่ง `git commit` หรือ `git push` โดยพลการ)
3. **Render Deployment:** Deploy ผ่าน [render.yaml](./render.yaml) โดย Build ทั้ง `dist/` และ `dist-server/index.mjs` แล้วรัน `npm run start`
