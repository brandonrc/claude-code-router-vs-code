// Presets Tree Data Provider
import * as vscode from 'vscode';
import type { PresetService } from '../services/PresetService';
import type { PresetInfo } from '../../core/types';

class PresetItem extends vscode.TreeItem {
  constructor(public readonly preset: PresetInfo) {
    super(preset.name, vscode.TreeItemCollapsibleState.None);

    this.description = preset.metadata?.version || '';
    this.tooltip = new vscode.MarkdownString();
    this.tooltip.appendMarkdown(`**${preset.name}**\n\n`);

    if (preset.metadata?.description) {
      this.tooltip.appendMarkdown(`${preset.metadata.description}\n\n`);
    }

    if (preset.metadata?.author) {
      this.tooltip.appendMarkdown(`Author: ${preset.metadata.author}\n\n`);
    }

    this.tooltip.appendMarkdown(`Path: \`${preset.path}\``);

    this.contextValue = 'preset';
    this.iconPath = new vscode.ThemeIcon('file-code');

    // Double-click to view details
    this.command = {
      command: 'ccr.viewPreset',
      title: 'View Preset',
      arguments: [preset.name],
    };
  }
}

class EmptyItem extends vscode.TreeItem {
  constructor() {
    super('No presets installed', vscode.TreeItemCollapsibleState.None);
    this.description = 'Click + to install';
    this.iconPath = new vscode.ThemeIcon('info');
  }
}

export class PresetsTreeProvider implements vscode.TreeDataProvider<vscode.TreeItem> {
  private _onDidChangeTreeData = new vscode.EventEmitter<
    vscode.TreeItem | undefined | null | void
  >();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  constructor(private presetService: PresetService) {}

  /**
   * Refresh the tree view
   */
  refresh(): void {
    this._onDidChangeTreeData.fire();
  }

  /**
   * Get tree item representation
   */
  getTreeItem(element: vscode.TreeItem): vscode.TreeItem {
    return element;
  }

  /**
   * Get children of a tree item
   */
  async getChildren(element?: vscode.TreeItem): Promise<vscode.TreeItem[]> {
    if (element) {
      // Presets are flat, no children
      return [];
    }

    // Root level - show all presets
    try {
      const presets = await this.presetService.listPresets();

      if (presets.length === 0) {
        return [new EmptyItem()];
      }

      return presets.map((preset) => new PresetItem(preset));
    } catch (error) {
      return [
        new vscode.TreeItem(
          `Error loading presets: ${error}`,
          vscode.TreeItemCollapsibleState.None
        ),
      ];
    }
  }

  /**
   * Dispose resources
   */
  dispose(): void {
    this._onDidChangeTreeData.dispose();
  }
}
