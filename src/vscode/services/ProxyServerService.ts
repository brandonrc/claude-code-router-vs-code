// VS Code Proxy Server Service
// Manages the lifecycle of the embedded proxy server per workspace

import * as vscode from 'vscode';
import { ProxyServer, findWorkspacePort, findAvailablePort } from '../../core/server';
import { ConfigService } from './ConfigService';
import { ClaudeCodeConfigService } from './ClaudeCodeConfigService';

export interface ServerStatus {
  running: boolean;
  host: string | null;
  port: number | null;
  workspacePath: string | null;
  claudeCodeConfigured: boolean;
}

/**
 * Service to manage the embedded proxy server
 * Handles starting/stopping, workspace-specific ports, and config updates
 */
export class ProxyServerService implements vscode.Disposable {
  private server: ProxyServer | null = null;
  private outputChannel: vscode.OutputChannel;
  private statusBarItem: vscode.StatusBarItem;
  private workspacePath: string | null = null;
  private configWatcher: vscode.Disposable | null = null;

  private readonly _onStatusChange = new vscode.EventEmitter<ServerStatus>();
  public readonly onStatusChange = this._onStatusChange.event;

  constructor(
    private readonly configService: ConfigService,
    private readonly context: vscode.ExtensionContext
  ) {
    this.outputChannel = vscode.window.createOutputChannel('CCR Proxy Server');
    this.statusBarItem = vscode.window.createStatusBarItem(
      vscode.StatusBarAlignment.Right,
      100
    );
    this.statusBarItem.command = 'ccr.toggleServer';

    // Watch for config changes
    this.configWatcher = this.configService.onConfigChange(() => {
      this.handleConfigChange();
    });
  }

  /**
   * Start the proxy server for the current workspace
   */
  async start(): Promise<void> {
    if (this.server?.isRunning()) {
      this.log('info', 'Server is already running');
      return;
    }

    try {
      const config = await this.configService.getConfig();
      this.workspacePath = this.getWorkspacePath();

      // Determine port
      let port: number;
      if (config.PORT) {
        // Use configured port
        port = config.PORT;
      } else if (this.workspacePath) {
        // Use workspace-derived port for isolation
        port = await findWorkspacePort(this.workspacePath);
      } else {
        // Find any available port
        port = await findAvailablePort();
      }

      const host = config.HOST || '127.0.0.1';

      this.server = new ProxyServer({
        host,
        port,
        config,
        onLog: (level, message, data) => this.log(level, message, data),
      });

      const address = await this.server.start();

      // Store the actual port used (might differ if configured port was in use)
      await this.storeServerAddress(address.host, address.port);

      // Auto-configure Claude Code to use the proxy
      const autoConfigClaudeCode = vscode.workspace
        .getConfiguration('ccr')
        .get('autoConfigureClaudeCode', true);

      if (autoConfigClaudeCode && this.workspacePath) {
        const proxyUrl = `http://${address.host}:${address.port}`;
        const result = await ClaudeCodeConfigService.configureProxy(
          proxyUrl,
          'local',
          this.workspacePath
        );

        if (result.success) {
          this.log('info', `Configured Claude Code to use proxy: ${proxyUrl}`);
        } else {
          this.log('warn', `Failed to configure Claude Code: ${result.message}`);
        }
      }

      this.updateStatusBar(true, address.port);
      this._onStatusChange.fire(this.getStatus());

      vscode.window.showInformationMessage(
        `CCR Proxy Server started on http://${address.host}:${address.port}`
      );

    } catch (error) {
      this.log('error', `Failed to start server: ${error}`);
      vscode.window.showErrorMessage(`Failed to start CCR server: ${error}`);
      throw error;
    }
  }

  /**
   * Stop the proxy server
   */
  async stop(): Promise<void> {
    if (!this.server) {
      return;
    }

    try {
      await this.server.stop();
      this.server = null;
      this.updateStatusBar(false);
      this._onStatusChange.fire(this.getStatus());

      vscode.window.showInformationMessage('CCR Proxy Server stopped');
    } catch (error) {
      this.log('error', `Failed to stop server: ${error}`);
      throw error;
    }
  }

  /**
   * Toggle server state
   */
  async toggle(): Promise<void> {
    if (this.server?.isRunning()) {
      await this.stop();
    } else {
      await this.start();
    }
  }

  /**
   * Restart the server (useful after config changes)
   */
  async restart(): Promise<void> {
    await this.stop();
    await this.start();
  }

  /**
   * Get current server status
   */
  getStatus(): ServerStatus {
    const address = this.server?.getAddress();
    const proxyUrl = address ? `http://${address.host}:${address.port}` : null;

    // Check if Claude Code is configured for this proxy
    let claudeCodeConfigured = false;
    if (proxyUrl && this.workspacePath) {
      const configStatus = ClaudeCodeConfigService.isConfiguredForProxy(
        proxyUrl,
        this.workspacePath
      );
      claudeCodeConfigured = configStatus.configured;
    }

    return {
      running: this.server?.isRunning() ?? false,
      host: address?.host ?? null,
      port: address?.port ?? null,
      workspacePath: this.workspacePath,
      claudeCodeConfigured,
    };
  }

  /**
   * Get server URL for Claude Code to use
   */
  getServerUrl(): string | null {
    const address = this.server?.getAddress();
    if (!address) return null;
    return `http://${address.host}:${address.port}`;
  }

  /**
   * Manually configure Claude Code to use this proxy
   * Useful when auto-configuration is disabled or needs to be re-applied
   */
  async configureClaudeCode(
    scope: 'user' | 'project' | 'local' = 'local'
  ): Promise<boolean> {
    const proxyUrl = this.getServerUrl();
    if (!proxyUrl) {
      vscode.window.showWarningMessage(
        'CCR Proxy Server is not running. Start the server first.'
      );
      return false;
    }

    const workspacePath = this.workspacePath;
    if (!workspacePath && scope !== 'user') {
      vscode.window.showWarningMessage(
        'No workspace folder open. Cannot configure project-level settings.'
      );
      return false;
    }

    const result = await ClaudeCodeConfigService.configureProxy(
      proxyUrl,
      scope,
      workspacePath || undefined
    );

    ClaudeCodeConfigService.showResultNotification(result);
    this._onStatusChange.fire(this.getStatus());

    return result.success;
  }

  /**
   * Remove Claude Code proxy configuration
   */
  async removeClaudeCodeConfig(
    scope: 'user' | 'project' | 'local' = 'local'
  ): Promise<boolean> {
    const workspacePath = this.workspacePath;
    if (!workspacePath && scope !== 'user') {
      vscode.window.showWarningMessage(
        'No workspace folder open. Cannot modify project-level settings.'
      );
      return false;
    }

    const result = await ClaudeCodeConfigService.removeProxyConfig(
      scope,
      workspacePath || undefined
    );

    ClaudeCodeConfigService.showResultNotification(result);
    this._onStatusChange.fire(this.getStatus());

    return result.success;
  }

  /**
   * Handle configuration changes
   */
  private async handleConfigChange(): Promise<void> {
    if (!this.server?.isRunning()) {
      return;
    }

    try {
      const config = await this.configService.getConfig();
      this.server.updateConfig(config);
      this.log('info', 'Server configuration updated');
    } catch (error) {
      this.log('error', `Failed to update config: ${error}`);
    }
  }

  /**
   * Get workspace path for port derivation
   */
  private getWorkspacePath(): string | null {
    const folders = vscode.workspace.workspaceFolders;
    if (folders && folders.length > 0) {
      return folders[0].uri.fsPath;
    }
    return null;
  }

  /**
   * Store server address in workspace state for persistence
   */
  private async storeServerAddress(host: string, port: number): Promise<void> {
    await this.context.workspaceState.update('ccr.serverHost', host);
    await this.context.workspaceState.update('ccr.serverPort', port);
  }

  /**
   * Update status bar display and context for menus
   */
  private updateStatusBar(running: boolean, port?: number): void {
    // Set context for menu visibility (when clauses)
    vscode.commands.executeCommand('setContext', 'ccr.serverRunning', running);

    if (running && port) {
      this.statusBarItem.text = `$(radio-tower) CCR :${port}`;
      this.statusBarItem.tooltip = `CCR Proxy Server running on port ${port}\nClick to stop`;
      this.statusBarItem.backgroundColor = undefined;
    } else {
      this.statusBarItem.text = '$(circle-slash) CCR';
      this.statusBarItem.tooltip = 'CCR Proxy Server stopped\nClick to start';
      this.statusBarItem.backgroundColor = new vscode.ThemeColor(
        'statusBarItem.warningBackground'
      );
    }
    this.statusBarItem.show();
  }

  /**
   * Log to output channel
   */
  private log(level: string, message: string, data?: unknown): void {
    const timestamp = new Date().toISOString();
    const logLine = data
      ? `[${timestamp}] [${level.toUpperCase()}] ${message} ${JSON.stringify(data)}`
      : `[${timestamp}] [${level.toUpperCase()}] ${message}`;

    this.outputChannel.appendLine(logLine);

    if (level === 'error') {
      console.error(logLine);
    }
  }

  /**
   * Show output channel
   */
  showOutput(): void {
    this.outputChannel.show();
  }

  /**
   * Dispose resources
   */
  dispose(): void {
    this.stop().catch(() => {});
    this.outputChannel.dispose();
    this.statusBarItem.dispose();
    this._onStatusChange.dispose();
    this.configWatcher?.dispose();
  }
}
