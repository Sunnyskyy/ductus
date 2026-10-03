"use client";

import { useEffect, useState } from "react";
import { onEngine } from "@/lib/engine";
import { getEngine, whenEngine } from "./engineStore";

// A rajzfelület fölötti gyorsválasztó. A négyzetrács az alap; a többi a helyére lép.
const CHIPS = [
  ["square", "Négyzetrács"],
  ["tgLines", "Lines"],
  ["tgCircles", "Circles"],
  ["tgFull", "Full"],
] as const;

function Icon({ k }: { k: string }) {
  const s = { stroke: "currentColor", fill: "none", strokeWidth: 7 };
  if (k === "square") {
    const ls = [];
    for (let v = 0; v <= 300; v += 60) ls.push(<line key={"v" + v} x1={v} y1={0} x2={v} y2={400} {...s} strokeWidth={4} />);
    for (let v = 0; v <= 400; v += 60) ls.push(<line key={"h" + v} x1={0} y1={v} x2={300} y2={v} {...s} strokeWidth={4} />);
    return <svg viewBox="-10 -10 320 420">{ls}</svg>;
  }
  return (
    <svg viewBox="-10 -10 320 420">
      <rect x={0} y={0} width={300} height={400} {...s} />
      <line x1={150} y1={0} x2={150} y2={400} {...s} />
      <line x1={0} y1={200} x2={300} y2={200} {...s} />
      {k !== "tgCircles" && (
        <>
          <line x1={0} y1={0} x2={300} y2={400} {...s} />
          <line x1={300} y1={0} x2={0} y2={400} {...s} />
        </>
      )}
      {k !== "tgLines" && (
        <>
          <circle cx={150} cy={100} r={100} {...s} />
          <circle cx={150} cy={300} r={100} {...s} />
        </>
      )}
      {k === "tgFull" && <circle cx={150} cy={200} r={150} {...s} />}
    </svg>
  );
}

export default function TemplateChips() {
  const [cur, setCur] = useState("square");
  useEffect(() => {
    whenEngine((e) => setCur(e.state().template));
    return onEngine((type: string, data: unknown) => {
      if (type === "preset") setCur(String(data));
    });
  }, []);
  const known = CHIPS.some(([k]) => k === cur);
  return (
    <div className="chips">
      {CHIPS.map(([k, label]) => (
        <button
          key={k}
          className={`chip ${cur === k ? "on" : ""}`}
          title={k === "square" ? label : `Typo-Grid · ${label}`}
          aria-label={k === "square" ? label : `Typo-Grid ${label}`}
          onClick={() => getEngine()?.setTemplate(k)}
        >
          <Icon k={k} />
        </button>
      ))}
      <button
        className={`chip more ${known ? "" : "on"}`}
        title={known ? "Több sablon és saját rácsok (Rács fül)" : "Egyéni rács (Rács fül)"}
        aria-label="Több sablon"
        onClick={() => {
          (document.querySelector(".tabs button:nth-child(2)") as HTMLButtonElement | null)?.click();
        }}
      >
        ⋯
      </button>
    </div>
  );
}
