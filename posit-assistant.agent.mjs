// Magpie agent plugin for Posit Assistant (assistant.posit.co).
//
// Posit Assistant keeps its providers in `~/.posit/ai/providers.json` and
// the model a new conversation starts on in `~/.posit/assistant/settings.json`.
// This plugin wires both to magpie's gateway:
//   - `config` (`~/.posit/ai/providers.json`): `connect()` writes the whole
//     `providers.custom.magpie` entry, an openai-compatible provider at the
//     gateway with one `models.custom` entry per magpie model.
//   - `startup` (`~/.posit/assistant/settings.json`): magpie writes the model
//     picked into `defaultModel.id` and `defaultModel.provider` beside it, and
//     puts back what the user had when it lets go.
//
// The key can only come from a saved key, an API key environment variable or
// `apiKeyHelper`: Posit Assistant strips reserved headers such as
// `Authorization`. The helper runs `echo <key>` through the system shell, so
// a key a shell would mangle is refused rather than written.
//
// This file runs in magpie's agent runtime (moejs), not Node.js:
//   - no Node APIs (fs, process, fetch, timers)
//   - imports are limited to files inside this plugin
//   - loading and connect() each get one second
// So it is a pure, dependency-free mapping with no I/O.
//
// Deliberately there is no `main`/`exports` in package.json: a file referenced
// only by `magpie.agent` is loaded as an agent. A `main` would make magpie
// load it as a provider too and call every exported function as a plugin,
// which would break `connect`.

// The agent's id: what magpie calls it.
const AGENT_ID = "posit-assistant";

// The provider id magpie owns, and its key path in providers.json.
const PROVIDER = "magpie";
const PROVIDER_KEY = "providers.custom." + PROVIDER;

// MCP servers are the Library's to write (agent.library.mcp). Posit Assistant
// takes a plugin's MCP servers from the installed plugin's `.mcp.json`, in the
// Claude shape magpie's "claude" format writes, so the Library writes there.
// That file is in Posit's own plugin cache, laid out as
// ~/.posit/assistant/plugins/cache/<marketplace>/<plugin>/<version>/.mcp.json:
// these three names are those of `.claude-plugin/marketplace.json` and
// `posit-plugin/.claude-plugin/plugin.json`, which the tests check. A version
// bump there moves the file: change it here too.
const POSIT_MARKETPLACE = "magpie-posit-assistant";
const POSIT_PLUGIN = "magpie";
const POSIT_PLUGIN_VERSION = "1";
const POSIT_PLUGIN_MCP =
  `~/.posit/assistant/plugins/cache/${POSIT_MARKETPLACE}/${POSIT_PLUGIN}/${POSIT_PLUGIN_VERSION}/.mcp.json`;

// What the helper's one-liner is safe to carry: letters, digits and these.
const KEY_OK = /^[A-Za-z0-9._:@+=/-]+$/;

export const agent = {
  id: AGENT_ID,
  name: "Posit Assistant",
  bin: "pa",
  dir: "~/.posit/assistant",
  icon: "https://assistant.posit.co/brand/favicon.svg",
  website: "https://assistant.posit.co/",
  description:
    "Posit's coding agent for RStudio, Positron, the desktop app and the terminal.",
  descriptions: {
    zh: "Posit 的编程 agent，可在 RStudio、Positron、桌面版和终端里使用。",
  },
  notice:
    "Posit Assistant reads its files at start, so restart it after connecting or switching model. Positron hides the magpie provider while it has an apiKeyHelper.",
  config: "~/.posit/ai/providers.json",
  format: "json",
  startup: {
    config: "~/.posit/assistant/settings.json",
    format: "json",
    model: "defaultModel.id",
    keys: {
      "defaultModel.provider": PROVIDER,
    },
  },
  library: {
    instructions: "~/.posit/assistant/AGENTS.md",
    mcp: POSIT_PLUGIN_MCP,
    mcpFormat: "claude",
    skills: "~/.posit/assistant/skills",
  },
  effort: true,
  wsl: true,
  aliases: ["posit"],
  settings: [
    {
      key: "thinking-effort",
      type: "text",
      file: "~/.posit/assistant/settings.json",
      path: "defaultModel.thinkingEffort",
      label: "Thinking effort",
      labels: { zh: "思考强度" },
      hint: "What new conversations reason with, one of the model's thinkingEffortLevels such as low, medium or high. Empty leaves it to Posit Assistant.",
      hints: { zh: "新对话使用的思考强度，取该模型 thinkingEffortLevels 之一，如 low、medium、high。留空则由 Posit Assistant 决定。" },
    },
    {
      key: "web-search",
      type: "toggle",
      file: "~/.posit/assistant/settings.json",
      path: "defaultModel.webSearch",
      default: false,
      label: "Web search",
      labels: { zh: "联网搜索" },
      hint: "Whether new conversations may search the web. magpie's models are declared without web search.",
      hints: { zh: "新对话是否可以使用联网搜索。magpie 的模型没有声明支持联网搜索。" },
    },
  ],
};

function isPositiveInt(v) {
  return typeof v === "number" && Number.isInteger(v) && v > 0;
}

function isString(v) {
  return typeof v === "string";
}

// One magpie model as a `models.custom` entry. Every field Posit Assistant
// requires is written; the optional ones only when magpie reports them.
function toModel(m) {
  const id = m && typeof m.id === "string" ? m.id : "";
  if (id === "") {
    return null;
  }
  const entry = {
    id: id,
    name: m.name || id,
    // shortcut: a model magpie reports no context window for is declared with 32000 tokens, its own window is written when magpie reports one
    maxContextLength: isPositiveInt(m.context) ? m.context : 32000,
    supportsTools: true,
    supportsImages: Boolean(m.images),
    supportsToolResultImages: Boolean(m.images),
    supportsWebSearch: false,
    protocol:
      Array.isArray(m.native_endpoints) && m.native_endpoints.indexOf("/v1/responses") !== -1
        ? "openai-responses"
        : "openai-chat",
  };
  if (isPositiveInt(m.output)) {
    entry.maxOutputTokens = m.output;
  }
  if (Array.isArray(m.efforts) && m.efforts.length > 0 && m.efforts.every(isString)) {
    entry.thinkingEffortLevels = m.efforts;
  }
  return entry;
}

// `connect(input)` returns the one key magpie writes into
// `~/.posit/ai/providers.json`. It is called again when magpie's models
// change, so the entry follows magpie's directory. It receives:
//   gateway: { url, v1, key }   the gateway address and the agent's own key
//   model:   the model picked, when there is one
//   models:  every model magpie offers the agent
export function connect({ gateway, model, models }) {
  const key = gateway ? gateway.key : "";
  if (typeof key !== "string" || !KEY_OK.test(key)) {
    throw new Error(
      "the gateway key has characters a shell would mangle, and apiKeyHelper is a shell one-liner: a named gateway key of letters, digits and . _ : @ + = / - is needed"
    );
  }
  const custom = [];
  const list = Array.isArray(models) ? models : [];
  for (const m of list) {
    const entry = toModel(m);
    if (entry) {
      custom.push(entry);
    }
  }
  // Magpie also supplies a placeholder for unavailable models. Abort before either file is written.
  if (model?.id && !custom.some(entry => entry.id === model.id)) {
    throw new Error(
      "Posit Assistant: " + model.id + " is missing from the model list. Make it visible again or choose another model."
    );
  }
  return {
    [PROVIDER_KEY]: {
      enabled: true,
      type: "openai-compatible",
      baseUrl: gateway.v1,
      apiKeyHelper: { command: "echo " + key },
      models: { discovery: "off", custom: custom },
    },
  };
}

function visibleModelIds(models) {
  const { custom, overrides, allow, deny } = models ?? {};
  const ids = Array.isArray(custom) ? custom.map(model => model?.id) : [];
  if (overrides && typeof overrides === "object" && !Array.isArray(overrides)) {
    for (const id of Object.keys(overrides)) ids.push(id);
  }
  const allowed = Array.isArray(allow) && allow.length ? new Set(allow) : null;
  const denied = new Set(Array.isArray(deny) ? deny : []);
  return ids.filter(id => typeof id === "string" && id && (!allowed || allowed.has(id)) && !denied.has(id));
}

// `own(input)` lists the models the user's own providers.json declares, for
// magpie's picker: each `models.custom[].id` and each key of `models.overrides`
// of every provider but magpie's own entry. `direct` is the provider the model
// goes to without magpie. It reads nothing but that file.
export function own({ config } = {}) {
  const providers = config && typeof config === "object" && !Array.isArray(config) ? config.providers : null;
  if (!providers || typeof providers !== "object" || Array.isArray(providers)) {
    return [];
  }
  const out = [];
  const seen = new Set();
  const defaultEnabled = providers.default?.enabled !== false;
  const list = (provider, providerId) => {
    if (!(provider?.enabled ?? defaultEnabled)) {
      return;
    }
    for (const id of visibleModelIds(provider?.models)) {
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({ value: id, model: id, direct: providerId });
    }
  };
  for (const key of Object.keys(providers)) {
    const provider = providers[key];
    if (key === "custom") {
      if (provider && typeof provider === "object" && !Array.isArray(provider)) {
        for (const name of Object.keys(provider)) {
          if (name !== PROVIDER) {
            list(provider[name], name);
          }
        }
      }
    } else if (key !== "default") {
      list(provider, key);
    }
  }
  return out;
}
