/**
 * Preset export core functionality
 * Ported from @CCR/shared for VS Code extension
 * Note: This module does not contain VS Code interaction logic, interaction logic is provided by the caller
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import * as os from 'os';
import { sanitizeConfig } from './sensitiveFields';
import type {
  PresetMetadata,
  ManifestFile,
  ExportOptions,
  ExportResult,
} from '../types';

// Default presets directory
const HOME_DIR = path.join(os.homedir(), '.claude-code-router');
const PRESETS_DIR = path.join(HOME_DIR, 'presets');

/**
 * Create manifest object
 * @param presetName Preset name
 * @param config Configuration object
 * @param sanitizedConfig Sanitized configuration
 * @param options Export options
 */
export function createManifest(
  presetName: string,
  config: any,
  sanitizedConfig: any,
  options: ExportOptions
): ManifestFile {
  const metadata: PresetMetadata = {
    name: presetName,
    version: '1.0.0',
    description: options.description,
    author: options.author,
    keywords: options.tags,
  };

  return {
    ...metadata,
    ...sanitizedConfig,
  };
}

/**
 * Export preset configuration
 * @param presetName Preset name
 * @param config Current configuration
 * @param options Export options
 * @param presetsDir Optional custom presets directory
 * @returns Export result
 */
export async function exportPreset(
  presetName: string,
  config: any,
  options: ExportOptions = {},
  presetsDir: string = PRESETS_DIR
): Promise<ExportResult> {
  // Validate preset name
  if (!presetName || presetName.trim() === '') {
    throw new Error('Preset name cannot be empty');
  }

  // Validate preset name format
  if (!/^[\w-]+$/.test(presetName)) {
    throw new Error(
      'Preset name can only contain letters, numbers, underscores, and hyphens'
    );
  }

  // 1. Collect metadata
  const metadata: PresetMetadata = {
    name: presetName,
    version: '1.0.0',
    description: options.description,
    author: options.author,
    keywords: options.tags,
  };

  // 2. Sanitize configuration
  let sanitizedConfig: any;
  let sanitizedCount: number;

  if (options.includeSensitive) {
    sanitizedConfig = config;
    sanitizedCount = 0;
  } else {
    const result = await sanitizeConfig(config);
    sanitizedConfig = result.sanitizedConfig;
    sanitizedCount = result.sanitizedCount;
  }

  // 3. Generate manifest.json (flattened structure)
  const manifest: ManifestFile = {
    ...metadata,
    ...sanitizedConfig,
  };

  // 4. Create preset directory
  const presetDir = path.join(presetsDir, presetName);

  // Check if preset directory already exists
  try {
    await fs.access(presetDir);
    throw new Error(`Preset directory already exists: ${presetName}`);
  } catch (error: any) {
    if (error.code !== 'ENOENT') {
      throw error;
    }
  }

  // Ensure presets directory exists
  await fs.mkdir(presetsDir, { recursive: true });

  // Create preset directory
  await fs.mkdir(presetDir, { recursive: true });

  // 5. Write manifest.json to preset directory
  const manifestPath = path.join(presetDir, 'manifest.json');
  await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2), 'utf-8');

  return {
    path: presetDir,
    sanitizedCount,
    metadata,
  };
}

/**
 * Get the default presets directory path
 */
export function getPresetsDir(): string {
  return PRESETS_DIR;
}

/**
 * Get the home directory for CCR
 */
export function getHomeDir(): string {
  return HOME_DIR;
}
