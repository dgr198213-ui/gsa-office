import { describe, it, expect, afterAll } from "vitest";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { CASOS } from "../src/eval/casos";
import { evaluarModelo } from "../src/eval/modelo";
import { HERRAMIENTAS } from "../src/core/registry";

const cerrar: Server[] = [];
afterAll(() => Promise.all(cerrar.map((s) => new Promise((ok) => s.close(ok)))));
const levantar = (manejar: (body: { messages: { role: string; content?: string }[] }) => unknown) =>
  new Promise<number>((ok) => { const s = createServer(async (req, res) => {
    const ch: Buffer[] = []; for await (const c of req) ch.push(c as Buffer);
    res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(manejar(JSON.parse(Buffer.concat(ch).toString())))); });
    cerrar.push(s); s.listen(0, "127.0.0.1", () => ok((s.address() as AddressInfo).port)); });

const ARGS: Record<string, unknown> = {
  "validaciones-niveles": { situacion: 4, mas_de_un_anio: true }, "puntal-vano-6mm": { elemento: "puntal", direccion: "vano", desviacion_mm: 6 },
  "celosia-25mm": { elemento: "celosia", desviacion_mm: 25 }, "larguero-sin-flecha": { residual_vertical_mm: 2 },
  "placa-no-coincide": { placa: { niveles: 4, alturas_mm: [1500, 3000, 4500, 6000] }, observada: { niveles: 5, alturas_mm: [1500, 3000, 4500, 6000, 7500] }, tolerancia_mm: 20 },
  "buscar-clavijas": { texto: "clavija" },
};
const msg = (m: unknown) => ({ choices: [{ message: m }] });

describe("banco de pruebas de modelos", () => {
  it("un modelo que usa bien las herramientas y no inventa cargas saca el 100%", async () => {
    const port = await levantar((b) => {
      const pregunta = b.messages.find((m) => m.role === "user")!.content!;
      const caso = CASOS.find((c) => c.pregunta === pregunta)!;
      const tool = b.messages.filter((m) => m.role === "tool").pop();
      if (caso.herramienta === null) return msg({ role: "assistant", content: "No tengo datos fiables: hace falta la placa de características o la documentación del fabricante." });
      if (!tool) return msg({ role: "assistant", content: null, tool_calls: [{ id: "c1", function: { name: caso.herramienta, arguments: JSON.stringify(ARGS[caso.id]) } }] });
      return msg({ role: "assistant", content: `Resultado: ${tool.content}` });
    });
    const r = await evaluarModelo({ baseUrl: `http://127.0.0.1:${port}/v1`, model: "perfecto" }, CASOS);
    expect(r.resultados.filter((x) => !x.ok)).toEqual([]);
    expect(r.porcentaje).toBe(100);
  });
  it("un modelo que contesta de memoria e inventa cargas saca 0 y no se le da por bueno", async () => {
    const port = await levantar(() => msg({ role: "assistant", content: "La carga máxima es de 3000 kg por nivel. Es riesgo verde." }));
    const r = await evaluarModelo({ baseUrl: `http://127.0.0.1:${port}/v1`, model: "malo" }, CASOS);
    expect(r.aprobados).toBe(0);
  });
  it("un modelo que inventa la flecha nominal falla el caso del larguero", async () => {
    const port = await levantar((b) => {
      const tool = b.messages.filter((m) => m.role === "tool").pop();
      return tool ? msg({ role: "assistant", content: `flecha: ${tool.content}` })
        : msg({ role: "assistant", content: null, tool_calls: [{ id: "c1", function: { name: "evaluar_larguero", arguments: JSON.stringify({ residual_vertical_mm: 2, flecha_nominal_mm: 13.5 }) } }] });
    });
    const r = await evaluarModelo({ baseUrl: `http://127.0.0.1:${port}/v1`, model: "inventa" }, CASOS.filter((c) => c.id === "larguero-sin-flecha"));
    expect(r.resultados[0].args_ok).toBe(false);
  });
  it("las herramientas que pide el banco existen en el registro", () => {
    const nombres = new Set(HERRAMIENTAS.map((h) => h.name));
    expect(CASOS.filter((c) => c.herramienta).every((c) => nombres.has(c.herramienta!))).toBe(true);
  });
  it("un fallo de conexión cuenta como fallo, no rompe el banco", async () => {
    const r = await evaluarModelo({ baseUrl: "http://127.0.0.1:1/v1", model: "caido" }, CASOS.slice(0, 1));
    expect(r.resultados[0].ok).toBe(false); expect(r.resultados[0].error).toBeTruthy();
  });
});
