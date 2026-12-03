/** Uso: npm run preguntar -- "tu pregunta"   (configura el modelo en .env: ver .env.example) */
import { cargarEnv } from "../src/lib/env";
import { configDesdeEnv, ejecutar } from "../src/adapters/agente";

cargarEnv();
const pregunta = process.argv.slice(2).join(" ");
if (!pregunta) throw new Error('Escribe la pregunta: npm run preguntar -- "..."');
const cfg = configDesdeEnv();
if (!cfg.model) throw new Error("Falta MODEL_NAME en .env");
const r = await ejecutar({ ...cfg, pregunta });
console.log(r.respuesta);
console.error(`\n[modelo: ${cfg.model} · herramientas: ${r.traza.map((t) => t.herramienta).join(", ") || "ninguna"} · tokens: ${r.uso?.entrada ?? "?"} entrada / ${r.uso?.salida ?? "?"} salida]`);
