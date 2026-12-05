"use client";

import { useState } from "react";
import type { ConfigChatOverride, EstadoApp, TrazaHerramienta } from "./types";

interface MensajeChat {
  id: string;
  role: "user" | "assistant";
  content: string;
  traza?: TrazaHerramienta[];
  uso?: { entrada: number; salida: number };
  modeloUsado?: string;
  esError?: boolean;
}

const SUGERENCIAS = [
  "Según la UNE 58014, ¿qué validaciones exige un cambio de niveles en una estantería con más de un año?",
  "Tengo un puntal doblado 6 mm en dirección vano medido con regla de 1 m. ¿Cómo se clasifica?",
  "La placa declara 4 niveles pero en nave hay 5 niveles. ¿Se pueden aplicar las cargas de la placa?",
  "Busca en el catálogo las reglas aplicables a clavijas de seguridad.",
];

export function ChatPanel({
  estado,
  config,
  onConfigChange,
  onAbrirTab,
}: {
  estado: EstadoApp | null;
  config: ConfigChatOverride;
  onConfigChange: (c: ConfigChatOverride) => void;
  onAbrirTab: (tab: "clasificador" | "placa" | "catalogo" | "instalacion") => void;
}) {
  const [mensajes, setMensajes] = useState<MensajeChat[]>([]);
  const [input, setInput] = useState("");
  const [cargando, setCargando] = useState(false);
  const [mostrarConfig, setMostrarConfig] = useState(false);

  const modeloActual = config.usarPersonalizada
    ? `${config.proveedor} · ${config.model || "(sin modelo)"}`
    : estado
      ? `${estado.modelo.proveedor} · ${estado.modelo.model}`
      : "Cargando…";

  const sinCredenciales =
    !config.usarPersonalizada &&
    estado &&
    !estado.modelo.clavePresente;

  async function enviar(texto: string) {
    const pregunta = texto.trim();
    if (!pregunta || cargando) return;

    const historial = mensajes
      .filter((m) => !m.esError)
      .map((m) => ({ role: m.role, content: m.content }));

    const msgUser: MensajeChat = {
      id: `u-${Date.now()}`,
      role: "user",
      content: pregunta,
    };
    setMensajes((prev) => [...prev, msgUser]);
    setInput("");
    setCargando(true);

    try {
      const payload = {
        pregunta,
        messages: historial,
        ...(config.usarPersonalizada
          ? {
              config: {
                proveedor: config.proveedor,
                baseUrl: config.baseUrl,
                model: config.model,
                apiKey: config.apiKey || undefined,
              },
            }
          : {}),
      };
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setMensajes((prev) => [
          ...prev,
          {
            id: `e-${Date.now()}`,
            role: "assistant",
            content: data.error ?? `Error HTTP ${res.status} al consultar el agente.`,
            esError: true,
          },
        ]);
      } else {
        setMensajes((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: "assistant",
            content: data.respuesta || "(El modelo no devolvió texto)",
            traza: data.traza,
            uso: data.uso,
            modeloUsado: `${data.proveedor} · ${data.model}`,
          },
        ]);
      }
    } catch (err) {
      setMensajes((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: "assistant",
          content: `No se pudo conectar con /api/chat: ${err instanceof Error ? err.message : String(err)}`,
          esError: true,
        },
      ]);
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="panel-stack">
      <div className="card toolbar-card">
        <div className="toolbar-row">
          <div>
            <strong>Motor de chat:</strong> <code>{modeloActual}</code>
            {estado?.ollama.disponible && (
              <span className="pill pill-info">
                Ollama detectado ({estado.ollama.modelos.length} modelo{estado.ollama.modelos.length === 1 ? "" : "s"})
              </span>
            )}
          </div>
          <div className="toolbar-actions">
            <button type="button" className="btn-sec" onClick={() => setMostrarConfig((v) => !v)}>
              {mostrarConfig ? "Ocultar ajustes" : "Configurar modelo"}
            </button>
            {mensajes.length > 0 && (
              <button type="button" className="btn-sec" onClick={() => setMensajes([])}>
                Limpiar chat
              </button>
            )}
          </div>
        </div>

        {sinCredenciales && (
          <div className="alert alert-warn">
            <div>
              <strong>Chat IA pendiente de clave o modelo local:</strong> en <code>.env</code> falta{" "}
              <code>ANTHROPIC_API_KEY</code> (o configurar un modelo OpenAI/Ollama en{" "}
              <code>MODEL_PROVIDER=openai</code>). Mientras tanto, todas las{" "}
              <strong>herramientas deterministas</strong> funcionan al 100% sin IA:
            </div>
            <div className="quick-links">
              <button type="button" className="btn-mini" onClick={() => onAbrirTab("clasificador")}>
                Ir a Clasificador
              </button>
              <button type="button" className="btn-mini" onClick={() => onAbrirTab("placa")}>
                Ir a Placa y UNE
              </button>
              <button type="button" className="btn-mini" onClick={() => onAbrirTab("catalogo")}>
                Ir a Catálogo
              </button>
              <button type="button" className="btn-mini" onClick={() => onAbrirTab("instalacion")}>
                Ir a Instalación v2
              </button>
            </div>
          </div>
        )}

        {mostrarConfig && (
          <div className="config-box">
            <label className="check-row">
              <input
                type="checkbox"
                checked={config.usarPersonalizada}
                onChange={(e) => onConfigChange({ ...config, usarPersonalizada: e.target.checked })}
              />
              <span>Usar configuración temporal de sesión (sin modificar <code>.env</code>)</span>
            </label>

            {config.usarPersonalizada && (
              <div className="form-grid">
                <label>
                  <span>Proveedor</span>
                  <select
                    value={config.proveedor}
                    onChange={(e) => {
                      const prov = e.target.value as "anthropic" | "openai";
                      onConfigChange({
                        ...config,
                        proveedor: prov,
                        baseUrl: prov === "openai" ? config.baseUrl || "http://127.0.0.1:11434/v1" : "",
                        model:
                          prov === "openai"
                            ? estado?.ollama.modelos[0] ?? config.model
                            : "claude-sonnet-5-5",
                      });
                    }}
                  >
                    <option value="openai">OpenAI compatible (Ollama / LM Studio / OpenAI)</option>
                    <option value="anthropic">Anthropic (Claude API)</option>
                  </select>
                </label>

                <label>
                  <span>Modelo</span>
                  <input
                    value={config.model}
                    onChange={(e) => onConfigChange({ ...config, model: e.target.value })}
                    placeholder={config.proveedor === "openai" ? "ej. qwen2.5:14b o gpt-4o-mini" : "claude-sonnet-5-5"}
                  />
                </label>

                {config.proveedor === "openai" && (
                  <label>
                    <span>Base URL</span>
                    <input
                      value={config.baseUrl}
                      onChange={(e) => onConfigChange({ ...config, baseUrl: e.target.value })}
                      placeholder="http://127.0.0.1:11434/v1"
                    />
                  </label>
                )}

                <label>
                  <span>API Key (opcional para Ollama local)</span>
                  <input
                    type="password"
                    value={config.apiKey}
                    onChange={(e) => onConfigChange({ ...config, apiKey: e.target.value })}
                    placeholder={config.proveedor === "anthropic" ? "sk-ant-..." : "Opcional en local"}
                  />
                </label>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="card chat-card">
        <div className="msgs" aria-live="polite">
          {mensajes.length === 0 && (
            <div className="empty-chat">
              <p className="muted">
                Describe el caso observado en la nave o prueba una consulta rápida. El agente consulta el catálogo y las
                herramientas deterministas antes de responder.
              </p>
              <div className="suggestions">
                {SUGERENCIAS.map((s) => (
                  <button key={s} type="button" className="chip-btn" onClick={() => enviar(s)}>
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {mensajes.map((m) => (
            <div key={m.id} className={`msg ${m.role} ${m.esError ? "msg-error" : ""}`}>
              <div className="msg-head">
                <span>{m.role === "user" ? "Técnico" : m.esError ? "Error del motor" : "Agente ITE"}</span>
                {m.modeloUsado && <span className="msg-meta">{m.modeloUsado}</span>}
                {m.uso && (
                  <span className="msg-meta">
                    {m.uso.entrada}/{m.uso.salida} tokens
                  </span>
                )}
              </div>
              <div className="msg-body">{m.content}</div>
              {m.traza && m.traza.length > 0 && (
                <details className="traza">
                  <summary>
                    Herramientas deterministas consultadas ({m.traza.length}):{" "}
                    {m.traza.map((t) => t.herramienta).join(", ")}
                  </summary>
                  <div className="traza-list">
                    {m.traza.map((t, idx) => (
                      <div key={idx} className="traza-item">
                        <strong>{t.herramienta}</strong>
                        <pre>{JSON.stringify({ args: t.args, resultado: t.resultado }, null, 2)}</pre>
                      </div>
                    ))}
                  </div>
                </details>
              )}
            </div>
          ))}

          {cargando && <div className="msg assistant muted">Consultando herramientas y modelo…</div>}
        </div>

        <form
          className="chat-form"
          onSubmit={(e) => {
            e.preventDefault();
            void enviar(input);
          }}
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Describe elemento, medida, placa o consulta normativa…"
            aria-label="Caso a consultar"
          />
          <button type="submit" className="btn-prim" disabled={cargando || !input.trim()}>
            {cargando ? "Consultando…" : "Consultar"}
          </button>
        </form>
      </div>
    </div>
  );
}
