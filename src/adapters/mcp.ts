import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { HERRAMIENTAS, ejecutarHerramienta } from "../core/registry";

export function crearServidorMcp() {
  const server = new McpServer({ name: "gsa-oficina-tecnica", version: "0.3.0" });
  for (const h of HERRAMIENTAS) {
    server.registerTool(h.name, { description: h.description, inputSchema: h.inputSchema.shape }, async (args: unknown) => {
      const r = await ejecutarHerramienta(h.name, args);
      return { content: [{ type: "text" as const, text: JSON.stringify(r.ok ? r.result : { error: r.error }) }], isError: !r.ok };
    });
  }
  return server;
}
