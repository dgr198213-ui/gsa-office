/** Evaluación de una instalación completa. Determinista: une clasificador, placa vs nave, cotas, pendientes y UNE 58014. */
import { z } from "zod";
import { Instalacion, Hallazgo, calcularPendientes, comprobarCadena } from "./instalacion";
import { clasificarDeformacion, clasificarDesgarro, evaluarLarguero, danoLocalizado, type Clasificacion, type Nivel } from "../lib/clasificacion";
import { compararConfiguracion } from "../lib/configuracion";
import { validacionesRequeridas } from "../lib/validacion";
import { cargarCatalogo } from "../lib/rules";

type H = z.infer<typeof Hallazgo>;

export function clasificarHallazgo(h: H): Clasificacion {
  if ((h.elemento === "puntal" || h.elemento === "celosia") && h.tipo === "desgarro_grieta") return clasificarDesgarro();
  if ((h.elemento === "puntal" || h.elemento === "celosia") && h.tipo === "deformacion") {
    if (h.desviacion_mm === undefined) return { nivel: "requiere_dato", motivo: "Falta la desviación medida (mm).", reglas: ["ITE-001"], accion: "Medir con regla de 1,0 m.", avisos: [] };
    return clasificarDeformacion({ elemento: h.elemento, direccion: h.direccion, desviacion_mm: h.desviacion_mm, longitud_regla_mm: h.longitud_regla_mm });
  }
  if (h.elemento === "larguero" || h.elemento === "conector") {
    return evaluarLarguero({
      flecha_nominal_mm: h.flecha_nominal_mm, residual_vertical_mm: h.residual_vertical_mm, residual_lateral_mm: h.residual_lateral_mm,
      conector_deformado: h.elemento === "conector" && h.tipo === "deformacion" ? true : h.conector_deformado, soldadura_grieta: h.soldadura_grieta,
    });
  }
  if (h.elemento === "clavija" && h.tipo === "ausencia") {
    return { nivel: "evaluar_caso", motivo: "Falta una clavija de seguridad.", reglas: ["ITE-013"], accion: "Reponer de inmediato (UNE-EN 15635 9.4.7).", avisos: [] };
  }
  return danoLocalizado();
}

const RANGO: Record<Nivel, number> = { rojo: 6, descargar_consultar: 5, ambar: 4, evaluar_caso: 3, requiere_dato: 2, verde: 1 };

export function evaluarInstalacion(inst: Instalacion, toleranciaMm: number) {
  const catalogo = cargarCatalogo();
  const citadas = new Set<string>();
  const bloqueos: string[] = [];

  const filas = inst.filas.map((f) => {
    const hallazgos = f.hallazgos.map((h) => {
      const moduloVerificado = f.modulos.valor !== null;
      const nivelVerificado = f.niveles.valor !== null && h.nivel !== undefined;
      const ubicacionVerificada = moduloVerificado && nivelVerificado;
      return {
        hallazgo: h,
        clasificacion: clasificarHallazgo(h),
        ubicacion_verificada: ubicacionVerificada,
        estado_ubicacion: ubicacionVerificada ? "verificada" as const : moduloVerificado || nivelVerificado ? "parcial" as const : "pendiente" as const,
      };
    });
    hallazgos.forEach((x) => x.clasificacion.reglas.forEach((r) => citadas.add(r)));
    const peor = hallazgos.length ? hallazgos.reduce((a, b) => (RANGO[b.clasificacion.nivel] > RANGO[a.clasificacion.nivel] ? b : a)).clasificacion.nivel : null;

    const alturas = f.alturas_largueros_mm.valor;
    let placa;
    // El estado observado prevalece: una placa ausente o ilegible nunca habilita cargas.
    if (f.placa.estado === "ausente" || f.placa.estado === "ilegible") {
      placa = compararConfiguracion(null, { niveles: alturas?.length ?? 1, alturas_mm: alturas ?? [1] }, toleranciaMm, f.placa.estado !== "ilegible");
    } else if (f.placa.declarada && alturas) {
      placa = compararConfiguracion(f.placa.declarada, { niveles: alturas.length, alturas_mm: alturas }, toleranciaMm);
    } else {
      placa = { estado: "no_comprobada" as const, cargasAplicables: false, diferencias: [], accion: "Comprobar la placa y medir las alturas de los largueros.", referencias: [] as string[] };
    }
    placa.referencias.filter((r) => /^ITE-\d+$/.test(r)).forEach((r) => citadas.add(r));
    const validaciones = placa.estado === "no_coincide" ? validacionesRequeridas(4, true) : null;

    if (placa.estado !== "coincide") bloqueos.push(`Fila ${f.id}: sin cargas utilizables (placa ${placa.estado}).`);
    hallazgos.filter((x) => ["requiere_dato", "evaluar_caso"].includes(x.clasificacion.nivel)).forEach((x) => bloqueos.push(`Fila ${f.id}, módulo ${x.hallazgo.modulo}: ${x.clasificacion.nivel === "requiere_dato" ? "falta un dato" : "requiere evaluación técnica"}.`));
    // Coherencia entre lo observado y lo anotado en protecciones
    if (f.hallazgos.some((h) => h.elemento === "clavija" && h.tipo === "ausencia") && f.protecciones.clavijas_seguridad !== "ausente") {
      bloqueos.push(`Fila ${f.id}: hay un hallazgo de clavija ausente pero 'clavijas_seguridad' figura como '${f.protecciones.clavijas_seguridad}'. Corregir la inconsistencia.`);
    }
    return { id: f.id, peor, hallazgos, placa, validaciones };
  });

  const cadenas = inst.cadenas_cotas.map((c) => comprobarCadena(c, toleranciaMm));
  cadenas.forEach((c) => { if (c.estado !== "suma_ok") bloqueos.push(`Cadena ${c.id}: ${c.estado === "no_suma" ? "las cotas no suman" : "incompleta"}.`); });
  const pendientes = calcularPendientes(inst);
  if (pendientes.length) bloqueos.push(`${pendientes.length} datos pendientes.`);

  const reglas = [...citadas].sort().map((id) => { const r = catalogo.reglas.find((x) => x.id === id); return { id, estado: r?.estado ?? "no_existe", norma: r?.norma, apartado: r?.apartado }; });
  const motivosBorrador: string[] = [];
  const sinVerificar = reglas.filter((r) => r.estado !== "verificada").length;
  if (sinVerificar) motivosBorrador.push(`${sinVerificar} de ${reglas.length} reglas citadas aún no están verificadas.`);
  if (inst.metadatos.estado_revision !== "revisado") motivosBorrador.push("Sin revisión de una persona.");

  const conteo: Record<string, number> = {};
  filas.forEach((f) => f.hallazgos.forEach((x) => { conteo[x.clasificacion.nivel] = (conteo[x.clasificacion.nivel] ?? 0) + 1; }));
  return { filas, cadenas, pendientes, reglas, conteo, borrador: motivosBorrador.length > 0, motivosBorrador, bloqueos, emitible: motivosBorrador.length === 0 && bloqueos.length === 0 };
}
