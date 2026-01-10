/**
 * Unit tests for export module
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs/promises';
import * as path from 'path';
import * as os from 'os';
import {
  exportPreset,
  createManifest,
  getPresetsDir,
  getHomeDir,
} from '../../../../src/core/preset/export';
import type { ExportOptions, ManifestFile } from '../../../../src/core/types';

// Mock fs/promises
vi.mock('fs/promises', () => ({
  default: {
    access: vi.fn(),
    mkdir: vi.fn(),
    writeFile: vi.fn(),
  },
  access: vi.fn(),
  mkdir: vi.fn(),
  writeFile: vi.fn(),
}));

describe('export', () => {
  const testPresetsDir = '/tmp/test-presets';

  beforeEach(() => {
    vi.clearAllMocks();

    // Default: access throws ENOENT (directory doesn't exist)
    vi.mocked(fs.access).mockRejectedValue({ code: 'ENOENT' });
    vi.mocked(fs.mkdir).mockResolvedValue(undefined);
    vi.mocked(fs.writeFile).mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  describe('createManifest', () => {
    it('should create manifest with basic metadata', () => {
      const options: ExportOptions = {
        description: 'Test preset',
        author: 'Test Author',
        tags: ['test', 'demo'],
      };

      const config = {
        Providers: [
          {
            name: 'openai',
            api_key: '${OPENAI_API_KEY}',
            api_base_url: 'https://api.openai.com',
            models: ['gpt-4'],
          },
        ],
        Router: {
          default: 'openai,gpt-4',
        },
      };

      const manifest = createManifest('my-preset', {}, config, options);

      expect(manifest.name).toBe('my-preset');
      expect(manifest.version).toBe('1.0.0');
      expect(manifest.description).toBe('Test preset');
      expect(manifest.author).toBe('Test Author');
      expect(manifest.keywords).toEqual(['test', 'demo']);
      expect(manifest.Providers).toEqual(config.Providers);
      expect(manifest.Router).toEqual(config.Router);
    });

    it('should handle empty options', () => {
      const manifest = createManifest('my-preset', {}, {}, {});

      expect(manifest.name).toBe('my-preset');
      expect(manifest.version).toBe('1.0.0');
      expect(manifest.description).toBeUndefined();
      expect(manifest.author).toBeUndefined();
      expect(manifest.keywords).toBeUndefined();
    });
  });

  describe('exportPreset', () => {
    it('should create preset directory and manifest', async () => {
      const config = {
        Providers: [
          {
            name: 'openai',
            api_key: 'sk-test-key',
            api_base_url: 'https://api.openai.com',
            models: ['gpt-4'],
          },
        ],
      };

      const result = await exportPreset('test-preset', config, {}, testPresetsDir);

      expect(result.path).toBe(path.join(testPresetsDir, 'test-preset'));
      expect(result.sanitizedCount).toBe(1); // api_key sanitized
      expect(result.metadata.name).toBe('test-preset');
      expect(result.metadata.version).toBe('1.0.0');

      expect(fs.mkdir).toHaveBeenCalledWith(
        path.join(testPresetsDir, 'test-preset'),
        { recursive: true }
      );
      expect(fs.writeFile).toHaveBeenCalled();
    });

    it('should throw error for empty preset name', async () => {
      await expect(exportPreset('', {}, {}, testPresetsDir)).rejects.toThrow(
        'Preset name cannot be empty'
      );

      await expect(exportPreset('   ', {}, {}, testPresetsDir)).rejects.toThrow(
        'Preset name cannot be empty'
      );
    });

    it('should throw error for invalid preset name', async () => {
      await expect(
        exportPreset('my preset', {}, {}, testPresetsDir)
      ).rejects.toThrow('Preset name can only contain letters, numbers');

      await expect(
        exportPreset('preset/name', {}, {}, testPresetsDir)
      ).rejects.toThrow('Preset name can only contain letters, numbers');

      await expect(
        exportPreset('preset..name', {}, {}, testPresetsDir)
      ).rejects.toThrow('Preset name can only contain letters, numbers');
    });

    it('should accept valid preset names', async () => {
      await expect(
        exportPreset('my-preset', {}, {}, testPresetsDir)
      ).resolves.toBeDefined();

      await expect(
        exportPreset('my_preset', {}, {}, testPresetsDir)
      ).resolves.toBeDefined();

      await expect(
        exportPreset('myPreset123', {}, {}, testPresetsDir)
      ).resolves.toBeDefined();
    });

    it('should throw error if preset already exists', async () => {
      // Directory exists
      vi.mocked(fs.access).mockResolvedValue(undefined);

      await expect(
        exportPreset('existing-preset', {}, {}, testPresetsDir)
      ).rejects.toThrow('Preset directory already exists');
    });

    it('should include sensitive data when includeSensitive is true', async () => {
      const config = {
        api_key: 'my-secret-key',
      };

      const result = await exportPreset(
        'test-preset',
        config,
        { includeSensitive: true },
        testPresetsDir
      );

      expect(result.sanitizedCount).toBe(0);

      // Verify writeFile was called with unsanitized config
      const writeFileCall = vi.mocked(fs.writeFile).mock.calls[0];
      const writtenContent = JSON.parse(writeFileCall[1] as string);
      expect(writtenContent.api_key).toBe('my-secret-key');
    });

    it('should sanitize sensitive data by default', async () => {
      const config = {
        api_key: 'my-secret-key',
        password: 'my-password',
      };

      const result = await exportPreset('test-preset', config, {}, testPresetsDir);

      expect(result.sanitizedCount).toBe(2);

      // Verify writeFile was called with sanitized config
      const writeFileCall = vi.mocked(fs.writeFile).mock.calls[0];
      const writtenContent = JSON.parse(writeFileCall[1] as string);
      expect(writtenContent.api_key).toMatch(/^\$\{.+\}$/);
      expect(writtenContent.password).toMatch(/^\$\{.+\}$/);
    });

    it('should include export options in metadata', async () => {
      const options: ExportOptions = {
        description: 'My awesome preset',
        author: 'John Doe',
        tags: ['production', 'openai'],
      };

      const result = await exportPreset('test-preset', {}, options, testPresetsDir);

      expect(result.metadata.description).toBe('My awesome preset');
      expect(result.metadata.author).toBe('John Doe');
      expect(result.metadata.keywords).toEqual(['production', 'openai']);
    });

    it('should create presets directory if it does not exist', async () => {
      await exportPreset('test-preset', {}, {}, testPresetsDir);

      expect(fs.mkdir).toHaveBeenCalledWith(testPresetsDir, { recursive: true });
    });

    it('should write manifest.json with correct format', async () => {
      const config = {
        Providers: [
          {
            name: 'openai',
            api_key: '${OPENAI_API_KEY}',
            api_base_url: 'https://api.openai.com',
            models: ['gpt-4'],
          },
        ],
        Router: {
          default: 'openai,gpt-4',
        },
      };

      await exportPreset(
        'test-preset',
        config,
        { description: 'Test', author: 'Author' },
        testPresetsDir
      );

      const writeFileCall = vi.mocked(fs.writeFile).mock.calls[0];
      expect(writeFileCall[0]).toBe(
        path.join(testPresetsDir, 'test-preset', 'manifest.json')
      );

      const writtenContent = JSON.parse(writeFileCall[1] as string);
      expect(writtenContent.name).toBe('test-preset');
      expect(writtenContent.version).toBe('1.0.0');
      expect(writtenContent.description).toBe('Test');
      expect(writtenContent.author).toBe('Author');
      expect(writtenContent.Providers).toBeDefined();
      expect(writtenContent.Router).toBeDefined();
    });
  });

  describe('getPresetsDir', () => {
    it('should return default presets directory', () => {
      const expected = path.join(os.homedir(), '.claude-code-router', 'presets');
      expect(getPresetsDir()).toBe(expected);
    });
  });

  describe('getHomeDir', () => {
    it('should return CCR home directory', () => {
      const expected = path.join(os.homedir(), '.claude-code-router');
      expect(getHomeDir()).toBe(expected);
    });
  });
});
