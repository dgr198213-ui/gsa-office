/** Uso: npm run preguntar -- "tu pregunta" (modo seguro: FREE_ONLY y modelo local). */
import { cargarEnv } from "../src/lib/env";
import { configDesdeEnv, ejecutar } from "../src/adapters/agente";
import { assertFreeOnlyConfig } from "../src/lib/ai-policy";

cargarEnv();
const pregunta = process.argv.slice(2).join(" ");
if (!pregunta) throw new Error('Escribe la pregunta: npm run preguntar -- "..."');
const cfg = assertFreeOnlyConfig(configDesdeEnv());
const r = await ejecutar({ ...cfg, pregunta });
console.log(r.respuesta);
console.error(`\n[modelo local: ${cfg.model} · herramientas: ${r.traza.map((t) => t.herramienta).join(", ") || "ninguna"} · tokens: ${r.uso?.entrada ?? "?"} entrada / ${r.uso?.salida ?? "?"} salida]`);
