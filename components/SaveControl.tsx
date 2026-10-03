"use client";

import { useEffect, useRef, useState } from "react";
import { onEngine } from "@/lib/engine";
import { getEngine } from "./engineStore";

// Mentés gomb: azonnali mentés + verzió (Cmd+S is), mellette a legutóbbi mentés ideje.
// Az automatikus mentés továbbra is fut a háttérben minden módosítás után.
const hm = (t: number) => new Date(t).toLocaleTimeString("hu-HU", { hour: "2-digit", minute: "2-digit" });

export default function SaveControl() {
  const [state, setState] = useState<{ kind: "idle" | "dirty" | "saved" | "error"; at?: number }>({ kind: "idle" });
  const [open, setOpen] = useState(false);
  const [versions, setVersions] = useState<{ at: number; label: string; n: number }[]>([]);
  const box = useRef<HTMLDivElement>(null);

  useEffect(
    () =>
      onEngine((type: string, data: unknown) => {
        if (type === "dirty") setState((s) => (s.kind === "error" ? s : { ...s, kind: "dirty" }));
        if (type === "saved") setState({ kind: "saved", at: (data as { at: number }).at });
        if (type === "saveError") setState({ kind: "error" });
      }),
    [],
  );

  useEffect(() => {
    if (!open) return;
    getEngine()?.listVersions().then(setVersions);
    const close = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const label =
    state.kind === "dirty" ? "Mentés folyamatban…" : state.kind === "saved" ? `Mentve ${hm(state.at!)}` : state.kind === "error" ? "Mentés hiba!" : "";

  return (
    <div className="save" ref={box}>
      <span className={`saveState ${state.kind}`}>{label}</span>
      <div className="saveBtns">
        <button title="Mentés most (Cmd+S), új verzióként" onClick={() => getEngine()?.saveNow()}>
          Mentés
        </button>
        <button className="caret" aria-label="Korábbi verziók" title="Korábbi verziók" onClick={() => setOpen((o) => !o)}>
          ▾
        </button>
      </div>
      {open && (
        <div className="versions">
          <div className="h">Mentett verziók</div>
          {!versions.length && <p className="hint">Még nincs kézi mentés. Nyomd meg a Mentés gombot vagy a Cmd+S-t.</p>}
          {versions.map((v, i) => (
            <button
              key={v.at}
              onClick={async () => {
                if (!confirm(`Visszatöltöd a ${new Date(v.at).toLocaleString("hu-HU")} verziót? A mostani állapot elvész, ha nincs elmentve.`)) return;
                await getEngine()?.loadVersion(i);
                setOpen(false);
              }}
            >
              <span>{new Date(v.at).toLocaleString("hu-HU", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</span>
              <small>{v.n} betű</small>
            </button>
          ))}
          <p className="hint">A böngészőben tárolódik. Fájlba mentéshez: Export → Projekt mentése.</p>
        </div>
      )}
    </div>
  );
}
