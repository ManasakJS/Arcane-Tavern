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

## 2. สรุปผลรวม: Baseline vs Final Kept State (หลังจบ Rounds 1–4 + Tier 1 + Tier 2 + #9b Core Engine Split)

| มิติการวัด (Metric) | Baseline (เดิม) | หลัง Round 9 (Tier 2 + SW) | หลัง Round 10 (#9b Core Engine Split) | ส่วนต่างสุทธิ vs Baseline | ผลตัดสิน |
| --- | ---: | ---: | ---: | ---: | :---: |
| **Initial Critical JS + CSS (gzip)** (`index.html`) | `1,400.70 KB` | `404.30 KB` (`-71.1%`) | **`204.77 KB`** | **`-1,195.93 KB (-85.4%)`** | **KEEP** |
| **Initial Critical JS + CSS (raw)** (`index.html`) | `5,947.08 KB` | `1,465.91 KB` (`-75.4%`) | **`740.11 KB`** | **`-5,206.97 KB (-87.6%)`** | **KEEP** |
| **Initial Critical JS Only (gzip)** | `1,363.75 KB` | `382.59 KB` (`-71.9%`) | **`183.06 KB`** | **`-1,180.69 KB (-86.6%)`** | **KEEP** |
| **Initial Critical JS Only (raw — ภาระ V8 parse)** | `5,755.66 KB` | `1,334.47 KB` (`-76.8%`) | **`608.68 KB`** | **`-5,146.98 KB (-89.4%)`** | **KEEP** |
| **`App-*.js` Chunk (raw / gzip)** | `4,142.76 / 934.48 KB` | `1,100.96 / 309.95 KB` | **`375.17 / 110.42 KB`** | **`-90.9% raw / -88.2% gzip`** | **KEEP** |
| **Total Cold Boot รวม `card-catalog.json` (gzip)** | `1,400.70 KB` | `654.61 KB` (`-53.3%`) | **`456.77 KB`** (`204.77 + 252.00`) | **`-943.93 KB (-67.4%)`** | **KEEP** |
| **Total Cold Boot รวม `card-catalog.json` (raw)** | `5,947.08 KB` | `3,103.75 KB` (`-47.8%`) | **`2,384.17 KB`** (`740.11 + 1,644.06`) | **`-3,562.91 KB (-59.9%)`** | **KEEP** |
| **`aiWorker.js` Chunk (raw)** | `2,681.37 KB` | `846.65 KB` | **`860.69 KB`** | **`-1,820.68 KB (-67.9%)`** | **KEEP** |
| **`aiWorker.js` Chunk (gzip)** | `522.59 KB` | `234.92 KB` | **`239.04 KB`** | **`-283.55 KB (-54.3%)`** | **KEEP** |
| **Preloaded `vendor-three / firebase / motion` หน้าแรก** | `true / true / true` | `false / false / false` | **`false / false / false`** | **ตัดออกจาก Critical Path หมด** | **KEEP** |
| **Vite Transformed Modules (เวลา Build)** | `5,151 modules` | `3,339 modules` | **`3,344 modules`** | **`-1,807 modules (-35.1%)`** | **KEEP** |
| **Card Art (`public/card-art/`, 1,743 ใบ)** | `200.10 MB` (`>250KB: 34`) | `169.13 MB` (`>250KB: 0`) | **`169.13 MB`** (`>250KB: 0`) | **`-30.97 MB (-15.5% รวม / -35.9% ในชุด >150KB)`** | **KEEP** |
| **BGM Audio Assets (`public/audio/bgm/`)** | `27,479.25 KB` | `7,381.46 KB` | **`7,381.46 KB`** | **`-20,097.79 KB (-73.1%)`** | **KEEP** |
| **3D Status VFX Textures** (`public/vfx/{freeze,wet,burn}`) | `4,163.22 KB` (9 PNG) | `2,214.48 KB` (9 WebP) | **`2,214.48 KB`** (9 WebP) | **`-1,948.74 KB (-46.8%)`** | **KEEP** |
| **Painterly Arena Assets** (`src/assets/arena-painterly`) | `3,860.79 KB` (16 files) | `1,539.24 KB` (16 WebP) | **`1,539.24 KB`** (16 WebP) | **`-2,321.55 KB (-60.1%)`** | **KEEP** |
| **รวม Static Media ที่ลดลง (BGM + VFX + Painterly + Card Art)** | `234.77 MB` | `180.00 MB` | **`180.00 MB`** | **`-54.77 MB (-23.3%)`** | **KEEP** |
| **`tickClock(250)` `players` / `board` Ref Stability** | `0% / 0%` (`23.68 ms`) | `100% / 100%` (`21.22 ms`) | **`100% / 100%` (`23.81 ms`)** | **`+100%` ref stability** | **KEEP** |
| **Mobile 3D Card Texture VRAM (`compactGpu`)** | `512×660` | `384×495` | **`384×495`** | **`-43.75%` GPU VRAM / ใบ** | **KEEP** |
| **`GameBoard-*.js` (gzip)** | `177.73 KB` | `186.72 KB` | `187.64 KB` | `+9.91 KB (+5.6%)*` | **KEEP\*** |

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

### Round 9 (Tier 2 + Lobby Cold-Boot & Warm-Boot Pass — 2026-12-30)
- **#5 Card Art Optimization (`public/card-art/`, 442 ไฟล์ > 150 KB):**
  - ปรับขนาด/บีบอัดเฉพาะไฟล์ `> 150 KB` จำนวน 442 ใบ ด้วย Pillow (`max 640×800`, รักษา `minShortEdge >= 480` ป้องกันภาพเบลอเมื่อ cover-crop, WebP `quality=87, method=6`, ตรวจ Keep/Revert รายไฟล์)
  - **ผลวัดจริง:** ชุด `> 150 KB` ลดจาก **`86.29 MB → 55.32 MB` (`-30.97 MB / -35.9%`, Keep `442/442`)**; รวมทั้ง 1,743 ใบลดจาก `200.10 MB → 169.13 MB`; ไฟล์ `> 250 KB` ลดจาก **`34 → 0` ใบ** (`> 150 KB` ลดจาก `442 → 64`)
- **#6 Deck Builder Pagination ([DeckBuilderModal.tsx](./src/components/DeckBuilderModal.tsx)):**
  - เปิดใช้ Pagination (`48` ใบ/หน้า) กับโหมด Deck Builder ด้วย (เหมือนโหมด Collection) พร้อมรีเซ็ต scroll & เลขหน้าเมื่อกรอง/ค้นหา ลด DOM nodes จาก ~3,000+ เหลือไม่กี่สิบโหนด
- **#7 Idle-Sleep Early-Out ใน 3D Status VFX ([FreezeVfx3D.tsx](./src/components/arena3d/FreezeVfx3D.tsx), [WetVfx3D.tsx](./src/components/arena3d/WetVfx3D.tsx), [BurnVfx3D.tsx](./src/components/arena3d/BurnVfx3D.tsx)):**
  - เพิ่ม `simActiveRef` O(1) early-out ใน `useFrame` ทั้ง 3 ระบบ, ซ่อน `InstancedMesh` (`shardsMeshRef` / `dropletInstRef` / `cindersMeshRef`) เมื่อไม่มีอนุภาค, เลิกสั่งอัปโหลด GPU vertex/instanceMatrix buffers 60Hz ตอนสนามนิ่ง และย้ายการรวบรวมการ์ดติด Burn ใน `BurnVfx3D` ไปทำใน `useEffect([gameState])` แทน `new Map()` 60 ครั้ง/วินาที
- **#8 Mobile 3D Card Texture VRAM ([cardTextureCache.ts](./src/components/arena3d/cardTextureCache.ts), [ArenaCards3D.tsx](./src/components/arena3d/ArenaCards3D.tsx), [Arena3DCanvas.tsx](./src/components/arena3d/Arena3DCanvas.tsx)):**
  - เพิ่ม `CARD_TEX_COMPACT` (`384×495`) เฉพาะโหมดมือถือ `compactGpu` (Desktop คง `512×660` คมชัดเท่าเดิม) ลด GPU VRAM ต่อการ์ด 3D บนมือถือลง **`-43.75%`**
- **#9 (Low-Risk) Lobby Cold-Boot Split & Non-Blocking Fonts ([lobbyLazyModules.ts](./src/store/lobbyLazyModules.ts), [lobbyLazyModules.browser.ts](./src/store/lobbyLazyModules.browser.ts), [matchAiBundle.ts](./src/store/matchAiBundle.ts), [pveActionHelpers.ts](./src/engine/pveActionHelpers.ts), [useGameStore.ts](./src/store/useGameStore.ts), [aiWorkerClient.ts](./src/workers/aiWorkerClient.ts), [localBotReplay.ts](./src/storage/localBotReplay.ts), [PveCampaign.tsx](./src/components/PveCampaign.tsx), [arenaPrewarm.ts](./src/components/arena3d/arenaPrewarm.ts), [vite.config.ts](./vite.config.ts), [index.html](./index.html)):**
  - ใช้ Dual-Target Browser Swap แยก `matchAiBundle` (`121.82 KB / 37.73 KB gz`), `cardPractice` (`22.91 KB / 6.12 KB gz`), และ `pve-npc-decks.json` (`100.55 KB`) ออกจาก `App.js` หน้า Lobby พร้อม prewarm ใน Lobby Idle Step 1 และคง Node/Server/Vitest แบบ synchronous 100%; ปรับ Google Fonts ใน `index.html` เป็น non-render-blocking (`rel="preload" as="style"` + `<noscript>`)
  - **ผลวัดจริง:** Initial Critical JS+CSS (gzip) ลดจาก `444.23 KB → 404.30 KB` (**`-39.93 KB`**, สะสม **`-71.1%`** vs Baseline); Cold Boot `+JSON` (gzip) ลดจาก `694.55 KB → 654.61 KB` (**`-53.3%`** vs Baseline)
- **#11 Immutable Hash-Only Service Worker Cache ([public/sw.js](./public/sw.js)):**
  - แคชเฉพาะ `/assets/*` (content-hashed) และ `/data/card-catalog.json?v=*` พร้อมลบแคตตาล็อกเวอร์ชันเก่าและจำกัดขนาดแคชไม่เกิน 120 รายการ โดยไม่แคช `index.html`, `/api/*`, `/ws`, หรือข้อมูลบัญชี
- **Verdict:** **KEEP**

### Round 10 (#9b แยก Core Match Reducer & Effects ออกจาก `App.js` เต็มรูปแบบ — 2026-12-30)
- **สกัด Zero-Dep Leaf Modules สำหรับฝั่ง Lobby ([comboRecipeData.ts](./src/engine/comboRecipeData.ts), [manaBasics.ts](./src/engine/manaBasics.ts), [seatPriority.ts](./src/engine/seatPriority.ts)):**
  - แยก constant สูตรคอมโบ (`FROST_COMBO_RECIPES`, `FROST_AVATAR_RITUAL`, `LEVIATHAN_PIECES`, `LEVIATHAN_COMBO`) ออกจาก `frostWave.ts` / `glojoConfirmed.ts` (ซึ่งเคยดึง `effects.ts` + `validation.ts` เข้า `CardView.tsx`), แยก `MANA_COLOR_ORDER` / `createEmptyManaPool` / `cloneManaPool` ออกจาก `mana.ts` และแยก `isGrayV2AutoTurn` / `grayV2ActingSeat` / `isAiPriority` ออกจาก `grayV2Timeline.ts`
  - ตัด barrel imports `@/engine` ใน [CardView.tsx](./src/components/CardView.tsx), [LobbyScreen.tsx](./src/components/LobbyScreen.tsx), [vfxBus.ts](./src/vfx/vfxBus.ts) ไปใช้ leaf modules โดยตรง
- **Dual-Target Core Match Engine Lazy Bridge ([matchEngineBundle.ts](./src/store/matchEngineBundle.ts), [lobbyLazyModules.ts](./src/store/lobbyLazyModules.ts), [lobbyLazyModules.browser.ts](./src/store/lobbyLazyModules.browser.ts), [useGameStore.ts](./src/store/useGameStore.ts), [useAuthStore.ts](./src/store/useAuthStore.ts), [App.tsx](./src/App.tsx), [PveCampaign.tsx](./src/components/PveCampaign.tsx), [arenaPrewarm.ts](./src/components/arena3d/arenaPrewarm.ts)):**
  - แยก `reducer.ts`, `effects.ts`, `validation.ts`, `combat.ts`, `pveActionHelpers.ts` และกลไกเฉพาะแมตช์ทั้งหมด (รวมถึง `pve-npc-decks.json` ที่เคยติดพ่วงมากับ `reducer.ts → pveObjectives.ts`) ออกไปเป็น lazy match chunks (`redGbr-*.js` `582.32 kB / 170.47 kB gz`, `reducer-*.js` `80.30 kB / 24.69 kB gz`, `pve-npc-decks-*.js` `68.76 kB / 8.36 kB gz`) โดยคง Node `server/` และ Vitest แบบ synchronous 100%
  - Prewarm อัตโนมัติใน Lobby Idle Step 1 (`arenaPrewarm.ts`), `PveCampaign`, `connectOnline`, `tryAutoReconnectOnline`, `joinQuickMatch`, `createPrivateRoom`, `joinPrivateRoom` และรองรับ 0ms cold click + FIFO message buffering สำหรับข้อความ Online ที่มาถึงก่อน chunk โหลดเสร็จ
- **ผลวัดจริง vs ก่อน Round 10 และ vs Baseline:**
  - **`App-*.js`:** `1,100.96 KB → 375.17 KB raw` (**`-725.79 KB / -65.9%`**) | `309.95 KB → 110.42 KB gzip` (**`-199.53 KB / -64.4%`**)
  - **Initial Critical JS+CSS (gzip):** `404.30 KB → 204.77 KB` (**`-199.53 KB` เพิ่มเติม**, สะสม **`-85.4%`** vs Baseline `1,400.70 KB`)
  - **Initial Critical JS Only (raw — ภาระ V8 parse):** `1,334.47 KB → 608.68 KB` (สะสม **`-89.4%`** vs Baseline `5,755.66 KB`)
  - **Total Cold Boot รวม `card-catalog.json` (gzip):** `654.61 KB → 456.77 KB` (สะสม **`-67.4%`** vs Baseline)
- **Verdict:** **KEEP**

---

## 5. เราสามารถทำให้ดีขึ้นได้อีกไหม? (Remaining Roadmap — Tier 3)

หลังจากปิด **Tier 1 (4/4)**, **Tier 2 (4/4)**, **#9 & #9b (แยก AI + Core Match Reducer & Effects ออกจาก `App.js` ครบหมด)** และ **#11 Immutable SW Cache** จนลด Initial Critical JS+CSS เหลือ **`204.77 KB gzip` (`-85.4%`)** แล้ว รายการขนาดใหญ่ที่เหลืออยู่มี 1 รายการหลัก:

| # | รายการปรับปรุงที่เหลือ | สภาพปัจจุบัน (วัดจริง) | ผลลัพธ์ที่คาดว่าจะได้ |
| :-: | --- | --- | --- |
| **10** | **ปรับบีบอัด VFX Sprite Sheets & Cutscene Videos** | `src/vfx/*.webp` มี **`44` ไฟล์ > 1 MB (รวม `103.73 MB`)**; `public/vfx/*.mp4` มี **`221` ไฟล์ (`189.56 MB`)** | ลดโหลดวิดีโอ/สไปรท์เอฟเฟกต์ลง **`30–50%`** (เช่นทำ variant สำหรับมือถือ โดยคงมาตรฐาน Legendary VFX V2) |
