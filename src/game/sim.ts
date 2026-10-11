import type { LevelDef, Mode, Rect } from "@/game/types";
import { BODY, FLY_HURT, HURT, NEAR } from "@/game/types";

const GRAV = 48;
const JUMP = 14.2;
const PAD_JUMP = 19.4;
const PINK_PAD = 22;
const ORB_JUMP = 13.4;
const PINK_ORB = 17.2;
const MAX_V = 22;
const COYOTE = 0.085;
const BUFFER = 0.12;
const STEP_DIST = 10;
const COIN_PTS = 250;
const CLEAR_BONUS = 2500;

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  rot: number;
  vr: number;
}

export interface Popup {
  x: number;
  y: number;
  life: number;
  text: string;
  color: string;
}

export type GameEvent =
  | { type: "jump" }
  | { type: "coin" }
  | { type: "close" }
  | { type: "die" }
  | { type: "win" }
  | { type: "portal" }
  | { type: "pad" }
  | { type: "flip" };

export interface Run {
  level: LevelDef;
  mode: Mode;
  grav: 1 | -1;
  x: number;
  y: number;
  vy: number;
  rot: number;
  grounded: boolean;
  coyote: number;
  buffer: number;
  dead: boolean;
  won: boolean;
  t: number;
  deathAge: number;
  winAge: number;
  coins: number;
  closes: number;
  closePts: number;
  combo: number;
  comboT: number;
  got: Set<string>;
  padCd: number;
  nearCd: number;
  score: number;
  shake: number;
  flash: number;
  particles: Particle[];
  popups: Popup[];
  trail: { x: number; y: number; rot: number }[];
  prevX: number;
  events: GameEvent[];
  hold: boolean;
}

export function createRun(level: LevelDef): Run {
  return {
    level,
    mode: level.spawn.mode,
    grav: level.spawn.grav,
    x: level.spawn.x,
    y: level.spawn.y,
    vy: 0,
    rot: 0,
    grounded: level.spawn.mode === "cube" || level.spawn.mode === "ball",
    coyote: COYOTE,
    buffer: 0,
    dead: false,
    won: false,
    t: 0,
    deathAge: 0,
    winAge: 0,
    coins: 0,
    closes: 0,
    closePts: 0,
    combo: 0,
    comboT: 0,
    got: new Set(),
    padCd: 0,
    nearCd: 0,
    score: 0,
    shake: 0,
    flash: 0,
    particles: [],
    popups: [],
    trail: [],
    prevX: level.spawn.x,
    events: [],
    hold: false,
  };
}

export function progressOf(run: Run): number {
  return Math.max(0, Math.min(1, run.x / (run.level.w - 2)));
}

export interface Input {
  held: boolean;
  pressed: boolean;
}

function solidAt(level: LevelDef, x: number, y: number): boolean {
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  if (cx < 0 || cy < 0 || cx >= level.w || cy >= level.h) return false;
  return level.grid[cy * level.w + cx] === 1;
}

function nearby(level: LevelDef, x: number): Rect[] {
  const list: Rect[] = [];
  for (const s of level.solids) {
    if (s.x + s.w >= x - 2 && s.x <= x + 3) list.push(s);
  }
  return list;
}

function overlap(x: number, y: number, w: number, h: number, s: Rect): boolean {
  return x < s.x + s.w && x + w > s.x && y < s.y + s.h && y + h > s.y;
}

function inTri(px: number, py: number, a: Pt, b: Pt, c: Pt): boolean {
  const v0x = c.x - a.x;
  const v0y = c.y - a.y;
  const v1x = b.x - a.x;
  const v1y = b.y - a.y;
  const v2x = px - a.x;
  const v2y = py - a.y;
  const dot00 = v0x * v0x + v0y * v0y;
  const dot01 = v0x * v1x + v0y * v1y;
  const dot02 = v0x * v2x + v0y * v2y;
  const dot11 = v1x * v1x + v1y * v1y;
  const dot12 = v1x * v2x + v1y * v2y;
  const den = dot00 * dot11 - dot01 * dot01;
  if (Math.abs(den) < 1e-8) return false;
  const inv = 1 / den;
  const u = (dot11 * dot02 - dot01 * dot12) * inv;
  const v = (dot00 * dot12 - dot01 * dot02) * inv;
  return u >= 0 && v >= 0 && u + v < 1;
}

interface Pt {
  x: number;
  y: number;
}

function spikeTri(x: number, y: number, dir: string, scale: number): [Pt, Pt, Pt] {
  let a: Pt;
  let b: Pt;
  let c: Pt;
  if (dir === "up") {
    a = { x: x + 0.08, y: y + 1 };
    b = { x: x + 0.92, y: y + 1 };
    c = { x: x + 0.5, y: y + 0.06 };
  } else if (dir === "down") {
    a = { x: x + 0.08, y: y };
    b = { x: x + 0.92, y: y };
    c = { x: x + 0.5, y: y + 0.94 };
  } else if (dir === "left") {
    a = { x: x + 1, y: y + 0.08 };
    b = { x: x + 1, y: y + 0.92 };
    c = { x: x + 0.06, y: y + 0.5 };
  } else {
    a = { x: x, y: y + 0.08 };
    b = { x: x, y: y + 0.92 };
    c = { x: x + 0.94, y: y + 0.5 };
  }
  const cx = (a.x + b.x + c.x) / 3;
  const cy = (a.y + b.y + c.y) / 3;
  const sc = (p: Pt): Pt => ({ x: cx + (p.x - cx) * scale, y: cy + (p.y - cy) * scale });
  return [sc(a), sc(b), sc(c)];
}

function boxHitsTri(bx: number, by: number, size: number, tri: [Pt, Pt, Pt]): boolean {
  const pts = [
    { x: bx, y: by },
    { x: bx + size, y: by },
    { x: bx, y: by + size },
    { x: bx + size, y: by + size },
    { x: bx + size / 2, y: by + size / 2 },
  ];
  if (pts.some((p) => inTri(p.x, p.y, tri[0], tri[1], tri[2]))) return true;
  return tri.some((p) => p.x >= bx && p.x <= bx + size && p.y >= by && p.y <= by + size);
}

function burst(run: Run, x: number, y: number, color: string, n: number, speed = 6) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random());
    run.particles.push({
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      life: 0.35 + Math.random() * 0.35,
      max: 0.7,
      size: 0.08 + Math.random() * 0.12,
      color,
      rot: Math.random() * 6,
      vr: (Math.random() - 0.5) * 8,
    });
  }
  if (run.particles.length > 200) run.particles.splice(0, run.particles.length - 200);
}

function popup(run: Run, x: number, y: number, text: string, color: string) {
  run.popups.push({ x, y, life: 0.85, text, color });
  if (run.popups.length > 12) run.popups.shift();
}

function recompute(run: Run) {
  const clear = run.won ? CLEAR_BONUS : 0;
  run.score = Math.floor(run.x * STEP_DIST) + run.coins * COIN_PTS + run.closePts + clear;
}

function kill(run: Run) {
  if (run.dead || run.won) return;
  run.dead = true;
  run.deathAge = 0;
  run.shake = 1;
  run.flash = 1;
  run.events.push({ type: "die" });
  burst(run, run.x, run.y, run.level.glow, 22, 9);
  burst(run, run.x, run.y, "#ff2d6a", 10, 7);
  recompute(run);
}

function win(run: Run) {
  run.won = true;
  run.winAge = 0;
  run.x = Math.min(run.x, run.level.w - 1.5);
  run.vy = 0;
  run.events.push({ type: "win" });
  run.flash = 0.65;
  burst(run, run.x, run.y, "#ffc24d", 26, 8);
  burst(run, run.x, run.y, run.level.glow, 16, 6);
  recompute(run);
}

function hop(run: Run, power: number) {
  run.vy = -power * run.grav;
  run.grounded = false;
  run.coyote = 0;
  run.buffer = 0;
  run.events.push({ type: "jump" });
  burst(run, run.x, run.y + 0.28 * run.grav, "#e8fff8", 5, 3.2);
}

function awardClose(run: Run, key: string, x: number, y: number) {
  if (run.got.has(key)) return;
  run.got.add(key);
  if (run.comboT > 0) run.combo += 1;
  else run.combo = 1;
  run.comboT = 1.15;
  run.closes += 1;
  run.closePts += 150 + (run.combo - 1) * 40;
  run.shake = Math.max(run.shake, 0.28);
  const label = run.combo > 1 ? `CLOSE x${run.combo}` : "CLOSE!";
  popup(run, x, y - 0.4, label, "#ffc24d");
  run.events.push({ type: "close" });
  burst(run, x, y, "#ffc24d", 6, 3);
}

function resolveX(run: Run, half: number) {
  const size = half * 2;
  for (let iter = 0; iter < 4; iter++) {
    let hit = false;
    for (const s of nearby(run.level, run.x)) {
      const left = run.x - half;
      const top = run.y - half;
      if (!overlap(left, top, size, size, s)) continue;
      if (run.prevX + half <= s.x + 0.02) {
        run.x = s.x - half - 0.001;
        hit = true;
      }
    }
    if (!hit) break;
  }
}

function resolveY(run: Run, half: number, prevY: number) {
  const size = half * 2;
  for (const s of nearby(run.level, run.x)) {
    const left = run.x - half;
    const top = run.y - half;
    if (!overlap(left, top, size, size, s)) continue;
    const prevBottom = prevY + half;
    const prevTop = prevY - half;
    if (run.grav > 0) {
      if (run.vy >= 0 && prevBottom <= s.y + 0.05) {
        run.y = s.y - half;
        run.vy = 0;
        run.grounded = true;
        run.coyote = COYOTE;
      } else if (run.vy < 0 && prevTop >= s.y + s.h - 0.05) {
        run.y = s.y + s.h + half;
        run.vy = 0;
      }
    } else if (run.vy <= 0 && prevTop >= s.y + s.h - 0.05) {
      run.y = s.y + s.h + half;
      run.vy = 0;
      run.grounded = true;
      run.coyote = COYOTE;
    } else if (run.vy > 0 && prevBottom <= s.y + 0.05) {
      run.y = s.y - half;
      run.vy = 0;
    }
  }
}

function hitsSolid(run: Run, half: number): Rect | null {
  const size = half * 2;
  const x = run.x - half;
  const y = run.y - half;
  for (const s of nearby(run.level, run.x)) {
    if (overlap(x, y, size, size, s)) return s;
  }
  return null;
}

function tryOrbs(run: Run, pressed: boolean): boolean {
  if (!pressed) return false;
  for (const o of run.level.orbs) {
    const dx = run.x - o.x;
    const dy = run.y - o.y;
    if (dx * dx + dy * dy > 0.72 * 0.72) continue;
    if (o.kind === "blue") {
      run.grav = run.grav === 1 ? -1 : 1;
      run.vy = 7 * run.grav;
      run.grounded = false;
      run.events.push({ type: "flip" });
    } else {
      hop(run, o.kind === "pink" ? PINK_ORB : ORB_JUMP);
    }
    burst(run, o.x, o.y, o.kind === "blue" ? "#8ec5ff" : o.kind === "pink" ? "#ff7ab0" : "#ffc24d", 8, 3);
    return true;
  }
  return false;
}

function tryPads(run: Run) {
  if (run.padCd > 0) return;
  const half = BODY / 2;
  for (const p of run.level.pads) {
    if (run.x + half < p.x || run.x - half > p.x + 1) continue;
    if (run.y + half < p.y || run.y - half > p.y + 1) continue;
    if (run.vy * run.grav < -2) continue;
    const power = p.kind === "pink" ? PINK_PAD : PAD_JUMP;
    run.vy = -power * run.grav;
    run.grounded = false;
    run.coyote = 0;
    run.padCd = 0.22;
    run.events.push({ type: "pad" });
    burst(run, p.x + 0.5, p.y + 0.2, p.kind === "pink" ? "#ff7ab0" : "#ffc24d", 10, 4);
    return;
  }
}

function tryPortals(run: Run) {
  for (const p of run.level.portals) {
    const key = `p${p.id}`;
    if (run.got.has(key)) continue;
    if (!(run.prevX < p.x && run.x >= p.x)) continue;
    if (Math.abs(run.y - p.y) > 2.4) continue;
    run.got.add(key);
    run.mode = p.mode;
    if (p.grav !== run.grav) {
      run.grav = p.grav;
      run.vy = 0;
      run.grounded = false;
    }
    if (p.mode === "ship" || p.mode === "wave") {
      run.y = p.y;
      run.vy = 0;
      run.grounded = false;
    }
    run.events.push({ type: "portal" });
    run.flash = Math.max(run.flash, 0.35);
    burst(run, p.x, run.y, run.level.glow, 14, 5);
  }
}

function tryCoins(run: Run) {
  for (const c of run.level.coins) {
    const key = `c${c.id}`;
    if (run.got.has(key)) continue;
    const dx = run.x - c.x;
    const dy = run.y - c.y;
    if (dx * dx + dy * dy > 0.55 * 0.55) continue;
    run.got.add(key);
    run.coins += 1;
    run.events.push({ type: "coin" });
    popup(run, c.x, c.y, "+250", "#ffc24d");
    burst(run, c.x, c.y, "#ffc24d", 8, 3.4);
  }
}

function skimSpike(run: Run, s: { x: number; y: number; dir: string }): boolean {
  if (Math.abs(run.x - (s.x + 0.5)) > 0.42) return false;
  if (s.dir === "up") {
    const clearance = s.y + 0.22 - (run.y + HURT / 2);
    return clearance > 0.02 && clearance < 0.48;
  }
  if (s.dir === "down") {
    const clearance = run.y - HURT / 2 - (s.y + 0.78);
    return clearance > 0.02 && clearance < 0.48;
  }
  return false;
}

function trySpikes(run: Run): boolean {
  const flyer = run.mode === "ship" || run.mode === "wave";
  const hurt = flyer ? FLY_HURT : HURT;
  const near = flyer ? FLY_HURT + 0.34 : NEAR;
  for (const s of run.level.spikes) {
    if (s.x + 1.4 < run.x - 1 || s.x > run.x + 1.4) continue;
    const killTri = spikeTri(s.x, s.y, s.dir, 0.78);
    const nearTri = spikeTri(s.x, s.y, s.dir, 1.05);
    const hx = run.x - hurt / 2;
    const hy = run.y - hurt / 2;
    if (boxHitsTri(hx, hy, hurt, killTri)) {
      kill(run);
      return true;
    }
    const nx = run.x - near / 2;
    const ny = run.y - near / 2;
    if (boxHitsTri(nx, ny, near, nearTri) || skimSpike(run, s)) {
      awardClose(run, `k${s.id}`, s.x + 0.5, s.y + 0.2);
    }
  }
  return false;
}

function trySolidClose(run: Run) {
  if (run.mode !== "ship" && run.mode !== "wave") return;
  if (run.nearCd > 0) return;
  const inflate = 0.2;
  const half = FLY_HURT / 2 + inflate;
  const x = run.x - half;
  const y = run.y - half;
  const size = half * 2;
  for (const s of nearby(run.level, run.x)) {
    if (!overlap(x, y, size, size, s)) continue;
    awardClose(run, `b${s.id}`, run.x, run.y);
    run.nearCd = 0.4;
    return;
  }
}

function updateRot(run: Run, dt: number) {
  if (run.mode === "cube") {
    if (!run.grounded) run.rot += 340 * dt;
    else {
      const target = Math.round(run.rot / 90) * 90;
      run.rot += (target - run.rot) * Math.min(1, dt * 16);
    }
  } else if (run.mode === "ball") {
    run.rot += run.grav * run.level.speed * 140 * dt;
  } else if (run.mode === "ship") {
    const target = (run.vy / 6.6) * 0.62;
    run.rot += (target - run.rot) * Math.min(1, dt * 10);
  } else {
    const target = Math.atan2(run.vy, run.level.speed);
    let d = target - run.rot;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    run.rot += d * Math.min(1, dt * 14);
  }
}

export function tick(run: Run, dt: number, input: Input) {
  run.hold = input.held;
  run.t += dt;
  run.comboT = Math.max(0, run.comboT - dt);
  if (run.comboT === 0) run.combo = 0;
  run.shake = Math.max(0, run.shake - dt * 1.8);
  run.flash = Math.max(0, run.flash - dt * 1.7);
  run.padCd = Math.max(0, run.padCd - dt);
  run.nearCd = Math.max(0, run.nearCd - dt);

  for (let i = run.particles.length - 1; i >= 0; i--) {
    const p = run.particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      run.particles.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 10 * dt;
    p.rot += p.vr * dt;
  }
  for (const pop of run.popups) pop.life -= dt;
  if (run.popups.length) run.popups = run.popups.filter((p) => p.life > 0);

  if (run.dead) {
    run.deathAge += dt;
    return;
  }
  if (run.won) {
    run.winAge += dt;
    updateRot(run, dt);
    return;
  }

  const flyer = run.mode === "ship" || run.mode === "wave";
  const half = BODY / 2;
  let pressed = input.pressed;

  if (!flyer && (run.mode === "cube" || run.mode === "ball")) {
    if (run.grounded) run.coyote = COYOTE;
    else run.coyote = Math.max(0, run.coyote - dt);
  }

  if (tryOrbs(run, pressed)) pressed = false;

  if (run.mode === "cube") {
    if (pressed) run.buffer = BUFFER;
    else run.buffer = Math.max(0, run.buffer - dt);
    if (run.buffer > 0 && (run.grounded || run.coyote > 0)) hop(run, JUMP);
  } else if (run.mode === "ball" && pressed && (run.grounded || run.coyote > 0)) {
    run.grav = run.grav === 1 ? -1 : 1;
    run.vy = 8.2 * run.grav;
    run.grounded = false;
    run.coyote = 0;
    run.events.push({ type: "flip" });
    burst(run, run.x, run.y, "#8ec5ff", 8, 3);
  }

  if (flyer) {
    if (run.mode === "ship") {
      const dir = input.held ? -1 : 1;
      run.vy += dir * run.grav * 26 * dt;
      const cap = 6.6;
      if (run.vy > cap) run.vy = cap;
      if (run.vy < -cap) run.vy = -cap;
    } else {
      const dir = input.held ? -1 : 1;
      run.vy = dir * run.grav * run.level.speed * 0.92;
    }
  } else {
    run.vy += GRAV * run.grav * dt;
    if (run.vy > MAX_V) run.vy = MAX_V;
    if (run.vy < -MAX_V) run.vy = -MAX_V;
  }

  run.prevX = run.x;
  const prevY = run.y;
  run.x += run.level.speed * dt;

  if (!flyer) resolveX(run, half);
  else if (hitsSolid(run, FLY_HURT / 2)) {
    kill(run);
    return;
  }

  run.y += run.vy * dt;
  run.grounded = false;

  if (!flyer) resolveY(run, half, prevY);
  else if (hitsSolid(run, FLY_HURT / 2)) {
    kill(run);
    return;
  }

  if (run.y > run.level.h + 2 || run.y < -2) {
    kill(run);
    return;
  }

  if (!flyer) tryPads(run);
  tryPortals(run);
  tryCoins(run);
  if (trySpikes(run)) return;
  if (flyer && !hitsSolid(run, FLY_HURT / 2)) trySolidClose(run);

  if (run.trail.length === 0 || run.x - run.trail[run.trail.length - 1].x > 0.18) {
    run.trail.push({ x: run.x, y: run.y, rot: run.rot });
    if (run.trail.length > 16) run.trail.shift();
  }

  updateRot(run, dt);
  recompute(run);

  if (run.x >= run.level.w - 1.55) win(run);
}

function hazardAhead(run: Run): boolean {
  const L = run.level;
  for (const s of L.spikes) {
    const sx = s.x + 0.5;
    if (sx < run.x + 0.4 || sx > run.x + 1.7) continue;
    if (run.grav > 0 && s.dir === "up" && run.y > s.y - 0.3 && run.y < s.y + 1.7) return true;
    if (run.grav < 0 && s.dir === "down" && run.y < s.y + 1.3 && run.y > s.y - 0.6) return true;
  }
  const dir = run.grav > 0 ? 1 : -1;
  for (const d of [0.7, 1.15, 1.55]) {
    let supported = false;
    for (let depth = 0.35; depth <= 2.4; depth += 0.35) {
      if (solidAt(L, run.x + d, run.y + dir * depth)) {
        supported = true;
        break;
      }
    }
    if (!supported) return true;
  }
  if (solidAt(L, run.x + 0.62, run.y)) return true;
  return false;
}

function flyerHold(run: Run): boolean {
  const blocked =
    solidAt(run.level, run.x + 0.45, run.y) ||
    solidAt(run.level, run.x + 0.95, run.y) ||
    solidAt(run.level, run.x + 1.4, run.y);
  if (blocked) {
    let up = 0;
    let down = 0;
    for (let i = 1; i <= 4; i++) {
      if (!solidAt(run.level, run.x + 0.8, run.y - i * 0.7)) up++;
      if (!solidAt(run.level, run.x + 0.8, run.y + i * 0.7)) down++;
    }
    if (up !== down) return up > down;
  }
  const probe = run.x + (run.mode === "wave" ? 1.8 : 3.2);
  let best = run.y;
  let bestScore = -999;
  let y = 0;
  const h = run.level.h;
  while (y < h) {
    if (solidAt(run.level, probe, y + 0.5)) {
      y += 1;
      continue;
    }
    const y0 = y;
    while (y < h && !solidAt(run.level, probe, y + 0.5)) y += 1;
    const mid = (y0 + y) / 2;
    const gap = y - y0;
    const score = gap - Math.abs(mid - run.y) * 0.25;
    if (score > bestScore) {
      bestScore = score;
      best = mid;
    }
  }
  return best < run.y - 0.12;
}

export function botInput(run: Run, prev: boolean): { held: boolean; pressed: boolean; next: boolean } {
  if (run.dead || run.won) return { held: false, pressed: false, next: false };
  if (run.mode === "ship" || run.mode === "wave") {
    const held = flyerHold(run);
    return { held, pressed: false, next: held };
  }
  if (run.mode === "ball") {
    const want = (run.grounded || run.coyote > 0) && run.vy * run.grav > -1 && hazardAhead(run);
    return { held: false, pressed: want && !prev, next: want };
  }
  const want = (run.grounded || run.coyote > 0) && run.vy * run.grav > -1 && hazardAhead(run);
  return { held: false, pressed: want && !prev, next: want };
}
