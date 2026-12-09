import { NextResponse } from "next/server";
import { cargarEnv } from "../../../lib/env";
import { configDesdeEnv, ejecutar, type ConfigModelo } from "../../../adapters/agente";
import { assertFreeOnlyConfig } from "../../../lib/ai-policy";
import type { MensajeHistorial } from "../../../adapters/openai-loop";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

interface MensajeEntrada {
  role: "user" | "assistant";
  content?: string;
  parts?: { type?: string; text?: string }[];
}

interface BodyChat {
  pregunta?: string;
  messages?: MensajeEntrada[];
  config?: { model?: string };
}

function textoDeMensaje(m: MensajeEntrada): string {
  if (typeof m.content === "string" && m.content.trim()) return m.content;
  if (Array.isArray(m.parts)) {
    return m.parts.filter((p) => p.type === "text" && typeof p.text === "string").map((p) => p.text!).join("");
  }
  return "";
}

export async function POST(req: Request) {
  cargarEnv();
  let body: BodyChat;
  try {
    body = (await req.json()) as BodyChat;
  } catch {
    return NextResponse.json({ ok: false, error: "Cuerpo JSON inválido." }, { status: 400 });
  }

  const historialCompleto: MensajeHistorial[] = (body.messages ?? [])
    .map((m) => ({ role: m.role, content: textoDeMensaje(m) }))
    .filter((m) => m.content.trim().length > 0);

  let pregunta = body.pregunta?.trim() ?? "";
  let historial = historialCompleto;
  if (!pregunta && historialCompleto.length > 0) {
    const ultimo = historialCompleto[historialCompleto.length - 1];
    if (ultimo.role === "user") {
      pregunta = ultimo.content;
      historial = historialCompleto.slice(0, -1);
    }
  }
  if (!pregunta) {
    return NextResponse.json({ ok: false, error: "Escribe una consulta antes de enviar." }, { status: 400 });
  }

  let cfg: ConfigModelo;
  try {
    const base = configDesdeEnv();
    const model = typeof body.config?.model === "string" ? body.config.model.trim() : "";
    if (model.length > 128 || /[\r\n]/.test(model)) {
      return NextResponse.json({ ok: false, error: "Identificador de modelo no válido." }, { status: 400 });
    }
    cfg = assertFreeOnlyConfig({ ...base, model: model || base.model });
  } catch (e) {
    const mensaje = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ ok: false, error: mensaje }, { status: 403 });
  }

  try {
    const resultado = await ejecutar({ ...cfg, pregunta, historial });
    return NextResponse.json({
      ok: true,
      respuesta: resultado.respuesta,
      traza: resultado.traza,
      uso: resultado.uso,
      proveedor: cfg.proveedor,
      model: cfg.model,
    });
  } catch {
    // No devolver mensajes internos del proveedor, rutas ni configuración al cliente.
    return NextResponse.json({ ok: false, error: "No se pudo completar la consulta al modelo local." }, { status: 502 });
  }
}
