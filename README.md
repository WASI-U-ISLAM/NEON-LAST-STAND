# NEON LAST STAND

![Neon Last Stand](public/cover.jpg)

A neon action arcade game that runs in the browser. Fight on foot, ride a bike, drive a car and fly a jet through five sectors, jumping between a glowing Grid world and the real Earth.

**[Play now](https://wasi-u-islam.github.io/NEON-LAST-STAND/)** on PC, phone or tablet. Nothing to install.

---

## Story

A rogue intelligence called THE CORE has split the city into five hostile sectors and is turning every citizen into a combat machine. PIXX was never meant to survive its purge. Take back the streets, one sector at a time.

## Screenshots

| | |
|---|---|
| ![Street fight](screenshots/01-street-fight.jpg) | ![Bike battle](screenshots/02-bike-battle.jpg) |
| ![Jet dogfight](screenshots/03-jet-dogfight.jpg) | ![Car combat](screenshots/04-car-combat.jpg) |
| ![Portal to Earth](screenshots/05-portal-to-earth.jpg) | ![First-person bike ambush](screenshots/06-bike-first-person.jpg) |
| ![Boss: Overlord Kain](screenshots/07-boss-overlord-kain.jpg) | ![Jetpack flight](screenshots/08-jetpack-flight.jpg) |
| ![Boss: Skybreaker Mothership](screenshots/09-boss-mothership.jpg) | ![Rope swing](screenshots/10-rope-swing.jpg) |
| ![High road](screenshots/17-high-road.jpg) | ![Broken road](screenshots/18-broken-road.jpg) |
| ![Light trail](screenshots/19-light-trail.jpg) | ![Jet light trail](screenshots/20-jet-light-trail.jpg) |
| ![Spine Blade special](screenshots/16-special-move.jpg) | ![Sky portal](screenshots/13-sky-portal.jpg) |

More in the [screenshots](screenshots) folder.

## Sectors

| Sector | Name | How you play | Goal |
|---|---|---|---|
| 01 | Rainfall District | On foot | Beat **Rex Bladerush** |
| 02 | Sunset Highway | Bike | Reach the Old Lighthouse |
| 03 | Iron Works | On foot | Beat **Overlord Kain** |
| 04 | Night-Drive Express | Car | Reach the Core Citadel |
| 05 | Above the Clouds | Jet | Destroy the **Skybreaker Mothership** |

## Features

- **Two worlds in every sector.** Honeycomb portals take you from the Grid to Earth and back.
- **More than fighting.** Cross torn-off roads with a double jump or a running jump, climb to the high road and ride it for a long way, dodge barriers, swing on moving ropes and fly over the longest gaps with a jetpack.
- **First-person ambushes** on the bike, in the car and in the jet, on roads that bend, with jumps you can feel.
- **Light trails.** Boost on the bike, in the car or in the jet and a straight wall of light stays behind you. Enemies that touch it are gone.
- **Bosses with two layers** of health that get angry when the first one breaks.
- **Three fighters:** PIXX, NOVA and KIRA, each with their own stats and a special weapon: the Spine Blade, the Shock Hammer and the 8-Bit Shockwave. It takes about half the strength of anyone it hits, then has to recharge.
- **Save when you want.** Pick SAVE GAME in the settings and continue later from that place in the sector. Up to three players each keep their own save, and TOP RANK on the title screen shows the best score of every player. Saves stay in the browser you play in.
- **Many ways to score:** high roads, kill chains, air kills, perfect waves, close calls, rope chains, and time and no-damage bonuses.
- **Customize** your costume, bike, car and jet.
- **Upgrade shop** between sectors.
- **Original synth soundtrack** played live in the browser.
- **Touch controls** that appear on phones and tablets, with one layout each for the player, the vehicle and the jet. Keyboard keys can be changed the same way.

## Controls

| Action | Key |
|---|---|
| Move | `W` `A` `S` `D` or arrow keys |
| Attack | `J` |
| Fire weapon | `K` |
| Switch weapon (disc / gun) | `Q` |
| Next target | `E` |
| Special weapon, when it is charged | `U` |
| Jump, press again to double jump | `Space` |
| Run / boost | hold `Shift` |
| Flip / dodge | `Space` + `Ctrl` |
| Rope, jetpack, get on a vehicle | `G` |
| Vehicle gun | `B` |
| Enter first-person view when asked | `V` |
| Zoom | `Z` |
| Settings, save and pause | the gear at the top right, `P` or `Esc` |
| Full screen / mute | `F` / `M` |

In first-person view: steer with `A` `D` to put the crosshair on an enemy, `K` or click to shoot, `Ctrl` to dodge shots, `Space` to jump barriers. In the jet, `W` `S` fly up and down: pass obstacles over, under or beside them, as you like.

### Phone and tablet

Hold the device sideways. Use the joystick on the left and the buttons on the right. On iPhone, use **Share > Add to Home Screen** to play in full screen.

## Run it yourself

```bash
npm install
npm run dev
```

| Command | What it does |
|---|---|
| `npm run build` | Builds the game into `dist/` |
| `npm run phone` | Builds and serves it on your local network, to test on a phone |
| `npm run package` | Builds and creates `neon-last-stand.zip` for uploading |

Made with TypeScript, HTML5 Canvas, the Web Audio API and Vite. The lettering is based on Orbitron, under the [SIL Open Font License](public/font-license.txt).
