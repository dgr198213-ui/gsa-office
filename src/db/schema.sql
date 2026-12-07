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

-- Una instalación = conjunto de filas de una nave que se inspecciona junta.
CREATE TABLE IF NOT EXISTS instalacion (
  id INTEGER PRIMARY KEY,
  nave_id INTEGER NOT NULL REFERENCES nave(id),
  nombre TEXT NOT NULL,
  UNIQUE (nave_id, nombre)
);

CREATE TABLE IF NOT EXISTS inspeccion (
  id INTEGER PRIMARY KEY,
  instalacion_id INTEGER NOT NULL REFERENCES instalacion(id),
  tipo_sistema TEXT NOT NULL DEFAULT 'SYS-01',  -- SYS-01..SYS-20 (maquetas de GSA)
  referencia TEXT NOT NULL UNIQUE,            -- p. ej. metadatos.id del JSON de instalación
  fecha TEXT NOT NULL,                        -- AAAA-MM-DD (fecha del levantamiento)
  carpeta TEXT,                               -- ruta local de la carpeta de la inspección
  estado TEXT NOT NULL DEFAULT 'borrador'
    CHECK (estado IN ('borrador','pendiente_verificacion','revisada','informe_emitido')),
  revisado_por TEXT,
  fecha_revision TEXT,
  proxima_ite TEXT,                           -- la fija una persona; el sistema solo avisa
  datos_json TEXT,                            -- instalación v2.0 (solo SYS-01); NULL en otros sistemas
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
  -- clasificación: la propone el código determinista; solo cuenta si 'confirmado_por' tiene nombre
  nivel_riesgo TEXT CHECK (nivel_riesgo IN ('verde','ambar','rojo','descargar_consultar','requiere_dato','evaluar_caso')),
  reglas TEXT,                                 -- IDs del catálogo separados por coma
  confirmado_por TEXT,
  fecha_confirmacion TEXT,
  -- seguimiento del ámbar (plazo de 4 semanas) y cierre
  limite_reparacion TEXT,
  reparado_el TEXT
);

CREATE INDEX IF NOT EXISTS ix_hallazgo_inspeccion ON hallazgo(inspeccion_id);
CREATE INDEX IF NOT EXISTS ix_hallazgo_riesgo ON hallazgo(nivel_riesgo);
CREATE INDEX IF NOT EXISTS ix_inspeccion_fecha ON inspeccion(fecha);

-- Ficha de inspección: una por inspección, con los puntos de la maqueta de su sistema.
CREATE TABLE IF NOT EXISTS ficha (
  inspeccion_id INTEGER PRIMARY KEY REFERENCES inspeccion(id) ON DELETE CASCADE,
  cabecera_json TEXT,                          -- campos de cabecera tal como los rellena el inspector
  conclusion TEXT,                             -- conclusión, limitaciones y derivación a especialista
  firmado_por TEXT,
  validado_por TEXT,
  fecha_validacion TEXT,
  CHECK (validado_por IS NULL OR (trim(validado_por) <> '' AND fecha_validacion IS NOT NULL))
);

CREATE TABLE IF NOT EXISTS punto_ficha (
  inspeccion_id INTEGER NOT NULL REFERENCES inspeccion(id) ON DELETE CASCADE,
  n INTEGER NOT NULL,
  texto TEXT NOT NULL,
  resultado TEXT CHECK (resultado IN ('OK','NC','NA','NV')),   -- NULL = aún sin rellenar
  gravedad TEXT,                               -- escala sin definir por GSA: texto libre
  observacion TEXT,
  evidencia TEXT,                              -- foto ID
  accion TEXT,
  responsable_plazo TEXT,
  PRIMARY KEY (inspeccion_id, n)
);
CREATE INDEX IF NOT EXISTS ix_punto_resultado ON punto_ficha(resultado);
