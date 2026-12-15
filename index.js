#!/usr/bin/env node
import "dotenv/config";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { TOOLS } from "./tools/registry.js";

const server = new McpServer({ name: "lamatic-docs-mcp", version: "1.0.0" });

for (const tool of TOOLS) {
  if (!tool.surfaces.includes("stdio")) continue;
  server.registerTool(
    tool.name,
    { description: tool.description, inputSchema: tool.schema.shape },
    tool.handler
  );
}

const transport = new StdioServerTransport();
await server.connect(transport);
process.stderr.write(`Lamatic Docs MCP running (${TOOLS.filter((t) => t.surfaces.includes("stdio")).length} tools)\n`);

