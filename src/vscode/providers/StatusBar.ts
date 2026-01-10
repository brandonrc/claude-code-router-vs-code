// Status Bar Provider
import * as vscode from 'vscode';
import type { ConfigService } from '../services/ConfigService';

export class StatusBarProvider implements vscode.Disposable {
  private statusBarItem: vscode.StatusBarItem;
  private configWatcher: vscode.Disposable | null = null;

  constructor(private configService: ConfigService) {
    // Create status bar item
    this.statusBarItem = vscode.window.createStatusBarItem(
      vscode.StatusBarAlignment.Right,
      100
    );

    this.statusBarItem.command = 'ccr.selectModel';
    this.statusBarItem.tooltip = 'Claude Code Router - Click to select model';

    // Watch for config changes
    this.configWatcher = this.configService.watchConfig(() => {
      this.updateStatusBar();
    });

    // Initial update
    this.updateStatusBar();
  }

  /**
   * Show status bar item
   */
  show(): void {
    this.statusBarItem.show();
  }

  /**
   * Hide status bar item
   */
  hide(): void {
    this.statusBarItem.hide();
  }

  /**
   * Update status bar with current model info
   */
  private async updateStatusBar(): Promise<void> {
    try {
      const config = await this.configService.getConfig();
      const defaultModel = config.Router?.default;

      if (defaultModel) {
        const [provider, model] = defaultModel.split(',');
        this.statusBarItem.text = `$(symbol-method) ${model || defaultModel}`;
        this.statusBarItem.tooltip = `Claude Code Router\nDefault: ${model || defaultModel} (${provider || 'unknown'})\nClick to change model`;
      } else {
        this.statusBarItem.text = '$(symbol-method) CCR';
        this.statusBarItem.tooltip = 'Claude Code Router\nNo default model configured\nClick to select model';
      }
    } catch (error) {
      this.statusBarItem.text = '$(warning) CCR';
      this.statusBarItem.tooltip = `Claude Code Router\nError loading config: ${error}`;
    }
  }

  /**
   * Dispose resources
   */
  dispose(): void {
    this.statusBarItem.dispose();
    this.configWatcher?.dispose();
  }
}
