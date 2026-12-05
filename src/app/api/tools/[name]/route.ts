import { NextResponse } from "next/server";
import { ejecutarHerramienta } from "../../../../core/registry";

export const dynamic = "force-dynamic";

export async function POST(req: Request, context: { params: Promise<{ name: string }> }) {
  const { name } = await context.params;
  let args: unknown = {};
  try {
    const raw = await req.text();
    args = raw.trim() ? JSON.parse(raw) : {};
  } catch {
    return NextResponse.json({ ok: false, error: "JSON inválido en el cuerpo de la petición" }, { status: 400 });
  }
  const r = await ejecutarHerramienta(name, args);
  return NextResponse.json(r, { status: r.ok ? 200 : 400 });
}
