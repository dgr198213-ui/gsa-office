"use client";
import { useChat } from "@ai-sdk/react";
import { useState } from "react";

export default function Page() {
  const { messages, sendMessage, status } = useChat();
  const [input, setInput] = useState("");
  const ocupado = status === "submitted" || status === "streaming";

  return (
    <div className="app">
      <header>
        <h1>GSA Oficina Técnica</h1>
        <p>Consulta de criterios de inspección con su norma y apartado</p>
      </header>

      <div className="msgs" aria-live="polite">
        {messages.length === 0 && (
          <p className="vacio">Describe el caso que ves en la nave, por ejemplo el elemento y el daño observado.</p>
        )}
        {messages.map((m) => (
          <div key={m.id} className={`msg ${m.role}`}>
            {m.parts.map((p, i) =>
              p.type === "text" ? (
                <span key={i}>{p.text}</span>
              ) : p.type.startsWith("tool-") ? (
                <div key={i} className="tool">Consultando catálogo de reglas…</div>
              ) : null,
            )}
          </div>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!input.trim() || ocupado) return;
          sendMessage({ text: input });
          setInput("");
        }}
      >
        <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Escribe el caso…" aria-label="Caso a consultar" />
        <button type="submit" disabled={ocupado}>Consultar</button>
      </form>
    </div>
  );
}
