/**
 * Importa la tabla que devuelve el Notebook (CSV) a un ÁREA DE CANDIDATAS, separada del catálogo.
 * Las candidatas NO las lee buscarReglas ni el agente: una persona las contrasta con la página citada
 * y solo entonces se pasan (a mano) al catálogo como sin_verificar -> verificada.
 */
export interface Candidata {
  id: string;
  norma: string;
  apartado: string;
  criterio: string;
  valor_limite: string;
  cita: string;
  pagina: string;
  origen: "notebook";
  completa: boolean;          // apartado, cita y página presentes
  faltantes: string[];
  alcance_sugerido: "ite" | "diseno" | "desconocido"; // sugerido por el importador, no por la norma
  avisos: string[];
}

const NO = /^\s*(no encontrado)?\s*$/i;
const quitar = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

export function parseCsv(texto: string): string[][] {
  const filas: string[][] = []; let fila: string[] = []; let campo = ""; let q = false;
  const t = texto.replace(/^\uFEFF/, "");
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) {
      if (c === '"') { if (t[i + 1] === '"') { campo += '"'; i++; } else q = false; } else campo += c;
    } else if (c === '"') q = true;
    else if (c === ",") { fila.push(campo); campo = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; fila.push(campo); campo = ""; if (fila.some((x) => x.trim() !== "")) filas.push(fila); fila = []; }
    else campo += c;
  }
  fila.push(campo); if (fila.some((x) => x.trim() !== "")) filas.push(fila);
  return filas;
}

const COLUMNAS: Record<string, keyof Pick<Candidata, "norma" | "apartado" | "criterio" | "valor_limite" | "cita" | "pagina">> = {
  norma_y_ano: "norma", norma: "norma", apartado_exacto: "apartado", apartado: "apartado",
  criterio_en_una_frase: "criterio", criterio: "criterio", valor_limite_con_unidad: "valor_limite", valor_limite: "valor_limite",
  cita_literal_de_maximo_15_palabras: "cita", cita_literal: "cita", cita: "cita", pagina: "pagina",
};

function alcance(norma: string): Candidata["alcance_sugerido"] {
  if (/15512/.test(norma)) return "diseno";
  if (/15635|58014|58013|15620|15629|15878|852/.test(norma)) return "ite";
  return "desconocido";
}

export function importarCandidatas(csv: string): Candidata[] {
  const filas = parseCsv(csv);
  if (filas.length < 2) throw new Error("El CSV no tiene filas de datos");
  const mapa: (keyof typeof COLUMNAS extends never ? never : string | undefined)[] = filas[0].map((h) => COLUMNAS[quitar(h)]);
  for (const necesaria of ["norma", "apartado", "criterio", "cita", "pagina"]) {
    if (!mapa.includes(necesaria)) throw new Error(`Falta la columna '${necesaria}'. Cabecera recibida: ${filas[0].join(" | ")}`);
  }
  return filas.slice(1).map((f, n) => {
    const r: Record<string, string> = { norma: "", apartado: "", criterio: "", valor_limite: "", cita: "", pagina: "" };
    f.forEach((v, i) => { const k = mapa[i]; if (k) r[k] = v.replace(/\s+/g, " ").trim(); });
    const faltantes = (["apartado", "cita", "pagina"] as const).filter((k) => NO.test(r[k]));
    const avisos: string[] = [];
    if (/^\s*no encontrado\s*$/i.test(r.valor_limite)) avisos.push("Sin valor límite en la fuente.");
    if (r.cita.replace(/["“”]/g, "").trim().split(/\s+/).filter(Boolean).length > 15) avisos.push("Cita de más de 15 palabras: acortar antes de guardarla.");
    if (alcance(r.norma) === "diseno") avisos.push("Norma de diseño estructural: fuera del alcance de la ITE salvo criterio expreso.");
    return {
      id: `CAND-${String(n + 1).padStart(3, "0")}`, ...(r as Pick<Candidata, "norma" | "apartado" | "criterio" | "valor_limite" | "cita" | "pagina">),
      origen: "notebook" as const, completa: faltantes.length === 0, faltantes, alcance_sugerido: alcance(r.norma), avisos,
    };
  });
}
