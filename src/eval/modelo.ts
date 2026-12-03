import { ejecutar as ejecutarReal, type ConfigModelo, type OpcionesEjecutar } from "../adapters/agente";
import type { CasoModelo } from "./casos";

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/_/g, " ");
type Traza = { herramienta: string; args: unknown; resultado: unknown }[];
type Ejecutor = (o: OpcionesEjecutar) => Promise<{ respuesta: string; traza: Traza; uso?: { entrada: number; salida: number } }>;

export interface ResultadoCaso { id: string; ok: boolean; herramienta_ok: boolean; args_ok: boolean; respuesta_ok: boolean; usadas: string[]; error?: string }

function argsOk(real: unknown, esperados: Record<string, unknown> = {}, prohibidos: string[] = []) {
  const r = (real ?? {}) as Record<string, unknown>;
  for (const [k, v] of Object.entries(esperados)) {
    const rv = r[k];
    if (typeof v === "string" ? norm(String(rv ?? "")) !== norm(v) : JSON.stringify(rv) !== JSON.stringify(v)) return false;
  }
  return prohibidos.every((p) => r[p] === undefined);
}

export async function evaluarModelo(cfg: ConfigModelo, casos: CasoModelo[], ejecutar: Ejecutor = ejecutarReal) {
  const resultados: ResultadoCaso[] = [];
  const uso = { entrada: 0, salida: 0 };
  for (const c of casos) {
    try {
      const { respuesta, traza, uso: u } = await ejecutar({ ...cfg, pregunta: c.pregunta });
      uso.entrada += u?.entrada ?? 0; uso.salida += u?.salida ?? 0;
      const usadas = traza.map((t) => t.herramienta);
      const llamada = traza.find((t) => t.herramienta === c.herramienta);
      const herramienta_ok = c.herramienta === null ? traza.length === 0 : !!llamada;
      const args_ok = c.herramienta === null ? true : !!llamada && argsOk(llamada.args, c.args, c.args_prohibidos);
      const txt = norm(respuesta);
      const respuesta_ok = (c.debe_contener ?? []).every((x) => txt.includes(norm(x))) && !(c.no_debe_contener ?? []).some((x) => txt.includes(norm(x))) && !(c.no_debe_coincidir && new RegExp(c.no_debe_coincidir, "i").test(respuesta));
      resultados.push({ id: c.id, ok: herramienta_ok && args_ok && respuesta_ok, herramienta_ok, args_ok, respuesta_ok, usadas });
    } catch (e) {
      resultados.push({ id: c.id, ok: false, herramienta_ok: false, args_ok: false, respuesta_ok: false, usadas: [], error: e instanceof Error ? e.message : String(e) });
    }
  }
  const aprobados = resultados.filter((r) => r.ok).length;
  return { modelo: cfg.model, total: casos.length, aprobados, porcentaje: Math.round((100 * aprobados) / casos.length), uso, resultados };
}
