import { NextResponse } from "next/server";
import { cargarCatalogo } from "../../../lib/rules";
import { cargarEnv } from "../../../lib/env";
import { configDesdeEnv } from "../../../adapters/agente";
import { HERRAMIENTAS } from "../../../core/registry";
import { assertFreeOnlyConfig } from "../../../lib/ai-policy";

export const dynamic = "force-dynamic";

async function consultarOllama(): Promise<{ disponible: boolean; modelos: string[] }> {
  try {
    const res = await fetch("http://127.0.0.1:11434/api/tags", { signal: AbortSignal.timeout(1200) });
    if (!res.ok) return { disponible: false, modelos: [] };
    const data = (await res.json()) as { models?: { name?: string }[] };
    return {
      disponible: true,
      modelos: (data.models ?? []).map((m) => m.name).filter((n): n is string => Boolean(n))
        .sort((a, b) => Number(a.endsWith(":cloud")) - Number(b.endsWith(":cloud"))),
    };
  } catch { return { disponible: false, modelos: [] }; }
}

export async function GET() {
  cargarEnv();
  const catalogo = cargarCatalogo();
  const contar = (estado: string) => catalogo.reglas.filter((r) => r.estado === estado).length;
  let modelo = {
    proveedor: "anthropic" as "anthropic" | "openai",
    model: "claude-sonnet-5-5",
    baseUrl: "",
    clavePresente: false,
    error: undefined as string | undefined,
  };
  try {
    const cfg = assertFreeOnlyConfig(configDesdeEnv());
    modelo = {
      proveedor: cfg.proveedor ?? "anthropic",
      model: cfg.model,
      baseUrl: cfg.baseUrl ?? "",
      clavePresente: true,
      error: undefined,
    };
  } catch (e) {
    modelo.error = e instanceof Error ? e.message : "Configuración del modelo bloqueada.";
  }
  const ollama = await consultarOllama();
  return NextResponse.json({
    catalogo: {
      version: catalogo.version,
      total: catalogo.reglas.length,
      verificadas: contar("verificada"),
      sin_verificar: contar("sin_verificar"),
      en_revision: contar("en_revision"),
      obsoletas: contar("obsoleta"),
    },
    modelo,
    ollama,
    herramientas: HERRAMIENTAS.map((h) => ({ name: h.name, description: h.description })),
    politica: { modo: "FREE_ONLY", costeMaximoEUR: 0 },
  }, { headers: { "Cache-Control": "no-store" } });
}
