# Zach Games

A small arcade of original browser games. Play at https://larrygenet.github.io/zach-games/

First game: **Z-Dash**.

A neon rhythm runner. The cube runs by itself. You jump, fly, flip gravity, and score points for how far you get — especially when you skim a spike and live.

## How to play

Tap, click, or press space to jump. Hold to fly the ship and steer the wave.

| Level | Name | What you learn |
| --- | --- | --- |
| 1 | Spark Line | Jump spikes, pits, and a launch pad |
| 2 | Razor Garden | Platforms and yellow orbs |
| 3 | Upside | Gravity flips. The ceiling is the floor |
| 4 | Ion Jet | Ship. Hold to climb, release to fall |
| 5 | Prism Peak | Cube, ship, wave, and ball |

Clear 40% of a level to unlock the next one.

## Points

- 10 points for every block you travel
- 250 for a coin
- 150 or more for a **close call** — pass a spike close enough to feel it
- 2,500 for finishing a level

Your best score and stars stay on the device.

## What's in this repo

The arcade is a Vite + React app. `src/games.ts` lists the games; Z-Dash's logic lives in `src/game` (levels, physics, drawing, music).

```
npm install
npm run dev     # play locally
npm run build   # production build
```

Every push to `main` is published to GitHub Pages automatically.
