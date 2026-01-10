// Setup Provider Command
// Opens the Provider Setup Wizard directly in a dedicated WebView

import * as vscode from 'vscode';
import type { ConfigService } from '../services/ConfigService';
import { ModelDiscoveryService } from '../../core/services/ModelDiscoveryService';

let setupPanel: vscode.WebviewPanel | undefined;

export function registerSetupProviderCommand(
  context: vscode.ExtensionContext,
  configService: ConfigService
): vscode.Disposable {
  return vscode.commands.registerCommand('ccr.setupProvider', async () => {
    // If panel already exists, reveal it
    if (setupPanel) {
      setupPanel.reveal(vscode.ViewColumn.One);
      return;
    }

    // Create new webview panel
    setupPanel = vscode.window.createWebviewPanel(
      'ccrSetupProvider',
      'CCR: Setup Provider',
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
    setupPanel.webview.html = getSetupWizardContent(
      setupPanel.webview,
      context.extensionUri
    );

    // Handle messages from webview
    setupPanel.webview.onDidReceiveMessage(
      async (message) => {
        await handleSetupMessage(message, setupPanel!, configService);
      },
      undefined,
      context.subscriptions
    );

    // Handle panel disposal
    setupPanel.onDidDispose(
      () => {
        setupPanel = undefined;
      },
      undefined,
      context.subscriptions
    );

    // Send initial data (existing provider names)
    const config = await configService.getConfig();
    setupPanel.webview.postMessage({
      type: 'initSetup',
      payload: {
        existingProviders: config.Providers.map((p) => p.name),
      },
    });
  });
}

async function handleSetupMessage(
  message: any,
  panel: vscode.WebviewPanel,
  configService: ConfigService
): Promise<void> {
  switch (message.type) {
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

    case 'saveProviderSetup': {
      try {
        const { provider, routing } = message.payload;
        const config = await configService.getConfig();

        // Add the new provider
        const newProviders = [...config.Providers, provider];
        const newRouter = { ...config.Router, ...routing };

        await configService.updateConfig({
          Providers: newProviders,
          Router: newRouter,
        });

        vscode.window.showInformationMessage(
          `Provider "${provider.name}" has been set up successfully!`
        );

        // Close the panel after successful save
        panel.dispose();
      } catch (error) {
        panel.webview.postMessage({
          type: 'error',
          payload: { code: 'SAVE_ERROR', message: String(error) },
        });
      }
      break;
    }

    case 'cancel':
      panel.dispose();
      break;

    default:
      console.warn('Unknown setup message type:', message.type);
  }
}

function getSetupWizardContent(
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
  <title>Setup Provider</title>
</head>
<body>
  <div id="root" data-mode="setup"></div>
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
