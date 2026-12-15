# Arcane Tavern — Unity 3D Client

Unity **6000.7.0f1** (URP 3D) client connecting to the Authoritative TypeScript/Node.js Game Server (`server/`).

> **Note for Auto-Deploy (`render.yaml`):**  
> Changes inside `unity-client/**`, `scripts/sync-unity-assets.ps1`, `scripts/build-unity-win64.ps1`, `builds/**`, `docs/**`, and `**/*.md` are excluded via Render `buildFilter.ignoredPaths`, so the web/server host never compiles or deploys Unity files.

---

## Quick Start for Teammates (วิธีเริ่มพัฒนาต่อสำหรับทีม)

1. **Prerequisites:**
   - **Unity Hub + Unity `6000.7.0f1`** (with *Windows Build Support (IL2CPP/Mono)* if building `.exe`)
   - **Node.js 20+**

2. **Install & Build Server Engine (จาก Root ของ Repo):**
   ```powershell
   npm.cmd ci
   npm.cmd run build:all
   ```

3. **Generate Card Art, Audio & Engine Catalog Data (ทำ 1 ครั้งหลัง Pull หรือเมื่อแก้การ์ด/เสียง):**
   > ภาพการ์ด (`StreamingAssets/CardArt/`) และไฟล์เสียง (`StreamingAssets/Audio/`) ขนาด ~695 MB ถูก `.gitignore` ไว้เพื่อไม่ให้ repo หนักเกินไป คำสั่งด้านล่างจะแปลงจาก `src/components/card-art/` และ `public/audio/` ให้ครบอัตโนมัติ
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\scripts\sync-unity-assets.ps1
   ```

4. **Open in Unity & Play:**
   - Open `unity-client/` in Unity Editor `6000.7.0f1`
   - Open scene `Assets/Scenes/TempleArena.unity`
   - Press **Play** — `LocalServerBootstrap.cs` automatically starts `dist-server/index.mjs` on `localhost:3001` and stops it cleanly when Play Mode exits.

5. **Optional Firebase Auth in Local Client:**
   - Set environment variable `ARCANE_FIREBASE_API_KEY` (or save `{ "apiKey": "..." }` to `%USERPROFILE%\AppData\LocalLow\DefaultCompany\ArcaneTavern\firebase_client_config.json`) — never commit API keys or service-account files.

6. **Build Standalone `.exe` + Windows Setup Installer:**
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\scripts\build-unity-win64.ps1
   ```
   Outputs to:
   - `builds/ArcaneTavern3D-Win64/ArcaneTavern3D.exe` (Portable folder + bundled `Server\node.exe`)
   - `builds/ArcaneTavern3D-Setup.exe` (Single-file Windows GUI Installer)
