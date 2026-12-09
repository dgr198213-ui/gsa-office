import { describe, it, expect, afterAll } from "vitest";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { ejecutarAgente } from "../src/adapters/openai-loop";
import { POST as chatPost } from "../src/app/api/chat/route";
import { POST as toolPost } from "../src/app/api/tools/[name]/route";

const cerrar: Server[] = [];
afterAll(() => Promise.all(cerrar.map((s) => new Promise((ok) => s.close(ok)))));

describe("API web y chat local", () => {
  it("pasa el historial previo al modelo compatible con OpenAI", async () => {
    let mensajesRecibidos: { role: string; content?: string }[] = [];
    const srv = createServer(async (req, res) => {
      const ch: Buffer[] = [];
      for await (const c of req) ch.push(c as Buffer);
      mensajesRecibidos = JSON.parse(Buffer.concat(ch).toString()).messages;
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ choices: [{ message: { role: "assistant", content: "Entendido." } }] }));
    });
    cerrar.push(srv);
    await new Promise<void>((ok) => srv.listen(0, "127.0.0.1", () => ok()));
    const port = (srv.address() as AddressInfo).port;
    const r = await ejecutarAgente({
      baseUrl: `http://127.0.0.1:${port}/v1`, model: "local",
      historial: [{ role: "user", content: "Turno 1" }, { role: "assistant", content: "Respuesta 1" }],
      pregunta: "Turno 2",
    });
    expect(r.respuesta).toBe("Entendido.");
    expect(mensajesRecibidos.map((m) => `${m.role}:${m.content}`)).toEqual([
      expect.stringContaining("system:"), "user:Turno 1", "assistant:Respuesta 1", "user:Turno 2",
    ]);
  });

  it("/api/tools/[name] ejecuta herramientas deterministas y valida errores", async () => {
    const okRes = await toolPost(new Request("http://localhost/api/tools/clasificar_deformacion", {
      method: "POST", body: JSON.stringify({ elemento: "puntal", direccion: "vano", desviacion_mm: 6 }),
    }), { params: Promise.resolve({ name: "clasificar_deformacion" }) });
    expect(okRes.status).toBe(200);
    const okJson = await okRes.json();
    expect(okJson.ok).toBe(true);
    expect(okJson.result.nivel).toBe("ambar");

    const badRes = await toolPost(new Request("http://localhost/api/tools/validaciones_requeridas", {
      method: "POST", body: JSON.stringify({ situacion: 99, mas_de_un_anio: false }),
    }), { params: Promise.resolve({ name: "validaciones_requeridas" }) });
    expect(badRes.status).toBe(400);
    expect((await badRes.json()).ok).toBe(false);
  });

  it("/api/chat bloquea proveedores cloud y solo llama al endpoint local configurado en servidor", async () => {
    const keys = ["AI_SPEND_MODE", "MODEL_PROVIDER", "MODEL_BASE_URL", "MODEL_NAME", "MODEL_API_KEY", "ANTHROPIC_API_KEY"] as const;
    const before = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
    try {
      process.env.AI_SPEND_MODE = "FREE_ONLY";
      process.env.MODEL_PROVIDER = "anthropic";
      process.env.ANTHROPIC_API_KEY = "";

      const bloqueado = await chatPost(new Request("http://localhost/api/chat", {
        method: "POST",
        body: JSON.stringify({ pregunta: "Hola", config: { proveedor: "anthropic", model: "claude-sonnet-5-5", apiKey: "client-secret" } }),
      }));
      expect(bloqueado.status).toBe(403);
      const errJson = await bloqueado.json();
      expect(errJson.ok).toBe(false);
      expect(errJson.error).toContain("FREE_ONLY");

      let authorizationHeader: string | undefined;
      const srv = createServer(async (req, res) => {
        authorizationHeader = req.headers.authorization;
        const ch: Buffer[] = [];
        for await (const c of req) ch.push(c as Buffer);
        const body = JSON.parse(Buffer.concat(ch).toString());
        res.writeHead(200, { "content-type": "application/json" });
        if (!body.messages.some((m: { role: string }) => m.role === "tool")) {
          res.end(JSON.stringify({ choices: [{ message: { role: "assistant", content: null, tool_calls: [{
            id: "call_1", function: { name: "clasificar_deformacion", arguments: JSON.stringify({ elemento: "puntal", direccion: "vano", desviacion_mm: 6 }) },
          }] } }] }));
        } else {
          res.end(JSON.stringify({ choices: [{ message: { role: "assistant", content: "Clasificación: ÁMBAR." } }] }));
        }
      });
      cerrar.push(srv);
      await new Promise<void>((ok) => srv.listen(0, "127.0.0.1", () => ok()));
      const port = (srv.address() as AddressInfo).port;

      process.env.MODEL_PROVIDER = "openai";
      process.env.MODEL_BASE_URL = `http://127.0.0.1:${port}/v1`;
      process.env.MODEL_NAME = "test-model";
      delete process.env.MODEL_API_KEY;

      const okRes = await chatPost(new Request("http://localhost/api/chat", {
        method: "POST",
        body: JSON.stringify({
          pregunta: "Puntal 6 mm vano",
          config: { model: "test-model", baseUrl: "https://attacker.example/v1", apiKey: "client-secret" },
        }),
      }));
      expect(okRes.status).toBe(200);
      const okData = await okRes.json();
      expect(okData.ok).toBe(true);
      expect(okData.respuesta).toContain("ÁMBAR");
      expect(okData.traza).toHaveLength(1);
      expect(authorizationHeader).toBeUndefined();
    } finally {
      for (const key of keys) {
        const value = before[key];
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });
});
