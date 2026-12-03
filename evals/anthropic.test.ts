import { describe, it, expect, afterAll } from "vitest";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { ejecutarAgenteAnthropic } from "../src/adapters/anthropic-loop";
import { ejecutar, configDesdeEnv } from "../src/adapters/agente";
import { parsearEnv } from "../src/lib/env";
import { HERRAMIENTAS } from "../src/core/registry";

const cerrar: Server[] = [];
afterAll(() => Promise.all(cerrar.map((s) => new Promise((ok) => s.close(ok)))));

describe("Claude por API (Mensajes de Anthropic)", () => {
  it("pide una herramienta, el núcleo la ejecuta y el modelo responde; cuenta tokens", async () => {
    const peticiones: { headers: Record<string, unknown>; body: Record<string, any> }[] = [];
    const falso = createServer(async (req, res) => {
      const ch: Buffer[] = []; for await (const c of req) ch.push(c as Buffer);
      const body = JSON.parse(Buffer.concat(ch).toString()); peticiones.push({ headers: req.headers, body });
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(peticiones.length === 1
        ? { content: [{ type: "tool_use", id: "tu1", name: "validaciones_requeridas", input: { situacion: 4, mas_de_un_anio: true } }], usage: { input_tokens: 100, output_tokens: 20 } }
        : { content: [{ type: "text", text: "Exige validación estática, de montaje, documental y de uso." }], usage: { input_tokens: 150, output_tokens: 30 } }));
    });
    cerrar.push(falso); await new Promise<void>((ok) => falso.listen(0, "127.0.0.1", () => ok()));
    const port = (falso.address() as AddressInfo).port;
    const r = await ejecutarAgenteAnthropic({ apiKey: "clave-falsa", model: "modelo-x", pregunta: "¿Qué validaciones?", baseUrl: `http://127.0.0.1:${port}` });

    expect(peticiones[0].headers["x-api-key"]).toBe("clave-falsa");
    expect(peticiones[0].headers["anthropic-version"]).toBe("2023-06-01");
    expect(peticiones[0].body.tools).toHaveLength(HERRAMIENTAS.length);
    expect(peticiones[0].body.tools[0].input_schema.$schema).toBeUndefined();
    const resultado = peticiones[1].body.messages.at(-1).content[0];
    expect(resultado.type).toBe("tool_result"); expect(resultado.tool_use_id).toBe("tu1");
    expect(JSON.parse(resultado.content).validaciones).toContain("estatica");
    expect(r.respuesta).toContain("validación estática");
    expect(r.traza.map((t) => t.herramienta)).toEqual(["validaciones_requeridas"]);
    expect(r.uso).toEqual({ entrada: 250, salida: 50 });
  });
  it("sin clave falla con un mensaje claro y no llama a ninguna API", async () => {
    await expect(ejecutar({ proveedor: "anthropic", model: "x", pregunta: "hola" })).rejects.toThrow(/ANTHROPIC_API_KEY/);
  });
  it("la configuración sale del entorno y rechaza proveedores desconocidos", () => {
    expect(configDesdeEnv({ MODEL_PROVIDER: "anthropic", ANTHROPIC_API_KEY: "k" })).toMatchObject({ proveedor: "anthropic", apiKey: "k" });
    expect(configDesdeEnv({ MODEL_PROVIDER: "openai", MODEL_NAME: "m" }).baseUrl).toContain("11434");
    expect(() => configDesdeEnv({ MODEL_PROVIDER: "otro" })).toThrow(/desconocido/);
  });
  it("el lector de .env ignora comentarios y valores vacíos y quita comillas", () => {
    expect(parsearEnv('# c\nA=1\nB="dos"\nC=\n  D = x \n')).toEqual({ A: "1", B: "dos", D: "x" });
  });
});
