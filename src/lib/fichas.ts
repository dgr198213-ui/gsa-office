/**
 * Fichas de inspección por tipo de sistema (SYS-01..SYS-20). Estructura copiada de las maquetas de GSA.
 * Determinista y sin LLM. Las maquetas no traen criterios normativos: aquí solo hay puntos a comprobar.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

export const Resultado = z.enum(["OK", "NC", "NA", "NV"]);
export type Resultado = z.infer<typeof Resultado>;

const Punto = z.object({ n: z.number().int().positive(), texto: z.string().min(1) });
const Sistema = z.object({
  nombre: z.string(), familia: z.string(), marco_a_consultar: z.string(),
  criterio: z.enum(["catalogo_ite_sin_verificar", "sin_criterio_verificado"]),
  fuera_de_normas_de_estanterias: z.boolean(),
  puntos_especificos: z.array(Punto).min(1),
});
const Fichas = z.object({
  version: z.string(), origen: z.string(), resultados: z.array(Resultado), gravedad: z.string(),
  cabecera: z.array(z.string()), cierre: z.array(z.string()),
  puntos_comunes: z.array(Punto).length(7),
  sistemas: z.record(z.string().regex(/^SYS-\d{2}$/), Sistema),
  reglas_por_punto: z.record(z.string().regex(/^SYS-\d{2}$/), z.record(z.string(), z.array(z.string().regex(/^ITE-\d{3,}$/)))).default({}),
});
export type Fichas = z.infer<typeof Fichas>;

let cache: Fichas | null = null;
export function cargarFichas(): Fichas {
  if (cache) return cache;
  const dir = process.env.GSA_FICHAS_DIR ?? join(process.cwd(), "fichas");
  cache = Fichas.parse(JSON.parse(readFileSync(join(dir, "fichas_sys.v0.1.json"), "utf8")));
  return cache;
}

export const normalizarSistema = (s: string) => s.trim().toUpperCase();

export interface PlantillaFicha {
  sistema: string; nombre: string; familia: string; marco_a_consultar: string;
  criterio: "catalogo_ite_sin_verificar" | "sin_criterio_verificado";
  aviso: string;
  cabecera: string[]; puntos: { n: number; texto: string; reglas_relacionadas: string[] }[]; cierre: string[]; gravedad: string;
}

export function plantillaFicha(sistema: string, f = cargarFichas()): PlantillaFicha {
  const id = normalizarSistema(sistema);
  const s = f.sistemas[id];
  if (!s) throw new Error(`Sistema desconocido: ${sistema} (SYS-01..SYS-20)`);
  const avisos: string[] = [];
  if (s.criterio === "sin_criterio_verificado") avisos.push("No hay criterios normativos verificados para este sistema: solo se registra lo observado, sin clasificar con reglas de estanterías convencionales.");
  if (s.fuera_de_normas_de_estanterias) avisos.push("Fuera del ámbito de las normas de estanterías: no usar EN 15512/15620/15629/15635 ni la NTP 852 para valorar este equipo; derivar a especialista según la normativa propia.");
  return {
    sistema: id, nombre: s.nombre, familia: s.familia, marco_a_consultar: s.marco_a_consultar, criterio: s.criterio,
    aviso: avisos.join(" "), cabecera: f.cabecera,
    puntos: [...f.puntos_comunes, ...s.puntos_especificos].map((p) => ({ ...p, reglas_relacionadas: f.reglas_por_punto[id]?.[String(p.n)] ?? [] })), cierre: f.cierre, gravedad: f.gravedad,
  };
}

export interface PuntoEstado { n: number; resultado: Resultado | null; gravedad?: string | null; observacion?: string | null; evidencia?: string | null }

export interface ResumenFicha {
  total: number; OK: number; NC: number; NA: number; NV: number; sinResultado: number;
  avisos: string[]; completa: boolean;
}

/** Resumen de la ficha como el de las maquetas (OK/NC/NA/NV). Los avisos son sugerencias de revisión, no reglas de GSA. */
export function resumirFicha(puntos: PuntoEstado[]): ResumenFicha {
  const r: ResumenFicha = { total: puntos.length, OK: 0, NC: 0, NA: 0, NV: 0, sinResultado: 0, avisos: [], completa: false };
  for (const p of puntos) {
    if (p.resultado === null) { r.sinResultado++; continue; }
    r[p.resultado]++;
    if (p.resultado === "NC") {
      if (!p.gravedad?.trim()) r.avisos.push(`Punto ${p.n}: NC sin gravedad indicada`);
      if (!p.evidencia?.trim()) r.avisos.push(`Punto ${p.n}: NC sin evidencia (foto ID)`);
      if (!p.observacion?.trim()) r.avisos.push(`Punto ${p.n}: NC sin observación o medición`);
    }
  }
  if (r.sinResultado) r.avisos.unshift(`${r.sinResultado} punto(s) sin resultado: marcar OK, NC, NA o NV`);
  r.completa = r.sinResultado === 0;
  return r;
}
