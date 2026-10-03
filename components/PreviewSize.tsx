"use client";

import { useEffect, useRef } from "react";

// A próbaszöveg mérete: a sáv magasságát állítja, a motor ehhez méretezi a betűket (ResizeObserver).
const KEY = "ductus-preview-h";

function apply(h: number) {
  document.documentElement.style.setProperty("--pv-h", `${h}px`);
}

export default function PreviewSize() {
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const v = Number(localStorage.getItem(KEY));
      if (v >= 40 && v <= 320 && input.current) {
        input.current.value = String(v);
        apply(v);
      }
    } catch {}
  }, []);

  return (
    <label className="pvSize" title="Próbaszöveg mérete">
      <span>Aa</span>
      <input
        ref={input}
        type="range"
        min={40}
        max={320}
        step={5}
        defaultValue={90}
        aria-label="Próbaszöveg mérete"
        onChange={(e) => {
          const h = +e.target.value;
          apply(h);
          try {
            localStorage.setItem(KEY, String(h));
          } catch {}
        }}
      />
    </label>
  );
}
