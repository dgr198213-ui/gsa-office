/**
 * Clasificación determinista de daños. Fuentes (sin_verificar): UNE-EN 15635:2010 9.5 y 9.6, NTP 852 §7.
 * Criterio en el límite exacto: la NTP 852 dice "igual o mayor" => ÁMBAR; se avisa para contrastar con la norma.
 * Sin datos suficientes NO se clasifica: se pide el dato.
 */
export type Nivel = "verde" | "ambar" | "rojo" | "descargar_consultar" | "requiere_dato" | "evaluar_caso";

export interface Clasificacion {
  nivel: Nivel;
  motivo: string;
  reglas: string[];   // IDs del catálogo
  accion: string;
  avisos: string[];
}

const LIMITE = {
  puntal_vano: { mm: 5, regla: "ITE-002", texto: "puntal doblado en la dirección de los vanos de largueros (5,0 mm sobre 1 m)" },
  puntal_bastidor: { mm: 3, regla: "ITE-003", texto: "puntal doblado en el plano del bastidor (3,0 mm sobre 1 m)" },
  celosia: { mm: 10, regla: "ITE-005", texto: "elemento de celosía doblado (10 mm sobre 1 m)" },
} as const;

const ACCION = {
  verde: ["ITE-006", "Sin reducción de capacidad ni reparación. Identificar el componente para reexaminarlo en inspecciones futuras."],
  ambar: ["ITE-007", "Sustituir el componente dañado. No volver a cargar la zona una vez descargada hasta reparar. Si no se repara en 4 semanas, pasa a riesgo rojo."],
  rojo: ["ITE-008", "Descargar y aislar la zona de inmediato. No usar hasta reparar o sustituir el componente."],
} as const;

export function clasificarDeformacion(i: {
  elemento: "puntal" | "celosia";
  direccion?: "vano" | "bastidor";
  desviacion_mm: number;
  longitud_regla_mm?: number;
}): Clasificacion {
  if (!(i.desviacion_mm >= 0)) throw new Error("desviacion_mm debe ser un número >= 0");
  const L = i.longitud_regla_mm ?? 1000;
  if (!(L > 0)) throw new Error("longitud_regla_mm debe ser > 0");
  let lim: (typeof LIMITE)[keyof typeof LIMITE];
  if (i.elemento === "celosia") lim = LIMITE.celosia;
  else if (i.direccion === "vano") lim = LIMITE.puntal_vano;
  else if (i.direccion === "bastidor") lim = LIMITE.puntal_bastidor;
  else return { nivel: "requiere_dato", motivo: "En un puntal hay que indicar la dirección del doblez (vano o bastidor).", reglas: ["ITE-001"], accion: "Indicar la dirección del doblez.", avisos: [] };

  const avisos: string[] = [];
  const prorrata = Math.min(1, L / 1000);
  const limite = lim.mm * prorrata;
  if (L < 1000) avisos.push(`Regla de ${L} mm: límite prorrateado a ${limite.toFixed(2)} mm (ITE-001).`);
  if (L > 1000) avisos.push("La norma mide con regla de 1,0 m; con una regla más larga se usó el límite de 1,0 m.");
  if (i.desviacion_mm === limite) avisos.push("Valor exacto en el límite: la NTP 852 lo clasifica ámbar ('igual o mayor'). Contrastar con UNE-EN 15635 9.5.");

  const ratio = i.desviacion_mm / limite;
  const nivel = ratio < 1 ? "verde" : ratio < 2 ? "ambar" : "rojo";
  const [reglaNivel, accion] = ACCION[nivel];
  return {
    nivel,
    motivo: `${i.desviacion_mm} mm medidos en ${lim.texto}; límite aplicado ${limite.toFixed(2)} mm (${nivel === "verde" ? "no se supera" : nivel === "ambar" ? "se alcanza o supera, sin llegar al doble" : "alcanza o supera el doble"}).`,
    reglas: [lim.regla, "ITE-001", reglaNivel],
    accion,
    avisos,
  };
}

export function clasificarDesgarro(): Clasificacion {
  return {
    nivel: "rojo",
    motivo: "Pliegues, desgarros o grietas en puntal/bastidor: componente inutilizado, cualquiera que sea la flecha.",
    reglas: ["ITE-025", "ITE-001", "ITE-008"],
    accion: ACCION.rojo[1],
    avisos: ["Origen del rojo: NTP 852 §7 (guía técnica); la UNE-EN 15635 9.5.1 exige reponer elementos con desgarros o grietas."],
  };
}

export function evaluarLarguero(i: {
  flecha_nominal_mm?: number;
  residual_vertical_mm?: number;
  residual_lateral_mm?: number;
  conector_deformado?: boolean;
  soldadura_grieta?: boolean;
}): Clasificacion {
  const reglas: string[] = []; const motivos: string[] = []; const faltan: string[] = [];
  if (i.conector_deformado) { reglas.push("ITE-011"); motivos.push("conector con deformación visible"); }
  if (i.soldadura_grieta) { reglas.push("ITE-012"); motivos.push("indicio de grieta en la soldadura larguero-conector"); }
  const F = i.flecha_nominal_mm;
  const necesitaF = i.residual_vertical_mm !== undefined || i.residual_lateral_mm !== undefined;
  if (necesitaF && !(typeof F === "number" && F > 0)) faltan.push("flecha_nominal_mm (la del fabricante; la norma la acota en luz/200)");
  if (typeof F === "number" && F > 0) {
    if (i.residual_vertical_mm !== undefined && i.residual_vertical_mm > 0.2 * F) { reglas.push("ITE-009"); motivos.push(`deformación vertical residual ${i.residual_vertical_mm} mm > 20% de la flecha nominal (${(0.2 * F).toFixed(2)} mm)`); }
    if (i.residual_lateral_mm !== undefined && i.residual_lateral_mm > 0.5 * F) { reglas.push("ITE-010"); motivos.push(`deformación lateral residual ${i.residual_lateral_mm} mm > 50% de la flecha nominal (${(0.5 * F).toFixed(2)} mm)`); }
  }
  if (motivos.length) {
    return { nivel: "descargar_consultar", motivo: motivos.join("; ") + ".", reglas, accion: "Descargar el larguero y consultar a un experto del proveedor antes de reponerlo.", avisos: [] };
  }
  if (faltan.length) {
    return { nivel: "requiere_dato", motivo: `Falta: ${faltan.join(", ")}. No se asume luz/200 porque podría no ser conservador.`, reglas: ["ITE-009", "ITE-010"], accion: "Aportar la flecha nominal del larguero.", avisos: [] };
  }
  if (!necesitaF && !i.conector_deformado && !i.soldadura_grieta && i.conector_deformado === undefined && i.soldadura_grieta === undefined) {
    return { nivel: "evaluar_caso", motivo: "Sin mediciones ni indicios aportados.", reglas: ["ITE-009"], accion: "Aportar mediciones o indicios observados.", avisos: [] };
  }
  return { nivel: "verde", motivo: "No supera los límites del apartado 9.6 con los datos aportados (la norma no los clasifica por colores).", reglas: ["ITE-009", "ITE-010"], accion: "Sin acción por este criterio.", avisos: [] };
}

export function danoLocalizado(): Clasificacion {
  return {
    nivel: "evaluar_caso",
    motivo: "Daño localizado (abolladura, hendido...): la norma pide evaluarlo en cada caso.",
    reglas: ["ITE-001"],
    accion: "Evaluación por técnico competente; ante la duda, descargar.",
    avisos: [],
  };
}
