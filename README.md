# Claude Code Router - VS Code Extension

Route Claude Code requests to different LLM providers directly from VS Code. Configure providers, manage presets, and switch models without leaving your editor.

![VS Code](https://img.shields.io/badge/VS%20Code-1.85+-blue?logo=visualstudiocode)
![License](https://img.shields.io/badge/license-MIT-green)
![Build](https://github.com/brandonrc/claude-code-router-vs-cde/actions/workflows/ci.yml/badge.svg)

## Features

- **Provider Management** - Add, edit, and remove LLM providers (OpenRouter, DeepSeek, Gemini, Ollama, etc.)
- **Model Selection** - Quick-switch between models via Command Palette
- **Router Configuration** - Set different models for different scenarios (default, background, thinking, long context, web search, image)
- **Preset System** - Install, export, and share configuration presets
- **Environment Variables** - Securely reference API keys via `$VAR` or `${VAR}` syntax
- **Auto-Backup** - Configuration changes are automatically backed up

## Installation

### From Source

```bash
# Clone the repository
git clone https://github.com/brandonrc/claude-code-router-vs-cde.git
cd claude-code-router-vs-cde

# Install dependencies
pnpm install

# Build
pnpm build

# Package (optional)
pnpm package
```

### From VSIX

```bash
code --install-extension vscode-ccr-1.0.0.vsix
```

## Usage

### Commands

Open Command Palette (`Cmd+Shift+P` / `Ctrl+Shift+P`) and type:

| Command | Description |
|---------|-------------|
| `CCR: Open Configuration` | Open the configuration panel |
| `CCR: Select Model` | Quick-pick to switch default model |
| `CCR: Install Preset` | Install a preset from GitHub URL |
| `CCR: Export Preset` | Export current config as a preset |
| `CCR: Manage Presets` | View and manage installed presets |

### Sidebar

Click the Claude Code Router icon in the Activity Bar to access:
- **Providers** - View and manage configured providers
- **Presets** - Browse and apply installed presets

### Configuration

Configuration is stored at `~/.claude-code-router/config.json`:

```json5
{
  "Providers": [
    {
      "name": "openrouter",
      "api_key": "$OPENROUTER_API_KEY",
      "api_base_url": "https://openrouter.ai/api/v1",
      "models": ["anthropic/claude-3.5-sonnet", "google/gemini-pro"]
    }
  ],
  "Router": {
    "default": "openrouter,anthropic/claude-3.5-sonnet",
    "background": "openrouter,google/gemini-pro",
    "think": "openrouter,anthropic/claude-3.5-sonnet",
    "longContext": "openrouter,google/gemini-pro",
    "longContextThreshold": 80000
  }
}
```

### Environment Variables

API keys can be referenced using environment variable syntax:
- `$OPENROUTER_API_KEY`
- `${OPENAI_API_KEY}`

The extension will interpolate these at runtime, keeping your secrets out of config files.

## Development

```bash
# Watch mode (rebuilds on changes)
pnpm watch

# Run tests
pnpm test

# Run tests with coverage
pnpm test:coverage

# Lint
pnpm lint
```

### Project Structure

```
src/
├── core/                 # Platform-agnostic code
│   ├── agent/           # Agent system (ImageAgent, etc.)
│   ├── config/          # Config management, env interpolation
│   ├── preset/          # Preset export/install/merge
│   ├── sse/             # SSE stream transforms
│   └── types.ts         # TypeScript interfaces
├── vscode/              # VS Code integration
│   ├── commands/        # Command handlers
│   ├── providers/       # TreeView providers
│   └── services/        # ConfigService, PresetService
└── webview/             # React UI
    ├── components/      # ConfigEditor, ProvidersEditor, etc.
    ├── hooks/           # useConfig, usePresets
    └── lib/             # Message protocol
```

## Router Scenarios

| Scenario | Description |
|----------|-------------|
| `default` | Standard requests |
| `background` | Background/automated tasks |
| `think` | Plan mode / thinking-intensive |
| `longContext` | Requests exceeding `longContextThreshold` tokens |
| `webSearch` | Web search tasks |
| `image` | Image-related requests |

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
