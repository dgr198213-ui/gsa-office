import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { Catalogo } from "../rules/schema";
import { aplicarVerificacion, leerDecisiones } from "../src/lib/verificacion";

const cat = () => Catalogo.parse(JSON.parse(readFileSync("rules/ite.v0.1.json", "utf8")));
const opts = { por: "Nombre Apellidos", fecha: "2026-11-30" };

describe("verificación humana del catálogo", () => {
  it("'correcta' marca verificada con nombre y fecha, y el catálogo sigue siendo válido", () => {
    const { catalogo, resumen } = aplicarVerificacion(cat(), [{ id: "ITE-002", decision: "correcta" }], opts);
    const r = catalogo.reglas.find((x) => x.id === "ITE-002")!;
    expect(r.estado).toBe("verificada"); expect(r.verificada_por).toBe("Nombre Apellidos"); expect(r.fecha_verificacion).toBe("2026-11-30");
    expect(resumen.verificadas).toBe(1);
  });
  it("sin nombre no se verifica nada", () => {
    expect(() => aplicarVerificacion(cat(), [{ id: "ITE-002", decision: "correcta" }], { por: " ", fecha: "2026-11-30" })).toThrow(/quién verifica/);
  });
  it("'corregir' exige el texto nuevo y deja la regla en revisión, no verificada", () => {
    expect(() => aplicarVerificacion(cat(), [{ id: "ITE-002", decision: "corregir" }], opts)).toThrow(/texto_corregido/);
    const { catalogo } = aplicarVerificacion(cat(), [{ id: "ITE-002", decision: "corregir", texto_corregido: "Nuevo texto", notas: "ajustado" }], opts);
    const r = catalogo.reglas.find((x) => x.id === "ITE-002")!;
    expect(r.estado).toBe("en_revision"); expect(r.texto).toBe("Nuevo texto"); expect(r.notas).toContain("ajustado");
  });
  it("'descartar' deja la regla obsoleta", () => {
    expect(aplicarVerificacion(cat(), [{ id: "ITE-004", decision: "descartar" }], opts).catalogo.reglas.find((x) => x.id === "ITE-004")!.estado).toBe("obsoleta");
  });
  it("rechaza ids inexistentes, duplicados y severidades inválidas", () => {
    expect(() => aplicarVerificacion(cat(), [{ id: "ITE-999", decision: "correcta" }], opts)).toThrow(/no existe/);
    expect(() => aplicarVerificacion(cat(), [{ id: "ITE-002", decision: "correcta" }, { id: "ITE-002", decision: "correcta" }], opts)).toThrow(/duplicada/);
    expect(() => aplicarVerificacion(cat(), [{ id: "ITE-002", decision: "correcta", severidad_corregida: "muy_grave" }], opts)).toThrow(/Severidad/);
  });
  it("el CSV: ignora filas sin decisión y rechaza decisiones inventadas", () => {
    const d = leerDecisiones("id,decision,texto_corregido,severidad_corregida,notas\nITE-001,correcta,,,\nITE-002,,,,\n");
    expect(d).toHaveLength(1);
    expect(() => leerDecisiones("id,decision\nITE-001,quizas\n")).toThrow(/no válida/);
  });
  it("la plantilla trae las 25 reglas y no decide nada", () => {
    const d = leerDecisiones(readFileSync("verificacion/decisiones_plantilla.csv", "utf8"));
    expect(d).toHaveLength(0);
    expect(readFileSync("verificacion/decisiones_plantilla.csv", "utf8").trim().split("\n")).toHaveLength(26);
  });
  it("el mapa de páginas cubre todas las reglas", () => {
    const pag = JSON.parse(readFileSync("verificacion/paginas.json", "utf8"));
    expect(cat().reglas.every((r) => pag[r.id])).toBe(true);
  });
});
