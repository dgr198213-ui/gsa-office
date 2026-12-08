import type { ConfigModelo } from "../adapters/agente";

/**
 * Política económica conservadora del AI Hub.
 * FREE_ONLY permite exclusivamente inferencia local por HTTP loopback.
 * No considera una cuota gratuita remota como garantía contra cargos posteriores.
 */
export function assertFreeOnlyConfig<T extends ConfigModelo>(
  config: T,
  mode = process.env.AI_SPEND_MODE ?? "FREE_ONLY",
): T {
  if (mode !== "FREE_ONLY") {
    throw new Error("Modo económico no admitido: AI_SPEND_MODE debe ser FREE_ONLY.");
  }
  if (config.proveedor !== "openai") {
    throw new Error("Bloqueado por FREE_ONLY: los proveedores cloud/premium no están autorizados.");
  }
  if (!config.model?.trim()) {
    throw new Error("Falta MODEL_NAME para el modelo local.");
  }
  if (!config.baseUrl) {
    throw new Error("Falta MODEL_BASE_URL para el proveedor local.");
  }

  let url: URL;
  try {
    url = new URL(config.baseUrl);
  } catch {
    throw new Error("MODEL_BASE_URL no es una URL válida.");
  }

  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  const loopback = host === "127.0.0.1" || host === "::1" || host === "localhost";
  if (
    url.protocol !== "http:" ||
    !loopback ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new Error("Bloqueado por FREE_ONLY: solo se permiten endpoints HTTP locales (127.0.0.1, ::1 o localhost).");
  }

  // Nunca se reenvía una clave aunque exista una variable heredada en el servidor.
  return { ...config, apiKey: undefined };
}
