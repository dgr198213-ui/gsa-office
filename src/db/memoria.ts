/**
 * Memoria de trabajo persistente de GSA Office.
 * Los datos se guardan en SQLite; nunca dependen del historial del proveedor LLM.
 */
import { randomUUID } from "node:crypto";
import type Database from "better-sqlite3";

export type DbMemoria = Database.Database;
export type RolMensaje = "system" | "user" | "assistant" | "tool";
export type EstadoTarea = "pending" | "in_progress" | "blocked" | "done" | "cancelled";
const ahora = () => new Date().toISOString();

export interface EspacioTrabajo {
  id: string; title: string; description: string | null;
  created_at: string; updated_at: string; archived_at: string | null;
}
export interface SesionTrabajo {
  id: string; workspace_id: string; started_at: string; ended_at: string | null; status: "open" | "closed";
}
export interface MensajePersistente {
  id: number; session_id: string; role: RolMensaje; content: string; created_at: string;
  provider: string | null; model: string | null; metadata_json: string | null;
}
export interface TareaPersistente {
  id: string; workspace_id: string; title: string; description: string | null;
  status: EstadoTarea; priority: number; due_at: string | null; created_at: string; updated_at: string;
}

export function crearEspacio(db: DbMemoria, title: string, description?: string): EspacioTrabajo {
  const limpio = title.trim();
  if (!limpio) throw new Error("El espacio de trabajo necesita un título.");
  const id = randomUUID(), fecha = ahora();
  db.prepare("INSERT INTO gsa_workspace(id,title,description,created_at,updated_at) VALUES (?,?,?,?,?)")
    .run(id, limpio, description?.trim() || null, fecha, fecha);
  return obtenerEspacio(db, id)!;
}
export function obtenerEspacio(db: DbMemoria, id: string): EspacioTrabajo | undefined {
  return db.prepare("SELECT * FROM gsa_workspace WHERE id=?").get(id) as EspacioTrabajo | undefined;
}
export function listarEspacios(db: DbMemoria): EspacioTrabajo[] {
  return db.prepare("SELECT * FROM gsa_workspace WHERE archived_at IS NULL ORDER BY updated_at DESC").all() as EspacioTrabajo[];
}
export function iniciarSesion(db: DbMemoria, workspaceId: string): string {
  if (!obtenerEspacio(db, workspaceId)) throw new Error("No existe el espacio de trabajo.");
  const id = randomUUID();
  db.prepare("INSERT INTO gsa_work_session(id,workspace_id,started_at,status) VALUES (?,?,?,'open')").run(id, workspaceId, ahora());
  return id;
}
export function listarSesiones(db: DbMemoria, workspaceId: string): SesionTrabajo[] {
  return db.prepare("SELECT * FROM gsa_work_session WHERE workspace_id=? ORDER BY started_at DESC").all(workspaceId) as SesionTrabajo[];
}
export function cerrarSesion(db: DbMemoria, sessionId: string): void {
  const result = db.prepare("UPDATE gsa_work_session SET status='closed', ended_at=? WHERE id=? AND status='open'").run(ahora(), sessionId);
  if (!result.changes) throw new Error("La sesión no existe o ya estaba cerrada.");
}
export function anadirMensaje(
  db: DbMemoria, sessionId: string, role: RolMensaje, content: string,
  metadata: { provider?: string; model?: string; metadata?: unknown } = {},
): number {
  if (!content.trim()) throw new Error("No se puede guardar un mensaje vacío.");
  const sesion = db.prepare("SELECT status FROM gsa_work_session WHERE id=?").get(sessionId) as { status: string } | undefined;
  if (!sesion || sesion.status !== "open") throw new Error("La sesión no existe o está cerrada.");
  const metadataJson = metadata.metadata === undefined ? null : (JSON.stringify(metadata.metadata) ?? "null");
  const r = db.prepare("INSERT INTO gsa_conversation_message(session_id,role,content,created_at,provider,model,metadata_json) VALUES (?,?,?,?,?,?,?)")
    .run(sessionId, role, content, ahora(), metadata.provider ?? null, metadata.model ?? null, metadataJson);
  return Number(r.lastInsertRowid);
}
export function listarMensajes(db: DbMemoria, sessionId: string, limit = 500): MensajePersistente[] {
  const n = Math.max(1, Math.min(5000, Math.trunc(limit)));
  return db.prepare("SELECT * FROM gsa_conversation_message WHERE session_id=? ORDER BY id ASC LIMIT ?").all(sessionId, n) as MensajePersistente[];
}
export function guardarTarea(
  db: DbMemoria, workspaceId: string,
  input: { title: string; description?: string; status?: EstadoTarea; priority?: number; dueAt?: string },
): TareaPersistente {
  const title = input.title.trim(), priority = input.priority ?? 3;
  if (!title) throw new Error("La tarea necesita un título.");
  if (!Number.isInteger(priority) || priority < 1 || priority > 5) throw new Error("La prioridad debe estar entre 1 y 5.");
  const fecha = ahora(), id = randomUUID();
  db.prepare("INSERT INTO gsa_work_task(id,workspace_id,title,description,status,priority,due_at,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)")
    .run(id, workspaceId, title, input.description?.trim() || null, input.status ?? "pending", priority, input.dueAt ?? null, fecha, fecha);
  db.prepare("UPDATE gsa_workspace SET updated_at=? WHERE id=?").run(fecha, workspaceId);
  return db.prepare("SELECT * FROM gsa_work_task WHERE id=?").get(id) as TareaPersistente;
}
export function listarTareas(db: DbMemoria, workspaceId: string): TareaPersistente[] {
  return db.prepare("SELECT * FROM gsa_work_task WHERE workspace_id=? ORDER BY status, priority, created_at").all(workspaceId) as TareaPersistente[];
}
export function registrarDecision(db: DbMemoria, workspaceId: string, title: string, content: string, source?: string): number {
  if (!title.trim() || !content.trim()) throw new Error("La decisión necesita título y contenido.");
  const r = db.prepare("INSERT INTO gsa_work_decision(workspace_id,title,content,source,created_at) VALUES (?,?,?,?,?)")
    .run(workspaceId, title.trim(), content.trim(), source ?? null, ahora());
  db.prepare("UPDATE gsa_workspace SET updated_at=? WHERE id=?").run(ahora(), workspaceId);
  return Number(r.lastInsertRowid);
}
export function listarDecisiones(db: DbMemoria, workspaceId: string) {
  return db.prepare("SELECT * FROM gsa_work_decision WHERE workspace_id=? ORDER BY id DESC").all(workspaceId) as {
    id: number; workspace_id: string; title: string; content: string; source: string | null; created_at: string;
  }[];
}
export function guardarMemoria(db: DbMemoria, workspaceId: string, key: string, value: unknown): void {
  if (!key.trim()) throw new Error("La clave de memoria no puede estar vacía.");
  const json = JSON.stringify(value);
  if (json === undefined) throw new Error("El valor de memoria no se puede serializar como JSON.");
  const fecha = ahora();
  db.prepare("INSERT INTO gsa_memory_value(workspace_id,memory_key,value_json,updated_at) VALUES (?,?,?,?) ON CONFLICT(workspace_id,memory_key) DO UPDATE SET value_json=excluded.value_json, updated_at=excluded.updated_at")
    .run(workspaceId, key.trim(), json, fecha);
  db.prepare("UPDATE gsa_workspace SET updated_at=? WHERE id=?").run(fecha, workspaceId);
}
export function recuperarMemoria<T = unknown>(db: DbMemoria, workspaceId: string, key: string): T | undefined {
  const row = db.prepare("SELECT value_json FROM gsa_memory_value WHERE workspace_id=? AND memory_key=?").get(workspaceId, key) as { value_json: string } | undefined;
  return row ? JSON.parse(row.value_json) as T : undefined;
}
