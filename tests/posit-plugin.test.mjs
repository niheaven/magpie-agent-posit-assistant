import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { agent } from "../posit-assistant.agent.mjs";

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));

test("the Posit Assistant plugin's names are the ones the Library writes to", () => {
  const market = read("../.claude-plugin/marketplace.json");
  const manifest = read("../posit-plugin/.claude-plugin/plugin.json");
  const entry = market.plugins.find((p) => p.name === manifest.name);
  assert.ok(entry, "the marketplace lists the plugin");
  assert.equal(entry.source, "./posit-plugin");
  assert.equal(entry.version, manifest.version);

  // agent.library.mcp is ~/.posit/assistant/plugins/cache/<marketplace>/<plugin>/<version>/.mcp.json
  const [, marketplace, plugin, version] = agent.library.mcp.split("/").slice(-5, -1);
  assert.deepEqual([marketplace, plugin, version], [market.name, manifest.name, manifest.version]);
  assert.equal(agent.library.mcpFormat, "claude");
});

test("the Posit Assistant plugin ships an empty MCP file for the Library to fill", () => {
  assert.deepEqual(read("../posit-plugin/.mcp.json"), { mcpServers: {} });
});