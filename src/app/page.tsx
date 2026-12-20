"use client";

import { useEffect, useState } from "react";
import { ChatPanel } from "@/components/ChatPanel";
import { ClasificadorPanel } from "@/components/ClasificadorPanel";
import { PlacaUnePanel } from "@/components/PlacaUnePanel";
import { CatalogoPanel } from "@/components/CatalogoPanel";
import { InstalacionPanel } from "@/components/InstalacionPanel";
import OfertasPage from "@/app/ofertas/page";
import type { ConfigChatOverride, EstadoApp } from "@/components/types";

type TabId = "ofertas" | "chat" | "clasificador" | "placa" | "catalogo" | "instalacion";

const TABS: { id: TabId; label: string; desc: string }[] = [
  { id: "ofertas", label: "Configurador / Ofertas", desc: "Diseño de estanterías, BOM y oferta PDF/DXF" },
  { id: "chat", label: "Chat Agente", desc: "Consultas con IA y traza de herramientas" },
  { id: "clasificador", label: "Clasificador", desc: "Puntal, celosía y larguero (sin IA)" },
  { id: "placa", label: "Placa y UNE 58014", desc: "Placa vs nave y validaciones Tabla 1" },
  { id: "catalogo", label: "Catálogo ITE", desc: "Reglas y estado de verificación" },
  { id: "instalacion", label: "Instalación v2", desc: "Evaluación completa y bloqueos" },
];

export default function Page() {
  const [tab, setTab] = useState<TabId>("ofertas");
  const [estado, setEstado] = useState<EstadoApp | null>(null);
  const [config, setConfig] = useState<ConfigChatOverride>({
    usarPersonalizada: false,
    proveedor: "openai",
    baseUrl: "http://127.0.0.1:11434/v1",
    model: "",
    apiKey: "",
  });

  useEffect(() => {
    fetch("/api/estado")
      .then((r) => r.json())
      .then((data: EstadoApp) => {
        setEstado(data);
        setConfig((prev) => ({
          ...prev,
          baseUrl: data.modelo.baseUrl || prev.baseUrl,
          model: data.ollama.modelos[0] || (data.modelo.proveedor === "openai" ? data.modelo.model : ""),
        }));
      })
      .catch(() => undefined);
  }, []);

  const motorTexto = config.usarPersonalizada
    ? `${config.proveedor}: ${config.model || "sin modelo"}`
    : estado
      ? `${estado.modelo.proveedor}: ${estado.modelo.model}`
      : "Cargando…";

  return (
    <div className="workspace">
      <header className="topbar">
        <div className="topbar-inner">
          <div>
            <h1>GSA Oficina Técnica · Agente ITE</h1>
            <p>Núcleo determinista normativo + conector de modelo intercambiable</p>
          </div>
          <div className="status-pills">
            {estado && (
              <span
                className={`pill-top ${estado.catalogo.verificadas === 0 ? "pill-top-warn" : "pill-top-ok"}`}
                title="Las reglas sin verificar dejan los informes en BORRADOR"
              >
                Catálogo v{estado.catalogo.version}: {estado.catalogo.total} reglas ({estado.catalogo.verificadas}{" "}
                verificadas)
              </span>
            )}
            <span className="pill-top">{motorTexto}</span>
          </div>
        </div>
        <nav className="tabs" aria-label="Módulos de inspección">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`tab-btn ${tab === t.id ? "active" : ""}`}
              onClick={() => setTab(t.id)}
              title={t.desc}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="main-area">
        {tab === "ofertas" && <OfertasPage />}
        {tab === "chat" && (
          <ChatPanel
            estado={estado}
            config={config}
            onConfigChange={setConfig}
            onAbrirTab={(destino) => setTab(destino)}
          />
        )}
        {tab === "clasificador" && <ClasificadorPanel />}
        {tab === "placa" && <PlacaUnePanel />}
        {tab === "catalogo" && <CatalogoPanel />}
        {tab === "instalacion" && <InstalacionPanel />}
      </main>
    </div>
  );
}
