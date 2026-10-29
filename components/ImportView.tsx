"use client";

import { useState } from "react";
import { showView } from "./engineStore";
import { Ruler } from "./ui";

// 02 — Képből: fotó, szkennelés vagy Procreate-export betöltése. A motor az id-kre köt.
const H = ({ id, min, max, step, def, out }: { id: string; min: number; max: number; step: number; def: number; out: string }) => (
  <>
    <input type="range" id={id} min={min} max={max} step={step} defaultValue={def} className="hidden" />
    <output id={out} className="hidden" />
  </>
);

export default function ImportView() {
  const [drag, setDrag] = useState(false);
  const putFile = (f: File) => {
    const inp = document.getElementById("impFile") as HTMLInputElement | null;
    if (!inp) return;
    const dt = new DataTransfer();
    dt.items.add(f);
    inp.files = dt.files;
    inp.dispatchEvent(new Event("change", { bubbles: true }));
  };
  return (
    <section id="importView" className="view">
      <section className="stylePanel">
        <div className="spBody">
          <div className="spHead"><span className="sec">Mód</span></div>
          <div className="seg">
            <button id="mSingle">Egy betű</button>
            <button id="mFree" className="on">Több betű</button>
            <button id="mGrid">Sablon</button>
          </div>
          <p className="hint" id="modeHint" style={{ marginTop: 10 }} />

          <div className="group" id="gridOpts">
            <span className="sec">Sablon</span>
            <select id="tplSet" className="field" style={{ marginTop: 8 }} />
            <button id="tplDl" className="btn small block" style={{ marginTop: 8 }}>Sablon letöltése (PNG)</button>
            <p className="hint" style={{ marginTop: 8 }}>Nyisd meg Procreate-ben, rajzolj egy új rétegre a cellákba, majd a teljes vásznat exportáld PNG-be, és töltsd vissza ide.</p>
          </div>

          <div className="group">
            <span className="sec">Kép</span>
            <label
              className={`drop ${drag ? "on" : ""}`}
              onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) putFile(f); }}
            >
              <input type="file" id="impFile" accept="image/*" hidden />
              <b>Kép kiválasztása</b>
              <span>vagy húzd ide · PNG, JPG, fotó, szkennelés</span>
            </label>
            <H id="thr" min={0.1} max={0.9} step={0.01} def={0.5} out="oThr" />
            <Ruler id="thr" label="Küszöb" min={0.1} max={0.9} step={0.01} fmt={(v) => v.toFixed(2)} />
            <label className="chk"><input type="checkbox" id="inv" /> Világos betű sötét háttéren</label>
          </div>

          <div className="group" id="singleOpts">
            <span className="sec">Melyik betű ez?</span>
            <input type="text" id="singleCh" defaultValue="M" maxLength={2} className="field" style={{ fontSize: 26, width: 72, textAlign: "center", marginTop: 8, fontFamily: "var(--serif)" }} aria-label="Karakter" />
            <H id="sc1" min={0.5} max={1.6} step={0.02} def={1} out="oSc1" />
            <Ruler id="sc1" label="Méret" min={0.5} max={1.6} step={0.02} fmt={(v) => v.toFixed(2)} />
            <label className="chk"><input type="checkbox" id="genAfter" defaultChecked /> Utána a többi betű generálása ebből</label>
            <select id="genSet" className="field" style={{ marginTop: 8 }} aria-label="Mit generáljon" defaultValue="all">
              <option value="upper">Nagybetűk</option><option value="lower">Kisbetűk</option><option value="digits">Számok</option>
              <option value="accent">Magyar ékezetes</option><option value="accentFr">Francia ékezetes</option><option value="all">Mindent</option>
            </select>
          </div>

          <div className="group" id="freeOpts">
            <span className="sec">Sorrend</span>
            <textarea id="seq" rows={3} spellCheck={false} className="field" style={{ marginTop: 8 }} defaultValue="ABCDEFGHIJKLMNOPQRSTUVWXYZ" />
            <p className="hint" style={{ marginTop: 6 }}>A felismert betűk balról jobbra, fentről lefelé kapják ezeket a karaktereket.</p>
            <H id="sc" min={0.5} max={1.6} step={0.02} def={1} out="oSc" />
            <Ruler id="sc" label="Méret" min={0.5} max={1.6} step={0.02} fmt={(v) => v.toFixed(2)} />
          </div>
        </div>
        <div className="spFoot">
          <label className="chk" style={{ marginTop: 0, marginBottom: 10 }}><input type="checkbox" id="overwrite" /> Meglévő betűk felülírása</label>
          <button id="impBtn" className="btn primary block" disabled>Betűk importálása</button>
          <p className="hint" id="impInfo" style={{ marginTop: 8 }}>Tölts fel egy képet.</p>
        </div>
      </section>

      <div className="work" style={{ gridTemplateRows: "48px minmax(0,1fr)" }}>
        <div className="wbar">
          <button className="btn small" onClick={() => showView("drawView")}>← Vissza a rajzlapra</button>
          <span className="ginfo">A felismert betűk zöld kerettel látszanak, a sorrend szerinti karakterrel. A piros keretesek nem kapnak karaktert.</span>
        </div>
        <div id="impStage"><canvas id="impCanvas" width={800} height={500} /></div>
      </div>
    </section>
  );
}
