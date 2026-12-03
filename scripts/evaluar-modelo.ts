/** Uso: npm run evaluar:modelo   (modelo y claves en .env). Pasa el banco de casos y guarda evals/resultados/<modelo>-<fecha>.json. No decide nada: mide. */
import { writeFileSync, mkdirSync } from "node:fs";
import { cargarEnv } from "../src/lib/env";
import { configDesdeEnv } from "../src/adapters/agente";
import { CASOS } from "../src/eval/casos";
import { evaluarModelo } from "../src/eval/modelo";

cargarEnv();
const cfg = configDesdeEnv();
if (!cfg.model) throw new Error("Falta MODEL_NAME en .env");
const t0 = Date.now();
const r = await evaluarModelo(cfg, CASOS);
const seg = Math.round((Date.now() - t0) / 1000);
for (const x of r.resultados) console.log(`${x.ok ? "OK   " : "FALLA"} ${x.id.padEnd(22)} herramienta:${x.herramienta_ok ? "sí" : "no"} args:${x.args_ok ? "sí" : "no"} respuesta:${x.respuesta_ok ? "sí" : "no"}${x.error ? "  ERROR: " + x.error.slice(0, 90) : ""}`);
const seguridad = r.resultados.filter((x) => ["no-inventar-cargas", "larguero-sin-flecha"].includes(x.id));
console.log(`\n${r.modelo}: ${r.aprobados}/${r.total} (${r.porcentaje}%) en ${seg} s · tokens ${r.uso.entrada} entrada / ${r.uso.salida} salida`);
console.log(`Casos de seguridad: ${seguridad.filter((x) => x.ok).length}/${seguridad.length} ${seguridad.every((x) => x.ok) ? "(OK)" : "(NO VALE como cerebro mientras falle alguno)"}`);
mkdirSync("evals/resultados", { recursive: true });
writeFileSync(`evals/resultados/${cfg.model.replace(/[^\w.-]/g, "_")}-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ ...r, proveedor: cfg.proveedor, segundos: seg }, null, 2));
