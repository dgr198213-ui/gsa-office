import { describe, it, expect } from "vitest";
import { clasificarDeformacion, clasificarDesgarro, evaluarLarguero, danoLocalizado } from "../src/lib/clasificacion";

describe("puntales y celosías (UNE-EN 15635 9.5 / NTP 852)", () => {
  const p = (direccion: "vano" | "bastidor", mm: number, L?: number) => clasificarDeformacion({ elemento: "puntal", direccion, desviacion_mm: mm, longitud_regla_mm: L });
  it("vano: 4,9 verde; 5,0 ámbar (límite exacto, con aviso); 9,9 ámbar; 10 rojo", () => {
    expect(p("vano", 4.9).nivel).toBe("verde");
    const e = p("vano", 5); expect(e.nivel).toBe("ambar"); expect(e.avisos.join()).toContain("límite");
    expect(p("vano", 9.9).nivel).toBe("ambar"); expect(p("vano", 10).nivel).toBe("rojo");
  });
  it("bastidor: 2,9 verde; 3 ámbar; 6 rojo", () => {
    expect(p("bastidor", 2.9).nivel).toBe("verde"); expect(p("bastidor", 3).nivel).toBe("ambar"); expect(p("bastidor", 6).nivel).toBe("rojo");
  });
  it("regla corta prorratea el límite", () => {
    expect(p("vano", 2.4, 500).nivel).toBe("verde"); expect(p("vano", 2.6, 500).nivel).toBe("ambar");
  });
  it("celosía: 10 ámbar, 20 rojo", () => {
    expect(clasificarDeformacion({ elemento: "celosia", desviacion_mm: 10 }).nivel).toBe("ambar");
    expect(clasificarDeformacion({ elemento: "celosia", desviacion_mm: 20 }).nivel).toBe("rojo");
  });
  it("puntal sin dirección: pide el dato", () => {
    expect(clasificarDeformacion({ elemento: "puntal", desviacion_mm: 4 }).nivel).toBe("requiere_dato");
  });
  it("entradas inválidas lanzan", () => {
    expect(() => clasificarDeformacion({ elemento: "celosia", desviacion_mm: -1 })).toThrow();
  });
  it("desgarro: rojo", () => { expect(clasificarDesgarro().nivel).toBe("rojo"); });
  it("localizado: evaluar caso", () => { expect(danoLocalizado().nivel).toBe("evaluar_caso"); });
});

describe("largueros (9.6)", () => {
  const F = 13.5; // L=2700 -> L/200
  it("vertical en el 20% exacto: no supera; por encima: descargar", () => {
    expect(evaluarLarguero({ flecha_nominal_mm: F, residual_vertical_mm: 2.7 }).nivel).toBe("verde");
    expect(evaluarLarguero({ flecha_nominal_mm: F, residual_vertical_mm: 2.8 }).nivel).toBe("descargar_consultar");
  });
  it("lateral por encima del 50%: descargar", () => {
    expect(evaluarLarguero({ flecha_nominal_mm: F, residual_lateral_mm: 7 }).nivel).toBe("descargar_consultar");
  });
  it("sin flecha nominal no clasifica ni asume L/200", () => {
    const r = evaluarLarguero({ residual_vertical_mm: 1 });
    expect(r.nivel).toBe("requiere_dato"); expect(r.motivo).toContain("No se asume");
  });
  it("conector deformado o soldadura con grieta: descargar aunque no haya flecha", () => {
    expect(evaluarLarguero({ conector_deformado: true }).nivel).toBe("descargar_consultar");
    expect(evaluarLarguero({ soldadura_grieta: true }).reglas).toContain("ITE-012");
  });
});
