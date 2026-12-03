import { describe, it, expect } from "vitest";
import { Catalogo } from "../rules/schema";
import { buscarReglas } from "../src/lib/rules";

const base = (over = {}) => ({
  id: "ITE-010", norma: "X", apartado: "1", titulo: "Larguero deformado", texto: "regla de prueba larguero",
  aplica_a: ["larguero"], severidad: "grave", estado: "sin_verificar", ...over,
});

describe("catálogo", () => {
  it("rechaza IDs duplicados", () => {
    expect(() => Catalogo.parse({ version: "t", reglas: [base(), base()] })).toThrow();
  });
  it("una regla verificada exige quién y cuándo", () => {
    expect(() => Catalogo.parse({ version: "t", reglas: [base({ estado: "verificada" })] })).toThrow();
    expect(() => Catalogo.parse({ version: "t", reglas: [base({ estado: "verificada", verificada_por: "Ana", fecha_verificacion: "2026-11-22" })] })).not.toThrow();
  });
});

describe("búsqueda determinista", () => {
  const cat = Catalogo.parse({ version: "t", reglas: [
    base(), base({ id: "ITE-011", titulo: "Anclaje suelto", texto: "anclaje", aplica_a: ["anclaje"] }),
    base({ id: "ITE-012", estado: "obsoleta" }), base({ id: "ITE-013", estado: "plantilla" }),
  ] });
  it("misma consulta, mismo resultado", () => {
    expect(buscarReglas({ texto: "larguero" }, cat)).toEqual(buscarReglas({ texto: "larguero" }, cat));
  });
  it("excluye obsoletas y plantillas", () => {
    const ids = buscarReglas({}, cat).map((r) => r.id);
    expect(ids).not.toContain("ITE-012");
    expect(ids).not.toContain("ITE-013");
  });
  it("filtra por elemento", () => {
    expect(buscarReglas({ aplica_a: "anclaje" }, cat).map((r) => r.id)).toEqual(["ITE-011"]);
  });
  it("solo verificadas", () => {
    expect(buscarReglas({ soloVerificadas: true }, cat)).toHaveLength(0);
  });
});
