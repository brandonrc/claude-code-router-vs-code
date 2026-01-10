// Providers Tree Data Provider
import * as vscode from 'vscode';
import type { ConfigService } from '../services/ConfigService';
import type { Provider } from '../../core/types';

type ProviderTreeItem = ProviderItem | ModelItem;

class ProviderItem extends vscode.TreeItem {
  constructor(
    public readonly provider: Provider,
    public readonly collapsibleState: vscode.TreeItemCollapsibleState
  ) {
    super(provider.name, collapsibleState);

    this.description = `${provider.models?.length || 0} models`;
    this.tooltip = new vscode.MarkdownString();
    this.tooltip.appendMarkdown(`**${provider.name}**\n\n`);
    this.tooltip.appendMarkdown(`URL: \`${provider.api_base_url}\`\n\n`);
    this.tooltip.appendMarkdown(`Models: ${provider.models?.join(', ') || 'None'}`);

    this.contextValue = 'provider';
    this.iconPath = new vscode.ThemeIcon('cloud');
  }
}

class ModelItem extends vscode.TreeItem {
  constructor(
    public readonly providerName: string,
    public readonly modelName: string
  ) {
    super(modelName, vscode.TreeItemCollapsibleState.None);

    this.description = providerName;
    this.tooltip = `Model: ${modelName}\nProvider: ${providerName}`;
    this.contextValue = 'model';
    this.iconPath = new vscode.ThemeIcon('symbol-method');

    // Add command to select this model
    this.command = {
      command: 'ccr.selectModelDirect',
      title: 'Select Model',
      arguments: [providerName, modelName],
    };
  }
}

export class ProvidersTreeProvider
  implements vscode.TreeDataProvider<ProviderTreeItem>
{
  private _onDidChangeTreeData = new vscode.EventEmitter<
    ProviderTreeItem | undefined | null | void
  >();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  private configWatcher: vscode.Disposable | null = null;

  constructor(private configService: ConfigService) {
    // Watch for config changes
    this.configWatcher = this.configService.watchConfig(() => {
      this.refresh();
    });
  }

  /**
   * Refresh the tree view
   */
  refresh(): void {
    this._onDidChangeTreeData.fire();
  }

  /**
   * Get tree item representation
   */
  getTreeItem(element: ProviderTreeItem): vscode.TreeItem {
    return element;
  }

  /**
   * Get children of a tree item
   */
  async getChildren(element?: ProviderTreeItem): Promise<ProviderTreeItem[]> {
    if (!element) {
      // Root level - show providers
      const config = await this.configService.getConfig();
      const providers = config.Providers || [];

      if (providers.length === 0) {
        return [];
      }

      return providers.map(
        (provider) =>
          new ProviderItem(
            provider,
            provider.models?.length
              ? vscode.TreeItemCollapsibleState.Collapsed
              : vscode.TreeItemCollapsibleState.None
          )
      );
    }

    if (element instanceof ProviderItem) {
      // Provider level - show models
      const models = element.provider.models || [];
      return models.map(
        (model) => new ModelItem(element.provider.name, model)
      );
    }

    return [];
  }

  /**
   * Get parent of a tree item
   */
  getParent(element: ProviderTreeItem): vscode.ProviderResult<ProviderTreeItem> {
    if (element instanceof ModelItem) {
      // Need to find the parent provider
      // This would require maintaining a cache or re-querying config
      return undefined;
    }
    return undefined;
  }

  /**
   * Dispose resources
   */
  dispose(): void {
    this.configWatcher?.dispose();
    this._onDidChangeTreeData.dispose();
  }
}
