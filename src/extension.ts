// VS Code CCR Extension Entry Point
import * as vscode from 'vscode';

// Commands
import { registerOpenConfigCommand } from './vscode/commands/openConfig';
import { registerSelectModelCommand } from './vscode/commands/selectModel';
import { registerPresetCommands } from './vscode/commands/presets';
import { registerServerCommands } from './vscode/commands/server';
import { registerSetupProviderCommand } from './vscode/commands/setupProvider';

// Providers
import { StatusBarProvider } from './vscode/providers/StatusBar';
import { ProvidersTreeProvider } from './vscode/providers/ProvidersTree';
import { PresetsTreeProvider } from './vscode/providers/PresetsTree';

// Services
import { ConfigService } from './vscode/services/ConfigService';
import { PresetService } from './vscode/services/PresetService';
import { SecretStorageService } from './vscode/services/SecretStorage';
import { ProxyServerService } from './vscode/services/ProxyServerService';

// Output channel for logging
let outputChannel: vscode.OutputChannel;

// Services (singleton instances)
let configService: ConfigService;
let presetService: PresetService;
let secretStorageService: SecretStorageService;
let proxyServerService: ProxyServerService;

// Providers
let statusBarProvider: StatusBarProvider;
let providersTreeProvider: ProvidersTreeProvider;
let presetsTreeProvider: PresetsTreeProvider;

/**
 * Extension activation
 */
export async function activate(
  context: vscode.ExtensionContext
): Promise<void> {
  // Create output channel
  outputChannel = vscode.window.createOutputChannel('Claude Code Router');
  outputChannel.appendLine('Activating Claude Code Router extension...');

  try {
    // Initialize services
    secretStorageService = new SecretStorageService(context.secrets);
    configService = new ConfigService(context, secretStorageService);
    presetService = new PresetService(context, configService);
    proxyServerService = new ProxyServerService(configService, context);

    // Initialize providers
    statusBarProvider = new StatusBarProvider(configService);
    providersTreeProvider = new ProvidersTreeProvider(configService);
    presetsTreeProvider = new PresetsTreeProvider(presetService);

    // Register tree views
    const providersTreeView = vscode.window.createTreeView('ccr.providers', {
      treeDataProvider: providersTreeProvider,
      showCollapseAll: true,
    });

    const presetsTreeView = vscode.window.createTreeView('ccr.presets', {
      treeDataProvider: presetsTreeProvider,
      showCollapseAll: true,
    });

    // Register commands
    const commandDisposables = [
      // Configuration commands
      registerOpenConfigCommand(context, configService, presetService),
      registerSelectModelCommand(context, configService),
      registerSetupProviderCommand(context, configService),

      // Preset commands
      ...registerPresetCommands(context, presetService, configService),

      // Server commands
      ...registerServerCommands(context, proxyServerService),

      // Workspace config command
      vscode.commands.registerCommand('ccr.openWorkspaceConfig', async () => {
        await configService.openWorkspaceConfigInEditor();
      }),

      // Refresh commands
      vscode.commands.registerCommand('ccr.refreshProviders', () => {
        providersTreeProvider.refresh();
      }),

      vscode.commands.registerCommand('ccr.refreshPresets', () => {
        presetsTreeProvider.refresh();
      }),
    ];

    // Add all disposables to context
    context.subscriptions.push(
      outputChannel,
      statusBarProvider,
      proxyServerService,
      providersTreeView,
      presetsTreeView,
      ...commandDisposables
    );

    // Show status bar if enabled
    const config = vscode.workspace.getConfiguration('ccr');
    if (config.get('showStatusBar', true)) {
      statusBarProvider.show();
    }

    // Watch for configuration changes
    context.subscriptions.push(
      vscode.workspace.onDidChangeConfiguration((e) => {
        if (e.affectsConfiguration('ccr')) {
          handleConfigurationChange();
        }
      })
    );

    // Initial load
    await configService.initialize();

    // Auto-start server if enabled
    const autoStart = config.get('autoStart', true);
    if (autoStart) {
      try {
        await proxyServerService.start();
        outputChannel.appendLine('Proxy server auto-started');
      } catch (error) {
        outputChannel.appendLine(`Failed to auto-start proxy server: ${error}`);
      }
    }

    outputChannel.appendLine('Claude Code Router extension activated successfully');
  } catch (error) {
    outputChannel.appendLine(`Activation error: ${error}`);
    vscode.window.showErrorMessage(
      `Failed to activate Claude Code Router: ${error}`
    );
    throw error;
  }
}

/**
 * Extension deactivation
 */
export function deactivate(): void {
  outputChannel?.appendLine('Deactivating Claude Code Router extension...');
}

/**
 * Handle VS Code configuration changes
 */
function handleConfigurationChange(): void {
  const config = vscode.workspace.getConfiguration('ccr');

  // Update status bar visibility
  if (config.get('showStatusBar', true)) {
    statusBarProvider?.show();
  } else {
    statusBarProvider?.hide();
  }

  // Refresh providers
  providersTreeProvider?.refresh();
  presetsTreeProvider?.refresh();
}

// Export services for use by commands and providers
export function getConfigService(): ConfigService {
  return configService;
}

export function getPresetService(): PresetService {
  return presetService;
}

export function getSecretStorageService(): SecretStorageService {
  return secretStorageService;
}

export function getProxyServerService(): ProxyServerService {
  return proxyServerService;
}

export function getOutputChannel(): vscode.OutputChannel {
  return outputChannel;
}
