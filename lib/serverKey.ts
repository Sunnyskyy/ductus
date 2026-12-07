import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";

// Saját kulcs (bring your own key): a látogató a böngészőjében adja meg a saját Anthropic-kulcsát,
// minden kérésnél ebben a fejlécben jön, és csak erre az egy hívásra használjuk. Nem tároljuk, nem naplózzuk.
export const KEY_HEADER = "x-anthropic-key";

// A szerver saját kulcsát (ANTHROPIC_API_KEY) csak helyi fejlesztésben, vagy jelszóval védett telepítésben
// használjuk. Nyilvános éles oldalon soha: különben bárki a tulajdonos kreditjeit költené.
function serverKeyAllowed() {
  return process.env.NODE_ENV !== "production" || !!process.env.DUCTUS_PASSWORD;
}

export function clientFor(req: Request): Anthropic | NextResponse {
  const given = req.headers.get(KEY_HEADER)?.trim();
  if (given) {
    if (!/^sk-ant-[A-Za-z0-9_-]{20,}$/.test(given)) return needKey("Ez nem Anthropic API-kulcsnak tűnik (sk-ant-… kezdetű).");
    return new Anthropic({ apiKey: given });
  }
  if (serverKeyAllowed() && process.env.ANTHROPIC_API_KEY) return new Anthropic();
  return needKey("Az asszisztenshez add meg a saját Anthropic API-kulcsodat.");
}

export function needKey(error: string) {
  return NextResponse.json({ error, needKey: true }, { status: 401 });
}
