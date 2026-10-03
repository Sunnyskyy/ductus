"use client";

import { useEffect, useState } from "react";
import { onEngine } from "@/lib/engine";
import { getEngine } from "./engineStore";

// A rajzlap két oldala: 1. a szerkesztő, 2. a betűtábla (az összes saját betű kis négyzetekben).
type Page = "draw" | "map";

export default function PageToggle() {
  const [page, setPage] = useState<Page>("draw");

  useEffect(() => {
    const el = document.querySelector(".center") as HTMLElement | null;
    if (el) el.dataset.page = page;
    if (page === "map") getEngine()?.refreshMap();
  }, [page]);

  useEffect(
    () =>
      onEngine((type: string, data: unknown) => {
        if (type === "page" && (data === "draw" || data === "map")) setPage(data);
      }),
    [],
  );

  return (
    <div className="pages" role="tablist" aria-label="Rajzlap oldalai">
      <button role="tab" aria-selected={page === "draw"} className={page === "draw" ? "on" : ""} onClick={() => setPage("draw")}>
        Rajzlap
      </button>
      <button role="tab" aria-selected={page === "map"} className={page === "map" ? "on" : ""} onClick={() => setPage("map")}>
        Betűtábla
      </button>
    </div>
  );
}
