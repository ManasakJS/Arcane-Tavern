> [!NOTE]
> **Historical Phase 1 Archive:** กติกาและขอบเขตด้านล่างเป็นบันทึกตั้งต้นของ Prototype Phase 1 (Hearthstone-style MVP) เท่านั้น  
> สำหรับสถานะและกติกาปัจจุบันของ **Arcane Tavern (7-Color Engine, 3D Arena, Online PvP, GLOJO Expansion)** กรุณาอ่านเอกสารหลักที่เป็น Source of Truth ดังนี้:
> - [GEMINI.md](./GEMINI.md) — Project-Level Agent Rules & Quality Gate
> - [PROGRESS.md](./PROGRESS.md) — Living Context, Module Index, Bug Audit Log & Backlog
> - [PROJECT.md](./PROJECT.md) — สถาปัตยกรรมเชิงลึก, Server Fog-of-War & Team Ownership Map

---

# Project Rules: 2D Collectible Card Game (Hearthstone-Style Prototype)

## 1. Tech Stack
- **Framework:** React 18+ with TypeScript (Vite)
- **Styling:** Tailwind CSS
- **Animations:** Framer Motion (mandatory for card hand fan, drag-and-drop, attack lunges, and damage shakes)
- **Icons/UI:** Lucide React
- **State Management:** Zustand (separated cleanly from pure game logic)

## 2. Core Architectural Rules (Strict Separation)
- **Pure Game Engine (`src/engine/`):** MUST be 100% pure TypeScript with zero React, DOM, or Framer Motion imports. All game state transitions must be deterministic functions.
- **Event Queue System (`src/engine/events.ts`):** Every action (playing a card, attacking, dealing damage, minion dying) must emit sequential `GameEvent` objects. The UI consumes and animates this event queue step-by-step so visual animations match logical outcomes.
- **Data-Driven Cards (`src/data/cards.json`):** Never hardcode card stats or effects inside UI components. All cards must follow the strict `CardDefinition` schema.

## 3. MVP Prototype Scope (Phase 1)
- **Mode:** 1v1 Single Player vs. Basic Heuristic AI Bot.
- **Heroes:** 30 Max Health each, Hero Power (2 Mana: Deal 1 damage to any target).
- **Mana:** Starts at 1/1, increases by 1 each turn up to 10/10.
- **Board:** Max 7 minions per side. Max 10 cards in hand (excess cards burn).
- **Keywords (Phase 1):** `TAUNT` (must be attacked first), `CHARGE` (can attack immediately), `BATTLECRY` (triggers when played from hand).
- **Assets:** Use clean CSS/SVG card frames with procedural gradient/icon placeholders for card art so no external image assets block compilation.