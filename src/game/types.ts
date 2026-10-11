export type Mode = "cube" | "ship" | "ball" | "wave";
export type SpikeDir = "up" | "down" | "left" | "right";
export type OrbKind = "yellow" | "blue" | "pink";
export type PadKind = "yellow" | "pink";

export interface Rect {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Spike {
  id: number;
  x: number;
  y: number;
  dir: SpikeDir;
}

export interface Coin {
  id: number;
  x: number;
  y: number;
}

export interface Pad {
  id: number;
  x: number;
  y: number;
  kind: PadKind;
}

export interface Orb {
  id: number;
  x: number;
  y: number;
  kind: OrbKind;
}

export interface Portal {
  id: number;
  x: number;
  y: number;
  mode: Mode;
  grav: 1 | -1;
}

export interface LevelDef {
  id: string;
  name: string;
  blurb: string;
  forms: string;
  index: number;
  w: number;
  h: number;
  speed: number;
  bpm: number;
  glow: string;
  grid: Uint8Array;
  solids: Rect[];
  spikes: Spike[];
  coins: Coin[];
  pads: Pad[];
  orbs: Orb[];
  portals: Portal[];
  spawn: { x: number; y: number; mode: Mode; grav: 1 | -1 };
  scale: number[];
}

export const BODY = 0.78;
export const HURT = 0.42;
export const NEAR = 0.92;
export const FLY_HURT = 0.4;
