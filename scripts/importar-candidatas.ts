/** Uso: npm run rules:candidatas -- tabla.csv   -> escribe rules/candidatas.json (NO toca el catálogo) */
import { readFileSync, writeFileSync } from "node:fs";
import { importarCandidatas } from "../src/lib/candidatas";

const archivo = process.argv[2];
if (!archivo) throw new Error("Indica el CSV exportado del Notebook");
const c = importarCandidatas(readFileSync(archivo, "utf8"));
writeFileSync("rules/candidatas.json", JSON.stringify({ importado_de: archivo, candidatas: c }, null, 2));
const por = (f: (x: (typeof c)[number]) => boolean) => c.filter(f).length;
console.log(`${c.length} candidatas · completas ${por((x) => x.completa)} · incompletas ${por((x) => !x.completa)} · ITE ${por((x) => x.alcance_sugerido === "ite")} · diseño ${por((x) => x.alcance_sugerido === "diseno")}`);
console.log("Ninguna entra al catálogo automáticamente: hay que contrastarlas con la página citada.");
