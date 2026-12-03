/**
 * Aplica las decisiones de una PERSONA al catálogo. El agente nunca marca una regla como verificada por su cuenta:
 * solo esta función, con nombre y fecha de quien verifica.
 *   correcta  -> estado "verificada" (con verificada_por y fecha_verificacion)
 *   corregir  -> se reemplaza el texto (y opcionalmente la severidad); queda "en_revision" hasta una nueva comprobación
 *   descartar -> estado "obsoleta"
 */
import { Catalogo, Severidad } from "../../rules/schema";
import { parseCsv } from "./candidatas";

export type Decision = { id: string; decision: "correcta" | "corregir" | "descartar"; texto_corregido?: string; severidad_corregida?: string; notas?: string };

export function leerDecisiones(csv: string): Decision[] {
  const filas = parseCsv(csv);
  if (filas.length < 2) return [];
  const cab = filas[0].map((c) => c.trim().toLowerCase());
  const idx = (n: string) => cab.indexOf(n);
  for (const n of ["id", "decision"]) if (idx(n) < 0) throw new Error(`Falta la columna '${n}'`);
  const out: Decision[] = [];
  for (const f of filas.slice(1)) {
    const d = (f[idx("decision")] ?? "").trim().toLowerCase();
    if (!d) continue; // fila sin decisión: se deja la regla como está
    if (!["correcta", "corregir", "descartar"].includes(d)) throw new Error(`Decisión no válida para ${f[idx("id")]}: '${d}' (usa correcta, corregir o descartar)`);
    out.push({
      id: f[idx("id")].trim().toUpperCase(), decision: d as Decision["decision"],
      texto_corregido: (f[idx("texto_corregido")] ?? "").trim() || undefined,
      severidad_corregida: (f[idx("severidad_corregida")] ?? "").trim() || undefined,
      notas: (f[idx("notas")] ?? "").trim() || undefined,
    });
  }
  return out;
}

export function aplicarVerificacion(cat: Catalogo, decisiones: Decision[], opts: { por: string; fecha: string }) {
  if (!opts.por.trim()) throw new Error("Hay que indicar quién verifica (nombre y apellidos).");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(opts.fecha)) throw new Error("La fecha debe ser AAAA-MM-DD.");
  const reglas = structuredClone(cat.reglas);
  const resumen = { verificadas: 0, corregidas: 0, descartadas: 0 };
  const vistos = new Set<string>();
  for (const d of decisiones) {
    if (vistos.has(d.id)) throw new Error(`Decisión duplicada para ${d.id}`);
    vistos.add(d.id);
    const r = reglas.find((x) => x.id === d.id);
    if (!r) throw new Error(`La regla ${d.id} no existe en el catálogo`);
    const nota = d.notas ? ` [Verificación ${opts.fecha}: ${d.notas}]` : "";
    if (d.severidad_corregida) {
      const s = Severidad.safeParse(d.severidad_corregida);
      if (!s.success) throw new Error(`Severidad no válida para ${d.id}: '${d.severidad_corregida}'`);
      r.severidad = s.data;
    }
    if (d.decision === "correcta") {
      r.estado = "verificada"; r.verificada_por = opts.por.trim(); r.fecha_verificacion = opts.fecha; resumen.verificadas++;
    } else if (d.decision === "corregir") {
      if (!d.texto_corregido) throw new Error(`${d.id}: 'corregir' exige texto_corregido`);
      r.texto = d.texto_corregido; r.estado = "en_revision"; delete r.verificada_por; delete r.fecha_verificacion; resumen.corregidas++;
    } else {
      r.estado = "obsoleta"; delete r.verificada_por; delete r.fecha_verificacion; resumen.descartadas++;
    }
    if (nota) r.notas = (r.notas ?? "") + nota;
  }
  return { catalogo: Catalogo.parse({ version: cat.version, reglas }), resumen };
}
