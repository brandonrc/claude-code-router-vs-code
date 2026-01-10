# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.5.0] - 2026-01-09

### Added

- **Automatic Claude Code Configuration**: Seamless integration with Claude Code VS Code extension
  - Automatically configures Claude Code to use CCR proxy when server starts
  - Creates `.claude/settings.local.json` with proxy environment variables (HTTPS_PROXY, HTTP_PROXY)
  - Auto-adds settings file to `.gitignore` to keep credentials local
  - Configurable via `ccr.autoConfigureClaudeCode` setting (enabled by default)

- **New Commands for Claude Code Integration**:
  - `CCR: Configure Claude Code to Use Proxy` - Manually configure Claude Code with scope selection
  - `CCR: Remove Claude Code Proxy Config` - Remove proxy configuration from Claude Code settings

- **Configuration Scope Options**: Choose where to save Claude Code settings
  - Project (Local): `.claude/settings.local.json` - gitignored, machine-specific
  - Project (Shared): `.claude/settings.json` - commit to git for team sharing
  - User: `~/.claude/settings.json` - applies to all projects

- **ClaudeCodeConfigService**: Core service for managing Claude Code settings
  - `configureProxy()` - Configure Claude Code to use a proxy URL
  - `removeProxyConfig()` - Remove proxy configuration
  - `isConfiguredForProxy()` - Check if Claude Code is configured for a specific proxy

### Changed

- Server status now includes `claudeCodeConfigured` flag
- Server submenu includes Claude Code configuration commands
- Version is now read dynamically from package.json (no more hardcoded version)

## [1.4.0] - 2026-01-09

### Added

- **Provider Setup Wizard**: Easy setup for OpenAI-compatible endpoints
  - Multi-step wizard with endpoint configuration, model discovery, and routing setup
  - Automatic model discovery from `/v1/models` endpoint
  - Support for Ollama, vLLM, LM Studio, and any OpenAI-compatible server
  - Connection testing with latency display
  - Bulk model selection with select all/deselect all
  - Intelligent scenario mapping suggestions based on model names
  - Auto-generated provider names based on endpoint URL

- **Model Discovery Service**: Core service for querying OpenAI-compatible endpoints
  - `ModelDiscoveryService.fetchModels()` - Fetch available models from endpoint
  - `ModelDiscoveryService.testConnection()` - Test endpoint connectivity
  - `ModelDiscoveryService.detectServerType()` - Detect server type (Ollama, vLLM, etc.)
  - `ModelDiscoveryService.suggestModelsForScenarios()` - Auto-suggest models for routing

- **New Command**: `CCR: Setup Provider (Ollama/vLLM/OpenAI)`
  - Opens dedicated setup wizard WebView
  - Accessible from command palette

- **Quick Setup Panel**: Added to Providers section in Configuration UI
  - One-click access to Provider Setup Wizard
  - Visible when viewing providers configuration

### Changed

- Configuration WebView now includes inline Provider Setup Wizard
- Enhanced protocol with messages for model discovery and endpoint testing

## [1.3.0] - 2026-01-09

### Added

- **Extended Content Block Types**: Full support for all Anthropic streaming content blocks
  - `server_tool_use`: Server-side tool execution (web search, etc.)
  - `web_search_tool_result`: Search results from web search tools
  - `redacted_thinking`: Support for redacted thinking content

- **Thinking Block Signatures**: Proper signature support for extended thinking
  - `signature_delta` events streamed before content block stops
  - Signature included in non-streaming thinking blocks
  - Placeholder signature generation for proxied responses

- **Ping Events**: Connection keep-alive support
  - `ping` event handling in streaming responses
  - `sendPing()` method for manual keep-alive

### Changed

- `startContentBlock()` now accepts flexible options object for all block types
- `stopContentBlock()` now accepts optional signature for thinking blocks
- Improved content block state tracking with `stopped` flag

## [1.2.0] - 2026-01-09

### Added

- **Tool Call Streaming**: Full support for streaming tool calls from OpenAI-compatible providers
  - Real-time `input_json_delta` events for progressive argument streaming
  - Proper content block lifecycle (start/delta/stop) for each tool
  - Argument accumulation and JSON validation
  - Automatic tool ID generation when not provided

- **Thinking Block Support**: Reconstruct thinking/reasoning blocks in responses
  - Extract `reasoning_content` from OpenAI o1/DeepSeek responses
  - Stream as `thinking` content blocks with `thinking_delta` events
  - Support in both streaming and non-streaming modes

- **Multi-Content Block Tracking**: Proper handling of mixed content types
  - Dynamic content block index management
  - Support for text + tool_use + thinking in same response
  - Correct block lifecycle management across types

### Fixed

- Tool arguments now properly streamed as `input_json_delta` instead of being dropped
- Content blocks now have proper indices instead of hardcoded 0
- Stop events now properly close all open content blocks
- JSON parsing errors in tool arguments now logged as warnings instead of failing

## [1.1.0] - 2026-01-10

### Added

- **Embedded Proxy Server**: Full LLM routing proxy built into the extension
  - Routes Claude API requests (`/v1/messages`) to configured providers
  - Transforms Anthropic format to OpenAI-compatible format
  - SSE streaming support with real-time response transformation
  - Token counting endpoint (`/v1/messages/count_tokens`)
  - Health check endpoint (`/health`)

- **Dynamic Port Allocation**: Each workspace can have its own proxy port
  - Automatic port selection from ephemeral range (49152-65535)
  - Workspace-derived port hashing for consistency across restarts
  - Port collision detection and automatic retry

- **Workspace Configuration**: Project-specific routing configuration
  - `.vscode/ccr-config.json` support for per-project settings
  - Automatic merge with global config (workspace overrides)
  - File watcher for live config reload
  - New command: `CCR: Open Workspace Configuration`

- **Server Control Commands**:
  - `CCR: Start Proxy Server` - Start the embedded proxy
  - `CCR: Stop Proxy Server` - Stop the embedded proxy
  - `CCR: Toggle Proxy Server` - Toggle server state
  - `CCR: Restart Proxy Server` - Restart with new config
  - `CCR: Server Status` - Show current server status
  - `CCR: Show Server Logs` - Open server output channel
  - `CCR: Copy Server URL` - Copy server URL to clipboard

- **Status Bar Integration**: Server status indicator
  - Shows running state and port number
  - Click to toggle server on/off
  - Visual indicator when server is stopped

### Changed

- ConfigService now supports layered configuration (global + workspace)
- Extension auto-starts proxy server on activation (configurable)
- Updated description to reflect embedded proxy functionality

## [1.0.0] - 2026-01-09

### Added

- Initial release
- VS Code extension for Claude Code Router configuration management
- Provider configuration UI with tree view
- Preset management (install, export, manage)
- Environment variable interpolation in config files
- Configuration backup and restore
- JSON5 config file support (comments, trailing commas)
- WebView-based configuration editor

### Fixed

- CI pipeline configuration
- ESLint setup and linting errors
- TypeScript configuration
- Test coverage thresholds
- Package bundling with vsce

[Unreleased]: https://github.com/brandonrc/claude-code-router-vs-code/compare/v1.5.0...HEAD
[1.5.0]: https://github.com/brandonrc/claude-code-router-vs-code/compare/v1.4.0...v1.5.0
[1.4.0]: https://github.com/brandonrc/claude-code-router-vs-code/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/brandonrc/claude-code-router-vs-code/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/brandonrc/claude-code-router-vs-code/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/brandonrc/claude-code-router-vs-code/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/brandonrc/claude-code-router-vs-code/releases/tag/v1.0.0
