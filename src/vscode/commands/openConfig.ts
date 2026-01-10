// Open Configuration Command
import * as vscode from 'vscode';
import type { ConfigService } from '../services/ConfigService';
import type { PresetService } from '../services/PresetService';
import { ModelDiscoveryService } from '../../core/services/ModelDiscoveryService';

let configPanel: vscode.WebviewPanel | undefined;

export function registerOpenConfigCommand(
  context: vscode.ExtensionContext,
  configService: ConfigService,
  presetService: PresetService
): vscode.Disposable {
  return vscode.commands.registerCommand('ccr.openConfig', async () => {
    // If panel already exists, reveal it
    if (configPanel) {
      configPanel.reveal(vscode.ViewColumn.One);
      return;
    }

    // Create new webview panel
    configPanel = vscode.window.createWebviewPanel(
      'ccrConfig',
      'Claude Code Router - Configuration',
      vscode.ViewColumn.One,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [
          vscode.Uri.joinPath(context.extensionUri, 'dist', 'webview'),
        ],
      }
    );

    // Set HTML content
    configPanel.webview.html = getWebviewContent(
      configPanel.webview,
      context.extensionUri
    );

    // Handle messages from webview
    configPanel.webview.onDidReceiveMessage(
      async (message) => {
        await handleWebviewMessage(message, configPanel!, configService, presetService);
      },
      undefined,
      context.subscriptions
    );

    // Handle panel disposal
    configPanel.onDidDispose(
      () => {
        configPanel = undefined;
      },
      undefined,
      context.subscriptions
    );

    // Send initial data
    const config = await configService.getConfig();
    configPanel.webview.postMessage({ type: 'configLoaded', payload: config });
  });
}

async function handleWebviewMessage(
  message: any,
  panel: vscode.WebviewPanel,
  configService: ConfigService,
  presetService: PresetService
): Promise<void> {
  switch (message.type) {
    case 'ready': {
      const config = await configService.getConfig();
      panel.webview.postMessage({ type: 'configLoaded', payload: config });
      break;
    }

    case 'getConfig': {
      const currentConfig = await configService.getConfig();
      panel.webview.postMessage({ type: 'configLoaded', payload: currentConfig });
      break;
    }

    case 'saveConfig':
      try {
        await configService.updateConfig(message.payload);
        panel.webview.postMessage({
          type: 'toast',
          payload: { message: 'Configuration saved', variant: 'success' },
        });
      } catch (error) {
        panel.webview.postMessage({
          type: 'error',
          payload: { code: 'SAVE_ERROR', message: String(error) },
        });
      }
      break;

    case 'getPresets': {
      const presets = await presetService.listPresets();
      panel.webview.postMessage({ type: 'presetsLoaded', payload: presets });
      break;
    }

    case 'openExternal':
      vscode.env.openExternal(vscode.Uri.parse(message.payload.url));
      break;

    case 'showMessage': {
      const { level, message: msg } = message.payload;
      if (level === 'error') {
        vscode.window.showErrorMessage(msg);
      } else if (level === 'warning') {
        vscode.window.showWarningMessage(msg);
      } else {
        vscode.window.showInformationMessage(msg);
      }
      break;
    }

    // Provider Setup Wizard handlers
    case 'testEndpoint': {
      const { baseUrl, apiKey } = message.payload;
      try {
        const result = await ModelDiscoveryService.testConnection(baseUrl, apiKey);
        panel.webview.postMessage({ type: 'endpointTestResult', payload: result });
      } catch (error) {
        panel.webview.postMessage({
          type: 'endpointTestResult',
          payload: { success: false, error: String(error) },
        });
      }
      break;
    }

    case 'fetchModels': {
      const { baseUrl, apiKey } = message.payload;
      try {
        const result = await ModelDiscoveryService.fetchModels(baseUrl, apiKey);
        panel.webview.postMessage({ type: 'modelsDiscovered', payload: result });
      } catch (error) {
        panel.webview.postMessage({
          type: 'modelsDiscovered',
          payload: {
            success: false,
            models: [],
            error: String(error),
            endpoint: baseUrl,
          },
        });
      }
      break;
    }

    case 'addProvider': {
      try {
        const config = await configService.getConfig();
        const newProviders = [...config.Providers, message.payload];
        await configService.updateConfig({ Providers: newProviders });
        panel.webview.postMessage({
          type: 'toast',
          payload: { message: `Provider "${message.payload.name}" added`, variant: 'success' },
        });
      } catch (error) {
        panel.webview.postMessage({
          type: 'error',
          payload: { code: 'ADD_PROVIDER_ERROR', message: String(error) },
        });
      }
      break;
    }

    case 'updateProvider': {
      try {
        const config = await configService.getConfig();
        const { originalName, provider } = message.payload;
        const newProviders = config.Providers.map((p) =>
          p.name === originalName ? provider : p
        );
        await configService.updateConfig({ Providers: newProviders });
        panel.webview.postMessage({
          type: 'toast',
          payload: { message: `Provider "${provider.name}" updated`, variant: 'success' },
        });
      } catch (error) {
        panel.webview.postMessage({
          type: 'error',
          payload: { code: 'UPDATE_PROVIDER_ERROR', message: String(error) },
        });
      }
      break;
    }

    case 'removeProvider': {
      try {
        const config = await configService.getConfig();
        const newProviders = config.Providers.filter(
          (p) => p.name !== message.payload.name
        );
        await configService.updateConfig({ Providers: newProviders });
        panel.webview.postMessage({
          type: 'toast',
          payload: { message: `Provider "${message.payload.name}" removed`, variant: 'info' },
        });
      } catch (error) {
        panel.webview.postMessage({
          type: 'error',
          payload: { code: 'REMOVE_PROVIDER_ERROR', message: String(error) },
        });
      }
      break;
    }

    case 'updateRouter': {
      try {
        const config = await configService.getConfig();
        const newRouter = { ...config.Router, ...message.payload };
        await configService.updateConfig({ Router: newRouter });
        panel.webview.postMessage({
          type: 'toast',
          payload: { message: 'Router configuration updated', variant: 'success' },
        });
      } catch (error) {
        panel.webview.postMessage({
          type: 'error',
          payload: { code: 'UPDATE_ROUTER_ERROR', message: String(error) },
        });
      }
      break;
    }

    default:
      console.warn('Unknown message type:', message.type);
  }
}

function getWebviewContent(
  webview: vscode.Webview,
  extensionUri: vscode.Uri
): string {
  // Get path to webview bundle
  const scriptUri = webview.asWebviewUri(
    vscode.Uri.joinPath(extensionUri, 'dist', 'webview', 'index.js')
  );
  const styleUri = webview.asWebviewUri(
    vscode.Uri.joinPath(extensionUri, 'dist', 'webview', 'index.css')
  );

  // Use a nonce for script security
  const nonce = getNonce();

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}';">
  <link href="${styleUri}" rel="stylesheet">
  <title>Claude Code Router</title>
</head>
<body>
  <div id="root"></div>
  <script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
}

function getNonce(): string {
  let text = '';
  const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  for (let i = 0; i < 32; i++) {
    text += possible.charAt(Math.floor(Math.random() * possible.length));
  }
  return text;
}
