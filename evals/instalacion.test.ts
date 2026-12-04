import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { Instalacion, calcularPendientes, comprobarCadena } from "../src/core/instalacion";

const ejemplo = JSON.parse(readFileSync("planos/instalacion_ejemplo.json", "utf8"));
const inst = () => Instalacion.parse(structuredClone(ejemplo));

describe("esquema de instalación v2 (convencional)", () => {
  it("el ejemplo es válido", () => { expect(() => inst()).not.toThrow(); });
  it("'revisado' exige persona y fecha", () => {
    const e = structuredClone(ejemplo); e.metadatos.estado_revision = "revisado";
    expect(() => Instalacion.parse(e)).toThrow(/revisado_por/);
    e.metadatos.revisado_por = "Nombre"; e.metadatos.fecha_revision = "2026-11-30";
    expect(() => Instalacion.parse(e)).not.toThrow();
  });
  it("rechaza otros tipos de sistema (fuera de alcance por ahora)", () => {
    const e = structuredClone(ejemplo); e.filas[0].tipo_sistema = "drive_in";
    expect(() => Instalacion.parse(e)).toThrow();
  });
  it("rechaza filas duplicadas y pasillos que apuntan a filas inexistentes", () => {
    const d = structuredClone(ejemplo); d.filas.push(structuredClone(d.filas[0]));
    expect(() => Instalacion.parse(d)).toThrow(/duplicado/);
    const p = structuredClone(ejemplo); p.pasillos[0].entre_filas = ["NO-EXISTE"];
    expect(() => Instalacion.parse(p)).toThrow(/inexistente/);
  });
  it("rechaza alturas infinitas o no positivas en placa y medición observada", () => {
    const placaInfinita = structuredClone(ejemplo);
    placaInfinita.filas[0].placa = { estado: "no_comprobada", declarada: { niveles: 4, alturas_mm: [1500, 3000, 4500, Infinity] } };
    expect(Instalacion.safeParse(placaInfinita).success).toBe(false);

    const observadaInfinita = structuredClone(ejemplo);
    observadaInfinita.filas[0].alturas_largueros_mm.valor[0] = Infinity;
    expect(Instalacion.safeParse(observadaInfinita).success).toBe(false);

    const observadaCero = structuredClone(ejemplo);
    observadaCero.filas[0].alturas_largueros_mm.valor[0] = 0;
    expect(Instalacion.safeParse(observadaCero).success).toBe(false);
  });
  it("contrasta el número de alturas observadas con los niveles declarados cuando ambos se conocen", () => {
    const inconsistente = structuredClone(ejemplo);
    inconsistente.filas[0].alturas_largueros_mm.valor.pop();
    const r = Instalacion.safeParse(inconsistente);
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues.some((x) => x.path.join(".").includes("alturas_largueros_mm.valor"))).toBe(true);
  });
});

describe("pendientes automáticos", () => {
  const pend = calcularPendientes(inst());
  it("lista lo que falta sin rellenarlo", () => {
    const t = pend.join("\n");
    expect(t).toContain("altura_libre_min_mm");
    expect(t).toContain("identificar fabricante");
    expect(t).toContain("placa ausente");
    expect(t).toContain("clavijas seguridad");
    expect(t).toContain("ancho_max_equipo_o_carga_mm");
  });
  it("no repite entradas", () => { expect(new Set(pend).size).toBe(pend.length); });
  it("placa que no coincide avisa de modificación sin aprobar", () => {
    const e = structuredClone(ejemplo); e.filas[0].placa = { estado: "no_coincide" };
    expect(calcularPendientes(Instalacion.parse(e)).join()).toContain("ITE-023");
  });
});

describe("cadena de cotas", () => {
  const c = inst().cadenas_cotas[0];
  it("suma correcta", () => { expect(comprobarCadena(c, 20).estado).toBe("suma_ok"); });
  it("un número mal leído rompe la suma", () => {
    const mala = { ...c, tramos: c.tramos.map((t, i) => (i === 1 ? { ...t, mm: 15300 } : t)) };
    const r = comprobarCadena(mala, 20); expect(r.estado).toBe("no_suma"); expect(r.diferencia_mm).toBe(1800);
  });
  it("incompleta si falta una cota; exige tolerancia explícita", () => {
    const inc = { ...c, tramos: [{ etiqueta: "x", mm: null }] };
    expect(comprobarCadena(inc, 20).estado).toBe("incompleta");
    expect(() => comprobarCadena(c, NaN)).toThrow();
  });
});
