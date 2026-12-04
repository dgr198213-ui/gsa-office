/**
 * Compara la configuración que declara la placa de características con la observada en la nave.
 * Determinista. La tolerancia NO se inventa: la fija quien inspecciona (la UNE-EN 15620 tiene
 * tolerancias de montaje que aún no están verificadas en el catálogo).
 */
export type EstadoPlaca = "coincide" | "no_coincide" | "ausente" | "ilegible";

export interface Configuracion {
  niveles: number;
  alturas_mm: number[]; // altura de cada larguero sobre el suelo, ascendente
  carga_nivel_kg?: number[];
  carga_bastidor_kg?: number;
}

export interface ResultadoConfiguracion {
  estado: EstadoPlaca;
  cargasAplicables: boolean; // true solo si coincide; aun así quedan pendientes de validación humana
  diferencias: string[];
  accion: string;
  referencias: string[];
}

export function compararConfiguracion(
  placa: Configuracion | null,
  observada: Configuracion,
  toleranciaMm: number,
  placaLegible = true,
): ResultadoConfiguracion {
  if (!Number.isFinite(toleranciaMm) || toleranciaMm < 0) throw new Error("toleranciaMm debe ser un número >= 0 fijado por el inspector");
  if (observada.alturas_mm.length !== observada.niveles) throw new Error("observada: alturas_mm no coincide con niveles");
  if (observada.alturas_mm.some((h) => !Number.isFinite(h) || h <= 0)) throw new Error("observada: todas las alturas deben ser números finitos positivos");
  if (placa?.alturas_mm.some((h) => !Number.isFinite(h) || h <= 0)) throw new Error("placa: todas las alturas deben ser números finitos positivos");

  if (placa === null) {
    return {
      estado: placaLegible ? "ausente" : "ilegible",
      cargasAplicables: false,
      diferencias: [],
      accion: "Sin datos de cargas fiables: no usar valores por parecido con otro sistema. Pedir documentación al fabricante o criterio de un técnico competente.",
      referencias: ["ITE-022"],
    };
  }

  const dif: string[] = [];
  if (placa.niveles !== observada.niveles) {
    dif.push(`Niveles: placa ${placa.niveles}, observado ${observada.niveles}`);
  }
  if (placa.alturas_mm.length !== placa.niveles) {
    dif.push(`Alturas declaradas incompletas o inconsistentes: la placa declara ${placa.niveles} niveles, pero contiene ${placa.alturas_mm.length} alturas`);
  }

  // Evita comparar entradas inexistentes y obtener NaN, que no activa d > tolerancia.
  if (placa.alturas_mm.length === placa.niveles && placa.niveles === observada.niveles) {
    placa.alturas_mm.forEach((h, i) => {
      const d = Math.abs(h - observada.alturas_mm[i]);
      if (d > toleranciaMm) dif.push(`Nivel ${i + 1}: placa ${h} mm, observado ${observada.alturas_mm[i]} mm (diferencia ${d} mm)`);
    });
  }

  if (dif.length === 0) {
    return {
      estado: "coincide",
      cargasAplicables: true,
      diferencias: [],
      accion: "La configuración observada coincide con la placa dentro de la tolerancia indicada. Las cargas de la placa siguen requiriendo validación de una persona responsable.",
      referencias: ["ITE-022"],
    };
  }
  return {
    estado: "no_coincide",
    cargasAplicables: false,
    diferencias: dif,
    accion: "La placa no describe la configuración actual: no usar sus cargas. Indicar posible modificación sin aprobar y pedir recálculo y aprobación al responsable del diseño o al fabricante.",
    referencias: ["ITE-023", "ITE-018", "UNE 58014 Tabla 1, situación 4 (herramienta validaciones_requeridas)"],
  };
}
