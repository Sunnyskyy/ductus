"use client";

import { useEffect, useRef, useState } from "react";
import { getEngine } from "./engineStore";

// Procreate ↔ Ductus. Most a PNG-sablonos utat használja (Képből fül, Sablon mód):
// 1) letöltöd a cellás sablont, 2) Procreate-ben belerajzolsz, 3) a PNG-t visszatöltöd.
// Natív .brush / .procreate fájl: 4. fázis.
const click = (sel: string) => (document.querySelector(sel) as HTMLElement | null)?.click();

function gotoTemplateImport() {
  click('nav button[data-v="importView"]');
  click("#mGrid");
}

export default function ProcreateMenu() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  return (
    <div className="save" ref={box}>
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open}>Procreate ↔</button>
      {open && (
        <div className="versions procreate">
          <div className="h">Ez a betű Procreate-be</div>
          <button onClick={() => { getEngine()?.exportLetter("psd"); setOpen(false); }}>
            <span>„{getEngine()?.current() ?? "?"}” mentése rétegekkel (PSD)</span>
            <small>rács + betű</small>
          </button>
          <button onClick={() => { getEngine()?.exportLetter("png"); setOpen(false); }}>
            <span>„{getEngine()?.current() ?? "?"}” mentése egyben (PNG)</span>
          </button>
          <p className="hint" style={{ marginTop: 0 }}>
            AirDroppal küldd át az iPadre. Procreate-ben a Galériában: Importálás, vagy húzd rá a fájlt. A PSD két külön rétegként nyílik meg.
          </p>
          <div className="h" style={{ marginTop: 10 }}>Egész ábécé sablonnal</div>
          <button
            onClick={() => {
              gotoTemplateImport();
              setOpen(false);
            }}
          >
            <span>1. Sablon választása és letöltése</span>
          </button>
          <p className="hint" style={{ marginTop: 0 }}>
            A Képből fülön válaszd ki a betűkészletet (pl. Nagybetűk), majd „Sablon letöltése (PNG)”. AirDroppal küldd át az iPadre, és Procreate-ben nyisd meg új vászonként.
          </p>
          <button
            onClick={() => {
              gotoTemplateImport();
              setOpen(false);
              setTimeout(() => click("#impFile"), 50);
            }}
          >
            <span>2. Kész rajz betöltése (PNG)</span>
          </button>
          <p className="hint" style={{ marginTop: 0 }}>
            Procreate-ben rajzolj egy új rétegre, sötét színnel. Utána Műveletek → Megosztás → PNG, a teljes vásznat, körbevágás nélkül. A halvány sablonvonalakat a betöltés kiszűri.
          </p>
          <p className="hint">Natív Procreate ecset (.brush) és .procreate fájl: hamarosan.</p>
        </div>
      )}
    </div>
  );
}
