import { describe, it, expect } from "vitest";
import { emparejar, type FotoMeta, type EntradaManuscrito } from "../src/lib/emparejado";

const f = (archivo: string, hora: string | null, fecha: string | null = "2026-11-22"): FotoMeta => ({ archivo, fecha, hora });
const e = (estanteria: string, hora: string): EntradaManuscrito => ({ estanteria, hora });

describe("emparejado por hora", () => {
  it("empareja por minuto exacto", () => {
    const r = emparejar([e("1", "10:08")], [f("a.jpg", "10:08"), f("b.jpg", "11:00")]);
    expect(r.asignaciones[0].fotos.map((x) => x.archivo)).toEqual(["a.jpg"]);
    expect(r.asignaciones[0].aproximada).toBe(false);
    expect(r.fotosSinAsignar).toEqual(["b.jpg"]);
  });
  it("acepta tolerancia y lo marca como aproximada", () => {
    const r = emparejar([e("1", "10:08")], [f("a.jpg", "10:09")]);
    expect(r.asignaciones[0].fotos).toHaveLength(1);
    expect(r.asignaciones[0].aproximada).toBe(true);
  });
  it("el minuto exacto gana a la tolerancia", () => {
    const r = emparejar([e("1", "10:08"), e("2", "10:09")], [f("a.jpg", "10:09")]);
    expect(r.asignaciones[1].fotos).toHaveLength(1);
    expect(r.asignaciones[0].fotos).toHaveLength(0);
    expect(r.ambiguas).toHaveLength(0);
  });
  it("empate entre estanterías distintas = ambigua (no adivina)", () => {
    const r = emparejar([e("1", "10:08"), e("2", "10:10")], [f("a.jpg", "10:09")]);
    expect(r.ambiguas).toHaveLength(1);
    expect(r.asignaciones.every((a) => a.fotos.length === 0)).toBe(true);
  });
  it("varias fotos en el mismo minuto van a la misma entrada", () => {
    const r = emparejar([e("1", "10:08")], [f("a.jpg", "10:08"), f("b.jpg", "10:08")]);
    expect(r.asignaciones[0].fotos).toHaveLength(2);
  });
  it("fotos sin hora se listan aparte", () => {
    const r = emparejar([e("1", "10:08")], [f("a.jpg", null, null)]);
    expect(r.fotosSinHora).toEqual(["a.jpg"]);
    expect(r.entradasSinFoto).toHaveLength(1);
  });
  it("filtra por fecha de inspección", () => {
    const r = emparejar([e("1", "10:08")], [f("a.jpg", "10:08", "2026-11-20")], { fecha: "2026-11-22" });
    expect(r.asignaciones[0].fotos).toHaveLength(0);
  });
  it("rechaza horas inválidas", () => {
    expect(() => emparejar([e("1", "25:99")], [f("a.jpg", "10:00")])).toThrow();
  });
});
