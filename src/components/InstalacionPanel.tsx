"use client";

import { useEffect, useState } from "react";
import { llamarHerramienta } from "./types";

interface HallazgoEvaluado {
  hallazgo: { modulo: number; nivel?: number; elemento: string; tipo: string };
  clasificacion: { nivel: string; motivo: string; reglas: string[]; accion: string };
  ubicacion_verificada: boolean;
  estado_ubicacion: "verificada" | "parcial" | "pendiente";
}

interface ResultadoEvaluacion {
  emitible: boolean;
  estado: string;
  bloqueos: string[];
  pendientes: string[];
  filas: {
    id: string;
    peorHallazgo: string | null;
    placa: { estado: string; cargasAplicables: boolean; diferencias: string[]; accion: string };
    validaciones?: { validaciones: string[]; inspeccionExpertoObligatoria: boolean };
    hallazgos: HallazgoEvaluado[];
  }[];
  cotas: { id: string; eje: string; estado: string; diferencia_mm: number; aviso?: string }[];
  reglas: { id: string; estado: string; norma: string; apartado: string }[];
}

export function InstalacionPanel() {
  const [jsonTexto, setJsonTexto] = useState("");
  const [tolerancia, setTolerancia] = useState("20");
  const [resultado, setResultado] = useState<ResultadoEvaluacion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  async function cargarEjemplo() {
    setError(null);
    const res = await fetch("/api/ejemplo");
    const data = await res.json();
    setJsonTexto(JSON.stringify(data, null, 2));
  }

  useEffect(() => {
    void cargarEjemplo();
  }, []);

  async function evaluar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    let instalacion: unknown;
    try {
      instalacion = JSON.parse(jsonTexto);
    } catch {
      setError("El JSON de instalación no es válido.");
      return;
    }

    setCargando(true);
    const r = await llamarHerramienta<ResultadoEvaluacion>("evaluar_instalacion", {
      instalacion,
      tolerancia_mm: Number(tolerancia),
    });
    setCargando(false);
    if (r.ok) setResultado(r.result);
    else {
      setResultado(null);
      setError(r.error);
    }
  }

  return (
    <div className="panel-stack">
      <section className="card">
        <div className="toolbar-row">
          <div>
            <h2>Evaluador completo de instalación (Esquema v2)</h2>
            <p className="muted">
              Valida el esquema, comprueba cotas, compara placa vs nave, clasifica hallazgos y verifica ubicación y
              reglas citadas.
            </p>
          </div>
          <button type="button" className="btn-sec" onClick={() => void cargarEjemplo()}>
            Cargar ejemplo (EST-A)
          </button>
        </div>

        <form className="stack-form" onSubmit={evaluar}>
          <label>
            <span>JSON de instalación v2</span>
            <textarea
              className="json-editor"
              rows={12}
              value={jsonTexto}
              onChange={(e) => setJsonTexto(e.target.value)}
            />
          </label>

          <div className="inline-actions">
            <label className="tol-input">
              <span>Tolerancia cotas y placa (mm)</span>
              <input type="number" min="0" value={tolerancia} onChange={(e) => setTolerancia(e.target.value)} />
            </label>
            <button type="submit" className="btn-prim" disabled={cargando || !jsonTexto.trim()}>
              {cargando ? "Evaluando…" : "Evaluar instalación"}
            </button>
          </div>
        </form>

        {error && <div className="alert alert-err">{error}</div>}
      </section>

      {resultado && (
        <div className="panel-stack">
          <section className={`card banner-emision ${resultado.emitible ? "nivel-verde" : "nivel-rojo"}`}>
            <div className="result-head">
              <span className={`badge ${resultado.emitible ? "badge-verde" : "badge-rojo"}`}>
                {resultado.estado}
              </span>
              <span>{resultado.bloqueos.length} bloqueo(s) · {resultado.pendientes.length} dato(s) pendiente(s)</span>
            </div>
            {resultado.bloqueos.length > 0 && (
              <ul className="avisos-list">
                {resultado.bloqueos.map((b, i) => (
                  <li key={i}>{b}</li>
                ))}
              </ul>
            )}
          </section>

          <div className="two-col">
            <section className="card">
              <h3>Filas y hallazgos</h3>
              {resultado.filas.map((f) => (
                <div key={f.id} className="sub-card">
                  <div className="rule-head">
                    <strong>Fila {f.id}</strong>
                    <span className={`badge ${f.placa.cargasAplicables ? "badge-verde" : "badge-rojo"}`}>
                      Placa: {f.placa.estado} · Cargas: {f.placa.cargasAplicables ? "SÍ" : "NO"}
                    </span>
                  </div>
                  <p className="muted">{f.placa.accion}</p>
                  {f.hallazgos.map((h, idx) => (
                    <div key={idx} className={`hallazgo-row nivel-${h.clasificacion.nivel}`}>
                      <div className="rule-head">
                        <span>
                          Módulo {h.hallazgo.modulo}
                          {h.hallazgo.nivel !== undefined ? `, nivel ${h.hallazgo.nivel}` : ", nivel no indicado"} ·{" "}
                          <strong>{h.hallazgo.elemento}</strong>
                        </span>
                        <span className={`badge badge-${h.clasificacion.nivel}`}>
                          {h.clasificacion.nivel.toUpperCase()}
                        </span>
                      </div>
                      <div className="muted">
                        Ubicación: <strong>{h.estado_ubicacion.toUpperCase()}</strong> · Reglas:{" "}
                        {h.clasificacion.reglas.join(", ")}
                      </div>
                      <div>{h.clasificacion.motivo}</div>
                    </div>
                  ))}
                </div>
              ))}
            </section>

            <section className="card">
              <h3>Cotas, pendientes y reglas</h3>
              <h4>Cadenas de cotas</h4>
              {resultado.cotas.map((c) => (
                <div key={c.id} className="sub-card">
                  <strong>
                    {c.id} (eje {c.eje.toUpperCase()}):
                  </strong>{" "}
                  <span className={`badge ${c.estado === "suma_ok" ? "badge-verde" : "badge-rojo"}`}>{c.estado}</span>{" "}
                  {c.aviso && <span className="muted">· {c.aviso}</span>}
                </div>
              ))}

              <h4>Pendientes ({resultado.pendientes.length})</h4>
              <ul className="avisos-list">
                {resultado.pendientes.map((p, i) => (
                  <li key={i}>{p}</li>
                ))}
              </ul>

              <h4>Reglas citadas ({resultado.reglas.length})</h4>
              <div className="rule-tags">
                {resultado.reglas.map((r) => (
                  <span key={r.id} className="pill">
                    {r.id} ({r.estado})
                  </span>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
