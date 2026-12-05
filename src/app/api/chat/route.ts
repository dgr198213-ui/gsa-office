import { NextResponse } from "next/server";
import { cargarEnv } from "../../../lib/env";
import { configDesdeEnv, ejecutar, type ConfigModelo, type Proveedor } from "../../../adapters/agente";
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
  config?: {
    proveedor?: Proveedor;
    baseUrl?: string;
    model?: string;
    apiKey?: string;
  };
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
    const o = body.config;
    const proveedor = o?.proveedor ?? base.proveedor;
    cfg = {
      proveedor,
      model: o?.model?.trim() || base.model,
      baseUrl: o?.baseUrl?.trim() || (proveedor === "openai" ? base.baseUrl || "http://127.0.0.1:11434/v1" : base.baseUrl),
      apiKey: o?.apiKey?.trim() || (proveedor === base.proveedor ? base.apiKey : undefined),
    };
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 400 });
  }

  if (cfg.proveedor === "openai" && !cfg.model) {
    return NextResponse.json(
      { ok: false, error: "Falta MODEL_NAME para el proveedor compatible con OpenAI (ej. un modelo local en Ollama)." },
      { status: 400 },
    );
  }

  try {
    const resultado = await ejecutar({
      ...cfg,
      pregunta,
      historial,
    });
    return NextResponse.json({
      ok: true,
      respuesta: resultado.respuesta,
      traza: resultado.traza,
      uso: resultado.uso,
      proveedor: cfg.proveedor,
      model: cfg.model,
    });
  } catch (e) {
    const mensaje = e instanceof Error ? e.message : String(e);
    const esFaltaClave = /ANTHROPIC_API_KEY|Falta/i.test(mensaje);
    return NextResponse.json(
      { ok: false, error: mensaje, proveedor: cfg.proveedor, model: cfg.model },
      { status: esFaltaClave ? 400 : 502 },
    );
  }
}
