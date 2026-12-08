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