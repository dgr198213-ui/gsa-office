import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { abrir, importarInspeccion, confirmarHallazgo, marcarReparado, alertas, historial } from "../src/db/registro";

const ejemplo = () => JSON.parse(readFileSync("planos/instalacion_ejemplo.json", "utf8"));
const o = { cliente: "Cliente ficticio", nave: "Nave 1", instalacion: "Convencional A" };

describe("registro local", () => {
  it("importa el ejemplo y clasifica el hallazgo con código determinista", () => {
    const db = abrir(":memory:");
    const id = importarInspeccion(db, ejemplo(), o);
    const h = db.prepare("SELECT * FROM hallazgo WHERE inspeccion_id=?").get(id) as any;
    expect(h.nivel_riesgo).toBe("ambar"); // 6 mm en vano: > 5 mm y < 10 mm (el doble)
    expect(h.confirmado_por).toBeNull();   // el sistema no confirma
    expect(h.limite_reparacion).toBe("2026-12-27"); // 29/11 + 28 días
  });

  it("rechaza reimportar la misma referencia", () => {
    const db = abrir(":memory:");
    importarInspeccion(db, ejemplo(), o);
    expect(() => importarInspeccion(db, ejemplo(), o)).toThrow();
  });

  it("rechaza datos inválidos de instalación", () => {
    const db = abrir(":memory:");
    const malo = ejemplo(); malo.filas[0].hallazgos[0].modulo = 99;
    expect(() => importarInspeccion(db, malo, o)).toThrow();
  });

  it("una inspección 'revisada' exige nombre y fecha", () => {
    const db = abrir(":memory:");
    const d = ejemplo(); d.metadatos.estado_revision = "revisado";
    expect(() => importarInspeccion(db, d, o)).toThrow();
  });

  it("la confirmación exige nombre", () => {
    const db = abrir(":memory:");
    importarInspeccion(db, ejemplo(), o);
    expect(() => confirmarHallazgo(db, 1, "  ", "2026-12-07")).toThrow();
    confirmarHallazgo(db, 1, "Dani", "2026-12-07");
    expect((db.prepare("SELECT confirmado_por c FROM hallazgo WHERE id=1").get() as any).c).toBe("Dani");
  });

  it("alertas de ámbar: próximo, vencido y desaparece al reparar", () => {
    const db = abrir(":memory:");
    importarInspeccion(db, ejemplo(), o);
    expect(alertas(db, "2026-12-15").map((a) => a.tipo)).toEqual(["ambar_proximo"]);
    expect(alertas(db, "2026-12-28").map((a) => a.tipo)).toEqual(["ambar_vencido"]);
    marcarReparado(db, 1, "2026-12-16");
    expect(alertas(db, "2026-12-28")).toEqual([]);
  });

  it("historial por instalación, más reciente primero", () => {
    const db = abrir(":memory:");
    importarInspeccion(db, ejemplo(), o);
    const d2 = ejemplo(); d2.metadatos.id = "EJEMPLO-ALM-02"; d2.metadatos.fecha_levantamiento = "2027-11-20";
    importarInspeccion(db, d2, o);
    const h = historial(db, 1) as any[];
    expect(h.map((x) => x.fecha)).toEqual(["2027-11-20", "2026-11-29"]);
  });
});
