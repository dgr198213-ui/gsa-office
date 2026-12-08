import { NextRequest, NextResponse } from "next/server";

function igualConstante(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

function noAutorizado(status = 401) {
  return new NextResponse(status === 401 ? "Autenticación requerida" : "Servicio no configurado", {
    status,
    headers: status === 401
      ? { "WWW-Authenticate": 'Basic realm="GSA Office", charset="UTF-8"', "Cache-Control": "no-store" }
      : { "Cache-Control": "no-store" },
  });
}

export function middleware(req: NextRequest) {
  if (process.env.NODE_ENV !== "production") return NextResponse.next();
  const expected = process.env.GSA_WEB_TOKEN;
  if (!expected || expected.length < 24) return noAutorizado(503);

  const forwardedProto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const secure = req.nextUrl.protocol === "https:" || forwardedProto === "https";
  const localHost = ["localhost", "127.0.0.1", "[::1]", "::1"].includes(req.nextUrl.hostname);
  if (!secure && !localHost) {
    return new NextResponse("Se requiere HTTPS para acceder a GSA Office.", { status: 426, headers: { "Cache-Control": "no-store" } });
  }

  const header = req.headers.get("authorization") ?? "";
  const match = /^Basic\s+([A-Za-z0-9+/=]+)$/i.exec(header);
  if (!match) return noAutorizado();
  let decoded = "";
  try { decoded = atob(match[1]); } catch { return noAutorizado(); }
  const separator = decoded.indexOf(":");
  if (separator < 1) return noAutorizado();
  const username = decoded.slice(0, separator);
  const password = decoded.slice(separator + 1);
  if (username !== "gsa" || !igualConstante(password, expected)) return noAutorizado();

  if (req.method !== "GET" && req.method !== "HEAD") {
    const origin = req.headers.get("origin");
    if (origin) {
      try {
        if (new URL(origin).origin !== req.nextUrl.origin) {
          return new NextResponse("Origen no permitido", { status: 403, headers: { "Cache-Control": "no-store" } });
        }
      } catch { return new NextResponse("Origen no válido", { status: 403 }); }
    }
    if (req.headers.get("sec-fetch-site") === "cross-site") {
      return new NextResponse("Origen no permitido", { status: 403 });
    }
  }
  const response = NextResponse.next();
  response.headers.set("Cache-Control", "no-store");
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt|.*\\..*).*)"],
};
