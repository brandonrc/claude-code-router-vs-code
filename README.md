# Claude Code Router - VS Code Extension

Route Claude Code requests to different LLM providers directly from VS Code. An embedded proxy server transforms Anthropic API calls to work with any OpenAI-compatible endpoint, making it easy to use Claude Code with Ollama, vLLM, LM Studio, or your internal enterprise LLM gateway.

![VS Code](https://img.shields.io/badge/VS%20Code-1.85+-blue?logo=visualstudiocode)
![Version](https://img.shields.io/badge/version-1.5.0-brightgreen)
![License](https://img.shields.io/badge/license-MIT-green)
![Build](https://github.com/brandonrc/claude-code-router-vs-code/actions/workflows/ci.yml/badge.svg)

## Key Features

- **Embedded Proxy Server** - Routes Claude API requests to any OpenAI-compatible endpoint
- **Automatic Claude Code Integration** - Configures Claude Code to use the proxy automatically
- **Provider Setup Wizard** - Easy setup for Ollama, vLLM, LM Studio, and other providers
- **Model Discovery** - Automatically fetch available models from your endpoints
- **Scenario-Based Routing** - Different models for different tasks (thinking, background, long context)
- **Workspace Configuration** - Per-project settings that override global config
- **Preset System** - Share and reuse configurations across teams

## Quick Start

### 1. Install the Extension

From VSIX:
```bash
code --install-extension vscode-ccr-1.5.0.vsix
```

### 2. Run the Provider Setup Wizard

Open Command Palette (`Cmd+Shift+P` / `Ctrl+Shift+P`) and run:
```
CCR: Setup Provider (Ollama/vLLM/OpenAI)
```

The wizard will:
1. Connect to your OpenAI-compatible endpoint
2. Discover available models
3. Configure routing for different scenarios
4. Start the proxy server
5. **Automatically configure Claude Code** to use the proxy

### 3. Start Using Claude Code

That's it! Claude Code requests will now route through your configured provider.

## How It Works

```
┌─────────────┐     ┌──────────────────┐     ┌───────────────────────┐
│ Claude Code │────▶│ CCR Proxy Server │────▶│ OpenAI-Compatible API │
│  (VS Code)  │     │  (localhost:XXX) │     │ (Ollama/vLLM/etc)     │
└─────────────┘     └──────────────────┘     └───────────────────────┘
                           │
                    Anthropic ↔ OpenAI
                    Format Translation
```

1. **CCR Proxy Server** runs embedded in VS Code on a local port
2. **Claude Code** is configured (via `.claude/settings.local.json`) to send requests to the proxy
3. **The proxy translates** Anthropic API format to OpenAI format and back
4. **Your provider** (Ollama, vLLM, enterprise gateway, etc.) receives standard OpenAI API calls

## Commands

| Command | Description |
|---------|-------------|
| `CCR: Setup Provider (Ollama/vLLM/OpenAI)` | Wizard to configure a new provider |
| `CCR: Open Configuration` | Full configuration panel |
| `CCR: Open Workspace Configuration` | Project-specific settings |
| `CCR: Start Proxy Server` | Start the embedded proxy |
| `CCR: Stop Proxy Server` | Stop the proxy |
| `CCR: Server Status` | Check proxy status and URL |
| `CCR: Configure Claude Code to Use Proxy` | Manually configure Claude Code |
| `CCR: Remove Claude Code Proxy Config` | Remove proxy configuration |
| `CCR: Select Model` | Quick-switch default model |
| `CCR: Install Preset` | Install preset from URL |
| `CCR: Export Preset` | Export config as shareable preset |

## Configuration

### Global Configuration

Located at `~/.claude-code-router/config.json`:

```json5
{
  "Providers": [
    {
      "name": "ollama",
      "api_key": "ollama",  // Ollama doesn't need a real key
      "api_base_url": "http://localhost:11434/v1",
      "models": ["deepseek-r1:70b", "qwen2.5:32b", "llama3:8b"]
    }
  ],
  "Router": {
    "default": "ollama,deepseek-r1:70b",
    "background": "ollama,llama3:8b",
    "think": "ollama,deepseek-r1:70b",
    "longContext": "ollama,qwen2.5:32b",
    "longContextThreshold": 80000
  }
}
```

### Workspace Configuration

Create `.vscode/ccr-config.json` for project-specific settings:

```json5
{
  "Router": {
    "default": "ollama,codellama:13b"  // Override for this project
  }
}
```

### Claude Code Settings

The extension creates `.claude/settings.local.json` to configure Claude Code:

```json
{
  "env": {
    "HTTPS_PROXY": "http://127.0.0.1:XXXXX",
    "HTTP_PROXY": "http://127.0.0.1:XXXXX",
    "NO_PROXY": "localhost,127.0.0.1"
  }
}
```

This file is automatically added to `.gitignore`.

## VS Code Settings

| Setting | Default | Description |
|---------|---------|-------------|
| `ccr.autoStart` | `true` | Auto-start proxy server when VS Code starts |
| `ccr.autoConfigureClaudeCode` | `true` | Auto-configure Claude Code when proxy starts |
| `ccr.showStatusBar` | `true` | Show proxy status in status bar |
| `ccr.configPath` | `""` | Custom path to config.json |
| `ccr.logLevel` | `"info"` | Logging level (debug, info, warn, error) |

## Router Scenarios

Configure different models for different types of requests:

| Scenario | Description |
|----------|-------------|
| `default` | Standard requests |
| `background` | Background/automated tasks (use smaller, faster models) |
| `think` | Plan mode / thinking-intensive (use reasoning models) |
| `longContext` | Requests exceeding `longContextThreshold` tokens |
| `webSearch` | Web search tasks |
| `image` | Image-related requests |

## Enterprise Usage

For enterprises that can't access Anthropic directly but have an internal OpenAI-compatible gateway:

1. **Install the extension** on your team's VS Code
2. **Run the Setup Wizard** pointing to your internal endpoint
3. **Share the config** by committing `.vscode/ccr-config.json` (without secrets)
4. **Team members** just need to start the extension - Claude Code will auto-configure

The proxy handles all the Anthropic ↔ OpenAI translation, so Claude Code works seamlessly with your internal models.

## Development

```bash
# Install dependencies
pnpm install

# Watch mode (rebuilds on changes)
pnpm watch

# Run tests
pnpm test

# Run tests with coverage
pnpm test:coverage

# Lint
pnpm lint

# Build
pnpm build

# Package
pnpm package
```

### Project Structure

```
src/
├── core/                    # Platform-agnostic code
│   ├── config/             # Config management, env interpolation
│   ├── server/             # Embedded proxy server
│   ├── services/           # ModelDiscovery, ProviderSetup
│   ├── sse/                # SSE stream transforms
│   └── types.ts            # TypeScript interfaces
├── vscode/                  # VS Code integration
│   ├── commands/           # Command handlers
│   ├── providers/          # TreeView providers
│   └── services/           # Config, Preset, ProxyServer, ClaudeCodeConfig
└── webview/                 # React UI
    ├── components/         # ConfigEditor, ProviderSetupWizard
    └── lib/                # Message protocol
```

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing`)
3. Commit changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing`)
5. Open a Pull Request

## License

MIT License - see [LICENSE](LICENSE) for details.

## Related

- [Claude Code Router CLI](https://github.com/nicepkg/claude-code-router) - The original CLI/server tool
- [Claude Code](https://claude.ai/code) - Anthropic's official CLI for Claude
