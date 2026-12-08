import { describe, expect, it } from "vitest";
import { assertFreeOnlyConfig } from "../src/lib/ai-policy";

describe("AI policy FREE_ONLY", () => {
  it("permite un endpoint HTTP loopback sin clave", () => {
    const cfg = assertFreeOnlyConfig({ proveedor: "openai", model: "qwen2.5:7b", baseUrl: "http://127.0.0.1:11434/v1" });
    expect(cfg.apiKey).toBeUndefined();
  });
  it("elimina cualquier clave heredada antes de ejecutar el adaptador", () => {
    const cfg = assertFreeOnlyConfig({ proveedor: "openai", model: "local-model", baseUrl: "http://localhost:1234/v1", apiKey: "must-not-be-forwarded" });
    expect(cfg.apiKey).toBeUndefined();
  });
  it("bloquea Anthropic y cualquier proveedor cloud", () => {
    expect(() => assertFreeOnlyConfig({ proveedor: "anthropic", model: "claude-sonnet-5-5", apiKey: "secret" })).toThrow(/FREE_ONLY/);
  });
  it("bloquea endpoints remotos, aunque tengan HTTPS", () => {
    expect(() => assertFreeOnlyConfig({ proveedor: "openai", model: "gpt-4o-mini", baseUrl: "https://api.openai.com/v1" })).toThrow(/solo se permiten endpoints HTTP locales/);
  });
  it("bloquea protocolos distintos de HTTP", () => {
    expect(() => assertFreeOnlyConfig({ proveedor: "openai", model: "local", baseUrl: "https://127.0.0.1:11434/v1" })).toThrow(/solo se permiten endpoints HTTP locales/);
  });
  it("bloquea credenciales embebidas en la URL", () => {
    expect(() => assertFreeOnlyConfig({ proveedor: "openai", model: "local", baseUrl: "http://user:pass@127.0.0.1:11434/v1" })).toThrow(/solo se permiten endpoints HTTP locales/);
  });
  it("bloquea modelos Ollama cloud", () => {
    expect(() => assertFreeOnlyConfig({ proveedor: "openai", model: "qwen3:cloud", baseUrl: "http://127.0.0.1:11434/v1" })).toThrow(/modelos cloud/);
  });
  it("bloquea modos económicos distintos de FREE_ONLY", () => {
    expect(() => assertFreeOnlyConfig({ proveedor: "openai", model: "local", baseUrl: "http://127.0.0.1:11434/v1" }, "ALLOW_PAID")).toThrow(/FREE_ONLY/);
  });
});
