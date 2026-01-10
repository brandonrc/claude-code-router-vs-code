// Configuration Service
// Manages CCR configuration with environment variable interpolation and backup support

import * as vscode from 'vscode';
import * as path from 'path';

import type {
  CCRConfig,
  IConfigService,
  Provider,
  RouterConfig,
  ValidationResult,
} from '../../core/types';
import type { SecretStorageService } from './SecretStorage';
import {
  CONFIG_FILE,
  HOME_DIR,
  DEFAULT_CONFIG,
  interpolateEnvVars,
  backupConfigFile,
  readConfigFile as coreReadConfigFile,
  writeConfigFile as coreWriteConfigFile,
  ensureDir,
  fileExists,
  listBackups,
  restoreFromBackup,
  initConfigDir,
  type BackupResult,
} from '../../core/config';

// Workspace config file name
const WORKSPACE_CONFIG_FILE = '.vscode/ccr-config.json';

export class ConfigService implements IConfigService {
  private config: CCRConfig | null = null;
  private configWatchers: Set<(config: CCRConfig) => void> = new Set();
  private fileWatcher: vscode.FileSystemWatcher | null = null;
  private workspaceWatcher: vscode.FileSystemWatcher | null = null;

  // Event emitter for config changes
  private readonly _onConfigChange = new vscode.EventEmitter<CCRConfig>();
  public readonly onConfigChange = this._onConfigChange.event;

  constructor(
    private context: vscode.ExtensionContext,
    private secretStorage: SecretStorageService
  ) {}

  /**
   * Initialize the config service
   */
  async initialize(): Promise<void> {
    // Initialize config directory structure
    await initConfigDir();

    // Load initial config
    await this.getConfig();

    // Watch for file changes
    this.setupFileWatcher();
    this.setupWorkspaceWatcher();
  }

  /**
   * Get current configuration (merged: global + workspace overrides)
   */
  async getConfig(): Promise<CCRConfig> {
    if (this.config) {
      return this.config;
    }

    // Load global config
    const globalConfig = await this.loadGlobalConfig();

    // Load workspace config (if exists)
    const workspaceConfig = await this.loadWorkspaceConfig();

    // Merge configs: workspace overrides global
    this.config = this.mergeConfigs(globalConfig, workspaceConfig);

    return this.config;
  }

  /**
   * Load the global configuration file
   */
  private async loadGlobalConfig(): Promise<CCRConfig> {
    const configPath = this.getConfigPath();

    try {
      return await coreReadConfigFile({
        configPath,
        interpolate: true,
      });
    } catch (error) {
      if (
        (error as any).code === 'FileNotFound' ||
        (error as NodeJS.ErrnoException).code === 'ENOENT'
      ) {
        return { ...DEFAULT_CONFIG } as CCRConfig;
      }
      throw error;
    }
  }

  /**
   * Load workspace-specific configuration (if exists)
   */
  private async loadWorkspaceConfig(): Promise<Partial<CCRConfig> | null> {
    const workspacePath = this.getWorkspaceConfigPath();
    if (!workspacePath) {
      return null;
    }

    try {
      return await coreReadConfigFile({
        configPath: workspacePath,
        interpolate: true,
      });
    } catch {
      // Workspace config is optional, ignore errors
      return null;
    }
  }

  /**
   * Merge global and workspace configs
   * Workspace config overrides specific fields, providers are merged by name
   */
  private mergeConfigs(
    global: CCRConfig,
    workspace: Partial<CCRConfig> | null
  ): CCRConfig {
    if (!workspace) {
      return global;
    }

    const merged = { ...global };

    // Merge Router (workspace overrides)
    if (workspace.Router) {
      merged.Router = { ...global.Router, ...workspace.Router };
    }

    // Merge Providers (by name, workspace wins for same-named providers)
    if (workspace.Providers && workspace.Providers.length > 0) {
      const providerMap = new Map<string, Provider>();

      // Add global providers first
      for (const p of global.Providers || []) {
        providerMap.set(p.name, p);
      }

      // Override/add workspace providers
      for (const p of workspace.Providers) {
        providerMap.set(p.name, p);
      }

      merged.Providers = Array.from(providerMap.values());
    }

    // Override simple fields
    if (workspace.PORT !== undefined) merged.PORT = workspace.PORT;
    if (workspace.HOST !== undefined) merged.HOST = workspace.HOST;
    if (workspace.LOG !== undefined) merged.LOG = workspace.LOG;
    if (workspace.LOG_LEVEL !== undefined) merged.LOG_LEVEL = workspace.LOG_LEVEL;
    if (workspace.APIKEY !== undefined) merged.APIKEY = workspace.APIKEY;
    if (workspace.API_TIMEOUT_MS !== undefined) merged.API_TIMEOUT_MS = workspace.API_TIMEOUT_MS;

    return merged;
  }

  /**
   * Get the workspace config file path (if in a workspace)
   */
  getWorkspaceConfigPath(): string | null {
    const folders = vscode.workspace.workspaceFolders;
    if (!folders || folders.length === 0) {
      return null;
    }

    return path.join(folders[0].uri.fsPath, WORKSPACE_CONFIG_FILE);
  }

  /**
   * Check if workspace config exists
   */
  async hasWorkspaceConfig(): Promise<boolean> {
    const workspacePath = this.getWorkspaceConfigPath();
    if (!workspacePath) {
      return false;
    }
    return fileExists(workspacePath);
  }

  /**
   * Create workspace config file with current settings
   */
  async createWorkspaceConfig(config?: Partial<CCRConfig>): Promise<void> {
    const workspacePath = this.getWorkspaceConfigPath();
    if (!workspacePath) {
      throw new Error('No workspace folder open');
    }

    // Ensure .vscode directory exists
    const vscodeDir = path.dirname(workspacePath);
    await ensureDir(vscodeDir);

    // Write workspace config
    const workspaceConfig = config || {
      Router: {},
      Providers: [],
    };

    await coreWriteConfigFile(workspaceConfig as CCRConfig, {
      configPath: workspacePath,
      backup: false,
    });

    // Reload
    this.config = null;
    await this.getConfig();
    this.notifyWatchers();
  }

  /**
   * Open workspace config in editor (creates if doesn't exist)
   */
  async openWorkspaceConfigInEditor(): Promise<void> {
    const workspacePath = this.getWorkspaceConfigPath();
    if (!workspacePath) {
      vscode.window.showWarningMessage('No workspace folder open');
      return;
    }

    if (!(await this.hasWorkspaceConfig())) {
      await this.createWorkspaceConfig();
    }

    const uri = vscode.Uri.file(workspacePath);
    const document = await vscode.workspace.openTextDocument(uri);
    await vscode.window.showTextDocument(document);
  }

  /**
   * Get raw configuration without environment variable interpolation.
   * Useful for editing and saving config.
   */
  async getRawConfig(): Promise<CCRConfig> {
    const configPath = this.getConfigPath();

    try {
      return await coreReadConfigFile({
        configPath,
        interpolate: false,
      });
    } catch (error) {
      if (
        (error as any).code === 'FileNotFound' ||
        (error as NodeJS.ErrnoException).code === 'ENOENT'
      ) {
        return { ...DEFAULT_CONFIG } as CCRConfig;
      }
      throw error;
    }
  }

  /**
   * Update configuration
   */
  async updateConfig(config: Partial<CCRConfig>): Promise<void> {
    // Get the raw config (without interpolation) for merging
    const currentRawConfig = await this.getRawConfig();
    const updatedConfig = { ...currentRawConfig, ...config };

    await this.writeConfig(updatedConfig);

    // Reload with interpolation for in-memory cache
    this.config = interpolateEnvVars(updatedConfig);
    this.notifyWatchers();
  }

  /**
   * Reset to default configuration
   */
  async resetConfig(): Promise<void> {
    const defaultConfig = { ...DEFAULT_CONFIG } as CCRConfig;
    await this.writeConfig(defaultConfig);

    this.config = { ...defaultConfig };
    this.notifyWatchers();
  }

  /**
   * Validate configuration
   */
  validateConfig(config: CCRConfig): ValidationResult {
    const errors: string[] = [];
    const warnings: string[] = [];

    // Check for providers
    if (!config.Providers || config.Providers.length === 0) {
      warnings.push('No providers configured');
    }

    // Validate each provider
    for (const provider of config.Providers || []) {
      if (!provider.name) {
        errors.push('Provider missing name');
      }
      if (!provider.api_base_url) {
        errors.push(`Provider "${provider.name}" missing api_base_url`);
      }
      if (!provider.models || provider.models.length === 0) {
        warnings.push(`Provider "${provider.name}" has no models configured`);
      }
    }

    // Validate router references
    const validModels = new Set<string>();
    for (const provider of config.Providers || []) {
      for (const model of provider.models || []) {
        validModels.add(`${provider.name},${model}`);
      }
    }

    const routerFields: (keyof RouterConfig)[] = [
      'default',
      'background',
      'think',
      'longContext',
      'webSearch',
      'image',
    ];

    for (const field of routerFields) {
      const value = config.Router?.[field];
      if (value && typeof value === 'string' && !validModels.has(value)) {
        warnings.push(`Router.${field} references unknown model: ${value}`);
      }
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings,
    };
  }

  /**
   * Watch for configuration changes
   */
  watchConfig(callback: (config: CCRConfig) => void): vscode.Disposable {
    this.configWatchers.add(callback);

    return new vscode.Disposable(() => {
      this.configWatchers.delete(callback);
    });
  }

  /**
   * Add a new provider
   */
  async addProvider(provider: Provider): Promise<void> {
    const config = await this.getRawConfig();
    const providers = [...(config.Providers || [])];

    // Check for duplicate name
    if (providers.some((p) => p.name === provider.name)) {
      throw new Error(`Provider "${provider.name}" already exists`);
    }

    providers.push(provider);
    await this.updateConfig({ Providers: providers });
  }

  /**
   * Update an existing provider
   */
  async updateProvider(name: string, provider: Provider): Promise<void> {
    const config = await this.getRawConfig();
    const providers = [...(config.Providers || [])];
    const index = providers.findIndex((p) => p.name === name);

    if (index === -1) {
      throw new Error(`Provider "${name}" not found`);
    }

    providers[index] = provider;
    await this.updateConfig({ Providers: providers });
  }

  /**
   * Remove a provider
   */
  async removeProvider(name: string): Promise<void> {
    const config = await this.getRawConfig();
    const providers = (config.Providers || []).filter((p) => p.name !== name);
    await this.updateConfig({ Providers: providers });
  }

  /**
   * Update router configuration
   */
  async updateRouter(router: Partial<RouterConfig>): Promise<void> {
    const config = await this.getRawConfig();
    const updatedRouter = { ...config.Router, ...router };
    await this.updateConfig({ Router: updatedRouter });
  }

  /**
   * Create a backup of the current configuration
   */
  async createBackup(): Promise<BackupResult> {
    const configPath = this.getConfigPath();
    return backupConfigFile(configPath);
  }

  /**
   * List all available backups
   */
  async listBackups(): Promise<string[]> {
    const configPath = this.getConfigPath();
    return listBackups(configPath);
  }

  /**
   * Restore configuration from a backup
   */
  async restoreFromBackup(backupPath: string): Promise<void> {
    const configPath = this.getConfigPath();
    await restoreFromBackup(backupPath, configPath);

    // Reload config
    this.config = null;
    await this.getConfig();
    this.notifyWatchers();
  }

  /**
   * Get configuration file path
   */
  getConfigPath(): string {
    const customPath = vscode.workspace
      .getConfiguration('ccr')
      .get<string>('configPath');

    if (customPath && customPath.trim().length > 0) {
      return customPath;
    }

    return CONFIG_FILE;
  }

  /**
   * Get the configuration directory path
   */
  getConfigDir(): string {
    return path.dirname(this.getConfigPath());
  }

  /**
   * Check if configuration file exists
   */
  async configExists(): Promise<boolean> {
    return fileExists(this.getConfigPath());
  }

  /**
   * Open configuration file in editor
   */
  async openInEditor(): Promise<void> {
    const configPath = this.getConfigPath();

    // Ensure file exists
    if (!(await this.configExists())) {
      // Create default config
      await this.writeConfig({ ...DEFAULT_CONFIG } as CCRConfig);
    }

    const uri = vscode.Uri.file(configPath);
    const document = await vscode.workspace.openTextDocument(uri);
    await vscode.window.showTextDocument(document);
  }

  /**
   * Write configuration to file with backup
   */
  private async writeConfig(config: CCRConfig): Promise<void> {
    const configPath = this.getConfigPath();
    await coreWriteConfigFile(config, {
      configPath,
      backup: true,
    });
  }

  /**
   * Setup file watcher for config changes
   */
  private setupFileWatcher(): void {
    const configPath = this.getConfigPath();
    const pattern = new vscode.RelativePattern(
      path.dirname(configPath),
      path.basename(configPath)
    );

    this.fileWatcher = vscode.workspace.createFileSystemWatcher(pattern);

    this.fileWatcher.onDidChange(async () => {
      // Reload config
      this.config = null;
      await this.getConfig();
      this.notifyWatchers();
    });

    this.fileWatcher.onDidCreate(async () => {
      // Reload config
      this.config = null;
      await this.getConfig();
      this.notifyWatchers();
    });

    this.fileWatcher.onDidDelete(() => {
      // Reset to default
      this.config = { ...DEFAULT_CONFIG } as CCRConfig;
      this.notifyWatchers();
    });

    this.context.subscriptions.push(this.fileWatcher);
  }

  /**
   * Notify all watchers of config changes
   */
  private notifyWatchers(): void {
    if (this.config) {
      // Legacy callback watchers
      for (const watcher of this.configWatchers) {
        watcher(this.config);
      }

      // Event emitter
      this._onConfigChange.fire(this.config);
    }
  }

  /**
   * Setup watcher for workspace config file
   */
  private setupWorkspaceWatcher(): void {
    const folders = vscode.workspace.workspaceFolders;
    if (!folders || folders.length === 0) {
      return;
    }

    const pattern = new vscode.RelativePattern(
      folders[0],
      WORKSPACE_CONFIG_FILE
    );

    this.workspaceWatcher = vscode.workspace.createFileSystemWatcher(pattern);

    const reloadConfig = async () => {
      this.config = null;
      await this.getConfig();
      this.notifyWatchers();
    };

    this.workspaceWatcher.onDidChange(reloadConfig);
    this.workspaceWatcher.onDidCreate(reloadConfig);
    this.workspaceWatcher.onDidDelete(reloadConfig);

    this.context.subscriptions.push(this.workspaceWatcher);
  }

  /**
   * Dispose resources
   */
  dispose(): void {
    this.fileWatcher?.dispose();
    this.workspaceWatcher?.dispose();
    this._onConfigChange.dispose();
    this.configWatchers.clear();
  }
}
