// ClaudeCodeConfigService Tests
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { ClaudeCodeConfigService } from '../../../../src/vscode/services/ClaudeCodeConfigService';

// Mock fs module
vi.mock('fs');
vi.mock('os');
vi.mock('vscode', () => ({
  window: {
    showInformationMessage: vi.fn(),
    showErrorMessage: vi.fn(),
  },
}));

describe('ClaudeCodeConfigService', () => {
  const mockWorkspacePath = '/test/workspace';
  const mockHomedir = '/home/testuser';

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(os.homedir).mockReturnValue(mockHomedir);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('configureProxy', () => {
    it('should create settings file with proxy config for local scope', async () => {
      vi.mocked(fs.existsSync).mockReturnValue(false);
      vi.mocked(fs.mkdirSync).mockReturnValue(undefined);
      vi.mocked(fs.writeFileSync).mockReturnValue(undefined);
      vi.mocked(fs.readFileSync).mockReturnValue('');

      const result = await ClaudeCodeConfigService.configureProxy(
        'http://127.0.0.1:3456',
        'local',
        mockWorkspacePath
      );

      expect(result.success).toBe(true);
      expect(result.scope).toBe('local');
      expect(result.settingsPath).toBe(
        path.join(mockWorkspacePath, '.claude', 'settings.local.json')
      );

      // Verify writeFileSync was called with correct proxy config
      expect(fs.writeFileSync).toHaveBeenCalled();
      const writeCall = vi.mocked(fs.writeFileSync).mock.calls[0];
      const writtenContent = JSON.parse(writeCall[1] as string);
      expect(writtenContent.env.HTTPS_PROXY).toBe('http://127.0.0.1:3456');
      expect(writtenContent.env.HTTP_PROXY).toBe('http://127.0.0.1:3456');
      expect(writtenContent.env.NO_PROXY).toBe('localhost,127.0.0.1');
    });

    it('should create settings file for project scope', async () => {
      vi.mocked(fs.existsSync).mockReturnValue(false);
      vi.mocked(fs.mkdirSync).mockReturnValue(undefined);
      vi.mocked(fs.writeFileSync).mockReturnValue(undefined);

      const result = await ClaudeCodeConfigService.configureProxy(
        'http://127.0.0.1:3456',
        'project',
        mockWorkspacePath
      );

      expect(result.success).toBe(true);
      expect(result.scope).toBe('project');
      expect(result.settingsPath).toBe(
        path.join(mockWorkspacePath, '.claude', 'settings.json')
      );
    });

    it('should create settings file for user scope', async () => {
      vi.mocked(fs.existsSync).mockReturnValue(false);
      vi.mocked(fs.mkdirSync).mockReturnValue(undefined);
      vi.mocked(fs.writeFileSync).mockReturnValue(undefined);

      const result = await ClaudeCodeConfigService.configureProxy(
        'http://127.0.0.1:3456',
        'user'
      );

      expect(result.success).toBe(true);
      expect(result.scope).toBe('user');
      expect(result.settingsPath).toBe(
        path.join(mockHomedir, '.claude', 'settings.json')
      );
    });

    it('should merge with existing settings', async () => {
      const existingSettings = {
        env: { EXISTING_VAR: 'value' },
        someOtherSetting: true,
      };

      vi.mocked(fs.existsSync).mockReturnValue(true);
      vi.mocked(fs.readFileSync).mockReturnValue(JSON.stringify(existingSettings));
      vi.mocked(fs.mkdirSync).mockReturnValue(undefined);
      vi.mocked(fs.writeFileSync).mockReturnValue(undefined);

      await ClaudeCodeConfigService.configureProxy(
        'http://127.0.0.1:3456',
        'local',
        mockWorkspacePath
      );

      const writeCall = vi.mocked(fs.writeFileSync).mock.calls[0];
      const writtenContent = JSON.parse(writeCall[1] as string);

      // Should preserve existing settings
      expect(writtenContent.env.EXISTING_VAR).toBe('value');
      expect(writtenContent.someOtherSetting).toBe(true);
      // And add proxy config
      expect(writtenContent.env.HTTPS_PROXY).toBe('http://127.0.0.1:3456');
    });

    it('should add settings.local.json to gitignore for local scope', async () => {
      vi.mocked(fs.existsSync).mockImplementation((p) => {
        if (p === path.join(mockWorkspacePath, '.gitignore')) return true;
        return false;
      });
      vi.mocked(fs.readFileSync).mockImplementation((p) => {
        if (p === path.join(mockWorkspacePath, '.gitignore')) return 'node_modules\n';
        return '';
      });
      vi.mocked(fs.mkdirSync).mockReturnValue(undefined);
      vi.mocked(fs.writeFileSync).mockReturnValue(undefined);
      vi.mocked(fs.appendFileSync).mockReturnValue(undefined);

      await ClaudeCodeConfigService.configureProxy(
        'http://127.0.0.1:3456',
        'local',
        mockWorkspacePath
      );

      expect(fs.appendFileSync).toHaveBeenCalledWith(
        path.join(mockWorkspacePath, '.gitignore'),
        '.claude/settings.local.json\n'
      );
    });

    it('should not duplicate gitignore entry', async () => {
      vi.mocked(fs.existsSync).mockImplementation((p) => {
        if (p === path.join(mockWorkspacePath, '.gitignore')) return true;
        return false;
      });
      vi.mocked(fs.readFileSync).mockImplementation((p) => {
        if (p === path.join(mockWorkspacePath, '.gitignore')) {
          return 'node_modules\n.claude/settings.local.json\n';
        }
        return '';
      });
      vi.mocked(fs.mkdirSync).mockReturnValue(undefined);
      vi.mocked(fs.writeFileSync).mockReturnValue(undefined);

      await ClaudeCodeConfigService.configureProxy(
        'http://127.0.0.1:3456',
        'local',
        mockWorkspacePath
      );

      expect(fs.appendFileSync).not.toHaveBeenCalled();
    });

    it('should return failure on error', async () => {
      vi.mocked(fs.existsSync).mockReturnValue(false);
      vi.mocked(fs.mkdirSync).mockImplementation(() => {
        throw new Error('Permission denied');
      });

      const result = await ClaudeCodeConfigService.configureProxy(
        'http://127.0.0.1:3456',
        'local',
        mockWorkspacePath
      );

      expect(result.success).toBe(false);
      expect(result.message).toContain('Permission denied');
    });
  });

  describe('removeProxyConfig', () => {
    it('should remove proxy settings from file', async () => {
      const existingSettings = {
        env: {
          HTTPS_PROXY: 'http://127.0.0.1:3456',
          HTTP_PROXY: 'http://127.0.0.1:3456',
          NO_PROXY: 'localhost',
          OTHER_VAR: 'keep-this',
        },
        otherSetting: true,
      };

      vi.mocked(fs.existsSync).mockReturnValue(true);
      vi.mocked(fs.readFileSync).mockReturnValue(JSON.stringify(existingSettings));
      vi.mocked(fs.writeFileSync).mockReturnValue(undefined);

      const result = await ClaudeCodeConfigService.removeProxyConfig(
        'local',
        mockWorkspacePath
      );

      expect(result.success).toBe(true);

      const writeCall = vi.mocked(fs.writeFileSync).mock.calls[0];
      const writtenContent = JSON.parse(writeCall[1] as string);

      expect(writtenContent.env.HTTPS_PROXY).toBeUndefined();
      expect(writtenContent.env.HTTP_PROXY).toBeUndefined();
      expect(writtenContent.env.NO_PROXY).toBeUndefined();
      expect(writtenContent.env.OTHER_VAR).toBe('keep-this');
      expect(writtenContent.otherSetting).toBe(true);
    });

    it('should delete empty settings file', async () => {
      const existingSettings = {
        env: {
          HTTPS_PROXY: 'http://127.0.0.1:3456',
          HTTP_PROXY: 'http://127.0.0.1:3456',
          NO_PROXY: 'localhost',
        },
      };

      vi.mocked(fs.existsSync).mockReturnValue(true);
      vi.mocked(fs.readFileSync).mockReturnValue(JSON.stringify(existingSettings));
      vi.mocked(fs.unlinkSync).mockReturnValue(undefined);

      const result = await ClaudeCodeConfigService.removeProxyConfig(
        'local',
        mockWorkspacePath
      );

      expect(result.success).toBe(true);
      expect(fs.unlinkSync).toHaveBeenCalled();
    });

    it('should succeed when file does not exist', async () => {
      vi.mocked(fs.existsSync).mockReturnValue(false);

      const result = await ClaudeCodeConfigService.removeProxyConfig(
        'local',
        mockWorkspacePath
      );

      expect(result.success).toBe(true);
      expect(result.message).toContain('No settings file');
    });
  });

  describe('isConfiguredForProxy', () => {
    it('should return configured=true when proxy matches', () => {
      const settings = {
        env: { HTTPS_PROXY: 'http://127.0.0.1:3456' },
      };

      vi.mocked(fs.existsSync).mockReturnValue(true);
      vi.mocked(fs.readFileSync).mockReturnValue(JSON.stringify(settings));

      const result = ClaudeCodeConfigService.isConfiguredForProxy(
        'http://127.0.0.1:3456',
        mockWorkspacePath
      );

      expect(result.configured).toBe(true);
      expect(result.currentUrl).toBe('http://127.0.0.1:3456');
    });

    it('should return configured=false when proxy does not match', () => {
      const settings = {
        env: { HTTPS_PROXY: 'http://127.0.0.1:9999' },
      };

      vi.mocked(fs.existsSync).mockReturnValue(true);
      vi.mocked(fs.readFileSync).mockReturnValue(JSON.stringify(settings));

      const result = ClaudeCodeConfigService.isConfiguredForProxy(
        'http://127.0.0.1:3456',
        mockWorkspacePath
      );

      expect(result.configured).toBe(false);
      expect(result.currentUrl).toBe('http://127.0.0.1:9999');
    });

    it('should return configured=false when no proxy is set', () => {
      vi.mocked(fs.existsSync).mockReturnValue(false);

      const result = ClaudeCodeConfigService.isConfiguredForProxy(
        'http://127.0.0.1:3456',
        mockWorkspacePath
      );

      expect(result.configured).toBe(false);
      expect(result.currentUrl).toBeNull();
    });

    it('should check scopes in correct precedence order', () => {
      // Local scope should take precedence
      vi.mocked(fs.existsSync).mockImplementation((p) => {
        const pathStr = p.toString();
        return pathStr.includes('settings.local.json') || pathStr.includes('settings.json');
      });

      vi.mocked(fs.readFileSync).mockImplementation((p) => {
        const pathStr = p.toString();
        if (pathStr.includes('settings.local.json')) {
          return JSON.stringify({ env: { HTTPS_PROXY: 'http://local:1111' } });
        }
        if (pathStr.includes('settings.json')) {
          return JSON.stringify({ env: { HTTPS_PROXY: 'http://project:2222' } });
        }
        return '';
      });

      const result = ClaudeCodeConfigService.isConfiguredForProxy(
        'http://local:1111',
        mockWorkspacePath
      );

      expect(result.configured).toBe(true);
      expect(result.scope).toBe('local');
      expect(result.currentUrl).toBe('http://local:1111');
    });
  });

  describe('getExistingSettingsPaths', () => {
    it('should return all existing settings paths', () => {
      vi.mocked(fs.existsSync).mockImplementation((p) => {
        const pathStr = p.toString();
        return (
          pathStr.includes('settings.local.json') ||
          pathStr.includes(path.join(mockHomedir, '.claude', 'settings.json'))
        );
      });

      const result = ClaudeCodeConfigService.getExistingSettingsPaths(mockWorkspacePath);

      expect(result).toHaveLength(2);
      expect(result.some((r) => r.scope === 'local')).toBe(true);
      expect(result.some((r) => r.scope === 'user')).toBe(true);
    });

    it('should return empty array when no settings files exist', () => {
      vi.mocked(fs.existsSync).mockReturnValue(false);

      const result = ClaudeCodeConfigService.getExistingSettingsPaths(mockWorkspacePath);

      expect(result).toHaveLength(0);
    });
  });
});
