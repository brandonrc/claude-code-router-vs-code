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

export class ConfigService implements IConfigService {
  private config: CCRConfig | null = null;
  private configWatchers: Set<(config: CCRConfig) => void> = new Set();
  private fileWatcher: vscode.FileSystemWatcher | null = null;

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
  }

  /**
   * Get current configuration
   */
  async getConfig(): Promise<CCRConfig> {
    if (this.config) {
      return this.config;
    }

    const configPath = this.getConfigPath();

    try {
      // Use the core config reader with env var interpolation
      this.config = await coreReadConfigFile({
        configPath,
        interpolate: true,
      });

      return this.config;
    } catch (error) {
      // If file doesn't exist, return default config
      if (
        (error as any).code === 'FileNotFound' ||
        (error as NodeJS.ErrnoException).code === 'ENOENT'
      ) {
        this.config = { ...DEFAULT_CONFIG } as CCRConfig;
        return this.config;
      }
      throw error;
    }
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
      for (const watcher of this.configWatchers) {
        watcher(this.config);
      }
    }
  }

  /**
   * Dispose resources
   */
  dispose(): void {
    this.fileWatcher?.dispose();
    this.configWatchers.clear();
  }
}
