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
- **Unity 6 Client (`unity-client/`) & Skill Routing:**
  - เวอร์ชันเป้าหมาย: Unity `6000.7.0f1` (URP `17.7.0`, Input System `activeInputHandler: 1`, uGUI `2.7.0`)
  - **Skill Selection:** เมื่อพัฒนางานใน `unity-client/` ให้ยึด **9 Unity 6.3 LTS skills** ใน `.agents/skills/unity-*` (`unity-csharp-scripting`, `unity-input-system`, `unity-physics`, `unity-animation`, `unity-scriptableobjects`, `unity-build-pipeline`, `unity-build-size`, `unity-navmesh`, `unity-tilemap-2d`) ควบคู่กับ `using-unity` และสกิลกลางที่คัดไว้ (`audio-design`, `camera-systems`, `card-game`, `create-game-assets`, `game-feel`, `game-ui-ux`, `game-visuals`, `input-systems`, `performance-optimization`, `router`, `shader-programming`, `steam-publish`)
  - **Unity C# & Scene Guardrails:** รักษา `.meta` และ GUID ให้ตรงเสมอ (ห้ามย้าย/เปลี่ยนชื่อไฟล์โดยไม่ย้าย `.meta`), หลีกเลี่ยง `GC.Alloc` ต่อเฟรมใน `Update`/`LateUpdate`, ใช้ `FindAnyObjectByType` แทน `FindObjectOfType` ที่เลิกใช้แล้ว, ปิด `raycastTarget = false` บน UI ที่ไม่รับคลิก, และตรวจรับทุกครั้งด้วย `check_unity_project.py` + `unity command --project-path d:\Arcane-Tavern\unity-client` (`script recompile`, `console status` = 0 errors, Play Mode verification)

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

## 4. กฎเหล็กสำหรับ Legendary Spell VFX (Web)

- รักษาคุณภาพและสเกลระดับ Doom โดยใช้ภาพประกอบและสัญลักษณ์เฉพาะการ์ดที่เจนขึ้นอย่างมีคุณภาพ ไม่ลดทอนภาพเดิมให้ดูด้อยลง และคงตัวตนของครีเชอร์จากอาร์ทเดิม
- อนิเมชั่นต้องมีหลายจังหวะที่เคลื่อนไหวจริง เช่น การก่อตัว การเคลื่อนไหวของตัวละคร/วัตถุ การเดินทางของเอฟเฟค และการตอบสนองขณะเกิดผล ไม่ใช่เพียงเลื่อน ขยาย หรือเฟดภาพนิ่ง พื้นหลังและเลเยอร์แสง/อนุภาคต้องมีชีวิตตามคอนเซปต์ โดยรักษาความลื่นไหลบนมือถือและรองรับ reduced motion
- ผลภาพต้องตรงกับ outcome จริงของ engine: จำนวนและเป้าหมายที่เกิดขึ้นจริง จังหวะการเลือก/ยืนยัน เงื่อนไข และการสลับฝั่ง PvP โดยไม่เผยข้อมูลลับ และไม่ปรับ logic หรือค่าพลังโดยพลการ
- ตรวจ preview จาก renderer จริงและทดสอบเงื่อนไขเกี่ยวข้องก่อนอัปเว็บหลัก โดยทำตามขอบเขตการอนุมัติทีละใบของผู้ใช้

- **มาตรฐาน V2 (ปัจจุบัน):** เส้นพลังเวททุกใบต้องโค้งไหลอย่างต่อเนื่องและสมูท มีหัวคม ปลายแหลมเรียว หางแสงเคลื่อนตามทิศทาง (tapered magical ribbons / trails) มีเลเยอร์แกนแสงและประกาย โดยไม่ใช้เส้นตรงแข็ง ๆ หรือเส้นหนาปลายตัดเป็นเอฟเฟกต์หลัก
- **Motion ที่มีชีวิต:** ตัวละครต้องมีการขยับอวัยวะหรือชิ้นส่วน เช่น กาง/กระพือปีก ขนและผ้าพลิ้ว; วัตถุควรประกอบ เปิด หมุน หรือคลี่จริงตามคอนเซปต์ ก่อนปล่อยพลังเดินทางไปยังเป้าหมายจริงและแสดง impact ที่ชัดเจน ไม่ทำเพียงภาพนิ่งซ้อนกันหรือเคลื่อนรูปทั้งภาพ
- **การตรวจคุณภาพ:** ดูคลิปจาก renderer จริงเทียบมาตรฐาน V2 ของกวาดล้างบาปแห่งวิหารศักดิ์สิทธิ์และสารเตือนจากเหล่ามหาเทวทูตแห่งอีเดน ทั้ง desktop/mobile; ถ้าไม่ถึงมาตรฐาน อย่าอัปเว็บจนกว่าปรับและตรวจผ่าน รักษาผลจริงของ engine และข้อมูลลับ PvP เสมอ

- **กฎเหล็กเพิ่ม (24 ธ.ค. 2569): ห้ามอนิเมชั่นดูแข็งหรือเหมือนเลื่อนรูปนิ่ง** ใช้จังหวะเร่งและผ่อนอย่างเป็นธรรมชาติ (ease-in/out), anticipation, follow-through และ secondary motion ให้ชิ้นส่วนสัมพันธ์กันตามแรงและทิศทาง ไม่หยุดค้างโดยไม่มีชีวิต ไม่กระโดดเปลี่ยนท่าฉับพลัน ให้พลังเวทไหล เกิดเกลียว คลื่น และประกายตามการเคลื่อนที่จริง พร้อม impact และการสลายตัวอย่างลื่นไหล ตรวจจากคลิปเคลื่อนไหวจริงทั้ง desktop/mobile ไม่ตัดสินจากภาพนิ่ง หากผู้ใช้เห็นว่ายังแข็ง ให้แก้และขออนุมัติพรีวิวใหม่ก่อนขึ้นเว็บหลัก
