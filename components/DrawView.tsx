"use client";

import { useEffect, useRef, useState } from "react";
import { onEngine } from "@/lib/engine";
import { getEngine, showView, whenEngine } from "./engineStore";
import { Coll, Icon, NumField, Ruler, confirmBox, useEngineTick } from "./ui";
import { EnkiCommand, EnkiHistory } from "./Enki";
import { playKey, soundOn, setSound } from "@/lib/typewriter";

// A motor a rejtett natív mezőket (id) figyeli; a látható vezérlők ezeket hajtják.
const H = ({ id, min, max, step, out }: { id: string; min: number; max: number; step: number; out?: string }) => (
  <>
    <input type="range" id={id} min={min} max={max} step={step} className="hidden" />
    <output id={out ?? "o" + id[0].toUpperCase() + id.slice(1)} className="hidden" />
  </>
);

const TOOLS: [string, string, string][] = [
  ["pen", "P", "Toll"], ["line", "L", "Vonal"], ["poly", "O", "Kontúr"], ["erase", "E", "Radír"],
  ["node", "A", "Pont-szerkesztés"], ["fill", "F", "Kitöltés"], ["xform", "T", "Formázás"], ["grid", "G", "Rács"],
];

function Toolbar() {
  const [h, setH] = useState({ canUndo: false, canRedo: false });
  const [pencil, setPencil] = useState(false);
  useEffect(() => onEngine((t: string, d: unknown) => {
    if (t === "history") setH(d as typeof h);
    if (t === "controls") setPencil(!!(document.getElementById("penOnly") as HTMLInputElement | null)?.checked);
  }), []);
  return (
    <aside className="toolbar" aria-label="Eszközök">
      <div id="toolRow" role="toolbar">
        {TOOLS.map(([k, sc, name]) => (
          <button key={k} data-tool={k} className="key" title={`${name} (${sc})`} aria-label={name}>
            {Icon[k as keyof typeof Icon]}
            <span className="sc">{sc}</span>
          </button>
        ))}
      </div>
      <div className="tsep" />
      <button className="plain" disabled={!h.canUndo} title="Visszavonás (⌘Z)" aria-label="Visszavonás" onClick={() => getEngine()?.undo()}>{Icon.undo}</button>
      <button className="plain" disabled={!h.canRedo} title="Újra (⇧⌘Z)" aria-label="Újra" onClick={() => getEngine()?.redo()}>{Icon.redo}</button>
      <button id="undo" className="hidden" aria-hidden />
      <div className="grow" />
      <input type="checkbox" id="penOnly" className="hidden" onChange={(e) => setPencil(e.target.checked)} />
      <button className={`key pencil ${pencil ? "on" : ""}`} title="Csak Apple Pencil (tenyér figyelmen kívül)" aria-pressed={pencil} onClick={() => document.getElementById("penOnly")?.click()}>{Icon.pencil}</button>
      <p id="toolHint" className="hidden" />
    </aside>
  );
}

function StylePanel() {
  useEngineTick(["dirty", "select", "controls"]);
  const e = getEngine();
  const st = e?.state();
  const marks = e ? e.SETS.marks.chars + e.SETS.punct.chars : "";
  const drawn = st ? [...st.drawn].filter((c) => !marks.includes(c)) : [];
  const next = ["R", "n", "O", "H", "o", "a", "e", "S"].filter((c) => !drawn.includes(c)).slice(0, 3);
  return (
    <section
      className="stylePanel"
      onKeyDown={(ev) => {
        const t = ev.target as HTMLElement;
        if (ev.key === "Enter" && !t.matches("input,textarea,select")) { ev.preventDefault(); document.getElementById("geoGen")?.click(); }
      }}
    >
      <div className="spBody">
        <div className="spHead">
          <span className="sec">Stílus</span>
          <button onClick={() => getEngine()?.resetStyle()} title="Stílus visszaállítása alapértékre">⟲ ALAPÉRT.</button>
        </div>
        <H id="geoW" min={8} max={220} step={1} />
        <H id="geoC" min={0.3} max={1.3} step={0.02} />
        <H id="geoM" min={0.25} max={0.75} step={0.01} />
        <H id="geoCb" min={0.15} max={0.6} step={0.01} />
        <H id="geoS" min={-12} max={20} step={1} />
        <Ruler id="geoW" label="Vastagság" min={8} max={220} step={1} />
        <Ruler id="geoC" label="Kontraszt" min={0.3} max={1.3} step={0.02} fmt={(v) => v.toFixed(2)} />
        <Ruler id="geoM" label="Középvonal" min={0.25} max={0.75} step={0.01} fmt={(v) => Math.round(v * 100) + "%"} parse={(s) => parseFloat(s) / 100} />
        <Ruler id="geoCb" label="Keresztszár" min={0.15} max={0.6} step={0.01} fmt={(v) => Math.round(v * 100) + "%"} parse={(s) => parseFloat(s) / 100} />
        <Ruler id="geoS" label="Dőlés" min={-12} max={20} step={1} fmt={(v) => v + "°"} />
        <div className="ruler">
          <div className="rl"><span>Végződés</span></div>
          <div className="seg">
            <button id="geoRound">◖ Kerek</button>
            <button id="geoSquare">▮ Egyenes</button>
          </div>
        </div>

        <div className="group">
          <span className="sec">Toll</span>
          <H id="size" min={2} max={70} step={1} />
          <H id="pa" min={0} max={1} step={0.05} />
          <Ruler id="size" label="Tollvastagság" min={2} max={70} step={1} />
          <Ruler id="pa" label="Nyomásérzékenység" min={0} max={1} step={0.05} fmt={(v) => v.toFixed(2)} />
        </div>

        <div className="group">
          <span className="sec">Generálás</span>
          <p className="hint" style={{ marginTop: 8 }}>Forrás: rajzolt betűk (kattints, hogy abból mérjen)</p>
          <div className="chips">
            {drawn.slice(0, 12).map((c) => (
              <button key={c} className="chip" title={`Stílus mérése: ${c}`} onClick={() => getEngine()?.measure(c, "none")}>{c}</button>
            ))}
            {next.length > 0 && (
              <button className="chip ghost" title="Javasolt következő betűk: ezek mondják el a legtöbbet a stílusról" onClick={() => getEngine()?.select(next[0])}>+ {next.join(", ")}</button>
            )}
          </div>
          <select id="geoSet" className="field" style={{ marginTop: 12 }} aria-label="Mit generáljon" defaultValue="all">
            <option value="upper">Nagybetűk</option>
            <option value="lower">Kisbetűk</option>
            <option value="digits">Számok</option>
            <option value="all">Mindent (ékezetekkel)</option>
          </select>
          <button id="geoAnalyze" className="hidden" />
        </div>
      </div>
      <div className="spFoot">
        <button id="geoGen" className="btn primary block">Betűk generálása <span className="kbd">⏎</span></button>
        <div className="meta">
          <span>{st ? `${st.generated.length} generált · ${drawn.length} rajzolt` : ""}</span>
          <button className="link" onClick={async () => { if (await confirmBox("Generáltak törlése", "Minden generált, összerakott és AI-rajzolt betű törlődik. A kézzel rajzoltak megmaradnak. Visszavonható (⌘Z).", "Törlés")) getEngine()?.clearGenerated(); }}>Törlés</button>
          <button id="geoClear" className="hidden" />
        </div>
      </div>
    </section>
  );
}

// segédvonal-címkék a lap bal margóján, unit-érték a jobbon
function GuideMarks() {
  useEngineTick(["controls", "dirty"]);
  const g = getEngine()?.state().guides;
  if (!g) return null;
  const marks: [string, number][] = [
    ["ékezet", g.cap + g.gap], ["nagybetű", g.cap], ["nagy közép", Math.round(g.cap * g.cmid)], ["x-magasság", g.xh],
    ["közép", Math.round(g.xh * g.xmid)], ["alapvonal", 0], ["ereszték", g.desc],
  ];
  return (
    <>
      {marks.map(([n, u]) => (
        <div key={n} className="gmark" style={{ top: `${((950 - u) / 1200) * 100}%` }}>
          <span className="gl">{n}</span>
          <span className="gv">{u}</span>
        </div>
      ))}
    </>
  );
}

function CompareLabel({ on }: { on: boolean }) {
  useEngineTick(["dirty", "select", "controls"]);
  if (!on) return null;
  const d = getEngine()?.compareDiff();
  if (!d) return <div className="cmpLabel"><b>ÖSSZEVETÉS</b><br />ehhez a betűhöz nincs generált váz</div>;
  return (
    <div className="cmpLabel">
      <b>ELTÉRÉS</b>
      {d.map(([k, v]) => <div key={k}>{k} {typeof v === "number" && v > 0 ? "+" : ""}{v}</div>)}
    </div>
  );
}

const PAL = [["square", "Négyzetrács"], ["tgLines", "Typo-Grid · Lines"], ["tgCircles", "Typo-Grid · Circles"], ["tgFull", "Typo-Grid · Full"]] as const;
function PalIcon({ k }: { k: string }) {
  const s = { stroke: "currentColor", fill: "none", strokeWidth: 9 };
  if (k === "square") {
    const ls = [];
    for (let v = 0; v <= 300; v += 75) ls.push(<line key={"v" + v} x1={v} y1={0} x2={v} y2={400} {...s} strokeWidth={6} />);
    for (let v = 0; v <= 400; v += 80) ls.push(<line key={"h" + v} x1={0} y1={v} x2={300} y2={v} {...s} strokeWidth={6} />);
    return <svg viewBox="-12 -12 324 424">{ls}</svg>;
  }
  return (
    <svg viewBox="-12 -12 324 424">
      <rect x={0} y={0} width={300} height={400} {...s} />
      <line x1={150} y1={0} x2={150} y2={400} {...s} />
      <line x1={0} y1={200} x2={300} y2={200} {...s} />
      {k !== "tgCircles" && (<><line x1={0} y1={0} x2={300} y2={400} {...s} /><line x1={300} y1={0} x2={0} y2={400} {...s} /></>)}
      {k !== "tgLines" && (<><circle cx={150} cy={100} r={100} {...s} /><circle cx={150} cy={300} r={100} {...s} /></>)}
      {k === "tgFull" && <circle cx={150} cy={200} r={150} {...s} />}
    </svg>
  );
}
function Palette({ openGrid }: { openGrid: () => void }) {
  const [cur, setCur] = useState("square");
  useEffect(() => {
    whenEngine((e) => setCur(e.state().template));
    return onEngine((t: string, d: unknown) => { if (t === "preset") setCur(String(d)); });
  }, []);
  const known = PAL.some(([k]) => k === cur);
  return (
    <div className="palette" role="toolbar" aria-label="Rácstípus">
      {PAL.map(([k, n]) => (
        <button key={k} className={cur === k ? "on" : ""} title={n} aria-label={n} onClick={() => getEngine()?.setTemplate(k)}><PalIcon k={k} /></button>
      ))}
      <button className={`more ${known ? "" : "on"}`} title="Több rács és saját rácsok (Rács fül)" aria-label="Több rács" onClick={openGrid}>⋯</button>
    </div>
  );
}

function WorkBar({ compare, setCompare, zoom, setZoom }: { compare: boolean; setCompare: (b: boolean) => void; zoom: number; setZoom: (z: number) => void }) {
  useEngineTick(["select", "dirty", "spacing"]);
  const e = getEngine();
  const ch = e?.current() ?? "A";
  const i = e?.glyphInfo(ch);
  return (
    <div className="wbar">
      <Pages cur="drawView" />
      <div className="ginfo">
        <b>{ch}</b> · U+{ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}
        {i?.adv != null && <> · szél. {i.adv}</>} · bal {i?.l ?? "–"} · jobb {i?.r ?? "–"} · {i?.status}
      </div>
      <div className="right">
        <button className={`toggle ${compare ? "on" : ""}`} onClick={() => setCompare(!compare)} title="A rajzolt betű fölött a generátor saját változata">◐ Összevetés</button>
        <div className="zoom">
          <button onClick={() => setZoom(Math.max(0.5, +(zoom - 0.1).toFixed(2)))} aria-label="Kicsinyítés">−</button>
          <span>{Math.round(zoom * 100)}%</span>
          <button onClick={() => setZoom(Math.min(2.5, +(zoom + 0.1).toFixed(2)))} aria-label="Nagyítás">+</button>
        </div>
      </div>
    </div>
  );
}

export function Pages({ cur }: { cur: string }) {
  const P = [["drawView", "Rajzlap"], ["tableView", "Betűtábla"], ["spacingView", "Térköz & próba"]];
  return (
    <div className="pages" role="tablist">
      {P.map(([id, n]) => (
        <button key={id} role="tab" aria-selected={cur === id} className={cur === id ? "on" : ""} onClick={() => showView(id)}>{n}</button>
      ))}
    </div>
  );
}

function LetterRow() {
  const [group, setGroup] = useState("Nagybetűk");
  const sets = getEngine()?.SETS;
  useEffect(() => {
    const apply = (name: string) => document.querySelectorAll("#glyphList .cells").forEach((c) => c.classList.toggle("on", (c as HTMLElement).dataset.name === name));
    apply(group);
  }, [group]);
  useEffect(() => onEngine((t: string, d: unknown) => {
    if (t !== "select") return;
    const s = getEngine()?.SETS;
    if (!s) return;
    const hit = Object.values(s).find((x) => x.chars.includes(String(d)));
    if (hit) setGroup(hit.name);
  }), []);
  return (
    <div className="lrow">
      <select className="field" value={group} onChange={(e) => setGroup(e.target.value)} aria-label="Betűcsoport">
        {sets && Object.values(sets).map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}
      </select>
      <div id="glyphList" />
      <button className="more" aria-label="Görgetés jobbra" onClick={() => document.getElementById("glyphList")?.scrollBy({ left: 200, behavior: "smooth" })}>›</button>
    </div>
  );
}

// a próbasor a saját, éppen szerkesztett fontoddal (FontFace), írógép hanggal
function Proba() {
  const [sound, setS] = useState(true);
  const [size, setSize] = useState(30);
  useEffect(() => { queueMicrotask(() => setS(soundOn())); }, []);
  useEffect(() => {
    let t = 0, n = 0, prev: FontFace | null = null;
    const build = () => {
      clearTimeout(t);
      t = window.setTimeout(async () => {
        const buf = getEngine()?.fontBuffer();
        if (!buf) return;
        const fam = `DuctusLive${++n}`;
        try {
          const ff = new FontFace(fam, buf);
          await ff.load();
          document.fonts.add(ff);
          document.documentElement.style.setProperty("--live-font", `"${fam}"`);
          if (prev) document.fonts.delete(prev);
          prev = ff;
          window.dispatchEvent(new CustomEvent("ductus:font", { detail: fam }));
        } catch (err) { console.warn("élő font", err); }
      }, 700);
    };
    whenEngine(build);
    return onEngine((ty: string) => { if (ty === "saved" || ty === "spacing") build(); });
  }, []);
  return (
    <div className="proba">
      <div className="pfield" style={{ ["--pv-size" as string]: `${size}px` }}>
        <span className="sec">Próba</span>
        <input
          id="previewText"
          type="text"
          defaultValue="Hello MŌRE"
          aria-label="Próbaszöveg"
          spellCheck={false}
          style={{ fontFamily: "var(--live-font), var(--mono)" }}
          onKeyDown={(e) => playKey(e.key)}
        />
      </div>
      <canvas id="preview" />
      <label className="pctl" title="Próbaszöveg mérete">Aa<input type="range" min={16} max={64} value={size} onChange={(e) => setSize(+e.target.value)} /></label>
      <label className="pctl" title="Betűköz: a próbasorban és az exportált fontban">A↔V<input type="range" id="track" min={-150} max={300} step={5} /><output id="oTrack" /></label>
      <button className="iconBtn" onClick={() => { setSound(!sound); setS(!sound); }} title={sound ? "Írógép hang: be (kattints a némításhoz)" : "Írógép hang: ki"} aria-label="Írógép hang" aria-pressed={sound}>
        {sound ? Icon.speaker : Icon.mute}
      </button>
      <div className="legend">
        <span><i className="d" />rajzolt</span>
        <span><i />generált</span>
        <span><i className="a" />AI</span>
      </div>
    </div>
  );
}

function GlyphPreview() {
  useEngineTick(["select", "dirty"]);
  const cv = useRef<HTMLCanvasElement>(null);
  const e = getEngine();
  const ch = e?.current() ?? "A";
  useEffect(() => {
    const c = cv.current;
    if (!c || !e) return;
    const x = c.getContext("2d")!;
    c.width = c.height = 144;
    x.clearRect(0, 0, 144, 144);
    const src = e.glyphCanvas(ch);
    if (!src) return;
    x.drawImage(src, 0, 0, 144, 144);
    x.globalCompositeOperation = "source-in";
    x.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--ink");
    x.fillRect(0, 0, 144, 144);
  });
  const all = e?.ALL ?? [];
  const i = all.indexOf(ch);
  const prev = all[(i - 1 + all.length) % all.length], next = all[(i + 1) % all.length];
  const info = e?.glyphInfo(ch);
  const kind = ch !== ch.toLowerCase() ? "Nagy" : ch !== ch.toUpperCase() ? "Kis" : "";
  return (
    <div className="gprev">
      <canvas ref={cv} />
      <div>
        <div className="nm">{kind} {ch} · {info?.status}</div>
        <div className="nav">
          <button id="prev" className="btn small">← {prev}</button>
          <button id="next" className="btn small">{next} →</button>
        </div>
      </div>
    </div>
  );
}

function CapFlat() {
  const [v, setV] = useState(0.75);
  useEffect(() => whenEngine((e) => setV(e.state().capFlat)), []);
  return (
    <label className="chk" style={{ display: "block" }}>
      <span style={{ display: "flex", justifyContent: "space-between" }}><span>Nagybetűs ékezet magassága</span><span>{Math.round(v * 100)}%</span></span>
      <input type="range" min={0.4} max={1} step={0.05} value={v} onChange={(e) => { setV(+e.target.value); getEngine()?.setCapFlat(+e.target.value); }} />
    </label>
  );
}

function Inspector() {
  const [tab, setTab] = useState<"betu" | "racs" | "enki">("betu");
  useEffect(() => {
    const f = (e: Event) => setTab((e as CustomEvent).detail === "enki" ? "enki" : (e as CustomEvent).detail === "racs" ? "racs" : "betu");
    window.addEventListener("ductus:inspector", f);
    return () => window.removeEventListener("ductus:inspector", f);
  }, []);
  return (
    <section className="inspector">
      <div className="itabs" role="tablist">
        {([["betu", "Betű"], ["racs", "Rács"], ["enki", "Ductus"]] as const).map(([k, n]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{n}</button>
        ))}
      </div>

      <div className={`ipane ${tab === "betu" ? "on" : ""}`}>
        <GlyphPreview />
        <H id="adj" min={-250} max={250} step={5} />
        <Ruler id="adj" label="Szélesség igazítás" min={-250} max={250} step={5} center />
        <label className="chk"><input type="checkbox" id="ghost" /> Segédbetű a háttérben</label>
        <Coll title="Ékezetek">
          <p className="hint">Az ékezetjeleket egyszer kell megrajzolni (az Ékezetjelek csoportban, kisbetű fölé írva). A program automatikusan ráteszi őket az alapbetűkre.</p>
          <H id="capGap" min={0} max={160} step={5} />
          <H id="accRoom" min={120} max={320} step={5} />
          <Ruler id="capGap" label="Távolság a nagybetűtől" min={0} max={160} step={5} />
          <Ruler id="accRoom" label="Ékezet-sáv magassága" min={120} max={320} step={5} />
          <CapFlat />
          <ul className="hint" style={{ margin: "10px 0 0 14px" }}>
            <li>Nagybetű fölött laposabb (.case) változat, hogy beférjen a sorközbe.</li>
            <li>Ő Ű ő ű: dupla akut (˝). Ha nincs megrajzolva, két, egymáshoz közeli ´ jelből áll, sosem a trema átméretezése.</li>
            <li>Ç ç: a cedilla az alapvonal alatt, a betű közepéhez igazítva.</li>
            <li>Œ œ Æ æ: a két betű összeolvasztva.</li>
          </ul>
          <label className="chk"><input type="checkbox" id="accOver" /> A kézzel rajzolt ékezeteseket is felülírja</label>
          <button id="accBuild" className="btn primary block" style={{ marginTop: 10 }}>Ékezetes betűk összerakása</button>
        </Coll>
        <Coll title="AI rajzolás" beta>
          <select id="aiSet" className="field" aria-label="Mit egészítsen ki" defaultValue="upper">
            <option value="upper">Hiányzó nagybetűk</option><option value="lower">Hiányzó kisbetűk</option>
            <option value="digits">Hiányzó számok</option><option value="accent">Hiányzó magyar ékezetesek</option>
            <option value="accentFr">Hiányzó francia ékezetesek</option><option value="all">Minden hiányzó</option>
          </select>
          <button id="aiBtn" className="btn block" style={{ marginTop: 8 }}>Rajzolja meg a többit</button>
          <p className="hint" style={{ marginTop: 6 }}>Szabadkézi stílushoz. Az AI által rajzolt betűket piros pötty jelöli.</p>
        </Coll>
        <div style={{ marginTop: 22 }}>
          <button className="btn danger block" onClick={async () => { const ch = getEngine()?.current(); if (await confirmBox("Betű törlése", `A(z) „${ch}” rajza törlődik. Visszavonható (⌘Z).`, "Törlés")) getEngine()?.clearCurrent(); }}>Betű törlése</button>
          <button id="clear" className="hidden" />
        </div>
      </div>

      <div className={`ipane ${tab === "racs" ? "on" : ""}`}>
        <span className="sec">Rácstípus</span>
        <select id="gPreset" className="field" style={{ marginTop: 8 }} aria-label="Rácstípus" defaultValue="square" onChange={() => document.getElementById("gApply")?.click()}>
          <option value="square">Négyzetrács</option>
          <option value="tgLines">Typo-Grid · Lines</option>
          <option value="tgCircles">Typo-Grid · Circles</option>
          <option value="tgFull">Typo-Grid · Full</option>
          <option value="basic">Alap keret</option>
          <option value="modular">Moduláris körök</option>
          <option value="bauhaus">Bauhaus</option>
          <option value="blueprint">Építész tervrajz</option>
          <option value="deco">Art deco keskeny</option>
          <option value="empty">Csak sorvonalak</option>
          <option value="auto">A mért betűből</option>
          <optgroup label="Saját rácsok" id="gSavedGroup"></optgroup>
        </select>
        <button id="gApply" className="hidden" />
        <H id="gW" min={200} max={900} step={10} />
        <H id="gCap" min={400} max={940} step={10} out="oCap" />
        <H id="gXh" min={200} max={800} step={10} out="oXh" />
        <H id="gw1" min={0.25} max={2} step={0.05} />
        <div className="nums">
          <NumField id="gW" label="Szél." min={200} max={900} step={10} />
          <NumField id="gCap" label="Nagyb." min={400} max={940} step={10} />
          <NumField id="gXh" label="x-mag." min={200} max={800} step={10} />
          <NumField id="gw1" label="Betű" min={0.25} max={2} step={0.05} />
        </div>
        <label className="chk"><input type="checkbox" id="gShow" /> Rács látszik</label>
        <label className="chk"><input type="checkbox" id="gSnap" /> Egyenes és kontúr illesztése a rácshoz</label>
        <label className="chk"><input type="checkbox" id="gAdv" /> Betűszélesség a rácsból</label>
        <div className="addLines">
          <button data-add="v" title="Függőleges vonal">+ │</button>
          <button data-add="h" title="Vízszintes vonal">+ ─</button>
          <button data-add="d" title="Átló">+ ╱</button>
          <button data-add="c" title="Kör">+ ○</button>
        </div>
        <div id="selBox">
          <div id="selInfo" style={{ fontSize: 12, fontWeight: 500 }} />
          <label className="chk" id="selLbl" style={{ display: "block" }}><span id="selName" /> <output id="oSel" /><input type="range" id="selVal" /></label>
          <button id="selDel" className="btn small" style={{ marginTop: 6 }}>Elem törlése</button>
        </div>
        <button id="gSuggest" className="btn small block" style={{ marginTop: 12 }}>Javasolt szélességek minden betűre</button>
        <div className="group">
          <span className="sec">Saját rácsok</span>
          <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
            <input type="text" id="gName" className="field" placeholder="Rács neve" />
            <button id="gSave" className="btn small">Mentés</button>
          </div>
          <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
            <button id="gExport" className="btn small">Letöltés</button>
            <button id="gImportBtn" className="btn small">Betöltés</button>
            <button id="gDel" className="btn small danger">Törlés</button>
          </div>
          <input type="file" id="gImport" accept=".json" hidden />
        </div>
      </div>

      <div className={`ipane ${tab === "enki" ? "on" : ""}`}>
        <EnkiHistory />
      </div>

      <EnkiCommand />
    </section>
  );
}

export default function DrawView() {
  const [compare, setCompare] = useState(false);
  const [zoom, setZoom] = useState(1);
  useEffect(() => { getEngine()?.setCompare(compare); }, [compare]);
  // a motor állapotüzenetei rövid ideig felbukkanó jelzésként
  useEffect(() => {
    const el = document.getElementById("status");
    if (!el) return;
    let t = 0;
    const mo = new MutationObserver(() => {
      if (!el.textContent) return;
      el.classList.add("show");
      clearTimeout(t);
      t = window.setTimeout(() => el.classList.remove("show"), Math.min(9000, 2500 + el.textContent.length * 45));
    });
    mo.observe(el, { childList: true, characterData: true, subtree: true });
    return () => mo.disconnect();
  }, []);
  return (
    <section id="drawView" className="view on">
      <Toolbar />
      <StylePanel />
      <div className="work">
        <WorkBar compare={compare} setCompare={setCompare} zoom={zoom} setZoom={setZoom} />
        <div id="stage">
          <div id="edWrap" style={{ ["--zoom" as string]: zoom }}>
            <canvas id="editor" />
            <div id="bigChar" />
            <GuideMarks />
            <CompareLabel on={compare} />
          </div>
          <Palette openGrid={() => window.dispatchEvent(new CustomEvent("ductus:inspector", { detail: "racs" }))} />
          <div id="charMap" />
        </div>
        <LetterRow />
        <Proba />
        <div id="status" role="status" aria-live="polite" />
      </div>
      <Inspector />
    </section>
  );
}
