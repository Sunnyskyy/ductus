// A motor API-ja: a Studio indítja, a többi komponens innen éri el.
export type Geo = { wv: number; contrast: number; cap: "round" | "square"; cb: number; mid: number; bowl: number; slant: number };
export type StyleParams = { geo: Geo; cap: number; xh: number; gridW: number };
export type EngineState = {
  current: string;
  template: string;
  style: Geo;
  metrics: { cap: number; xh: number; desc: number; gridW: number; capMaxForAccents: number };
  guides: { cap: number; xh: number; desc: number; gap: number; room: number; xmid: number; cmid: number };
  capFlat: number;
  drawn: string;
  generated: string;
  ai: string;
  missing: string;
};
export type Snapshot = unknown;
export type Preset = { id: string; name: string; source: "drawn" | "ai" | "saved"; params: StyleParams };
export type Issue = { level: "ok" | "warn" | "red"; title: string; detail: string };
export type Coverage = { name: string; total: number; done: number; missing: string }[];
export type Meta = { family: string; weight: number; version: string; ascender: number; descender: number };
export type GlyphInfo = { ch: string; adv: number | null; l: number; r: number; status: string };

export type EngineApi = {
  SETS: Record<string, { name: string; chars: string }>;
  ALL: string[];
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
  exportOTF(): void;
  current(): string;
  loadFont(buf: ArrayBuffer, opts?: { overwrite?: boolean }): { n: number; skip: number; name: string } | null;
  undo(): void;
  redo(): void;
  history(): { canUndo: boolean; canRedo: boolean };
  setTool(t: string): void;
  tool(): string;
  theme(): void;
  setCompare(on: boolean): void;
  compareDiff(): [string, number | string][] | null;
  glyphCanvas(ch: string): HTMLCanvasElement | null;
  glyphInfo(ch: string): GlyphInfo;
  sb(ch: string): { l: number; r: number };
  setSB(ch: string, v: { l?: number; r?: number }): void;
  kernSuggestions(): { pair: string; value: number; current: number | null }[];
  setKern(pair: string, v: number | null): void;
  kerning(): Record<string, number>;
  coverage(): Coverage;
  exportIssues(): Issue[];
  meta(): Meta;
  setMeta(m: Partial<Meta>): void;
  setFrSpacing(on: boolean): void;
  frSpacing(): boolean;
  setCapFlat(v: number): void;
  fontBuffer(): ArrayBuffer | null;
  styleParams(): StyleParams;
  renderWord(word: string, params: StyleParams | null, hPx?: number, color?: string): HTMLCanvasElement;
  deviation(): Record<string, { pct: number; items: [string, number][] }>;
  presets(): Preset[];
  savePreset(name: string, source?: Preset["source"], params?: StyleParams): void;
  removePreset(id: string): void;
  applyPreset(id: string): boolean;
  regenOne(ch: string): number;
  resetStyle(): void;
  clearGenerated(): number;
  clearCurrent(): void;
  svgOf(ch?: string): string | null;
  download(b: Blob, name: string): void;
  fileSafe(): string;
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

// nézetváltás: a motor a <nav> gombokra köt, a többi nézetet innen kapcsoljuk
export function showView(id: string) {
  document.querySelectorAll(".view").forEach((v) => v.classList.toggle("on", v.id === id));
  window.dispatchEvent(new CustomEvent("ductus:view", { detail: id }));
}
