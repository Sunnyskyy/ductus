"use client";

import { useEffect, useRef, useState } from "react";
import { onEngine } from "@/lib/engine";
import { getEngine, showView, whenEngine } from "./engineStore";
import FontLoader from "./FontLoader";
import { Icon } from "./ui";

const hm = (t: number) => new Date(t).toLocaleTimeString("hu-HU", { hour: "2-digit", minute: "2-digit" });
const click = (id: string) => document.getElementById(id)?.click();

function useOutside(open: boolean, close: () => void) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const f = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) close(); };
    document.addEventListener("mousedown", f);
    return () => document.removeEventListener("mousedown", f);
  }, [open, close]);
  return box;
}

function SaveState() {
  const [s, setS] = useState<{ kind: "idle" | "dirty" | "saved" | "error"; at?: number }>({ kind: "idle" });
  useEffect(() => onEngine((t: string, d: unknown) => {
    if (t === "dirty") setS((x) => (x.kind === "error" ? x : { ...x, kind: "dirty" }));
    if (t === "saved") setS({ kind: "saved", at: (d as { at: number }).at });
    if (t === "saveError") setS({ kind: "error" });
  }), []);
  return (
    <div className={`saveDot ${s.kind}`}>
      <i />
      {s.kind === "saved" ? `Mentve · ${hm(s.at!)}` : s.kind === "dirty" ? "Mentés…" : s.kind === "error" ? "Mentés hiba!" : "Kész"}
    </div>
  );
}

function SaveMenu() {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState<{ at: number; n: number }[]>([]);
  const box = useOutside(open, () => setOpen(false));
  useEffect(() => { if (open) getEngine()?.listVersions().then(setV); }, [open]);
  return (
    <div className="menuWrap" ref={box}>
      <div style={{ display: "flex" }}>
        <button className="btn" style={{ borderRadius: "999px 0 0 999px" }} title="Mentés most, új verzióként" onClick={() => getEngine()?.saveNow()}>Mentés <span className="kbd">⌘S</span></button>
        <button className="btn" style={{ borderRadius: "0 999px 999px 0", borderLeft: 0, padding: "0 10px" }} aria-label="Korábbi verziók" onClick={() => setOpen((o) => !o)}>▾</button>
      </div>
      {open && (
        <div className="menu">
          <div className="sec">Mentett verziók</div>
          {!v.length && <p className="hint">Még nincs kézi mentés.</p>}
          {v.map((x, i) => (
            <button key={x.at} onClick={async () => { await getEngine()?.loadVersion(i); setOpen(false); }}>
              <span>{new Date(x.at).toLocaleString("hu-HU", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</span>
              <small>{x.n} betű</small>
            </button>
          ))}
          <p className="hint">A böngészőben tárolódik. Fájlba: Export → Projekt mentése.</p>
        </div>
      )}
    </div>
  );
}

function ExportMenu() {
  const [open, setOpen] = useState(false);
  const [issues, setIssues] = useState(0);
  const box = useOutside(open, () => setOpen(false));
  useEffect(() => {
    let t = 0;
    const count = () => { clearTimeout(t); t = window.setTimeout(() => { const e = getEngine(); if (e) setIssues(e.exportIssues().filter((i) => i.level !== "ok").length); }, 800); };
    whenEngine(count);
    return onEngine((ty: string) => { if (ty === "saved") count(); });
  }, []);
  const go = (f: () => void) => () => { f(); setOpen(false); };
  const cur = getEngine()?.current() ?? "";
  return (
    <div className="menuWrap" ref={box}>
      <button className="btn primary" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        Export ▾ <span className="exportSub" style={{ opacity: 0.6 }}>OTF · SVG · Procreate</span>
        {issues > 0 && <span className="issueBadge" title="Export előtti figyelmeztetések">{issues}</span>}
      </button>
      {open && (
        <div className="menu" style={{ minWidth: 300 }}>
          <div className="sec">Font</div>
          <button onClick={go(() => click("dlOtf"))}><span>OTF letöltése</span><small>kerninggel</small></button>
          <button onClick={go(() => showView("spacingView"))}><span>Export ellenőrzés és metaadat</span>{issues > 0 ? <span className="issueBadge">{issues}</span> : <small>rendben</small>}</button>
          <hr />
          <div className="sec">Ez a betű („{cur}”)</div>
          <button onClick={go(() => { const e = getEngine(); const svg = e?.svgOf(); if (e && svg) e.download(new Blob([svg], { type: "image/svg+xml" }), `ductus-${e.fileSafe()}-${cur.codePointAt(0)!.toString(16)}.svg`); else e?.setStatus("Ezen a lapon még nincs betű."); })}><span>SVG</span><small>logóhoz</small></button>
          <button onClick={go(() => getEngine()?.exportLetter("psd"))}><span>Procreate · PSD</span><small>rács + betű réteg</small></button>
          <button onClick={go(() => getEngine()?.exportLetter("png"))}><span>PNG</span><small>ráccsal egyben</small></button>
          <hr />
          <div className="sec">Procreate sablon</div>
          <button onClick={go(() => { click("navImport"); click("mGrid"); })}><span>Cellás sablon letöltése</span><small>Képből fül</small></button>
          <button onClick={go(() => { click("navImport"); click("mGrid"); setTimeout(() => click("impFile"), 50); })}><span>Kész rajz betöltése (PNG)</span></button>
          <hr />
          <div className="sec">Projekt</div>
          <button onClick={go(() => click("saveProj"))}><span>Projekt mentése</span><small>.json</small></button>
          <button onClick={go(() => click("loadProjBtn"))}><span>Projekt megnyitása</span></button>
          <button onClick={go(() => click("dlJson"))}><span>Glyph JSON a 3D-hez</span></button>
        </div>
      )}
      <button id="dlOtf" className="hidden" />
      <button id="dlJson" className="hidden" />
      <button id="saveProj" className="hidden" />
      <button id="loadProjBtn" className="hidden" />
      <input type="file" id="loadProj" accept=".json" hidden />
    </div>
  );
}

function ThemeToggle() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    let d = false;
    try { d = localStorage.getItem("ductus-theme") === "dark"; } catch {}
    if (d) { document.documentElement.dataset.theme = "dark"; queueMicrotask(() => setDark(true)); whenEngine((e) => e.theme()); }
  }, []);
  const flip = () => {
    const d = !dark;
    setDark(d);
    if (d) document.documentElement.dataset.theme = "dark";
    else delete document.documentElement.dataset.theme;
    try { localStorage.setItem("ductus-theme", d ? "dark" : "light"); } catch {}
    getEngine()?.theme();
  };
  return (
    <button className="iconBtn" onClick={flip} title={dark ? "Világos papír" : "Sötétkamra mód"} aria-label="Téma váltása">{dark ? Icon.sun : Icon.moon}</button>
  );
}

export default function Header() {
  const [view, setView] = useState("drawView");
  useEffect(() => {
    const f = (e: Event) => setView((e as CustomEvent).detail);
    window.addEventListener("ductus:view", f);
    return () => window.removeEventListener("ductus:view", f);
  }, []);
  const mode = view === "importView" ? "import" : "draw";
  // A nézetváltás itt történik (a React a gombok onclick tulajdonságát felülírná, ha a motor kötné).
  const nav = (v: string) => () => showView(v);
  return (
    <header className="top">
      <div className="logo"><b>Ductus</b><span>MŌRE</span></div>
      <nav className="modes">
        <button className={mode === "draw" ? "on" : ""} onClick={nav("drawView")}><span className="n">01</span>Rajzolás</button>
        <button id="navImport" className={mode === "import" ? "on" : ""} onClick={nav("importView")}><span className="n">02</span>Képből</button>
        <FontLoader />
        <button className="soon" disabled title="Hamarosan"><span className="n">04</span>3D</button>
      </nav>
      <SaveState />
      <div className="acts">
        <ThemeToggle />
        <SaveMenu />
        <ExportMenu />
      </div>
    </header>
  );
}
