export type Proveedor = "anthropic" | "openai";

export interface EstadoApp {
  catalogo: {
    version: string;
    total: number;
    verificadas: number;
    sin_verificar: number;
    en_revision: number;
    obsoletas: number;
  };
  modelo: {
    proveedor: Proveedor;
    model: string;
    baseUrl: string;
    clavePresente: boolean;
    error?: string;
  };
  ollama: {
    disponible: boolean;
    modelos: string[];
  };
  herramientas: { name: string; description: string }[];
}

export interface ConfigChatOverride {
  usarPersonalizada: boolean;
  proveedor: Proveedor;
  baseUrl: string;
  model: string;
  apiKey: string;
}

export interface TrazaHerramienta {
  herramienta: string;
  args: unknown;
  resultado: { ok?: boolean; result?: unknown; error?: string } | unknown;
}

export async function llamarHerramienta<T = unknown>(
  nombre: string,
  args: unknown,
): Promise<{ ok: true; result: T } | { ok: false; error: string }> {
  const res = await fetch(`/api/tools/${encodeURIComponent(nombre)}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(args),
  });
  return (await res.json()) as { ok: true; result: T } | { ok: false; error: string };
}
