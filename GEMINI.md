# GEMINI.md — Project-Level Agent Rules (Arcane Tavern)

## 1. Session Lifecycle (Living Context)

- **Session Start:** อ่าน [PROGRESS.md](./PROGRESS.md) เป็นอันดับแรกก่อนสแกนหรือเปิดไฟล์โค้ดจำนวนมาก เพื่อรับทราบสถานะล่าสุด โครงสร้างโมดูล ข้อจำกัดทางสถาปัตยกรรม และ Backlog ที่เปิดอยู่โดยไม่เปลือง context
- **Session End:** หลังจบงานที่มีการแก้ไขโค้ด เพิ่ม/ย้ายไฟล์ หรือแก้บั๊กสำคัญ ให้ปรับปรุง [PROGRESS.md](./PROGRESS.md) (Snapshot, Module Index, Bug/Changelog และ Next Steps) ให้ตรงกับความจริงทุกครั้ง

---

## 2. Core Architectural Guardrails

- **Pure Engine Boundary (`src/engine/` & `src/data/colors.ts`):**
  - ห้าม import `react`, `react-dom`, `framer-motion`, `zustand`, `vfx`, `ws`, `src/storage/` หรืออ้างอิง DOM/Browser APIs (`window`, `document`, `localStorage`) โดยเด็ดขาด
  - ทุก transition ต้องเป็น Pure Function และ Deterministic ผ่าน `rngState` เพื่อรันได้ทั้งใน Browser (`BOT`) และ Node.js (`ONLINE`), และต้องผ่าน [tsconfig.server.json](./tsconfig.server.json) (`server/**/*.ts` + production `src/engine/**/*.ts`)
- **Authoritative Server & Fog-of-War (`server/`):**
  - ห้ามไว้ใจ state จาก client; action ออนไลน์ต้องผ่าน `server/roomManager.ts`, `server/deckValidator.ts` และ `server/projection.ts`
  - เมื่อเพิ่ม `GameAction`, `GameEvent` หรือ field ใหม่อ้างอิงการ์ด/ช่องสนาม ต้องอัปเดต Seat Mirroring และ Fog-of-War redaction (`HIDDEN_CARD_ID`) ใน [server/projection.ts](./server/projection.ts)
- **Data-Driven Cards & Deck Integrity (`src/data/`):**
  - นิยามการ์ดอยู่ที่ [src/data/cards.json](./src/data/cards.json) และ [src/data/glojo-cards.json](./src/data/glojo-cards.json); เด็คอยู่ที่ [src/data/decks.json](./src/data/decks.json) (30 ใบ/เด็ค)
  - รักษา copy caps ต่อเด็ค: `COMMON 4 / RARE 3 / EPIC 2 / LEGENDARY 1` ([src/engine/deckRules.ts](./src/engine/deckRules.ts))
  - **ห้ามปรับสมดุลค่าพลัง/ค่าร่ายของการ์ดหรือเด็ค** เว้นแต่ผู้ใช้จะสั่งโดยตรง
- **3D Arena & Client Resources (`src/components/arena3d/`):**
  - การเพิ่มหรือแก้ Three.js geometries, materials, shaders หรือ textures ต้องมี `.dispose()` ใน cleanup และจัดการ `webglcontextlost` อย่างครบถ้วน

---

## 3. Environment & Quality Gate (Windows PowerShell)

- ใช้ **`npm.cmd`** และ **`npx.cmd`** เสมอใน Windows PowerShell (ห้ามเรียก `npm` หรือ `npx` เปล่า)
- คำสั่งตรวจรับบังคับก่อนส่งมอบงานโค้ดทุกครั้ง (ทุกคำสั่งต้องผ่าน **0 Errors / 0 Failed / 0 Skipped**):
  ```powershell
  npx.cmd tsc --noEmit
  npx.cmd tsc -p tsconfig.server.json --noEmit
  npm.cmd test -- --run
  npm.cmd run build:all
  ```
- ห้ามสั่ง `git commit` หรือ `git push` โดยพลการหากผู้ใช้ไม่ได้ร้องขอ
