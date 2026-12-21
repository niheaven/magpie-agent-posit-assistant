# Changelog

All notable changes to this project are documented in this file. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [0.1.0] - 2026-12-22

### Added

- Posit Assistant agent plugin for Magpie: pick one of magpie's models on the Agents page and magpie writes the provider and default model into `~/.posit/ai/providers.json` and `~/.posit/assistant/settings.json`.
- Thinking effort and web search settings, the Effort field, WSL listings and the `posit` alias.
- Library support for skills, instructions and MCP: the repository is also a Posit Assistant plugin (`magpie`) whose `.mcp.json` receives magpie's MCP servers in the `claude` format.
- An Agents-page panel with the MCP setup steps, in English and Chinese.
- Initial unit test suite.
