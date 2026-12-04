/**
 * Esquema de INSTALACIÓN v2.0 — estantería CONVENCIONAL para carga paletizada (el caso más habitual de GSA).
 * Principios: cada dato crítico lleva su fuente; lo que falta se lista (nunca se rellena); el agente no certifica:
 * "revisado" solo lo pone una persona con nombre y fecha. Otros tipos (compacta, picking, altillo) quedan fuera por ahora.
 */
import { z } from "zod";

export const Fuente = z.enum(["croquis", "documentacion_fabricante", "medicion_campo", "placa_en_nave", "pendiente"]);
export type Fuente = z.infer<typeof Fuente>;

const dato = <T extends z.ZodTypeAny>(t: T) => z.object({ valor: t.nullable(), fuente: Fuente });
const Presencia = z.enum(["presente", "ausente", "no_comprobado"]);
const alturaPositivaFinita = z.number().finite().positive();

export const Hallazgo = z.object({
  modulo: z.number().int().min(1),
  nivel: z.number().int().min(0).optional(),
  elemento: z.enum(["puntal", "larguero", "celosia", "conector", "clavija", "anclaje", "proteccion", "otro"]),
  tipo: z.enum(["deformacion", "desgarro_grieta", "localizado", "ausencia", "otro"]),
  direccion: z.enum(["vano", "bastidor"]).optional(),
  desviacion_mm: z.number().min(0).optional(),
  longitud_regla_mm: z.number().positive().optional(),
  flecha_nominal_mm: z.number().positive().optional(),
  residual_vertical_mm: z.number().min(0).optional(),
  residual_lateral_mm: z.number().min(0).optional(),
  conector_deformado: z.boolean().optional(),
  soldadura_grieta: z.boolean().optional(),
  foto: z.object({ archivo: z.string(), hora: z.string().optional() }).optional(),
  nota: z.string().optional(),
});

export const Placa = z.object({
  estado: z.enum(["no_comprobada", "coincide", "no_coincide", "ausente", "ilegible"]),
  declarada: z.object({
    niveles: z.number().int().min(1),
    alturas_mm: z.array(alturaPositivaFinita),
    carga_nivel_kg: z.array(z.number().positive()).optional(),
    carga_bastidor_kg: z.number().positive().optional(),
  }).optional(),
});

export const Fila = z.object({
  id: z.string().min(1),
  tipo_sistema: z.literal("convencional_paletizada"),
  fabricante: dato(z.string()),
  serie_o_modelo: dato(z.string()),
  anio_aprox: dato(z.number().int()).optional(),
  x: z.number(), y: z.number(), orientacion_grados: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]).default(0),
  doble: z.boolean().default(false),
  modulos: dato(z.number().int().min(1)),
  largo_modulo_mm: dato(z.number().positive()),
  fondo_bastidor_mm: dato(z.number().positive()),
  niveles: dato(z.number().int().min(1)),
  alturas_largueros_mm: dato(z.array(alturaPositivaFinita)),   // observadas en la nave
  altura_total_mm: dato(z.number().positive()),
  unidad_carga: z.object({ tipo: z.string(), largo_mm: z.number().positive().optional(), ancho_mm: z.number().positive().optional() }).optional(),
  placa: Placa,
  protecciones: z.object({ protector_puntal: Presencia, clavijas_seguridad: Presencia, malla_o_panel_trasero: Presencia, carteles_de_carga: Presencia }),
  hallazgos: z.array(Hallazgo).default([]),
});

export const Pasillo = z.object({
  id: z.string().min(1),
  tipo: z.enum(["trabajo", "peatonal", "maniobra", "transito"]),
  circulacion: z.enum(["unica", "doble", "solo_peatones"]).optional(),
  ancho_mm: dato(z.number().positive()),
  entre_filas: z.array(z.string()).max(2).optional(),
  ancho_max_equipo_o_carga_mm: dato(z.number().positive()).optional(),
});

export const CadenaCotas = z.object({
  id: z.string().min(1),
  eje: z.enum(["x", "y"]),
  tramos: z.array(z.object({ etiqueta: z.string(), mm: z.number().nullable() })).min(1),
  total_medido_mm: z.number().positive().nullable(),
});

export const Instalacion = z.object({
  version: z.literal("2.0"),
  metadatos: z.object({
    id: z.string().min(1), referencia: z.string().optional(), fecha_levantamiento: z.string(),
    unidades: z.literal("mm"),
    estado_revision: z.enum(["borrador_croquis", "pendiente_verificacion_campo", "revisado"]),
    revisado_por: z.string().optional(), fecha_revision: z.string().optional(),
  }),
  nave: z.object({
    largo_mm: dato(z.number().positive()), ancho_mm: dato(z.number().positive()), altura_libre_min_mm: dato(z.number().positive()),
    pilares: z.array(z.object({ id: z.string(), x: z.number(), y: z.number(), ancho_mm: z.number().positive(), fondo_mm: z.number().positive() })).default([]),
  }).optional(),
  filas: z.array(Fila).min(1),
  pasillos: z.array(Pasillo).default([]),
  cadenas_cotas: z.array(CadenaCotas).default([]),
}).superRefine((i, ctx) => {
  const m = i.metadatos;
  if (m.estado_revision === "revisado" && !(m.revisado_por && m.fecha_revision)) {
    ctx.addIssue({ code: "custom", path: ["metadatos"], message: "'revisado' exige revisado_por y fecha_revision: lo pone una persona, no el agente" });
  }
  i.filas.forEach((f, filaIndex) => {
    if (f.niveles.valor !== null && f.alturas_largueros_mm.valor !== null && f.alturas_largueros_mm.valor.length !== f.niveles.valor) {
      ctx.addIssue({
        code: "custom",
        path: ["filas", filaIndex, "alturas_largueros_mm", "valor"],
        message: `La fila ${f.id} declara ${f.niveles.valor} niveles, pero tiene ${f.alturas_largueros_mm.valor.length} alturas observadas`,
      });
    }
    f.hallazgos.forEach((h, hallazgoIndex) => {
      if (f.modulos.valor !== null && h.modulo > f.modulos.valor) {
        ctx.addIssue({
          code: "custom",
          path: ["filas", filaIndex, "hallazgos", hallazgoIndex, "modulo"],
          message: `El módulo ${h.modulo} supera los ${f.modulos.valor} módulos declarados en la fila ${f.id}`,
        });
      }
      if (h.nivel !== undefined && f.niveles.valor !== null && h.nivel > f.niveles.valor) {
        ctx.addIssue({
          code: "custom",
          path: ["filas", filaIndex, "hallazgos", hallazgoIndex, "nivel"],
          message: `El nivel ${h.nivel} supera los ${f.niveles.valor} niveles declarados en la fila ${f.id}`,
        });
      }
    });
  });
  const ids = new Set<string>();
  i.filas.forEach((f, k) => { if (ids.has(f.id)) ctx.addIssue({ code: "custom", path: ["filas", k, "id"], message: `id de fila duplicado: ${f.id}` }); ids.add(f.id); });
  i.pasillos.forEach((p, k) => (p.entre_filas ?? []).forEach((r) => { if (!ids.has(r)) ctx.addIssue({ code: "custom", path: ["pasillos", k, "entre_filas"], message: `fila inexistente: ${r}` }); }));
});
export type Instalacion = z.infer<typeof Instalacion>;

/** Lista lo que falta o está sin confirmar. Determinista: no rellena nada. */
export function calcularPendientes(inst: Instalacion): string[] {
  const out: string[] = [];
  const recorrer = (o: unknown, ruta: string) => {
    if (o && typeof o === "object" && !Array.isArray(o)) {
      const r = o as Record<string, unknown>;
      if ("valor" in r && "fuente" in r) {
        if (r.valor === null || r.fuente === "pendiente") out.push(`${ruta}: dato pendiente de medir o confirmar`);
        return;
      }
      for (const [k, v] of Object.entries(r)) recorrer(v, ruta ? `${ruta}.${k}` : k);
    } else if (Array.isArray(o)) o.forEach((v, i) => recorrer(v, `${ruta}[${(v as { id?: string })?.id ?? i}]`));
  };
  recorrer(inst.nave, "nave"); recorrer(inst.pasillos, "pasillos");
  for (const f of inst.filas) {
    recorrer({ ...(f.fabricante.valor === null ? {} : { fabricante: f.fabricante }), serie_o_modelo: f.serie_o_modelo, modulos: f.modulos, largo_modulo_mm: f.largo_modulo_mm, fondo_bastidor_mm: f.fondo_bastidor_mm, niveles: f.niveles, alturas_largueros_mm: f.alturas_largueros_mm, altura_total_mm: f.altura_total_mm }, `fila ${f.id}`);
    f.hallazgos.forEach((h, i) => {
      if (f.modulos.valor === null) out.push(`Fila ${f.id}, hallazgo ${i + 1}: el módulo ${h.modulo} está registrado, pero su asociación queda pendiente de verificar porque se desconoce el total de módulos`);
      if (h.nivel === undefined) out.push(`Fila ${f.id}, hallazgo ${i + 1}: no se indicó nivel; la ubicación vertical queda pendiente de verificar`);
      else if (f.niveles.valor === null) out.push(`Fila ${f.id}, hallazgo ${i + 1}: el nivel ${h.nivel} está registrado, pero su asociación queda pendiente de verificar porque se desconoce el total de niveles`);
    });
    if (f.fabricante.valor === null) out.push(`Fila ${f.id}: identificar fabricante y serie (necesario para documentación y cargas)`);
    switch (f.placa.estado) {
      case "no_comprobada": out.push(`Fila ${f.id}: comprobar la placa de características`); break;
      case "ausente": case "ilegible": out.push(`Fila ${f.id}: placa ${f.placa.estado}: sin datos de cargas; pedir documentación del fabricante o criterio de técnico competente`); break;
      case "no_coincide": out.push(`Fila ${f.id}: la configuración no coincide con la placa: posible modificación sin aprobar (ITE-023); sus cargas no se aplican`); break;
    }
    for (const [k, v] of Object.entries(f.protecciones)) if (v === "no_comprobado") out.push(`Fila ${f.id}: comprobar ${k.replace(/_/g, " ")}`);
  }
  inst.cadenas_cotas.forEach((c) => { if (c.total_medido_mm === null) out.push(`Cadena ${c.id}: falta la cota total para comprobar la suma`); if (c.tramos.some((t) => t.mm === null)) out.push(`Cadena ${c.id}: hay tramos sin medida`); });
  return [...new Set(out)];
}

/** Comprueba que los tramos suman la cota total. La tolerancia la fija el inspector. */
export function comprobarCadena(c: z.infer<typeof CadenaCotas>, toleranciaMm: number) {
  if (!Number.isFinite(toleranciaMm) || toleranciaMm < 0) throw new Error("toleranciaMm debe ser >= 0 y la fija el inspector");
  if (c.total_medido_mm === null || c.tramos.some((t) => t.mm === null)) return { id: c.id, estado: "incompleta" as const, suma_mm: null, diferencia_mm: null, aviso: "Faltan cotas: no se puede comprobar la suma." };
  const suma = c.tramos.reduce((a, t) => a + (t.mm as number), 0);
  const dif = suma - c.total_medido_mm;
  return { id: c.id, estado: Math.abs(dif) <= toleranciaMm ? ("suma_ok" as const) : ("no_suma" as const), suma_mm: suma, diferencia_mm: dif,
    aviso: Math.abs(dif) <= toleranciaMm ? "" : "Revisar la lectura de las cotas (posible número mal leído) antes de dibujar." };
}
