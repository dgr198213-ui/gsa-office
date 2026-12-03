import { tool, type ToolSet } from "ai";
import { HERRAMIENTAS, ejecutarHerramienta } from "../core/registry";

// El registro mezcla varios esquemas zod; el AI SDK los tipa uno a uno, así que se relaja el tipo aquí.
// La validación real la hace ejecutarHerramienta con el esquema de cada herramienta.
export const tools = Object.fromEntries(
  HERRAMIENTAS.map((h) => [
    h.name,
    tool({
      description: h.description,
      inputSchema: h.inputSchema,
      execute: async (args: unknown) => {
        const r = await ejecutarHerramienta(h.name, args);
        return r.ok ? r.result : { error: r.error };
      },
    } as never),
  ]),
) as ToolSet;
