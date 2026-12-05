import { NextResponse } from "next/server";
import { cargarCatalogo } from "../../../lib/rules";
import { cargarEnv } from "../../../lib/env";
import { configDesdeEnv } from "../../../adapters/agente";
import { HERRAMIENTAS } from "../../../core/registry";

export const dynamic = "force-dynamic";

async function consultarOllama(baseUrl: string): Promise<{ disponible: boolean; modelos: string[] }> {
  try {
    const origen = baseUrl.replace(/\/v1\/?$/, "").replace(/\/$/, "");
    const res = await fetch(`${origen}/api/tags`, { signal: AbortSignal.timeout(1200) });
    if (!res.ok) return { disponible: false, modelos: [] };
    const data = (await res.json()) as { models?: { name?: string }[] };
    return {
      disponible: true,
      modelos: (data.models ?? []).map((m) => m.name).filter((n): n is string => Boolean(n)),
    };
  } catch {
    return { disponible: false, modelos: [] };
  }
}

export async function GET() {
  cargarEnv();
  const catalogo = cargarCatalogo();
  const contar = (estado: string) => catalogo.reglas.filter((r) => r.estado === estado).length;

  let modelo = {
    proveedor: "anthropic" as "anthropic" | "openai",
    model: "claude-sonnet-5-5",
    baseUrl: process.env.MODEL_BASE_URL ?? "http://127.0.0.1:11434/v1",
    clavePresente: false,
    error: undefined as string | undefined,
  };

  try {
    const cfg = configDesdeEnv();
    modelo = {
      proveedor: cfg.proveedor ?? "anthropic",
      model: cfg.model,
      baseUrl: cfg.baseUrl ?? process.env.MODEL_BASE_URL ?? "http://127.0.0.1:11434/v1",
      clavePresente: cfg.proveedor === "anthropic" ? Boolean(cfg.apiKey) : Boolean(cfg.apiKey || cfg.model),
      error: undefined,
    };
  } catch (e) {
    modelo.error = e instanceof Error ? e.message : String(e);
  }

  const ollamaUrl = process.env.MODEL_BASE_URL ?? "http://127.0.0.1:11434/v1";
  const ollama = await consultarOllama(ollamaUrl);

  return NextResponse.json({
    catalogo: {
      version: catalogo.version,
      total: catalogo.reglas.length,
      verificadas: contar("verificada"),
      sin_verificar: contar("sin_verificar"),
      en_revision: contar("en_revision"),
      obsoletas: contar("obsoleta"),
    },
    modelo: {
      ...modelo,
      baseUrl: modelo.proveedor === "openai" ? modelo.baseUrl : ollamaUrl,
    },
    ollama,
    herramientas: HERRAMIENTAS.map((h) => ({ name: h.name, description: h.description })),
  });
}
