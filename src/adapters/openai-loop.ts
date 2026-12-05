import { toolsOpenAI } from "./http";
import { ejecutarHerramienta } from "../core/registry";
import { SYSTEM_PROMPT } from "../agent/system-prompt";

type Msg = { role: string; content?: string | null; tool_calls?: { id: string; function: { name: string; arguments: string } }[]; tool_call_id?: string };

export type MensajeHistorial = { role: "user" | "assistant"; content: string };

export interface OpcionesAgente {
  baseUrl: string;      // p.ej. http://127.0.0.1:11434/v1 (Ollama) o https://api.openai.com/v1
  model: string;
  apiKey?: string;
  pregunta: string;
  historial?: MensajeHistorial[];
  maxPasos?: number;
}

export async function ejecutarAgente(o: OpcionesAgente) {
  const mensajes: Msg[] = [
    { role: "system", content: SYSTEM_PROMPT },
    ...(o.historial ?? []).map((m) => ({ role: m.role, content: m.content })),
    { role: "user", content: o.pregunta },
  ];
  const traza: { herramienta: string; args: unknown; resultado: unknown }[] = [];
  const uso = { entrada: 0, salida: 0 };
  const endpoint = `${o.baseUrl.replace(/\/$/, "")}/chat/completions`;
  const headers: Record<string, string> = {
    "content-type": "application/json",
    ...(o.apiKey ? { authorization: `Bearer ${o.apiKey}` } : {}),
  };
  let reasoningNone = false;

  for (let paso = 0; paso < (o.maxPasos ?? 5); paso++) {
    const hacerPeticion = () =>
      fetch(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: o.model,
          messages: mensajes,
          tools: toolsOpenAI(),
          temperature: 0,
          ...(reasoningNone ? { reasoning_effort: "none" } : {}),
        }),
      });

    let r = await hacerPeticion();
    if (!r.ok && r.status === 400 && !reasoningNone) {
      const textoErr = await r.text();
      if (/reasoning_effort/i.test(textoErr)) {
        reasoningNone = true;
        r = await hacerPeticion();
      } else {
        throw new Error(`El modelo respondió 400: ${textoErr.slice(0, 300)}`);
      }
    }
    if (!r.ok) throw new Error(`El modelo respondió ${r.status}: ${(await r.text()).slice(0, 300)}`);
    const j = await r.json();
    uso.entrada += j.usage?.prompt_tokens ?? 0; uso.salida += j.usage?.completion_tokens ?? 0;
    const msg = j.choices?.[0]?.message as Msg | undefined;
    if (!msg) throw new Error("Respuesta del modelo sin 'message'");
    mensajes.push(msg);
    if (!msg.tool_calls?.length) return { respuesta: msg.content ?? "", traza, uso };
    for (const call of msg.tool_calls) {
      let args: unknown = {};
      try { args = JSON.parse(call.function.arguments || "{}"); } catch { /* se devolverá como error de validación */ }
      const res = await ejecutarHerramienta(call.function.name, args);
      traza.push({ herramienta: call.function.name, args, resultado: res });
      mensajes.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(res.ok ? res.result : { error: res.error }) });
    }
  }
  throw new Error("Se alcanzó el máximo de pasos sin respuesta final");
}
