import { describe, it, expect } from "vitest";
import { cargarFichas, plantillaFicha, resumirFicha } from "../src/lib/fichas";
import { abrir, crearInspeccionFicha, registrarPunto, resumenFicha, validarFicha, importarInspeccion } from "../src/db/registro";
import { ejecutarHerramienta } from "../src/core/registry";
import { readFileSync } from "node:fs";

const o = { cliente: "Cliente ficticio", nave: "Nave 1", instalacion: "Equipo 1", referencia: "F-001", fecha: "2026-12-07" };

describe("fichas SYS-01..20", () => {
  it("carga las 20 maquetas con 7 puntos comunes y el total de puntos de cada PDF", () => {
    const f = cargarFichas();
    expect(Object.keys(f.sistemas)).toHaveLength(20);
    const totales: Record<string, number> = { "SYS-01": 20, "SYS-02": 19, "SYS-05": 22, "SYS-14": 23, "SYS-20": 21 };
    for (const [id, t] of Object.entries(totales)) expect(plantillaFicha(id).puntos).toHaveLength(t);
  });

  it("los puntos van numerados de 1 a N sin huecos", () => {
    for (let i = 1; i <= 20; i++) {
      const p = plantillaFicha(`SYS-${String(i).padStart(2, "0")}`).puntos;
      expect(p.map((x) => x.n)).toEqual(p.map((_, k) => k + 1));
    }
  });

  it("avisa de que no hay criterio verificado fuera de SYS-01 y de que APQ/presión/gases quedan fuera de las normas de estanterías", () => {
    expect(plantillaFicha("SYS-01").aviso).toBe("");
    expect(plantillaFicha("SYS-07").aviso).toMatch(/No hay criterios normativos verificados/);
    expect(plantillaFicha("sys-17").aviso).toMatch(/Fuera del ámbito/);
    expect(() => plantillaFicha("SYS-99")).toThrow();
  });

  it("resumen: cuenta resultados y avisa de lo que falta", () => {
    const r = resumirFicha([
      { n: 1, resultado: "OK" }, { n: 2, resultado: "NC" }, { n: 3, resultado: "NA" }, { n: 4, resultado: "NV" }, { n: 5, resultado: null },
    ]);
    expect([r.OK, r.NC, r.NA, r.NV, r.sinResultado]).toEqual([1, 1, 1, 1, 1]);
    expect(r.completa).toBe(false);
    expect(r.avisos.join("|")).toMatch(/sin resultado/);
    expect(r.avisos.join("|")).toMatch(/NC sin gravedad/);
  });

  it("crea la ficha en la base, registra puntos y solo se valida con todo rellenado y con nombre", () => {
    const db = abrir(":memory:");
    const id = crearInspeccionFicha(db, { ...o, sistema: "SYS-07" });
    expect(resumenFicha(db, id).total).toBe(21);
    expect(() => registrarPunto(db, id, 1, "quizá")).toThrow();
    expect(() => registrarPunto(db, id, 99, "OK")).toThrow();
    expect(() => validarFicha(db, id, "Dani", "2026-12-07")).toThrow(/sin resultado/);
    for (let n = 1; n <= 21; n++) registrarPunto(db, id, n, n === 3 ? "nc" : "OK", n === 3 ? { gravedad: "x", observacion: "y", evidencia: "IMG_1" } : {});
    expect(resumenFicha(db, id)).toMatchObject({ OK: 20, NC: 1, completa: true, avisos: [] });
    expect(() => validarFicha(db, id, " ", "2026-12-07")).toThrow();
    validarFicha(db, id, "Dani", "2026-12-07");
  });

  it("importar una instalación APR crea también su ficha SYS-01", () => {
    const db = abrir(":memory:");
    const id = importarInspeccion(db, JSON.parse(readFileSync("planos/instalacion_ejemplo.json", "utf8")), { cliente: "C", nave: "N", instalacion: "I" });
    expect(resumenFicha(db, id).total).toBe(20);
  });

  it("las herramientas del agente exponen plantilla y resumen", async () => {
    const a = await ejecutarHerramienta("plantilla_ficha", { sistema: "SYS-02" });
    expect(a.ok && (a.result as any).puntos.length).toBe(19);
    const b = await ejecutarHerramienta("resumir_ficha", { puntos: [{ n: 1, resultado: "OK" }] });
    expect(b.ok && (b.result as any).OK).toBe(1);
  });
});

import { cargarCatalogo } from "../src/lib/rules";
describe("reglas relacionadas con los puntos de la ficha", () => {
  it("todas las reglas citadas existen en el catálogo y las nuevas son sin_verificar", () => {
    const cat = cargarCatalogo();
    const ids = new Set(cat.reglas.map((r) => r.id));
    const pl = plantillaFicha("SYS-01");
    for (const p of pl.puntos) for (const id of p.reglas_relacionadas) expect(ids.has(id), `${id} en el punto ${p.n}`).toBe(true);
    for (let i = 26; i <= 41; i++) expect(cat.reglas.find((r) => r.id === `ITE-0${i}`)?.estado).toBe("sin_verificar");
  });
  it("el ámbar enlaza con el plazo de 4 semanas y no hay reglas verificadas todavía", () => {
    const cat = cargarCatalogo();
    expect(cat.reglas.find((r) => r.id === "ITE-026")?.texto).toMatch(/4 semanas/);
    expect(cat.reglas.some((r) => r.estado === "verificada")).toBe(false);
    expect(plantillaFicha("SYS-01").puntos.find((p) => p.n === 9)?.reglas_relacionadas).toContain("ITE-026");
    expect(plantillaFicha("SYS-02").puntos.every((p) => p.reglas_relacionadas.length === 0)).toBe(true);
  });
});
