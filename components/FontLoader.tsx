"use client";

import { useState } from "react";
import { getEngine, showView } from "./engineStore";

// „Font betöltése” menüpont. Label + rejtett fájlmező, mert a motor minden <nav button>-ra
// nézetváltót köt, és ez nem nézet, hanem művelet. Ha már vannak betűk, saját ablakban kérdez.
type Pending = { name: string; buf: ArrayBuffer };

function load(p: Pending, overwrite: boolean) {
  const r = getEngine()?.loadFont(p.buf, { overwrite });
  if (r?.n) showView("tableView");
}

export default function FontLoader() {
  const [pending, setPending] = useState<Pending | null>(null);

  return (
    <>
      <label title="OTF, TTF vagy WOFF font betöltése a rácsra">
        <span className="n">03</span>Font betöltése
        <input
          type="file"
          accept=".otf,.ttf,.woff,font/otf,font/ttf,font/woff"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            const eng = getEngine();
            if (!f || !eng) return;
            if (/\.woff2$/i.test(f.name)) {
              eng.setStatus("A WOFF2 formátumot még nem tudom megnyitni. OTF, TTF vagy WOFF kell.");
              return;
            }
            const p = { name: f.name, buf: await f.arrayBuffer() };
            if (eng.hasWork()) setPending(p);
            else load(p, false);
          }}
        />
      </label>

      {pending && (
        <div className="modalBack" onMouseDown={(e) => e.target === e.currentTarget && setPending(null)}>
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="fl-title">
            <h3 id="fl-title">Font betöltése</h3>
            <p>
              <b>{pending.name}</b>
              <br />
              Már vannak betűk a rajzlapokon. Mi legyen velük?
            </p>
            <div className="modalBtns">
              <button
                className="btn primary"
                autoFocus
                onClick={() => {
                  load(pending, true);
                  setPending(null);
                }}
              >
                Mindent lecserél az új fontra
              </button>
              <button
                className="btn"
                onClick={() => {
                  load(pending, false);
                  setPending(null);
                }}
              >
                Csak az üres helyeket tölti ki
              </button>
              <button className="btn ghost" onClick={() => setPending(null)}>
                Mégse
              </button>
            </div>
            <p className="hint">Tipp: előtte ments (Cmd+S), és a Mentés ▾ menüből bármikor visszatöltheted a mostani állapotot. A ↶ nyíl is visszavonja.</p>
          </div>
        </div>
      )}
    </>
  );
}
