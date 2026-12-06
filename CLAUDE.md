# Zach Games

A small arcade of original browser games. One Vite + React + TypeScript + Tailwind v4 app; each game is a lazily loaded component reached at `#/<slug>`.

## Commands

- `npm install` — once per fresh checkout
- `npm run dev` — local dev server
- `npm run build` — typecheck, then production build into `dist/` (must pass before pushing)

## Layout

- `src/games.ts` — the arcade lineup. One entry per game.
- `src/app.tsx` — arcade home page and hash router. Adds the "Arcade" back pill over every game.
- `src/styles.css` — shared theme (colors, fonts, `.stage`, `.panel`, `.btn`, ...). Reuse these for new games.
- `src/components/z-dash.tsx` + `src/game/` — Z-Dash, the first game.
- `public/` — static files. Reference them with `import.meta.env.BASE_URL`, never a leading `/` (the site is served from `/zach-games/`).

## Adding a game

1. Create `src/games/<slug>/` with a component as the default export. Keep simulation, drawing and levels in separate files, as Z-Dash does.
2. Wrap the screen in `<div className="stage">` so it fills the viewport. Leave the top-center of the screen clear for the "Arcade" pill.
3. Add an entry to `GAMES` in `src/games.ts`: `load: () => import("@/games/<slug>")`.
4. Save progress in `localStorage` under a key unique to the game (`<slug>-save-v1`).
5. Games must work with touch and keyboard, and at phone size (about 400×800).

## Hosting

Pushing to `main` runs `.github/workflows/deploy.yml`, which builds and publishes to GitHub Pages at https://larrygenet.github.io/zach-games/. Pull requests run a build check only.
