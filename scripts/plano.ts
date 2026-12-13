/** Genera el esquema de implantación DXF de una instalación v2.0, con hoja y escala.
 *  npm run plano -- instalacion.json salida.dxf <toleranciaMm> [--formato A3] [--orientacion auto|horizontal|vertical] [--escala 200] [vista.png ...]
 *  La tolerancia en mm la fija quien inspecciona; no hay valor por defecto. */
import { readFileSync } from "node:fs";
import { generarPlano, type Formato, type Orientacion } from "../src/lib/plano";

const args = process.argv.slice(2);
const opt = (n: string) => { const i = args.indexOf(`--${n}`); if (i < 0) return undefined; const v = args[i + 1]; args.splice(i, 2); return v; };
const formato = opt("formato") as Formato | undefined;
const orientacion = opt("orientacion") as Orientacion | undefined;
const escala = opt("escala");
const [entrada, salida, tol, ...previas] = args;
if (!entrada || !salida || tol === undefined) {
  console.log("Uso: npm run plano -- instalacion.json salida.dxf <toleranciaMm> [--formato A4|A3|A2|A1] [--orientacion auto|horizontal|vertical] [--escala N] [vista.png]");
  process.exit(2);
}
const r = generarPlano(JSON.parse(readFileSync(entrada, "utf8")), { salidaDxf: salida, toleranciaMm: Number(tol), previas, formato, orientacion, escala: escala ? Number(escala) : undefined });
console.log(`DXF: ${r.dxf}\nHoja: ${r.hoja} · escala ${r.escala}${r.ajusta ? "" : "  (NO CABE)"}${r.borrador ? " · BORRADOR (el cajetín lo indica)" : ""}`);
r.avisos.forEach((a) => console.log("AVISO:", a));
