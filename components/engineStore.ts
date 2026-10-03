// A motor API-ja: a Studio indítja, a többi komponens innen éri el.
export type EngineState = {
  current: string;
  template: string;
  style: { wv: number; contrast: number; cap: "round" | "square"; cb: number; mid: number; bowl: number; slant: number };
  metrics: { cap: number; xh: number; desc: number; gridW: number };
  drawn: string;
  generated: string;
  ai: string;
  missing: string;
};
export type Snapshot = unknown;
export type EngineApi = {
  state(): EngineState;
  snapshot(): Snapshot;
  restore(s: Snapshot): void;
  setStatus(t: string): void;
  setTemplate(name: string): boolean;
  setStyle(p: Record<string, unknown>): void;
  setMetrics(p: Record<string, unknown>): void;
  generate(set: string): number;
  measure(ch: string, set?: string): boolean;
  select(ch: string): boolean;
  sheet(chars?: string[]): { chars: string; png: string } | null;
  saveNow(label?: string): Promise<boolean>;
  listVersions(): Promise<{ at: number; label: string; n: number }[]>;
  loadVersion(i: number): Promise<boolean>;
  refreshMap(): void;
  hasWork(): boolean;
  exportLetter(format: "psd" | "png"): void;
  current(): string;
  undo(): void;
  redo(): void;
  history(): { canUndo: boolean; canRedo: boolean };
  loadFont(buf: ArrayBuffer, opts?: { overwrite?: boolean }): { n: number; skip: number; name: string } | null;
};

let engine: EngineApi | null = null;
const waiters = new Set<(e: EngineApi) => void>();

export function setEngine(e: EngineApi) {
  engine = e;
  waiters.forEach((w) => w(e));
  waiters.clear();
}
export function getEngine() {
  return engine;
}
export function whenEngine(fn: (e: EngineApi) => void) {
  if (engine) fn(engine);
  else waiters.add(fn);
}
