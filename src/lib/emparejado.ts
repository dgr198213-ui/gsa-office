/**
 * Emparejado foto <-> entrada del manuscrito por hora de captura.
 * Lógica pura y determinista: el LLM solo transcribe "estantería 1 foto 10:08"; esto decide qué foto es.
 */
export type Hora = string; // "HH:MM"

export interface EntradaManuscrito {
  estanteria: string;   // "1", "2B"...
  hora: Hora;
  nota?: string;        // daño anotado, etc.
}
export interface FotoMeta {
  archivo: string;
  fecha: string | null; // "YYYY-MM-DD" (EXIF)
  hora: Hora | null;    // "HH:MM" (EXIF)
}
export interface Asignacion {
  entrada: EntradaManuscrito;
  fotos: { archivo: string; diferenciaMin: number }[];
  aproximada: boolean;  // alguna foto no coincide exacta en el minuto
}
export interface ResultadoEmparejado {
  asignaciones: Asignacion[];
  ambiguas: { archivo: string; candidatas: EntradaManuscrito[] }[]; // empate entre estanterías distintas
  fotosSinAsignar: string[];     // incl. fotos sin hora EXIF
  fotosSinHora: string[];        // subconjunto: no tienen EXIF
  entradasSinFoto: EntradaManuscrito[];
}

export const aMinutos = (h: Hora): number => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(h.trim());
  if (!m) throw new Error(`Hora inválida: ${h}`);
  const [hh, mm] = [Number(m[1]), Number(m[2])];
  if (hh > 23 || mm > 59) throw new Error(`Hora inválida: ${h}`);
  return hh * 60 + mm;
};

export function emparejar(
  entradas: EntradaManuscrito[],
  fotos: FotoMeta[],
  opts: { toleranciaMin?: number; fecha?: string } = {},
): ResultadoEmparejado {
  const tol = opts.toleranciaMin ?? 1;
  const asignaciones: Asignacion[] = entradas.map((entrada) => ({ entrada, fotos: [], aproximada: false }));
  const ambiguas: ResultadoEmparejado["ambiguas"] = [];
  const fotosSinAsignar: string[] = [];
  const fotosSinHora: string[] = [];

  for (const foto of fotos) {
    if (!foto.hora || (opts.fecha && foto.fecha && foto.fecha !== opts.fecha)) {
      fotosSinAsignar.push(foto.archivo);
      if (!foto.hora) fotosSinHora.push(foto.archivo);
      continue;
    }
    const t = aMinutos(foto.hora);
    const cand = asignaciones
      .map((a) => ({ a, d: Math.abs(aMinutos(a.entrada.hora) - t) }))
      .filter((c) => c.d <= tol);
    if (cand.length === 0) { fotosSinAsignar.push(foto.archivo); continue; }

    const min = Math.min(...cand.map((c) => c.d));
    const mejores = cand.filter((c) => c.d === min);
    const estanterias = new Set(mejores.map((c) => c.a.entrada.estanteria));
    if (estanterias.size > 1) {
      ambiguas.push({ archivo: foto.archivo, candidatas: mejores.map((c) => c.a.entrada) });
      continue;
    }
    const destino = mejores[0].a; // misma estantería repetida: basta la primera
    destino.fotos.push({ archivo: foto.archivo, diferenciaMin: min });
    if (min > 0) destino.aproximada = true;
  }

  return {
    asignaciones,
    ambiguas,
    fotosSinAsignar,
    fotosSinHora,
    entradasSinFoto: asignaciones.filter((a) => a.fotos.length === 0).map((a) => a.entrada),
  };
}
