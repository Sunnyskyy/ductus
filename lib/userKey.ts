// A látogató saját Anthropic-kulcsa. Csak ebben a böngészőben él (localStorage), a szerver nem tárolja.
const STORE = "ductus.anthropicKey";
export const KEY_HEADER = "x-anthropic-key";

export function getUserKey(): string {
  try { return localStorage.getItem(STORE) ?? ""; } catch { return ""; }
}
export function setUserKey(k: string) {
  try { if (k) localStorage.setItem(STORE, k.trim()); else localStorage.removeItem(STORE); } catch {}
  window.dispatchEvent(new Event("ductus:key"));
}
/** A fejléc, amivel a kulcs az API-hívásokhoz megy (üres, ha nincs kulcs). */
export function keyHeaders(): Record<string, string> {
  const k = getUserKey();
  return k ? { [KEY_HEADER]: k } : {};
}
