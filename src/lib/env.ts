/** Lector mínimo de .env (sin dependencias). No pisa variables que ya existan en el entorno. */
import { existsSync, readFileSync } from "node:fs";

export function parsearEnv(texto: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const linea of texto.split(/\r?\n/)) {
    const l = linea.trim();
    if (!l || l.startsWith("#")) continue;
    const i = l.indexOf("=");
    if (i < 1) continue;
    let v = l.slice(i + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (v !== "") out[l.slice(0, i).trim()] = v; // los valores vacíos se ignoran
  }
  return out;
}

export function cargarEnv(ruta = ".env") {
  if (!existsSync(ruta)) return;
  for (const [k, v] of Object.entries(parsearEnv(readFileSync(ruta, "utf8")))) if (process.env[k] === undefined) process.env[k] = v;
}
