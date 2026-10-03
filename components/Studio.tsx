"use client";

import { useEffect, useState } from "react";
import { initEngine, onEngine } from "@/lib/engine";
import Enki from "./Enki";
import TemplateChips from "./TemplateChips";
import PageToggle from "./PageToggle";
import SaveControl from "./SaveControl";
import PreviewSize from "./PreviewSize";
import FontLoader from "./FontLoader";
import UndoRedo from "./UndoRedo";
import ProcreateMenu from "./ProcreateMenu";
import { setEngine, type EngineApi } from "./engineStore";

// A motor (lib/engine.js) id-k alapján köt a markupra, és maga írja a betűsort, a vásznakat stb.
// Ezért ez a komponens egyszer renderel; az állapotos részek (Enki, sablonchipek, fülek) külön komponensek.
let started = false;

export default function Studio() {
  useEffect(() => {
    if (started) return; // StrictMode dupla effektje ellen
    started = true;
    setEngine(initEngine() as unknown as EngineApi);
  }, []);

  return (
    <>
      <header className="top">
        <div className="logo">
          Duct<i>us</i>
          <small>MŌRE</small>
        </div>
        <nav>
          <button data-v="drawView" className="on">Rajzolás</button>
          <button data-v="importView">Képből</button>
          <FontLoader />
          <button data-v="exportView">Export</button>
          <button className="soon" disabled title="5. fázis">3D</button>
        </nav>
        <div id="status">Válassz betűt, és rajzolj.</div>
        <div className="acts">
          <SaveControl />
          <ProcreateMenu />
          <TopExport />
        </div>
      </header>

      <main>
        {/* ================= RAJZOLÁS ================= */}
        <section id="drawView" className="view on">
          <aside className="side">
            <div id="toolRow" role="toolbar" aria-label="Eszközök">
              <button data-tool="pen" className="on" title="Toll: szabadkézi rajz" aria-label="Toll">✎</button>
              <button data-tool="line" title="Egyenes: ráugrik a rácsra" aria-label="Egyenes">╱</button>
              <button data-tool="fill" title="Kitöltés: zárt rácsmezőt tölt" aria-label="Kitöltés">◐</button>
              <button data-tool="erase" title="Radír" aria-label="Radír">⌫</button>
              <button data-tool="xform" title="Formázás: kicsinyítés, nagyítás, széthúzás (Shift: arányos)" aria-label="Formázás">⤡</button>
              <button data-tool="grid" title="Rács: vonalak és körök húzása" aria-label="Rács">⊞</button>
            </div>
            <div className="sideBody">
            <div className="grp">
              <p className="hint" id="toolHint"></p>
              <label className="lbl">Tollvastagság <output id="oSize"></output><input type="range" id="size" min="2" max="70" step="1" /></label>
              <label className="lbl">Nyomásérzékenység <output id="oPa"></output><input type="range" id="pa" min="0" max="1" step="0.05" /></label>
              <label className="chk"><input type="checkbox" id="penOnly" /> Csak Apple Pencil</label>
            </div>

            <div className="grp">
              <div className="h">Stílus</div>
              <label className="lbl">Vastagság <output id="oGeoW"></output><input type="range" id="geoW" min="8" max="220" step="1" /></label>
              <label className="lbl">Kontraszt <output id="oGeoC"></output><input type="range" id="geoC" min="0.3" max="1.3" step="0.02" /></label>
              <label className="lbl">Középvonal <output id="oGeoM"></output><input type="range" id="geoM" min="0.25" max="0.75" step="0.01" /></label>
              <label className="lbl">A keresztszára <output id="oGeoCb"></output><input type="range" id="geoCb" min="0.15" max="0.6" step="0.01" /></label>
              <label className="lbl">Dőlés <output id="oGeoS"></output><input type="range" id="geoS" min="-12" max="20" step="1" /></label>
              <div className="row" style={{ marginTop: 8 }}>
                <button id="geoRound" className="mini">Kerek vég</button>
                <button id="geoSquare" className="mini">Egyenes vég</button>
              </div>
            </div>

            <div className="grp">
              <div className="h">Generálás</div>
              <div className="row"><button id="geoAnalyze" className="mini">Mérés ebből a betűből</button></div>
              <select id="geoSet" style={{ marginTop: 8 }} aria-label="Mit generáljon" defaultValue="all">
                <option value="upper">Nagybetűk</option>
                <option value="lower">Kisbetűk</option>
                <option value="digits">Számok</option>
                <option value="all">Mindent (ékezetekkel)</option>
              </select>
              <div className="row" style={{ marginTop: 8 }}>
                <button id="geoGen" className="primary">Betűk generálása</button>
                <button id="geoClear" className="mini">Generáltak törlése</button>
              </div>
              <p className="hint">A hiányzó betűket a mért arányokból, a rácshoz igazítva építi fel. Ami kézzel rajzolt, ahhoz nem nyúl. A halványabb betűk a betűsorban generáltak.</p>
            </div>
            </div>
          </aside>

          <div className="center" data-page="draw">
            <div className="paperBar">
              <UndoRedo />
              <PageToggle />
            </div>
            <div id="stage">
              <div id="edWrap">
                <canvas id="editor"></canvas>
                <div id="bigChar"></div>
                <TemplateChips />
              </div>
            </div>
            <div id="charMap"></div>
          </div>

          <div className="bottom">
            <div id="glyphList"></div>
            <div id="previewBar">
              <input id="previewText" type="text" defaultValue="Hello" aria-label="Próbaszöveg" />
              <PreviewSize />
              <label className="pvTrack" title="Betűköz: a betűk közti távolság a próbaszövegben és az exportált fontban">
                <span>A↔V</span>
                <input type="range" id="track" min="-150" max="300" step="5" aria-label="Betűköz" />
                <output id="oTrack"></output>
              </label>
              <canvas id="preview"></canvas>
            </div>
          </div>

          <RightPanel />
        </section>

        {/* ================= KÉPBŐL ================= */}
        <section id="importView" className="view">
          <div className="panel">
            <div className="grp">
              <h2>Mód</h2>
              <div className="row"><button id="mSingle">Egy betű</button><button id="mFree" className="on">Több betű</button><button id="mGrid">Sablon</button></div>
              <p className="hint" id="modeHint"></p>
            </div>
            <div className="grp" id="gridOpts">
              <h2>Sablon</h2>
              <select id="tplSet"></select>
              <div className="row" style={{ marginTop: 8 }}><button id="tplDl">Sablon letöltése (PNG)</button></div>
              <p className="hint">Nyisd meg Procreate-ben vagy bármilyen rajzolóban, rajzolj a cellákba a vonalakhoz igazítva, majd a teljes vásznat exportáld PNG-be, és töltsd vissza ide.</p>
            </div>
            <div className="grp">
              <h2>Kép</h2>
              <input type="file" id="impFile" accept="image/*" />
              <label className="lbl">Küszöb <output id="oThr"></output><input type="range" id="thr" min="0.1" max="0.9" step="0.01" defaultValue="0.5" /></label>
              <label className="chk"><input type="checkbox" id="inv" /> Világos betű sötét háttéren</label>
            </div>
            <div className="grp" id="singleOpts">
              <h2>Melyik betű ez?</h2>
              <input type="text" id="singleCh" defaultValue="M" maxLength={2} style={{ fontSize: 22, width: 80, textAlign: "center" }} aria-label="Karakter" />
              <label className="lbl">Méret <output id="oSc1"></output><input type="range" id="sc1" min="0.5" max="1.6" step="0.02" defaultValue="1" /></label>
              <label className="chk"><input type="checkbox" id="genAfter" defaultChecked /> Utána a többi betű generálása ebből</label>
              <select id="genSet" style={{ marginTop: 8 }} aria-label="Mit generáljon" defaultValue="all">
                <option value="upper">Nagybetűk</option><option value="lower">Kisbetűk</option><option value="digits">Számok</option>
                <option value="accent">Magyar ékezetes</option><option value="accentFr">Francia ékezetes</option><option value="all">Mindent</option>
              </select>
              <p className="hint">Megméri a betű vonalvastagságát, arányait, végződését, ebből rácsot készít, és ugyanezekkel a szabályokkal megszerkeszti a többit.</p>
            </div>
            <div className="grp" id="freeOpts">
              <h2>Sorrend</h2>
              <textarea id="seq" rows={3} spellCheck={false} defaultValue="ABCDEFGHIJKLMNOPQRSTUVWXYZ"></textarea>
              <p className="hint">A felismert betűk balról jobbra, fentről lefelé kapják ezeket a karaktereket.</p>
              <label className="lbl">Méret <output id="oSc"></output><input type="range" id="sc" min="0.5" max="1.6" step="0.02" defaultValue="1" /></label>
            </div>
            <div className="grp">
              <label className="chk"><input type="checkbox" id="overwrite" /> Meglévő betűk felülírása</label>
              <div className="row" style={{ marginTop: 10 }}><button id="impBtn" className="primary" disabled>Betűk importálása</button></div>
              <p className="hint" id="impInfo">Tölts fel egy képet.</p>
            </div>
          </div>
          <div id="impStage"><canvas id="impCanvas" width={800} height={500}></canvas></div>
        </section>

        {/* ================= EXPORT ================= */}
        <section id="exportView" className="view">
          <div className="panel">
            <div className="grp">
              <h2>Font</h2>
              <label className="lbl">Név<input type="text" id="fontName" /></label>
              <label className="lbl">Oldaltávolság <output id="oSide"></output><input type="range" id="side" min="0" max="200" step="5" /></label>
              <label className="lbl">Szóköz szélessége <output id="oSpace"></output><input type="range" id="space" min="100" max="700" step="10" /></label>
              <label className="lbl">Görbe simítás <output id="oSmooth"></output><input type="range" id="smooth" min="0.4" max="4" step="0.1" /></label>
            </div>
            <div className="grp">
              <h2>Letöltés</h2>
              <div className="row"><button id="dlOtf" className="primary">Font letöltése (OTF)</button></div>
              <div className="row" style={{ marginTop: 8 }}><button id="dlJson">Glyph JSON a 3D-hez</button></div>
              <p className="hint">Az OTF mindenhol működik: Mac, iPad, Windows, Figma, weboldal.</p>
            </div>
            <div className="grp">
              <h2>Projekt</h2>
              <div className="row"><button id="saveProj">Projekt mentése</button><button id="loadProjBtn">Projekt megnyitása</button></div>
              <input type="file" id="loadProj" accept=".json" hidden />
              <p className="hint">A munkád automatikusan mentődik ebben a böngészőben. A projektfájl a vonalakat is tartalmazza.</p>
            </div>
          </div>
          <div id="exportPreviewWrap">
            <canvas id="exportPreview" width={1800} height={900}></canvas>
            <p className="hint" style={{ maxWidth: 900 }}>Ez az előnézet már a vektorizált körvonalakból készül, pontosan úgy, ahogy a fontba kerül.</p>
          </div>
        </section>
      </main>
    </>
  );
}

function TopExport() {
  return (
    <button className="primary" onClick={() => (document.getElementById("dlOtf") as HTMLButtonElement | null)?.click()}>
      OTF export
    </button>
  );
}

const TABS = [
  ["enki", "Enki"],
  ["grid", "Rács"],
  ["glyph", "Betű"],
] as const;

function RightPanel() {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("enki");
  useEffect(
    () =>
      onEngine((type: string, data: unknown) => {
        if (type === "openTab" && typeof data === "string") setTab(data as typeof tab);
      }),
    [],
  );
  return (
    <div className="right">
      <div className="tabs">
        {TABS.map(([k, label]) => (
          <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{label}</button>
        ))}
      </div>

      <div className={`pane chat ${tab === "enki" ? "on" : ""}`}>
        <Enki />
      </div>

      <div className={`pane ${tab === "grid" ? "on" : ""}`}>
        <div className="grp">
          <div className="h">Sablon</div>
          <div className="row">
            <select id="gPreset" style={{ flex: 1 }} aria-label="Rács sablon" defaultValue="square">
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
            <button id="gApply" className="mini">Alkalmaz</button>
          </div>
          <label className="chk"><input type="checkbox" id="gShow" /> Rács látszik</label>
          <label className="chk"><input type="checkbox" id="gSnap" /> Egyenes illesztése a rácshoz</label>
          <label className="chk"><input type="checkbox" id="gAdv" /> Betűszélesség a rácsból</label>
        </div>
        <div className="grp">
          <div className="h">Arányok</div>
          <label className="lbl">Rács szélessége <output id="oGW"></output><input type="range" id="gW" min="200" max="900" step="10" /></label>
          <label className="lbl">Nagybetű magasság <output id="oCap"></output><input type="range" id="gCap" min="400" max="940" step="10" /></label>
          <label className="lbl">x-magasság <output id="oXh"></output><input type="range" id="gXh" min="200" max="800" step="10" /></label>
          <label className="lbl">Ennek a betűnek a szélessége <output id="oGw1"></output><input type="range" id="gw1" min="0.25" max="2" step="0.05" /></label>
          <div className="row" style={{ marginTop: 8 }}><button id="gSuggest" className="mini">Javasolt szélességek minden betűre</button></div>
        </div>
        <div className="grp">
          <div className="h">Rács szerkesztése</div>
          <div className="row">
            <button className="mini" data-add="v">+ Függőleges</button>
            <button className="mini" data-add="h">+ Vízszintes</button>
            <button className="mini" data-add="d">+ Átló</button>
            <button className="mini" data-add="c">+ Kör</button>
          </div>
          <div id="selBox">
            <div id="selInfo" style={{ fontSize: 12, fontWeight: 500 }}></div>
            <label className="lbl" id="selLbl"><span id="selName"></span> <output id="oSel"></output><input type="range" id="selVal" /></label>
            <div className="row" style={{ marginTop: 6 }}><button id="selDel" className="mini">Elem törlése</button></div>
          </div>
          <p className="hint">A Rács eszközzel a vonalak és körök húzhatók. A sorvonalak húzása az egész font magasságát állítja.</p>
        </div>
        <div className="grp">
          <div className="h">Saját rácsok</div>
          <div className="row">
            <input type="text" id="gName" placeholder="Rács neve" style={{ flex: 1, minWidth: 0 }} />
            <button id="gSave" className="mini">Mentés</button>
          </div>
          <div className="row" style={{ marginTop: 6 }}>
            <button id="gExport" className="mini">Letöltés</button>
            <button id="gImportBtn" className="mini">Betöltés fájlból</button>
            <button id="gDel" className="mini">Törlés</button>
          </div>
          <input type="file" id="gImport" accept=".json" hidden />
        </div>
      </div>

      <div className={`pane ${tab === "glyph" ? "on" : ""}`}>
        <div className="grp">
          <div className="h">Betű</div>
          <div className="row"><button id="prev">← Előző</button><button id="next">Következő →</button></div>
          <div className="row" style={{ marginTop: 8 }}><button id="undo">Visszavonás</button><button id="clear">Törlés</button></div>
          <label className="chk"><input type="checkbox" id="ghost" /> Nagy segédbetű a háttérben</label>
          <label className="lbl">Szélesség igazítás <output id="oAdj"></output><input type="range" id="adj" min="-250" max="250" step="5" /></label>
        </div>
        <div className="grp">
          <div className="h">Ékezetek</div>
          <p className="hint" style={{ marginTop: 0 }}>Rajzold meg a jeleket (´ ¨ ˝ ` ˆ ¸) az Ékezetjelek között, mintha egy kisbetű fölé írnád. A program ráteszi őket az alapbetűkre.</p>
          <label className="lbl">Nagybetű ékezet távolsága <output id="oCapGap"></output><input type="range" id="capGap" min="0" max="160" step="5" /></label>
          <label className="lbl">Ékezet sáv magassága <output id="oAccRoom"></output><input type="range" id="accRoom" min="120" max="320" step="5" /></label>
          <p className="hint">A nagybetűk fölött ennyi hely marad az Á É Í Ó Ö Ő Ú Ü Ű ékezeteinek. A rajzlapon halvány piros sáv jelöli.</p>
          <label className="chk"><input type="checkbox" id="accOver" /> A kézzel rajzolt ékezeteseket is felülírja</label>
          <div className="row" style={{ marginTop: 8 }}><button id="accBuild" className="primary">Ékezetes betűk összerakása</button></div>
        </div>
        <div className="grp">
          <div className="h">AI rajzolás (kísérleti)</div>
          <select id="aiSet" aria-label="Mit egészítsen ki" defaultValue="upper">
            <option value="upper">Hiányzó nagybetűk</option><option value="lower">Hiányzó kisbetűk</option>
            <option value="digits">Hiányzó számok</option><option value="accent">Hiányzó magyar ékezetesek</option>
            <option value="accentFr">Hiányzó francia ékezetesek</option><option value="all">Minden hiányzó</option>
          </select>
          <div className="row" style={{ marginTop: 8 }}><button id="aiBtn" className="copper">Rajzolja meg a többit</button></div>
          <p className="hint">Szabadkézi stílushoz, ahol a rácsos generálás túl szabályos. Az AI által rajzolt betűket piros pötty jelöli.</p>
        </div>
      </div>
    </div>
  );
}
