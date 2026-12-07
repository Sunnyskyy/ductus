"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type Anthropic from "@anthropic-ai/sdk";
import { getEngine, type EngineApi, type EngineState, type Snapshot, type StyleParams } from "./engineStore";
import { Icon } from "./ui";
import { getUserKey, keyHeaders, setUserKey } from "@/lib/userKey";

// Az asszisztens (Ductus) két helyen él: a DUCTUS fülön az előzmény, az inspektor alján a parancssor. Közös állapot itt.
type Diff = { label: string; from: string; to: string }[];
type Att = { name: string; media: "image/png" | "image/jpeg" | "image/webp" | "image/gif"; data: string; url: string };
type Item =
  | { kind: "me"; text: string; imgs?: string[] }
  | { kind: "enki" | "err"; text: string }
  | { kind: "diff"; diff: Diff; snap: Snapshot; undone?: boolean };

const SUGGESTIONS = ["Mérd ki a stílust és építsd fel a többit", "Generáld a hiányzó betűket", "Vékonyabb vonal", "Mit javítanál?"];

let items: Item[] = [];
let busy = false;
const history: Anthropic.MessageParam[] = [];
const subs = new Set<() => void>();
let snap = { items, busy };
const notify = () => { snap = { items, busy }; subs.forEach((s) => s()); };
const setItems = (f: (i: Item[]) => Item[]) => { items = f(items); notify(); };
const useEnki = () => useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => snap, () => snap);

async function readImage(f: File): Promise<Att | null> {
  if (!/^image\/(png|jpeg|webp|gif)$/.test(f.type)) return null;
  const bmp = await createImageBitmap(f);
  const k = Math.min(1, 1568 / Math.max(bmp.width, bmp.height));
  if (k === 1 && f.size < 3_500_000) {
    const url = await new Promise<string>((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result));
      r.onerror = rej;
      r.readAsDataURL(f);
    });
    return { name: f.name, media: f.type as Att["media"], data: url.split(",")[1], url };
  }
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  const x = c.getContext("2d")!;
  x.fillStyle = "#fff";
  x.fillRect(0, 0, c.width, c.height);
  x.drawImage(bmp, 0, 0, c.width, c.height);
  const url = c.toDataURL("image/jpeg", 0.9);
  return { name: f.name, media: "image/jpeg", data: url.split(",")[1], url };
}

function Md({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/g);
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith("**") && p.endsWith("**") && p.length > 4 ? (
          <strong key={i}>{p.slice(2, -2)}</strong>
        ) : p.startsWith("`") && p.endsWith("`") && p.length > 2 ? (
          <code key={i}>{p.slice(1, -1)}</code>
        ) : (
          p.replace(/^#{1,6}\s+/gm, "").replace(/^(\s*)[-*] /gm, "$1• ")
        ),
      )}
    </>
  );
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const stateBlock = (s: EngineState) => `<ductus_state>${JSON.stringify(s)}</ductus_state>`;
const imageBlock = (png: string): Anthropic.ImageBlockParam => ({ type: "image", source: { type: "base64", media_type: "image/png", data: png } });

const fmt = (v: number) => String(Math.round(v * 100) / 100);
function diffOf(a: EngineState, b: EngineState): Diff {
  const out: Diff = [];
  const num = (label: string, x: number, y: number) => { if (Math.abs(x - y) > 1e-6) out.push({ label, from: fmt(x), to: fmt(y) }); };
  num("vastagság", a.style.wv, b.style.wv);
  num("kontraszt", a.style.contrast, b.style.contrast);
  num("középvonal", a.style.mid, b.style.mid);
  num("A keresztszára", a.style.cb, b.style.cb);
  num("dőlés", a.style.slant, b.style.slant);
  if (a.style.cap !== b.style.cap) out.push({ label: "végződés", from: a.style.cap === "round" ? "kerek" : "egyenes", to: b.style.cap === "round" ? "kerek" : "egyenes" });
  num("nagybetű-magasság", a.metrics.cap, b.metrics.cap);
  num("x-magasság", a.metrics.xh, b.metrics.xh);
  num("alapszélesség", a.metrics.gridW, b.metrics.gridW);
  if (a.template !== b.template) out.push({ label: "sablon", from: a.template, to: b.template });
  const gen = b.generated.length - a.generated.length;
  if (gen > 0) out.push({ label: "generált betűk", from: String(a.generated.length), to: String(b.generated.length) });
  return out;
}

function paramsFrom(e: EngineApi, p: Record<string, unknown>): StyleParams {
  const base = e.styleParams();
  const g = { ...base.geo };
  if (p.weight != null) g.wv = Math.round(+p.weight);
  if (p.contrast != null) g.contrast = +p.contrast;
  if (p.midHeight != null) { g.mid = +p.midHeight; g.bowl = Math.max(0.4, Math.min(0.6, g.mid)); }
  if (p.crossbar != null) g.cb = +p.crossbar;
  if (p.slant != null) g.slant = Math.round(+p.slant);
  if (p.terminals === "round" || p.terminals === "square") g.cap = p.terminals;
  return { ...base, geo: g };
}

async function runTool(e: EngineApi, name: string, input: Record<string, unknown>): Promise<Anthropic.ToolResultBlockParam["content"]> {
  switch (name) {
    case "set_style":
      e.setStyle(input);
      await sleep(320); // a motor 220 ms-mal késleltetve építi újra a generált betűket
      return JSON.stringify({ ok: true, style: e.state().style });
    case "suggest_style":
      e.savePreset(String(input.name || "Ductus javaslata"), "ai", paramsFrom(e, input));
      return JSON.stringify({ ok: true, note: "AI pillanatképként elmentve a Betűtábla nézetben; a felhasználó összeveti és dönt." });
    case "set_metrics":
      e.setMetrics(input);
      await sleep(320);
      return JSON.stringify({ ok: true, metrics: e.state().metrics });
    case "set_template":
      return JSON.stringify({ ok: e.setTemplate(String(input.name)) });
    case "measure_glyph": {
      const ok = e.measure(String(input.char), String(input.generate ?? "none"));
      return JSON.stringify(ok ? { ok, style: e.state().style, metrics: e.state().metrics } : { ok, error: "Ebben a betűben nincs rajz." });
    }
    case "generate":
      return JSON.stringify({ ok: true, generated: e.generate(String(input.set)) });
    case "select_glyph":
      return JSON.stringify({ ok: e.select(String(input.char)) });
    case "set_kerning":
      e.setKern(String(input.pair), Number(input.value));
      return JSON.stringify({ ok: true, kerning: e.kerning() });
    case "view_glyphs": {
      await sleep(50);
      const sh = e.sheet([...String(input.chars ?? "")]);
      if (!sh) return "Ezek közül egyik betű sincs még megrajzolva.";
      return [{ type: "text", text: `Betűk a képen: ${sh.chars}` }, imageBlock(sh.png)];
    }
  }
  throw new Error(`Ismeretlen eszköz: ${name}`);
}

export async function sendToEnki(text: string, atts: Att[] = []) {
  const e = getEngine();
  if (!e || (!text.trim() && !atts.length) || busy) return;
  if (!text.trim()) text = "Nézd meg a csatolt képet.";
  window.dispatchEvent(new CustomEvent("ductus:inspector", { detail: "enki" }));
  setItems((it) => [...it, { kind: "me", text, imgs: atts.map((a) => a.url) }]);
  busy = true;
  notify();

  const before = e.state();
  const snapBefore = e.snapshot();
  const sheet = e.sheet();
  const startLen = history.length;
  const content: Anthropic.ContentBlockParam[] = [];
  for (const a of atts) content.push({ type: "text", text: `A felhasználó csatolt képe: ${a.name}` }, { type: "image", source: { type: "base64", media_type: a.media, data: a.data } });
  if (sheet) content.push({ type: "text", text: `A meglévő betűk (${sheet.chars}):` }, imageBlock(sheet.png));
  content.push({ type: "text", text: `${text}\n\n${stateBlock(before)}` });
  history.push({ role: "user", content });

  try {
    for (let i = 0; i < 8; i++) {
      const r = await fetch("/api/enki", { method: "POST", headers: { "Content-Type": "application/json", ...keyHeaders() }, body: JSON.stringify({ messages: history }) });
      const data = await r.json();
      if (data.needKey) window.dispatchEvent(new Event("ductus:needkey"));
      if (!r.ok) throw new Error(data.error || `HTTP ${r.status}`);
      const blocks = data.content as Anthropic.ContentBlock[];
      history.push({ role: "assistant", content: blocks as Anthropic.ContentBlockParam[] });
      const said = blocks.flatMap((b) => (b.type === "text" && b.text.trim() ? [b.text.trim()] : [])).join("\n\n");
      if (said) setItems((it) => [...it, { kind: "enki", text: said }]);
      if (data.stop_reason === "refusal") { setItems((it) => [...it, { kind: "err", text: "Ezt a kérést most nem tudom teljesíteni." }]); break; }
      if (data.stop_reason !== "tool_use") break;
      const results: Anthropic.ToolResultBlockParam[] = [];
      for (const b of blocks) {
        if (b.type !== "tool_use") continue;
        try { results.push({ type: "tool_result", tool_use_id: b.id, content: await runTool(e, b.name, b.input as Record<string, unknown>) }); }
        catch (err) { results.push({ type: "tool_result", tool_use_id: b.id, content: String(err), is_error: true }); }
      }
      history.push({ role: "user", content: results });
    }
  } catch (err) {
    setItems((it) => [...it, { kind: "err", text: (err as Error).message }]);
    history.length = startLen; // a félbemaradt kör ne maradjon a történetben
  }
  const diff = diffOf(before, e.state());
  if (diff.length) setItems((it) => [...it, { kind: "diff", diff, snap: snapBefore }]);
  busy = false;
  notify();
}

function undoAt(idx: number) {
  const it = items[idx];
  if (!it || it.kind !== "diff" || it.undone) return;
  getEngine()?.restore(it.snap);
  getEngine()?.setStatus("A Ductus módosítása visszavonva.");
  setItems((all) => all.map((x, i) => (i === idx ? { ...it, undone: true } : x)));
}

/** ENKI fül: a beszélgetés előzménye. */
export function EnkiHistory() {
  const { items: list, busy: isBusy } = useEnki();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.parentElement?.scrollTo({ top: 1e6, behavior: "smooth" }); }, [list, isBusy]);
  return (
    <div className="msgs" ref={box}>
      {!list.length && (
        <div className="msg">
          Rajzolj meg egy-két betűt a rácson (az R, az n vagy az O sokat elárul), és szólj. Kimérem a stílusodat, és a rácshoz igazítva felépítem a többit. Képet is csatolhatsz.
        </div>
      )}
      {list.map((it, i) =>
        it.kind === "diff" ? (
          <div key={i} className="msg">
            Módosítva:
            <div className="diff">
              {it.diff.map((d) => <div key={d.label}>{d.label} <s>{d.from}</s> {d.to}</div>)}
              <button className="btn small" style={{ marginTop: 6 }} disabled={it.undone} onClick={() => undoAt(i)}>{it.undone ? "visszavonva" : "↺ vissza"}</button>
            </div>
          </div>
        ) : (
          <div key={i} className={`msg ${it.kind}`}>
            {it.kind === "me" && it.imgs?.length ? (
              // eslint-disable-next-line @next/next/no-img-element
              <div className="imgs">{it.imgs.map((u, j) => <img key={j} src={u} alt="csatolt kép" />)}</div>
            ) : null}
            {it.kind === "enki" ? <Md text={it.text} /> : it.text}
          </div>
        ),
      )}
      {isBusy && <div className="msg busy">Ductus dolgozik…</div>}
    </div>
  );
}

/** Az inspektor alján mindig látható parancssor. ⌘K bárhonnan ide fókuszál. */
export function EnkiCommand() {
  const { busy: isBusy } = useEnki();
  const [draft, setDraft] = useState("");
  const [atts, setAtts] = useState<Att[]>([]);
  const ta = useRef<HTMLTextAreaElement>(null);
  const fileIn = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); ta.current?.focus(); }
    };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, []);

  async function addFiles(files: FileList | File[]) {
    const out: Att[] = [];
    for (const f of Array.from(files).slice(0, 4)) {
      const a = await readImage(f);
      if (a) out.push(a);
      else getEngine()?.setStatus(`A(z) ${f.name} nem kép. a Ductusnak PNG, JPG, WEBP vagy GIF képet csatolhatsz.`);
    }
    setAtts((cur) => [...cur, ...out].slice(0, 4));
  }
  const send = (t: string) => {
    if (isBusy) return;
    const a = atts;
    setDraft("");
    setAtts([]);
    sendToEnki(t, a);
  };

  const [keyOpen, setKeyOpen] = useState(false);
  const [hasKey, setHasKey] = useState(false);
  const [keyDraft, setKeyDraft] = useState("");
  useEffect(() => {
    const sync = () => setHasKey(!!getUserKey());
    const open = () => setKeyOpen(true);
    sync();
    window.addEventListener("ductus:key", sync);
    window.addEventListener("ductus:needkey", open);
    return () => { window.removeEventListener("ductus:key", sync); window.removeEventListener("ductus:needkey", open); };
  }, []);
  const saveKey = () => { if (keyDraft.trim()) { setUserKey(keyDraft); setKeyDraft(""); setKeyOpen(false); } };

  return (
    <div
      className="enkiCmd"
      onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); }}
      onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files); }}
    >
      {keyOpen && (
        <div className="keyBar">
          <p>
            Az asszisztens a <b>saját Anthropic API-kulcsoddal</b> működik. A kulcs csak ebben a böngészőben marad, a Ductus nem tárolja.{" "}
            <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noreferrer">Kulcs létrehozása ↗</a>
          </p>
          <div className="keyRow">
            <input
              type="password"
              autoComplete="off"
              spellCheck={false}
              placeholder={hasKey ? "•••• kulcs elmentve" : "sk-ant-…"}
              value={keyDraft}
              onChange={(e) => setKeyDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") saveKey(); }}
            />
            <button onClick={saveKey} disabled={!keyDraft.trim()}>Mentés</button>
            {hasKey && <button onClick={() => { setUserKey(""); setKeyOpen(false); }}>Törlés</button>}
            <button aria-label="Bezárás" onClick={() => setKeyOpen(false)}>×</button>
          </div>
        </div>
      )}
      <div className="chips">
        {SUGGESTIONS.map((s) => <button key={s} onClick={() => send(s)} disabled={isBusy}>{s}</button>)}
      </div>
      {!!atts.length && (
        <div className="atts">
          {atts.map((a, i) => (
            <div key={i} className="att" title={a.name}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={a.url} alt={a.name} />
              <button aria-label="Csatolás törlése" onClick={() => setAtts((all) => all.filter((_, j) => j !== i))}>×</button>
            </div>
          ))}
        </div>
      )}
      <div className="pill">
        <span className="star">✳</span>
        <textarea
          ref={ta}
          rows={1}
          placeholder="Kérj Ductustól…"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onPaste={(e) => { const f = Array.from(e.clipboardData.files); if (f.length) { e.preventDefault(); addFiles(f); } }}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(draft); } }}
        />
        <button className="clip" title="Kép csatolása" aria-label="Kép csatolása" onClick={() => fileIn.current?.click()}>{Icon.clip}</button>
        <input ref={fileIn} type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = ""; }} />
        <button className={`keyBtn${hasKey ? " on" : ""}`} title={hasKey ? "API-kulcs elmentve" : "Saját API-kulcs"} aria-label="Saját API-kulcs" onClick={() => setKeyOpen((o) => !o)}>⚿</button>
        <span className="kbd">⌘K</span>
        <button className="go" aria-label="Küldés" disabled={isBusy || (!draft.trim() && !atts.length)} onClick={() => send(draft)}>{Icon.send}</button>
      </div>
    </div>
  );
}
