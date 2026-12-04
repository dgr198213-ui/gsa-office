import { describe, it, expect, afterAll } from "vitest";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { crearServidorMcp } from "../src/adapters/mcp";
import { crearServidorHttp, toolsOpenAI } from "../src/adapters/http";
import { ejecutarAgente } from "../src/adapters/openai-loop";
import { HERRAMIENTAS, ejecutarHerramienta } from "../src/core/registry";

const escuchar = (s: Server) => new Promise<number>((ok) => s.listen(0, "127.0.0.1", () => ok((s.address() as AddressInfo).port)));
const cerrar: Server[] = [];
afterAll(() => Promise.all(cerrar.map((s) => new Promise((ok) => s.close(ok)))));

describe("núcleo", () => {
  it("valida argumentos y devuelve error en vez de lanzar", async () => {
    const r = await ejecutarHerramienta("validaciones_requeridas", { situacion: 99, mas_de_un_anio: false });
    expect(r.ok).toBe(false);
  });
  it("herramienta desconocida", async () => {
    expect((await ejecutarHerramienta("no_existe", {})).ok).toBe(false);
  });
  it("misma entrada, misma salida", async () => {
    const a = await ejecutarHerramienta("validaciones_requeridas", { situacion: 4, mas_de_un_anio: true });
    const b = await ejecutarHerramienta("validaciones_requeridas", { situacion: 4, mas_de_un_anio: true });
    expect(a).toEqual(b);
  });
  it("exige alturas completas en la observación y trata alturas incompletas de placa como discrepancia", async () => {
    const placaIncompleta = { niveles: 4, alturas_mm: [1500, 3000, 4500] };
    const observadaCompleta = { niveles: 4, alturas_mm: [1500, 3000, 4500, 6000] };
    const discrepancia = await ejecutarHerramienta("comparar_placa_con_nave", {
      placa: placaIncompleta, observada: observadaCompleta, tolerancia_mm: 20,
    });
    expect(discrepancia.ok).toBe(true);
    if (discrepancia.ok) expect(discrepancia.result).toMatchObject({ estado: "no_coincide", cargasAplicables: false });

    const observadaIncompleta = await ejecutarHerramienta("comparar_placa_con_nave", {
      placa: null, observada: { niveles: 4, alturas_mm: [1500, 3000, 4500] }, tolerancia_mm: 20,
    });
    expect(observadaIncompleta.ok).toBe(false);
  });
});

describe("MCP", () => {
  it("lista las herramientas y ejecuta una", async () => {
    const [ct, st] = InMemoryTransport.createLinkedPair();
    const servidor = crearServidorMcp(); await servidor.connect(st);
    const cliente = new Client({ name: "test", version: "1" }); await cliente.connect(ct);
    const { tools } = await cliente.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(HERRAMIENTAS.map((h) => h.name).sort());
    const r = await cliente.callTool({ name: "validaciones_requeridas", arguments: { situacion: 8, mas_de_un_anio: false } });
    const txt = (r.content as { text: string }[])[0].text;
    expect(JSON.parse(txt).validaciones).not.toContain("estatica");
    await cliente.close();
  });
});

describe("API HTTP local", () => {
  it("expone herramientas, formato OpenAI y ejecuta", async () => {
    const s = crearServidorHttp({ token: "secreto" }); cerrar.push(s); const p = await escuchar(s); const base = `http://127.0.0.1:${p}`;
    expect((await fetch(`${base}/tools`)).status).toBe(401);
    const h = { authorization: "Bearer secreto", "content-type": "application/json" };
    const tools = await (await fetch(`${base}/openai/tools`, { headers: h })).json();
    expect(tools[0].type).toBe("function"); expect(tools[0].function.parameters.type).toBe("object");
    const r = await fetch(`${base}/tools/validaciones_requeridas`, { method: "POST", headers: h, body: JSON.stringify({ situacion: 1, mas_de_un_anio: false }) });
    expect(r.status).toBe(200); expect((await r.json()).result.validaciones).toEqual(["uso"]);
    const mala = await fetch(`${base}/tools/validaciones_requeridas`, { method: "POST", headers: h, body: JSON.stringify({ situacion: 0 }) });
    expect(mala.status).toBe(400);
  });
});

describe("bucle con cualquier API compatible con OpenAI (modelo simulado)", () => {
  it("el modelo pide una herramienta, el núcleo la ejecuta y el modelo responde", async () => {
    let llamadas = 0; let herramientasRecibidas = 0; let ultimoMensajeTool = "";
    const falso = createServer(async (req, res) => {
      const chunks: Buffer[] = []; for await (const c of req) chunks.push(c as Buffer);
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8")); llamadas++; herramientasRecibidas = body.tools.length;
      res.writeHead(200, { "content-type": "application/json" });
      if (llamadas === 1) {
        res.end(JSON.stringify({ choices: [{ message: { role: "assistant", content: null, tool_calls: [{ id: "c1", function: { name: "validaciones_requeridas", arguments: JSON.stringify({ situacion: 4, mas_de_un_anio: true }) } }] } }] }));
      } else {
        ultimoMensajeTool = body.messages.filter((m: { role: string }) => m.role === "tool").pop().content;
        res.end(JSON.stringify({ choices: [{ message: { role: "assistant", content: "Exige validación estática, de montaje, documental y de uso." } }] }));
      }
    });
    cerrar.push(falso); const p = await escuchar(falso);
    const r = await ejecutarAgente({ baseUrl: `http://127.0.0.1:${p}/v1`, model: "falso", pregunta: "¿Qué validaciones por cambio de niveles?" });
    expect(herramientasRecibidas).toBe(HERRAMIENTAS.length);
    expect(r.traza.map((t) => t.herramienta)).toEqual(["validaciones_requeridas"]);
    expect(JSON.parse(ultimoMensajeTool).inspeccionExpertoObligatoria).toBe(true);
    expect(r.respuesta).toContain("validación estática");
  });
  it("las funciones OpenAI salen del mismo registro", () => {
    expect(toolsOpenAI().map((t) => t.function.name)).toEqual(HERRAMIENTAS.map((h) => h.name));
  });
});
