import { toolsJsonSchema } from "./http";
import { ejecutarHerramienta } from "../core/registry";
import { SYSTEM_PROMPT } from "../agent/system-prompt";
import type { MensajeHistorial } from "./openai-loop";

type ItemEntrada =
  | { role: "user" | "assistant"; content: string }
  | { type: "function_call"; call_id: string; name: string; arguments: string }
  | { type: "function_call_output"; call_id: string; output: string };

export interface OpcionesResponses {
  baseUrl: string;
  model: string;
  apiKey?: string;
  pregunta: string;
  historial?: MensajeHistorial[];
  maxPasos?: number;
  maxOutputTokens?: number;
}

function extraerTexto(response: any): string {
  if (typeof response.output_text === "string" && response.output_text.trim()) return response.output_text;
  const partes: string[] = [];
  for (const item of response.output ?? []) {
    if (item.type !== "message" || !Array.isArray(item.content)) continue;
    for (const content of item.content) {
      if ((content.type === "output_text" || content.type === "text") && typeof content.text === "string") partes.push(content.text);
    }
  }
  return partes.join("\n").trim();
}

function limitarSalida(value: unknown, max = 16000): string {
  const serialized = JSON.stringify(value);
  return serialized.length > max ? serialized.slice(0, max) + "… [resultado truncado]" : serialized;
}

/** Adaptador oficial para OpenAI Responses API. Mantiene el registro determinista de herramientas de GSA. */
export async function ejecutarAgenteResponses(o: OpcionesResponses) {
  if (!o.apiKey) throw new Error("Falta MODEL_API_KEY: configura una clave de proyecto OpenAI en el entorno del servidor.");
  const endpoint = `${o.baseUrl.replace(/\/$/, "")}/responses`;
  const input: ItemEntrada[] = [
    ...(o.historial ?? []).map((m) => ({ role: m.role, content: m.content } as const)),
    { role: "user", content: o.pregunta },
  ];
  const traza: { herramienta: string; args: unknown; resultado: unknown }[] = [];
  const uso = { entrada: 0, salida: 0 };
  const maxPasos = Math.min(6, Math.max(1, o.maxPasos ?? 4));
  const maxOutputTokens = Math.min(4000, Math.max(256, o.maxOutputTokens ?? 1800));

  for (let paso = 0; paso < maxPasos; paso++) {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${o.apiKey}` },
      body: JSON.stringify({
        model: o.model,
        instructions: SYSTEM_PROMPT,
        input,
        tools: toolsJsonSchema().map((t) => ({
          type: "function",
          name: t.name,
          description: t.description,
          parameters: t.inputSchema,
          strict: false,
        })),
        tool_choice: "auto",
        parallel_tool_calls: false,
        max_output_tokens: maxOutputTokens,
        reasoning: { effort: "low" },
        store: false,
      }),
    });

    if (!response.ok) {
      const detail = (await response.text()).slice(0, 500);
      throw new Error(`OpenAI Responses API respondió ${response.status}: ${detail}`);
    }

    const data = await response.json();
    uso.entrada += data.usage?.input_tokens ?? 0;
    uso.salida += data.usage?.output_tokens ?? 0;

    const llamadas = (data.output ?? []).filter((item: any) => item.type === "function_call");
    if (llamadas.length === 0) {
      const respuesta = extraerTexto(data);
      if (!respuesta) throw new Error("OpenAI devolvió una respuesta sin texto ni llamadas a herramientas.");
      return { respuesta, traza, uso, responseId: data.id };
    }

    for (const call of llamadas) {
      input.push({
        type: "function_call",
        call_id: call.call_id,
        name: call.name,
        arguments: call.arguments ?? "{}",
      });
      let args: unknown = {};
      try {
        args = JSON.parse(call.arguments || "{}");
      } catch {
        const error = { error: "El modelo devolvió argumentos JSON inválidos." };
        traza.push({ herramienta: call.name, args: call.arguments, resultado: error });
        input.push({ type: "function_call_output", call_id: call.call_id, output: JSON.stringify(error) });
        continue;
      }
      const result = await ejecutarHerramienta(call.name, args);
      traza.push({ herramienta: call.name, args, resultado: result });
      input.push({
        type: "function_call_output",
        call_id: call.call_id,
        output: limitarSalida(result.ok ? result.result : { error: result.error }),
      });
    }
  }

  throw new Error(`El agente alcanzó el máximo de ${maxPasos} ciclos de herramientas sin respuesta final.`);
}
