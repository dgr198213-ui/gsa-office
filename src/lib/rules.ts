import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Catalogo, type Regla } from "../../rules/schema";

let cache: Catalogo | null = null;

export function cargarCatalogo(): Catalogo {
  if (cache) return cache;
  const raw = JSON.parse(readFileSync(join(process.env.GSA_RULES_DIR ?? join(process.cwd(), "rules"), "ite.v0.1.json"), "utf8"));
  cache = Catalogo.parse(raw); // falla al arrancar si el catálogo es inválido
  return cache;
}

export function obtenerRegla(id: string, cat = cargarCatalogo()): Regla | undefined {
  return cat.reglas.find((r) => r.id === id.toUpperCase());
}

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** Búsqueda determinista: mismos datos + misma consulta = mismo resultado. */
export function buscarReglas(
  q: { texto?: string; norma?: string; aplica_a?: string; soloVerificadas?: boolean },
  cat = cargarCatalogo(),
): Regla[] {
  const tokens = q.texto ? norm(q.texto).split(/\s+/).filter((t) => t.length > 2) : [];
  return cat.reglas
    .filter((r) => r.estado !== "obsoleta" && r.estado !== "plantilla")
    .filter((r) => !q.soloVerificadas || r.estado === "verificada")
    .filter((r) => !q.norma || norm(r.norma).includes(norm(q.norma)))
    .filter((r) => !q.aplica_a || r.aplica_a.map(norm).includes(norm(q.aplica_a)))
    .map((r) => {
      const hay = norm(`${r.titulo} ${r.texto} ${r.aplica_a.join(" ")}`);
      const score = tokens.filter((t) => hay.includes(t)).length;
      return { r, score };
    })
    .filter(({ score }) => tokens.length === 0 || score > 0)
    .sort((a, b) => b.score - a.score || a.r.id.localeCompare(b.r.id))
    .slice(0, 8)
    .map(({ r }) => r);
}
