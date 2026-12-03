import { createServer, type Server } from "node:http";
import { zodToJsonSchema } from "zod-to-json-schema";
import { HERRAMIENTAS, ejecutarHerramienta } from "../core/registry";

export const toolsJsonSchema = () =>
  HERRAMIENTAS.map((h) => ({
    name: h.name,
    description: h.description,
    inputSchema: zodToJsonSchema(h.inputSchema, { target: "jsonSchema7", $refStrategy: "none" }),
  }));

/** Formato "tools" de las APIs compatibles con OpenAI (OpenAI, Ollama, llama.cpp server, LM Studio, vLLM...). */
export const toolsOpenAI = () =>
  toolsJsonSchema().map((t) => ({ type: "function" as const, function: { name: t.name, description: t.description, parameters: t.inputSchema } }));

export function crearServidorHttp(opts: { token?: string } = {}): Server {
  const token = opts.token ?? process.env.GSA_API_TOKEN;
  return createServer(async (req, res) => {
    const json = (code: number, body: unknown) => { res.writeHead(code, { "content-type": "application/json; charset=utf-8" }); res.end(JSON.stringify(body)); };
    if (token && req.headers.authorization !== `Bearer ${token}`) return json(401, { error: "No autorizado" });
    const url = new URL(req.url ?? "/", "http://localhost");
    try {
      if (req.method === "GET" && url.pathname === "/health") return json(200, { ok: true, herramientas: HERRAMIENTAS.length });
      if (req.method === "GET" && url.pathname === "/tools") return json(200, toolsJsonSchema());
      if (req.method === "GET" && url.pathname === "/openai/tools") return json(200, toolsOpenAI());
      const m = req.method === "POST" && /^\/tools\/([a-z_]+)$/.exec(url.pathname);
      if (m) {
        const chunks: Buffer[] = []; let n = 0;
        for await (const c of req) { n += (c as Buffer).length; if (n > 1_000_000) return json(413, { error: "Cuerpo demasiado grande" }); chunks.push(c as Buffer); }
        let args: unknown = {};
        try { args = chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {}; } catch { return json(400, { error: "JSON inválido" }); }
        const r = await ejecutarHerramienta(m[1], args);
        return json(r.ok ? 200 : 400, r);
      }
      return json(404, { error: "No encontrado" });
    } catch (e) { return json(500, { error: e instanceof Error ? e.message : String(e) }); }
  });
}
