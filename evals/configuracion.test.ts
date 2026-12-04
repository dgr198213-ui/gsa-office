import { describe, it, expect } from "vitest";
import { compararConfiguracion } from "../src/lib/configuracion";

const placa = { niveles: 4, alturas_mm: [1500, 3000, 4500, 6000], carga_nivel_kg: [2700, 2700, 2700, 2700] };
const obs = (alturas: number[]) => ({ niveles: alturas.length, alturas_mm: alturas });

describe("placa vs configuración observada", () => {
  it("coincide dentro de la tolerancia", () => {
    const r = compararConfiguracion(placa, obs([1510, 2995, 4500, 6005]), 20);
    expect(r.estado).toBe("coincide"); expect(r.cargasAplicables).toBe(true);
  });
  it("un nivel movido más que la tolerancia no coincide", () => {
    const r = compararConfiguracion(placa, obs([1500, 3000, 4800, 6000]), 20);
    expect(r.estado).toBe("no_coincide"); expect(r.cargasAplicables).toBe(false);
    expect(r.diferencias[0]).toContain("Nivel 3");
    expect(r.referencias).toContain("ITE-023");
  });
  it("distinto número de niveles no coincide", () => {
    const r = compararConfiguracion(placa, obs([1500, 3000, 4500]), 20);
    expect(r.estado).toBe("no_coincide"); expect(r.diferencias[0]).toContain("Niveles");
  });
  it("una placa con menos alturas que niveles declarados nunca coincide", () => {
    const incompleta = { niveles: 4, alturas_mm: [1500, 3000, 4500] };
    const r = compararConfiguracion(incompleta, obs([1500, 3000, 4500, 6000]), 20);
    expect(r.estado).toBe("no_coincide");
    expect(r.cargasAplicables).toBe(false);
    expect(r.diferencias.join(" ")).toContain("Alturas declaradas incompletas");
  });
  it("una placa con alturas sobrantes tampoco coincide", () => {
    const sobrante = { niveles: 3, alturas_mm: [1500, 3000, 4500, 6000] };
    const r = compararConfiguracion(sobrante, obs([1500, 3000, 4500]), 20);
    expect(r.estado).toBe("no_coincide");
    expect(r.cargasAplicables).toBe(false);
    expect(r.diferencias.join(" ")).toContain("Alturas declaradas incompletas");
  });
  it("rechaza alturas no finitas o no positivas incluso en llamadas directas", () => {
    expect(() => compararConfiguracion({ niveles: 1, alturas_mm: [Infinity] }, obs([1500]), 20)).toThrow(/finitos positivos/);
    expect(() => compararConfiguracion(placa, obs([Infinity]), 20)).toThrow(/finitos positivos/);
    expect(() => compararConfiguracion(placa, obs([0]), 20)).toThrow(/finitos positivos/);
  });
  it("sin placa: ausente; con placa ilegible: ilegible; nunca aplica cargas", () => {
    expect(compararConfiguracion(null, obs([1500]), 20).estado).toBe("ausente");
    const r = compararConfiguracion(null, obs([1500]), 20, false);
    expect(r.estado).toBe("ilegible"); expect(r.cargasAplicables).toBe(false);
  });
  it("exige tolerancia explícita y válida", () => {
    expect(() => compararConfiguracion(placa, obs([1500, 3000, 4500, 6000]), NaN)).toThrow();
    expect(() => compararConfiguracion(placa, obs([1500, 3000, 4500, 6000]), -1)).toThrow();
  });
});
