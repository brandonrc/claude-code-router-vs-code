// Configuration path constants
// These constants define the standard paths used by Claude Code Router

import * as path from 'path';
import * as os from 'os';

// Base directory for CCR configuration
export const HOME_DIR = path.join(os.homedir(), '.claude-code-router');

// Main configuration file path
export const CONFIG_FILE = path.join(HOME_DIR, 'config.json');

// Plugins directory
export const PLUGINS_DIR = path.join(HOME_DIR, 'plugins');

// Presets directory
export const PRESETS_DIR = path.join(HOME_DIR, 'presets');

// PID file for server process
export const PID_FILE = path.join(HOME_DIR, '.claude-code-router.pid');

// Logs directory
export const LOGS_DIR = path.join(HOME_DIR, 'logs');

// Claude projects directory (for project-level routing)
export const CLAUDE_PROJECTS_DIR = path.join(os.homedir(), '.claude', 'projects');

// Maximum number of backup files to keep
export const MAX_BACKUP_COUNT = 3;

// Backup file extension pattern
export const BACKUP_EXTENSION = '.bak';

// Default configuration values
export const DEFAULT_CONFIG = {
  LOG: true,
  LOG_LEVEL: 'info' as const,
  HOST: '127.0.0.1',
  PORT: 3456,
  Providers: [] as Provider[],
  Router: {} as Record<string, unknown>,
};

import type { Provider } from '../types';
