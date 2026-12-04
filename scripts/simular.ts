/**
 * SIMULACIÓN de una inspección completa con DATOS FICTICIOS. Usa las funciones reales del núcleo.
 * Solo está simulado: (1) lo que devolvería el modelo al leer el manuscrito y (2) la hora EXIF de las fotos.
 * Uso: npm run simular   -> imprime la traza y escribe simulacion/traza.md
 */
import { writeFileSync } from "node:fs";
import { emparejar } from "../src/lib/emparejado";
import { Instalacion } from "../src/core/instalacion";
import { evaluarInstalacion } from "../src/core/evaluacion";

type Actor = "ENTRADA" | "MODELO" | "CÓDIGO" | "PERSONA" | "SALIDA";
const out: string[] = [];
const L = (s = "") => out.push(s);
const paso = (n: number, actor: Actor, titulo: string, lineas: string[]) => { L(`## ${n}. [${actor}] ${titulo}`); lineas.forEach((l) => L(`- ${l}`)); L(); };
const TOL_MM = 20; // lo fija el inspector; en la simulación, 20 mm

L("# Simulación de una inspección (datos ficticios)");
L("Usa las funciones reales del repo. Simulado: la lectura del manuscrito por el modelo y la hora EXIF de las fotos.");
L();

// 0. ENTRADA
paso(0, "ENTRADA", "Llega la carpeta de la inspección", [
  "manuscrito.pdf (escaneado, con croquis a mano alzada y medidas)",
  "fotos/ con 6 imágenes originales",
]);

// 1. MODELO (simulado)
const entradas = [
  { estanteria: "A", hora: "10:08", nota: "puntal doblado, módulo 3" },
  { estanteria: "A", hora: "10:15", nota: "larguero flechado, módulo 5" },
  { estanteria: "B", hora: "10:31", nota: "pliegue en puntal, módulo 2" },
  { estanteria: "B", hora: "10:40", nota: "falta clavija, módulo 1" },
];
paso(1, "MODELO", "Transcribe el manuscrito y el croquis a datos (SIMULADO)", [
  `${entradas.length} entradas con estantería y hora: ` + entradas.map((e) => `${e.estanteria} ${e.hora}`).join(", "),
  "mediciones, cotas del croquis y lo que se ve en la placa (si la hay)",
  "El modelo solo transcribe: no decide ningún criterio. Aquí se usan datos de ejemplo; no se ha probado con un modelo real.",
]);

// 2. CÓDIGO: fotos por hora
const fotos = [
  { archivo: "IMG_0101.jpg", fecha: "2026-11-29", hora: "10:08" }, { archivo: "IMG_0102.jpg", fecha: "2026-11-29", hora: "10:08" },
  { archivo: "IMG_0103.jpg", fecha: "2026-11-29", hora: "10:16" }, { archivo: "IMG_0104.jpg", fecha: "2026-11-29", hora: "10:31" },
  { archivo: "IMG_0105.jpg", fecha: "2026-11-29", hora: "11:50" }, { archivo: "IMG_0106.jpg", fecha: null, hora: null },
];
const emp = emparejar(entradas, fotos, { toleranciaMin: 1, fecha: "2026-11-29" });
paso(2, "CÓDIGO", "Asigna cada foto a su estantería por la hora (determinista)", [
  ...emp.asignaciones.map((a) => `${a.entrada.estanteria} ${a.entrada.hora} → ${a.fotos.length ? a.fotos.map((f) => `${f.archivo}${f.diferenciaMin ? ` (±${f.diferenciaMin} min)` : ""}`).join(", ") : "SIN FOTO"}`),
  `Fotos sin asignar: ${emp.fotosSinAsignar.join(", ") || "ninguna"} · sin hora (¿pasaron por WhatsApp?): ${emp.fotosSinHora.join(", ") || "ninguna"}`,
  `Ambiguas: ${emp.ambiguas.length}`,
]);
const fotoDe = (i: number) => { const f = emp.asignaciones[i].fotos[0]; return f ? { archivo: f.archivo, hora: entradas[i].hora } : undefined; };

// 3. Instalación estructurada (lo que quedaría tras transcribir y confirmar)
const dato = <T,>(valor: T | null, fuente: string) => ({ valor, fuente });
const prot = { protector_puntal: "presente", clavijas_seguridad: "no_comprobado", malla_o_panel_trasero: "ausente", carteles_de_carga: "ausente" };
const inst = Instalacion.parse({
  version: "2.0",
  metadatos: { id: "SIM-001", referencia: "SIMULACIÓN", fecha_levantamiento: "2026-11-29", unidades: "mm", estado_revision: "borrador_croquis" },
  nave: { largo_mm: dato(40000, "croquis"), ancho_mm: dato(18000, "croquis"), altura_libre_min_mm: dato(null, "pendiente"), pilares: [] },
  filas: [
    { id: "A", tipo_sistema: "convencional_paletizada", fabricante: dato(null, "pendiente"), serie_o_modelo: dato(null, "pendiente"), x: 3000, y: 2500, doble: false,
      modulos: dato(6, "croquis"), largo_modulo_mm: dato(2700, "croquis"), fondo_bastidor_mm: dato(1100, "croquis"), niveles: dato(4, "croquis"),
      alturas_largueros_mm: dato([1500, 3000, 4500, 6000], "medicion_campo"), altura_total_mm: dato(null, "pendiente"),
      placa: { estado: "ausente" }, protecciones: { ...prot, clavijas_seguridad: "presente" },
      hallazgos: [
        { modulo: 3, elemento: "puntal", tipo: "deformacion", direccion: "vano", desviacion_mm: 6, foto: fotoDe(0) },
        { modulo: 5, elemento: "larguero", tipo: "deformacion", flecha_nominal_mm: 13.5, residual_vertical_mm: 3.5, foto: fotoDe(1) },
        { modulo: 2, elemento: "puntal", tipo: "deformacion", desviacion_mm: 4, nota: "el inspector no anotó la dirección" },
      ] },
    { id: "B", tipo_sistema: "convencional_paletizada", fabricante: dato("Fabricante X (según manuscrito)", "croquis"), serie_o_modelo: dato(null, "pendiente"), x: 3000, y: 6500, doble: false,
      modulos: dato(4, "croquis"), largo_modulo_mm: dato(2700, "croquis"), fondo_bastidor_mm: dato(1100, "croquis"), niveles: dato(5, "medicion_campo"),
      alturas_largueros_mm: dato([1500, 3000, 4500, 6000, 7500], "medicion_campo"), altura_total_mm: dato(8000, "medicion_campo"),
      placa: { estado: "no_comprobada", declarada: { niveles: 4, alturas_mm: [1500, 3000, 4500, 6000], carga_nivel_kg: [2700, 2700, 2700, 2700], carga_bastidor_kg: 10800 } },
      protecciones: prot,
      hallazgos: [
        { modulo: 2, elemento: "puntal", tipo: "desgarro_grieta", foto: fotoDe(2) },
        { modulo: 4, elemento: "celosia", tipo: "deformacion", desviacion_mm: 4, longitud_regla_mm: 500 },
        { modulo: 1, elemento: "clavija", tipo: "ausencia", foto: fotoDe(3) },
      ] },
  ],
  pasillos: [{ id: "PAS-01", tipo: "trabajo", circulacion: "unica", entre_filas: ["A", "B"], ancho_mm: dato(2900, "croquis"), ancho_max_equipo_o_carga_mm: dato(null, "pendiente") }],
  cadenas_cotas: [
    { id: "X1", eje: "x", tramos: [{ etiqueta: "pared a A", mm: 3000 }, { etiqueta: "A", mm: 16200 }, { etiqueta: "A a pared", mm: 20800 }], total_medido_mm: 40000 },
    { id: "X2", eje: "x", tramos: [{ etiqueta: "pared a B", mm: 3000 }, { etiqueta: "B", mm: 10800 }, { etiqueta: "B a pared", mm: 28000 }], total_medido_mm: 40000 },
  ],
});
paso(3, "CÓDIGO", "Valida el esquema de instalación (v2, convencional)", [
  `Válido: ${inst.filas.length} filas, ${inst.pasillos.length} pasillo, ${inst.cadenas_cotas.length} cadenas de cotas.`,
  "Cada dato crítico lleva su fuente; lo que no se sabe queda como pendiente, no se rellena.",
]);

// 4-8. Evaluación
const r = evaluarInstalacion(inst, TOL_MM);
paso(4, "CÓDIGO", `Comprueba las cadenas de cotas (tolerancia ${TOL_MM} mm, fijada por el inspector)`, r.cadenas.map((c) => `${c.id}: ${c.estado}${c.diferencia_mm ? ` (diferencia ${c.diferencia_mm} mm)` : ""} ${c.aviso}`.trim()));
paso(5, "CÓDIGO", "Compara la placa con lo que hay en la nave, fila a fila", r.filas.map((f) =>
  `Fila ${f.id}: placa ${f.placa.estado} · cargas aplicables: ${f.placa.cargasAplicables ? "sí (pendientes de validación humana)" : "NO"}${f.placa.diferencias.length ? " · " + f.placa.diferencias.join("; ") : ""}${f.validaciones ? " · UNE 58014 exige: " + f.validaciones.validaciones.join(", ") : ""}`));
paso(6, "CÓDIGO", "Clasifica cada hallazgo con las reglas del catálogo", r.filas.flatMap((f) => f.hallazgos.map((x) =>
  `Fila ${f.id}, módulo ${x.hallazgo.modulo}, nivel ${x.hallazgo.nivel === undefined ? "no indicado" : x.hallazgo.nivel} · ubicación ${x.estado_ubicacion.toUpperCase()} (${x.hallazgo.elemento}): ${x.clasificacion.nivel.toUpperCase()} · ${x.clasificacion.reglas.join(", ")}${x.hallazgo.foto ? ` · foto ${x.hallazgo.foto.archivo}` : " · sin foto"}`)));
paso(7, "CÓDIGO", "Lista lo que falta (sin rellenarlo)", r.pendientes.map((p) => p));
paso(8, "CÓDIGO", "Comprueba el estado de las reglas citadas", [
  `${r.reglas.length} reglas citadas: ${r.reglas.map((x) => `${x.id} (${x.estado})`).join(", ")}`,
  ...r.motivosBorrador,
]);

// 9. PERSONA
paso(9, "PERSONA", "Lo que tendrías que confirmar o resolver antes de emitir", [
  ...r.bloqueos,
  "Confirmar los datos que el modelo leyó del manuscrito y la asignación de fotos (incluida la foto sin hora y la que no tiene entrada).",
  "Decidir los hallazgos que requieren evaluación técnica y pedir los datos que faltan.",
  "Aprobar (con nombre y fecha) o rechazar. Sin eso, el informe queda en BORRADOR.",
]);

// 10. SALIDA
const nivel = (n: string) => r.conteo[n] ?? 0;
paso(10, "SALIDA", "Resultado de la simulación", [
  `Hallazgos: rojo ${nivel("rojo")} · descargar y consultar ${nivel("descargar_consultar")} · ámbar ${nivel("ambar")} · evaluar caso ${nivel("evaluar_caso")} · falta dato ${nivel("requiere_dato")} · verde ${nivel("verde")}`,
  `Estado: ${r.emitible ? "EMITIBLE" : "NO EMITIBLE — BORRADOR"} (${r.bloqueos.length} bloqueos)`,
  "Aún no genera Word, Excel ni PDF con estos datos: esa parte se construye con las plantillas de GSA.",
]);

const texto = out.join("\n");
writeFileSync("simulacion/traza.md", texto);
console.log(texto);
