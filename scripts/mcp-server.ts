/** Servidor MCP por stdio. Config de cliente: { "command": "npx", "args": ["tsx","scripts/mcp-server.ts"], "cwd": "<ruta al repo>" } */
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { crearServidorMcp } from "../src/adapters/mcp";

await crearServidorMcp().connect(new StdioServerTransport());
