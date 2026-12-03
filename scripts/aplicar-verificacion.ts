/** Uso: npm run rules:verificar -- verificacion/decisiones.csv "Nombre Apellidos" [AAAA-MM-DD]
 *  Aplica tus decisiones al catálogo (guarda una copia previa en rules/historial/). */
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from "node:fs";
import { Catalogo } from "../rules/schema";
import { aplicarVerificacion, leerDecisiones } from "../src/lib/verificacion";

const [csv, por, fechaArg] = process.argv.slice(2);
if (!csv || !por) throw new Error('Uso: npm run rules:verificar -- decisiones.csv "Nombre Apellidos" [AAAA-MM-DD]');
const fecha = fechaArg ?? new Date().toISOString().slice(0, 10);
const ruta = "rules/ite.v0.1.json";
const cat = Catalogo.parse(JSON.parse(readFileSync(ruta, "utf8")));
const { catalogo, resumen } = aplicarVerificacion(cat, leerDecisiones(readFileSync(csv, "utf8")), { por, fecha });
mkdirSync("rules/historial", { recursive: true });
copyFileSync(ruta, `rules/historial/ite.${fecha}.${Date.now()}.json`);
writeFileSync(ruta, JSON.stringify(catalogo, null, 2));
console.log(`Verificadas ${resumen.verificadas} · corregidas (en revisión) ${resumen.corregidas} · descartadas ${resumen.descartadas}`);
const n = (e: string) => catalogo.reglas.filter((r) => r.estado === e).length;
console.log(`Catálogo ahora: verificadas ${n("verificada")} · sin verificar ${n("sin_verificar")} · en revisión ${n("en_revision")} · obsoletas ${n("obsoleta")}`);
