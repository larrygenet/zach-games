import type { LevelDef, Mode } from "@/game/types";
import type { Run } from "@/game/sim";

export interface Cam {
  x: number;
  y: number;
  tile: number;
}

interface Bldg {
  x: number;
  w: number;
  h: number;
}

const skylines = new Map<string, Bldg[]>();

function rng(seed: number) {
  let a = seed || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function skyline(level: LevelDef): Bldg[] {
  const hit = skylines.get(level.id);
  if (hit) return hit;
  const rand = rng(level.w * 17 + level.index * 101);
  const list: Bldg[] = [];
  let x = -4;
  while (x < level.w + 8) {
    const w = 1.2 + rand() * 2.4;
    const h = 1.2 + rand() * 3.4;
    list.push({ x, w, h });
    x += w + 0.4 + rand() * 1.4;
  }
  skylines.set(level.id, list);
  return list;
}

function rgba(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function round(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function render(ctx: CanvasRenderingContext2D, cssW: number, cssH: number, run: Run, cam: Cam) {
  const { level } = run;
  const tile = cam.tile;
  const sx = (run.shake > 0 ? (Math.random() - 0.5) * run.shake * tile * 0.45 : 0);
  const sy = (run.shake > 0 ? (Math.random() - 0.5) * run.shake * tile * 0.45 : 0);
  const X = (wx: number) => (wx - cam.x) * tile + sx;
  const Y = (wy: number) => (wy - cam.y) * tile + sy;
  const beat = (run.t * level.bpm) / 60;
  const pulse = (() => {
    const f = beat % 1;
    return f < 0.12 ? 1 - f / 0.12 : 0;
  })();

  ctx.clearRect(0, 0, cssW, cssH);
  ctx.fillStyle = "#07060e";
  ctx.fillRect(0, 0, cssW, cssH);

  const gx = X(run.x);
  const gy = Y(run.y);
  const glow = ctx.createRadialGradient(gx, gy, 0, gx, gy, tile * 6.5);
  glow.addColorStop(0, rgba(level.glow, 0.16 + pulse * 0.08));
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, cssW, cssH);

  ctx.fillStyle = "rgba(46, 242, 197, 0.05)";
  for (const b of skyline(level)) {
    const px = X(b.x * 0.55);
    const base = Y(level.h - 0.2);
    ctx.fillRect(px, base - b.h * tile * 0.85, b.w * tile * 0.55, b.h * tile * 0.85);
  }

  ctx.strokeStyle = rgba(level.glow, 0.05 + pulse * 0.07);
  ctx.lineWidth = 1;
  const x0 = Math.floor(cam.x) - 1;
  const x1 = Math.ceil(cam.x + cssW / tile) + 1;
  const y0 = Math.floor(cam.y) - 1;
  const y1 = Math.ceil(cam.y + cssH / tile) + 1;
  ctx.beginPath();
  for (let x = x0; x <= x1; x++) {
    const px = X(x);
    ctx.moveTo(px, 0);
    ctx.lineTo(px, cssH);
  }
  for (let y = y0; y <= y1; y++) {
    const py = Y(y);
    ctx.moveTo(0, py);
    ctx.lineTo(cssW, py);
  }
  ctx.stroke();

  for (const s of level.solids) {
    const px = X(s.x);
    const py = Y(s.y);
    const w = s.w * tile;
    const h = s.h * tile;
    if (px > cssW || py > cssH || px + w < 0 || py + h < 0) continue;
    ctx.fillStyle = "#14131c";
    ctx.fillRect(px, py, w, h);
    ctx.fillStyle = rgba(level.glow, 0.85);
    ctx.fillRect(px, py, w, Math.max(2, tile * 0.07));
    ctx.strokeStyle = "rgba(255,255,255,0.06)";
    ctx.strokeRect(px + 0.5, py + 0.5, w - 1, h - 1);
  }

  for (const p of level.pads) {
    const px = X(p.x);
    const py = Y(p.y + 0.45);
    ctx.fillStyle = p.kind === "pink" ? "#ff7ab0" : "#ffc24d";
    ctx.beginPath();
    ctx.moveTo(px + tile * 0.15, py + tile * 0.45);
    ctx.lineTo(px + tile * 0.5, py);
    ctx.lineTo(px + tile * 0.85, py + tile * 0.45);
    ctx.closePath();
    ctx.fill();
  }

  for (const p of level.portals) {
    if (run.got.has(`p${p.id}`)) continue;
    const px = X(p.x);
    const py = Y(p.y);
    ctx.save();
    ctx.translate(px, py);
    const grad = ctx.createLinearGradient(0, -tile, 0, tile);
    grad.addColorStop(0, "rgba(46,242,197,0)");
    grad.addColorStop(0.5, "rgba(46,242,197,0.9)");
    grad.addColorStop(1, "rgba(46,242,197,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(-tile * 0.12, -tile * 1.3, tile * 0.24, tile * 2.6);
    ctx.fillStyle = "#f4f1ff";
    ctx.font = `700 ${Math.max(10, tile * 0.28)}px Outfit, sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText(p.mode.toUpperCase(), 0, tile * 0.12);
    ctx.restore();
  }

  for (const o of level.orbs) {
    const px = X(o.x);
    const py = Y(o.y + Math.sin(run.t * 3 + o.id) * 0.05);
    const color = o.kind === "blue" ? "#8ec5ff" : o.kind === "pink" ? "#ff7ab0" : "#ffc24d";
    ctx.beginPath();
    ctx.arc(px, py, tile * 0.28, 0, Math.PI * 2);
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, tile * 0.07);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(px, py, tile * 0.08, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }

  for (const c of level.coins) {
    if (run.got.has(`c${c.id}`)) continue;
    const py = Y(c.y + Math.sin(run.t * 4 + c.id) * 0.06);
    const px = X(c.x);
    ctx.beginPath();
    ctx.arc(px, py, tile * 0.18, 0, Math.PI * 2);
    ctx.fillStyle = "#ffc24d";
    ctx.fill();
    ctx.strokeStyle = "#fff4cc";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  for (const s of level.spikes) {
    const tri = spikePoly(s.x, s.y, s.dir);
    ctx.beginPath();
    ctx.moveTo(X(tri[0].x), Y(tri[0].y));
    ctx.lineTo(X(tri[1].x), Y(tri[1].y));
    ctx.lineTo(X(tri[2].x), Y(tri[2].y));
    ctx.closePath();
    ctx.fillStyle = "#ff2d6a";
    ctx.fill();
    ctx.strokeStyle = "#ffd0e0";
    ctx.lineWidth = 1.25;
    ctx.stroke();
  }

  const fx = X(level.w - 1.55);
  const grad = ctx.createLinearGradient(fx, 0, fx + 8, 0);
  grad.addColorStop(0, "rgba(255,194,77,0)");
  grad.addColorStop(0.5, "rgba(255,194,77,0.85)");
  grad.addColorStop(1, "rgba(255,194,77,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(fx - 2, 0, 10, cssH);

  for (let i = 0; i < run.trail.length; i++) {
    const tr = run.trail[i];
    const a = ((i + 1) / run.trail.length) * 0.35;
    drawActor(ctx, X(tr.x), Y(tr.y), tile, run.mode, tr.rot, a, true);
  }

  if (!run.dead || run.deathAge < 0.08) {
    ctx.save();
    ctx.shadowColor = level.glow;
    ctx.shadowBlur = 16;
    drawActor(ctx, X(run.x), Y(run.y), tile, run.mode, run.rot, 1, false);
    ctx.restore();
  }

  for (const p of run.particles) {
    const a = Math.max(0, p.life / p.max);
    ctx.save();
    ctx.translate(X(p.x), Y(p.y));
    ctx.rotate(p.rot);
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    const s = p.size * tile;
    ctx.fillRect(-s / 2, -s / 2, s, s);
    ctx.restore();
  }
  ctx.globalAlpha = 1;

  ctx.textAlign = "center";
  ctx.font = `800 ${Math.max(13, tile * 0.38)}px Outfit, sans-serif`;
  for (const pop of run.popups) {
    ctx.globalAlpha = Math.min(1, pop.life * 1.4);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, X(pop.x), Y(pop.y) - (0.85 - pop.life) * tile * 0.6);
  }
  ctx.globalAlpha = 1;

  if (run.flash > 0) {
    ctx.fillStyle = `rgba(244,241,255,${run.flash * 0.28})`;
    ctx.fillRect(0, 0, cssW, cssH);
  }
}

function spikePoly(x: number, y: number, dir: string) {
  if (dir === "down") {
    return [
      { x: x + 0.08, y },
      { x: x + 0.92, y },
      { x: x + 0.5, y: y + 0.94 },
    ];
  }
  if (dir === "left") {
    return [
      { x: x + 1, y: y + 0.08 },
      { x: x + 1, y: y + 0.92 },
      { x: x + 0.06, y: y + 0.5 },
    ];
  }
  if (dir === "right") {
    return [
      { x, y: y + 0.08 },
      { x, y: y + 0.92 },
      { x: x + 0.94, y: y + 0.5 },
    ];
  }
  return [
    { x: x + 0.08, y: y + 1 },
    { x: x + 0.92, y: y + 1 },
    { x: x + 0.5, y: y + 0.06 },
  ];
}

function drawActor(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tile: number,
  mode: Mode,
  rot: number,
  alpha: number,
  ghost: boolean,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = alpha;
  const s = tile * (mode === "wave" ? 0.62 : 0.74);
  if (mode === "cube") {
    ctx.rotate((rot * Math.PI) / 180);
    round(ctx, -s / 2, -s / 2, s, s, s * 0.16);
    ctx.fillStyle = ghost ? "rgba(46,242,197,0.4)" : "#2ef2c5";
    ctx.fill();
    ctx.fillStyle = "rgba(7,6,14,0.28)";
    ctx.fillRect(-s * 0.08, -s / 2, s * 0.16, s);
  } else if (mode === "ship") {
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.moveTo(s * 0.62, 0);
    ctx.lineTo(-s * 0.48, -s * 0.38);
    ctx.lineTo(-s * 0.22, 0);
    ctx.lineTo(-s * 0.48, s * 0.38);
    ctx.closePath();
    ctx.fillStyle = ghost ? "rgba(46,242,197,0.4)" : "#2ef2c5";
    ctx.fill();
  } else if (mode === "ball") {
    ctx.rotate((rot * Math.PI) / 180);
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.42, 0, Math.PI * 2);
    ctx.fillStyle = ghost ? "rgba(46,242,197,0.4)" : "#2ef2c5";
    ctx.fill();
    ctx.strokeStyle = "#06241c";
    ctx.lineWidth = Math.max(2, s * 0.08);
    ctx.beginPath();
    ctx.moveTo(-s * 0.28, 0);
    ctx.lineTo(s * 0.28, 0);
    ctx.stroke();
  } else {
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.moveTo(s * 0.55, 0);
    ctx.lineTo(-s * 0.35, -s * 0.32);
    ctx.lineTo(-s * 0.15, 0);
    ctx.lineTo(-s * 0.35, s * 0.32);
    ctx.closePath();
    ctx.fillStyle = ghost ? "rgba(46,242,197,0.45)" : "#e8fff8";
    ctx.fill();
  }
  ctx.restore();
}
