/** Bucle de agente con la API de Mensajes de Anthropic (Claude), con las herramientas del núcleo. No depende de ningún SDK. */
import { toolsJsonSchema } from "./http";
import { ejecutarHerramienta } from "../core/registry";
import { SYSTEM_PROMPT } from "../agent/system-prompt";

export interface OpcionesAnthropic {
  apiKey: string;
  model: string;
  pregunta: string;
  historial?: { role: "user" | "assistant"; content: string }[];
  baseUrl?: string;
  maxPasos?: number;
}
type Bloque = { type: string; text?: string; id?: string; name?: string; input?: unknown };

export async function ejecutarAgenteAnthropic(o: OpcionesAnthropic) {
  const base = (o.baseUrl ?? "https://api.anthropic.com").replace(/\/$/, "");
  const tools = toolsJsonSchema().map((t) => {
    const { $schema, ...schema } = t.inputSchema as Record<string, unknown>; void $schema;
    return { name: t.name, description: t.description, input_schema: schema };
  });
  const mensajes: { role: string; content: unknown }[] = [
    ...(o.historial ?? []).map((m) => ({ role: m.role, content: m.content })),
    { role: "user", content: o.pregunta },
  ];
  const traza: { herramienta: string; args: unknown; resultado: unknown }[] = [];
  const uso = { entrada: 0, salida: 0 };

  for (let paso = 0; paso < (o.maxPasos ?? 5); paso++) {
    const r = await fetch(`${base}/v1/messages`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": o.apiKey, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: o.model, max_tokens: 2048, system: SYSTEM_PROMPT, messages: mensajes, tools }),
    });
    if (!r.ok) throw new Error(`Anthropic respondió ${r.status}: ${(await r.text()).slice(0, 300)}`);
    const j = await r.json();
    uso.entrada += j.usage?.input_tokens ?? 0; uso.salida += j.usage?.output_tokens ?? 0;
    const contenido: Bloque[] = j.content ?? [];
    mensajes.push({ role: "assistant", content: contenido });
    const usos = contenido.filter((b) => b.type === "tool_use");
    if (!usos.length) return { respuesta: contenido.filter((b) => b.type === "text").map((b) => b.text ?? "").join("\n"), traza, uso };

    const resultados: unknown[] = [];
    for (const u of usos) {
      const res = await ejecutarHerramienta(u.name ?? "", u.input);
      traza.push({ herramienta: u.name ?? "", args: u.input, resultado: res });
      resultados.push({ type: "tool_result", tool_use_id: u.id, content: JSON.stringify(res.ok ? res.result : { error: res.error }), ...(res.ok ? {} : { is_error: true }) });
    }
    mensajes.push({ role: "user", content: resultados });
  }
  throw new Error("Se alcanzó el máximo de pasos sin respuesta final");
}
