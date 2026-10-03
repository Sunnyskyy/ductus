"use client";

import { useEffect, useRef, useState } from "react";
import type Anthropic from "@anthropic-ai/sdk";
import { getEngine, type EngineApi, type EngineState, type Snapshot } from "./engineStore";

type Diff = { label: string; from: string; to: string }[];
type Att = { name: string; media: "image/png" | "image/jpeg" | "image/webp" | "image/gif"; data: string; url: string };
type Item =
  | { kind: "me"; text: string; imgs?: string[] }
  | { kind: "enki" | "err"; text: string }
  | { kind: "diff"; diff: Diff; snap: Snapshot; undone?: boolean };

const SUGGESTIONS = [
  "Mérd ki a stílust az általam rajzolt betűből, és építsd fel a többit",
  "Legyen kicsit art deco-sabb",
  "Vékonyabb, elegánsabb vonalat szeretnék",
  "Mit javítanál rajta?",
];

// Csatolt kép: nagy képet 1568 px-re kicsinyítünk, hogy a kérés kicsi maradjon.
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

// Enki válaszaiban a **félkövér** és a `kód` jelölést formázzuk, a többi sima szöveg marad.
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

function stateBlock(s: EngineState) {
  return `<ductus_state>${JSON.stringify(s)}</ductus_state>`;
}

function imageBlock(png: string): Anthropic.ImageBlockParam {
  return { type: "image", source: { type: "base64", media_type: "image/png", data: png } };
}

const fmt = (v: number) => String(Math.round(v * 100) / 100);
function diffOf(a: EngineState, b: EngineState): Diff {
  const out: Diff = [];
  const num = (label: string, x: number, y: number) => {
    if (Math.abs(x - y) > 1e-6) out.push({ label, from: fmt(x), to: fmt(y) });
  };
  num("vastagság", a.style.wv, b.style.wv);
  num("kontraszt", a.style.contrast, b.style.contrast);
  num("középvonal", a.style.mid, b.style.mid);
  num("A keresztszára", a.style.cb, b.style.cb);
  num("dőlés", a.style.slant, b.style.slant);
  if (a.style.cap !== b.style.cap)
    out.push({ label: "végződés", from: a.style.cap === "round" ? "kerek" : "egyenes", to: b.style.cap === "round" ? "kerek" : "egyenes" });
  num("nagybetű-magasság", a.metrics.cap, b.metrics.cap);
  num("x-magasság", a.metrics.xh, b.metrics.xh);
  num("alapszélesség", a.metrics.gridW, b.metrics.gridW);
  if (a.template !== b.template) out.push({ label: "sablon", from: a.template, to: b.template });
  const gen = b.generated.length - a.generated.length;
  if (gen > 0) out.push({ label: "generált betűk", from: String(a.generated.length), to: String(b.generated.length) });
  return out;
}

async function runTool(e: EngineApi, name: string, input: Record<string, unknown>): Promise<Anthropic.ToolResultBlockParam["content"]> {
  switch (name) {
    case "set_style":
      e.setStyle(input);
      await sleep(320); // a motor 220 ms-mal késleltetve építi újra a generált betűket
      return JSON.stringify({ ok: true, style: e.state().style });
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
    case "view_glyphs": {
      await sleep(50);
      const sh = e.sheet([...String(input.chars ?? "")]);
      if (!sh) return "Ezek közül egyik betű sincs még megrajzolva.";
      return [{ type: "text", text: `Betűk a képen: ${sh.chars}` }, imageBlock(sh.png)];
    }
  }
  throw new Error(`Ismeretlen eszköz: ${name}`);
}

export default function Enki() {
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState("");
  const [atts, setAtts] = useState<Att[]>([]);
  const [dropping, setDropping] = useState(false);
  const fileIn = useRef<HTMLInputElement>(null);

  async function addFiles(files: FileList | File[]) {
    const out: Att[] = [];
    for (const f of Array.from(files).slice(0, 4)) {
      const a = await readImage(f);
      if (a) out.push(a);
      else getEngine()?.setStatus(`A(z) ${f.name} nem kép. Enkinek PNG, JPG, WEBP vagy GIF képet csatolhatsz.`);
    }
    setAtts((cur) => [...cur, ...out].slice(0, 4));
  }
  const history = useRef<Anthropic.MessageParam[]>([]);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: "smooth" });
  }, [items, busy]);

  async function send(text: string) {
    const e = getEngine();
    const sent = atts;
    if (!e || (!text.trim() && !sent.length) || busy) return;
    if (!text.trim()) text = "Nézd meg a csatolt képet.";
    setDraft("");
    setAtts([]);
    setItems((it) => [...it, { kind: "me", text, imgs: sent.map((a) => a.url) }]);
    setBusy(true);

    const before = e.state();
    const snap = e.snapshot();
    const sheet = e.sheet();
    const startLen = history.current.length;
    const content: Anthropic.ContentBlockParam[] = [];
    for (const a of sent) {
      content.push(
        { type: "text", text: `A felhasználó csatolt képe: ${a.name}` },
        { type: "image", source: { type: "base64", media_type: a.media, data: a.data } },
      );
    }
    if (sheet) content.push({ type: "text", text: `A meglévő betűk (${sheet.chars}):` }, imageBlock(sheet.png));
    content.push({ type: "text", text: `${text}\n\n${stateBlock(before)}` });
    history.current.push({ role: "user", content });

    try {
      for (let i = 0; i < 8; i++) {
        const r = await fetch("/api/enki", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messages: history.current }),
        });
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || `HTTP ${r.status}`);
        const blocks = data.content as Anthropic.ContentBlock[];
        // a teljes választ változatlanul tesszük vissza (gondolkodás-blokkokkal együtt)
        history.current.push({ role: "assistant", content: blocks as Anthropic.ContentBlockParam[] });

        const said = blocks.flatMap((b) => (b.type === "text" && b.text.trim() ? [b.text.trim()] : [])).join("\n\n");
        if (said) setItems((it) => [...it, { kind: "enki", text: said }]);

        if (data.stop_reason === "refusal") {
          setItems((it) => [...it, { kind: "err", text: "Ezt a kérést most nem tudom teljesíteni." }]);
          break;
        }
        if (data.stop_reason !== "tool_use") break;

        const results: Anthropic.ToolResultBlockParam[] = [];
        for (const b of blocks) {
          if (b.type !== "tool_use") continue;
          try {
            results.push({ type: "tool_result", tool_use_id: b.id, content: await runTool(e, b.name, b.input as Record<string, unknown>) });
          } catch (err) {
            results.push({ type: "tool_result", tool_use_id: b.id, content: String(err), is_error: true });
          }
        }
        history.current.push({ role: "user", content: results });
      }
    } catch (err) {
      setItems((it) => [...it, { kind: "err", text: `Nem értem el Enkit: ${(err as Error).message}` }]);
      // a félbemaradt kör ne maradjon a történetben, különben a következő kérés érvénytelen lenne
      history.current.length = startLen;
    }

    const diff = diffOf(before, e.state());
    if (diff.length) setItems((it) => [...it, { kind: "diff", diff, snap }]);
    setBusy(false);
  }

  function undo(idx: number) {
    const it = items[idx];
    if (it.kind !== "diff" || it.undone) return;
    getEngine()?.restore(it.snap);
    getEngine()?.setStatus("Enki módosítása visszavonva.");
    setItems((all) => all.map((x, i) => (i === idx ? { ...it, undone: true } : x)));
  }

  return (
    <>
      <div
        className={`msgs ${dropping ? "drop" : ""}`}
        ref={list}
        onDragOver={(ev) => {
          if (ev.dataTransfer.types.includes("Files")) {
            ev.preventDefault();
            setDropping(true);
          }
        }}
        onDragLeave={() => setDropping(false)}
        onDrop={(ev) => {
          ev.preventDefault();
          setDropping(false);
          addFiles(ev.dataTransfer.files);
        }}
      >
        <div className="enki-title">Enki</div>
        {!items.length && (
          <>
            <div className="msg">
              Rajzolj meg egy-két betűt a rácson (az R, az n vagy az O sokat elárul), és szólj. Kimérem a stílusodat, és a rácshoz igazítva felépítem a többit. Utána szavakkal finomíthatunk.
            </div>
            <div className="sugg">
              {SUGGESTIONS.map((s) => (
                <button key={s} onClick={() => send(s)}>{s}</button>
              ))}
            </div>
          </>
        )}
        {items.map((it, i) =>
          it.kind === "diff" ? (
            <div key={i} className="msg">
              Módosítva:
              <div className="diff">
                {it.diff.map((d) => (
                  <div key={d.label}>
                    {d.label} <s>{d.from}</s> {d.to}
                  </div>
                ))}
                <button className="mini undo" disabled={it.undone} onClick={() => undo(i)}>
                  {it.undone ? "visszavonva" : "↺ vissza"}
                </button>
              </div>
            </div>
          ) : (
            <div key={i} className={`msg ${it.kind}`}>
              {it.kind === "me" && it.imgs?.length ? (
                <div className="imgs">
                  {it.imgs.map((u, j) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={j} src={u} alt="csatolt kép" />
                  ))}
                </div>
              ) : null}
              {it.kind === "enki" ? <Md text={it.text} /> : it.text}
            </div>
          ),
        )}
        {busy && <div className="msg busy">Enki dolgozik…</div>}
      </div>
      <div className="composerWrap">
        {!!atts.length && (
          <div className="atts">
            {atts.map((a, i) => (
              <div key={i} className="att" title={a.name}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={a.url} alt={a.name} />
                <button type="button" aria-label="Csatolás törlése" onClick={() => setAtts((all) => all.filter((_, j) => j !== i))}>×</button>
              </div>
            ))}
          </div>
        )}
        <form
          className="composer"
          onSubmit={(ev) => {
            ev.preventDefault();
            send(draft);
          }}
        >
          <button type="button" className="attach" title="Kép csatolása (vagy húzd ide, vagy illeszd be)" aria-label="Kép csatolása" onClick={() => fileIn.current?.click()}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 11.5l-8.6 8.6a5.5 5.5 0 01-7.8-7.8l8.6-8.6a3.7 3.7 0 015.2 5.2l-8.6 8.6a1.8 1.8 0 01-2.6-2.6l7.9-7.9" />
            </svg>
          </button>
          <input
            ref={fileIn}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            multiple
            hidden
            onChange={(ev) => {
              if (ev.target.files) addFiles(ev.target.files);
              ev.target.value = "";
            }}
          />
          <textarea
            rows={2}
            placeholder="Írj Enkinek…"
            value={draft}
            onChange={(ev) => setDraft(ev.target.value)}
            onPaste={(ev) => {
              const files = Array.from(ev.clipboardData.files);
              if (files.length) {
                ev.preventDefault();
                addFiles(files);
              }
            }}
            onKeyDown={(ev) => {
              if (ev.key === "Enter" && !ev.shiftKey) {
                ev.preventDefault();
                send(draft);
              }
            }}
          />
          <button className="primary" disabled={busy || (!draft.trim() && !atts.length)}>Küldés</button>
        </form>
      </div>
    </>
  );
}
