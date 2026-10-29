"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { onEngine } from "@/lib/engine";

// A motor egy rejtett natív range mezőt figyel (id alapján). Ezek a komponensek azt a mezőt mozgatják,
// és a motor 'controls' jelzésére újraolvassák az értékét.
function nativeInput(id: string) {
  return document.getElementById(id) as HTMLInputElement | null;
}
function setNative(id: string, v: number) {
  const el = nativeInput(id);
  if (!el) return;
  el.value = String(v);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}
function useNativeValue(id: string, fallback: number) {
  const [v, setV] = useState(fallback);
  useEffect(() => {
    const read = () => {
      const el = nativeInput(id);
      if (el) setV(+el.value);
    };
    read();
    const el = nativeInput(id);
    el?.addEventListener("input", read);
    const off = onEngine((t: string) => {
      if (t === "controls" || t === "select") read();
    });
    return () => {
      el?.removeEventListener("input", read);
      off();
    };
  }, [id]);
  return v;
}

type RulerProps = { id: string; label: string; min: number; max: number; step: number; fmt?: (v: number) => string; parse?: (s: string) => number; center?: boolean };

/** Vonalzó-csúszka: beosztásos sáv, piros mutató, szerkeszthető értékdoboz, ↑/↓ billentyű. */
export function Ruler({ id, label, min, max, step, fmt = (v) => String(v), parse = (s) => parseFloat(s), center }: RulerProps) {
  const v = useNativeValue(id, min);
  const [edit, setEdit] = useState<string | null>(null);
  const track = useRef<HTMLDivElement>(null);
  const clamp = (x: number) => Math.min(max, Math.max(min, Math.round(x / step) * step));
  const frac = (v - min) / (max - min);
  const zero = center ? (0 - min) / (max - min) : 0;
  const fromX = (clientX: number) => {
    const r = track.current!.getBoundingClientRect();
    setNative(id, +clamp(min + ((clientX - r.left) / r.width) * (max - min)).toFixed(4));
  };
  return (
    <div className="ruler">
      <div className="rl">
        <span>{label}</span>
        {edit === null ? (
          <button className="vbox" onClick={() => setEdit(fmt(v))} title="Kattints a pontos értékhez">{fmt(v)}</button>
        ) : (
          <input
            className="vbox"
            autoFocus
            value={edit}
            onChange={(e) => setEdit(e.target.value)}
            onBlur={() => setEdit(null)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                const n = parse(edit);
                if (!Number.isNaN(n)) setNative(id, clamp(n));
                setEdit(null);
              } else if (e.key === "Escape") setEdit(null);
            }}
          />
        )}
      </div>
      <div
        ref={track}
        className="rtrack"
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={v}
        onPointerDown={(e) => {
          (e.target as HTMLElement).setPointerCapture(e.pointerId);
          fromX(e.clientX);
        }}
        onPointerMove={(e) => {
          if (e.buttons) fromX(e.clientX);
        }}
        onKeyDown={(e) => {
          const k = e.shiftKey ? 10 : 1;
          if (e.key === "ArrowUp" || e.key === "ArrowRight") { e.preventDefault(); setNative(id, clamp(v + step * k)); }
          if (e.key === "ArrowDown" || e.key === "ArrowLeft") { e.preventDefault(); setNative(id, clamp(v - step * k)); }
        }}
      >
        <div className="fill" style={center ? { left: `${Math.min(zero, frac) * 100}%`, width: `${Math.abs(frac - zero) * 100}%` } : { width: `${frac * 100}%` }} />
        <div className="ptr" style={{ left: `${frac * 100}%` }} />
      </div>
    </div>
  );
}

/** Számmező: függőleges húzással állítható, kattintásra beírható. Egy rejtett range mezőt hajt. */
export function NumField({ id, label, min, max, step }: { id: string; label: string; min: number; max: number; step: number }) {
  const v = useNativeValue(id, min);
  const [txt, setTxt] = useState<string | null>(null);
  const drag = useRef<{ y: number; v: number } | null>(null);
  const clamp = (x: number) => Math.min(max, Math.max(min, Math.round(x / step) * step));
  return (
    <div
      className="num"
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).tagName === "INPUT") return;
        drag.current = { y: e.clientY, v };
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!drag.current || !e.buttons) return;
        setNative(id, +clamp(drag.current.v + (drag.current.y - e.clientY) * step).toFixed(3));
      }}
      onPointerUp={() => (drag.current = null)}
      title="Húzd fel/le, vagy kattints és írd be"
    >
      <label>{label}</label>
      <input
        value={txt ?? String(v)}
        onFocus={() => setTxt(String(v))}
        onChange={(e) => setTxt(e.target.value)}
        onBlur={() => {
          const n = parseFloat(txt ?? "");
          if (!Number.isNaN(n)) setNative(id, clamp(n));
          setTxt(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          if (e.key === "Escape") { setTxt(null); (e.target as HTMLInputElement).blur(); }
        }}
      />
    </div>
  );
}

/** Összecsukható szakasz. */
export function Coll({ title, children, beta }: { title: string; children: React.ReactNode; beta?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="coll">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="sec">{title} {beta && <span className="beta">β</span>}</span>
        <span>{open ? "▾" : "▸"}</span>
      </button>
      <div className={open ? "" : "hidden"}>{children}</div>
    </div>
  );
}

// --- megerősítő ablak (a natív confirm() a beépített böngészőben néma) ---
type Ask = { title: string; text: string; ok: string; danger?: boolean; resolve: (v: boolean) => void } | null;
let ask: Ask = null;
const subs = new Set<() => void>();
export function confirmBox(title: string, text: string, ok = "Igen", danger = true) {
  return new Promise<boolean>((resolve) => {
    ask = { title, text, ok, danger, resolve };
    subs.forEach((s) => s());
  });
}
export function ConfirmHost() {
  const cur = useSyncExternalStore(
    (cb) => { subs.add(cb); return () => subs.delete(cb); },
    () => ask,
    () => null,
  );
  if (!cur) return null;
  const done = (v: boolean) => {
    cur.resolve(v);
    ask = null;
    subs.forEach((s) => s());
  };
  return (
    <div className="modalBack" onMouseDown={(e) => e.target === e.currentTarget && done(false)}>
      <div className="modal" role="alertdialog" aria-modal="true">
        <h3>{cur.title}</h3>
        <p>{cur.text}</p>
        <div className="modalBtns">
          <button className={`btn ${cur.danger ? "danger" : "primary"}`} autoFocus onClick={() => done(true)}>{cur.ok}</button>
          <button className="btn ghost" onClick={() => done(false)}>Mégse</button>
        </div>
      </div>
    </div>
  );
}

/** Látszik-e éppen a nézet (a rejtett nézetek ne számoljanak minden tollvonásra). */
export function useViewVisible(id: string) {
  const [v, setV] = useState(false);
  useEffect(() => {
    const f = (e: Event) => setV((e as CustomEvent).detail === id);
    window.addEventListener("ductus:view", f);
    return () => window.removeEventListener("ductus:view", f);
  }, [id]);
  return v;
}

/** Motor-esemény → újrarajzolás. */
export function useEngineTick(types: string[]) {
  const [, setT] = useState(0);
  const key = types.join(",");
  useEffect(() => onEngine((t: string) => { if (key.split(",").includes(t)) setT((x) => x + 1); }), [key]);
}

export const Icon = {
  pen: <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"><path d="M11 2.5l2.5 2.5L6 12.5 3 13l.5-3z" /></svg>,
  line: <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"><path d="M3 13L13 3" /><circle cx="3" cy="13" r="1.2" /><circle cx="13" cy="3" r="1.2" /></svg>,
  poly: <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round"><path d="M3 12L5 3l8 2-1 8z" /></svg>,
  erase: <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round"><path d="M6 13h7M3.5 9.5l5-5 4 4-4.5 4.5H5.5z" /></svg>,
  node: <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round"><path d="M4 3l8 5-3.5 1L7 12.5z" /></svg>,
  fill: <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4"><rect x="2.5" y="2.5" width="11" height="11" /><path d="M2.5 13.5l11-11" /><path d="M2.5 9l6.5-6.5M7 13.5L13.5 7" /></svg>,
  xform: <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"><rect x="3" y="3" width="10" height="10" strokeDasharray="2 2" /><path d="M10 13h3v-3M6 3H3v3" /></svg>,
  grid: <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4"><rect x="2.5" y="2.5" width="11" height="11" /><path d="M8 2.5v11M2.5 8h11" /></svg>,
  undo: <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9.5L2.5 6 6 2.5" /><path d="M2.5 6h7a4 4 0 010 8H7" /></svg>,
  redo: <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"><path d="M10 9.5L13.5 6 10 2.5" /><path d="M13.5 6h-7a4 4 0 000 8H9" /></svg>,
  pencil: <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"><path d="M3 13l1-3.5L11.5 2l2.5 2.5L6.5 12z" /><path d="M10 3.5l2.5 2.5" /></svg>,
  speaker: <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 6h2.5l3.5-3v10L5 10H2.5z" /><path d="M11 5.5a3.5 3.5 0 010 5M12.8 3.8a6 6 0 010 8.4" /></svg>,
  mute: <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 6h2.5l3.5-3v10L5 10H2.5z" /><path d="M11 6l3.5 4M14.5 6L11 10" /></svg>,
  moon: <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4"><path d="M13 9.5A5.5 5.5 0 016.5 3 5.5 5.5 0 1013 9.5z" /></svg>,
  sun: <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"><circle cx="8" cy="8" r="3" /><path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1" /></svg>,
  clip: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21 11.5l-8.6 8.6a5.5 5.5 0 01-7.8-7.8l8.6-8.6a3.7 3.7 0 015.2 5.2l-8.6 8.6a1.8 1.8 0 01-2.6-2.6l7.9-7.9" /></svg>,
  send: <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M8 13V3M3.5 7.5L8 3l4.5 4.5" /></svg>,
};
