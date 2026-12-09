import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { abrir } from "../src/db/registro";
import {
  anadirMensaje, cerrarSesion, crearEspacio, guardarMemoria, guardarTarea,
  iniciarSesion, listarDecisiones, listarMensajes, listarTareas, recuperarMemoria, registrarDecision,
} from "../src/db/memoria";

let dir = "";
afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = "";
});

describe("memoria persistente de GSA Office", () => {
  it("conserva conversaciones, tareas, decisiones y memoria tras cerrar y reabrir SQLite", () => {
    dir = mkdtempSync(join(tmpdir(), "gsa-memory-"));
    const ruta = join(dir, "gsa.sqlite");
    let db = abrir(ruta);
    const workspace = crearEspacio(db, "Expediente demo", "Prueba de persistencia");
    const session = iniciarSesion(db, workspace.id);
    anadirMensaje(db, session, "user", "Revisar la documentación del fabricante");
    anadirMensaje(db, session, "assistant", "Queda pendiente localizar la tabla de cargas", { provider: "test", model: "mock" });
    guardarTarea(db, workspace.id, { title: "Localizar tabla de cargas", priority: 2 });
    registrarDecision(db, workspace.id, "Fuente documental", "Usar el manual vigente", "usuario");
    guardarMemoria(db, workspace.id, "contexto", { expediente: "demo", pendiente: true });
    db.close();

    db = abrir(ruta);
    expect(listarMensajes(db, session)).toHaveLength(2);
    expect(listarTareas(db, workspace.id)[0].title).toBe("Localizar tabla de cargas");
    expect(listarDecisiones(db, workspace.id)[0].title).toBe("Fuente documental");
    expect(recuperarMemoria(db, workspace.id, "contexto")).toEqual({ expediente: "demo", pendiente: true });
    cerrarSesion(db, session);
    db.close();
  });

  it("valida entradas vacías y no permite escribir en sesiones cerradas", () => {
    dir = mkdtempSync(join(tmpdir(), "gsa-memory-"));
    const db = abrir(join(dir, "gsa.sqlite"));
    const w = crearEspacio(db, "Prueba");
    const s = iniciarSesion(db, w.id);
    expect(() => crearEspacio(db, " ")).toThrow();
    expect(() => anadirMensaje(db, s, "user", " ")).toThrow();
    cerrarSesion(db, s);
    expect(() => anadirMensaje(db, s, "user", "mensaje")).toThrow();
    db.close();
  });
});
