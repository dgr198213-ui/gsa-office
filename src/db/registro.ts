/**
 * Registro local de inspecciones. SQLite en un único archivo (por defecto ./datos/gsa.sqlite, fuera de git).
 * Determinista: no llama a ningún modelo. Las confirmaciones las pone una persona.
 */
import Database from "better-sqlite3";
import { readFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Instalacion, type Instalacion as InstalacionT } from "../core/instalacion";
import { clasificarDeformacion } from "../lib/clasificacion";
import { plantillaFicha, resumirFicha, Resultado, normalizarSistema, type PuntoEstado, type ResumenFicha } from "../lib/fichas";

const SCHEMA = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), "schema.sql"), "utf8");

export type Db = Database.Database;

export function abrir(ruta = process.env.GSA_DB ?? "datos/gsa.sqlite"): Db {
  if (ruta !== ":memory:") mkdirSync(dirname(resolve(ruta)), { recursive: true });
  const db = new Database(ruta);
  db.pragma("journal_mode = WAL");
  const previa = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='inspeccion'").get();
  if (previa && !(db.prepare("PRAGMA table_info(inspeccion)").all() as { name: string }[]).some((c) => c.name === "tipo_sistema")) {
    throw new Error("La base es de una versión anterior del esquema (sin tipo_sistema). Si aún no tiene datos reales, bórrala; si los tiene, hay que migrarla.");
  }
  db.exec(SCHEMA);
  return db;
}

const SEMANAS_AMBAR = 4; // NTP 852 / EN 15635 (diagrama de actuación): sin reparar en 4 semanas, pasa a rojo. sin_verificar.

function sumarDias(iso: string, dias: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

export interface ImportarOpciones { cliente: string; nave: string; instalacion: string; carpeta?: string }

/** Importa una instalación v2.0 ya validada con zod. Reimportar la misma referencia se rechaza (no pisa datos). */
export function importarInspeccion(db: Db, bruto: unknown, o: ImportarOpciones): number {
  const inst: InstalacionT = Instalacion.parse(bruto);
  const m = inst.metadatos;
  const tx = db.transaction(() => {
    db.prepare("INSERT OR IGNORE INTO cliente(nombre) VALUES (?)").run(o.cliente);
    const cli = db.prepare("SELECT id FROM cliente WHERE nombre=?").get(o.cliente) as { id: number };
    db.prepare("INSERT OR IGNORE INTO nave(cliente_id,nombre) VALUES (?,?)").run(cli.id, o.nave);
    const nav = db.prepare("SELECT id FROM nave WHERE cliente_id=? AND nombre=?").get(cli.id, o.nave) as { id: number };
    db.prepare("INSERT OR IGNORE INTO instalacion(nave_id,nombre) VALUES (?,?)").run(nav.id, o.instalacion);
    const ins = db.prepare("SELECT id FROM instalacion WHERE nave_id=? AND nombre=?").get(nav.id, o.instalacion) as { id: number };

    const estado = m.estado_revision === "revisado" ? "revisada" : m.estado_revision === "pendiente_verificacion_campo" ? "pendiente_verificacion" : "borrador";
    const r = db.prepare(
      `INSERT INTO inspeccion(instalacion_id,tipo_sistema,referencia,fecha,carpeta,estado,revisado_por,fecha_revision,datos_json)
       VALUES (?,'SYS-01',?,?,?,?,?,?,?)`,
    ).run(ins.id, m.id, m.fecha_levantamiento, o.carpeta ?? null, estado, m.revisado_por ?? null, m.fecha_revision ?? null, JSON.stringify(inst));
    const inspId = Number(r.lastInsertRowid);

    crearPuntosFicha(db, inspId, "SYS-01");
    const insH = db.prepare(
      `INSERT INTO hallazgo(inspeccion_id,fila,modulo,nivel,elemento,tipo,direccion,desviacion_mm,longitud_regla_mm,foto_archivo,foto_hora,nota,nivel_riesgo,reglas,limite_reparacion)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    );
    for (const f of inst.filas) {
      for (const h of f.hallazgos) {
        let riesgo: string | null = null, reglas: string | null = null;
        if ((h.elemento === "puntal" || h.elemento === "celosia") && h.tipo === "deformacion" && h.desviacion_mm !== undefined) {
          const c = clasificarDeformacion({ elemento: h.elemento, direccion: h.direccion, desviacion_mm: h.desviacion_mm, longitud_regla_mm: h.longitud_regla_mm });
          riesgo = c.nivel; reglas = c.reglas.join(",");
        }
        const limite = riesgo === "ambar" ? sumarDias(m.fecha_levantamiento, SEMANAS_AMBAR * 7) : null;
        insH.run(inspId, f.id, h.modulo, h.nivel ?? null, h.elemento, h.tipo, h.direccion ?? null, h.desviacion_mm ?? null,
          h.longitud_regla_mm ?? null, h.foto?.archivo ?? null, h.foto?.hora ?? null, h.nota ?? null, riesgo, reglas, limite);
      }
    }
    return inspId;
  });
  return tx();
}

export function importarArchivo(db: Db, rutaJson: string, o: ImportarOpciones): number {
  return importarInspeccion(db, JSON.parse(readFileSync(rutaJson, "utf8")), o);
}

/** Una persona confirma la clasificación de un hallazgo. El sistema nunca lo hace por sí solo. */
export function confirmarHallazgo(db: Db, hallazgoId: number, persona: string, fecha: string): void {
  if (!persona.trim()) throw new Error("La confirmación exige el nombre de quien confirma");
  const r = db.prepare("UPDATE hallazgo SET confirmado_por=?, fecha_confirmacion=? WHERE id=?").run(persona.trim(), fecha, hallazgoId);
  if (r.changes === 0) throw new Error(`Hallazgo inexistente: ${hallazgoId}`);
}

export function marcarReparado(db: Db, hallazgoId: number, fecha: string): void {
  const r = db.prepare("UPDATE hallazgo SET reparado_el=? WHERE id=?").run(fecha, hallazgoId);
  if (r.changes === 0) throw new Error(`Hallazgo inexistente: ${hallazgoId}`);
}

export interface Alerta { tipo: "ambar_vencido" | "ambar_proximo" | "rojo_sin_cerrar" | "ite_vencida" | "ite_proxima"; detalle: string; ref: string }

/** Alertas a fecha `hoy`. Solo avisa; no decide ni cambia datos. */
export function alertas(db: Db, hoy: string, diasAviso = 14): Alerta[] {
  const out: Alerta[] = [];
  const ambar = db.prepare(
    `SELECT h.id, h.fila, h.modulo, h.limite_reparacion l, i.referencia r FROM hallazgo h JOIN inspeccion i ON i.id=h.inspeccion_id
     WHERE h.nivel_riesgo='ambar' AND h.reparado_el IS NULL AND h.limite_reparacion IS NOT NULL`,
  ).all() as { id: number; fila: string; modulo: number; l: string; r: string }[];
  for (const a of ambar) {
    const txt = `${a.r} fila ${a.fila} módulo ${a.modulo}: límite de reparación ${a.l}`;
    if (a.l < hoy) out.push({ tipo: "ambar_vencido", detalle: `${txt} (vencido: pasa a rojo)`, ref: String(a.id) });
    else if (sumarDias(hoy, diasAviso) >= a.l) out.push({ tipo: "ambar_proximo", detalle: txt, ref: String(a.id) });
  }
  const rojos = db.prepare(
    `SELECT h.id, h.fila, h.modulo, i.referencia r FROM hallazgo h JOIN inspeccion i ON i.id=h.inspeccion_id
     WHERE h.nivel_riesgo='rojo' AND h.reparado_el IS NULL`,
  ).all() as { id: number; fila: string; modulo: number; r: string }[];
  for (const x of rojos) out.push({ tipo: "rojo_sin_cerrar", detalle: `${x.r} fila ${x.fila} módulo ${x.modulo}: rojo sin reparación registrada`, ref: String(x.id) });
  const ites = db.prepare(
    `SELECT referencia r, proxima_ite p FROM inspeccion WHERE proxima_ite IS NOT NULL`,
  ).all() as { r: string; p: string }[];
  for (const t of ites) {
    if (t.p < hoy) out.push({ tipo: "ite_vencida", detalle: `${t.r}: ITE prevista ${t.p}`, ref: t.r });
    else if (sumarDias(hoy, diasAviso * 2) >= t.p) out.push({ tipo: "ite_proxima", detalle: `${t.r}: ITE prevista ${t.p}`, ref: t.r });
  }
  return out;
}

/** Historial de una instalación, de la más reciente a la más antigua. */
export function historial(db: Db, instalacionId: number) {
  return db.prepare(
    `SELECT i.id, i.referencia, i.fecha, i.estado,
            SUM(h.nivel_riesgo='rojo') rojos, SUM(h.nivel_riesgo='ambar') ambares, SUM(h.nivel_riesgo='verde') verdes, COUNT(h.id) hallazgos
     FROM inspeccion i LEFT JOIN hallazgo h ON h.inspeccion_id=i.id WHERE i.instalacion_id=? GROUP BY i.id ORDER BY i.fecha DESC`,
  ).all(instalacionId);
}

function crearPuntosFicha(db: Db, inspeccionId: number, sistema: string): void {
  const pl = plantillaFicha(sistema);
  db.prepare("INSERT INTO ficha(inspeccion_id) VALUES (?)").run(inspeccionId);
  const ins = db.prepare("INSERT INTO punto_ficha(inspeccion_id,n,texto) VALUES (?,?,?)");
  for (const p of pl.puntos) ins.run(inspeccionId, p.n, p.texto);
}

export interface NuevaFicha extends ImportarOpciones { sistema: string; referencia: string; fecha: string }

/** Inspección de cualquier sistema SYS-01..20 solo con ficha (sin esquema de instalación). */
export function crearInspeccionFicha(db: Db, o: NuevaFicha): number {
  const sistema = normalizarSistema(o.sistema);
  plantillaFicha(sistema); // valida el sistema
  const tx = db.transaction(() => {
    db.prepare("INSERT OR IGNORE INTO cliente(nombre) VALUES (?)").run(o.cliente);
    const cli = db.prepare("SELECT id FROM cliente WHERE nombre=?").get(o.cliente) as { id: number };
    db.prepare("INSERT OR IGNORE INTO nave(cliente_id,nombre) VALUES (?,?)").run(cli.id, o.nave);
    const nav = db.prepare("SELECT id FROM nave WHERE cliente_id=? AND nombre=?").get(cli.id, o.nave) as { id: number };
    db.prepare("INSERT OR IGNORE INTO instalacion(nave_id,nombre) VALUES (?,?)").run(nav.id, o.instalacion);
    const ins = db.prepare("SELECT id FROM instalacion WHERE nave_id=? AND nombre=?").get(nav.id, o.instalacion) as { id: number };
    const r = db.prepare("INSERT INTO inspeccion(instalacion_id,tipo_sistema,referencia,fecha,carpeta,estado) VALUES (?,?,?,?,?,'borrador')")
      .run(ins.id, sistema, o.referencia, o.fecha, o.carpeta ?? null);
    const id = Number(r.lastInsertRowid);
    crearPuntosFicha(db, id, sistema);
    return id;
  });
  return tx();
}

export interface DatosPunto { gravedad?: string; observacion?: string; evidencia?: string; accion?: string; responsable_plazo?: string }

/** Registra el resultado de un punto de la ficha. Lo rellena una persona (o se propone y ella confirma). */
export function registrarPunto(db: Db, inspeccionId: number, n: number, resultado: string, d: DatosPunto = {}): void {
  const res = Resultado.parse(resultado.toUpperCase());
  const r = db.prepare(
    `UPDATE punto_ficha SET resultado=?, gravedad=?, observacion=?, evidencia=?, accion=?, responsable_plazo=? WHERE inspeccion_id=? AND n=?`,
  ).run(res, d.gravedad ?? null, d.observacion ?? null, d.evidencia ?? null, d.accion ?? null, d.responsable_plazo ?? null, inspeccionId, n);
  if (r.changes === 0) throw new Error(`No existe el punto ${n} en la inspección ${inspeccionId}`);
}

export function puntosFicha(db: Db, inspeccionId: number) {
  return db.prepare("SELECT * FROM punto_ficha WHERE inspeccion_id=? ORDER BY n").all(inspeccionId) as (PuntoEstado & { texto: string })[];
}

export function resumenFicha(db: Db, inspeccionId: number): ResumenFicha {
  return resumirFicha(puntosFicha(db, inspeccionId));
}

/** Cierre de la ficha: exige que todos los puntos tengan resultado y el nombre de quien valida. */
export function validarFicha(db: Db, inspeccionId: number, persona: string, fecha: string): void {
  if (!persona.trim()) throw new Error("La validación exige el nombre de quien valida");
  const r = resumenFicha(db, inspeccionId);
  if (!r.completa) throw new Error(`No se puede validar: ${r.sinResultado} punto(s) sin resultado`);
  db.prepare("UPDATE ficha SET validado_por=?, fecha_validacion=? WHERE inspeccion_id=?").run(persona.trim(), fecha, inspeccionId);
}
