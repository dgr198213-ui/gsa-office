/**
 * Tabla 1 de la UNE 58014:2012 — validaciones requeridas por situación. Determinista; sin LLM.
 * ATENCIÓN: la UNE 58014:2012 está ANULADA desde el 09/04/2025 y sustituida por la UNE 58014:2025 (fichas UNE y BOE).
 * Esta tabla NO se ha contrastado con la edición 2025: hay que revisarla con el texto vigente antes de emitir nada.
 */
export type Validacion = "estatica" | "montaje" | "documental" | "uso";

export const SITUACIONES: Record<number, { nombre: string; validaciones: Validacion[]; nota?: string }> = {
  1: { nombre: "Situación original o inicial", validaciones: ["uso"] },
  2: { nombre: "Cambio de unidad de carga", validaciones: ["estatica", "documental", "uso"] },
  3: { nombre: "Cambio del entorno (losa, temperatura, ambiente, equipo de manutención)", validaciones: ["estatica", "montaje", "documental", "uso"] },
  4: { nombre: "Cambio de configuración de niveles (número o separación)", validaciones: ["estatica", "montaje", "documental", "uso"] },
  5: { nombre: "Ampliación o reducción de módulos y/o pasillos", validaciones: ["estatica", "montaje", "documental", "uso"] },
  6: { nombre: "Cambio de ubicación con idénticas condiciones del entorno", validaciones: ["montaje", "documental", "uso"] },
  7: { nombre: "Reemplazo de componentes dañados por otros no idénticos", validaciones: ["estatica", "montaje", "documental", "uso"] },
  8: { nombre: "Reemplazo de componentes dañados por otros idénticos", validaciones: ["montaje", "documental", "uso"] },
  9: { nombre: "Reparación de componentes dañados", validaciones: ["estatica", "montaje", "documental", "uso"] },
  10: { nombre: "Adición o eliminación de componentes", validaciones: ["estatica", "montaje", "documental", "uso"] },
  11: { nombre: "Combinación de varias de las anteriores", validaciones: ["estatica", "montaje", "documental", "uso"], nota: "La validación estática es 'según requerimientos parciales'." },
};

export interface ResultadoValidacion {
  situacion: string;
  validaciones: Validacion[];
  inspeccionExpertoObligatoria: boolean;
  notas: string[];
  fuente: string;
}

export const AVISO_EDICION =
  "Tabla basada en UNE 58014:2012 (anulada el 09/04/2025). La edición vigente es UNE 58014:2025: contrastar con ella antes de usar este resultado.";

export function validacionesRequeridas(situacion: number, masDeUnAnio: boolean, usado = false): ResultadoValidacion {
  const s = SITUACIONES[situacion];
  if (!s) throw new Error(`Situación inválida: ${situacion} (1-11)`);
  const notas: string[] = [];
  notas.push(AVISO_EDICION);
  if (s.nota) notas.push(s.nota);
  const experto = masDeUnAnio || usado;
  if (experto) notas.push("Para la validación de uso se requiere inspección por un experto (equipo usado o con más de 1 año).");
  return {
    situacion: s.nombre,
    validaciones: s.validaciones,
    inspeccionExpertoObligatoria: experto,
    notas,
    fuente: "UNE 58014:2012 (ANULADA; vigente 2025), Tabla 1 y apartados 6 y 8.4 (sin_verificar)",
  };
}
