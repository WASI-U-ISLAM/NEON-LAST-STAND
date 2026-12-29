# NEON LAST STAND

A fast-paced HTML5 retro arcade beat 'em up blending **pixel-arcade combat** with a **neon digital Grid World**, real-time **Web Audio chiptune-punk + synthwave music**, and CrazyGames SDK v3 support.

**Play Live:** https://wasi-u-islam.github.io/NEON-LAST-STAND/

---

## Sectors & Modes

| Sector | Location | Mode | Highlights |
|---|---|---|---|
| **01** | Subspace Arcade | On-Foot Beat 'Em Up | 3-hit combos, stepped broken-road jumps, locked cyber-door key guards, boss **EX-01: Rex the Light-Skater** |
| **02** | Data Highway | Light-Cycle (Bike) | 2D highway bike combat + **Bike POV Wave**, boss **EX-02: Katana_02 Light-Rider** |
| **03** | Mainframe Core | On-Foot Citadel | Pure combat waves + **Mainframe POV Wave**, boss **EX-03: MCP-Pilgrim** |
| **04** | Night-Drive Express | Arcade Car | High-speed shooting & overtaking, boss **EX-04: The Night Driver** |
| **05** | Sky-Grid Stratosphere | Light-Jet (Plane) | Aerial dogfight with twin cannons & barrel rolls, final boss **Carrier-05 Mothership** |

---

## Features

- **Real-time Web Audio Soundtrack & SFX** — Synthesized chiptune-punk and synthwave tracks with zero external MP3 downloads.
- **1-Player & 2-Player Local Co-op** — Choose from **PIXX**, **NOVA**, and **KIRA**, each with unique stats and Grid Surge specials.
- **Double Jump & Flip** — Press `Space` twice to double jump, or press `Space` then `Ctrl`/`Shift` to perform a flipping air-boost across broken roads.
- **Cyber-Door Key Encounters** — Defeat the glowing **KEY** guard among the 3 door guards to drop the key and destroy the remaining guards, unlocking the animated double-leaf door.
- **2D + POV Waves** — Sectors 02 and 03 combine classic side-scrolling waves with behind-the-player 3D POV corridor waves.
- **Cheap Bytes Upgrade Shop** — Spend collected Bits between sectors on Max HP, Attack, Speed, Defense, and 1-UPs.
- **CrazyGames SDK v3 Ready** — Integrated gameplay events, mute sync, cloud save (`localStorage` fallback), and ad hooks.

---

## Controls

### 1-Player Mode
| Action | Keyboard | Mouse |
|---|---|---|
| Move | `WASD` or `Arrow Keys` | — |
| Attack / Combo | `J` or `Z` | **Left Click** |
| Throw Identity Disc | `K` or `X` | **Right Click** |
| Grid Surge Special | `U`, `V`, or `R` | **Middle Click** |
| Jump / Double Jump | `Space`, `L`, `C`, or `H` | — |
| Flip / Dodge | `Space` then `Ctrl` / `Shift` | — |
| Blaster Shot | `B` | — |
| Fit Screen (Fullscreen) | `F` | — |
| Mute Audio | `M` | Top-right button |
| Toggle CRT Scanlines | `T` | — |
| Pause | `P` or `Esc` | — |

### 2-Player Local Co-op
- **Player 1:** `WASD` move · `F`/`Z` Attack · `G`/`X` Disc · `H`/`C` Jump · `R`/`V` Surge
- **Player 2:** `Arrow Keys` move · `J`/`Num 1` Attack · `K`/`Num 2` Disc · `L`/`Num 3` Jump · `U`/`Num 0` Surge

*(Virtual D-pad and action buttons appear automatically on touch devices.)*

---

## Run Locally

```bash
npm install
npm run dev
```

## Build & Package for CrazyGames

```bash
npm run package
```

Builds the production bundle into `dist/` and creates `crazygames-build.zip` ready for upload to the CrazyGames Developer Portal.
