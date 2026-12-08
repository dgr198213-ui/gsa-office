/** Uso: npm run doctor [-- --probar]. La prueba solo admite un modelo local bajo FREE_ONLY. */
import { spawnSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { cargarEnv } from "../src/lib/env";
import { configDesdeEnv, ejecutar } from "../src/adapters/agente";
import { assertFreeOnlyConfig } from "../src/lib/ai-policy";
import { Catalogo } from "../rules/schema";

cargarEnv();
let fallos = 0;
const linea = (ok: boolean | "aviso", t: string) => { if (ok === false) fallos++; console.log(`${ok === true ? "OK   " : ok === "aviso" ? "AVISO" : "FALLA"} ${t}`); };

const major = Number(process.versions.node.split(".")[0]);
linea(major >= 20, `Node ${process.versions.node} (se necesita 20 o superior)`);
try {
  const c = Catalogo.parse(JSON.parse(readFileSync("rules/ite.v0.1.json", "utf8")));
  const n = (e: string) => c.reglas.filter((r) => r.estado === e).length;
  linea(true, `Catálogo válido: ${c.reglas.length} reglas · verificadas ${n("verificada")} · sin verificar ${n("sin_verificar")}`);
  if (n("verificada") === 0) linea("aviso", "Ninguna regla está verificada: todo informe saldrá como BORRADOR (verificacion/).");
} catch (e) { linea(false, `Catálogo inválido: ${(e as Error).message.slice(0, 120)}`); }
linea(existsSync(".env") ? true : "aviso", existsSync(".env") ? "Archivo .env encontrado" : "No hay .env: copia .env.example a .env y configura un modelo local");
let cfg;
try {
  cfg = assertFreeOnlyConfig(configDesdeEnv());
  linea(true, `Modelo local autorizado: ${cfg.model} · ${cfg.baseUrl}`);
} catch (e) { linea(false, (e as Error).message); }
const py = ["python", "python3", "py"].find((c) => spawnSync(c, ["--version"]).status === 0);
linea(py ? true : "aviso", py ? `Python encontrado (${py})` : "Python no encontrado: hace falta para plano y cartel");
if (py) { const m = spawnSync(py, ["-c", "import ezdxf, reportlab"]); linea(m.status === 0 ? true : "aviso", m.status === 0 ? "ezdxf y reportlab instalados" : "Faltan ezdxf/reportlab: pip install -r planos/requirements.txt"); }

if (process.argv.includes("--probar") && cfg) {
  try {
    const r = await ejecutar({ ...cfg, pregunta: "Según la UNE 58014, ¿qué validaciones exige un cambio en el número de niveles de una estantería con más de un año?" });
    linea(r.traza.some((t) => t.herramienta === "validaciones_requeridas"), `Prueba local: usó ${r.traza.map((t) => t.herramienta).join(", ") || "ninguna herramienta"} · ${r.uso?.entrada ?? "?"}/${r.uso?.salida ?? "?"} tokens`);
    console.log(`\nRespuesta del modelo:\n${r.respuesta}`);
  } catch (e) { linea(false, `Prueba local fallida: ${(e as Error).message.slice(0, 200)}`); }
}
console.log(fallos ? `\n${fallos} problema(s) por resolver.` : "\nTodo en orden.");
process.exit(fallos ? 1 : 0);
