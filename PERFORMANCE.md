# PERFORMANCE.md — Arcane Tavern Performance Ledger & Optimization Roadmap

> บันทึกผลการวัดประสิทธิภาพเกม **Arcane Tavern** แบบเปรียบเทียบจริง (**Before vs After**) ด้วยสคริปต์วัดผลอัตโนมัติ ([scripts/perf-benchmark.mjs](./scripts/perf-benchmark.mjs)) เพื่อยืนยันว่าทุกการปรับปรุงทำให้เกม **เบาขึ้น โหลดไวขึ้น และลื่นขึ้นจริง** — หากการปรับใดทำให้แย่ลงจะ Revert กลับใช้ของเดิมทันที

---

## 1. วิธีรันการวัดผลและเปรียบเทียบซ้ำ (Repeatable Benchmark Harness)

เครื่องมือวัดผลถูกสร้างไว้ถาวรในโปรเจกต์เพื่อใช้เป็น Regression Gate ก่อนปรับแต่งรอบถัดไปทุกครั้ง:

- **สคริปต์หลัก:** [scripts/perf-benchmark.mjs](./scripts/perf-benchmark.mjs)
- **สคริปต์วัด Runtime (`createMatch` & `tickClock`):** [scripts/perf-runtime-bench.ts](./scripts/perf-runtime-bench.ts) (รันผ่าน [scripts/vitest.perf.config.ts](./scripts/vitest.perf.config.ts))
- **ค่าฐานตั้งต้น (Baseline Snapshot):** [scripts/perf-baseline.json](./scripts/perf-baseline.json)

```powershell
# 1. สร้าง production build ก่อนวัดผล
npm.cmd run build:all

# 2. เทียบผลปัจจุบันกับ Baseline (ครบทั้ง Bundle, Card Catalog, Assets และ Runtime)
node scripts/perf-benchmark.mjs --compare

# 3. เทียบเฉพาะ Bundle + Assets แบบรวดเร็ว (< 1 วินาที)
node scripts/perf-benchmark.mjs --bundles-only --compare

# 4. บันทึก Baseline ใหม่ (ใช้เฉพาะเมื่อยอมรับเวอร์ชันปัจจุบันเป็นฐานใหม่แล้ว)
node scripts/perf-benchmark.mjs --save-baseline
```

**กติกา Keep / Revert:**
- ทุกการเปลี่ยนแปลงต้องผ่าน `tsc --noEmit`, `tsc -p tsconfig.server.json --noEmit`, `npm.cmd run build:all` และชุดทดสอบที่เกี่ยวข้อง (`0 Errors / 0 Failed / 0 Skipped`)
- สำหรับไฟล์ภาพ/เสียง/เท็กซ์เจอร์: ใช้เกณฑ์ตรวจรายไฟล์ — เก็บไฟล์ใหม่เฉพาะเมื่อขนาดเล็กลงจริงและไม่ลดทอนคุณภาพภาพ/เสียง หากไม่ดีขึ้นให้คงของเดิม
- ห้ามลดทอนคุณภาพภาพของ Legendary Spell VFX (มาตรฐาน V2) หรือแก้ค่าพลัง/เด็ค และต้องรักษา Pure Engine Boundary บน Node.js (`server/` + `tsconfig.server.json`) แบบ synchronous 100%

---

## 2. สรุปผลรวม: Baseline vs Final Kept State (หลังจบ Rounds 1–4 + Tier 1 ทั้ง 4 รายการ)

| มิติการวัด (Metric) | Baseline (เดิม) | หลัง Rounds 1–4 | หลัง Tier 1 (ปัจจุบัน) | ส่วนต่างสุทธิ vs Baseline | ผลตัดสิน |
| --- | ---: | ---: | ---: | ---: | :---: |
| **Initial Critical JS + CSS (gzip)** (`index.html`) | `1,400.70 KB` | `924.74 KB` (`-34.0%`) | **`444.23 KB`** | **`-956.47 KB (-68.3%)`** | **KEEP** |
| **Initial Critical JS + CSS (raw)** (`index.html`) | `5,947.08 KB` | `4,063.78 KB` (`-31.7%`) | **`1,603.11 KB`** | **`-4,343.97 KB (-73.0%)`** | **KEEP** |
| **Initial Critical JS Only (gzip)** | `1,363.75 KB` | `895.98 KB` (`-34.3%`) | **`422.64 KB`** | **`-941.11 KB (-69.0%)`** | **KEEP** |
| **Initial Critical JS Only (raw — ภาระ V8 parse)** | `5,755.66 KB` | `3,872.36 KB` (`-32.7%`) | **`1,472.69 KB`** | **`-4,282.97 KB (-74.4%)`** | **KEEP** |
| **Total Cold Boot รวม `card-catalog.json` (gzip)** | `1,400.70 KB` | `924.74 KB` | **`694.55 KB`** (`444.23 + 250.32`) | **`-706.15 KB (-50.4%)`** | **KEEP** |
| **Total Cold Boot รวม `card-catalog.json` (raw)** | `5,947.08 KB` | `4,063.78 KB` | **`3,240.94 KB`** (`1,603.11 + 1,637.84`) | **`-2,706.14 KB (-45.5%)`** | **KEEP** |
| **`aiWorker.js` Chunk (raw)** | `2,681.37 KB` | `2,681.37 KB` | **`846.65 KB`** | **`-1,834.72 KB (-68.4%)`** | **KEEP** |
| **`aiWorker.js` Chunk (gzip)** | `522.59 KB` | `522.59 KB` | **`234.92 KB`** | **`-287.67 KB (-55.0%)`** | **KEEP** |
| **Preloaded `vendor-three / firebase / motion` หน้าแรก** | `true / true / true` | `false / false / false` | **`false / false / false`** | **ตัดออกจาก Critical Path หมด** | **KEEP** |
| **Vite Transformed Modules (เวลา Build)** | `5,151 modules` | `5,151 modules` | **`3,334 modules`** | **`-1,817 modules (-35.3%)`** | **KEEP** |
| **BGM Audio Assets (`public/audio/bgm/`)** | `27,479.25 KB` | `27,479.25 KB` | **`7,381.46 KB`** | **`-20,097.79 KB (-73.1%)`** | **KEEP** |
| **3D Status VFX Textures** (`public/vfx/{freeze,wet,burn}`) | `4,163.22 KB` (9 PNG) | `2,214.48 KB` (9 WebP) | **`2,214.48 KB`** (9 WebP) | **`-1,948.74 KB (-46.8%)`** | **KEEP** |
| **Painterly Arena Assets** (`src/assets/arena-painterly`) | `3,860.79 KB` (16 files) | `1,539.24 KB` (16 WebP) | **`1,539.24 KB`** (16 WebP) | **`-2,321.55 KB (-60.1%)`** | **KEEP** |
| **รวม Static Media ที่ลดลง (BGM + VFX + Painterly)** | `35,503.26 KB` | `31,232.97 KB` | **`11,135.18 KB`** | **`-24,368.08 KB (-68.6% / -23.8 MB)`** | **KEEP** |
| **`tickClock(250)` `players` / `board` Ref Stability** | `0% / 0%` | `100% / 100%` | **`100% / 100%`** | **`+100%` (หยุดโคลนไม่จำเป็น)** | **KEEP** |
| **`GameBoard-*.js` (gzip)** | `177.73 KB` | `184.47 KB` | `184.44 KB` | `+6.71 KB (+3.8%)*` | **KEEP\*** |

> \* **หมายเหตุเชิงโปร่งใส:**
> 1. **Cold Boot รวม `card-catalog.json`:** แม้จะนับขนาด `public/data/card-catalog.json` (`250.32 KB gzip`) รวมเข้ากับ `Initial Critical JS+CSS` (`444.23 KB gzip`) เป็น **`694.55 KB gzip`** ก็ยัง **เล็กกว่าก่อนทำ Tier 1.1 (`738.66 KB gzip`) ถึง `-44.11 KB gzip`** และ **เล็กกว่า Baseline ครึ่งหนึ่ง (`-50.4%`)** แถมในมุมเบราว์เซอร์ยังมีข้อได้เปรียบ 3 ต่อ: (ก) ลด JS ที่ V8 ต้อง parse/compile ลง **`-74.4%`** (JSON ถูก parse ด้วย native C++ `Response.json()`), (ข) `<link rel="preload" as="fetch">` ดาวน์โหลดขนานกับ `App`/`Locale` ตั้งแต่ `t=0ms` ไม่มี network waterfall และแคชแยกอิสระด้วย `?v=<sha256>` ข้าม code deploy, (ค) เลิกฝังข้อมูลการ์ดซ้ำใน `aiWorker.js` (`2,681 KB → 846 KB`, `-68.4%`)
> 2. `GameBoard-*.js` เพิ่มขึ้นสุทธิ `+6.71 KB gzip` เพราะย้าย `BoardMinionToken` (`~12 KB gzip`) ออกจากหน้าแรกไปไว้ใน `GameBoard` (ซึ่งถูก Idle-Prewarm ตอนอยู่ Lobby) แล้วชดเชยด้วย Lazy `GameOverModal` (`-5.14 KB gzip`)
> 3. `tickClock x200`: เพิ่มเวลาตรวจสอบความเท่ากันของ status เพียง `+0.017 ms/tick` (`23.68 ms → 27.06 ms` ต่อ 200 ticks) เพื่อแลกกับการหยุดโคลน object และหยุด React/Three.js re-render 4×/วินาที (`playersRefStable = 100%`, `boardRefStable = 100%`)

---

## 3. แผนและการดำเนินงาน Tier 1 (Recorded Plan & Execution Status)

| รหัส | งานในแผน Tier 1 | สถานะ | ผลลัพธ์จริงที่วัดได้ | ผลตัดสิน |
| :-: | --- | :-: | --- | :-: |
| **Tier 1.4** | แปลง BGM fallback `.wav` 3 เพลง (`24.16 MB`) → `.mp3` 192kbps | **DONE** | `24,741.4 KB → 4,643.6 KB` (**`-81.2% / -19.63 MB`**), รวม BGM ลด `-73.1%` | **KEEP** |
| **Tier 1.3** | ย้าย `src/components/card-art/` (1,743 ไฟล์) → `public/card-art/` + Auto-generated Manifest | **DONE** | ลด Vite modules `-1,744` โมดูล, ตัดตาราง URL ออกจาก bundle หน้าแรก | **KEEP** |
| **Tier 1.2** | แยก 54 โมดูล VFX Playback ออกจาก `useGameStore.ts` → Lazy `matchVfxPlayback.ts` | **DONE** | ร่วมกับ 1.3 ลด Initial JS+CSS gzip `924.74 KB → 738.66 KB` (**`-186.08 KB`**) และแยก `sevenFallingStars` (`307 KB`) + `legendaryAnimationPolicy` (`90 KB`) + `matchVfxPlayback` (`89 KB`) ออกนอกหน้าแรก | **KEEP** |
| **Tier 1.1** | แยก Card Catalog JSON (75 ไฟล์) → External `public/data/card-catalog.json` (Browser & `aiWorker`) พร้อมคง Node/Server synchronous | **DONE** | Initial JS raw `3,464 → 1,472 KB`, Cold Boot `+JSON` gzip `738.66 → 694.55 KB` (**`-44.11 KB`**), `aiWorker.js` `2,681 → 846 KB` (**`-68.4%`**) | **KEEP** |

---

## 4. บันทึกการทดลองรายรอบ (Experiment Log)

### Round 1 — แก้ `vendor-three` Preload Leak, Lazy Firebase Auth และแยก `BoardMinionToken`
- **การแก้ไข:** ปักหมุด `vite/preload-helper` & `commonjsHelpers` ใน `vendor-react` ([vite.config.ts](./vite.config.ts)), ทำ Lazy `firebase/app` + `firebase/auth` ([src/auth/firebaseClient.ts](./src/auth/firebaseClient.ts), [src/store/useAuthStore.ts](./src/store/useAuthStore.ts)) และแยก [src/components/BoardMinionToken.tsx](./src/components/BoardMinionToken.tsx) ออกจาก [src/components/CardView.tsx](./src/components/CardView.tsx)
- **ผลวัดจริง vs Baseline:** Initial JS+CSS (gzip) `1,400.70 → 1,004.38 KB` (**`-28.3%`**); ตัด `vendor-three`, `vendor-firebase`, `vendor-motion` ออกจาก `index.html` ทั้งหมด
- **Verdict:** **KEEP**

### Round 2 — Lazy-Load Modals / Secondary Screens ใน Lobby และ `GameOverModal`
- **การแก้ไข:** แยก `GlojoReview`, `TutorialScreen`, `HowToPlayModal`, `AuthModal` ([src/App.tsx](./src/App.tsx)), `PackShop`, `DeckBuilderModal`, `BotMatchSetupModal`, `OnlineLobbyModal` ([src/components/LobbyScreen.tsx](./src/components/LobbyScreen.tsx), [src/components/HeroSelectModal.tsx](./src/components/HeroSelectModal.tsx)), และ `GameOverModal` ([src/components/GameBoard.tsx](./src/components/GameBoard.tsx)) เป็น `React.lazy` + Conditional Mount
- **ผลวัดจริง (สะสม R1+R2 vs Baseline):** Initial JS+CSS (gzip) `1,400.70 → 924.74 KB` (**`-34.0%`**)
- **Verdict:** **KEEP**

### Round 3 — หยุด `tickClock(250)` Re-Render Storm และลด GC ในเกม
- **การแก้ไข:** รักษา reference ของ `displayState.players` / `board` ใน [src/store/useGameStore.ts](./src/store/useGameStore.ts), เปลี่ยน `AppContent` เป็น primitive selector + conditional targeting listener ([src/App.tsx](./src/App.tsx)), ห่อ `React.memo` บน [Arena3DCanvas.tsx](./src/components/arena3d/Arena3DCanvas.tsx) + [Battlefield.tsx](./src/components/Battlefield.tsx) (ข้าม clock-only ticks) + `CardView`/`BoardMinionToken`/`CardArtSvg`/`ChessClockBar`, และย้าย closure `spawnPointSplash` ออกจาก `useFrame` ใน [WetVfx3D.tsx](./src/components/arena3d/WetVfx3D.tsx)
- **ผลวัดจริง:** `playersRefStable`: **`0% → 100%`**, `boardRefStable`: **`0% → 100%`**
- **Verdict:** **KEEP**

### Round 4 — แปลง 3D Status VFX & Painterly Arena Textures เป็น WebP (23/23 ไฟล์)
- **การแก้ไข:** แปลง 9 ไฟล์ใน `public/vfx/{freeze,wet,burn}/` (ใช้ **Lossless WebP 100%** สำหรับ Normal/Data Map และ `q=92` สำหรับ Color/Alpha Atlas) และ 14 ไฟล์ใน `src/assets/arena-painterly/` (`q=90`) พร้อมอัปเดต shader registries และเทสต์
- **ผลวัดจริง:** Status VFX `4,163.22 → 2,214.48 KB` (**`-46.8%`**), Painterly Arena `3,860.79 → 1,539.24 KB` (**`-60.1%`**) — รวม **`-4.27 MB (-53.2%)`** เล็กลงทุกไฟล์ `23/23`
- **Verdict:** **KEEP**

### Round 5 (Tier 1.4) — แปลง BGM Fallback `.wav` → `.mp3` (192kbps, 48kHz)
- **สาเหตุที่ตรวจพบ:** ไฟล์ fallback `.wav` 3 เพลงใน `public/audio/bgm/` (`bards-tale.wav`, `castle-theme.wav`, `emerald-tower.wav`) มีขนาดรวมถึง `24.16 MB` (Safari/iOS ที่ไม่รองรับ `.ogg` ต้องโหลด 7–9 MB ต่อเพลง)
- **การแก้ไข:**
  - แปลงทั้ง 3 เพลงเป็น `.mp3` 192kbps 48kHz (`bards-tale.mp3` `1,745.8 KB`, `castle-theme.mp3` `1,303.6 KB`, `emerald-tower.mp3` `1,594.2 KB`) และลบ `.wav` เดิม
  - อัปเดต [src/audio/bgm.ts](./src/audio/bgm.ts) (`['.ogg', '.mp3']`) และ [src/audio/bgm.test.ts](./src/audio/bgm.test.ts)
- **ผลวัดจริง:** 3 ไฟล์ fallback `24,741.4 KB → 4,643.6 KB` (**`-81.2% / -19.63 MB`**); โฟลเดอร์ `public/audio/bgm/` รวม `27,479.25 KB → 7,381.46 KB` (**`-73.1%`**); `bgm.test.ts` ผ่าน `5/5`
- **Verdict:** **KEEP**

### Round 6 (Tier 1.3) — ย้าย 1,743 ไฟล์ภาพการ์ดออกนอก `import.meta.glob` สู่ `public/card-art/` + Auto Manifest
- **สาเหตุที่ตรวจพบ:** `cardArtRegistry.ts` ใช้ `import.meta.glob('./card-art/*.webp', { eager: true })` ทำให้ Rollup ต้อง transform โมดูลเพิ่ม `1,744` โมดูล และฝังตาราง URL 1,743 รายการไว้ใน bundle หน้าแรก
- **การแก้ไข:**
  - ย้าย `src/components/card-art/` (`1,732` `.webp` + `11` `.fitted.webp`) → `public/card-art/`
  - สร้าง [scripts/gen-card-art-manifest.mjs](./scripts/gen-card-art-manifest.mjs) เพื่อสร้าง [src/components/cardArtManifest.ts](./src/components/cardArtManifest.ts) (`26.5 KB` แบบ compact space-delimited `Set`) และผูกเข้า `prebuild` ใน [package.json](./package.json)
  - ปรับ [src/components/cardArtRegistry.ts](./src/components/cardArtRegistry.ts) ให้ resolve `${BASE_URL}card-art/${cardId}.webp` (รองรับทั้ง `/` และ `VITE_SPARK=1` `/Arcane-Tavern-Web/`) และปรับ [src/vfx/millionYearVfx.ts](./src/vfx/millionYearVfx.ts) ให้เรียก `getCardIllustrationUrl(...)` แทน static import
- **ผลวัดจริง:** โมดูลที่ Vite transform ลดทันที **`5,151 → 3,407` (`-1,744` โมดูล)**; ตัดตาราง asset URL ออกจาก entry JS โดยคงพฤติกรรม `fitted` และ `GRAY_ART_CARRYOVERS` ครบ 100%
- **Verdict:** **KEEP**

### Round 7 (Tier 1.2) — แยก 54 โมดูล Match VFX Playback ออกจาก `useGameStore.ts`
- **สาเหตุที่ตรวจพบ:** [src/store/useGameStore.ts](./src/store/useGameStore.ts) static-import โมดูล VFX 54 ไฟล์ (`631 KB` TS + `130` `.webp` asset URLs) เพื่อเล่นคิวแอนิเมชันเฉพาะตอนอยู่ในแมตช์ ทำให้หน้า Lobby แบกโค้ด VFX ทั้งหมดติดมาด้วย
- **การแก้ไข:**
  - ย้าย pure log/state query helpers (`fateFaceLabel`, `fateGuessResults`, `sunDiceOutcome`, `gardenBankDelta`, `updateGardenVisualReserve`) ไปไว้ใน [src/vfx/vfxStateQueries.ts](./src/vfx/vfxStateQueries.ts) และ re-export กลับใน `fateOfSun.ts`, `sunDice.ts`, `edenGarden.ts`
  - แยกคิวแอนิเมชันแมตช์ทั้งหมดออกไปเป็น Lazy Chunk [src/store/matchVfxPlayback.ts](./src/store/matchVfxPlayback.ts)
  - ให้ [src/store/useGameStore.ts](./src/store/useGameStore.ts) commit state/log แบบ synchronous แล้วเรียก `loadedMatchVfxPlayback ?? (await loadMatchVfxPlayback())` พร้อม `preloadMatchVfxPlayback()` ตอนเริ่มแมตช์และใน Lobby Idle Prewarm Step 1 ([src/components/arena3d/arenaPrewarm.ts](./src/components/arena3d/arenaPrewarm.ts))
- **ผลวัดจริง (สะสม R6+R7 vs R1–R4):**
  - Initial Critical JS+CSS (gzip): `924.74 KB → 738.66 KB` (**`-186.08 KB`** เพิ่มเติม, สะสม `-47.3%` vs Baseline)
  - แยก `sevenFallingStars` (`307.2 KB / 105.4 KB gz`), `legendaryAnimationPolicy` (`90.2 KB / 30.4 KB gz`), `matchVfxPlayback` (`89.3 KB / 23.5 KB gz`), `bloodContract` (`14.9 KB / 6.5 KB gz`) ออกเป็น Lazy Chunks เฉพาะตอนเล่นแมตช์
- **Verdict:** **KEEP**

### Round 8 (Tier 1.1) — แยก Card Catalog (75 JSON) สู่ External `public/data/card-catalog.json` (Dual-Target Browser/Node)
- **สาเหตุที่ตรวจพบ:** `cardRegistry.ts` static-import ไฟล์ JSON ทั้งหมด 75 ไฟล์ (`2.73 MB` raw) ทำให้ถูกแปลงเป็น JS object literal ก้อนใหญ่ใน bundle หน้าแรก **และถูกฝังซ้ำทั้งก้อนอีกครั้งใน `aiWorker.js` (`2,681 KB`)**
- **การแก้ไข (Dual-Target Architecture — Zero Breakage on Server/Vitest):**
  - แยก data source เป็น [src/engine/cardCatalogSource.ts](./src/engine/cardCatalogSource.ts) (Node/Server/Vitest — synchronous 100% ผ่าน `tsconfig.server.json` & `build:server`) และ [src/engine/cardCatalogSource.browser.ts](./src/engine/cardCatalogSource.browser.ts) (Browser & Web Worker — 0 static JSON imports, `NEEDS_CATALOG_HYDRATION = true`)
  - สร้าง [scripts/gen-card-catalog.mjs](./scripts/gen-card-catalog.mjs) สร้าง `public/data/card-catalog.json` (`1,726` cards, `76` decks) + [src/engine/cardCatalogVersion.ts](./src/engine/cardCatalogVersion.ts) (SHA-256 hash `?v=d9a41259`) ผูกใน `prebuild`
  - ปรับ [src/engine/cardRegistry.ts](./src/engine/cardRegistry.ts) ให้รับข้อมูลจาก `./cardCatalogSource` และรองรับการ hydrate แบบ idempotent
  - ปรับ [vite.config.ts](./vite.config.ts) เพิ่มปลั๊กอิน `browserCardCatalogPlugin()` ทั้งใน `plugins` และ `worker.plugins`, พร้อม `<link rel="preload" as="fetch" crossorigin="anonymous">` สำหรับ `card-catalog.json?v=...` และ `<link rel="modulepreload">` สำหรับ `App` & `Locale` เพื่อดาวน์โหลดขนานตั้งแต่ `t=0ms` ไม่มี waterfall
  - ปรับ [src/main.tsx](./src/main.tsx) โหลดและ `hydrateCardCatalog()` ก่อน evaluate `App` & `Locale` (พร้อมหน้า retry TH/EN กรณีเน็ตหลุด)
  - ปรับ [src/workers/aiWorker.ts](./src/workers/aiWorker.ts) & [src/workers/aiWorkerClient.ts](./src/workers/aiWorkerClient.ts) ส่ง `INIT_CATALOG` จาก Main Thread เข้า Worker ทันทีหลังสร้าง (ไม่ต้องดาวน์โหลดหรือฝังซ้ำ)
- **ผลวัดจริง vs ก่อน Tier 1.1 และ vs Baseline:**
  - Initial Critical JS Only (raw): `3,334 KB → 1,472.69 KB` (**`-74.4%` vs Baseline**)
  - Initial Critical JS Only (gzip): `709.89 KB → 422.64 KB` (**`-69.0%` vs Baseline**)
  - Total Cold Boot รวม `card-catalog.json` (gzip): `738.66 KB → 694.55 KB` (**`-44.11 KB` ดีขึ้นแม้ใน Cold Boot**, สะสม **`-50.4%` vs Baseline**)
  - `aiWorker.js`: `2,681.37 KB → 846.65 KB` raw (**`-68.4%`**) | `522.59 KB → 234.92 KB` gzip (**`-55.0%`**)
  - `dist-server/index.mjs`: build ผ่านปกติใน `~1.1s` (ยังคง synchronous catalog ครบ 100%)
  - Regression test ใหม่ใน [performanceOptimizations.test.ts](./src/components/arena3d/performanceOptimizations.test.ts) ตรวจความตรงกัน 1:1 ระหว่าง `public/data/card-catalog.json` กับ `cardCatalogSource.ts`
- **Verdict:** **KEEP**

---

## 5. เราสามารถทำให้ดีขึ้นได้อีกไหม? (Remaining Roadmap — Tier 2 & Tier 3)

**ทำได้อีกครับ!** หลังจากปิด **Tier 1 ครบ 4/4 รายการ** จนลด Cold Boot ลงเกินครึ่ง (`-50.4%`), ลด JS ที่ต้อง parse ลง `-74.4%`, ลด `aiWorker` ลง `-68.4%` และลดสื่อคงที่ลง `-23.8 MB` แล้ว จุดที่ยังต่อยอดได้อีกแบ่งเป็น 2 ระดับ:

### Tier 2 — ผลกระทบปานกลาง (Runtime FPS / Mobile RAM / Scroll & Deck Builder ลื่นขึ้น)

| # | รายการปรับปรุง | สภาพปัจจุบัน (วัดจริง) | ผลลัพธ์ที่คาดว่าจะได้ |
| :-: | --- | --- | --- |
| **5** | **ปรับขนาด Card Art ที่ใหญ่เกิน 150–250 KB** | มีการ์ด **`34` ใบ > 250 KB (`14.79 MB`)** และ **`442` ใบ > 150 KB (`86.29 MB`)** จากทั้งหมด 1,743 ใบ (`200.1 MB`) | ลด bandwidth & RAM ตอนเลื่อนคลังการ์ด/เปิดแมตช์ลง **`~40–60%`** โดยคุมความละเอียดให้คมชัดที่ขนาดแสดงผลการ์ด (`512–640px`) |
| **6** | **เพิ่ม Pagination / Virtualization ในโหมด Deck Builder** | โหมด Collection ใน `DeckBuilderModal.tsx` มี Pagination แล้ว แต่โหมด Deck Builder (`!collection`) ยัง render การ์ดที่กรองได้ทั้งหมดพร้อมกัน | ลด DOM nodes จาก ~3,000+ เหลือ ~80 โหนด เปิดและพิมพ์ค้นหาใน Deck Builder ลื่นทันทีบนมือถือ |
| **7** | **Idle-Sleep Early-Out ใน `useFrame` ของ `FreezeVfx3D` / `WetVfx3D` / `BurnVfx3D`** | ทั้ง 3 ตัววนลูป particle pool ทุกเฟรม (60Hz) แม้ไม่มีสถานะหรือเอฟเฟกต์ทำงานอยู่ | ลด CPU 60Hz ตอนสนามนิ่งเหลือ `O(1)` (`~0.001 ms`) |
| **8** | **ลดขนาด Canvas ของ `cardTextureCache` เฉพาะมือถือ (`compactGpu`)** | ใช้ `512×660` เท่ากันทั้ง Desktop และมือถือ | ปรับเป็น `384×495` เฉพาะมือถือ ลด GPU VRAM ต่อการ์ด 3D ลง **`-44%`** |

### Tier 3 — สื่อขนาดใหญ่, Code-Splitting เชิงลึก และ Caching ขั้นสูง

| # | รายการปรับปรุง | สภาพปัจจุบัน (วัดจริง) | ผลลัพธ์ที่คาดว่าจะได้ |
| :-: | --- | --- | --- |
| **9** | **แยก Engine/AI Search ออกจาก `App.js` หน้า Lobby** | `App-*.js` ยังอยู่ที่ `1,239 KB raw / 350 KB gzip` เพราะ `useGameStore.ts` static-import `src/engine/ai.ts` และ engine ก้อนใหญ่ตั้งแต่หน้า Lobby | แยก `ai.ts` / match reducer เป็น chunk ที่โหลดตอนเข้าแมตช์ (หรือ prewarm ใน Lobby) ลด `App.js` หน้าแรกลงได้อีก **`~400–600 KB raw (~110–160 KB gzip)`** |
| **10** | **ปรับบีบอัด VFX Sprite Sheets & Cutscene Videos** | `src/vfx/*.webp` มี **`44` ไฟล์ > 1 MB (รวม `103.73 MB`)**; `public/vfx/*.mp4` มี **`221` ไฟล์ (`189.56 MB`)** | ลดโหลดวิดีโอ/สไปรท์เอฟเฟกต์ลง **`30–50%`** (เช่นทำ variant สำหรับมือถือ โดยคงมาตรฐาน Legendary VFX V2) |
| **11** | **Immutable Cache เฉพาะ `/assets/*` และ `/data/card-catalog.json?v=*` ใน `public/sw.js`** | ปัจจุบัน `public/sw.js` ไม่แคชไฟล์ใดๆ เลย | แคชเฉพาะไฟล์ที่มี Content Hash ใน `/assets/*` และเวอร์ชันแคตตาล็อก (ไม่แคช HTML/API/บัญชี) ทำให้เข้าเกมครั้งที่ 2 ขึ้นหน้า Lobby ใน **`< 150 ms`** |
