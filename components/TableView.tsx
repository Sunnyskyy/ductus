"use client";

import { useEffect, useRef, useState } from "react";
import { getEngine, showView, type Preset, type StyleParams } from "./engineStore";
import { Pages } from "./DrawView";
import { useEngineTick, useViewVisible } from "./ui";

// 4a — Betűtábla: stílus-pillanatképek (A/B összevetés) + eltérés-térkép.
const ink = () => getComputedStyle(document.documentElement).getPropertyValue("--ink");

function CanvasImg({ make, deps, style }: { make: () => HTMLCanvasElement | null; deps: unknown[]; style?: React.CSSProperties }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current, src = make();
    if (!c) return;
    if (!src) { c.width = 1; c.height = 1; return; }
    c.width = src.width;
    c.height = src.height;
    c.getContext("2d")!.drawImage(src, 0, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return <canvas ref={ref} style={style} />;
}

function GlyphCell({ ch, dev, heat, sel, onPick }: { ch: string; dev?: number; heat: boolean; sel: boolean; onPick: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const e = getEngine();
  const info = e?.glyphInfo(ch);
  useEffect(() => {
    const c = ref.current;
    if (!c || !e) return;
    c.width = c.height = 120;
    const x = c.getContext("2d")!;
    x.clearRect(0, 0, 120, 120);
    const src = e.glyphCanvas(ch);
    if (!src) return;
    // a betű a cella közepén, közös alapvonallal: 0..1100 egységnyi sávot mutatunk
    const K = 512 / 1200;
    x.drawImage(src, 0, 0, 512, 1100 * K, -10, 4, 140, 140 * (1100 * K) / 512);
    x.globalCompositeOperation = "source-in";
    x.fillStyle = ink();
    x.fillRect(0, 0, 120, 120);
  });
  const h = heat && dev != null ? (dev >= 30 ? "h3" : dev >= 20 ? "h2" : dev >= 10 ? "h1" : "") : "";
  const dot = info?.status === "rajzolt" ? "d" : info?.status === "generált" ? "g" : info?.status === "AI" ? "a" : "";
  return (
    <button className={`gcell ${h} ${sel ? "sel" : ""}`} onClick={onPick} title={`${ch} · ${info?.status}${dev != null ? ` · eltérés ${dev}%` : ""}`}>
      <span className="nm">{ch}</span>
      {dev != null && <span className="pc">{dev}%</span>}
      <canvas ref={ref} />
      <span className={`dot ${dot}`} />
    </button>
  );
}

const summary = (p: StyleParams) => `vast. ${p.geo.wv} · kontr. ${p.geo.contrast.toFixed(2)} · köz. ${Math.round(p.geo.mid * 100)}% · ${p.geo.slant}°`;

export default function TableView() {
  const visible = useViewVisible("tableView");
  return <section id="tableView" className="view">{visible && <TableBody />}</section>;
}

function TableBody() {
  useEngineTick(["saved", "presets", "controls"]);
  const e = getEngine();
  const [heat, setHeat] = useState(true);
  const [A, setA] = useState<string>("current");
  const [B, setB] = useState<string | null>(null);
  const [sel, setSel] = useState<string>("A");
  const [naming, setNaming] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  const cur: Preset | null = e ? { id: "current", name: "Jelenlegi", source: "drawn", params: e.styleParams() } : null;
  const presets = e ? [cur!, ...e.presets()] : [];
  const pa = presets.find((p) => p.id === A) ?? cur;
  const pb = B ? presets.find((p) => p.id === B) ?? null : null;
  const [dev, setDev] = useState<Record<string, { pct: number; items: [string, number][] }>>({});
  const genKey = e?.state().generated ?? "";
  useEffect(() => { const t = setTimeout(() => setDev(getEngine()?.deviation() ?? {}), 0); return () => clearTimeout(t); }, [tick, genKey, presets.length]);
  const order = Object.entries(dev).sort((a, b) => b[1].pct - a[1].pct).slice(0, 5);
  const groups = e ? ["upper", "accent", "accentFr", "lower", "digits", "punct", "marks"].map((k) => e.SETS[k]) : [];
  const sd = dev[sel];
  const sinfo = e?.glyphInfo(sel);
  const word = "HAMBURG";

  return (
    <>
      <div className="vbar">
        <Pages cur="tableView" />
        <div className="right">
          <button className={`toggle ${heat ? "on" : ""}`} onClick={() => setHeat(!heat)}>▦ Eltérés-térkép</button>
        </div>
      </div>

      <aside className="col l">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <span className="sec">Stílus-pillanatképek</span>
          <button className="sec" style={{ color: "var(--ink)" }} onClick={() => setNaming(`Mentett ${(e?.presets().length ?? 0) + 1}`)}>+ Új</button>
        </div>
        {naming !== null && (
          <form onSubmit={(ev) => { ev.preventDefault(); e?.savePreset(naming || "Mentett"); setNaming(null); }} style={{ display: "flex", gap: 6, marginBottom: 10 }}>
            <input className="field" autoFocus value={naming} onChange={(ev) => setNaming(ev.target.value)} />
            <button className="btn small primary">Ment</button>
          </form>
        )}
        {presets.map((p) => (
          <div key={p.id} className={`card ${A === p.id ? "on" : ""} ${B === p.id ? "b" : ""}`} role="button" tabIndex={0}
            onClick={(ev) => { if (ev.shiftKey) setB(B === p.id ? null : p.id); else setA(p.id); }}
            title="Kattintás: A · Shift+kattintás: B">
            <div className="ch">
              <span>{p.id === "current" ? "Jelenlegi — rajzolt" : p.name}</span>
              <span className={`tag ${p.source === "ai" ? "ai" : p.source === "saved" ? "saved" : "drawn"}`}>{p.source === "ai" ? "AI" : p.source === "saved" ? "Mentett" : "Rajzolt"}</span>
            </div>
            <CanvasImg make={() => e?.renderWord(word, p.params, 26, ink()) ?? null} deps={[p.id, JSON.stringify(p.params), tick]} style={{ height: 26 }} />
            <div className="pm">{summary(p.params)}</div>
            {p.id !== "current" && A === p.id && (
              <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
                <button className="btn small primary" onClick={(ev) => { ev.stopPropagation(); e?.applyPreset(p.id); setA("current"); }}>Alkalmaz</button>
                <button className="btn small danger" onClick={(ev) => { ev.stopPropagation(); e?.removePreset(p.id); setA("current"); }}>Törlés</button>
              </div>
            )}
          </div>
        ))}
        <p className="hint">Kattintás = A, Shift+kattintás = B. A pillanatkép csak a stílus-csúszkákat tárolja, a kézzel rajzolt betűkhöz nem nyúl. A Ductus javaslatai AI címkével érkeznek.</p>
      </aside>

      <div className="col c">
        <div className="cmpRow">
          {pa && (
            <div className="cmpCard">
              <div className="sec"><em>A</em> · {pa.id === "current" ? "Jelenlegi" : pa.name}</div>
              <CanvasImg make={() => e?.renderWord("ÁRVÍZTŰRŐ", pa.params, 40, ink()) ?? null} deps={[pa.id, JSON.stringify(pa.params), tick]} style={{ height: 40 }} />
            </div>
          )}
          <div className={`cmpCard b`} style={{ opacity: pb ? 1 : 0.5 }}>
            <div className="sec"><em>B</em> · {pb ? pb.name : "Shift+kattints egy pillanatképre"}</div>
            {pb && <CanvasImg make={() => e?.renderWord("ÁRVÍZTŰRŐ", pb.params, 40, ink()) ?? null} deps={[pb.id, JSON.stringify(pb.params), tick]} style={{ height: 40 }} />}
          </div>
        </div>

        {groups.map((g) => (
          <div key={g.name}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 16, marginBottom: 8 }}>
              <h2 className="h2" style={{ margin: 0 }}>{g.name}</h2>
              {heat && g.name === "Nagybetűk" && (
                <div className="legendRow">
                  <span><i style={{ background: "var(--heat1)" }} />≥10%</span>
                  <span><i style={{ background: "var(--heat2)" }} />≥20%</span>
                  <span><i style={{ background: "var(--heat3)" }} />≥30% eltérés</span>
                </div>
              )}
            </div>
            <div className="gtable">
              {[...g.chars].map((ch) => (
                <GlyphCell key={ch} ch={ch} dev={dev[ch]?.pct} heat={heat} sel={sel === ch} onPick={() => setSel(ch)} />
              ))}
            </div>
          </div>
        ))}
      </div>

      <aside className="col r">
        <div className="panelBox" style={{ display: "flex", gap: 14, alignItems: "center" }}>
          <CanvasImg make={() => { const src = e?.glyphCanvas(sel); if (!src) return null; const c = document.createElement("canvas"); c.width = c.height = 168; const x = c.getContext("2d")!; x.drawImage(src, 0, 0, 168, 168); x.globalCompositeOperation = "source-in"; x.fillStyle = ink(); x.fillRect(0, 0, 168, 168); return c; }} deps={[sel, tick, sinfo?.status, e?.state().generated]} style={{ width: 84, height: 84, background: "var(--sheet)", border: "1px solid var(--line)", borderRadius: 4 }} />
          <div>
            <div className="sec">{sel} · {sinfo?.status}</div>
            <div className={`big ${sd && sd.pct >= 30 ? "hot" : ""}`}>{sd ? `${sd.pct}%` : "—"}</div>
          </div>
        </div>
        {sd ? (
          <>
            {sd.items.map(([k, v]) => <div className="dl" key={k}><span>{k}</span><span>{v > 0 ? "+" : ""}{v}%</span></div>)}
            <p className="hint" style={{ marginTop: 10 }}>Az eltérés a rajzolt betűidből mért célértékekhez képest: vonalvastagság (2 × terület / kerület) és optikai súly (tintasűrűség a befoglaló dobozban).</p>
          </>
        ) : (
          <p className="hint">Csak a generált és AI-betűknek van eltérése. A rajzolt betűk maguk a mérce.</p>
        )}
        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 14 }}>
          <button className="btn primary" onClick={() => { e?.select(sel); showView("drawView"); }}>Megnyitás a rajzlapon</button>
          <button className="btn" onClick={() => { e?.regenOne(sel); setTick((t) => t + 1); }}>Újragenerálás csak ezt</button>
        </div>
        {order.length > 0 && (
          <div className="panelBox" style={{ marginTop: 18 }}>
            <span className="sec">Javasolt sorrend</span>
            <div className="order">{order.map(([c, d]) => <button key={c} onClick={() => setSel(c)} title={`${d.pct}%`}>{c}</button>)}</div>
            <p className="hint" style={{ marginTop: 8 }}>Ezeket érdemes először kézzel átrajzolni vagy finomítani.</p>
          </div>
        )}
      </aside>
    </>
  );
}
