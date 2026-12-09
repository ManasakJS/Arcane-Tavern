# PROJECT.md — Architecture & Team Collaboration Guide (v3)

เอกสารนี้รวบรวมโครงสร้างสถาปัตยกรรม กติกาการแยกส่วนโค้ด กลไกของ **Arcane Tavern v3 (Authoritative Online PvP + Dual-Orientation Mobile/PWA + MTGA 3D 5-Color Engine)** แนวทางแบ่งงานในทีม และคู่มือการต่อยอดสำหรับผู้ร่วมพัฒนาทุกคน

---

## 1. ภาพรวมสถาปัตยกรรม (Core Architecture)

โปรเจกต์ยึดหลัก **Strict Separation of Concerns** โดยให้ **Pure Game Engine (`src/engine/`)** เป็นศูนย์กลางกฎเกมร่วมกันทั้งฝั่ง Client (`BOT` mode) และฝั่ง Server (`ONLINE` mode):

```mermaid
flowchart TD
    UI["React UI + Dual-Orientation Mobile/PWA (src/components/, src/hooks/)"]
    VFX["Canvas 2D Particle & Color-Strike Engine (src/vfx/)"]
    Store["Zustand Store & Event Queue Animator (src/store/)"]
    Net["OnlineClient WebSocket (src/net/onlineClient.ts)"]
    Server["Authoritative Node + ws Server (server/index.ts, roomManager.ts)"]
    Proj["Seat Mirroring & Fog-of-War (server/projection.ts)"]
    Repo["Repository Seam (server/repositories/)"]
    Engine["Pure TS Game Engine (src/engine/)"]
    AI["MTG v2 Heuristic AI (src/engine/ai.ts)"]
    Data["Data-Driven Colors, Cards & Decks (src/data/)"]

    UI -->|"User Intent / Touch Sheet"| Store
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
   - ห้าม `import` `react`, `react-dom`, `framer-motion`, `zustand`, `vfx`, `ws`, `node:http` หรืออ้างอิง DOM (`window`, `document`, `localStorage`, `HTMLCanvasElement`) เด็ดขาด
   - ทุก Transition เป็น Pure Function และ Deterministic ผ่าน `rngState` (Mulberry32) ที่เก็บไว้ใน `GameState` เพื่อให้รันได้ทั้งใน Browser และ Node.js Server
2. **Authoritative Multiplayer Server & Fog-of-War (`server/`):**
   - **`server/index.ts`:** เสิร์ฟทั้ง Static SPA (`dist/`), `/api/health`, และ WebSocket `/ws` บน HTTP Server เดียวกัน พร้อม 30s WebSocket Heartbeat และ Path-Traversal Guard
   - **`server/protocol.ts`:** กำหนด `ClientMessage` / `ServerMessage` และ `HIDDEN_CARD_ID = 'hidden_card'`
   - **`server/projection.ts`:** แปลงมุมมอง `GameState` และ `GameEvent[]` (`projectStateForSeat`, `projectEventsForSeat`) ให้ผู้รับเป็น `'player'` เสมอ และแทนที่ `cardId` บนมือ/กองจั่วของคู่ต่อสู้ด้วย `HIDDEN_CARD_ID` เพื่อป้องกันการโกง
   - **`server/roomManager.ts`:** จัดการคิว Quick Match, ห้องส่วนตัวรหัส 6 หลัก, 60s Reconnect Grace Timer, Server Turn Timer (auto-pass/auto-pick เมื่อหมดเวลา), Rate-limit Emotes และ Rematch
   - **`server/deckValidator.ts`:** ตรวจสอบความถูกต้องของเด็ค 30 ใบที่ส่งมาจาก Client บนเซิร์ฟเวอร์เสมอ
   - **`server/repositories/`:** `IPlayerRepository` และ `IMatchRepository` (`InMemoryPlayerRepository`, `InMemoryMatchRepository`) เป็น Seam พร้อมเปลี่ยนไปใช้ PostgreSQL สำหรับ Ranked MMR, ประวัติแมตช์, PvE และ Card Packs
3. **Client Net, Store & Viewport (`src/net/onlineClient.ts`, `src/store/useGameStore.ts`, `src/hooks/useViewportMode.ts`):**
   - **`onlineClient`:** ส่ง `PING` ทุก 20 วินาที, Exponential Backoff Reconnect สูงสุด 10 ครั้ง และส่ง `RECONNECT` อัตโนมัติเมื่อมี `sessionToken` ใน `sessionStorage` (`arcane_tavern_ws_session`)
   - **`useGameStore`:** รองรับ `gameMode: 'BOT' | 'ONLINE'` โดยในโหมด `ONLINE` ทุก Action ของผู้เล่นจะถูกส่งผ่าน `onlineClient.send` ไปให้เซิร์ฟเวอร์ตัดสินเท่านั้น (ไม่เรียก local AI หรือส่ง timeout จากฝั่ง client) และป้องกัน `HIDDEN_CARD_ID` ไม่ให้ `findCardDef` Crash
   - **`useViewportMode`:** คำนวณ `{ width, height, isTouch, isMobile, isTablet, isPortrait, isCompactLandscape, isDesktop }` เพื่อสลับระหว่าง Desktop 3D Hover กับ Mobile Tap-to-Inspect (`MobileCardSheet.tsx`) และเลย์เอาต์ Dual-Orientation
4. **Sequential Event Queue & 60fps Canvas VFX (`src/engine/events.ts`, `src/vfx/`, `src/audio/sfx.ts`):**
   - `GameEvent[]` จากทั้ง Local Engine และ Server `STATE_UPDATE` ถูกเล่นผ่าน Event Queue ของ `useGameStore` ร่วมกับเสียงสังเคราะห์ 25 คิว และ Canvas 2D Particle Engine

---

## 2. การแบ่งโมดูลและหน้าที่ในทีม (Team Ownership Map)

| บทบาทในทีม | โฟลเดอร์ / ไฟล์หลัก | หน้าที่ความรับผิดชอบ |
|---|---|---|
| **Game Designer & Balance** | `src/data/colors.ts`, `src/data/cards.json`, `src/data/decks.json`, `src/storage/customDecks.ts` | ออกแบบการ์ด 5 สี / Guilds / Relics, ปรับสมดุล Cost/Armor/Statuses และจัดเด็ค 30 ใบ |
| **Core Engine & AI Dev** | `src/engine/*` (ยกเว้น `__tests__/`) | พัฒนา Pure TS Rules, MTG Combat, Positioning, Statuses และ Heuristic AI |
| **Multiplayer Server Dev** | `server/*` | พัฒนา WebSocket Server, Fog-of-War Projection, RoomManager, Deck Validator และ Repository Seam |
| **Client Net & Store Dev** | `src/net/onlineClient.ts`, `src/store/useGameStore.ts`, `src/hooks/useViewportMode.ts`, `src/audio/sfx.ts` | เชื่อม WS Protocol, Event Queue Animator, Dual-mode State, Viewport Hook |
| **VFX & Graphics Dev** | `src/assets/mtga/*`, `src/vfx/*`, `src/components/VfxCanvas.tsx`, `CardArtSvg.tsx`, `HeroAvatarSvg.tsx` | Hybrid SVG textures, Card emblems, 60fps Canvas VFX & Day/Night ambient motes |
| **UI & Mobile UX Dev** | `src/components/*` (ที่เหลือ), `src/App.tsx`, `src/index.css`, `public/` | Online Lobby, MobileCardSheet, Dual-Orientation Board, HandFan Touch/Drag, PWA |
| **QA & Test Engineer** | `src/engine/__tests__/*`, `src/store/__tests__/*`, `src/vfx/__tests__/*`, `server/__tests__/*` | เขียนเทสต์กฎเกม, Store (`BOT` + `ONLINE`), Server Projection/Rooms และรัน Quality Gate |

---

## 3. คู่มือสำหรับผู้ร่วมพัฒนา (Developer How-To)

### 3.1 การรันพัฒนาแบบ Full-Stack (Frontend + WebSocket Server)
1. รัน Backend WebSocket Server (พอร์ต `3001`):
   ```bash
   npm run dev:server
   ```
2. รัน Vite Dev Server (พอร์ต `5173`, Proxy `/ws` → `ws://localhost:3001` และ `/api` → `http://localhost:3001`):
   ```bash
   npm run dev
   ```
3. ทดสอบ PvP ในเครื่องโดยเปิด Browser 2 หน้าต่าง (หรือ Incognito 1 หน้าต่าง เพื่อแยก `sessionStorage` ของแต่ละผู้เล่น)

### 3.2 การขยาย Repository Seam (เช่น เชื่อม PostgreSQL / Ranked MMR)
- สร้างคลาสใหม่ที่ implement `IPlayerRepository` และ `IMatchRepository` จาก [server/repositories/types.ts](./server/repositories/types.ts)
- ส่ง instance เข้า `createAppServer({ roomManagerConfig: { playerRepo, matchRepo } })` ใน [server/index.ts](./server/index.ts)

### 3.3 การเพิ่มการ์ดหรือกลไกใหม่
1. แก้ไข `src/data/cards.json` / `src/data/decks.json` (รักษา 30 ใบ/เด็ค และใช้คำว่า `"ครีเจอร์"` ในคำอธิบายภาษาไทย)
2. หากเพิ่ม `GameAction` หรือ `GameEvent` ใหม่ ให้ตรวจสอบทั้ง `src/engine/`, `server/projection.ts` (Fog-of-War & Seat Mirroring) และ `src/store/useGameStore.ts`

---

## 4. ขอบเขตปัจจุบัน vs แผนพัฒนาต่อยอด (Roadmap)

### สถานะปัจจุบัน (Arcane Tavern v3)
- **Online PvP:** Quick Match, Private Room 6 หลัก, Fog-of-War, 60s Reconnect, Server Turn Timers, Emotes, Rematch
- **Offline Vs AI:** Heuristic AI (`Normal` / `Hard`) บน 10 เด็คมาตรฐาน + Custom Decks 30 ใบ
- **Mobile & PWA:** Dual-Orientation (Portrait + Compact Landscape), `MobileCardSheet` Tap-to-Inspect, Touch Drag-to-Play, Mobile 2-Tab Deck Builder, Standalone PWA Manifest
- **5-Color MTGA Engine:** 30 Life + Armor, 5-Color Mana (`+1..+4`/รอบ), 10-Slot Battlefield (`7` Creature + `3` Relic), Statuses (`Poison`/`Bleeding`/`Laceration`/`Combat Wear`), `Day/Night`, Graveyard Reanimate & Blue `X`-Mana

### แผนพัฒนาต่อยอด (Future Phases)
- **PostgreSQL Persistence & Auth:** เชื่อม `IPlayerRepository` / `IMatchRepository` กับฐานข้อมูลจริงสำหรับบัญชีผู้เล่น, Ranked MMR และ Leaderboard
- **PvE Adventure & Card Packs:** โหมดแคมเปญและระบบสะสม/เปิดซองการ์ด
- **Deck Sharing:** Import/Export รหัสเด็ค (Deck Code) ข้ามอุปกรณ์

---

## 5. Git Workflow & Quality Gate

1. **ตั้งชื่อ Branch ตามงาน:** `feat/<feature>`, `balance/<card-or-deck>`, `fix/<bug>`, `docs/<topic>`
2. **ห้าม Merge หากยังไม่ผ่านคำสั่งตรวจรับทั้งหมด:**
   ```powershell
   npx tsc --noEmit; npx tsc -p tsconfig.server.json --noEmit; npm run build:all; npm test -- --run
   ```
   ทุกคำสั่งต้องผ่าน **0 Errors / 0 Failed Tests / 0 Skipped Tests** ก่อนเปิด Pull Request
3. **Render Deployment:** การ Push ขึ้น Branch หลักที่เชื่อมกับ Render (`render.yaml`) จะ Build ทั้ง `dist/` และ `dist-server/index.mjs` แล้วรัน `npm run start` อัตโนมัติ
