import type { LevelDef, Mode, OrbKind, PadKind, Portal, Rect, SpikeDir } from "@/game/types";
import { BODY } from "@/game/types";

interface Draft {
  w: number;
  h: number;
  grid: Uint8Array;
  spikes: LevelDef["spikes"];
  coins: LevelDef["coins"];
  pads: LevelDef["pads"];
  orbs: LevelDef["orbs"];
  portals: Portal[];
  n: number;
}

function draft(w: number, h = 10): Draft {
  const grid = new Uint8Array(w * h);
  const d: Draft = {
    w,
    h,
    grid,
    spikes: [],
    coins: [],
    pads: [],
    orbs: [],
    portals: [],
    n: 1,
  };
  for (let x = 0; x < w; x++) {
    grid[(h - 2) * w + x] = 1;
    grid[(h - 1) * w + x] = 1;
  }
  return d;
}

function set(d: Draft, x: number, y: number, solid: boolean) {
  if (x < 0 || y < 0 || x >= d.w || y >= d.h) return;
  d.grid[y * d.w + x] = solid ? 1 : 0;
}

function fill(d: Draft, x: number, y: number, w: number, h: number, solid = true) {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) set(d, x + i, y + j, solid);
}

function spike(d: Draft, x: number, y: number, dir: SpikeDir) {
  d.spikes.push({ id: d.n++, x, y, dir });
}

function coin(d: Draft, x: number, y: number) {
  d.coins.push({ id: d.n++, x: x + 0.5, y: y + 0.5 });
}

function coins(d: Draft, x: number, y: number, n: number) {
  for (let i = 0; i < n; i++) coin(d, x + i, y);
}

function pad(d: Draft, x: number, y: number, kind: PadKind) {
  d.pads.push({ id: d.n++, x, y, kind });
}

function orb(d: Draft, x: number, y: number, kind: OrbKind) {
  d.orbs.push({ id: d.n++, x: x + 0.5, y: y + 0.5, kind });
}

function portal(d: Draft, x: number, y: number, mode: Mode, grav: 1 | -1 = 1) {
  d.portals.push({ id: d.n++, x: x + 0.5, y: y + 0.5, mode, grav });
}

function pit(d: Draft, x: number, n: number) {
  for (let i = 0; i < n; i++) {
    set(d, x + i, d.h - 2, false);
    set(d, x + i, d.h - 1, false);
  }
}

function ceiling(d: Draft, x0: number, x1: number, rows: number) {
  fill(d, x0, 0, x1 - x0, rows, true);
}

function ups(d: Draft, xs: number[]) {
  for (const x of xs) spike(d, x, 7, "up");
}

function merge(d: Draft): Rect[] {
  const used = Array.from({ length: d.h }, () => Array<boolean>(d.w).fill(false));
  const rects: Rect[] = [];
  let id = 1;
  for (let y = 0; y < d.h; y++) {
    for (let x = 0; x < d.w; x++) {
      if (d.grid[y * d.w + x] !== 1 || used[y][x]) continue;
      let w = 1;
      while (x + w < d.w && d.grid[y * d.w + x + w] === 1 && !used[y][x + w]) w++;
      let h = 1;
      for (;;) {
        if (y + h >= d.h) break;
        let ok = true;
        for (let k = 0; k < w; k++) {
          if (d.grid[(y + h) * d.w + x + k] !== 1 || used[y + h][x + k]) ok = false;
        }
        if (!ok) break;
        h++;
      }
      for (let j = 0; j < h; j++) for (let k = 0; k < w; k++) used[y + j][x + k] = true;
      rects.push({ id: id++, x, y, w, h });
    }
  }
  return rects;
}

interface Meta {
  id: string;
  name: string;
  blurb: string;
  forms: string;
  speed: number;
  bpm: number;
  glow: string;
  spawn: LevelDef["spawn"];
  scale: number[];
}

function bake(d: Draft, meta: Meta, index: number): LevelDef {
  return {
    ...meta,
    index,
    w: d.w,
    h: d.h,
    grid: d.grid,
    solids: merge(d),
    spikes: d.spikes,
    coins: d.coins,
    pads: d.pads,
    orbs: d.orbs,
    portals: d.portals,
  };
}

const GROUND_Y = 8 - BODY / 2;

function spark(): LevelDef {
  const d = draft(86);
  ups(d, [12, 17, 22, 23, 30, 36]);
  coin(d, 14, 5);
  coin(d, 19, 5);
  coin(d, 32, 5);
  pit(d, 42, 2);
  coin(d, 42, 5);
  coin(d, 43, 4);
  set(d, 50, 7, true);
  coin(d, 50, 5);
  ups(d, [56, 57]);
  pit(d, 63, 3);
  coin(d, 64, 4);
  pad(d, 71, 7, "yellow");
  ups(d, [73, 74, 75]);
  coins(d, 78, 6, 5);
  return bake(
    d,
    {
      id: "spark",
      name: "Spark Line",
      blurb: "Jump the spikes. A pad will throw you.",
      forms: "Cube",
      speed: 7.15,
      bpm: 104,
      glow: "#2ef2c5",
      spawn: { x: 3.1, y: GROUND_Y, mode: "cube", grav: 1 },
      scale: [0, 2, 4, 7, 4, 2, 3, 4],
    },
    0,
  );
}

function razor(): LevelDef {
  const d = draft(112);
  ups(d, [12, 18, 24, 31, 32, 40]);
  coin(d, 14, 5);
  coin(d, 20, 5);
  coin(d, 27, 5);
  fill(d, 46, 6, 8, 1, true);
  coins(d, 47, 4, 4);
  ups(d, [58, 59]);
  orb(d, 64, 5, "yellow");
  pit(d, 67, 3);
  coin(d, 68, 4);
  set(d, 76, 7, true);
  fill(d, 80, 7, 2, 1, true);
  fill(d, 84, 6, 3, 2, true);
  coin(d, 85, 4);
  pad(d, 96, 7, "pink");
  ups(d, [98, 99]);
  coin(d, 98, 3);
  coins(d, 103, 5, 5);
  return bake(
    d,
    {
      id: "razor",
      name: "Razor Garden",
      blurb: "Platforms and yellow orbs. Tap the orb in the air.",
      forms: "Cube · orbs",
      speed: 8.15,
      bpm: 124,
      glow: "#ff2d6a",
      spawn: { x: 3.1, y: GROUND_Y, mode: "cube", grav: 1 },
      scale: [4, 4, 2, 0, 2, 4, 7, 4],
    },
    1,
  );
}

function upside(): LevelDef {
  const d = draft(118);
  ups(d, [11, 17, 23, 30, 31]);
  coin(d, 13, 5);
  coin(d, 19, 5);
  pit(d, 37, 2);
  coin(d, 37, 5);
  portal(d, 44, 6, "cube", -1);
  ceiling(d, 40, 86, 2);
  for (const x of [56, 62, 69, 70, 77]) spike(d, x, 2, "down");
  coin(d, 58, 4);
  coin(d, 64, 4);
  orb(d, 73, 4, "blue");
  coin(d, 80, 3);
  portal(d, 84, 4, "cube", 1);
  ups(d, [94, 100, 106, 107]);
  coin(d, 96, 5);
  pad(d, 112, 7, "yellow");
  ups(d, [114, 115]);
  coins(d, 117, 6, 4);
  return bake(
    d,
    {
      id: "upside",
      name: "Upside",
      blurb: "Gravity flips. The ceiling becomes the floor.",
      forms: "Cube · flip",
      speed: 8.05,
      bpm: 118,
      glow: "#ffc24d",
      spawn: { x: 3.1, y: GROUND_Y, mode: "cube", grav: 1 },
      scale: [7, 4, 2, 0, 2, 4, 2, 7],
    },
    2,
  );
}

function ion(): LevelDef {
  const d = draft(118);
  ceiling(d, 0, 118, 2);
  coins(d, 6, 4, 4);
  fill(d, 18, 7, 6, 1, true);
  coins(d, 18, 5, 4);
  fill(d, 32, 2, 16, 2, true);
  coins(d, 34, 5, 6);
  fill(d, 56, 7, 7, 1, true);
  coins(d, 56, 5, 4);
  fill(d, 72, 2, 14, 2, true);
  coins(d, 74, 5, 5);
  ups(d, [94, 100, 106]);
  coin(d, 96, 4);
  coin(d, 102, 4);
  coins(d, 110, 4, 5);
  return bake(
    d,
    {
      id: "ion",
      name: "Ion Jet",
      blurb: "Hold to climb, release to fall. Don't touch the walls.",
      forms: "Ship",
      speed: 7.55,
      bpm: 136,
      glow: "#2ef2c5",
      spawn: { x: 3.2, y: 5.15, mode: "ship", grav: 1 },
      scale: [0, 4, 7, 4, 2, 7, 4, 0],
    },
    3,
  );
}

function prism(): LevelDef {
  const d = draft(156);
  ups(d, [10, 16, 22, 29, 30]);
  coin(d, 12, 5);
  coin(d, 18, 5);
  pit(d, 36, 2);
  portal(d, 44, 5, "ship", 1);
  ceiling(d, 42, 80, 2);
  fill(d, 54, 7, 6, 1, true);
  coins(d, 54, 4, 4);
  fill(d, 66, 2, 10, 2, true);
  coins(d, 67, 5, 4);
  portal(d, 82, 5, "wave", 1);
  ceiling(d, 80, 114, 2);
  coin(d, 90, 4);
  coin(d, 96, 6);
  coin(d, 104, 4);
  portal(d, 116, 6, "ball", 1);
  ceiling(d, 114, 144, 2);
  ups(d, [126, 127, 128]);
  spike(d, 134, 2, "down");
  spike(d, 135, 2, "down");
  ups(d, [140]);
  coin(d, 130, 4);
  portal(d, 144, 5, "cube", 1);
  for (let x = 144; x < 156; x++) {
    set(d, x, 0, false);
    set(d, x, 1, false);
  }
  pad(d, 148, 7, "yellow");
  ups(d, [150, 151]);
  coins(d, 152, 5, 3);
  return bake(
    d,
    {
      id: "prism",
      name: "Prism Peak",
      blurb: "Cube, ship, wave, ball. The full ride.",
      forms: "All forms",
      speed: 8.55,
      bpm: 144,
      glow: "#2ef2c5",
      spawn: { x: 3.1, y: GROUND_Y, mode: "cube", grav: 1 },
      scale: [2, 4, 7, 8, 7, 4, 2, 0],
    },
    4,
  );
}

export const LEVELS: LevelDef[] = [spark(), razor(), upside(), ion(), prism()];

export function levelById(id: string): LevelDef {
  return LEVELS.find((l) => l.id === id) ?? LEVELS[0];
}
