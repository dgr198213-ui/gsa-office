/**
 * NÚCLEO DETERMINISTA. Aquí se definen las herramientas una sola vez.
 * Cualquier modelo (Claude, OpenAI-compatible, local con Ollama/llama.cpp...) las usa mediante un adaptador:
 *   - src/adapters/aisdk.ts   (Vercel AI SDK)
 *   - src/adapters/mcp.ts     (Model Context Protocol)
 *   - src/adapters/http.ts    (API REST local + formato de funciones OpenAI)
 * Ninguna herramienta llama a un modelo. Mismas entradas + mismo catálogo = misma salida.
 */
import { z } from "zod";
import { buscarReglas, obtenerRegla } from "../lib/rules";
import { validacionesRequeridas } from "../lib/validacion";
import { compararConfiguracion } from "../lib/configuracion";
import { emparejar } from "../lib/emparejado";
import { Instalacion, calcularPendientes, comprobarCadena, CadenaCotas } from "./instalacion";
import { evaluarInstalacion } from "./evaluacion";
import { clasificarDeformacion, evaluarLarguero } from "../lib/clasificacion";
import { plantillaFicha, resumirFicha, Resultado } from "../lib/fichas";

export interface Herramienta<S extends z.ZodObject<z.ZodRawShape> = z.ZodObject<z.ZodRawShape>> {
  name: string;
  description: string;
  inputSchema: S;
  execute: (args: z.infer<S>) => unknown | Promise<unknown>;
}

const def = <S extends z.ZodObject<z.ZodRawShape>>(h: Herramienta<S>) => h;

const config = z.object({ niveles: z.number().int().min(1), alturas_mm: z.array(z.number().finite().positive()) });
const configObservada = config.superRefine((c, ctx) => {
  if (c.alturas_mm.length !== c.niveles) {
    ctx.addIssue({ code: "custom", path: ["alturas_mm"], message: "El número de alturas observadas debe coincidir con los niveles" });
  }
});

export const HERRAMIENTAS = [
  def({
    name: "buscar_reglas",
    description: "Busca reglas de inspección (ITE) en el catálogo de GSA. Devuelve ID, norma, apartado, texto y estado de verificación.",
    inputSchema: z.object({
      texto: z.string().optional().describe("Palabras clave del caso"),
      norma: z.string().optional().describe("p.ej. 'UNE-EN 15635'"),
      aplica_a: z.string().optional().describe("Tipo de elemento: puntal, larguero, clavija..."),
      solo_verificadas: z.boolean().optional(),
    }),
    execute: ({ texto, norma, aplica_a, solo_verificadas }) => {
      const reglas = buscarReglas({ texto, norma, aplica_a, soloVerificadas: solo_verificadas });
      return { total: reglas.length, reglas };
    },
  }),
  def({
    name: "obtener_regla",
    description: "Devuelve una regla concreta por su ID (ITE-001...).",
    inputSchema: z.object({ id: z.string() }),
    execute: ({ id }) => obtenerRegla(id) ?? { error: `No existe la regla ${id}` },
  }),
  def({
    name: "validaciones_requeridas",
    description: "UNE 58014 Tabla 1: qué validaciones (estática, montaje, documental, uso) exige una situación del equipo de almacenaje (1-11).",
    inputSchema: z.object({
      situacion: z.number().int().min(1).max(11).describe("1=inicial, 2=cambio unidad carga, 3=cambio entorno, 4=cambio niveles, 5=módulos/pasillos, 6=cambio ubicación, 7=reemplazo no idéntico, 8=reemplazo idéntico, 9=reparación, 10=adición/eliminación, 11=combinación"),
      mas_de_un_anio: z.boolean().describe("El equipo tiene más de 1 año de antigüedad"),
      usado: z.boolean().optional(),
    }),
    execute: ({ situacion, mas_de_un_anio, usado }) => validacionesRequeridas(situacion, mas_de_un_anio, usado ?? false),
  }),
  def({
    name: "comparar_placa_con_nave",
    description: "Compara la configuración de la placa de características con la observada en la nave. Si no coincide, falta o es ilegible, las cargas de la placa NO son aplicables.",
    inputSchema: z.object({
      placa: config.nullable(),
      placa_legible: z.boolean().optional(),
      observada: configObservada,
      tolerancia_mm: z.number().min(0).describe("Criterio del inspector; no la inventes"),
    }),
    execute: ({ placa, placa_legible, observada, tolerancia_mm }) =>
      compararConfiguracion(placa, observada, tolerancia_mm, placa_legible ?? true),
  }),
  def({
    name: "emparejar_fotos_manuscrito",
    description: "Asigna fotos a las entradas del manuscrito (estantería + hora) por la hora de captura. Lo ambiguo se devuelve aparte; nunca se adivina.",
    inputSchema: z.object({
      entradas: z.array(z.object({ estanteria: z.string(), hora: z.string(), nota: z.string().optional() })),
      fotos: z.array(z.object({ archivo: z.string(), fecha: z.string().nullable(), hora: z.string().nullable() })),
      tolerancia_min: z.number().int().min(0).optional(),
      fecha: z.string().optional(),
    }),
    execute: ({ entradas, fotos, tolerancia_min, fecha }) => emparejar(entradas, fotos, { toleranciaMin: tolerancia_min, fecha }),
  }),
  def({
    name: "pendientes_instalacion",
    description: "Lista lo que falta o está sin confirmar en una instalación (esquema v2, estantería convencional). No rellena datos.",
    inputSchema: z.object({ instalacion: Instalacion }),
    execute: ({ instalacion }) => ({ pendientes: calcularPendientes(instalacion) }),
  }),
  def({
    name: "comprobar_cadena_cotas",
    description: "Comprueba que los tramos de una cadena de cotas suman la cota total. La tolerancia la fija el inspector.",
    inputSchema: z.object({ cadena: CadenaCotas, tolerancia_mm: z.number().min(0) }),
    execute: ({ cadena, tolerancia_mm }) => comprobarCadena(cadena, tolerancia_mm),
  }),
  def({
    name: "evaluar_instalacion",
    description: "Evalúa una instalación completa (esquema v2): clasifica hallazgos, compara placa con nave, comprueba cotas, lista pendientes y bloqueos de emisión.",
    inputSchema: z.object({ instalacion: Instalacion, tolerancia_mm: z.number().min(0).describe("Criterio del inspector") }),
    execute: ({ instalacion, tolerancia_mm }) => evaluarInstalacion(instalacion, tolerancia_mm),
  }),
  def({
    name: "clasificar_deformacion",
    description: "Clasifica una deformación de puntal o celosía en verde, ámbar o rojo (UNE-EN 15635 9.5 / NTP 852). Si falta la dirección del doblez en un puntal, pide el dato.",
    inputSchema: z.object({
      elemento: z.enum(["puntal", "celosia"]),
      direccion: z.enum(["vano", "bastidor"]).optional().describe("Solo puntales: vano = dirección de los largueros; bastidor = plano de la celosía"),
      desviacion_mm: z.number().min(0),
      longitud_regla_mm: z.number().positive().optional().describe("Por defecto 1000"),
    }),
    execute: (a) => clasificarDeformacion(a),
  }),
  def({
    name: "evaluar_larguero",
    description: "Evalúa un larguero (UNE-EN 15635 9.6): deformación residual vertical/lateral frente a la flecha nominal, conector deformado o soldadura con grieta. No asume la flecha nominal: si falta, la pide.",
    inputSchema: z.object({
      flecha_nominal_mm: z.number().positive().optional(),
      residual_vertical_mm: z.number().min(0).optional(),
      residual_lateral_mm: z.number().min(0).optional(),
      conector_deformado: z.boolean().optional(),
      soldadura_grieta: z.boolean().optional(),
    }),
    execute: (a) => evaluarLarguero(a),
  }),
  def({
    name: "plantilla_ficha",
    description: "Ficha de inspección de GSA para un tipo de sistema (SYS-01..SYS-20): campos de cabecera, 7 puntos comunes y los específicos del sistema, más aviso sobre si hay criterios verificados. No trae criterios normativos.",
    inputSchema: z.object({ sistema: z.string().describe("SYS-01 (APR), SYS-02 (drive-in)... SYS-20") }),
    execute: ({ sistema }) => plantillaFicha(sistema),
  }),
  def({
    name: "resumir_ficha",
    description: "Cuenta los puntos de una ficha por resultado (OK, NC, NA, NV) y avisa de lo que falta: puntos sin resultado, NC sin gravedad, evidencia u observación. No decide nada.",
    inputSchema: z.object({
      puntos: z.array(z.object({
        n: z.number().int().positive(), resultado: Resultado.nullable(),
        gravedad: z.string().nullable().optional(), observacion: z.string().nullable().optional(), evidencia: z.string().nullable().optional(),
      })),
    }),
    execute: ({ puntos }) => resumirFicha(puntos),
  }),
];

export type NombreHerramienta = (typeof HERRAMIENTAS)[number]["name"];

export function buscarHerramienta(nombre: string) {
  return HERRAMIENTAS.find((h) => h.name === nombre);
}

/** Valida los argumentos con el esquema y ejecuta. Los errores de validación se devuelven, no se lanzan. */
export async function ejecutarHerramienta(nombre: string, args: unknown): Promise<{ ok: true; result: unknown } | { ok: false; error: string }> {
  const h = buscarHerramienta(nombre);
  if (!h) return { ok: false, error: `Herramienta desconocida: ${nombre}` };
  const parsed = h.inputSchema.safeParse(args ?? {});
  if (!parsed.success) return { ok: false, error: parsed.error.issues.map((i) => `${i.path.join(".") || "(raíz)"}: ${i.message}`).join("; ") };
  try {
    return { ok: true, result: await (h.execute as (a: unknown) => unknown)(parsed.data) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
