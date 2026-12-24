# Changelog

All notable changes to this project are documented in this file. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [0.1.2] - 2026-12-24

### Fixed

- Stop a sync before it overwrites the provider catalog if the selected startup model is missing. The error names the model and explains how to resume syncing.

### Changed

- Explain MCP routing, tool defaults and when to renew consent in the setup panel and both READMEs.

## [0.1.1] - 2026-12-23

### Fixed

- Connecting explicitly enables the Magpie provider when providers are disabled by default.
- The Agents picker applies provider enablement and model allow and deny lists before removing duplicate model IDs.
- The MCP panel now shows the GitHub marketplace address, links to the repository and Posit documentation, and updates the document language when the window language changes.

## [0.1.0] - 2026-12-22

### Added

- Posit Assistant agent plugin for Magpie: pick one of magpie's models on the Agents page and magpie writes the provider and default model into `~/.posit/ai/providers.json` and `~/.posit/assistant/settings.json`.
- Thinking effort and web search settings, the Effort field, WSL listings and the `posit` alias.
- Library support for skills, instructions and MCP: the repository is also a Posit Assistant plugin (`magpie`) whose `.mcp.json` receives magpie's MCP servers in the `claude` format.
- An Agents-page panel with the MCP setup steps, in English and Chinese.
- Initial unit test suite.
