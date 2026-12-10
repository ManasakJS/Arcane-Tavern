# PROGRESS.md — Living Context & Project Status

> เอกสารสรุปสถานะปัจจุบันของ **Arcane Tavern** สำหรับ AI Agent และนักพัฒนา — **อ่านไฟล์นี้เป็นอันดับแรก** เพื่อประหยัดเวลาและไม่ต้องสแกนทั้ง Repository ใหม่ทุกครั้ง

---

## 1. Current Snapshot (2026-12-10)

- **สถานะภาพรวม:** พร้อมใช้งานเต็มรูปแบบ (Bot AI, Authoritative Online PvP, Three.js 3D Arena, Mobile/PWA, EN/TH i18n, Guided Tutorial, GLOJO Expansion, **Firebase Auth + Cloud Firestore User Profiles/Decks/Quick-Match MMR** + Deep Bug Audit & Regression Tests)
- **Flying บนเว็บ:** ครีเชอร์ที่มี Flying จริงบนสนามมีริ้วลมและขนนกหมุนรอบ พร้อมลอยขึ้นเล็กน้อย ทั้ง 2D และ 3D; Low FX ลดจำนวนอนุภาคและ Reduced Motion ใช้สัญลักษณ์นิ่ง ไม่แตะกฎหรือแอป Android
- **ระบบสี & ทรัพยากรสุสาน:**
  - **7 สีหลัก:** `YELLOW` (เหลือง), `WHITE` (ขาว), `BLUE` (ฟ้า), `BLACK` (ดำ), `RED` (แดง), `GREEN` (เขียว), `GRAY` (เทา — กาลเวลา/Phasing/Echoes)
  - **7 Graveyard Resources:** `scrap` (อะไหล่), `light` (แสง), `water_drop` (หยดน้ำ), `corpse` (ซากศพ), `flame` (เปลวไฟ), `fertilizer` (ปุ๋ย), `time` (เวลา)
- **เด็คมาตรฐาน:** **33 เด็ค × 30 ใบ** ใน [src/data/decks.json](./src/data/decks.json) (9 สีเดี่ยว + 24 เด็คสองสี ครบ 21 คู่สี) + Custom Deck Builder (`localStorage` key `arcane_tavern_custom_decks_v3`)
- **Bot match RNG:** แมตช์ใหม่และรีแมตช์ใช้ seed ใหม่เพื่อสับทั้งสองเด็ค; โหมดสุ่มเลือกได้ทั้งพรีเซ็ตสีเดี่ยวและคู่สีที่ไม่มีสีหลักของผู้เล่น ส่วนบอทมีความหลากหลายเมื่อการ์ดมีคะแนนใกล้กัน โดยยังเล่นซ้ำได้ด้วย seed เดิม
- **การ์ดทั้งหมด:** **536 นิยามการ์ด (522 Collectible)** ไม่นับ Echo tokens ที่สร้างระหว่างเกม
  - [src/data/expansion-cards.json](./src/data/expansion-cards.json): เพิ่ม 216 ใบ; ฟ้า/ดำ/ขาว/แดง/เทาเป็น 63 ใบต่อสี และหลายสี/ไร้สีเป็น 40 ใบต่อกลุ่ม
  - [src/data/cards.json](./src/data/cards.json): **121 ใบ** (116 Collectible + 5 Tokens: `squire_token`, `wolf_pup_token`, `skeleton_token`, `ember_spark_token`, `obsidian_titan`)
  - [src/data/glojo-cards.json](./src/data/glojo-cards.json): **199 ใบ** (190 Collectible + 9 Tokens/Support)
  - [src/engine/cardRegistry.ts](./src/engine/cardRegistry.ts): สร้าง `glo-echo-<creatureId>` tokens อัตโนมัติ **254 แบบ** เมื่อมี `glo-grn-025`
  - **ขีดจำกัดจำนวนการ์ดซ้ำ/เด็ค:** `COMMON 4 / RARE 3 / EPIC 2 / LEGENDARY 1` ([src/engine/deckRules.ts](./src/engine/deckRules.ts))
- **ภาพประกอบ & กรอบการ์ด:** **554 ไฟล์ `.webp`** ใน `src/components/card-art/` + Painted Rarity Frames (`painted-frame-*.webp`, `painted-noncreature-*.webp`)
- **3D Arena & เอกสาร GLOJO:** **26 ไฟล์** ใน `src/components/arena3d/` และ **5 ไฟล์** ใน `docs/glojo-*.md`
- **Quality Gate ล่าสุด (2026-12-10):**
  - `npx.cmd tsc --noEmit` → **Exit 0 (0 Errors)**
  - `npx.cmd tsc -p tsconfig.server.json --noEmit` → **Exit 0 (0 Errors)**
  - `npm.cmd test -- --run` → **Exit 0 (72/72 Test Files, 818/818 Tests Passed, 0 Failed, 0 Skipped)**
  - `npm.cmd run build:all` → **Exit 0** (`dist/` + `dist-server/index.mjs` 971.6kb)

---

## 2. Quick File & Module Index

| Subsystem | Key Files | Purpose |
|---|---|---|
| **Pure Engine: Core** | `src/engine/types.ts`, `reducer.ts`, `effects.ts`, `combat.ts`, `validation.ts` | ประเภทข้อมูล, Action Reducer, Effect Resolution, Combat/Block/Tricks, Targeting Validation |
| **Pure Engine: Rules & AI** | `src/engine/mana.ts`, `status.ts`, `positioning.ts`, `cardRegistry.ts`, `deckRules.ts`, `events.ts`, `rng.ts`, `ai.ts` | คลังมานา 7 สี (`+1..+4`/รอบ), Statuses/Burn/Wear, Positioning, Registry, Mulberry32 RNG, Heuristic AI |
| **Multiplayer Server** | `server/index.ts`, `firebaseAdmin.ts`, `protocol.ts`, `projection.ts`, `deckValidator.ts`, `roomManager.ts`, `repositories/` (`types.ts`, `inMemoryRepository.ts`, `firestoreRepository.ts`) | Node + `ws` Authoritative Server, Firebase Admin ID-Token Verification & Audit Log, REST Account/Deck API (`/api/me`, `/api/decks*`), Firestore + InMemory Repositories, Quick-Match-Only MMR, Static Audio MIME + HTTP `206 Range`, Fog-of-War (`HIDDEN_CARD_ID`), 6-char Rooms, 60s Reconnect, Turn Timers |
| **Client Store & Auth** | [src/store/useGameStore.ts](./src/store/useGameStore.ts), [src/store/useAuthStore.ts](./src/store/useAuthStore.ts), [src/auth/firebaseClient.ts](./src/auth/firebaseClient.ts) | Zustand Store (`BOT` / `ONLINE`), Sequential Event Queue, Chess Clock, Firebase Auth (Google + Email/Password + Guest Fallback), Cloud Deck Auto-Sync & Profile Store |
| **Client Net & Storage** | [src/net/onlineClient.ts](./src/net/onlineClient.ts), [src/net/accountApi.ts](./src/net/accountApi.ts), [src/storage/customDecks.ts](./src/storage/customDecks.ts), [src/storage/audioSettings.ts](./src/storage/audioSettings.ts), [src/hooks/useViewportMode.ts](./src/hooks/useViewportMode.ts) | WS Client (20s PING, backoff reconnect, `sessionStorage`, `idToken` handshake), Authorized Account/Decks REST Client, Custom Decks CRUD v3 + Per-UID Cloud Cache, Audio Settings persistence, Dual-Orientation Viewport Hook |
| **3D Arena** | `src/components/arena3d/` (26 ไฟล์: `Arena3DCanvas.tsx`, `ArenaCards3D.tsx`, `FieldBiomeTerrain3D.tsx`, `DayNightLighting3D.tsx`, `ArenaFoliage3D.tsx`, `cardTextureCache.ts`, `SunMoonDial.tsx`, ฯลฯ) | Three.js + React Three Fiber 3D Tabletop, 8 Field Biomes, Day/Night Lighting, Texture Cache & WebGL Context Guard |
| **Game UI & Modals** | `src/components/` (`GameBoard.tsx`, `Battlefield.tsx`, `HandFan.tsx`, `CardView.tsx`, `AuthModal.tsx`, `AudioControlsPopover.tsx`, `ChessClockBar.tsx`, `ActionLog.tsx`, `GraveyardResourceBar.tsx`, `BoardKeepChoiceModal.tsx`, `DrawHandChoiceModal.tsx`, `XCostPickerModal.tsx`, `CastModePicker.tsx`, `MultiTargetPicker.tsx`, `MultiTargetPicker.css`, `DeckBuilderModal.tsx`, `OnlineLobbyModal.tsx`, `MobileCardSheet.tsx`, ฯลฯ) | UI หลัก, Auth & Cloud Account Modal, เอฟเฟกต์ Flying แยกจาก hitbox ใน `BoardFlightAura.tsx`, Audio Mixer Popover, Mobile Tap-to-Inspect, Targeting Arrow, Choice Modals (2.5D Side-Separated Multi-Target), Deck Builder, Lobby |
| **Audio & VFX** | [src/audio/audioBus.ts](./src/audio/audioBus.ts), [src/audio/bgm.ts](./src/audio/bgm.ts), [src/audio/sfx.ts](./src/audio/sfx.ts), [src/audio/fantasySamples.ts](./src/audio/fantasySamples.ts), `public/audio/`, `src/vfx/` (`particleEngine.ts`, `vfxBus.ts`, `colorCombat.ts`, `flameSparks.ts`, `strikeParticles.ts`, `domCoords.ts`) | Master Mixer Bus (Limiter + Reverb + Ducking), Adaptive Dark-Fantasy BGM (5 moods), Dark RPG MP3 Bank (19 clips) + Layered Procedural SFX และ HTML5 Canvas 2D Particle / Color-Strike VFX |
| **GLOJO Expansion** | `src/glojo/` (`GlojoReview.tsx`, `reviewCards.ts`, `source-cards.json`, `clear-cards.json`, `creature-triggers.json`, `cleanse-modes.json`, `candidateRules.test.ts`, `reviewCards.test.ts`) | แหล่งข้อมูล GLOJO ต้นทาง และหน้าตรวจทานการ์ดชุดเสริม |
| **Guided Tutorial** | `src/tutorial/` (`TutorialScreen.tsx`, `guidedMatch.ts`, `guidedMatch.test.ts`, `tutorial.css`) | โหมดฝึกสอน Step-by-Step บนกฎจริง (Mana, Combat, Field, Graveyard Resources, Burn, Clock, Day/Night) |
| **i18n (TH/EN)** | `src/i18n/` (`Locale.tsx`, `menu.en.json`, `card-descriptions.en.json`, `card-details.en.json`, `Locale.test.ts`) | ระบบสลับภาษาไทย/อังกฤษ + `translateDynamicEn()` สำหรับข้อความแจ้งเตือนจาก Engine |
| **Data & Art** | `src/data/` (`colors.ts`, `cards.json`, `glojo-cards.json`, `decks.json`), `src/components/card-art/`, `src/assets/` | ข้อมูลการ์ด/เด็ค/สี/ทรัพยากร, ภาพการ์ด 338 `.webp`, Painted Rarity Frames, Tavern/MTGA SVGs |
| **Tests & Setup** | [src/test/setup.ts](./src/test/setup.ts), `src/engine/__tests__/` (29), `src/components/__tests__/` (16), `src/vfx/__tests__/` (5), `src/store/__tests__/` (4), `server/__tests__/` (5), `src/audio/*.test.ts` (3), `src/glojo/*.test.ts` (2), `src/tutorial/*.test.ts` (1), `src/i18n/*.test.ts` (1), `src/engine/*.test.ts` (1) | รวม **72 ไฟล์ทดสอบ (818 เคส)** + in-memory `localStorage` polyfill สำหรับ Node 26 |
| **Design Docs** | `docs/` (`fantasy-audio.md`, `glojo-release-notes.md`, `glojo-draw-rules.md`, `glojo-board-keep-choice.md`, `glojo-gray-phasing.md`, `glojo-adjacent-move-and-bottom.md`) | เอกสารเสียง Dark RPG Audio และกติกาเฉพาะของ GLOJO Expansion (6 ไฟล์) |

---

## 3. Architecture Invariants & Pitfalls

1. **Pure Engine Boundary:** ห้าม `src/engine/` และ `src/data/colors.ts` import `react`, `react-dom`, `framer-motion`, `zustand`, `vfx`, `ws`, `src/storage/` หรืออ้างอิง DOM/Browser APIs — บังคับตรวจด้วย [tsconfig.server.json](./tsconfig.server.json) (`include: ["server/**/*.ts", "src/engine/**/*.ts"]`, `exclude: ["src/engine/__tests__/**"]`)
2. **Windows PowerShell Commands:** บน Windows ให้ใช้ `npm.cmd` และ `npx.cmd` เสมอ (ห้ามใช้ `npm`/`npx` เปล่า)
3. **Node 26 `localStorage` Polyfill:** [src/test/setup.ts](./src/test/setup.ts) (ผูกใน [vitest.config.ts](./vitest.config.ts)) ให้ in-memory `Storage` polyfill เมื่อ Node/jsdom ไม่มี `--localstorage-file` ที่สมบูรณ์; ห้ามนำ browser store tests มาปนใน `src/engine/__tests__/`
4. **Fog-of-War Checklist ([server/projection.ts](./server/projection.ts)):** เมื่อเพิ่ม `GameAction`, `GameEvent` หรือ field ใหม่อ้างอิงการ์ด/ช่องสนาม ต้องอัปเดต `projectStateForSeat`, `projectEventsForSeat` และ `remapActionFromClient` (seat mirroring `player` ↔ `ai` + redacting `HIDDEN_CARD_ID`)

---

## 4. Completed Milestones

- **Flying Visuals:** เอฟเฟกต์ตาม keyword ที่มีผลจริง ไม่ขึ้นกับภาพหรือชื่อการ์ด; การเคลื่อนไหวและตำแหน่งรับคลิกแยกกัน

- **Phase 1 — Hearthstone-Style MVP:** Prototype 1v1 พื้นฐาน vs Heuristic AI, Event Queue, Framer Motion (ดูประวัติใน [AGENT_RULES.md](./AGENT_RULES.md))
- **v2 — MTGA 5-Color GDD:** 30 Life + Armor, Color-Separated Mana (`+1..+4`/รอบ), Combat (`DECLARE_ATTACKERS` / `DECLARE_BLOCKERS` / `COMBAT_TRICKS`), Statuses, Day/Night Cycle
- **v3 — Online PvP & Mobile/PWA:** Node + `ws` Authoritative Server, Quick Match & Private Room 6 หลัก, Fog-of-War, 60s Reconnect, Dual-Orientation Mobile (`useViewportMode`, `MobileCardSheet`), PWA Manifest, Render Blueprint
- **v4 (Current) — 7 Colors, 3D Arena, GLOJO & Audit:**
  - ขยายเป็น **7 สี** (+ `GRAY` กาลเวลา) และ **7 Graveyard Resources** + **Field Slot** (`MAX_FIELD_SLOTS = 1`, `MAX_CREATURE_SLOTS = 7`)
  - **Three.js / React Three Fiber 3D Arena** (`src/components/arena3d/`), 8 Field Biomes, Day/Night Lighting & Sun/Moon Dial
  - **Chess Clock & Burn Timers** (`MATCH_CLOCK_MS = 900_000`, `TURN_GUIDELINE_MS = 90_000`), **Action Log**, **Guided Interactive Tutorial**, **EN/TH i18n**
  - **GLOJO Expansion** (+190 collectible + 9 tokens + 138 dynamic `glo-echo-*`) และ **Deep Bug Audit & Fix Cycle (2026-12-09)**

---

## 5. Bug Audit & Fix Log (2026-12-09)

| # | Area | Bug Fixed | Files & Regression Tests |
|---|---|---|---|
| **E0** | **Env / Test Baseline** | เพิ่ม `localStorage` polyfill (Node 26), แยก `useGameStore` tests ออกจาก `src/engine/__tests__/glojo_move_and_bottom.test.ts`, ตั้ง `exclude: ["src/engine/__tests__/**"]` ใน `tsconfig.server.json` และแยก client `validateCustomDeck` ออกจาก `roomManager.test.ts` | [src/test/setup.ts](./src/test/setup.ts), [vitest.config.ts](./vitest.config.ts), [src/store/__tests__/glojo_move_and_bottom_store.test.ts](./src/store/__tests__/glojo_move_and_bottom_store.test.ts), [tsconfig.server.json](./tsconfig.server.json), [server/__tests__/roomManager.test.ts](./server/__tests__/roomManager.test.ts), [src/engine/__tests__/data_integrity.test.ts](./src/engine/__tests__/data_integrity.test.ts) |
| **B1** | **Data (`glojo-cards.json`)** | แก้ `glo-ctl-gry-08` จาก `SORCERY` เป็น `INSTANT` ให้ตรงกับกฎ Phasing และ AI | [src/data/glojo-cards.json](./src/data/glojo-cards.json), [src/engine/__tests__/data_integrity.test.ts](./src/engine/__tests__/data_integrity.test.ts) |
| **B2** | **Server PvP (`projection.ts`)** | แก้ `remapActionFromClient` ให้รับ right-flank slot `6` (`>= MAX_CREATURE_SLOTS`) สำหรับ `ENEMY_CENTER_OR_FLANK` (`glo-ctl-grn-07`) | [server/projection.ts](./server/projection.ts), [server/__tests__/projection.test.ts](./server/__tests__/projection.test.ts) |
| **B3** | **Engine Clock & Clone** | Opponent-first `pendingBoardKeepChoice` (`glo-clr-wht-02`/`03`, `glo-ctl-blu-15`) ส่งต่อ clock (`syncActiveClockPlayer`) + รีเซ็ต `turnRemainingMs` + auto-resolve กรณี 0/0 + deep-clone `eligibleInstanceIds` | [src/engine/reducer.ts](./src/engine/reducer.ts), [src/engine/effects.ts](./src/engine/effects.ts), [src/engine/__tests__/glojo_dual_keep.test.ts](./src/engine/__tests__/glojo_dual_keep.test.ts) |
| **B4** | **Engine Sacrifice Death** | `SACRIFICE_FRIENDLY_FOR` ส่งผ่าน `resolveDeaths` ก่อน `bonusEffects` เพื่อกระตุ้น `FRIENDLY_DEATH` และ `lastCreatureDeathTurn` | [src/engine/effects.ts](./src/engine/effects.ts), [src/engine/__tests__/positioning_relics_graveyard.test.ts](./src/engine/__tests__/positioning_relics_graveyard.test.ts) |
| **B5** | **Engine AI** | เพิ่มให้ AI เล่น `glo-clr-gry-01` (`COMBAT_TRICKS` enemy phase) และให้คะแนน `glo-clr-wht-02` (`ownerOrdersBelowDeckMinAttack`) | [src/engine/ai.ts](./src/engine/ai.ts), [src/engine/__tests__/ai.test.ts](./src/engine/__tests__/ai.test.ts) |
| **U1** | **Store Turn Timer** | `tickTurnTimer` หลัง timeout ของ `pendingDrawHandChoice`/`pendingBoardKeepChoice` ใช้ `switch (turnStep)` ครบทุก step แทนการยิง `END_TURN` ผิด step | [src/store/useGameStore.ts](./src/store/useGameStore.ts), [src/store/__tests__/storeRegressions.test.ts](./src/store/__tests__/storeRegressions.test.ts) |
| **U2** | **Store Online Race** | Chain 0-event ONLINE `STATE_UPDATE` เข้ากับ `onlineEventChain` กัน animation เก่าเขียนทับ `displayState` ล่าสุด | [src/store/useGameStore.ts](./src/store/useGameStore.ts), [src/store/__tests__/storeRegressions.test.ts](./src/store/__tests__/storeRegressions.test.ts) |
| **U3** | **Store AI Lock** | เพิ่ม `activeAiSessionId` lock ใน `runAiTurn` กัน `tickClock` เปิด AI loop ซ้อนกันระหว่างหน่วงเวลา | [src/store/useGameStore.ts](./src/store/useGameStore.ts), [src/store/__tests__/storeRegressions.test.ts](./src/store/__tests__/storeRegressions.test.ts) |
| **U4** | **App Targeting & Reset** | เพิ่ม `RESOURCE_TARGET` ใน `isInteractiveTargeting` (รองรับ pointermove/Escape/คลิกขวา) และ reset `glojoReview` เมื่อออกจาก Lobby | [src/App.tsx](./src/App.tsx), [src/components/__tests__/uiClientRegressions.test.tsx](./src/components/__tests__/uiClientRegressions.test.tsx) |
| **U5** | **3D WebGL Disposal** | เรียก `disposeCardTextureCache()` เมื่อ `Arena3DCanvas` unmount, `webglOff`, และ `webglcontextlost` | [src/components/arena3d/Arena3DCanvas.tsx](./src/components/arena3d/Arena3DCanvas.tsx), [src/components/__tests__/uiClientRegressions.test.tsx](./src/components/__tests__/uiClientRegressions.test.tsx) |
| **U6** | **GLOJO Review Banner** | อัปเดตข้อความใน `GlojoReview.tsx` ให้สะท้อนว่า GLOJO อยู่ใน playable card pool แล้ว | [src/glojo/GlojoReview.tsx](./src/glojo/GlojoReview.tsx), [src/components/__tests__/uiClientRegressions.test.tsx](./src/components/__tests__/uiClientRegressions.test.tsx) |
| **U7** | **DeckBuilder & Detail EN** | ห่อ `t()` รอบปุ่ม filter ใน `DeckBuilderModal.tsx` และแก้ `DeckCardDetail.tsx` ไม่ให้แสดงความสามารถซ้ำในโหมด EN | [src/components/DeckBuilderModal.tsx](./src/components/DeckBuilderModal.tsx), [src/components/DeckCardDetail.tsx](./src/components/DeckCardDetail.tsx), [src/components/__tests__/uiClientRegressions.test.tsx](./src/components/__tests__/uiClientRegressions.test.tsx) |
| **U8** | **Validation i18n (EN)** | เพิ่มคำแปล static rejection 23 ข้อความใน `menu.en.json` + `translateDynamicEn()` สำหรับข้อความแบบมีพารามิเตอร์จาก `validation.ts` | [src/i18n/menu.en.json](./src/i18n/menu.en.json), [src/i18n/Locale.tsx](./src/i18n/Locale.tsx), [src/i18n/Locale.test.ts](./src/i18n/Locale.test.ts) |
| **A1** | **Dark RPG Audio & Server Range** | เพิ่มชุดเสียง Dark RPG Audio (19 `.mp3` + `FantasySamples` + UI/Store cues) และรองรับ audio MIME types + HTTP `206 Range` + `Cache-Control` บน Static Server | [docs/fantasy-audio.md](./docs/fantasy-audio.md), [src/audio/fantasySamples.ts](./src/audio/fantasySamples.ts), [src/audio/fantasySamples.test.ts](./src/audio/fantasySamples.test.ts), [src/audio/sfx.ts](./src/audio/sfx.ts), [src/components/LobbyScreen.tsx](./src/components/LobbyScreen.tsx), [src/store/useGameStore.ts](./src/store/useGameStore.ts), [server/index.ts](./server/index.ts), [server/__tests__/staticAudio.test.ts](./server/__tests__/staticAudio.test.ts) |
| **B6** | **Combat Wear & Laceration** | ย้าย `resolveCombatWear` ไปหลัง `resolveDeaths` (กัน wear ผีเมื่อโดน lethal trigger) และแก้ `rawLethalNeeded >= 1` สำหรับตัวบล็อกติด Laceration เมื่อโดน Trample / Multi-block (ทั้ง Engine และ AI) | [src/engine/combat.ts](./src/engine/combat.ts), [src/engine/ai.ts](./src/engine/ai.ts), [src/engine/__tests__/status_armor_daynight.test.ts](./src/engine/__tests__/status_armor_daynight.test.ts) |
| **U9** | **Card Rules Auto-Fit & Hover Panel** | Auto-fit ขนาดตัวอักษร `.rarity-rules` (ย่ออัตโนมัติ + fallback `line-clamp`), ซ่อน scrollbar & ถอด `tabIndex` บนหน้าการ์ด, ซ่อนกล่อง `สกิล:`/`Field Aura:` ซ้ำซ้อนเมื่อมี `description` และแสดงกล่อง "เอฟเฟกต์การ์ด" ด้านล่างให้ Hand Hover Preview ด้วย | [src/components/CardView.tsx](./src/components/CardView.tsx), [src/components/card-rarity.css](./src/components/card-rarity.css), [src/components/GameBoard.tsx](./src/components/GameBoard.tsx), [src/components/GameBoardHud.css](./src/components/GameBoardHud.css), [src/components/__tests__/CardViewAutoFit.test.tsx](./src/components/__tests__/CardViewAutoFit.test.tsx) |
| **A2** | **Adaptive Dark-Fantasy BGM & Full Audio Suite** | สร้าง Master Mixer Bus (`audioBus` + Reverb + Limiter + BGM Ducking), Adaptive Dark-Fantasy BGM 5 moods (`lobby`, `battle_day`, `battle_night`, `battle_tension`, `silence` + optional `.mp3`), ยกระดับ 21 procedural SFX (รวม `play_spell` ตามสี), ผูก hover/mulligan/deckbuilder SFX, เพิ่ม BGM/SFX sliders + `AudioControlsPopover` และ persistence (`audioSettings.ts`) | [src/audio/audioBus.ts](./src/audio/audioBus.ts), [src/audio/bgm.ts](./src/audio/bgm.ts), [src/audio/sfx.ts](./src/audio/sfx.ts), [src/audio/fantasySamples.ts](./src/audio/fantasySamples.ts), [src/storage/audioSettings.ts](./src/storage/audioSettings.ts), [src/components/AudioControlsPopover.tsx](./src/components/AudioControlsPopover.tsx), [src/components/GameBoard.tsx](./src/components/GameBoard.tsx), [src/components/LobbyScreen.tsx](./src/components/LobbyScreen.tsx), [src/App.tsx](./src/App.tsx), [src/store/useGameStore.ts](./src/store/useGameStore.ts), [src/audio/audioBus.test.ts](./src/audio/audioBus.test.ts), [src/audio/bgm.test.ts](./src/audio/bgm.test.ts) |
| **U10** | **2.5D Side-Separated MultiTargetPicker** | แยก `SelectionDialog` เป็น 2 โซนแนวตั้ง (บน = ฝั่งศัตรูโทนแดงเข้ม / ล่าง = ฝั่งเราโทนฟ้า-ทอง) บนพื้นกระจกเบลอ พร้อมการ์ดลอย 2.5D เอียงตามเมาส์ (`perspective` + `--tilt-x/y`), เงาพื้น, แสงออร่า และป้ายลำดับเป้าหมาย | [src/components/MultiTargetPicker.tsx](./src/components/MultiTargetPicker.tsx), [src/components/MultiTargetPicker.css](./src/components/MultiTargetPicker.css), [src/components/__tests__/MultiTargetPicker.test.tsx](./src/components/__tests__/MultiTargetPicker.test.tsx) |
| **F1** | **Firebase Auth & Server-Authoritative Cloud Decks/MMR** | ตั้งค่าโปรเจกต์ Firebase (`arcane-tavern-playtest`, Spark Free Tier, Firestore `asia-southeast1` + default-deny `firestore.rules`, Auth Google + Email/Password), สร้าง `firebaseAdmin` + `FirestorePlayerRepository`/`FirestoreDeckRepository` (1 doc/user, max 20 decks), REST `/api/me` + `/api/decks*`, WS `HELLO.idToken` + Quick-Match-Only MMR, `useAuthStore` + Auto-Merge Guest Decks, `AuthModal` + Lobby/OnlineLobby integration | [firebase.json](./firebase.json), [firestore.rules](./firestore.rules), [server/firebaseAdmin.ts](./server/firebaseAdmin.ts), [server/repositories/firestoreRepository.ts](./server/repositories/firestoreRepository.ts), [server/index.ts](./server/index.ts), [server/roomManager.ts](./server/roomManager.ts), [src/auth/firebaseClient.ts](./src/auth/firebaseClient.ts), [src/net/accountApi.ts](./src/net/accountApi.ts), [src/store/useAuthStore.ts](./src/store/useAuthStore.ts), [src/components/AuthModal.tsx](./src/components/AuthModal.tsx), [server/__tests__/accountApi.test.ts](./server/__tests__/accountApi.test.ts), [src/components/__tests__/AuthModal.test.tsx](./src/components/__tests__/AuthModal.test.tsx) |

---

## 6. Known Notes, Design Backlog & Next Steps

- **GLOJO EN Localization Backlog:**
  - การ์ด GLOJO **194/199 ใบ** ยังไม่มีคำอธิบาย EN ใน `src/i18n/card-descriptions.en.json` และ **158 ใบ** ยังมี `nameEn` เป็นภาษาไทย (ไม่ crash — fallback เป็นภาษาไทย)
  - 2 `positionRule.description` (`glo-yel-003`, `glo-grn-011`) ยังขาดใน `card-details.en.json`; `Locale.test.ts` ยังตรวจเฉพาะ `cards.json`
- **Server / Engine Design Notes (Non-crashing):**
  - `server/projection.ts:90-159`: `players.player.deck` (กองจั่วตัวเอง) ส่งลำดับ `cardId` ตรงไปยัง client (ปัจจุบัน `glojo_hand_choice.test.ts` ทดสอบ bottom visibility อยู่)
  - `coordinatedClash` (`validation.ts:407`, `reducer.ts:593`): ตรวจ `summoningSickness` โดยไม่เช็ก `!HASTE` และ resolve damage ต่อตัวแบบ sequential
  - `timedArmor` expiry (`effects.ts:2506`, `combat.ts:376`) ลดเกราะเงียบโดยไม่ emit `ARMOR_REMOVED`; `pendingDrawHandChoice` ใน `useGameStore.ts` ยังไม่รีเซ็ต `turnSecondsLeft` ตอนเปิด modal
  - `applyTurnStartManaAndUntap` (`mana.ts:242-251`) clone `phasedOut` โดยไม่ได้ deep-clone array/record เสริมบางตัว (ปลอดภัยเพราะ reassign ใหม่ แต่ควรระวังหากแก้ in-place ในอนาคต)
  - `ai.ts`: `computeCombatTrickAction` ยังข้าม instant ประเภท `REDUCE_ATTACK` / `COMBAT_HEALTH_BUFF` / `GAIN_ARMOR` / friendly `BOUNCE_MINION` บางใบ; `glo-yel-023` ใช้ `SUMMON_TOKEN` ที่สร้างการ์ด collectible (เข้าสุสานและให้ resource ได้)
- **Client / 3D Cleanup Notes:**
  - `src/components/arena3d/` มี 3 ไฟล์ที่ยังไม่ถูก mount ในฉาก: `ArenaLandmark3D.tsx`, `ArenaBackdropSculpt3D.tsx`, `VolcanicOutcrop3D.tsx`
  - `DeckCardDetail.tsx:16` ยังมี legacy `RELIC` entry; `BoardKeepChoiceModal`/`DrawHandChoiceModal` ป้องกัน `onCancel` แล้ว (อาจเพิ่ม `Escape` `onKeyDown` defense-in-depth สำหรับ Chromium)
- **Roadmap ถัดไป:**
  1. เติม GLOJO EN translations (`card-descriptions.en.json`, `nameEn`, `card-details.en.json`)
  2. ตั้งค่า `FIREBASE_SERVICE_ACCOUNT_JSON` บน Render และเพิ่มโดเมน Render ใน Firebase Auth Authorized Domains สำหรับ Playtest ออนไลน์; ขยาย `IMatchRepository` ลง Firestore เมื่อพร้อมเก็บ Match History รายตา
  3. เพิ่ม Deck Code Share (Import/Export) และ PvE Adventure / Card Packs
