import { readdirSync } from "node:fs";
import { join, extname } from "node:path";
import exifr from "exifr";
import type { FotoMeta } from "./emparejado";

const EXT = new Set([".jpg", ".jpeg", ".png", ".heic", ".heif", ".tif", ".tiff"]);

/** Lee la hora de captura como TEXTO (sin zonas horarias): "2026:11:22 10:08:31" -> fecha + HH:MM. */
export async function leerMetaFoto(ruta: string): Promise<FotoMeta> {
  const archivo = ruta.split(/[\\/]/).pop()!;
  try {
    const tags = await exifr.parse(ruta, { pick: ["DateTimeOriginal", "CreateDate"], reviveValues: false });
    const raw: unknown = tags?.DateTimeOriginal ?? tags?.CreateDate;
    const m = typeof raw === "string" ? /^(\d{4})[:-](\d{2})[:-](\d{2})[ T](\d{2}):(\d{2})/.exec(raw) : null;
    if (!m) return { archivo, fecha: null, hora: null };
    return { archivo, fecha: `${m[1]}-${m[2]}-${m[3]}`, hora: `${m[4]}:${m[5]}` };
  } catch {
    return { archivo, fecha: null, hora: null };
  }
}

export async function leerCarpetaFotos(carpeta: string): Promise<FotoMeta[]> {
  const archivos = readdirSync(carpeta).filter((f) => EXT.has(extname(f).toLowerCase())).sort();
  return Promise.all(archivos.map((f) => leerMetaFoto(join(carpeta, f))));
}
