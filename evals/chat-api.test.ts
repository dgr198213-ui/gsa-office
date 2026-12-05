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
      baseUrl: `http://127.0.0.1:${port}/v1`,
      model: "local",
      historial: [
        { role: "user", content: "Turno 1" },
        { role: "assistant", content: "Respuesta 1" },
      ],
      pregunta: "Turno 2",
    });

    expect(r.respuesta).toBe("Entendido.");
    expect(mensajesRecibidos.map((m) => `${m.role}:${m.content}`)).toEqual([
      expect.stringContaining("system:"),
      "user:Turno 1",
      "assistant:Respuesta 1",
      "user:Turno 2",
    ]);
  });

  it("/api/tools/[name] ejecuta herramientas deterministas y valida errores", async () => {
    const okRes = await toolPost(
      new Request("http://localhost/api/tools/clasificar_deformacion", {
        method: "POST",
        body: JSON.stringify({ elemento: "puntal", direccion: "vano", desviacion_mm: 6 }),
      }),
      { params: Promise.resolve({ name: "clasificar_deformacion" }) },
    );
    expect(okRes.status).toBe(200);
    const okJson = await okRes.json();
    expect(okJson.ok).toBe(true);
    expect(okJson.result.nivel).toBe("ambar");

    const badRes = await toolPost(
      new Request("http://localhost/api/tools/validaciones_requeridas", {
        method: "POST",
        body: JSON.stringify({ situacion: 99, mas_de_un_anio: false }),
      }),
      { params: Promise.resolve({ name: "validaciones_requeridas" }) },
    );
    expect(badRes.status).toBe(400);
    expect((await badRes.json()).ok).toBe(false);
  });

  it("/api/chat responde con error claro si falta clave y funciona con servidor OpenAI simulado", async () => {
    const sinClave = await chatPost(
      new Request("http://localhost/api/chat", {
        method: "POST",
        body: JSON.stringify({
          pregunta: "Hola",
          config: { proveedor: "anthropic", model: "claude-sonnet-5-5" },
        }),
      }),
    );
    expect(sinClave.status).toBe(400);
    const errJson = await sinClave.json();
    expect(errJson.ok).toBe(false);
    expect(errJson.error).toContain("ANTHROPIC_API_KEY");

    const srv = createServer(async (req, res) => {
      const ch: Buffer[] = [];
      for await (const c of req) ch.push(c as Buffer);
      const body = JSON.parse(Buffer.concat(ch).toString());
      res.writeHead(200, { "content-type": "application/json" });
      if (!body.messages.some((m: { role: string }) => m.role === "tool")) {
        res.end(
          JSON.stringify({
            choices: [
              {
                message: {
                  role: "assistant",
                  content: null,
                  tool_calls: [
                    {
                      id: "call_1",
                      function: {
                        name: "clasificar_deformacion",
                        arguments: JSON.stringify({ elemento: "puntal", direccion: "vano", desviacion_mm: 6 }),
                      },
                    },
                  ],
                },
              },
            ],
          }),
        );
      } else {
        res.end(JSON.stringify({ choices: [{ message: { role: "assistant", content: "Clasificación: ÁMBAR." } }] }));
      }
    });
    cerrar.push(srv);
    await new Promise<void>((ok) => srv.listen(0, "127.0.0.1", () => ok()));
    const port = (srv.address() as AddressInfo).port;

    const okRes = await chatPost(
      new Request("http://localhost/api/chat", {
        method: "POST",
        body: JSON.stringify({
          pregunta: "Puntal 6 mm vano",
          config: { proveedor: "openai", baseUrl: `http://127.0.0.1:${port}/v1`, model: "test-model" },
        }),
      }),
    );
    expect(okRes.status).toBe(200);
    const okData = await okRes.json();
    expect(okData.ok).toBe(true);
    expect(okData.respuesta).toContain("ÁMBAR");
    expect(okData.traza).toHaveLength(1);
  });
});
