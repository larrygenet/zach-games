import type { ComponentType } from "react";

export interface GameEntry {
  /** URL slug: the game lives at #/<slug>. */
  slug: string;
  title: string;
  tagline: string;
  /** Lazy loader so each game ships as its own chunk. */
  load: () => Promise<{ default: ComponentType }>;
}

// The arcade lineup. To add a game: build it under src/games/<slug>/ and add one entry here.
export const GAMES: GameEntry[] = [
  {
    slug: "z-dash",
    title: "Z-Dash",
    tagline: "A neon rhythm runner. Jump, fly, flip gravity.",
    load: () => import("@/components/z-dash").then((m) => ({ default: m.ZDash })),
  },
];
