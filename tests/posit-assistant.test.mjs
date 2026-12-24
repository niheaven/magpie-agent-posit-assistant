import test from "node:test";
import assert from "node:assert/strict";

import { agent, connect, own } from "../posit-assistant.agent.mjs";

const gateway = {
  url: "http://127.0.0.1:8787",
  v1: "http://127.0.0.1:8787/v1",
  key: "mg-test_key:1@host+2F+x=y",
};

const provider = (out) => out["providers.custom.magpie"];
const custom = (out) => provider(out).models.custom;

test("connect returns the one provider entry magpie owns", () => {
  const out = connect({ gateway, models: [{ id: "a/model", name: "A model", context: 200000 }] });

  assert.deepEqual(Object.keys(out), ["providers.custom.magpie"]);
  const p = provider(out);
  assert.equal(p.enabled, true);
  assert.equal(p.type, "openai-compatible");
  assert.equal(p.baseUrl, gateway.v1);
  assert.deepEqual(p.apiKeyHelper, { command: "echo " + gateway.key });
  assert.equal(p.models.discovery, "off");
  assert.equal(p.models.custom.length, 1);

  const m = p.models.custom[0];
  assert.equal(m.id, "a/model");
  assert.equal(m.name, "A model");
  assert.equal(m.maxContextLength, 200000);
  assert.equal(m.supportsTools, true);
  assert.equal(m.supportsImages, false);
  assert.equal(m.supportsToolResultImages, false);
  assert.equal(m.supportsWebSearch, true);
});

test("a model with no name of its own is named by its id", () => {
  assert.equal(custom(connect({ gateway, models: [{ id: "a/model" }] }))[0].name, "a/model");
});

test("a model without a string id is left out", () => {
  const out = connect({ gateway, models: [{ name: "no id" }, { id: 7 }, null, { id: "kept" }] });
  assert.deepEqual(custom(out).map((m) => m.id), ["kept"]);
});

test("all Magpie models use Responses regardless of their native endpoints", () => {
  const out = connect({
    gateway,
    models: [
      { id: "responses", native_endpoints: ["/v1/chat/completions", "/v1/responses"] },
      { id: "chat", native_endpoints: ["/v1/chat/completions"] },
      { id: "unknown" },
      { id: "odd", native_endpoints: "/v1/responses" },
    ],
  });
  assert.deepEqual(
    custom(out).map((m) => [m.id, m.protocol]),
    [
      ["responses", "openai-responses"],
      ["chat", "openai-responses"],
      ["unknown", "openai-responses"],
      ["odd", "openai-responses"],
    ]
  );
});

test("the context window falls back to 32000 when magpie reports none", () => {
  const out = connect({
    gateway,
    models: [
      { id: "known", context: 128000 },
      { id: "zero", context: 0 },
      { id: "fraction", context: 1.5 },
      { id: "text", context: "200000" },
      { id: "missing" },
    ],
  });
  assert.deepEqual(
    custom(out).map((m) => [m.id, m.maxContextLength]),
    [
      ["known", 128000],
      ["zero", 32000],
      ["fraction", 32000],
      ["text", 32000],
      ["missing", 32000],
    ]
  );
});

test("maxOutputTokens is written only for a positive integer output", () => {
  const out = connect({
    gateway,
    models: [{ id: "known", output: 16384 }, { id: "zero", output: 0 }, { id: "missing" }],
  });
  assert.equal(custom(out)[0].maxOutputTokens, 16384);
  assert.equal("maxOutputTokens" in custom(out)[1], false);
  assert.equal("maxOutputTokens" in custom(out)[2], false);
});

test("thinkingEffortLevels is written only for a non-empty array of strings", () => {
  const out = connect({
    gateway,
    models: [
      { id: "levels", efforts: ["low", "medium", "high"] },
      { id: "none", efforts: [] },
      { id: "missing" },
      { id: "mixed", efforts: ["low", 2] },
    ],
  });
  assert.deepEqual(custom(out)[0].thinkingEffortLevels, ["low", "medium", "high"]);
  assert.equal("thinkingEffortLevels" in custom(out)[1], false);
  assert.equal("thinkingEffortLevels" in custom(out)[2], false);
  assert.equal("thinkingEffortLevels" in custom(out)[3], false);
});

test("images are declared from the model's own flag", () => {
  const out = connect({ gateway, models: [{ id: "sees", images: true }, { id: "blind", images: false }] });
  assert.deepEqual(
    custom(out).map((m) => [m.supportsImages, m.supportsToolResultImages]),
    [
      [true, true],
      [false, false],
    ]
  );
});

test("connect refuses to replace the catalog when the startup model is missing", () => {
  const model = { id: "auto/picked", name: "auto/picked", context: 0, output: 0, images: false, efforts: [] };
  for (const models of [undefined, [], [{ id: "other" }], [{ id: "other", name: model.id }]]) {
    assert.throws(() => connect({ gateway, model, models }), /auto\/picked.*visible.*choose another model/);
  }
});

test("connect uses the catalog metadata once when the startup model returns", () => {
  const model = { id: "auto/picked" };
  const models = [{ id: "other" }, { id: model.id, context: 128000, native_endpoints: ["/v1/responses"] }];
  const entries = custom(connect({ gateway, model, models }));
  assert.deepEqual(entries.map(m => m.id), ["other", model.id]);
  assert.equal(entries[1].maxContextLength, 128000);
  assert.equal(entries[1].protocol, "openai-responses");
  assert.deepEqual(custom(connect({ gateway, model: { id: "" }, models })), entries);
});

test("connect writes no model list when magpie offers none", () => {
  assert.deepEqual(connect({ gateway, models: [] })["providers.custom.magpie"].models, {
    discovery: "off",
    custom: [],
  });
});

test("a key a shell would mangle is refused, never written", () => {
  for (const key of ["mg key", "mg;rm -rf ~", 'mg"key', "mg$(id)", "mg|tee", "mg\nkey", "mg%PATH%key", "mg%key", "", undefined]) {
    assert.throws(
      () => connect({ gateway: { ...gateway, key }, models: [] }),
      /the gateway key has characters a shell would mangle.*named gateway key/s,
      `key ${JSON.stringify(key)}`
    );
  }
  assert.equal(connect({ gateway, models: [] })["providers.custom.magpie"].apiKeyHelper.command, "echo " + gateway.key);
});

test("own lists the models of every provider but magpie's own entry", () => {
  const out = own({
    config: {
      providers: {
        anthropic: {
          models: {
            custom: [{ id: "claude-mine", name: "Claude mine" }],
            overrides: { "claude-override": {} },
          },
        },
        openai: { models: { custom: [], overrides: {} } },
        custom: {
          magpie: { models: { custom: [{ id: "magpie/model" }], overrides: { "magpie/other": {} } } },
          relay: { models: { custom: [{ id: "relay-model" }], overrides: { "claude-override": {} } } },
        },
      },
    },
  });

  assert.deepEqual(out, [
    { value: "claude-mine", model: "claude-mine", direct: "anthropic" },
    { value: "claude-override", model: "claude-override", direct: "anthropic" },
    { value: "relay-model", model: "relay-model", direct: "relay" },
  ]);
});

test("own applies provider defaults and explicit overrides before deduplication", () => {
  const models = { custom: [{ id: "shared" }] };
  const providers = {
    default: { enabled: false },
    openai: { models },
    custom: {
      hidden: { enabled: false, models },
      relay: { enabled: true, models },
    },
  };
  const expected = [{ value: "shared", model: "shared", direct: "relay" }];
  assert.deepEqual(own({ config: { providers } }), expected);
  providers.default.enabled = true;
  providers.openai.enabled = false;
  assert.deepEqual(own({ config: { providers } }), expected);
});

test("own filters custom models and overrides per provider before deduplication", () => {
  const providers = {
    openai: {
      models: {
        allow: ["first", "shared", "override"],
        deny: ["shared"],
        custom: [{ id: "first" }, { id: "shared" }, { id: "outside" }],
        overrides: { shared: {}, override: {}, excluded: {} },
      },
    },
    custom: { relay: { models: { allow: [], overrides: { shared: {} } } } },
  };
  assert.deepEqual(own({ config: { providers } }), [
    { value: "first", model: "first", direct: "openai" },
    { value: "override", model: "override", direct: "openai" },
    { value: "shared", model: "shared", direct: "relay" },
  ]);
});

test("own gives [] for a missing or odd config", () => {
  assert.deepEqual(own(), []);
  assert.deepEqual(own({}), []);
  assert.deepEqual(own({ config: null }), []);
  assert.deepEqual(own({ config: "providers" }), []);
  assert.deepEqual(own({ config: [] }), []);
  assert.deepEqual(own({ config: { providers: [] } }), []);
  assert.deepEqual(own({ config: { providers: { anthropic: null, openai: "x", custom: { relay: 3 } } } }), []);
});

test("the agent says where Posit Assistant keeps its model and settings", () => {
  assert.equal(agent.id, "posit-assistant");
  assert.equal(agent.name, "Posit Assistant");
  assert.equal(agent.bin, "pa");
  assert.equal(agent.dir, "~/.posit/assistant");
  assert.equal(agent.config, "~/.posit/ai/providers.json");
  assert.equal(agent.format, "json");
  assert.equal(agent.prefix, undefined);
  assert.deepEqual(agent.startup, {
    config: "~/.posit/assistant/settings.json",
    format: "json",
    model: "defaultModel.id",
    keys: {
      "defaultModel.provider": "magpie",
    },
  });
  assert.deepEqual(agent.library, {
    instructions: "~/.posit/assistant/AGENTS.md",
    mcp: "~/.posit/assistant/plugins/cache/magpie-posit-assistant/magpie/1/.mcp.json",
    mcpFormat: "claude",
    skills: "~/.posit/assistant/skills",
  });
  assert.ok(!agent.effort);
  assert.equal(agent.wsl, true);
  assert.deepEqual(agent.aliases, ["posit"]);
  assert.equal(agent.website, "https://assistant.posit.co/");
  assert.equal(typeof agent.description, "string");
  assert.equal(typeof agent.descriptions.zh, "string");
  assert.equal(typeof agent.notice, "string");
  assert.match(agent.notice, /restart it/);
  assert.match(agent.notice, /apiKeyHelper/);
});

test("the agent's own settings are two rows in its settings.json", () => {
  assert.deepEqual(
    agent.settings.map((s) => [s.key, s.type, s.file, s.path, s.default]),
    [
      ["thinking-effort", "text", "~/.posit/assistant/settings.json", "defaultModel.thinkingEffort", undefined],
      ["web-search", "toggle", "~/.posit/assistant/settings.json", "defaultModel.webSearch", false],
    ]
  );
  for (const s of agent.settings) {
    assert.ok(s.label && s.labels.zh, s.key);
    assert.ok(s.hint && s.hints.zh, s.key);
  }
});

test("the agent leaves out what Posit Assistant has no use for", () => {
  for (const key of ["ua", "launch", "base", "merge", "model"]) {
    assert.equal(agent[key], undefined, key);
  }
});

test("the plugin writes no MCP server of its own", () => {
  // the Library writes an agent's MCP servers through agent.library.mcp, and
  // no format magpie has is Posit's: the plugin can name none
  assert.deepEqual(Object.keys(agent.startup.keys), ["defaultModel.provider"]);
  assert.equal(agent.startup.keys["mcpServers.magpie"], undefined);
  assert.deepEqual(Object.keys(connect({ gateway, models: [] })), ["providers.custom.magpie"]);
});
