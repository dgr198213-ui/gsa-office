import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { importarCandidatas, parseCsv } from "../src/lib/candidatas";
import { buscarReglas, cargarCatalogo } from "../src/lib/rules";

const csv = readFileSync("rules/ejemplo_tabla_notebook.csv", "utf8");

describe("importador de candidatas del Notebook", () => {
  it("lee comillas y comas dentro de campos", () => {
    expect(parseCsv('a,b\n"x, y","dijo ""hola"""\n')).toEqual([["a", "b"], ["x, y", 'dijo "hola"']]);
  });
  const c = importarCandidatas(csv);
  it("importa las filas y detecta lo incompleto", () => {
    expect(c).toHaveLength(3);
    expect(c[0].faltantes).toEqual(["pagina"]);     // tiene apartado y cita
    expect(c[1].completa).toBe(true);               // apartado, cita y página
    expect(c[2].faltantes).toEqual(["apartado", "pagina"]);
  });
  it("marca la norma de diseño como fuera de alcance ITE", () => {
    expect(c.every((x) => x.alcance_sugerido === "diseno")).toBe(true);
    expect(c[0].avisos.join()).toContain("diseño");
  });
  it("las candidatas no entran al catálogo ni a la búsqueda del agente", () => {
    const antes = cargarCatalogo().reglas.length;
    expect(antes).toBe(41);
    expect(buscarReglas({ texto: "control producción fábrica" }).filter((r) => /producci[oó]n en f[aá]brica|FPC/i.test(r.texto))).toHaveLength(0);
  });
  it("rechaza un CSV sin las columnas esperadas", () => {
    expect(() => importarCandidatas("a,b\n1,2\n")).toThrow(/Falta la columna/);
  });
});
