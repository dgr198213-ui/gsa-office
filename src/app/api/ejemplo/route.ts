import { NextResponse } from "next/server";
import { readFileSync } from "node:fs";
import { join } from "node:path";

export const dynamic = "force-dynamic";

export async function GET() {
  const contenido = JSON.parse(readFileSync(join(process.cwd(), "planos", "instalacion_ejemplo.json"), "utf8"));
  return NextResponse.json(contenido);
}
