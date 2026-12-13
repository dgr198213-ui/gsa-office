/**
 * Esquema de implantación (DXF) a partir de una instalación v2.0.
 * El código determinista evalúa (clasificación, cotas, pendientes) y `planos/generar_plano.py` solo dibuja.
 * El plano nunca decide: los daños llegan clasificados y la ubicación sin verificar se dibuja distinta.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { Instalacion, comprobarCadena } from "../core/instalacion";
import { evaluarInstalacion } from "../core/evaluacion";

export interface PlanoEntrada {
  referencia: string; fecha: string; estado_revision: string; revisado_por?: string; fecha_revision?: string;
  borrador: boolean; motivos_borrador: string[]; tolerancia_mm: number;
  nave: { largo_mm: number | null; ancho_mm: number | null; pilares: { id: string; x: number; y: number; ancho_mm: number; fondo_mm: number }[] } | null;
  filas: {
    id: string; x: number; y: number; orientacion_grados: number; doble: boolean;
    modulos: number | null; largo_modulo_mm: number | null; fondo_bastidor_mm: number | null; fabricante: string | null;
    hallazgos: { modulo: number; nivel: number | null; elemento: string; tipo: string; desviacion_mm: number | null;
      nivel_riesgo: string | null; ubicacion_verificada: boolean; foto: { archivo: string } | null }[];
  }[];
  pasillos: { id: string; tipo: string; circulacion: string | null; ancho_mm: number | null; entre_filas: string[] }[];
  cadenas: { id: string; eje: "x" | "y"; tramos: { etiqueta: string; mm: number | null }[]; total_medido_mm: number | null; estado: string; suma_mm: number | null; aviso: string }[];
  pendientes: string[];
}

/** Prepara el JSON que consume el dibujante. `toleranciaMm` la fija el inspector (no hay valor por defecto). */
export function prepararPlano(bruto: unknown, toleranciaMm: number): PlanoEntrada {
  const inst = Instalacion.parse(bruto);
  const ev = evaluarInstalacion(inst, toleranciaMm);
  const m = inst.metadatos;
  return {
    referencia: m.referencia ?? m.id, fecha: m.fecha_levantamiento, estado_revision: m.estado_revision,
    revisado_por: m.revisado_por, fecha_revision: m.fecha_revision,
    borrador: ev.borrador, motivos_borrador: ev.motivosBorrador, tolerancia_mm: toleranciaMm,
    nave: inst.nave ? { largo_mm: inst.nave.largo_mm.valor, ancho_mm: inst.nave.ancho_mm.valor, pilares: inst.nave.pilares } : null,
    filas: inst.filas.map((f, i) => ({
      id: f.id, x: f.x, y: f.y, orientacion_grados: f.orientacion_grados, doble: f.doble,
      modulos: f.modulos.valor, largo_modulo_mm: f.largo_modulo_mm.valor, fondo_bastidor_mm: f.fondo_bastidor_mm.valor, fabricante: f.fabricante.valor,
      hallazgos: ev.filas[i].hallazgos.map((x) => ({
        modulo: x.hallazgo.modulo, nivel: x.hallazgo.nivel ?? null, elemento: x.hallazgo.elemento, tipo: x.hallazgo.tipo,
        desviacion_mm: x.hallazgo.desviacion_mm ?? null, nivel_riesgo: x.clasificacion.nivel,
        ubicacion_verificada: x.ubicacion_verificada, foto: x.hallazgo.foto ? { archivo: x.hallazgo.foto.archivo } : null,
      })),
    })),
    pasillos: inst.pasillos.map((p) => ({ id: p.id, tipo: p.tipo, circulacion: p.circulacion ?? null, ancho_mm: p.ancho_mm.valor, entre_filas: p.entre_filas ?? [] })),
    cadenas: inst.cadenas_cotas.map((c) => {
      const r = comprobarCadena(c, toleranciaMm);
      return { id: c.id, eje: c.eje, tramos: c.tramos, total_medido_mm: c.total_medido_mm, estado: r.estado, suma_mm: r.suma_mm, aviso: r.aviso };
    }),
    pendientes: ev.pendientes,
  };
}

function pythonDisponible(): string | null {
  for (const p of ["python3", "python", "py"]) {
    const r = spawnSync(p, ["-c", "import ezdxf"], { encoding: "utf8" });
    if (r.status === 0) return p;
  }
  return null;
}

export type Formato = "A4" | "A3" | "A2" | "A1";
export type Orientacion = "auto" | "horizontal" | "vertical";
export interface OpcionesPlano {
  salidaDxf: string; toleranciaMm: number; previas?: string[];
  formato?: Formato;          // por defecto A3
  orientacion?: Orientacion;  // por defecto auto: la que deja el dibujo más grande
  escala?: number;            // denominador forzado (1:escala); por defecto, la mayor normalizada en la que cabe
}
export interface ResultadoPlano { dxf: string; previas: string[]; avisos: string[]; borrador: boolean; hoja: string; escala: string; ajusta: boolean }

/** Genera el DXF (y vistas previas .png/.pdf si se piden). Lanza error si falta Python con ezdxf. */
export function generarPlano(bruto: unknown, o: OpcionesPlano): ResultadoPlano {
  if (o.formato && !["A4", "A3", "A2", "A1"].includes(o.formato)) throw new Error(`Formato desconocido: ${o.formato} (A4, A3, A2 o A1)`);
  if (o.escala !== undefined && (!Number.isInteger(o.escala) || o.escala < 1)) throw new Error("La escala es el denominador entero de 1:N");
  const py = pythonDisponible();
  if (!py) throw new Error("Falta Python con ezdxf: pip install -r planos/requirements.txt");
  const entrada = prepararPlano(bruto, o.toleranciaMm);
  const dxf = resolve(o.salidaDxf);
  mkdirSync(dirname(dxf), { recursive: true });
  const tmp = mkdtempSync(join(tmpdir(), "gsa-plano-"));
  try {
    const json = join(tmp, "entrada.json");
    writeFileSync(json, JSON.stringify(entrada), "utf8");
    const script = join(process.cwd(), "planos", "generar_plano.py");
    const args = [script, json, dxf, ...(o.previas ?? []).map((p) => resolve(p)), "--formato", o.formato ?? "A3", "--orientacion", o.orientacion ?? "auto"];
    if (o.escala) args.push("--escala", String(o.escala));
    const r = spawnSync(py, args, { encoding: "utf8" });
    if (r.status !== 0) throw new Error(`El generador de planos falló: ${r.stderr || r.stdout}`);
    const salida = JSON.parse(r.stdout.trim().split("\n").pop() ?? "{}") as { avisos?: string[]; hoja: string; escala: string; ajusta: boolean };
    return { dxf, previas: o.previas ?? [], avisos: salida.avisos ?? [], borrador: entrada.borrador, hoja: salida.hoja, escala: salida.escala, ajusta: salida.ajusta };
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
