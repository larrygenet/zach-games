import { useEffect, useRef, useState } from "react";
import { House, Lock, Pause, Play, RotateCcw, Star, Volume2, VolumeX } from "lucide-react";
import { LEVELS, levelById } from "@/game/levels";
import type { LevelDef } from "@/game/types";
import { AudioEngine } from "@/game/audio";
import { render } from "@/game/draw";
import { botInput, createRun, progressOf, tick, type Run } from "@/game/sim";

type Screen = "menu" | "play" | "pause" | "dead" | "win";

interface LevelSave {
  best: number;
  progress: number;
  cleared: boolean;
  stars: number;
}

interface Save {
  version: 1;
  mute: boolean;
  levels: Record<string, LevelSave>;
}

const SAVE_KEY = "zdash-save-v1";
const STEP = 1 / 120;

function emptySave(): Save {
  return { version: 1, mute: false, levels: {} };
}

function loadSave(): Save {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return emptySave();
    const parsed = JSON.parse(raw) as Save;
    if (parsed.version !== 1) return emptySave();
    return parsed;
  } catch {
    return emptySave();
  }
}

function starsFor(progress: number, cleared: boolean, coins: number, total: number): number {
  let n = 0;
  if (progress >= 0.5 || cleared) n = 1;
  if (cleared) n = 2;
  if (cleared && (total === 0 || coins >= total * 0.75)) n = 3;
  return n;
}

function isUnlocked(save: Save, level: LevelDef): boolean {
  if (level.index === 0) return true;
  const prev = save.levels[LEVELS[level.index - 1].id];
  return !!prev && (prev.cleared || prev.progress >= 0.4);
}

function layoutCam(cssW: number, cssH: number, run: Run) {
  const viewTiles = Math.min(24, Math.max(11.5, cssW / 52));
  const tile = cssW / viewTiles;
  const look = viewTiles * 0.27;
  let x = run.x - look;
  const maxX = Math.max(0, run.level.w - viewTiles);
  x = Math.max(0, Math.min(maxX, x));
  const tilesY = cssH / tile;
  let y = (run.level.h - tilesY) / 2;
  if (run.y < y + 1.3) y -= y + 1.3 - run.y;
  if (run.y > y + tilesY - 1.6) y += run.y - (y + tilesY - 1.6);
  return { x, y, tile };
}

export function ZDash() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const screenRef = useRef<Screen>("menu");
  const runRef = useRef<Run | null>(null);
  const audioRef = useRef<AudioEngine | null>(null);
  const saveRef = useRef<Save>(emptySave());
  const camRef = useRef({ x: 0, y: 0, tile: 48 });
  const inputRef = useRef({ held: false, pressed: false });
  const scoreRef = useRef<HTMLSpanElement>(null);
  const pctRef = useRef<HTMLSpanElement>(null);
  const barRef = useRef<HTMLSpanElement>(null);
  const modeRef = useRef<HTMLSpanElement>(null);

  const [screen, setScreen] = useState<Screen>("menu");
  const [save, setSave] = useState<Save>(emptySave());
  const [levelId, setLevelId] = useState(LEVELS[0].id);
  const [ready, setReady] = useState(false);

  function commit(next: Save) {
    saveRef.current = next;
    setSave(next);
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(next));
    } catch {
      /* ignore quota */
    }
  }

  function bank(run: Run) {
    const prev = saveRef.current;
    const id = run.level.id;
    const old = prev.levels[id];
    const progress = Math.max(old?.progress ?? 0, progressOf(run));
    const cleared = !!old?.cleared || run.won;
    const stars = Math.max(old?.stars ?? 0, starsFor(progress, run.won || !!old?.cleared, run.coins, run.level.coins.length));
    const best = Math.max(old?.best ?? 0, run.score);
    commit({
      ...prev,
      levels: { ...prev.levels, [id]: { best, progress, cleared, stars } },
    });
  }

  function go(next: Screen) {
    screenRef.current = next;
    setScreen(next);
  }

  function ensureAudio() {
    if (!audioRef.current) audioRef.current = new AudioEngine();
    audioRef.current.unlock();
    audioRef.current.setMuted(saveRef.current.mute);
    return audioRef.current;
  }

  function boot(level: LevelDef, mode: Screen) {
    const run = createRun(level);
    runRef.current = run;
    setLevelId(level.id);
    const cam = layoutCam(window.innerWidth, window.innerHeight, run);
    camRef.current = cam;
    go(mode);
    if (mode === "play") {
      const audio = ensureAudio();
      audio.startMusic(level.bpm, level.scale);
    }
  }

  useEffect(() => {
    const loaded = loadSave();
    saveRef.current = loaded;
    setSave(loaded);
    runRef.current = createRun(LEVELS[0]);
    setReady(true);

    const audio = new AudioEngine();
    audioRef.current = audio;
    audio.setMuted(loaded.mute);

    let raf = 0;
    let last = performance.now();
    let acc = 0;
    let prevBot = false;

    const playEvents = (run: Run, allowSfx: boolean) => {
      if (!allowSfx) {
        run.events.length = 0;
        return;
      }
      for (const ev of run.events) {
        if (ev.type === "jump") audio.jump();
        else if (ev.type === "coin") audio.coin();
        else if (ev.type === "close") audio.close();
        else if (ev.type === "die") audio.die();
        else if (ev.type === "win") audio.win();
        else if (ev.type === "portal") audio.portal();
        else if (ev.type === "pad") audio.pad();
        else if (ev.type === "flip") audio.flip();
      }
      run.events.length = 0;
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const canvas = canvasRef.current;
      const run = runRef.current;
      if (!canvas || !run) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const view = screenRef.current;
      const simulate = view === "play" || view === "menu" || view === "dead" || view === "win";
      if (simulate) {
        acc += dt;
        let steps = 0;
        let pressed = inputRef.current.pressed;
        inputRef.current.pressed = false;
        while (acc >= STEP && steps < 8) {
          let input = { held: inputRef.current.held, pressed: false };
          if (view === "menu") {
            const bot = botInput(run, prevBot);
            prevBot = bot.next;
            input = { held: bot.held, pressed: bot.pressed };
          } else if (view === "play") {
            input = { held: inputRef.current.held, pressed };
            pressed = false;
          }
          tick(run, STEP, input);
          playEvents(run, view === "play");
          if (view === "play" && run.dead && screenRef.current === "play") {
            screenRef.current = "dead";
            setScreen("dead");
            bank(run);
          } else if (view === "play" && run.won && screenRef.current === "play") {
            screenRef.current = "win";
            setScreen("win");
            bank(run);
          } else if (view === "menu" && (run.dead || run.won)) {
            runRef.current = createRun(LEVELS[0]);
            prevBot = false;
            acc = 0;
            break;
          }
          acc -= STEP;
          steps++;
        }
        if (steps === 8) acc = 0;
      }

      const active = runRef.current;
      if (!active) return;
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(1, rect.width);
      const h = Math.max(1, rect.height);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const target = layoutCam(w, h, active);
      const cam = camRef.current;
      if (active.t < 0.05) {
        cam.x = target.x;
        cam.y = target.y;
      } else {
        const k = 1 - Math.exp(-8 * dt);
        cam.x += (target.x - cam.x) * k;
        cam.y += (target.y - cam.y) * k;
      }
      cam.tile = target.tile;
      render(ctx, w, h, active, cam);

      if (view === "play" || view === "dead" || view === "win" || view === "pause") {
        const shown = runRef.current ?? active;
        if (scoreRef.current) scoreRef.current.textContent = shown.score.toLocaleString();
        const pct = Math.round(progressOf(shown) * 100);
        if (pctRef.current) pctRef.current.textContent = `${pct}%`;
        if (barRef.current) barRef.current.style.width = `${pct}%`;
        if (modeRef.current) modeRef.current.textContent = labelMode(shown.mode, shown.grav);
      }
    };

    raf = requestAnimationFrame(frame);

    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") {
        e.preventDefault();
        if (e.repeat) return;
        ensureAudio();
        const viewNow = screenRef.current;
        const runNow = runRef.current;
        if ((viewNow === "dead" || viewNow === "win") && runNow && runNow.deathAge + runNow.winAge > 0.35) {
          boot(runNow.level, "play");
          return;
        }
        if (viewNow !== "play") return;
        inputRef.current.held = true;
        inputRef.current.pressed = true;
      } else if (e.code === "KeyP" || e.code === "Escape") {
        if (screenRef.current === "play") {
          inputRef.current.held = false;
          go("pause");
        } else if (screenRef.current === "pause") go("play");
      } else if (e.code === "KeyM") {
        toggleMute();
      } else if (e.code === "KeyR" && runRef.current && screenRef.current !== "menu") {
        boot(runRef.current.level, "play");
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") {
        inputRef.current.held = false;
      }
    };
    const onVis = () => {
      if (document.visibilityState === "visible") audio.unlock();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKeyUp);
    document.addEventListener("visibilitychange", onVis);

    const api = {
      start(id: string) {
        boot(levelById(id), "play");
      },
      get state() {
        const run = runRef.current;
        return {
          screen: screenRef.current,
          levelId: run?.level.id ?? "",
          x: run?.x ?? 0,
          y: run?.y ?? 0,
          score: run?.score ?? 0,
          progress: run ? progressOf(run) : 0,
          dead: !!run?.dead,
          won: !!run?.won,
          mode: run?.mode ?? "cube",
          grav: run?.grav ?? 1,
        };
      },
    };
    window.__zdash = api;

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKeyUp);
      document.removeEventListener("visibilitychange", onVis);
      audio.stop();
      if (window.__zdash === api) delete window.__zdash;
    };
    // boot/toggleMute close over latest refs; mount-once loop is intentional.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function toggleMute() {
    const next = { ...saveRef.current, mute: !saveRef.current.mute };
    commit(next);
    ensureAudio().setMuted(next.mute);
  }

  function onPointerDown(e: React.PointerEvent) {
    ensureAudio();
    const target = e.target as HTMLElement;
    if (target.closest("button, a")) return;
    if (screenRef.current !== "play") return;
    inputRef.current.held = true;
    inputRef.current.pressed = true;
  }
  function onPointerUp() {
    inputRef.current.held = false;
  }

  const level = levelById(levelId);
  const totalBest = LEVELS.reduce((sum, l) => sum + (save.levels[l.id]?.best ?? 0), 0);
  const attempt = runRef.current;

  return (
    <div className="stage" onPointerDown={onPointerDown} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
      <canvas ref={canvasRef} aria-label="Z-Dash playfield" />
      {screen === "menu" && (
        <div className="scroll-layer">
          <div className="mx-auto flex w-full max-w-md flex-col gap-4 px-4 py-2">
            <header className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold tracking-widest text-primary">ZACH GAMES</p>
                <h1 className="text-5xl font-extrabold leading-none text-fg">Z-DASH</h1>
                <p className="mt-2 max-w-xs text-sm leading-snug text-muted">
                  Ride the beat. Points for distance, coins, and how close you dare to skim a spike.
                </p>
              </div>
              <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="rock size-16" width={64} height={64} />
            </header>

            <div className="panel flex items-center justify-between px-4 py-3">
              <div>
                <p className="text-xs tracking-widest text-muted">BEST POINTS</p>
                <p className="font-mono text-2xl font-bold text-gold">{totalBest.toLocaleString()}</p>
              </div>
              <button type="button" className="icon-btn" onClick={toggleMute} aria-label={save.mute ? "Unmute" : "Mute"}>
                {save.mute ? <VolumeX /> : <Volume2 />}
              </button>
            </div>

            <ul className="flex flex-col gap-3">
              {LEVELS.map((l) => {
                const rec = save.levels[l.id];
                const open = isUnlocked(save, l);
                return (
                  <li key={l.id} className="panel p-3">
                    <div className="flex items-center gap-3">
                      <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-2 font-mono text-sm text-primary">
                        {open ? l.index + 1 : <Lock className="size-4" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <h2 className="truncate font-bold text-fg">{l.name}</h2>
                          <span className="font-mono text-sm text-gold">{(rec?.best ?? 0).toLocaleString()}</span>
                        </div>
                        <p className="text-xs text-muted">{l.forms}</p>
                        <div className="mt-2 flex items-center gap-2">
                          <div className="track flex-1">
                            <span style={{ width: `${Math.round((rec?.progress ?? 0) * 100)}%` }} />
                          </div>
                          <Stars n={rec?.stars ?? 0} />
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-primary shrink-0"
                        disabled={!open || !ready}
                        onClick={() => boot(l, "play")}
                      >
                        <Play className="size-4" />
                        Play
                      </button>
                    </div>
                    <p className="mt-2 text-xs leading-snug text-muted">{l.blurb}</p>
                  </li>
                );
              })}
            </ul>

            <p className="px-1 pb-6 text-sm leading-relaxed text-muted">
              Tap, click, or press <kbd>space</kbd> to jump. Hold for the ship and the wave. Clear 40% of a
              level to unlock the next. <kbd>P</kbd> pauses.
            </p>
          </div>
        </div>
      )}

      {screen !== "menu" && (
        <div className="hud">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold tracking-widest text-primary">{level.name}</p>
              <p className="font-mono text-3xl font-bold leading-none text-fg">
                <span ref={scoreRef}>0</span>
              </p>
            </div>
            <div className="flex gap-2">
              <button type="button" className="icon-btn" onClick={toggleMute} aria-label={save.mute ? "Unmute" : "Mute"}>
                {save.mute ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
              </button>
              {screen === "play" && (
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Pause"
                  onClick={() => {
                    inputRef.current.held = false;
                    go("pause");
                  }}
                >
                  <Pause className="size-5" />
                </button>
              )}
            </div>
          </div>
          <div className="mt-3 flex items-center gap-3">
            <div className="track flex-1">
              <span ref={barRef} style={{ width: "0%" }} />
            </div>
            <span ref={pctRef} className="w-12 text-right font-mono text-sm text-fg">
              0%
            </span>
          </div>
          <div className="mt-2">
            <span ref={modeRef} className="rounded-full border border-line bg-surface px-3 py-1 text-xs font-bold tracking-widest text-primary">
              CUBE
            </span>
          </div>
          <div className="flex-1" />
          {screen === "play" && <p className="text-center text-sm text-muted">Tap anywhere to jump. Hold to fly.</p>}
        </div>
      )}

      {screen === "pause" && (
        <Modal
          kicker="Paused"
          title={level.name}
          detail="The beat is waiting."
          primary="Resume"
          onPrimary={() => go("play")}
          secondary="Retry"
          onSecondary={() => boot(level, "play")}
          tertiary="Levels"
          onTertiary={() => {
            audioRef.current?.stop();
            boot(LEVELS[0], "menu");
          }}
        />
      )}

      {screen === "dead" && attempt && (
        <Modal
          kicker={progressOf(attempt) > 0.72 ? "So close" : "Crashed"}
          title={`${Math.round(progressOf(attempt) * 100)}%`}
          detail={`${attempt.score.toLocaleString()} pts · ${attempt.coins} coins · ${attempt.closes} close calls`}
          primary="Retry"
          onPrimary={() => boot(level, "play")}
          secondary="Levels"
          onSecondary={() => {
            audioRef.current?.stop();
            boot(LEVELS[0], "menu");
          }}
        />
      )}

      {screen === "win" && attempt && (
        <Modal
          kicker="Level clear"
          title={attempt.score.toLocaleString()}
          detail={`${attempt.coins}/${attempt.level.coins.length} coins · ${attempt.closes} close calls`}
          stars={starsFor(1, true, attempt.coins, attempt.level.coins.length)}
          primary={level.index < LEVELS.length - 1 ? "Next" : "Levels"}
          onPrimary={() => {
            if (level.index < LEVELS.length - 1) boot(LEVELS[level.index + 1], "play");
            else {
              audioRef.current?.stop();
              boot(LEVELS[0], "menu");
            }
          }}
          secondary="Replay"
          onSecondary={() => boot(level, "play")}
          tertiary="Levels"
          onTertiary={() => {
            audioRef.current?.stop();
            boot(LEVELS[0], "menu");
          }}
        />
      )}
    </div>
  );
}

function labelMode(mode: Run["mode"], grav: number) {
  if (mode === "cube" && grav < 0) return "CUBE · FLIP";
  if (mode === "ship") return "SHIP · HOLD";
  if (mode === "wave") return "WAVE · HOLD";
  if (mode === "ball") return "BALL · TAP FLIP";
  return "CUBE";
}

function Stars({ n }: { n: number }) {
  return (
    <span className="flex" aria-label={`${n} of 3 stars`}>
      {[0, 1, 2].map((i) => (
        <Star key={i} className={i < n ? "size-3.5 fill-gold text-gold" : "size-3.5 text-line"} />
      ))}
    </span>
  );
}

function Modal({
  kicker,
  title,
  detail,
  stars,
  primary,
  onPrimary,
  secondary,
  onSecondary,
  tertiary,
  onTertiary,
}: {
  kicker: string;
  title: string;
  detail: string;
  stars?: number;
  primary: string;
  onPrimary: () => void;
  secondary: string;
  onSecondary: () => void;
  tertiary?: string;
  onTertiary?: () => void;
}) {
  const PrimaryIcon = primary === "Retry" || primary === "Replay" ? RotateCcw : primary === "Levels" ? House : Play;
  return (
    <div className="modal">
      <div className="panel w-full max-w-sm p-5 text-center">
        <p className="text-xs font-bold tracking-widest text-primary">{kicker}</p>
        <h2 className="mt-1 font-mono text-4xl font-bold text-fg">{title}</h2>
        {typeof stars === "number" && (
          <div className="mt-2 flex justify-center">
            <Stars n={stars} />
          </div>
        )}
        <p className="mt-2 text-sm text-muted">{detail}</p>
        <div className="mt-5 flex flex-col gap-2">
          <button type="button" className="btn btn-primary w-full" onClick={onPrimary}>
            <PrimaryIcon className="size-4" />
            {primary}
          </button>
          <button type="button" className="btn btn-ghost w-full" onClick={onSecondary}>
            {secondary}
          </button>
          {tertiary && onTertiary && (
            <button type="button" className="btn btn-ghost w-full" onClick={onTertiary}>
              <House className="size-4" />
              {tertiary}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

declare global {
  interface Window {
    __zdash?: {
      start: (id: string) => void;
      readonly state: {
        screen: Screen;
        levelId: string;
        x: number;
        y: number;
        score: number;
        progress: number;
        dead: boolean;
        won: boolean;
        mode: string;
        grav: number;
      };
    };
  }
}
