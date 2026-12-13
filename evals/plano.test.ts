import { describe, it, expect } from "vitest";
import { spawnSync } from "node:child_process";
import { readFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { generarPlano, prepararPlano, type OpcionesPlano } from "../src/lib/plano";

const py = ["python3", "python"].find((p) => spawnSync(p, ["-c", "import ezdxf"]).status === 0);
const base = () => JSON.parse(readFileSync("planos/instalacion_ejemplo.json", "utf8"));
const dir = mkdtempSync(join(tmpdir(), "gsa-t-"));

function dibujar(inst: unknown, nombre: string, hoja: Partial<OpcionesPlano> = {}) {
  const salida = join(dir, `${nombre}.dxf`);
  const r = generarPlano(inst, { salidaDxf: salida, toleranciaMm: 20, ...hoja });
  const i = spawnSync(py!, ["planos/inspeccionar_dxf.py", salida], { encoding: "utf8" });
  return { r, d: JSON.parse(i.stdout) as any };
}

describe("preparación del plano (sin Python)", () => {
  it("los daños llegan ya clasificados y la ubicación sin verificar se marca", () => {
    const e = prepararPlano(base(), 20);
    const h = e.filas[0].hallazgos[0];
    expect(h.nivel_riesgo).toBe("ambar");
    expect(h.ubicacion_verificada).toBe(false);
    expect(e.borrador).toBe(true);
  });
  it("exige tolerancia válida (la fija el inspector)", () => {
    expect(() => prepararPlano(base(), -1)).toThrow();
    expect(() => prepararPlano(base(), Number.NaN)).toThrow();
  });
});

describe.skipIf(!py)("DXF generado (necesita Python con ezdxf)", () => {
  it("es DXF R2013, en mm, sin errores de auditoría y con las capas GSA", () => {
    const { d } = dibujar(base(), "ok");
    expect(d.version).toBe("AC1027");
    expect(d.unidades).toBe(4);
    expect(d.errores_auditoria).toBe(0);
    for (const capa of ["GSA-NAVE", "GSA-ESTANTERIAS", "GSA-BASTIDORES", "GSA-COTAS"]) expect(Object.keys(d.capas)).toContain(capa);
  });

  it("dibuja la fila en sus coordenadas y el daño en el centro de su módulo, en trazos por ubicación pendiente", () => {
    const { d } = dibujar(base(), "pos");
    const fila = d.polilineas.find((p: any) => p.capa === "GSA-ESTANTERIAS");
    expect(fila.bbox).toEqual([3000, 2500, 16500, 3600]); // 5 módulos x 2700 mm, fondo 1100 mm
    const marcador = d.circulos.find((c: any) => c.capa === "GSA-DANO-AMBAR" && c.y > 0 && c.r > 200); // la leyenda queda bajo el origen
    expect([marcador.x, marcador.y]).toEqual([9750, 3050]); // centro del módulo 3
    expect(marcador.trazos).toBe(true);
  });

  it("el texto de cada cota coincide con su medida (sin factor de escala)", () => {
    const { d } = dibujar(base(), "cotas");
    const medidas = d.cotas.map((c: any) => c.medida).sort((a: number, b: number) => a - b);
    expect(medidas).toEqual([3000, 13500, 23500, 40000]);
    for (const c of d.cotas) expect(c.texto.join("")).toContain(String(Math.round(c.medida)));
    for (const c of d.cotas) expect(c.texto.join("")).not.toContain(String(Math.round(c.medida) * 100));
  });

  it("el cajetín dice BORRADOR mientras nadie lo haya revisado", () => {
    const { d, r } = dibujar(base(), "bor");
    expect(r.borrador).toBe(true);
    expect(d.hojas[0].textos.some((t: string) => t.includes("BORRADOR"))).toBe(true);
  });

  it("una fila girada 90° ocupa el rectángulo girado", () => {
    const inst = base();
    inst.filas[0].orientacion_grados = 90;
    const { d } = dibujar(inst, "rot");
    const fila = d.polilineas.find((p: any) => p.capa === "GSA-ESTANTERIAS");
    expect(fila.bbox).toEqual([3000 - 1100, 2500, 3000, 2500 + 13500]);
  });

  it("una fila sin dimensiones no se inventa: cruz y aviso", () => {
    const inst = base();
    inst.filas[0].fondo_bastidor_mm = { valor: null, fuente: "pendiente" };
    const { d, r } = dibujar(inst, "pend");
    expect(d.polilineas.some((p: any) => p.capa === "GSA-ESTANTERIAS")).toBe(false);
    expect(Object.keys(d.capas)).toContain("GSA-PENDIENTE");
    expect(r.avisos.join(" ")).toMatch(/faltan módulos, largo de módulo o fondo/);
  });

  it("las cotas que no suman van a la capa de revisión y avisan", () => {
    const inst = base();
    inst.cadenas_cotas[0].total_medido_mm = 41000;
    const { d, r } = dibujar(inst, "nosuma");
    expect(Object.keys(d.capas)).toContain("GSA-COTAS-REVISAR");
    expect(d.textos.some((t: string) => t.includes("NO SUMA"))).toBe(true);
    expect(r.avisos.join(" ")).toMatch(/NO SUMAN/);
  });

  describe("hoja y escala", () => {
    const ESCALAS = [1, 2, 5, 10, 20, 25, 50, 75, 100, 125, 150, 200, 250, 300, 400, 500, 600, 750, 1000, 1250, 1500, 2000, 2500, 3000, 4000, 5000, 10000];
    const escalaDe = (h: any) => Math.round(h.ventana.vista_alto / h.ventana.tam[1]);

    it.each([
      ["A4", "horizontal", [297, 210]], ["A4", "vertical", [210, 297]], ["A3", "horizontal", [420, 297]],
      ["A2", "horizontal", [594, 420]], ["A1", "vertical", [594, 841]],
    ] as const)("%s %s: papel de %j, escala normalizada y todo el dibujo dentro de la ventana", (formato, orientacion, papel) => {
      const { d, r } = dibujar(base(), `h-${formato}-${orientacion}`, { formato, orientacion });
      const h = d.hojas[0];
      expect(h.papel).toEqual(papel);
      const S = escalaDe(h);
      expect(ESCALAS).toContain(S);
      expect(r.escala).toBe(`1:${S}`);
      expect(r.ajusta).toBe(true);
      const [vx, vy] = h.ventana.vista_centro, [w, al] = h.ventana.tam;
      const [x0, y0, x1, y1] = d.extension_modelo;
      expect(x0).toBeGreaterThanOrEqual(vx - (w * S) / 2);
      expect(x1).toBeLessThanOrEqual(vx + (w * S) / 2);
      expect(y0).toBeGreaterThanOrEqual(vy - (al * S) / 2);
      expect(y1).toBeLessThanOrEqual(vy + (al * S) / 2);
      expect(h.textos.some((t: string) => t.includes(`ESCALA 1:${S}`))).toBe(true);
    });

    it("es la mayor escala normalizada en la que cabe: forzar la inmediata anterior ya no cabe", () => {
      const { d } = dibujar(base(), "max", { formato: "A3", orientacion: "horizontal" });
      const S = escalaDe(d.hojas[0]);
      const anterior = ESCALAS[ESCALAS.indexOf(S) - 1];
      const { r } = dibujar(base(), "max-ant", { formato: "A3", orientacion: "horizontal", escala: anterior });
      expect(r.ajusta).toBe(false);
    });

    it("una hoja mayor da una escala igual o más grande (denominador menor o igual)", { timeout: 30000 }, () => {
      const s = (f: "A4" | "A3" | "A2" | "A1") => escalaDe(dibujar(base(), `m-${f}`, { formato: f, orientacion: "horizontal" }).d.hojas[0]);
      expect(s("A1")).toBeLessThanOrEqual(s("A2"));
      expect(s("A2")).toBeLessThanOrEqual(s("A3"));
      expect(s("A3")).toBeLessThanOrEqual(s("A4"));
    });

    it("orientación automática: elige la que deja el dibujo más grande", { timeout: 30000 }, () => {
      const auto = dibujar(base(), "auto", { formato: "A4" });
      const h = escalaDe(dibujar(base(), "a4h", { formato: "A4", orientacion: "horizontal" }).d.hojas[0]);
      const v = escalaDe(dibujar(base(), "a4v", { formato: "A4", orientacion: "vertical" }).d.hojas[0]);
      expect(escalaDe(auto.d.hojas[0])).toBe(Math.min(h, v));
    });

    it("el texto mide 2,5 mm en papel a cualquier escala", () => {
      const a = dibujar(base(), "t-a4", { formato: "A4", orientacion: "horizontal" });
      const b = dibujar(base(), "t-a1", { formato: "A1", orientacion: "horizontal" });
      for (const x of [a, b]) {
        const S = escalaDe(x.d.hojas[0]);
        expect(x.d.altura_texto_modelo / S).toBeCloseTo(2.5, 1);
      }
    });

    it("escala forzada que no cabe: se avisa y no se oculta", () => {
      const { r } = dibujar(base(), "forzada", { formato: "A4", orientacion: "horizontal", escala: 50 });
      expect(r.escala).toBe("1:50");
      expect(r.ajusta).toBe(false);
      expect(r.avisos.join(" ")).toMatch(/no cabe en A4 horizontal a la escala 1:50 forzada/);
    });

    it("formato o escala inválidos se rechazan", () => {
      expect(() => generarPlano(base(), { salidaDxf: join(dir, "x.dxf"), toleranciaMm: 20, formato: "A0" as any })).toThrow(/Formato desconocido/);
      expect(() => generarPlano(base(), { salidaDxf: join(dir, "x.dxf"), toleranciaMm: 20, escala: 0 })).toThrow(/escala/);
    });
  });
});
