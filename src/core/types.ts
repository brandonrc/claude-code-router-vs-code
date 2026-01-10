// Core type definitions for VS Code CCR Extension
// These interfaces enable parallel development across work streams

import type { Disposable } from 'vscode';

// =============================================================================
// Configuration Types
// =============================================================================

export interface ProviderTransformer {
  use?: string[];
  options?: Record<string, any>;
}

export interface Provider {
  name: string;
  api_base_url: string;
  api_key: string;
  models: string[];
  transformer?: ProviderTransformer;
}

export interface RouterConfig {
  default?: string;
  background?: string;
  think?: string;
  longContext?: string;
  longContextThreshold?: number;
  webSearch?: string;
  image?: string;
}

export interface TransformerConfig {
  path?: string;
  use: string[];
  options?: Record<string, any>;
}

export interface StatusLineConfig {
  enabled?: boolean;
  format?: string;
}

export interface CCRConfig {
  LOG?: boolean;
  LOG_LEVEL?: string;
  HOST?: string;
  PORT?: number;
  APIKEY?: string;
  API_TIMEOUT_MS?: number;
  PROXY_URL?: string;
  CUSTOM_ROUTER_PATH?: string;
  Providers: Provider[];
  Router: RouterConfig;
  transformers?: TransformerConfig[];
  StatusLine?: StatusLineConfig;
  forceUseImageAgent?: boolean;
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

// =============================================================================
// Config Service Interface
// =============================================================================

export interface IConfigService {
  // Read configuration
  getConfig(): Promise<CCRConfig>;

  // Write configuration
  updateConfig(config: Partial<CCRConfig>): Promise<void>;

  // Reset to defaults
  resetConfig(): Promise<void>;

  // Validate configuration
  validateConfig(config: CCRConfig): ValidationResult;

  // Watch for changes
  watchConfig(callback: (config: CCRConfig) => void): Disposable;

  // Provider helpers
  addProvider(provider: Provider): Promise<void>;
  updateProvider(name: string, provider: Provider): Promise<void>;
  removeProvider(name: string): Promise<void>;

  // Router helpers
  updateRouter(router: Partial<RouterConfig>): Promise<void>;
}

// =============================================================================
// Preset Types
// =============================================================================

export interface PresetMetadata {
  name: string;
  version?: string;
  description?: string;
  author?: string;
  homepage?: string;
  repository?: string;
  license?: string;
  keywords?: string[];
  ccrVersion?: string;
  source?: string;
  sourceType?: 'local' | 'url' | 'github' | 'market';
  checksum?: string;
}

export interface PresetConfigSection {
  Providers?: Provider[];
  Router?: RouterConfig;
  transformers?: TransformerConfig[];
  StatusLine?: StatusLineConfig;
}

export enum InputType {
  PASSWORD = 'password',
  INPUT = 'input',
  SELECT = 'select',
  MULTISELECT = 'multiselect',
  CONFIRM = 'confirm',
  EDITOR = 'editor',
  NUMBER = 'number',
}

export interface InputOption {
  label: string;
  value: string;
  description?: string;
  disabled?: boolean;
}

export interface DynamicOptions {
  source: 'providers' | 'models';
  providerField?: string;
}

export interface Condition {
  field: string;
  operator: 'eq' | 'ne' | 'in' | 'nin' | 'gt' | 'lt' | 'gte' | 'lte' | 'exists';
  value?: any;
}

export interface ConfigMapping {
  from: string;
  to: string;
  transform?: 'string' | 'number' | 'boolean' | 'json';
}

export interface RequiredInput {
  id: string;
  type?: InputType;
  label?: string;
  prompt?: string;
  placeholder?: string;
  options?: InputOption[] | DynamicOptions;
  when?: Condition | Condition[];
  defaultValue?: any;
  required?: boolean;
  validator?: RegExp | string | ((value: any) => boolean | string);
  min?: number;
  max?: number;
  rows?: number;
  dependsOn?: string[];
}

export interface TemplateConfig {
  [key: string]: any;
}

export interface PresetFile {
  metadata?: PresetMetadata;
  config: PresetConfigSection;
  schema?: RequiredInput[];
  template?: TemplateConfig;
  configMappings?: ConfigMapping[];
}

export interface ManifestFile extends PresetMetadata, PresetConfigSection {
  schema?: RequiredInput[];
  template?: TemplateConfig;
  configMappings?: ConfigMapping[];
  userValues?: UserInputValues;
}

export interface PresetInfo {
  name: string;
  metadata?: PresetMetadata;
  path: string;
}

export type UserInputValues = Record<string, any>;

export enum MergeStrategy {
  ASK = 'ask',
  OVERWRITE = 'overwrite',
  MERGE = 'merge',
  SKIP = 'skip',
}

export interface ExportOptions {
  includeSensitive?: boolean;
  description?: string;
  author?: string;
  tags?: string[];
}

export interface ExportResult {
  path: string;
  sanitizedCount: number;
  metadata: PresetMetadata;
}

export type PresetSource =
  | { type: 'local'; path: string }
  | { type: 'url'; url: string }
  | { type: 'github'; repo: string }
  | { type: 'market'; name: string };

// =============================================================================
// Preset Service Interface
// =============================================================================

export interface IPresetService {
  // List all installed presets
  listPresets(): Promise<PresetInfo[]>;

  // Load a preset by name or path
  loadPreset(source: string): Promise<PresetFile>;

  // Install a preset from various sources
  installPreset(source: PresetSource): Promise<void>;

  // Apply a preset with user values
  applyPreset(name: string, values: UserInputValues, config: CCRConfig): Promise<CCRConfig>;

  // Export current config as preset
  exportPreset(name: string, config: CCRConfig, options?: ExportOptions): Promise<ExportResult>;

  // Delete an installed preset
  deletePreset(name: string): Promise<void>;

  // Check if preset is installed
  isPresetInstalled(name: string): Promise<boolean>;

  // Validate preset structure
  validatePreset(preset: PresetFile): ValidationResult;
}

// =============================================================================
// Agent Types
// =============================================================================

export interface JSONSchema {
  type?: string;
  properties?: Record<string, JSONSchema>;
  required?: string[];
  items?: JSONSchema;
  description?: string;
  [key: string]: any;
}

export interface ToolContext {
  req: {
    id: string;
    body: LLMRequest;
  };
  config: CCRConfig;
}

export interface ITool {
  name: string;
  description: string;
  input_schema: JSONSchema;
  handler: (args: any, context: ToolContext) => Promise<string>;
}

export interface LLMRequest {
  model: string;
  messages: any[];
  tools?: any[];
  stream?: boolean;
  [key: string]: any;
}

export interface IAgent {
  name: string;
  tools: Map<string, ITool>;

  // Determine if agent should handle this request
  shouldHandle(request: LLMRequest, config: CCRConfig): boolean;

  // Modify request before sending
  reqHandler(request: LLMRequest, config: CCRConfig): void;

  // Optionally handle response
  resHandler?(response: any, config: CCRConfig): void;
}

// =============================================================================
// Agents Manager Interface
// =============================================================================

export interface IAgentsManager {
  // Register an agent
  registerAgent(agent: IAgent): void;

  // Get agent by name
  getAgent(name: string): IAgent | undefined;

  // Get all registered agents
  getAllAgents(): IAgent[];

  // Get all tools from all agents
  getAllTools(): ITool[];
}

// =============================================================================
// SSE Types
// =============================================================================

export interface SSEEvent {
  event?: string;
  data?: any;
  id?: string;
  retry?: number;
}

// =============================================================================
// Storage Interface
// =============================================================================

export interface IStorageAdapter {
  // Get value from storage
  get<T>(key: string, defaultValue?: T): Promise<T | undefined>;

  // Set value in storage
  set<T>(key: string, value: T): Promise<void>;

  // Delete value from storage
  delete(key: string): Promise<void>;

  // Get storage path for file operations
  getStoragePath(): string;

  // Check if key exists
  has(key: string): Promise<boolean>;
}

// =============================================================================
// Secret Storage Interface
// =============================================================================

export interface ISecretStorageService {
  // Store API key securely
  storeApiKey(provider: string, apiKey: string): Promise<void>;

  // Retrieve API key
  getApiKey(provider: string): Promise<string | undefined>;

  // Delete API key
  deleteApiKey(provider: string): Promise<void>;

  // List all stored provider names
  listProviders(): Promise<string[]>;
}
