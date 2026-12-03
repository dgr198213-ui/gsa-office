import { describe, it, expect } from "vitest";
import { validacionesRequeridas } from "../src/lib/validacion";
import { Catalogo } from "../rules/schema";
import { readFileSync } from "node:fs";

describe("UNE 58014 Tabla 1", () => {
  it("situación inicial: solo uso", () => {
    expect(validacionesRequeridas(1, false).validaciones).toEqual(["uso"]);
  });
  it("cambio de unidad de carga no exige montaje", () => {
    expect(validacionesRequeridas(2, false).validaciones).not.toContain("montaje");
  });
  it("reemplazo por idénticos no exige estática; no idénticos sí", () => {
    expect(validacionesRequeridas(8, false).validaciones).not.toContain("estatica");
    expect(validacionesRequeridas(7, false).validaciones).toContain("estatica");
  });
  it("más de un año exige experto", () => {
    expect(validacionesRequeridas(8, true).inspeccionExpertoObligatoria).toBe(true);
    expect(validacionesRequeridas(8, false).inspeccionExpertoObligatoria).toBe(false);
  });
  it("rechaza situaciones inexistentes", () => {
    expect(() => validacionesRequeridas(12, false)).toThrow();
  });
});

describe("catálogo real", () => {
  const cat = Catalogo.parse(JSON.parse(readFileSync("rules/ite.v0.1.json", "utf8")));
  it("es válido y ninguna regla se afirma como verificada sin humano", () => {
    expect(cat.reglas.length).toBeGreaterThan(20);
    expect(cat.reglas.some((r) => r.estado === "verificada")).toBe(false);
  });
  it("la NTP 618 está marcada obsoleta", () => {
    expect(cat.reglas.filter((r) => r.norma.startsWith("NTP 618")).every((r) => r.estado === "obsoleta")).toBe(true);
  });
});
