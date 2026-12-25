/** Punto único para ejecutar el agente: Claude, OpenAI Responses API oficial o APIs compatibles (Ollama/LM Studio...). */
import { ejecutarAgente as ejecutarOpenAICompatible, type MensajeHistorial } from "./openai-loop";
import { ejecutarAgenteResponses } from "./openai-responses";
import { ejecutarAgenteAnthropic } from "./anthropic-loop";

export type Proveedor = "openai" | "anthropic";
export interface ConfigModelo { proveedor?: Proveedor; baseUrl?: string; model: string; apiKey?: string }
export interface OpcionesEjecutar extends ConfigModelo { pregunta: string; historial?: MensajeHistorial[]; maxPasos?: number }
export interface ResultadoEjecucion {
  respuesta: string;
  traza: { herramienta: string; args: unknown; resultado: unknown }[];
  uso?: { entrada: number; salida: number };
}

export async function ejecutar(o: OpcionesEjecutar): Promise<ResultadoEjecucion> {
  if ((o.proveedor ?? "openai") === "anthropic") {
    if (!o.apiKey) throw new Error("Falta ANTHROPIC_API_KEY (configúrala en el entorno del servidor; no la subas al repositorio).");
    return ejecutarAgenteAnthropic({ apiKey: o.apiKey, model: o.model, pregunta: o.pregunta, historial: o.historial, baseUrl: o.baseUrl, maxPasos: o.maxPasos });
  }

  const baseUrl = o.baseUrl ?? "http://127.0.0.1:11434/v1";
  let host = "";
  try { host = new URL(baseUrl).hostname.toLowerCase(); } catch { throw new Error("MODEL_BASE_URL no es una URL válida."); }

  // OpenAI oficial requiere Responses API; Ollama y servidores compatibles conservan Chat Completions.
  if (host === "api.openai.com") {
    return ejecutarAgenteResponses({
      baseUrl, model: o.model, apiKey: o.apiKey, pregunta: o.pregunta,
      historial: o.historial, maxPasos: o.maxPasos,
      maxOutputTokens: Number(process.env.GSA_OPENAI_MAX_OUTPUT_TOKENS) || 1800,
    });
  }

  return ejecutarOpenAICompatible({ baseUrl, model: o.model, apiKey: o.apiKey, pregunta: o.pregunta, historial: o.historial, maxPasos: o.maxPasos });
}

export function configDesdeEnv(env: Record<string, string | undefined> = process.env): Required<Pick<ConfigModelo, "proveedor" | "model">> & ConfigModelo {
  const p = (env.MODEL_PROVIDER ?? "anthropic").toLowerCase();
  if (p === "anthropic") return { proveedor: "anthropic", model: env.MODEL_NAME || env.ANTHROPIC_MODEL || "claude-sonnet-5-5", apiKey: env.ANTHROPIC_API_KEY, baseUrl: env.ANTHROPIC_BASE_URL };
  if (p === "openai") return { proveedor: "openai", baseUrl: env.MODEL_BASE_URL ?? "http://127.0.0.1:11434/v1", model: env.MODEL_NAME ?? "", apiKey: env.MODEL_API_KEY };
  throw new Error(`MODEL_PROVIDER desconocido: '${p}' (usa anthropic u openai)`);
}
