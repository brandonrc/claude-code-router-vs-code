// Core Configuration Module
// Provides file operations for CCR configuration including reading, writing, and backup

import * as vscode from 'vscode';
import * as path from 'path';
import JSON5 from 'json5';

import {
  CONFIG_FILE,
  HOME_DIR,
  MAX_BACKUP_COUNT,
  BACKUP_EXTENSION,
} from './constants';
import { interpolateEnvVars } from './EnvInterpolation';
import type { CCRConfig } from '../types';

// Re-export for convenience
export * from './constants';
export * from './EnvInterpolation';

/**
 * Options for reading configuration
 */
export interface ReadConfigOptions {
  /**
   * Whether to interpolate environment variables (default: true)
   */
  interpolate?: boolean;

  /**
   * Custom config file path (default: CONFIG_FILE)
   */
  configPath?: string;
}

/**
 * Options for writing configuration
 */
export interface WriteConfigOptions {
  /**
   * Whether to create a backup before writing (default: true)
   */
  backup?: boolean;

  /**
   * Custom config file path (default: CONFIG_FILE)
   */
  configPath?: string;
}

/**
 * Result of a backup operation
 */
export interface BackupResult {
  /**
   * Whether the backup was successful
   */
  success: boolean;

  /**
   * Path to the backup file (if successful)
   */
  backupPath?: string;

  /**
   * Number of old backups that were cleaned up
   */
  cleanedUp?: number;

  /**
   * Error message if backup failed
   */
  error?: string;
}

/**
 * Ensure a directory exists, creating it if necessary.
 *
 * @param dirPath - The directory path to ensure exists
 */
export async function ensureDir(dirPath: string): Promise<void> {
  try {
    const uri = vscode.Uri.file(dirPath);
    await vscode.workspace.fs.createDirectory(uri);
  } catch (error) {
    // Directory may already exist - ignore EEXIST errors
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') {
      // Check if it actually exists
      try {
        await vscode.workspace.fs.stat(vscode.Uri.file(dirPath));
        // Exists, so we're good
      } catch {
        throw error;
      }
    }
  }
}

/**
 * Check if a file exists.
 *
 * @param filePath - The file path to check
 * @returns True if the file exists
 */
export async function fileExists(filePath: string): Promise<boolean> {
  try {
    await vscode.workspace.fs.stat(vscode.Uri.file(filePath));
    return true;
  } catch {
    return false;
  }
}

/**
 * Generate a timestamp-based backup filename.
 *
 * @param originalPath - The original file path
 * @returns The backup file path with timestamp
 */
export function generateBackupPath(originalPath: string): string {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  return `${originalPath}.${timestamp}${BACKUP_EXTENSION}`;
}

/**
 * Create a backup of the configuration file.
 * Keeps only the most recent MAX_BACKUP_COUNT backups.
 *
 * @param configPath - The config file path to backup (default: CONFIG_FILE)
 * @returns Result of the backup operation
 */
export async function backupConfigFile(
  configPath: string = CONFIG_FILE
): Promise<BackupResult> {
  try {
    // Check if config file exists
    if (!(await fileExists(configPath))) {
      return {
        success: false,
        error: 'Config file does not exist',
      };
    }

    // Create backup
    const backupPath = generateBackupPath(configPath);
    const sourceUri = vscode.Uri.file(configPath);
    const backupUri = vscode.Uri.file(backupPath);

    await vscode.workspace.fs.copy(sourceUri, backupUri, { overwrite: true });

    // Clean up old backups
    const cleanedUp = await cleanupOldBackups(configPath);

    return {
      success: true,
      backupPath,
      cleanedUp,
    };
  } catch (error) {
    return {
      success: false,
      error: (error as Error).message,
    };
  }
}

/**
 * Clean up old backup files, keeping only the most recent ones.
 *
 * @param configPath - The config file path
 * @returns Number of backups deleted
 */
async function cleanupOldBackups(configPath: string): Promise<number> {
  try {
    const configDir = path.dirname(configPath);
    const configFileName = path.basename(configPath);
    const dirUri = vscode.Uri.file(configDir);

    const entries = await vscode.workspace.fs.readDirectory(dirUri);

    // Find all backup files for this config
    const backupFiles = entries
      .filter(([name, type]) => {
        if (type !== vscode.FileType.File) {
          return false;
        }
        return (
          name.startsWith(configFileName) && name.endsWith(BACKUP_EXTENSION)
        );
      })
      .map(([name]) => name)
      .sort()
      .reverse(); // Sort in descending order (newest first based on timestamp)

    // Delete all but the MAX_BACKUP_COUNT most recent backups
    let deleted = 0;
    if (backupFiles.length > MAX_BACKUP_COUNT) {
      for (let i = MAX_BACKUP_COUNT; i < backupFiles.length; i++) {
        const oldBackupPath = path.join(configDir, backupFiles[i]);
        try {
          await vscode.workspace.fs.delete(vscode.Uri.file(oldBackupPath));
          deleted++;
        } catch {
          // Ignore deletion errors for individual files
        }
      }
    }

    return deleted;
  } catch {
    // Ignore cleanup errors
    return 0;
  }
}

/**
 * List all backup files for a configuration file.
 *
 * @param configPath - The config file path
 * @returns Array of backup file paths, sorted newest first
 */
export async function listBackups(configPath: string = CONFIG_FILE): Promise<string[]> {
  try {
    const configDir = path.dirname(configPath);
    const configFileName = path.basename(configPath);
    const dirUri = vscode.Uri.file(configDir);

    const entries = await vscode.workspace.fs.readDirectory(dirUri);

    return entries
      .filter(([name, type]) => {
        if (type !== vscode.FileType.File) {
          return false;
        }
        return (
          name.startsWith(configFileName) && name.endsWith(BACKUP_EXTENSION)
        );
      })
      .map(([name]) => path.join(configDir, name))
      .sort()
      .reverse();
  } catch {
    return [];
  }
}

/**
 * Restore configuration from a backup file.
 *
 * @param backupPath - The backup file path to restore from
 * @param configPath - The config file path to restore to (default: CONFIG_FILE)
 */
export async function restoreFromBackup(
  backupPath: string,
  configPath: string = CONFIG_FILE
): Promise<void> {
  // Create a backup of current config before restoring
  if (await fileExists(configPath)) {
    await backupConfigFile(configPath);
  }

  // Restore from backup
  const backupUri = vscode.Uri.file(backupPath);
  const configUri = vscode.Uri.file(configPath);

  await vscode.workspace.fs.copy(backupUri, configUri, { overwrite: true });
}

/**
 * Read and parse the configuration file.
 *
 * @param options - Read options
 * @returns The parsed and optionally interpolated configuration
 * @throws Error if file cannot be read or parsed
 */
export async function readConfigFile(
  options: ReadConfigOptions = {}
): Promise<CCRConfig> {
  const { interpolate = true, configPath = CONFIG_FILE } = options;

  const uri = vscode.Uri.file(configPath);
  const content = await vscode.workspace.fs.readFile(uri);
  const configText = Buffer.from(content).toString('utf-8');

  // Parse with JSON5 (supports comments)
  const config = JSON5.parse(configText);

  // Optionally interpolate environment variables
  if (interpolate) {
    return interpolateEnvVars(config);
  }

  return config;
}

/**
 * Write configuration to file.
 *
 * @param config - The configuration to write
 * @param options - Write options
 * @returns Backup result if backup was created
 */
export async function writeConfigFile(
  config: CCRConfig,
  options: WriteConfigOptions = {}
): Promise<BackupResult | undefined> {
  const { backup = true, configPath = CONFIG_FILE } = options;

  // Ensure directory exists
  await ensureDir(path.dirname(configPath));

  // Create backup if requested and file exists
  let backupResult: BackupResult | undefined;
  if (backup && (await fileExists(configPath))) {
    backupResult = await backupConfigFile(configPath);
  }

  // Write config
  const content = JSON.stringify(config, null, 2);
  const uri = vscode.Uri.file(configPath);
  await vscode.workspace.fs.writeFile(uri, Buffer.from(content, 'utf-8'));

  return backupResult;
}

/**
 * Initialize the CCR configuration directory structure.
 */
export async function initConfigDir(): Promise<void> {
  await ensureDir(HOME_DIR);
  await ensureDir(path.join(HOME_DIR, 'plugins'));
  await ensureDir(path.join(HOME_DIR, 'presets'));
  await ensureDir(path.join(HOME_DIR, 'logs'));
}
