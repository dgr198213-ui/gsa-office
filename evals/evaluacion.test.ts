import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { Instalacion } from "../src/core/instalacion";
import { evaluarInstalacion, clasificarHallazgo } from "../src/core/evaluacion";

const base = () => JSON.parse(readFileSync("planos/instalacion_ejemplo.json", "utf8"));

describe("evaluación de instalación", () => {
  it("el ejemplo: puntal 6 mm en vano = ámbar, y no es emitible", () => {
    const r = evaluarInstalacion(Instalacion.parse(base()), 20);
    expect(r.filas[0].peor).toBe("ambar");
    expect(r.filas[0].placa.cargasAplicables).toBe(false);
    expect(r.emitible).toBe(false); expect(r.borrador).toBe(true);
    expect(r.cadenas[0].estado).toBe("suma_ok");
  });
  it("placa declarada con 4 niveles y 5 observados: no coincide, pide validaciones UNE 58014 y cita ITE-023", () => {
    const e = base(); const f = e.filas[0];
    f.alturas_largueros_mm = { valor: [1500, 3000, 4500, 6000, 7500], fuente: "medicion_campo" };
    f.placa = { estado: "no_comprobada", declarada: { niveles: 4, alturas_mm: [1500, 3000, 4500, 6000] } };
    const r = evaluarInstalacion(Instalacion.parse(e), 20);
    expect(r.filas[0].placa.estado).toBe("no_coincide");
    expect(r.filas[0].validaciones?.validaciones).toContain("estatica");
    expect(r.reglas.map((x) => x.id)).toContain("ITE-023");
  });
  it("el peor hallazgo manda: un desgarro es rojo", () => {
    const e = base(); e.filas[0].hallazgos.push({ modulo: 1, elemento: "puntal", tipo: "desgarro_grieta" });
    expect(evaluarInstalacion(Instalacion.parse(e), 20).filas[0].peor).toBe("rojo");
  });
  it("sin dirección o sin medida pide el dato en vez de clasificar", () => {
    expect(clasificarHallazgo({ modulo: 1, elemento: "puntal", tipo: "deformacion", desviacion_mm: 4 }).nivel).toBe("requiere_dato");
    expect(clasificarHallazgo({ modulo: 1, elemento: "puntal", tipo: "deformacion", direccion: "vano" }).nivel).toBe("requiere_dato");
  });
  it("las reglas citadas existen en el catálogo", () => {
    const r = evaluarInstalacion(Instalacion.parse(base()), 20);
    expect(r.reglas.every((x) => x.estado !== "no_existe")).toBe(true);
  });
  it("detecta una inconsistencia entre un hallazgo y las protecciones anotadas", () => {
    const e = base(); e.filas[0].hallazgos.push({ modulo: 1, elemento: "clavija", tipo: "ausencia" });
    const r = evaluarInstalacion(Instalacion.parse(e), 20);
    expect(r.bloqueos.join()).toContain("inconsistencia");
  });
  it("no duplica el aviso del fabricante pendiente", () => {
    const r = evaluarInstalacion(Instalacion.parse(base()), 20);
    expect(r.pendientes.filter((p) => p.includes("identificar fabricante")).length).toBe(1);
    expect(r.pendientes.filter((p) => /\.fabricante:/.test(p)).length).toBe(0);
  });
});
