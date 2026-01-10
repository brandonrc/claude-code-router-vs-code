// Server control commands
import * as vscode from 'vscode';
import { ProxyServerService } from '../services/ProxyServerService';

/**
 * Register all server-related commands
 */
export function registerServerCommands(
  context: vscode.ExtensionContext,
  serverService: ProxyServerService
): vscode.Disposable[] {
  const commands: vscode.Disposable[] = [];

  // Start server command
  commands.push(
    vscode.commands.registerCommand('ccr.startServer', async () => {
      try {
        await serverService.start();
      } catch (error) {
        vscode.window.showErrorMessage(`Failed to start server: ${error}`);
      }
    })
  );

  // Stop server command
  commands.push(
    vscode.commands.registerCommand('ccr.stopServer', async () => {
      try {
        await serverService.stop();
      } catch (error) {
        vscode.window.showErrorMessage(`Failed to stop server: ${error}`);
      }
    })
  );

  // Toggle server command
  commands.push(
    vscode.commands.registerCommand('ccr.toggleServer', async () => {
      try {
        await serverService.toggle();
      } catch (error) {
        vscode.window.showErrorMessage(`Failed to toggle server: ${error}`);
      }
    })
  );

  // Restart server command
  commands.push(
    vscode.commands.registerCommand('ccr.restartServer', async () => {
      try {
        await serverService.restart();
        vscode.window.showInformationMessage('CCR Server restarted');
      } catch (error) {
        vscode.window.showErrorMessage(`Failed to restart server: ${error}`);
      }
    })
  );

  // Show server status command
  commands.push(
    vscode.commands.registerCommand('ccr.serverStatus', () => {
      const status = serverService.getStatus();

      if (status.running) {
        const url = serverService.getServerUrl();
        vscode.window.showInformationMessage(
          `CCR Server is running at ${url}`,
          'Copy URL',
          'Stop Server',
          'Show Logs'
        ).then((selection) => {
          if (selection === 'Copy URL' && url) {
            vscode.env.clipboard.writeText(url);
            vscode.window.showInformationMessage('Server URL copied to clipboard');
          } else if (selection === 'Stop Server') {
            vscode.commands.executeCommand('ccr.stopServer');
          } else if (selection === 'Show Logs') {
            serverService.showOutput();
          }
        });
      } else {
        vscode.window.showInformationMessage(
          'CCR Server is not running',
          'Start Server'
        ).then((selection) => {
          if (selection === 'Start Server') {
            vscode.commands.executeCommand('ccr.startServer');
          }
        });
      }
    })
  );

  // Show server logs command
  commands.push(
    vscode.commands.registerCommand('ccr.showServerLogs', () => {
      serverService.showOutput();
    })
  );

  // Copy server URL command
  commands.push(
    vscode.commands.registerCommand('ccr.copyServerUrl', () => {
      const url = serverService.getServerUrl();
      if (url) {
        vscode.env.clipboard.writeText(url);
        vscode.window.showInformationMessage(`Copied: ${url}`);
      } else {
        vscode.window.showWarningMessage('Server is not running');
      }
    })
  );

  return commands;
}
