/**
 * Importa Catalogo_reglas_ITE_GSA_v0.1.xlsx -> rules/ite.v0.1.json
 * Uso: npm run rules:import -- ruta/al/archivo.xlsx
 * AJUSTA `COLUMNAS` a los encabezados reales de tu Excel.
 * Todo lo importado entra como "sin_verificar" salvo que la columna Estado diga otra cosa válida.
 */
import { readFileSync, writeFileSync } from "node:fs";
import * as XLSX from "xlsx";
import { Catalogo, Estado } from "../rules/schema";

const COLUMNAS = {
  id: "ID", norma: "Norma", apartado: "Apartado", titulo: "Título", texto: "Regla",
  aplica_a: "Aplica a", severidad: "Severidad", estado: "Estado",
  verificada_por: "Verificada por", fecha_verificacion: "Fecha verificación", notas: "Notas",
} as const;

const file = process.argv[2];
if (!file) throw new Error("Indica el .xlsx: npm run rules:import -- archivo.xlsx");

const wb = XLSX.read(readFileSync(file));
const filas = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[wb.SheetNames[0]], { defval: "" });
const s = (v: unknown) => String(v ?? "").trim();

const reglas = filas.map((f, i) => {
  const estado = Estado.safeParse(s(f[COLUMNAS.estado]).toLowerCase().replace(/\s+/g, "_"));
  return {
    id: s(f[COLUMNAS.id]) || `ITE-${String(i + 1).padStart(3, "0")}`,
    norma: s(f[COLUMNAS.norma]), apartado: s(f[COLUMNAS.apartado]),
    titulo: s(f[COLUMNAS.titulo]), texto: s(f[COLUMNAS.texto]),
    aplica_a: s(f[COLUMNAS.aplica_a]).split(",").map((x) => x.trim()).filter(Boolean),
    severidad: (s(f[COLUMNAS.severidad]).toLowerCase() || "informativa") as never,
    estado: estado.success ? estado.data : "sin_verificar",
    verificada_por: s(f[COLUMNAS.verificada_por]) || undefined,
    fecha_verificacion: s(f[COLUMNAS.fecha_verificacion]) || undefined,
    notas: s(f[COLUMNAS.notas]) || undefined,
  };
});

const cat = Catalogo.parse({ version: "0.1.0", reglas }); // falla con mensaje claro si algo no cuadra
writeFileSync("rules/ite.v0.1.json", JSON.stringify(cat, null, 2));
console.log(`Importadas ${cat.reglas.length} reglas`);
