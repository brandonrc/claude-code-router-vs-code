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

  // Configure Claude Code to use proxy
  commands.push(
    vscode.commands.registerCommand('ccr.configureClaudeCode', async () => {
      const status = serverService.getStatus();

      if (!status.running) {
        const startFirst = await vscode.window.showWarningMessage(
          'CCR Proxy Server is not running. Start it first?',
          'Start Server',
          'Cancel'
        );

        if (startFirst === 'Start Server') {
          await serverService.start();
        } else {
          return;
        }
      }

      // Ask user for scope
      const scope = await vscode.window.showQuickPick(
        [
          {
            label: '$(folder) Project (Local)',
            description: '.claude/settings.local.json - gitignored, this machine only',
            value: 'local' as const,
          },
          {
            label: '$(git-branch) Project (Shared)',
            description: '.claude/settings.json - commit to git for team',
            value: 'project' as const,
          },
          {
            label: '$(home) User',
            description: '~/.claude/settings.json - all projects on this machine',
            value: 'user' as const,
          },
        ],
        {
          placeHolder: 'Where should Claude Code configuration be saved?',
          title: 'Configure Claude Code Proxy',
        }
      );

      if (scope) {
        await serverService.configureClaudeCode(scope.value);
      }
    })
  );

  // Remove Claude Code proxy configuration
  commands.push(
    vscode.commands.registerCommand('ccr.removeClaudeCodeConfig', async () => {
      const scope = await vscode.window.showQuickPick(
        [
          {
            label: '$(folder) Project (Local)',
            description: '.claude/settings.local.json',
            value: 'local' as const,
          },
          {
            label: '$(git-branch) Project (Shared)',
            description: '.claude/settings.json',
            value: 'project' as const,
          },
          {
            label: '$(home) User',
            description: '~/.claude/settings.json',
            value: 'user' as const,
          },
        ],
        {
          placeHolder: 'Which Claude Code configuration should be removed?',
          title: 'Remove Claude Code Proxy Config',
        }
      );

      if (scope) {
        await serverService.removeClaudeCodeConfig(scope.value);
      }
    })
  );

  return commands;
}
