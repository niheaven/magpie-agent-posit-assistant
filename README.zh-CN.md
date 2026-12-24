# 面向 Magpie 的 Posit Assistant

[![CI](https://github.com/niheaven/magpie-agent-posit-assistant/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/niheaven/magpie-agent-posit-assistant/actions/workflows/ci.yml)
[![版本](https://img.shields.io/github/package-json/v/niheaven/magpie-agent-posit-assistant?label=version)](CHANGELOG.md)

[English](README.md) | 中文

把 [Posit Assistant](https://assistant.posit.co) 接成 [Magpie](https://usemagpie.ai) 的 Agent。在 magpie 的 Agents 页给它选一个模型，它自己的 provider 和默认模型就指向 magpie 网关。

包名：`magpie-agent-posit-assistant` · 在 Magpie 中的插件名称：`Posit Assistant` · [变更日志](CHANGELOG.md)

## 目录

- [安装](#安装)
- [用法](#用法)
- [它写什么](#它写什么)
- [Library：skills、instructions、MCP](#libraryskillsinstructionsmcp)
- [开发](#开发)

## 安装

在 Magpie → Plugins → Discover 中从仓库安装，或运行：

```sh
magpie plugin add github:niheaven/magpie-agent-posit-assistant
```

## 用法

1. 在 magpie 的 Agents 页给 Posit Assistant 选一个模型。
2. 重启 Posit Assistant。它在启动时读自己的文件。

## 它写什么

`~/.posit/ai/providers.json` 的 `providers.custom.magpie`：

```json
{
  "enabled": true,
  "type": "openai-compatible",
  "baseUrl": "<magpie 网关>/v1",
  "apiKeyHelper": { "command": "echo <网关 key>" },
  "models": { "discovery": "off", "custom": [ ...每个 magpie 模型一条... ] }
}
```

所有 Magpie 模型都使用 `openai-responses`。Posit Assistant 向网关的 `/v1/responses` 发送请求，Magpie 按需转换为上游模型的协议。

`~/.posit/assistant/settings.json`：`defaultModel.id`（选中的模型）和 `defaultModel.provider: "magpie"`。

即使 `providers.default.enabled` 为 `false`，连接时也会启用 Magpie。Agents 页列出其他提供商的模型时，会应用 `providers.json` 中的默认启用状态、各提供商的 `enabled` 设置以及 `models.allow` 和 `models.deny` 列表。多个提供商声明同一模型 ID 时，只显示第一个符合条件的条目。

如果选中的 Magpie 模型从列表消失，同步会在写入提供商和启动设置之前停止。旧列表可能已过期，网关也可能已停止提供该模型。请在 Agents 页恢复模型可见性或改选其他模型，再继续同步。

断开连接时，Magpie 会恢复原来的提供商和启动模型。同步不会改动其他提供商、自有模型或 Posit Assistant 的对话默认设置。

所有 Magpie 模型都声明支持原生联网搜索。**联网搜索**和**思考强度**修改的是 Posit Assistant 新对话的默认值（`defaultModel.webSearch` 和 `defaultModel.thinkingEffort`），也可以在对话中单独调整。如果之前在 Magpie 中单独设置过 **Effort**，请在升级前清空该值，以免网关覆盖 Posit Assistant 的选择。

**key。** Posit Assistant 会去掉 `Authorization` 之类的保留头，所以 key 通过 `apiKeyHelper` 提供，命令是一行 shell。请用只含字母、数字和 `. _ : @ + = / -` 的命名网关 key；其他字符会被拒绝，不会写入。

**Positron。** 只要 provider 条目里有 `apiKeyHelper`，Positron 就会忽略整条（包括 `baseUrl`），并且在它存在期间无法保存自己对 provider 的修改。magpie 连接期间，magpie provider 在 Positron 界面里看不到。Posit Assistant 本身（`pa` 和桌面版）不受影响。

## Library：skills、instructions、MCP

- skills：`~/.posit/assistant/skills`
- instructions：`~/.posit/assistant/AGENTS.md`
- MCP：本文件夹同时是一个 Posit Assistant 插件（`magpie`），用的是 Claude Code 的 `plugin.json` + `marketplace.json` 格式。Posit Assistant 从已安装插件的 `.mcp.json` 读 MCP 服务器，magpie 的 Library 用 `claude` 格式往那里写。仓库里不带任何网关地址或 key。

启用 MCP：

1. Posit Assistant 里 `/plugin` → **Marketplaces** → 添加 `niheaven/magpie-agent-posit-assistant`。
2. **Browse** → 安装 `magpie`，并在提示时同意它的 MCP 服务器。
3. 建议打开 **Library › MCP router**，为 Posit Assistant 勾选服务器。等 Library 写入 `.mcp.json` 后，重启 Posit Assistant。

magpie 的 Agents 页末尾有一个面板，写着这几步。

- **路由方式**。走 Router 的服务器共用一个入口，调整勾选无需改写文件。直连服务器各有一条配置。
- **工具默认参数**。在 **Library › MCP servers** 打开服务器的工具列表，展开工具即可设置默认值。所有通过 Magpie 调用该工具的 Agent 都会用到这些设置。Magpie 只补齐未传入的顶层参数（例如 `language`），显式传入的 `false`、`0` 等值保持不变。绕过 Magpie 的直连调用不会应用这些默认值。
- **重新授权**。如果写入文件的服务器配置发生变化，例如网关地址或密钥变更、新增直连服务器，请在 Posit 插件管理器中重新启用 `magpie` 并确认授权。

先装 Posit 插件，再让 Library 写；没装时 Library 会在插件缓存目录里建一个空文件。

## 开发

本地开发时，选择包含此 `package.json` 的文件夹，或把其路径传给 `magpie plugin add`。

无运行时或开发依赖；Node.js 22.12+（或 Bun）。

```sh
node scripts/check.mjs       # syntax check
node --test tests/*.test.mjs # unit tests
```

## 许可

[MIT License](LICENSE) · Copyright © 2026 Hsiao-nan Cheung
