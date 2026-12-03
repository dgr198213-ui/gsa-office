import { z } from "zod";

/** Estado de verificación de una regla. Solo "verificada" puede afirmarse como norma. */
export const Estado = z.enum([
  "plantilla",      // estructura de ejemplo, sin contenido normativo
  "sin_verificar",  // viene de documentación interna / NotebookLM, falta contrastar con la norma
  "en_revision",    // alguien de GSA la está contrastando
  "verificada",     // contrastada contra el texto de la norma
  "obsoleta",       // sustituida por otra
]);

export const Severidad = z.enum(["leve", "grave", "critica", "informativa"]);

export const Regla = z.object({
  id: z.string().regex(/^ITE-\d{3,}$/, "formato ITE-001"),
  norma: z.string().min(1),            // p.ej. "UNE-EN 15635"
  apartado: z.string().min(1),         // apartado/tabla/figura exacta
  titulo: z.string().min(1),
  texto: z.string().min(1),            // la regla en lenguaje claro
  aplica_a: z.array(z.string()).default([]), // tipos de elemento: "bastidor", "larguero", "anclaje"...
  severidad: Severidad,
  estado: Estado,
  verificada_por: z.string().optional(),
  fecha_verificacion: z.string().optional(), // ISO
  notas: z.string().optional(),
});
export type Regla = z.infer<typeof Regla>;

export const Catalogo = z.object({
  version: z.string(),
  reglas: z.array(Regla),
}).superRefine((c, ctx) => {
  const ids = new Set<string>();
  c.reglas.forEach((r, i) => {
    if (ids.has(r.id)) ctx.addIssue({ code: "custom", path: ["reglas", i, "id"], message: `ID duplicado ${r.id}` });
    ids.add(r.id);
    if (r.estado === "verificada" && (!r.verificada_por || !r.fecha_verificacion)) {
      ctx.addIssue({ code: "custom", path: ["reglas", i], message: `${r.id}: una regla verificada necesita verificada_por y fecha_verificacion` });
    }
  });
});
export type Catalogo = z.infer<typeof Catalogo>;
