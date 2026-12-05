"use client";

import { useState } from "react";
import { llamarHerramienta } from "./types";

interface ResultadoPlaca {
  estado: "coincide" | "no_coincide" | "ausente" | "ilegible";
  cargasAplicables: boolean;
  diferencias: string[];
  accion: string;
  referencias: string[];
}

interface ResultadoUne {
  situacion: string;
  validaciones: string[];
  inspeccionExpertoObligatoria: boolean;
  notas: string[];
  fuente: string;
}

const SITUACIONES_LISTA = [
  { id: 1, label: "1 — Situación original o inicial" },
  { id: 2, label: "2 — Cambio de unidad de carga" },
  { id: 3, label: "3 — Cambio del entorno (losa, temperatura, ambiente, equipo)" },
  { id: 4, label: "4 — Cambio de configuración de niveles (número o separación)" },
  { id: 5, label: "5 — Ampliación o reducción de módulos y/o pasillos" },
  { id: 6, label: "6 — Cambio de ubicación con idénticas condiciones del entorno" },
  { id: 7, label: "7 — Reemplazo de componentes dañados por otros no idénticos" },
  { id: 8, label: "8 — Reemplazo de componentes dañados por otros idénticos" },
  { id: 9, label: "9 — Reparación de componentes dañados" },
  { id: 10, label: "10 — Adición o eliminación de componentes" },
  { id: 11, label: "11 — Combinación de varias de las anteriores" },
];

function parsearAlturas(txt: string): number[] {
  return txt
    .split(/[,\s;]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map(Number);
}

export function PlacaUnePanel() {
  // Placa vs Nave
  const [estadoPlaca, setEstadoPlaca] = useState<"presente" | "ausente" | "ilegible">("presente");
  const [placaNiveles, setPlacaNiveles] = useState("4");
  const [placaAlturas, setPlacaAlturas] = useState("1500, 3000, 4500, 6000");
  const [obsNiveles, setObsNiveles] = useState("5");
  const [obsAlturas, setObsAlturas] = useState("1500, 3000, 4500, 6000, 7500");
  const [tolerancia, setTolerancia] = useState("20");
  const [resPlaca, setResPlaca] = useState<ResultadoPlaca | null>(null);
  const [errPlaca, setErrPlaca] = useState<string | null>(null);

  // UNE 58014
  const [situacion, setSituacion] = useState("4");
  const [masUnAnio, setMasUnAnio] = useState(true);
  const [usado, setUsado] = useState(false);
  const [resUne, setResUne] = useState<ResultadoUne | null>(null);
  const [errUne, setErrUne] = useState<string | null>(null);

  async function comprobarPlaca(e: React.FormEvent) {
    e.preventDefault();
    setErrPlaca(null);
    const observada = {
      niveles: Number(obsNiveles),
      alturas_mm: parsearAlturas(obsAlturas),
    };
    const placa =
      estadoPlaca === "presente"
        ? { niveles: Number(placaNiveles), alturas_mm: parsearAlturas(placaAlturas) }
        : null;

    const r = await llamarHerramienta<ResultadoPlaca>("comparar_placa_con_nave", {
      placa,
      placa_legible: estadoPlaca !== "ilegible",
      observada,
      tolerancia_mm: Number(tolerancia),
    });
    if (r.ok) setResPlaca(r.result);
    else {
      setResPlaca(null);
      setErrPlaca(r.error);
    }
  }

  async function consultarUne(e: React.FormEvent) {
    e.preventDefault();
    setErrUne(null);
    const r = await llamarHerramienta<ResultadoUne>("validaciones_requeridas", {
      situacion: Number(situacion),
      mas_de_un_anio: masUnAnio,
      usado,
    });
    if (r.ok) setResUne(r.result);
    else {
      setResUne(null);
      setErrUne(r.error);
    }
  }

  return (
    <div className="two-col">
      <section className="card">
        <h2>Placa de características vs Nave</h2>
        <p className="muted">
          Si la placa no coincide, falta o es ilegible, sus cargas nunca se aplican. La tolerancia la fija el inspector.
        </p>

        <form className="stack-form" onSubmit={comprobarPlaca}>
          <label>
            <span>Estado de la placa en nave</span>
            <select value={estadoPlaca} onChange={(e) => setEstadoPlaca(e.target.value as "presente" | "ausente" | "ilegible")}>
              <option value="presente">Presente y legible</option>
              <option value="ausente">Ausente (no hay placa)</option>
              <option value="ilegible">Ilegible</option>
            </select>
          </label>

          {estadoPlaca === "presente" && (
            <div className="form-grid">
              <label>
                <span>Niveles declarados en placa</span>
                <input type="number" min="1" value={placaNiveles} onChange={(e) => setPlacaNiveles(e.target.value)} />
              </label>
              <label>
                <span>Alturas declaradas (mm, separadas por coma)</span>
                <input value={placaAlturas} onChange={(e) => setPlacaAlturas(e.target.value)} />
              </label>
            </div>
          )}

          <div className="form-grid">
            <label>
              <span>Niveles observados en nave</span>
              <input type="number" min="1" value={obsNiveles} onChange={(e) => setObsNiveles(e.target.value)} />
            </label>
            <label>
              <span>Alturas observadas (mm, separadas por coma)</span>
              <input value={obsAlturas} onChange={(e) => setObsAlturas(e.target.value)} />
            </label>
          </div>

          <label>
            <span>Tolerancia fijada por el inspector (mm)</span>
            <input type="number" min="0" value={tolerancia} onChange={(e) => setTolerancia(e.target.value)} />
          </label>

          <button type="submit" className="btn-prim">
            Comparar placa con nave
          </button>
        </form>

        {errPlaca && <div className="alert alert-err">{errPlaca}</div>}
        {resPlaca && (
          <div className={`result-box ${resPlaca.cargasAplicables ? "nivel-verde" : "nivel-rojo"}`}>
            <div className="result-head">
              <span className={`badge ${resPlaca.cargasAplicables ? "badge-verde" : "badge-rojo"}`}>
                Estado: {resPlaca.estado.toUpperCase()} · Cargas aplicables: {resPlaca.cargasAplicables ? "SÍ" : "NO"}
              </span>
              {resPlaca.referencias.length > 0 && (
                <span className="reglas-inline">Refs: {resPlaca.referencias.join(", ")}</span>
              )}
            </div>
            {resPlaca.diferencias.length > 0 && (
              <ul className="avisos-list">
                {resPlaca.diferencias.map((d, i) => (
                  <li key={i}>{d}</li>
                ))}
              </ul>
            )}
            <p>
              <strong>Acción:</strong> {resPlaca.accion}
            </p>
          </div>
        )}
      </section>

      <section className="card">
        <h2>UNE 58014:2012 · Tabla 1 (Validaciones)</h2>
        <p className="muted">Determina qué validaciones exige la norma según la situación del equipo de almacenaje.</p>

        <form className="stack-form" onSubmit={consultarUne}>
          <label>
            <span>Situación (1–11)</span>
            <select value={situacion} onChange={(e) => setSituacion(e.target.value)}>
              {SITUACIONES_LISTA.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>

          <div className="check-stack">
            <label className="check-row">
              <input type="checkbox" checked={masUnAnio} onChange={(e) => setMasUnAnio(e.target.checked)} />
              <span>El equipo tiene más de 1 año de antigüedad</span>
            </label>
            <label className="check-row">
              <input type="checkbox" checked={usado} onChange={(e) => setUsado(e.target.checked)} />
              <span>Equipo usado / segunda mano</span>
            </label>
          </div>

          <button type="submit" className="btn-prim">
            Consultar validaciones UNE 58014
          </button>
        </form>

        {errUne && <div className="alert alert-err">{errUne}</div>}
        {resUne && (
          <div className="result-box nivel-ambar">
            <div className="result-head">
              <span className="badge badge-info">{resUne.situacion}</span>
            </div>
            <p>
              <strong>Validaciones requeridas:</strong>{" "}
              {resUne.validaciones.map((v) => (
                <span key={v} className="pill pill-val">
                  {v}
                </span>
              ))}
            </p>
            <p>
              <strong>Inspección por experto obligatoria:</strong>{" "}
              {resUne.inspeccionExpertoObligatoria ? "SÍ" : "No"}
            </p>
            {resUne.notas.length > 0 && (
              <ul className="avisos-list">
                {resUne.notas.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            )}
            <p className="muted">Fuente: {resUne.fuente}</p>
          </div>
        )}
      </section>
    </div>
  );
}
