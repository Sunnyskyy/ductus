"use client";

import { useEffect, useState } from "react";
import { onEngine } from "@/lib/engine";
import { getEngine } from "./engineStore";

// ↶ ↷ a rajzlap bal felső sarka fölött. Mindent visszavon: vonalat, csúszkát, sablont, generálást, Enki módosítását.
export default function UndoRedo() {
  const [h, setH] = useState({ canUndo: false, canRedo: false });
  useEffect(
    () =>
      onEngine((type: string, data: unknown) => {
        if (type === "history") setH(data as typeof h);
      }),
    [],
  );
  const mac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
  const mod = mac ? "Cmd" : "Ctrl";
  return (
    <div className="undoRedo">
      <button disabled={!h.canUndo} title={`Visszavonás (${mod}+Z)`} aria-label="Visszavonás" onClick={() => getEngine()?.undo()}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 14L4 9l5-5" />
          <path d="M4 9h10.5a5.5 5.5 0 010 11H11" />
        </svg>
      </button>
      <button disabled={!h.canRedo} title={`Újra (${mod}+Shift+Z)`} aria-label="Újra" onClick={() => getEngine()?.redo()}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M15 14l5-5-5-5" />
          <path d="M20 9H9.5a5.5 5.5 0 000 11H13" />
        </svg>
      </button>
    </div>
  );
}
