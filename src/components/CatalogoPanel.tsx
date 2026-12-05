"use client";

import { useEffect, useState } from "react";
import { llamarHerramienta } from "./types";

interface Regla {
  id: string;
  estado: string;
  norma: string;
  apartado: string;
  titulo: string;
  texto: string;
  aplica_a: string[];
  limite?: string;
}

export function CatalogoPanel() {
  const [texto, setTexto] = useState("");
  const [norma, setNorma] = useState("");
  const [aplicaA, setAplicaA] = useState("");
  const [soloVerificadas, setSoloVerificadas] = useState(false);
  const [reglas, setReglas] = useState<Regla[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  async function buscar() {
    setCargando(true);
    setError(null);
    const args: Record<string, unknown> = {};
    if (texto.trim()) args.texto = texto.trim();
    if (norma.trim()) args.norma = norma.trim();
    if (aplicaA.trim()) args.aplica_a = aplicaA.trim();
    if (soloVerificadas) args.solo_verificadas = true;

    const r = await llamarHerramienta<{ total: number; reglas: Regla[] }>("buscar_reglas", args);
    setCargando(false);
    if (r.ok) setReglas(r.result.reglas);
    else setError(r.error);
  }

  useEffect(() => {
    void buscar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="panel-stack">
      <section className="card">
        <h2>Catálogo de reglas ITE</h2>
        <p className="muted">
          Búsqueda determinista en <code>rules/ite.v0.1.json</code> (máx. 8 resultados por consulta). Toda regla{" "}
          <code>sin_verificar</code> debe contrastarse con la norma antes de emitir.
        </p>

        <form
          className="filter-bar"
          onSubmit={(e) => {
            e.preventDefault();
            void buscar();
          }}
        >
          <input
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Palabras clave (ej. puntal, clavija, placa, arriostramiento)…"
          />
          <input
            value={norma}
            onChange={(e) => setNorma(e.target.value)}
            placeholder="Norma (ej. 15635, 58014, NTP 852)"
          />
          <input
            value={aplicaA}
            onChange={(e) => setAplicaA(e.target.value)}
            placeholder="Elemento (puntal, larguero, clavija…)"
          />
          <label className="check-row inline-check">
            <input
              type="checkbox"
              checked={soloVerificadas}
              onChange={(e) => setSoloVerificadas(e.target.checked)}
            />
            <span>Solo verificadas</span>
          </label>
          <button type="submit" className="btn-prim" disabled={cargando}>
            {cargando ? "Buscando…" : "Buscar"}
          </button>
        </form>

        {error && <div className="alert alert-err">{error}</div>}
      </section>

      <div className="rules-grid">
        {reglas.length === 0 && !cargando && (
          <div className="card muted">No hay reglas que coincidan con los filtros actuales.</div>
        )}
        {reglas.map((r) => (
          <article key={r.id} className="card rule-card">
            <div className="rule-head">
              <div>
                <span className="rule-id">{r.id}</span>
                <strong>{r.titulo}</strong>
              </div>
              <span className={`badge ${r.estado === "verificada" ? "badge-verde" : "badge-ambar"}`}>
                {r.estado}
              </span>
            </div>
            <div className="rule-source">
              {r.norma} · ap. {r.apartado}
            </div>
            <p className="rule-text">{r.texto}</p>
            {r.limite && (
              <p className="rule-limit">
                <strong>Límite:</strong> {r.limite}
              </p>
            )}
            <div className="rule-tags">
              {r.aplica_a.map((tag) => (
                <span key={tag} className="pill">
                  {tag}
                </span>
              ))}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
