/** Punto único para ejecutar el agente con el modelo elegido: Claude por API (anthropic) o cualquier API compatible con OpenAI. */
import { ejecutarAgente as ejecutarOpenAI, type MensajeHistorial } from "./openai-loop";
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
    if (!o.apiKey) throw new Error("Falta ANTHROPIC_API_KEY (ponla en el archivo .env, que no se sube al repositorio).");
    return ejecutarAgenteAnthropic({ apiKey: o.apiKey, model: o.model, pregunta: o.pregunta, historial: o.historial, baseUrl: o.baseUrl, maxPasos: o.maxPasos });
  }
  return ejecutarOpenAI({ baseUrl: o.baseUrl ?? "http://127.0.0.1:11434/v1", model: o.model, apiKey: o.apiKey, pregunta: o.pregunta, historial: o.historial, maxPasos: o.maxPasos });
}

export function configDesdeEnv(env: Record<string, string | undefined> = process.env): Required<Pick<ConfigModelo, "proveedor" | "model">> & ConfigModelo {
  const p = (env.MODEL_PROVIDER ?? "anthropic").toLowerCase();
  if (p === "anthropic") return { proveedor: "anthropic", model: env.MODEL_NAME || env.ANTHROPIC_MODEL || "claude-sonnet-5-5", apiKey: env.ANTHROPIC_API_KEY, baseUrl: env.ANTHROPIC_BASE_URL };
  if (p === "openai") return { proveedor: "openai", baseUrl: env.MODEL_BASE_URL ?? "http://127.0.0.1:11434/v1", model: env.MODEL_NAME ?? "", apiKey: env.MODEL_API_KEY };
  throw new Error(`MODEL_PROVIDER desconocido: '${p}' (usa anthropic u openai)`);
}
