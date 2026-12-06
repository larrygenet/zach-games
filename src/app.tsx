import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Play } from "lucide-react";
import { GAMES } from "@/games";

function currentSlug(): string {
  return window.location.hash.replace(/^#\/?/, "");
}

export function App() {
  const [slug, setSlug] = useState(currentSlug);

  useEffect(() => {
    const onHash = () => setSlug(currentSlug());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const game = GAMES.find((g) => g.slug === slug);
  const Game = useMemo(() => (game ? lazy(game.load) : null), [game]);

  useEffect(() => {
    document.title = game ? `${game.title} · Zach Games` : "Zach Games";
  }, [game]);

  if (game && Game) {
    return (
      <>
        <Suspense fallback={<div className="stage" />}>
          <Game />
        </Suspense>
        <a href="#/" className="arcade-back" aria-label="Back to all games">
          <ArrowLeft className="size-4" />
          Arcade
        </a>
      </>
    );
  }

  return (
    <div className="stage">
      <div className="scroll-layer">
        <div className="mx-auto flex w-full max-w-md flex-col gap-4 px-4 py-2">
          <header>
            <p className="text-xs font-bold tracking-widest text-primary">THE ARCADE</p>
            <h1 className="text-5xl font-extrabold leading-none text-fg">ZACH GAMES</h1>
            <p className="mt-2 text-sm leading-snug text-muted">Pick a game. Scores stay on this device.</p>
          </header>
          <ul className="flex flex-col gap-3">
            {GAMES.map((g) => (
              <li key={g.slug}>
                <a href={`#/${g.slug}`} className="panel flex items-center gap-3 p-4 no-underline">
                  <div className="min-w-0 flex-1">
                    <h2 className="text-xl font-bold text-fg">{g.title}</h2>
                    <p className="text-sm text-muted">{g.tagline}</p>
                  </div>
                  <span className="btn btn-primary shrink-0">
                    <Play className="size-4" />
                    Play
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
