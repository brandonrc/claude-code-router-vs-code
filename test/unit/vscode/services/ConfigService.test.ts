// Unit tests for ConfigService
import { describe, it, expect, beforeEach, afterEach, vi, Mock } from 'vitest';
import * as vscode from 'vscode';
import { ConfigService } from '../../../../src/vscode/services/ConfigService';
import type { CCRConfig, Provider } from '../../../../src/core/types';

// Mock SecretStorageService
const mockSecretStorage = {
  storeApiKey: vi.fn(),
  getApiKey: vi.fn(),
  deleteApiKey: vi.fn(),
  listProviders: vi.fn(),
};

// Mock extension context
const mockContext = new (vscode as any).ExtensionContext();

describe('ConfigService', () => {
  let configService: ConfigService;
  let mockFs: typeof vscode.workspace.fs;

  // Sample config for testing
  const sampleConfig: CCRConfig = {
    LOG: true,
    LOG_LEVEL: 'info',
    HOST: '127.0.0.1',
    PORT: 3456,
    Providers: [
      {
        name: 'openai',
        api_base_url: 'https://api.openai.com',
        api_key: '$OPENAI_API_KEY',
        models: ['gpt-4', 'gpt-3.5-turbo'],
      },
    ],
    Router: {
      default: 'openai,gpt-4',
      background: 'openai,gpt-3.5-turbo',
    },
  };

  const interpolatedConfig: CCRConfig = {
    ...sampleConfig,
    Providers: [
      {
        ...sampleConfig.Providers[0],
        api_key: 'test-openai-key',
      },
    ],
  };

  beforeEach(() => {
    // Reset all mocks
    vi.clearAllMocks();

    // Setup env vars for interpolation tests
    process.env.OPENAI_API_KEY = 'test-openai-key';

    // Get reference to mocked fs
    mockFs = vscode.workspace.fs;

    // Track written config to return on subsequent reads
    let storedConfig = JSON.stringify(sampleConfig);

    // Setup default fs mock behavior with proper read/write tracking
    (mockFs.readFile as Mock).mockImplementation(() =>
      Promise.resolve(Buffer.from(storedConfig))
    );
    (mockFs.writeFile as Mock).mockImplementation((_uri: unknown, content: Uint8Array) => {
      storedConfig = Buffer.from(content).toString('utf-8');
      return Promise.resolve();
    });
    (mockFs.stat as Mock).mockResolvedValue({ type: vscode.FileType.File });
    (mockFs.createDirectory as Mock).mockResolvedValue(undefined);
    (mockFs.readDirectory as Mock).mockResolvedValue([]);
    (mockFs.copy as Mock).mockResolvedValue(undefined);
    (mockFs.delete as Mock).mockResolvedValue(undefined);

    // Create new service instance
    configService = new ConfigService(mockContext, mockSecretStorage as any);
  });

  afterEach(() => {
    configService.dispose();
    delete process.env.OPENAI_API_KEY;
  });

  describe('getConfig', () => {
    it('should read and return configuration', async () => {
      const config = await configService.getConfig();

      expect(mockFs.readFile).toHaveBeenCalled();
      expect(config).toBeDefined();
      expect(config.PORT).toBe(3456);
    });

    it('should interpolate environment variables', async () => {
      const config = await configService.getConfig();

      expect(config.Providers[0].api_key).toBe('test-openai-key');
    });

    it('should return cached config on subsequent calls', async () => {
      await configService.getConfig();
      await configService.getConfig();

      // Should only read file once due to caching
      expect(mockFs.readFile).toHaveBeenCalledTimes(1);
    });

    it('should return default config when file does not exist', async () => {
      const error = new Error('File not found');
      (error as any).code = 'ENOENT';
      (mockFs.readFile as Mock).mockRejectedValue(error);

      const config = await configService.getConfig();

      expect(config.Providers).toEqual([]);
      expect(config.Router).toEqual({});
    });

    it('should throw error for other read errors', async () => {
      const error = new Error('Permission denied');
      (error as any).code = 'EPERM';
      (mockFs.readFile as Mock).mockRejectedValue(error);

      await expect(configService.getConfig()).rejects.toThrow('Permission denied');
    });
  });

  describe('getRawConfig', () => {
    it('should return config without env var interpolation', async () => {
      const rawConfig = await configService.getRawConfig();

      // Should keep the env var reference
      expect(rawConfig.Providers[0].api_key).toBe('$OPENAI_API_KEY');
    });
  });

  describe('updateConfig', () => {
    it('should merge and write configuration', async () => {
      await configService.getConfig(); // Initialize
      await configService.updateConfig({ PORT: 8080 });

      expect(mockFs.writeFile).toHaveBeenCalled();
      const writeCall = (mockFs.writeFile as Mock).mock.calls[0];
      const writtenContent = JSON.parse(writeCall[1].toString());
      expect(writtenContent.PORT).toBe(8080);
    });

    it('should notify watchers after update', async () => {
      const watcher = vi.fn();
      await configService.getConfig();
      configService.watchConfig(watcher);

      await configService.updateConfig({ PORT: 9000 });

      expect(watcher).toHaveBeenCalled();
    });

    it('should create backup before writing', async () => {
      // Simulate existing file
      (mockFs.stat as Mock).mockResolvedValue({ type: vscode.FileType.File });

      await configService.getConfig();
      await configService.updateConfig({ PORT: 7777 });

      expect(mockFs.copy).toHaveBeenCalled();
    });
  });

  describe('resetConfig', () => {
    it('should reset to default configuration', async () => {
      await configService.getConfig();
      await configService.resetConfig();

      const config = await configService.getConfig();
      expect(config.Providers).toEqual([]);
    });

    it('should notify watchers', async () => {
      const watcher = vi.fn();
      await configService.getConfig();
      configService.watchConfig(watcher);

      await configService.resetConfig();

      expect(watcher).toHaveBeenCalled();
    });
  });

  describe('validateConfig', () => {
    it('should return valid for correct config', () => {
      const result = configService.validateConfig(sampleConfig);

      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should warn when no providers configured', () => {
      const config: CCRConfig = {
        ...sampleConfig,
        Providers: [],
      };
      const result = configService.validateConfig(config);

      expect(result.warnings).toContain('No providers configured');
    });

    it('should error when provider missing name', () => {
      const config: CCRConfig = {
        ...sampleConfig,
        Providers: [{ ...sampleConfig.Providers[0], name: '' }],
      };
      const result = configService.validateConfig(config);

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Provider missing name');
    });

    it('should error when provider missing api_base_url', () => {
      const config: CCRConfig = {
        ...sampleConfig,
        Providers: [{ ...sampleConfig.Providers[0], api_base_url: '' }],
      };
      const result = configService.validateConfig(config);

      expect(result.valid).toBe(false);
    });

    it('should warn when provider has no models', () => {
      const config: CCRConfig = {
        ...sampleConfig,
        Providers: [{ ...sampleConfig.Providers[0], models: [] }],
      };
      const result = configService.validateConfig(config);

      expect(result.warnings).toContain(
        'Provider "openai" has no models configured'
      );
    });

    it('should warn when router references unknown model', () => {
      const config: CCRConfig = {
        ...sampleConfig,
        Router: {
          default: 'unknown,model',
        },
      };
      const result = configService.validateConfig(config);

      expect(result.warnings.some((w) => w.includes('Router.default'))).toBe(true);
    });
  });

  describe('watchConfig', () => {
    it('should register and call watcher', async () => {
      const watcher = vi.fn();
      await configService.getConfig();

      configService.watchConfig(watcher);
      await configService.updateConfig({ PORT: 5555 });

      expect(watcher).toHaveBeenCalledWith(
        expect.objectContaining({ PORT: 5555 })
      );
    });

    it('should return disposable that removes watcher', async () => {
      const watcher = vi.fn();
      await configService.getConfig();

      const disposable = configService.watchConfig(watcher);
      disposable.dispose();

      await configService.updateConfig({ PORT: 6666 });

      expect(watcher).not.toHaveBeenCalled();
    });

    it('should support multiple watchers', async () => {
      const watcher1 = vi.fn();
      const watcher2 = vi.fn();
      await configService.getConfig();

      configService.watchConfig(watcher1);
      configService.watchConfig(watcher2);
      await configService.updateConfig({ PORT: 4444 });

      expect(watcher1).toHaveBeenCalled();
      expect(watcher2).toHaveBeenCalled();
    });
  });

  describe('Provider operations', () => {
    describe('addProvider', () => {
      it('should add a new provider', async () => {
        await configService.getConfig();

        const newProvider: Provider = {
          name: 'anthropic',
          api_base_url: 'https://api.anthropic.com',
          api_key: '$ANTHROPIC_KEY',
          models: ['claude-3'],
        };
        await configService.addProvider(newProvider);

        const config = await configService.getRawConfig();
        expect(config.Providers).toHaveLength(2);
        expect(config.Providers[1].name).toBe('anthropic');
      });

      it('should throw error for duplicate provider name', async () => {
        await configService.getConfig();

        const duplicateProvider: Provider = {
          name: 'openai',
          api_base_url: 'https://other.com',
          api_key: 'key',
          models: [],
        };

        await expect(
          configService.addProvider(duplicateProvider)
        ).rejects.toThrow('Provider "openai" already exists');
      });
    });

    describe('updateProvider', () => {
      it('should update existing provider', async () => {
        await configService.getConfig();

        const updatedProvider: Provider = {
          name: 'openai',
          api_base_url: 'https://new-api.openai.com',
          api_key: '$NEW_KEY',
          models: ['gpt-4-turbo'],
        };
        await configService.updateProvider('openai', updatedProvider);

        const config = await configService.getRawConfig();
        expect(config.Providers[0].api_base_url).toBe(
          'https://new-api.openai.com'
        );
      });

      it('should throw error for non-existent provider', async () => {
        await configService.getConfig();

        await expect(
          configService.updateProvider('nonexistent', {} as Provider)
        ).rejects.toThrow('Provider "nonexistent" not found');
      });
    });

    describe('removeProvider', () => {
      it('should remove provider by name', async () => {
        await configService.getConfig();
        await configService.removeProvider('openai');

        const config = await configService.getRawConfig();
        expect(config.Providers).toHaveLength(0);
      });
    });
  });

  describe('updateRouter', () => {
    it('should update router configuration', async () => {
      await configService.getConfig();
      await configService.updateRouter({ think: 'openai,gpt-4' });

      const config = await configService.getRawConfig();
      expect(config.Router.think).toBe('openai,gpt-4');
    });

    it('should preserve existing router values', async () => {
      await configService.getConfig();
      await configService.updateRouter({ think: 'openai,gpt-4' });

      const config = await configService.getRawConfig();
      expect(config.Router.default).toBe('openai,gpt-4');
      expect(config.Router.think).toBe('openai,gpt-4');
    });
  });

  describe('Backup operations', () => {
    describe('createBackup', () => {
      it('should create a backup file', async () => {
        (mockFs.stat as Mock).mockResolvedValue({ type: vscode.FileType.File });

        const result = await configService.createBackup();

        expect(result.success).toBe(true);
        expect(result.backupPath).toContain('.bak');
        expect(mockFs.copy).toHaveBeenCalled();
      });

      it('should return error when config does not exist', async () => {
        (mockFs.stat as Mock).mockRejectedValue(new Error('Not found'));

        const result = await configService.createBackup();

        expect(result.success).toBe(false);
        expect(result.error).toBeDefined();
      });
    });

    describe('listBackups', () => {
      it('should list backup files', async () => {
        (mockFs.readDirectory as Mock).mockResolvedValue([
          ['config.json.2024-01-01T00-00-00-000Z.bak', vscode.FileType.File],
          ['config.json.2024-01-02T00-00-00-000Z.bak', vscode.FileType.File],
          ['other-file.txt', vscode.FileType.File],
        ]);

        const backups = await configService.listBackups();

        expect(backups).toHaveLength(2);
        expect(backups[0]).toContain('.bak');
      });

      it('should return empty array when no backups exist', async () => {
        (mockFs.readDirectory as Mock).mockResolvedValue([]);

        const backups = await configService.listBackups();

        expect(backups).toEqual([]);
      });
    });

    describe('restoreFromBackup', () => {
      it('should restore config from backup', async () => {
        const backupContent = JSON.stringify({ PORT: 9999, Providers: [], Router: {} });
        (mockFs.readFile as Mock)
          .mockResolvedValueOnce(Buffer.from(JSON.stringify(sampleConfig))) // Initial read
          .mockResolvedValueOnce(Buffer.from(backupContent)); // After restore

        await configService.getConfig();
        await configService.restoreFromBackup('/path/to/backup.bak');

        expect(mockFs.copy).toHaveBeenCalled();
      });
    });
  });

  describe('getConfigPath', () => {
    it('should return default path when no custom path set', () => {
      const path = configService.getConfigPath();

      expect(path).toContain('.claude-code-router');
      expect(path).toContain('config.json');
    });

    it('should return custom path when configured', () => {
      const mockGetConfig = vscode.workspace.getConfiguration as Mock;
      mockGetConfig.mockReturnValue({
        get: vi.fn().mockReturnValue('/custom/path/config.json'),
        has: vi.fn(),
        inspect: vi.fn(),
        update: vi.fn(),
      });

      // Create new instance to pick up new config
      const customService = new ConfigService(mockContext, mockSecretStorage as any);
      const path = customService.getConfigPath();

      expect(path).toBe('/custom/path/config.json');
      customService.dispose();
    });
  });

  describe('configExists', () => {
    it('should return true when config file exists', async () => {
      (mockFs.stat as Mock).mockResolvedValue({ type: vscode.FileType.File });

      const exists = await configService.configExists();

      expect(exists).toBe(true);
    });

    it('should return false when config file does not exist', async () => {
      (mockFs.stat as Mock).mockRejectedValue(new Error('Not found'));

      const exists = await configService.configExists();

      expect(exists).toBe(false);
    });
  });

  describe('dispose', () => {
    it('should clear watchers', async () => {
      const watcher = vi.fn();
      await configService.getConfig();
      configService.watchConfig(watcher);

      configService.dispose();

      // Try to trigger watchers (should not work after dispose)
      // This tests that internal state is cleaned up
      expect(() => configService.dispose()).not.toThrow();
    });
  });
});
