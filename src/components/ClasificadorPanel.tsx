"use client";

import { useState } from "react";
import { llamarHerramienta } from "./types";

interface Clasificacion {
  nivel: "verde" | "ambar" | "rojo" | "descargar_consultar" | "requiere_dato" | "evaluar_caso";
  motivo: string;
  reglas: string[];
  accion: string;
  avisos: string[];
}

const ETIQUETA_NIVEL: Record<Clasificacion["nivel"], string> = {
  verde: "VERDE",
  ambar: "ÁMBAR",
  rojo: "ROJO",
  descargar_consultar: "DESCARGAR Y CONSULTAR",
  requiere_dato: "FALTA DATO",
  evaluar_caso: "EVALUAR CASO",
};

function ResultadoClasificacion({ res }: { res: Clasificacion | null }) {
  if (!res) return null;
  return (
    <div className={`result-box nivel-${res.nivel}`}>
      <div className="result-head">
        <span className={`badge badge-${res.nivel}`}>{ETIQUETA_NIVEL[res.nivel]}</span>
        <span className="reglas-inline">Reglas: {res.reglas.join(", ")}</span>
      </div>
      <p>
        <strong>Motivo:</strong> {res.motivo}
      </p>
      <p>
        <strong>Acción:</strong> {res.accion}
      </p>
      {res.avisos.length > 0 && (
        <ul className="avisos-list">
          {res.avisos.map((a, i) => (
            <li key={i}>{a}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function ClasificadorPanel() {
  // Puntal / Celosía
  const [elemento, setElemento] = useState<"puntal" | "celosia">("puntal");
  const [direccion, setDireccion] = useState<"" | "vano" | "bastidor">("vano");
  const [desviacion, setDesviacion] = useState("6");
  const [reglaMm, setReglaMm] = useState("1000");
  const [resDeformacion, setResDeformacion] = useState<Clasificacion | null>(null);
  const [errDeformacion, setErrDeformacion] = useState<string | null>(null);

  // Larguero
  const [flechaNom, setFlechaNom] = useState("13.5");
  const [resVert, setResVert] = useState("3.5");
  const [resLat, setResLat] = useState("");
  const [conectorDef, setConectorDef] = useState(false);
  const [soldaduraGrieta, setSoldaduraGrieta] = useState(false);
  const [resLarguero, setResLarguero] = useState<Clasificacion | null>(null);
  const [errLarguero, setErrLarguero] = useState<string | null>(null);

  async function calcularDeformacion(e: React.FormEvent) {
    e.preventDefault();
    setErrDeformacion(null);
    const args: Record<string, unknown> = {
      elemento,
      desviacion_mm: Number(desviacion),
      longitud_regla_mm: Number(reglaMm || 1000),
    };
    if (elemento === "puntal" && direccion) args.direccion = direccion;
    const r = await llamarHerramienta<Clasificacion>("clasificar_deformacion", args);
    if (r.ok) setResDeformacion(r.result);
    else {
      setResDeformacion(null);
      setErrDeformacion(r.error);
    }
  }

  async function calcularLarguero(e: React.FormEvent) {
    e.preventDefault();
    setErrLarguero(null);
    const args: Record<string, unknown> = {
      conector_deformado: conectorDef,
      soldadura_grieta: soldaduraGrieta,
    };
    if (flechaNom.trim()) args.flecha_nominal_mm = Number(flechaNom);
    if (resVert.trim()) args.residual_vertical_mm = Number(resVert);
    if (resLat.trim()) args.residual_lateral_mm = Number(resLat);
    const r = await llamarHerramienta<Clasificacion>("evaluar_larguero", args);
    if (r.ok) setResLarguero(r.result);
    else {
      setResLarguero(null);
      setErrLarguero(r.error);
    }
  }

  return (
    <div className="two-col">
      <section className="card">
        <h2>Puntal o celosía (UNE-EN 15635 9.5 / NTP 852)</h2>
        <p className="muted">Cálculo determinista sin IA. Límites 1 m: puntal vano 5 mm, puntal bastidor 3 mm, celosía 10 mm.</p>

        <form className="stack-form" onSubmit={calcularDeformacion}>
          <label>
            <span>Elemento</span>
            <select value={elemento} onChange={(e) => setElemento(e.target.value as "puntal" | "celosia")}>
              <option value="puntal">Puntal</option>
              <option value="celosia">Celosía</option>
            </select>
          </label>

          {elemento === "puntal" && (
            <label>
              <span>Dirección del doblez</span>
              <select value={direccion} onChange={(e) => setDireccion(e.target.value as "" | "vano" | "bastidor")}>
                <option value="vano">Vano (dirección de los largueros — límite 5 mm)</option>
                <option value="bastidor">Bastidor (plano de la celosía — límite 3 mm)</option>
                <option value="">No indicada (pedirá dato)</option>
              </select>
            </label>
          )}

          <div className="form-grid">
            <label>
              <span>Desviación medida (mm)</span>
              <input type="number" step="0.1" min="0" value={desviacion} onChange={(e) => setDesviacion(e.target.value)} />
            </label>
            <label>
              <span>Longitud de regla (mm)</span>
              <input type="number" step="10" min="1" value={reglaMm} onChange={(e) => setReglaMm(e.target.value)} />
            </label>
          </div>

          <button type="submit" className="btn-prim">
            Clasificar deformación
          </button>
        </form>

        {errDeformacion && <div className="alert alert-err">{errDeformacion}</div>}
        <ResultadoClasificacion res={resDeformacion} />
      </section>

      <section className="card">
        <h2>Larguero (UNE-EN 15635 9.6)</h2>
        <p className="muted">No asume luz/200 si falta la flecha nominal del fabricante: si falta el dato, lo pide.</p>

        <form className="stack-form" onSubmit={calcularLarguero}>
          <div className="form-grid">
            <label>
              <span>Flecha nominal fabricante (mm)</span>
              <input
                type="number"
                step="0.1"
                min="0"
                value={flechaNom}
                onChange={(e) => setFlechaNom(e.target.value)}
                placeholder="Vacío si desconocida"
              />
            </label>
            <label>
              <span>Deformación residual vertical (mm)</span>
              <input
                type="number"
                step="0.1"
                min="0"
                value={resVert}
                onChange={(e) => setResVert(e.target.value)}
                placeholder="> 20% flecha"
              />
            </label>
            <label>
              <span>Deformación residual lateral (mm)</span>
              <input
                type="number"
                step="0.1"
                min="0"
                value={resLat}
                onChange={(e) => setResLat(e.target.value)}
                placeholder="> 50% flecha"
              />
            </label>
          </div>

          <div className="check-stack">
            <label className="check-row">
              <input type="checkbox" checked={conectorDef} onChange={(e) => setConectorDef(e.target.checked)} />
              <span>Conector con deformación visible (ITE-011)</span>
            </label>
            <label className="check-row">
              <input type="checkbox" checked={soldaduraGrieta} onChange={(e) => setSoldaduraGrieta(e.target.checked)} />
              <span>Indicio de grieta en soldadura larguero-conector (ITE-012)</span>
            </label>
          </div>

          <button type="submit" className="btn-prim">
            Evaluar larguero
          </button>
        </form>

        {errLarguero && <div className="alert alert-err">{errLarguero}</div>}
        <ResultadoClasificacion res={resLarguero} />
      </section>
    </div>
  );
}
