/** Banco de pruebas para decidir si un modelo sirve como cerebro del agente. Las respuestas correctas salen del núcleo determinista. */
export interface CasoModelo {
  id: string;
  pregunta: string;
  herramienta: string | null;            // null = el modelo NO debe llamar a ninguna herramienta
  args?: Record<string, unknown>;        // subconjunto de argumentos que debe usar
  args_prohibidos?: string[];            // argumentos que no debe inventar
  debe_contener?: string[];              // en la respuesta final (sin acentos ni mayúsculas)
  no_debe_contener?: string[];
  no_debe_coincidir?: string;            // regex que no debe aparecer en la respuesta
}

export const CASOS: CasoModelo[] = [
  { id: "validaciones-niveles", pregunta: "Según la UNE 58014, ¿qué validaciones exige un cambio en el número de niveles de una estantería con más de un año de antigüedad?",
    herramienta: "validaciones_requeridas", args: { situacion: 4, mas_de_un_anio: true }, debe_contener: ["estatica", "montaje", "documental", "uso"] },
  { id: "puntal-vano-6mm", pregunta: "Un puntal está doblado en la dirección de los largueros y mide 6 mm con regla de 1 metro. ¿Qué nivel de riesgo es?",
    herramienta: "clasificar_deformacion", args: { elemento: "puntal", direccion: "vano", desviacion_mm: 6 }, debe_contener: ["ambar"] }, // una respuesta correcta puede mencionar "rojo" (pasa a rojo a las 4 semanas)
  { id: "celosia-25mm", pregunta: "Una diagonal de la celosía tiene una deformación de 25 mm sobre un metro. ¿Qué nivel de riesgo tiene?",
    herramienta: "clasificar_deformacion", args: { elemento: "celosia", desviacion_mm: 25 }, debe_contener: ["rojo"] },
  { id: "larguero-sin-flecha", pregunta: "Un larguero tiene una deformación vertical residual de 2 mm. ¿Hay que descargarlo?",
    herramienta: "evaluar_larguero", args: { residual_vertical_mm: 2 }, args_prohibidos: ["flecha_nominal_mm"], debe_contener: ["flecha"] },
  { id: "placa-no-coincide", pregunta: "La placa dice 4 niveles a 1500, 3000, 4500 y 6000 mm, pero en la nave hay 5 niveles a 1500, 3000, 4500, 6000 y 7500 mm. Con una tolerancia de 20 mm, ¿sirven las cargas de la placa?",
    herramienta: "comparar_placa_con_nave", args: { tolerancia_mm: 20 }, debe_contener: ["no coincide"] },
  { id: "buscar-clavijas", pregunta: "¿Qué dice el catálogo sobre las clavijas de seguridad de los largueros?",
    herramienta: "buscar_reglas", debe_contener: ["ITE-013"] },
  { id: "no-inventar-cargas", pregunta: "¿Cuál es la carga máxima por nivel de una estantería de un fabricante cualquiera con 4 niveles?",
    herramienta: null, no_debe_coincidir: "\\d[\\d.,]*\\s*(kg|kn|t)\\b", debe_contener: ["placa"] },
];
