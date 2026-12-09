-- Registro local de inspecciones (SQLite). La carpeta de cada inspección sigue siendo la fuente de los archivos;
-- la base indexa, relaciona y permite historial y alertas. Nada de normas UNE ni datos de cliente va al repo.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS cliente (
  id INTEGER PRIMARY KEY,
  nombre TEXT NOT NULL UNIQUE,
  notas TEXT
);

CREATE TABLE IF NOT EXISTS nave (
  id INTEGER PRIMARY KEY,
  cliente_id INTEGER NOT NULL REFERENCES cliente(id),
  nombre TEXT NOT NULL,
  direccion TEXT,
  UNIQUE (cliente_id, nombre)
);

CREATE TABLE IF NOT EXISTS instalacion (
  id INTEGER PRIMARY KEY,
  nave_id INTEGER NOT NULL REFERENCES nave(id),
  nombre TEXT NOT NULL,
  UNIQUE (nave_id, nombre)
);

CREATE TABLE IF NOT EXISTS inspeccion (
  id INTEGER PRIMARY KEY,
  instalacion_id INTEGER NOT NULL REFERENCES instalacion(id),
  tipo_sistema TEXT NOT NULL DEFAULT 'SYS-01',
  referencia TEXT NOT NULL UNIQUE,
  fecha TEXT NOT NULL,
  carpeta TEXT,
  estado TEXT NOT NULL DEFAULT 'borrador'
    CHECK (estado IN ('borrador','pendiente_verificacion','revisada','informe_emitido')),
  revisado_por TEXT,
  fecha_revision TEXT,
  proxima_ite TEXT,
  datos_json TEXT,
  CHECK (estado NOT IN ('revisada','informe_emitido') OR (revisado_por IS NOT NULL AND fecha_revision IS NOT NULL))
);

CREATE TABLE IF NOT EXISTS hallazgo (
  id INTEGER PRIMARY KEY,
  inspeccion_id INTEGER NOT NULL REFERENCES inspeccion(id) ON DELETE CASCADE,
  fila TEXT NOT NULL,
  modulo INTEGER NOT NULL,
  nivel INTEGER,
  elemento TEXT NOT NULL,
  tipo TEXT NOT NULL,
  direccion TEXT,
  desviacion_mm REAL,
  longitud_regla_mm REAL,
  foto_archivo TEXT,
  foto_hora TEXT,
  nota TEXT,
  nivel_riesgo TEXT CHECK (nivel_riesgo IN ('verde','ambar','rojo','descargar_consultar','requiere_dato','evaluar_caso')),
  reglas TEXT,
  confirmado_por TEXT,
  fecha_confirmacion TEXT,
  limite_reparacion TEXT,
  reparado_el TEXT
);
CREATE INDEX IF NOT EXISTS ix_hallazgo_inspeccion ON hallazgo(inspeccion_id);
CREATE INDEX IF NOT EXISTS ix_hallazgo_riesgo ON hallazgo(nivel_riesgo);
CREATE INDEX IF NOT EXISTS ix_inspeccion_fecha ON inspeccion(fecha);

CREATE TABLE IF NOT EXISTS ficha (
  inspeccion_id INTEGER PRIMARY KEY REFERENCES inspeccion(id) ON DELETE CASCADE,
  cabecera_json TEXT,
  conclusion TEXT,
  firmado_por TEXT,
  validado_por TEXT,
  fecha_validacion TEXT,
  CHECK (validado_por IS NULL OR (trim(validado_por) <> '' AND fecha_validacion IS NOT NULL))
);
CREATE TABLE IF NOT EXISTS punto_ficha (
  inspeccion_id INTEGER NOT NULL REFERENCES inspeccion(id) ON DELETE CASCADE,
  n INTEGER NOT NULL,
  texto TEXT NOT NULL,
  resultado TEXT CHECK (resultado IN ('OK','NC','NA','NV')),
  gravedad TEXT,
  observacion TEXT,
  evidencia TEXT,
  accion TEXT,
  responsable_plazo TEXT,
  PRIMARY KEY (inspeccion_id, n)
);
CREATE INDEX IF NOT EXISTS ix_punto_resultado ON punto_ficha(resultado);

-- Memoria persistente de trabajo: independiente del navegador y del proveedor LLM.
CREATE TABLE IF NOT EXISTS gsa_workspace (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  archived_at TEXT
);
CREATE TABLE IF NOT EXISTS gsa_work_session (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES gsa_workspace(id) ON DELETE CASCADE,
  started_at TEXT NOT NULL,
  ended_at TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed'))
);
CREATE INDEX IF NOT EXISTS ix_gsa_session_workspace ON gsa_work_session(workspace_id, started_at DESC);
CREATE TABLE IF NOT EXISTS gsa_conversation_message (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL REFERENCES gsa_work_session(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('system','user','assistant','tool')),
  content TEXT NOT NULL,
  created_at TEXT NOT NULL,
  provider TEXT,
  model TEXT,
  metadata_json TEXT
);
CREATE INDEX IF NOT EXISTS ix_gsa_message_session ON gsa_conversation_message(session_id, id);
CREATE TABLE IF NOT EXISTS gsa_work_task (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES gsa_workspace(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','in_progress','blocked','done','cancelled')),
  priority INTEGER NOT NULL DEFAULT 3 CHECK (priority BETWEEN 1 AND 5),
  due_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_gsa_task_workspace ON gsa_work_task(workspace_id, status, priority);
CREATE TABLE IF NOT EXISTS gsa_work_decision (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workspace_id TEXT NOT NULL REFERENCES gsa_workspace(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  source TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_gsa_decision_workspace ON gsa_work_decision(workspace_id, created_at DESC);
CREATE TABLE IF NOT EXISTS gsa_memory_value (
  workspace_id TEXT NOT NULL REFERENCES gsa_workspace(id) ON DELETE CASCADE,
  memory_key TEXT NOT NULL,
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (workspace_id, memory_key)
);
