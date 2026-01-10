// Claude Code Configuration Service
// Manages Claude Code settings to configure proxy usage

import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import * as vscode from 'vscode';

export interface ClaudeCodeSettings {
  env?: Record<string, string>;
  [key: string]: unknown;
}

export interface ClaudeCodeConfigResult {
  success: boolean;
  settingsPath: string;
  scope: 'user' | 'project' | 'local';
  message: string;
}

/**
 * Service to configure Claude Code to use the CCR proxy server
 *
 * Claude Code uses settings files in this precedence order (highest to lowest):
 * 1. .claude/settings.local.json (project, gitignored)
 * 2. .claude/settings.json (project, shared)
 * 3. ~/.claude/settings.json (user-level)
 *
 * We configure HTTPS_PROXY and HTTP_PROXY env vars to route traffic through the proxy.
 */
export class ClaudeCodeConfigService {
  /**
   * Configure Claude Code to use the proxy server
   * @param proxyUrl The proxy server URL (e.g., http://127.0.0.1:3456)
   * @param scope Where to write the configuration
   * @param workspacePath Path to the workspace (required for project/local scope)
   */
  static async configureProxy(
    proxyUrl: string,
    scope: 'user' | 'project' | 'local' = 'local',
    workspacePath?: string
  ): Promise<ClaudeCodeConfigResult> {
    try {
      const settingsPath = this.getSettingsPath(scope, workspacePath);

      // Ensure directory exists
      const dir = path.dirname(settingsPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      // Read existing settings or create new
      let settings: ClaudeCodeSettings = {};
      if (fs.existsSync(settingsPath)) {
        try {
          const content = fs.readFileSync(settingsPath, 'utf-8');
          settings = JSON.parse(content);
        } catch {
          // If file exists but can't be parsed, start fresh
          settings = {};
        }
      }

      // Configure proxy environment variables
      settings.env = settings.env || {};
      settings.env.HTTPS_PROXY = proxyUrl;
      settings.env.HTTP_PROXY = proxyUrl;

      // Don't proxy localhost requests (avoid circular proxying)
      settings.env.NO_PROXY = 'localhost,127.0.0.1';

      // Write settings
      fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2));

      // For local scope, ensure it's gitignored
      if (scope === 'local' && workspacePath) {
        await this.ensureGitignored(workspacePath);
      }

      return {
        success: true,
        settingsPath,
        scope,
        message: `Claude Code configured to use proxy at ${proxyUrl}`,
      };
    } catch (error) {
      return {
        success: false,
        settingsPath: this.getSettingsPath(scope, workspacePath),
        scope,
        message: `Failed to configure Claude Code: ${error}`,
      };
    }
  }

  /**
   * Remove proxy configuration from Claude Code settings
   */
  static async removeProxyConfig(
    scope: 'user' | 'project' | 'local' = 'local',
    workspacePath?: string
  ): Promise<ClaudeCodeConfigResult> {
    try {
      const settingsPath = this.getSettingsPath(scope, workspacePath);

      if (!fs.existsSync(settingsPath)) {
        return {
          success: true,
          settingsPath,
          scope,
          message: 'No settings file to modify',
        };
      }

      // Read existing settings
      const content = fs.readFileSync(settingsPath, 'utf-8');
      const settings: ClaudeCodeSettings = JSON.parse(content);

      // Remove proxy settings
      if (settings.env) {
        delete settings.env.HTTPS_PROXY;
        delete settings.env.HTTP_PROXY;
        delete settings.env.NO_PROXY;

        // Clean up empty env object
        if (Object.keys(settings.env).length === 0) {
          delete settings.env;
        }
      }

      // Write back or delete if empty
      if (Object.keys(settings).length === 0) {
        fs.unlinkSync(settingsPath);
        return {
          success: true,
          settingsPath,
          scope,
          message: 'Removed Claude Code proxy configuration (deleted empty settings file)',
        };
      }

      fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2));

      return {
        success: true,
        settingsPath,
        scope,
        message: 'Removed Claude Code proxy configuration',
      };
    } catch (error) {
      return {
        success: false,
        settingsPath: this.getSettingsPath(scope, workspacePath),
        scope,
        message: `Failed to remove proxy config: ${error}`,
      };
    }
  }

  /**
   * Check if Claude Code is configured to use a specific proxy
   */
  static isConfiguredForProxy(
    proxyUrl: string,
    workspacePath?: string
  ): { configured: boolean; scope: 'user' | 'project' | 'local' | null; currentUrl: string | null } {
    // Check in precedence order (highest first)
    const scopes: Array<'local' | 'project' | 'user'> = ['local', 'project', 'user'];

    for (const scope of scopes) {
      const settingsPath = this.getSettingsPath(scope, workspacePath);
      if (fs.existsSync(settingsPath)) {
        try {
          const content = fs.readFileSync(settingsPath, 'utf-8');
          const settings: ClaudeCodeSettings = JSON.parse(content);
          const configuredProxy = settings.env?.HTTPS_PROXY || settings.env?.HTTP_PROXY;

          if (configuredProxy) {
            return {
              configured: configuredProxy === proxyUrl,
              scope,
              currentUrl: configuredProxy,
            };
          }
        } catch {
          // Continue to next scope
        }
      }
    }

    return { configured: false, scope: null, currentUrl: null };
  }

  /**
   * Get all Claude Code settings paths that exist
   */
  static getExistingSettingsPaths(workspacePath?: string): Array<{ scope: string; path: string }> {
    const result: Array<{ scope: string; path: string }> = [];
    const scopes: Array<'local' | 'project' | 'user'> = ['local', 'project', 'user'];

    for (const scope of scopes) {
      const settingsPath = this.getSettingsPath(scope, workspacePath);
      if (fs.existsSync(settingsPath)) {
        result.push({ scope, path: settingsPath });
      }
    }

    return result;
  }

  /**
   * Get the settings file path for a given scope
   */
  private static getSettingsPath(
    scope: 'user' | 'project' | 'local',
    workspacePath?: string
  ): string {
    switch (scope) {
      case 'user':
        return path.join(os.homedir(), '.claude', 'settings.json');
      case 'project':
        if (!workspacePath) {
          throw new Error('workspacePath required for project scope');
        }
        return path.join(workspacePath, '.claude', 'settings.json');
      case 'local':
        if (!workspacePath) {
          throw new Error('workspacePath required for local scope');
        }
        return path.join(workspacePath, '.claude', 'settings.local.json');
    }
  }

  /**
   * Ensure .claude/settings.local.json is in .gitignore
   */
  private static async ensureGitignored(workspacePath: string): Promise<void> {
    const gitignorePath = path.join(workspacePath, '.gitignore');
    const pattern = '.claude/settings.local.json';

    let content = '';
    if (fs.existsSync(gitignorePath)) {
      content = fs.readFileSync(gitignorePath, 'utf-8');

      // Check if already ignored
      if (content.includes(pattern)) {
        return;
      }
    }

    // Add to gitignore
    const addition = content.endsWith('\n') || content === ''
      ? `${pattern}\n`
      : `\n${pattern}\n`;

    fs.appendFileSync(gitignorePath, addition);
  }

  /**
   * Show a VS Code notification with the configuration result
   */
  static showResultNotification(result: ClaudeCodeConfigResult): void {
    if (result.success) {
      vscode.window.showInformationMessage(result.message);
    } else {
      vscode.window.showErrorMessage(result.message);
    }
  }
}
