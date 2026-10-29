"use client";

import { useEffect } from "react";
import { initEngine, onEngine } from "@/lib/engine";
import { setEngine, showView, type EngineApi } from "./engineStore";
import Header from "./Header";
import DrawView from "./DrawView";
import TableView from "./TableView";
import SpacingView from "./SpacingView";
import ImportView from "./ImportView";
import { ConfirmHost } from "./ui";

// A motor (lib/engine.js) id-k alapján köt a markupra, és maga írja a betűsort, a vásznakat stb.
// Ez a komponens egyszer renderel; az állapotos részek külön komponensek.
let started = false;

export default function Studio() {
  useEffect(() => {
    if (started) return; // StrictMode dupla effektje ellen
    started = true;
    const eng = initEngine() as unknown as EngineApi;
    setEngine(eng);
    onEngine((t: string, d: unknown) => { if (t === "view") showView(String(d)); });
    // fejlesztés közben a tesztekhez elérhető a konzolból
    if (process.env.NODE_ENV !== "production") (window as unknown as { __ductus: EngineApi }).__ductus = eng;
  }, []);

  return (
    <>
      <Header />
      <main>
        <DrawView />
        <TableView />
        <SpacingView />

        <ImportView />
      </main>
      <ConfirmHost />
    </>
  );
}
