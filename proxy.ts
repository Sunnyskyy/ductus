import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Egyszerű jelszavas védelem, amíg a Ductus nem nyilvános: a Claude-hívások pénzbe kerülnek.
// Ha a DUCTUS_PASSWORD nincs beállítva (helyi fejlesztés), nincs védelem.
export function proxy(request: NextRequest) {
  const pass = process.env.DUCTUS_PASSWORD;
  if (!pass) return NextResponse.next();
  const auth = request.headers.get("authorization") ?? "";
  const [scheme, encoded] = auth.split(" ");
  if (scheme === "Basic" && encoded) {
    const [, given] = atob(encoded).split(":");
    if (given === pass) return NextResponse.next();
  }
  return new NextResponse("Ductus: belépés szükséges", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Ductus"' },
  });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
