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
    f.niveles = { valor: 5, fuente: "medicion_campo" };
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
  it("una placa ilegible no habilita cargas aunque conserve datos declarados coincidentes", () => {
    const e = base();
    const f = e.filas[0];
    f.placa = {
      estado: "ilegible",
      declarada: { niveles: 4, alturas_mm: [1500, 3000, 4500, 6000] },
    };
    const r = evaluarInstalacion(Instalacion.parse(e), 20);
    expect(r.filas[0].placa.estado).toBe("ilegible");
    expect(r.filas[0].placa.cargasAplicables).toBe(false);
  });
  it("rechaza hallazgos asociados a módulos inexistentes", () => {
    const e = base();
    e.filas[0].hallazgos[0].modulo = 99;
    const r = Instalacion.safeParse(e);
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues.some((x) => x.path.join(".").includes("hallazgos.0.modulo"))).toBe(true);
  });
  it("rechaza hallazgos asociados a niveles superiores a los declarados", () => {
    const e = base();
    e.filas[0].hallazgos[0].nivel = 5;
    const r = Instalacion.safeParse(e);
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues.some((x) => x.path.join(".").includes("hallazgos.0.nivel"))).toBe(true);
  });
  it("mantiene el nivel 0 como ubicación válida cuando el recuento es conocido", () => {
    const e = base();
    e.filas[0].hallazgos[0].nivel = 0;
    const r = evaluarInstalacion(Instalacion.parse(e), 20);
    expect(r.filas[0].hallazgos[0].hallazgo.nivel).toBe(0);
    expect(r.filas[0].hallazgos[0].ubicacion_verificada).toBe(true);
    expect(r.filas[0].hallazgos[0].estado_ubicacion).toBe("verificada");
  });
  it("sin nivel indicado, conserva el hallazgo y deja su ubicación parcial y pendiente", () => {
    const e = base();
    const r = evaluarInstalacion(Instalacion.parse(e), 20);
    expect(r.filas[0].hallazgos[0].hallazgo.nivel).toBeUndefined();
    expect(r.filas[0].hallazgos[0].ubicacion_verificada).toBe(false);
    expect(r.filas[0].hallazgos[0].estado_ubicacion).toBe("parcial");
    expect(r.pendientes.join(" ")).toContain("no se indicó nivel; la ubicación vertical queda pendiente de verificar");
  });
  it("conserva el hallazgo pero marca su módulo pendiente cuando se desconoce el total de módulos", () => {
    const e = base();
    e.filas[0].modulos.valor = null;
    const r = evaluarInstalacion(Instalacion.parse(e), 20);
    expect(r.filas[0].hallazgos[0].hallazgo.modulo).toBe(3);
    expect(r.filas[0].hallazgos[0].ubicacion_verificada).toBe(false);
    expect(r.filas[0].hallazgos[0].estado_ubicacion).toBe("pendiente");
    expect(r.pendientes.join(" ")).toContain("asociación queda pendiente de verificar porque se desconoce el total de módulos");
  });
  it("conserva el nivel indicado pero marca la asociación pendiente cuando se desconoce el total de niveles", () => {
    const e = base();
    e.filas[0].niveles.valor = null;
    e.filas[0].hallazgos[0].nivel = 0;
    const r = evaluarInstalacion(Instalacion.parse(e), 20);
    expect(r.filas[0].hallazgos[0].hallazgo.nivel).toBe(0);
    expect(r.filas[0].hallazgos[0].ubicacion_verificada).toBe(false);
    expect(r.filas[0].hallazgos[0].estado_ubicacion).toBe("parcial");
    expect(r.pendientes.join(" ")).toContain("asociación queda pendiente de verificar porque se desconoce el total de niveles");
  });
  it("una placa ausente o ilegible prevalece aunque haya datos declarados o falten alturas observadas", () => {
    const ausente = base();
    ausente.filas[0].placa = { estado: "ausente", declarada: { niveles: 4, alturas_mm: [1500, 3000, 4500, 6000] } };
    const rAusente = evaluarInstalacion(Instalacion.parse(ausente), 20);
    expect(rAusente.filas[0].placa.estado).toBe("ausente");
    expect(rAusente.filas[0].placa.cargasAplicables).toBe(false);

    const ilegible = base();
    ilegible.filas[0].placa = { estado: "ilegible", declarada: { niveles: 4, alturas_mm: [1500, 3000, 4500, 6000] } };
    ilegible.filas[0].alturas_largueros_mm.valor = null;
    const rIlegible = evaluarInstalacion(Instalacion.parse(ilegible), 20);
    expect(rIlegible.filas[0].placa.estado).toBe("ilegible");
    expect(rIlegible.filas[0].placa.cargasAplicables).toBe(false);
  });
  it("no duplica el aviso del fabricante pendiente", () => {
    const r = evaluarInstalacion(Instalacion.parse(base()), 20);
    expect(r.pendientes.filter((p) => p.includes("identificar fabricante")).length).toBe(1);
    expect(r.pendientes.filter((p) => /\.fabricante:/.test(p)).length).toBe(0);
  });
});
