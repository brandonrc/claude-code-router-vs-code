/**
 * Preset system barrel export
 * Re-exports all preset functionality for VS Code extension
 */

// Export from sensitiveFields
export {
  sanitizeConfig,
  sanitizeConfigSync,
  fillSensitiveInputs,
  generateEnvVarName,
  isSensitiveField,
  isEnvPlaceholder,
  extractEnvVarName,
  type SanitizeResult,
} from './sensitiveFields';

// Export from schema
export {
  parseFieldPath,
  getValueByPath,
  setValueByPath,
  evaluateCondition,
  evaluateConditions,
  shouldShowField,
  getDynamicOptions,
  resolveOptions,
  replaceTemplateVariables,
  applyConfigMappings,
  applyUserInputs,
  validateInput,
  getDefaultValue,
  sortFieldsByDependencies,
  buildDependencyGraph,
  getAffectedFields,
  loadConfigFromManifest,
  InputType,
} from './schema';

// Export from merge
export {
  mergeConfig,
  mergeConfigSync,
  MergeStrategy,
  type MergeCallbacks,
} from './merge';

// Export from export
export {
  exportPreset,
  createManifest,
  getPresetsDir,
  getHomeDir,
} from './export';

// Export from install
export {
  validatePresetName,
  getPresetDir,
  getTempDir,
  extractPreset,
  readManifestFromDir,
  manifestToPresetFile,
  downloadPresetToTemp,
  loadPreset,
  validatePreset,
  extractMetadata,
  saveManifest,
  isPresetInstalled,
  deletePreset,
  listPresets,
} from './install';
