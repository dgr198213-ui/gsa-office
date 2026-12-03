/** Uso: npm run fotos:revisar -- "C:\\Inspecciones\\cliente-2026-11-22\\fotos"
 *  Avisa si las fotos han perdido la hora (p.ej. por pasar por WhatsApp). */
import { leerCarpetaFotos } from "../src/lib/exif";

const carpeta = process.argv[2];
if (!carpeta) throw new Error("Indica la carpeta de fotos");
const fotos = await leerCarpetaFotos(carpeta);
const sin = fotos.filter((f) => !f.hora);
for (const f of fotos) console.log(`${f.archivo}\t${f.fecha ?? "—"}\t${f.hora ?? "SIN HORA"}`);
console.log(`\n${fotos.length} fotos · ${fotos.length - sin.length} con hora · ${sin.length} sin hora`);
if (sin.length) console.log("⚠ Las fotos sin hora no se pueden emparejar. ¿Pasaron por WhatsApp/Telegram o se exportaron comprimidas?");
