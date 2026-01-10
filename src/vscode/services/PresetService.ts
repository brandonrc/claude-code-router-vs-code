// Preset Service
import * as vscode from 'vscode';
import * as path from 'path';
import * as os from 'os';
import AdmZip from 'adm-zip';
import type {
  CCRConfig,
  ExportOptions,
  ExportResult,
  IPresetService,
  PresetFile,
  PresetInfo,
  PresetSource,
  UserInputValues,
  ValidationResult,
} from '../../core/types';
import type { ConfigService } from './ConfigService';

// Default presets directory
const PRESETS_DIR = path.join(os.homedir(), '.claude-code-router', 'presets');

export class PresetService implements IPresetService {
  constructor(
    private context: vscode.ExtensionContext,
    private configService: ConfigService
  ) {}

  /**
   * List all installed presets
   */
  async listPresets(): Promise<PresetInfo[]> {
    const presets: PresetInfo[] = [];

    try {
      const presetsUri = vscode.Uri.file(PRESETS_DIR);
      const entries = await vscode.workspace.fs.readDirectory(presetsUri);

      for (const [name, type] of entries) {
        if (type === vscode.FileType.Directory) {
          try {
            const preset = await this.loadPreset(name);
            presets.push({
              name,
              metadata: preset.metadata,
              path: path.join(PRESETS_DIR, name),
            });
          } catch {
            // Skip invalid presets
          }
        }
      }
    } catch {
      // Directory may not exist
    }

    return presets;
  }

  /**
   * Load a preset by name
   */
  async loadPreset(source: string): Promise<PresetFile> {
    // Determine if source is a name or path
    const presetPath = path.isAbsolute(source)
      ? source
      : path.join(PRESETS_DIR, source);

    const manifestPath = path.join(presetPath, 'manifest.json');

    try {
      const content = await vscode.workspace.fs.readFile(
        vscode.Uri.file(manifestPath)
      );
      const manifest = JSON.parse(Buffer.from(content).toString('utf-8'));

      // Convert manifest to PresetFile format
      return this.manifestToPresetFile(manifest);
    } catch (error) {
      throw new Error(`Failed to load preset from ${presetPath}: ${error}`);
    }
  }

  /**
   * Install a preset from various sources
   */
  async installPreset(source: PresetSource): Promise<void> {
    switch (source.type) {
      case 'local':
        await this.installFromLocal(source.path);
        break;

      case 'url':
        await this.installFromUrl(source.url);
        break;

      case 'github':
        await this.installFromGitHub(source.repo);
        break;

      case 'market':
        await this.installFromMarket(source.name);
        break;

      default:
        throw new Error(`Unknown preset source type`);
    }
  }

  /**
   * Apply a preset with user values
   */
  async applyPreset(
    name: string,
    values: UserInputValues,
    config: CCRConfig
  ): Promise<CCRConfig> {
    const preset = await this.loadPreset(name);

    // Merge preset config with current config
    const merged: CCRConfig = { ...config };

    // Merge providers
    if (preset.config.Providers) {
      const existingNames = new Set(merged.Providers.map((p) => p.name));
      for (const provider of preset.config.Providers) {
        // Replace placeholder values with user inputs
        const processedProvider = this.replaceTemplateVariables(provider, values);

        if (existingNames.has(processedProvider.name)) {
          // Update existing
          const index = merged.Providers.findIndex(
            (p) => p.name === processedProvider.name
          );
          merged.Providers[index] = processedProvider;
        } else {
          // Add new
          merged.Providers.push(processedProvider);
        }
      }
    }

    // Merge router
    if (preset.config.Router) {
      merged.Router = { ...merged.Router, ...preset.config.Router };
    }

    // Merge transformers
    if (preset.config.transformers) {
      merged.transformers = [
        ...(merged.transformers || []),
        ...preset.config.transformers,
      ];
    }

    return merged;
  }

  /**
   * Export current config as preset
   */
  async exportPreset(
    name: string,
    config: CCRConfig,
    options?: ExportOptions
  ): Promise<ExportResult> {
    // Validate preset name
    if (!/^[\w-]+$/.test(name)) {
      throw new Error('Preset name can only contain letters, numbers, underscores, and hyphens');
    }

    const presetPath = path.join(PRESETS_DIR, name);

    // Check if preset already exists
    try {
      await vscode.workspace.fs.stat(vscode.Uri.file(presetPath));
      throw new Error(`Preset "${name}" already exists`);
    } catch (error) {
      if ((error as any).message?.includes('already exists')) {
        throw error;
      }
      // Directory doesn't exist, which is what we want
    }

    // Sanitize sensitive fields
    const { sanitizedConfig, sanitizedCount } = this.sanitizeConfig(
      config,
      options?.includeSensitive
    );

    // Create manifest
    const manifest = {
      name,
      version: '1.0.0',
      description: options?.description || '',
      author: options?.author || '',
      keywords: options?.tags || [],
      ...sanitizedConfig,
    };

    // Create preset directory
    await vscode.workspace.fs.createDirectory(vscode.Uri.file(presetPath));

    // Write manifest
    const manifestPath = path.join(presetPath, 'manifest.json');
    await vscode.workspace.fs.writeFile(
      vscode.Uri.file(manifestPath),
      Buffer.from(JSON.stringify(manifest, null, 2), 'utf-8')
    );

    return {
      path: presetPath,
      sanitizedCount,
      metadata: {
        name,
        version: '1.0.0',
        description: options?.description,
        author: options?.author,
        keywords: options?.tags,
      },
    };
  }

  /**
   * Delete an installed preset
   */
  async deletePreset(name: string): Promise<void> {
    const presetPath = path.join(PRESETS_DIR, name);

    try {
      await vscode.workspace.fs.delete(vscode.Uri.file(presetPath), {
        recursive: true,
      });
    } catch (error) {
      throw new Error(`Failed to delete preset "${name}": ${error}`);
    }
  }

  /**
   * Check if preset is installed
   */
  async isPresetInstalled(name: string): Promise<boolean> {
    const presetPath = path.join(PRESETS_DIR, name);

    try {
      await vscode.workspace.fs.stat(vscode.Uri.file(presetPath));
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Validate preset structure
   */
  validatePreset(preset: PresetFile): ValidationResult {
    const errors: string[] = [];
    const warnings: string[] = [];

    if (!preset.config) {
      errors.push('Preset missing config section');
    }

    if (preset.schema) {
      for (const field of preset.schema) {
        if (!field.id) {
          errors.push('Schema field missing id');
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings,
    };
  }

  // Private helpers

  private async installFromLocal(sourcePath: string): Promise<void> {
    const stat = await vscode.workspace.fs.stat(vscode.Uri.file(sourcePath));

    if (stat.type === vscode.FileType.Directory) {
      // Copy directory
      const manifestPath = path.join(sourcePath, 'manifest.json');
      const content = await vscode.workspace.fs.readFile(
        vscode.Uri.file(manifestPath)
      );
      const manifest = JSON.parse(Buffer.from(content).toString('utf-8'));
      const name = manifest.name || path.basename(sourcePath);

      const destPath = path.join(PRESETS_DIR, name);
      await this.copyDirectory(sourcePath, destPath);
    } else {
      // Handle ZIP file
      await this.installFromZip(sourcePath);
    }
  }

  private async installFromUrl(url: string): Promise<void> {
    // Fetch the file
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to fetch preset: ${response.statusText}`);
    }

    const contentType = response.headers.get('content-type') || '';
    const buffer = Buffer.from(await response.arrayBuffer());

    if (contentType.includes('application/zip') || url.endsWith('.zip')) {
      // Handle ZIP
      const tempPath = path.join(os.tmpdir(), `ccr-preset-${Date.now()}.zip`);
      await vscode.workspace.fs.writeFile(vscode.Uri.file(tempPath), buffer);
      await this.installFromZip(tempPath);
      await vscode.workspace.fs.delete(vscode.Uri.file(tempPath));
    } else {
      // Assume JSON manifest
      const manifest = JSON.parse(buffer.toString('utf-8'));
      const name = manifest.name || `preset-${Date.now()}`;
      const destPath = path.join(PRESETS_DIR, name);

      await vscode.workspace.fs.createDirectory(vscode.Uri.file(destPath));
      await vscode.workspace.fs.writeFile(
        vscode.Uri.file(path.join(destPath, 'manifest.json')),
        buffer
      );
    }
  }

  private async installFromGitHub(repo: string): Promise<void> {
    // Download from GitHub releases or main branch
    const url = `https://github.com/${repo}/archive/refs/heads/main.zip`;
    await this.installFromUrl(url);
  }

  private async installFromMarket(name: string): Promise<void> {
    // TODO: Implement marketplace integration
    throw new Error('Marketplace integration not yet implemented');
  }

  private async installFromZip(zipPath: string): Promise<void> {
    const zip = new AdmZip(zipPath);
    const entries = zip.getEntries();

    // Find manifest.json to get preset name
    const manifestEntry = entries.find((e) =>
      e.entryName.endsWith('manifest.json')
    );

    if (!manifestEntry) {
      throw new Error('Invalid preset: missing manifest.json');
    }

    const manifest = JSON.parse(manifestEntry.getData().toString('utf-8'));
    const name = manifest.name || `preset-${Date.now()}`;
    const destPath = path.join(PRESETS_DIR, name);

    // Create destination directory
    await vscode.workspace.fs.createDirectory(vscode.Uri.file(destPath));

    // Extract files
    const rootPrefix = manifestEntry.entryName.replace('manifest.json', '');

    for (const entry of entries) {
      if (entry.isDirectory) continue;

      const relativePath = entry.entryName.replace(rootPrefix, '');
      if (!relativePath) continue;

      // Security: prevent path traversal
      const targetPath = path.join(destPath, relativePath);
      if (!targetPath.startsWith(destPath)) {
        throw new Error('Invalid preset: path traversal detected');
      }

      // Create parent directories
      const parentDir = path.dirname(targetPath);
      await vscode.workspace.fs.createDirectory(vscode.Uri.file(parentDir));

      // Write file
      await vscode.workspace.fs.writeFile(
        vscode.Uri.file(targetPath),
        entry.getData()
      );
    }
  }

  private async copyDirectory(src: string, dest: string): Promise<void> {
    await vscode.workspace.fs.createDirectory(vscode.Uri.file(dest));

    const entries = await vscode.workspace.fs.readDirectory(vscode.Uri.file(src));

    for (const [name, type] of entries) {
      const srcPath = path.join(src, name);
      const destPath = path.join(dest, name);

      if (type === vscode.FileType.Directory) {
        await this.copyDirectory(srcPath, destPath);
      } else {
        const content = await vscode.workspace.fs.readFile(
          vscode.Uri.file(srcPath)
        );
        await vscode.workspace.fs.writeFile(vscode.Uri.file(destPath), content);
      }
    }
  }

  private manifestToPresetFile(manifest: any): PresetFile {
    const {
      name,
      version,
      description,
      author,
      homepage,
      repository,
      license,
      keywords,
      ccrVersion,
      source,
      sourceType,
      checksum,
      schema,
      template,
      configMappings,
      userValues,
      ...config
    } = manifest;

    return {
      metadata: {
        name,
        version,
        description,
        author,
        homepage,
        repository,
        license,
        keywords,
        ccrVersion,
        source,
        sourceType,
        checksum,
      },
      config: {
        Providers: config.Providers,
        Router: config.Router,
        transformers: config.transformers,
        StatusLine: config.StatusLine,
      },
      schema,
      template,
      configMappings,
    };
  }

  private sanitizeConfig(
    config: CCRConfig,
    includeSensitive?: boolean
  ): { sanitizedConfig: any; sanitizedCount: number } {
    if (includeSensitive) {
      return { sanitizedConfig: config, sanitizedCount: 0 };
    }

    let sanitizedCount = 0;
    const sanitize = (obj: any, keyPath: string[] = []): any => {
      if (typeof obj !== 'object' || obj === null) {
        return obj;
      }

      if (Array.isArray(obj)) {
        return obj.map((item, i) => sanitize(item, [...keyPath, String(i)]));
      }

      const result: any = {};
      for (const [key, value] of Object.entries(obj)) {
        const currentPath = [...keyPath, key];

        // Check if this is a sensitive field
        const isSensitive = /api_key|apikey|secret|password|token|auth/i.test(key);

        if (isSensitive && typeof value === 'string' && value.length > 0) {
          // Don't sanitize if already a placeholder
          if (!/^\$\{?\w+\}?$/.test(value)) {
            const envVarName = this.generateEnvVarName(currentPath);
            result[key] = `\${${envVarName}}`;
            sanitizedCount++;
            continue;
          }
        }

        result[key] = sanitize(value, currentPath);
      }
      return result;
    };

    return {
      sanitizedConfig: sanitize(config),
      sanitizedCount,
    };
  }

  private generateEnvVarName(path: string[]): string {
    return path
      .filter((p) => !/^\d+$/.test(p)) // Remove array indices
      .map((p) => p.toUpperCase().replace(/[^A-Z0-9]/g, '_'))
      .join('_');
  }

  private replaceTemplateVariables(obj: any, values: UserInputValues): any {
    if (typeof obj === 'string') {
      return obj.replace(/#{(\w+)}/g, (match, key) => {
        return values[key] !== undefined ? String(values[key]) : match;
      });
    }

    if (Array.isArray(obj)) {
      return obj.map((item) => this.replaceTemplateVariables(item, values));
    }

    if (obj && typeof obj === 'object') {
      const result: any = {};
      for (const [key, value] of Object.entries(obj)) {
        result[key] = this.replaceTemplateVariables(value, values);
      }
      return result;
    }

    return obj;
  }
}
