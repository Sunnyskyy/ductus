"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { onEngine } from "@/lib/engine";
import { getEngine, whenEngine } from "./engineStore";
import { Pages } from "./DrawView";
import { useEngineTick, useViewVisible } from "./ui";

// 3a — Térköz & próba: tesztsorok, oldaltávolság-sáv, kerning, méret-skála, lefedettség, export-ellenőrzés.
const SETS: { name: string; tag: string; text: string; note: string }[] = [
  { name: "Alap: H és O", tag: "TRACY", text: "HHOHH HOOH OHO", note: "Egyenletes szürke folt kell. Ha a HOOH „lyukas”, az O oldalai túl nagyok." },
  { name: "Alap: n és o", tag: "KISBETŰ", text: "nnonn noon ono", note: "Az n és az o adja a kisbetűk ritmusát." },
  { name: "Kontroll", tag: "MINDEN", text: "", note: "Minden betű H-k (kisbetűknél n-ek) között. Így látszik, melyik lóg ki." },
  { name: "Kerning", tag: "PÁROK", text: "AV AT AY LT LV PA To Ty Va F. „A", note: "Klasszikus problémás párok." },
  { name: "Árvíztűrő", tag: "MAGYAR", text: "ÁRVÍZTŰRŐ TÜKÖRFÚRÓGÉP", note: "Az összes magyar ékezetes nagybetű." },
  { name: "Francia", tag: "FRANÇAIS", text: "Dès Noël où un zéphyr haï me vêt de glaçons würmiens, je dîne d’exquis rôtis de bœuf au kir à l’aÿ d’âge mûr & cætera", note: "Minden francia diakritikus jel, plusz œ æ ç." },
  { name: "Ékezet-mátrix", tag: "HU + FR", text: "ÁÀÂÄ ÉÈÊË ÍÎÏ ÓÔÖŐ ÚÙÛÜŰ ÇŒÆŸ", note: "Egy alapbetű összes változata egymás mellett: az ékezetmagasság és -szög következetessége." },
  { name: "Pangram", tag: "SZÖVEG", text: "Jó foxim és don Quijote húszwattos lámpánál ülve egy pár bűvös cipőt készít.", note: "Minden magyar betű." },
  { name: "Számok & jelek", tag: "JELEK", text: "0123456789 „Hé!” — 10:45? 3×5 € @mőre « oui »", note: "Írásjelek és számok együtt." },
];

function control(all: string[]) {
  const up = all.filter((c) => /\p{Lu}/u.test(c)).map((c) => "H" + c).join("") + "H";
  const lo = all.filter((c) => /\p{Ll}/u.test(c)).map((c) => "n" + c).join("") + "n";
  return up + " " + lo;
}

// egy betű a saját oldaltávolságaival: bal zóna · glif · jobb zóna
function SBGlyph({ ch, sel, side, onPick, h }: { ch: string; sel: boolean; side: "l" | "r"; onPick: (s: "l" | "r") => void; h: number }) {
  useEngineTick(["dirty", "spacing"]);
  const cv = useRef<HTMLCanvasElement>(null);
  const e = getEngine();
  const src = e?.glyphCanvas(ch);
  const sb = e?.sb(ch) ?? { l: 0, r: 0 };
  const k = h / 1100; // px / font egység
  const [w, setW] = useState(0);
  useEffect(() => {
    const c = cv.current;
    if (!c || !src) return;
    const K = 512 / 1200; // a vászon teteje 950 egységgel az alapvonal fölött van; 1100 egységnyi sávot mutatunk
    const x = src.getContext("2d")!.getImageData(0, 0, 512, 512).data;
    let x0 = 512, x1 = -1;
    for (let i = 0; i < 512 * 512; i++) if (x[i * 4 + 3] > 127) { const px = i % 512; if (px < x0) x0 = px; if (px > x1) x1 = px; }
    if (x1 < 0) return;
    const bw = x1 - x0 + 1, sc = h / (1100 * K);
    c.width = Math.ceil(bw * sc);
    c.height = h;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(src, x0, 0, bw, 1100 * K, 0, 0, bw * sc, h);
    ctx.globalCompositeOperation = "source-in";
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--ink");
    ctx.fillRect(0, 0, c.width, c.height);
    setW(c.width);
  });
  if (ch === " ") return <div style={{ width: h * 0.3 }} />;
  if (!src) return <div className="sbg" style={{ width: h * 0.4, height: h, opacity: 0.3 }} title={`${ch}: még nincs megrajzolva`}><span className="n">{ch}</span></div>;
  return (
    <div className={`sbg ${sel ? "sel" : ""}`} style={{ height: h }} title={`${ch} · bal ${sb.l} · jobb ${sb.r}`}>
      <span className="n">{sb.l} · {sb.r}</span>
      <div className={`z ${sel && side === "l" ? "sel" : ""}`} style={{ width: Math.max(1, sb.l * k) }} onClick={() => onPick("l")} />
      <canvas ref={cv} style={{ width: w || undefined }} onClick={(ev) => { const r = (ev.target as HTMLElement).getBoundingClientRect(); onPick(ev.clientX < r.left + r.width / 2 ? "l" : "r"); }} />
      <div className={`z ${sel && side === "r" ? "sel" : ""}`} style={{ width: Math.max(1, sb.r * k) }} onClick={() => onPick("r")} />
    </div>
  );
}

function Kerning() {
  useEngineTick(["spacing", "saved"]);
  const e = getEngine();
  const [sug, setSug] = useState<{ pair: string; value: number }[]>([]);
  const [sel, setSel] = useState<string>("AV");
  const [custom, setCustom] = useState("");
  const kern = e?.kerning() ?? {};
  const pairs = useMemo(() => {
    const m = new Map<string, { pair: string; v: number; sug?: number }>();
    for (const [p, v] of Object.entries(kern)) m.set(p, { pair: p, v });
    for (const s of sug) { const x = m.get(s.pair); if (x) x.sug = s.value; else m.set(s.pair, { pair: s.pair, v: 0, sug: s.value }); }
    return [...m.values()];
  }, [kern, sug]);
  const v = kern[sel] ?? 0;
  const s = sug.find((x) => x.pair === sel)?.value;
  const step = (d: number) => e?.setKern(sel, v + d);
  return (
    <div className="panelBox">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 10 }}>
        <span className="sec">Kerning · betűpárok</span>
        <button className="btn small" onClick={() => { const r = e?.kernSuggestions() ?? []; setSug(r); e?.setStatus(r.length ? `${r.length} párra van javaslatom (pirossal). Kattints, majd fogadd el vagy állítsd.` : "Nincs javaslat: rajzolj vagy tölts be több betűt (H és a párok tagjai kellenek)."); }}>Javaslatok számítása</button>
      </div>
      <div className="kprev">
        <div style={{ fontFamily: "var(--live-font), var(--mono)", fontSize: 64, lineHeight: 1.2, minWidth: 140, padding: "4px 14px", background: "var(--sheet)", border: "1px solid var(--line)", borderRadius: 4, fontKerning: "normal" }}>{sel}</div>
        <div className="ctl">
          <button onClick={() => step(-5)} aria-label="Közelebb">−</button>
          <span style={{ minWidth: 44, textAlign: "center", fontVariantNumeric: "tabular-nums" }}>{v}</span>
          <button onClick={() => step(5)} aria-label="Távolabb">+</button>
        </div>
        {s != null && s !== v && <button className="btn small primary" onClick={() => e?.setKern(sel, s)}>Javaslat: {s}</button>}
        {v !== 0 && <button className="link" onClick={() => e?.setKern(sel, null)}>nulláz</button>}
      </div>
      <div className="kchips" style={{ marginTop: 12 }}>
        {pairs.map((p) => (
          <button key={p.pair} className={`kchip ${sel === p.pair ? "on" : ""} ${p.sug != null && !p.v ? "sug" : ""}`} onClick={() => setSel(p.pair)}>
            <b style={{ fontFamily: "var(--live-font), var(--mono)" }}>{p.pair}</b>
            <small>{p.v || (p.sug != null ? `→ ${p.sug}` : 0)}</small>
          </button>
        ))}
        <form onSubmit={(ev) => { ev.preventDefault(); if ([...custom].length === 2) { setSel(custom); setCustom(""); } }} style={{ display: "inline-flex", gap: 4 }}>
          <input className="field" style={{ width: 70, padding: "4px 8px" }} placeholder="+ pár" maxLength={2} value={custom} onChange={(ev) => setCustom(ev.target.value)} />
        </form>
      </div>
      <p className="hint" style={{ marginTop: 10 }}>A javaslat a betűk optikai rését veti össze a HH résével. Exportkor GPOS „kern” táblaként kerül a fontba. A francia ékezetes párok (TÉ, VÀ, LŸ…) is benne vannak.</p>
    </div>
  );
}

function Coverage() {
  useEngineTick(["saved"]);
  const c = getEngine()?.coverage() ?? [];
  const done = c.reduce((a, x) => a + x.done, 0), total = c.reduce((a, x) => a + x.total, 0);
  return (
    <div className="panelBox">
      <span className="sec">Lefedettség</span>
      <div className="cov">{done} / {total}</div>
      {c.map((g) => {
        const r = g.done / g.total;
        return (
          <div className="covRow" key={g.name}>
            <div className="t"><span>{g.name}</span><span>{g.done}/{g.total}</span></div>
            <div className="bar"><i style={{ width: `${r * 100}%`, background: r === 1 ? "var(--ok)" : r > 0 ? "var(--warn)" : "var(--red)" }} /></div>
            {g.missing && r < 1 && <div className="miss">hiányzik: {g.missing}</div>}
          </div>
        );
      })}
    </div>
  );
}

function Issues() {
  useEngineTick(["saved"]);
  const list = getEngine()?.exportIssues() ?? [];
  return (
    <div className="panelBox">
      <span className="sec">Export előtti ellenőrzés</span>
      {list.map((i) => (
        <div className="issue" key={i.title}>
          <span className={`ic ${i.level}`}>{i.level === "ok" ? "✓" : i.level === "warn" ? "!" : "✕"}</span>
          <div><b>{i.title}</b><span>{i.detail}</span></div>
        </div>
      ))}
    </div>
  );
}

function MetaPanel() {
  const [m, setM] = useState({ family: "", weight: 400, version: "1.000", ascender: 950, descender: -250 });
  const [fr, setFr] = useState(false);
  useEffect(() => whenEngine((e) => { setM(e.meta()); setFr(e.frSpacing()); }), []);
  useEffect(() => onEngine((t: string) => { if (t === "controls") { const e = getEngine(); if (e) setM(e.meta()); } }), []);
  const upd = (k: keyof typeof m, v: string) => {
    const val = k === "family" || k === "version" ? v : Number(v);
    setM((x) => ({ ...x, [k]: val }));
    getEngine()?.setMeta({ [k]: val });
  };
  return (
    <div className="panelBox">
      <span className="sec">Metaadat · OTF</span>
      <div className="metaGrid">
        <div className="wide"><label>Családnév</label><input id="fontName" className="field" value={m.family} onChange={(e) => upd("family", e.target.value)} /></div>
        <div><label>Súly (usWeightClass)</label>
          <select className="field" value={m.weight} onChange={(e) => upd("weight", e.target.value)}>
            {[100, 200, 300, 400, 500, 600, 700, 800, 900].map((w) => <option key={w} value={w}>{w}</option>)}
          </select></div>
        <div><label>Verzió</label><input className="field" value={m.version} onChange={(e) => upd("version", e.target.value)} /></div>
        <div><label>Ascender</label><input className="field" type="number" value={m.ascender} onChange={(e) => upd("ascender", e.target.value)} /></div>
        <div><label>Descender</label><input className="field" type="number" value={m.descender} onChange={(e) => upd("descender", e.target.value)} /></div>
      </div>
      <label className="chk"><input type="checkbox" checked={fr} onChange={(e) => { setFr(e.target.checked); getEngine()?.setFrSpacing(e.target.checked); }} /> Francia térköz: keskeny szóköz a « után és a » ; : ! ? elé</label>
      <div className="group" style={{ marginTop: 12, paddingTop: 12 }}>
        <label className="chk" style={{ display: "block" }}>Alap oldaltávolság <output id="oSide" style={{ float: "right" }} /><input type="range" id="side" min={0} max={200} step={5} /></label>
        <label className="chk" style={{ display: "block" }}>Szóköz szélessége <output id="oSpace" style={{ float: "right" }} /><input type="range" id="space" min={100} max={700} step={10} /></label>
        <label className="chk" style={{ display: "block" }}>Görbe simítás <output id="oSmooth" style={{ float: "right" }} /><input type="range" id="smooth" min={0.4} max={4} step={0.1} /></label>
      </div>
      <button className="btn primary block" style={{ marginTop: 14 }} onClick={() => document.getElementById("dlOtf")?.click()}>OTF letöltése</button>
      <canvas id="exportPreview" width={1800} height={900} />
    </div>
  );
}

export default function SpacingView() {
  const visible = useViewVisible("spacingView");
  const [set, setSet] = useState(0);
  const [customText, setCustomText] = useState("");
  const [sel, setSel] = useState<{ i: number; side: "l" | "r" } | null>(null);
  const [, setFont] = useState("");
  useEffect(() => {
    const f = (e: Event) => setFont((e as CustomEvent).detail);
    window.addEventListener("ductus:font", f);
    return () => window.removeEventListener("ductus:font", f);
  }, []);
  const all = getEngine()?.ALL ?? [];
  const text = set === -1 ? customText : SETS[set].text || control(all);
  const chars = [...text].slice(0, 60);

  const onKey = (ev: React.KeyboardEvent) => {
    if (!sel || (ev.key !== "ArrowLeft" && ev.key !== "ArrowRight")) return;
    ev.preventDefault();
    const e = getEngine(), ch = chars[sel.i];
    if (!e || !ch) return;
    const d = (ev.key === "ArrowRight" ? 1 : -1) * (ev.shiftKey ? 10 : 1);
    const sb = e.sb(ch);
    e.setSB(ch, sel.side === "l" ? { l: sb.l + d } : { r: sb.r + d });
  };

  return (
    <section id="spacingView" className="view">
      <div className="vbar">
        <Pages cur="spacingView" />
        <span className="ginfo">Kattints egy betű bal vagy jobb oldalára, majd ←/→ (Shift: 10-es lépés) az oldaltávolsághoz.</span>
      </div>

      <aside className="col l">
        <span className="sec">Tesztsorok</span>
        <div style={{ marginTop: 10 }}>
          {SETS.map((s, i) => (
            <button key={s.name} className={`card ${set === i ? "on" : ""}`} onClick={() => { setSet(i); setSel(null); }}>
              <div className="ch"><span>{s.name}</span><span className="tag plain">{s.tag}</span></div>
              <div className="pv" style={{ fontFamily: "var(--live-font), var(--mono)" }}>{s.text || "HAHBHCHDHEH…"}</div>
            </button>
          ))}
          <button className={`card ${set === -1 ? "on" : ""}`} onClick={() => setSet(-1)}>
            <div className="ch"><span>Saját sor</span><span className="tag plain">EGYEDI</span></div>
            <input className="field" style={{ marginTop: 6 }} placeholder="Írj ide…" value={customText} onChange={(e) => { setCustomText(e.target.value); setSet(-1); }} onClick={(e) => e.stopPropagation()} />
          </button>
        </div>
        <p className="hint" style={{ marginTop: 10 }}>{set === -1 ? "Bármit beírhatsz, ugyanígy viselkedik." : SETS[set].note}</p>
      </aside>

      <div className="col c" tabIndex={0} onKeyDown={onKey}>
        {visible && <>
        <div className="panelBox">
          <span className="sec">Oldaltávolság</span>
          <div className="sbStrip">
            {chars.map((ch, i) => (
              <SBGlyph key={i + ch} ch={ch} h={68} sel={sel?.i === i} side={sel?.side ?? "l"} onPick={(side) => setSel({ i, side })} />
            ))}
          </div>
          {sel && chars[sel.i] && (
            <p className="hint" style={{ marginTop: 8 }}>
              „{chars[sel.i]}” {sel.side === "l" ? "bal" : "jobb"} oldala kiválasztva · ←/→ állítja (Shift ×10).
            </p>
          )}
        </div>
        <Kerning />
        <div className="panelBox">
          <span className="sec">Méret-skála</span>
          <div className="scale" style={{ marginTop: 10 }}>
            {[9, 12, 16, 24, 36].map((pt) => (
              <div key={pt}><small>{pt} pt</small><span style={{ fontFamily: "var(--live-font), var(--mono)", fontSize: `${pt}pt`, fontKerning: "normal" }}>{text}</span></div>
            ))}
          </div>
        </div>
        </>}
      </div>

      <aside className="col r">
        {visible && <Coverage />}
        {visible && <Issues />}
        <MetaPanel />
      </aside>
    </section>
  );
}
