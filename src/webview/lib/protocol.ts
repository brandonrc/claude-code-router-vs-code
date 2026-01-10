// WebView Message Protocol
// Defines the communication contract between Extension Host and WebView

import type {
  CCRConfig,
  PresetInfo,
  PresetFile,
  PresetSource,
  UserInputValues,
  ExportOptions,
  ExportResult,
  ValidationResult,
  Provider,
  RouterConfig,
} from '../../core/types';

import type {
  DiscoveredModel,
  ModelDiscoveryResult,
  EndpointTestResult,
} from '../../core/services/ModelDiscoveryService';

// =============================================================================
// Extension to WebView Messages
// =============================================================================

export type ExtensionToWebViewMessage =
  // Configuration
  | { type: 'configLoaded'; payload: CCRConfig }
  | { type: 'configUpdated'; payload: CCRConfig }
  | { type: 'configValidation'; payload: ValidationResult }

  // Presets
  | { type: 'presetsLoaded'; payload: PresetInfo[] }
  | { type: 'presetLoaded'; payload: PresetFile }
  | { type: 'presetInstalled'; payload: PresetInfo }
  | { type: 'presetExported'; payload: ExportResult }
  | { type: 'presetDeleted'; payload: { name: string } }

  // Provider Setup Wizard
  | { type: 'endpointTestResult'; payload: EndpointTestResult }
  | { type: 'modelsDiscovered'; payload: ModelDiscoveryResult }

  // UI State
  | { type: 'loading'; payload: boolean }
  | { type: 'toast'; payload: ToastPayload }
  | { type: 'themeChanged'; payload: ThemePayload }

  // Errors
  | { type: 'error'; payload: ErrorPayload };

export interface ToastPayload {
  message: string;
  variant: 'success' | 'error' | 'warning' | 'info';
  duration?: number;
}

export interface ThemePayload {
  kind: 'light' | 'dark' | 'high-contrast';
}

export interface ErrorPayload {
  code: string;
  message: string;
  details?: any;
}

// =============================================================================
// WebView to Extension Messages
// =============================================================================

export type WebViewToExtensionMessage =
  // Lifecycle
  | { type: 'ready' }
  | { type: 'requestTheme' }

  // Configuration
  | { type: 'getConfig' }
  | { type: 'saveConfig'; payload: CCRConfig }
  | { type: 'validateConfig'; payload: CCRConfig }
  | { type: 'resetConfig' }

  // Provider Operations
  | { type: 'addProvider'; payload: AddProviderPayload }
  | { type: 'updateProvider'; payload: UpdateProviderPayload }
  | { type: 'removeProvider'; payload: { name: string } }

  // Router Operations
  | { type: 'updateRouter'; payload: UpdateRouterPayload }

  // Preset Operations
  | { type: 'getPresets' }
  | { type: 'getPreset'; payload: { name: string } }
  | { type: 'installPreset'; payload: InstallPresetPayload }
  | { type: 'applyPreset'; payload: ApplyPresetPayload }
  | { type: 'exportPreset'; payload: ExportPresetPayload }
  | { type: 'deletePreset'; payload: { name: string } }

  // Provider Setup Wizard
  | { type: 'testEndpoint'; payload: TestEndpointPayload }
  | { type: 'fetchModels'; payload: FetchModelsPayload }
  | { type: 'saveProviderSetup'; payload: SaveProviderSetupPayload }

  // External Actions
  | { type: 'openExternal'; payload: { url: string } }
  | { type: 'showMessage'; payload: ShowMessagePayload }
  | { type: 'copyToClipboard'; payload: { text: string } };

export interface AddProviderPayload {
  name: string;
  api_base_url: string;
  api_key: string;
  models: string[];
  transformer?: {
    use?: string[];
    options?: Record<string, any>;
  };
}

export interface UpdateProviderPayload {
  originalName: string;
  provider: AddProviderPayload;
}

export interface UpdateRouterPayload {
  default?: string;
  background?: string;
  think?: string;
  longContext?: string;
  longContextThreshold?: number;
  webSearch?: string;
  image?: string;
}

export interface InstallPresetPayload {
  source: PresetSource;
  name?: string;
}

export interface ApplyPresetPayload {
  name: string;
  values: UserInputValues;
}

export interface ExportPresetPayload {
  name: string;
  options?: ExportOptions;
}

export interface ShowMessagePayload {
  level: 'info' | 'warning' | 'error';
  message: string;
  actions?: string[];
}

// Provider Setup Wizard Payloads
export interface TestEndpointPayload {
  baseUrl: string;
  apiKey?: string;
}

export interface FetchModelsPayload {
  baseUrl: string;
  apiKey?: string;
}

export interface SaveProviderSetupPayload {
  provider: Provider;
  routing: Partial<RouterConfig>;
  replaceExisting?: boolean;
}

// Re-export types for WebView consumption
export type { DiscoveredModel, ModelDiscoveryResult, EndpointTestResult };

// =============================================================================
// Message Handler Types
// =============================================================================

export type ExtensionMessageHandler = (
  message: WebViewToExtensionMessage
) => Promise<void>;

export type WebViewMessageHandler = (
  message: ExtensionToWebViewMessage
) => void;

// =============================================================================
// VS Code WebView API Wrapper
// =============================================================================

// Type declaration for VS Code WebView API (injected by VS Code)
declare global {
  interface VsCodeApi {
    postMessage(message: WebViewToExtensionMessage): void;
    getState<T>(): T | undefined;
    setState<T>(state: T): T;
  }

  function acquireVsCodeApi(): VsCodeApi;
}

// Singleton wrapper for VS Code API in WebView
let vscodeApi: VsCodeApi | null = null;

export function getVsCodeApi(): VsCodeApi {
  if (!vscodeApi) {
    vscodeApi = acquireVsCodeApi();
  }
  return vscodeApi;
}

// Helper to send message to extension
export function postMessage(message: WebViewToExtensionMessage): void {
  getVsCodeApi().postMessage(message);
}

// Helper to get persisted state
export function getState<T>(): T | undefined {
  return getVsCodeApi().getState<T>();
}

// Helper to set persisted state
export function setState<T>(state: T): T {
  return getVsCodeApi().setState(state);
}

// =============================================================================
// Message Event Listener
// =============================================================================

export function onMessage(handler: WebViewMessageHandler): () => void {
  const listener = (event: MessageEvent<ExtensionToWebViewMessage>) => {
    handler(event.data);
  };

  window.addEventListener('message', listener);

  // Return cleanup function
  return () => {
    window.removeEventListener('message', listener);
  };
}

// =============================================================================
// Type Guards
// =============================================================================

export function isExtensionMessage(
  message: any
): message is ExtensionToWebViewMessage {
  return (
    typeof message === 'object' &&
    message !== null &&
    typeof message.type === 'string'
  );
}

export function isWebViewMessage(
  message: any
): message is WebViewToExtensionMessage {
  return (
    typeof message === 'object' &&
    message !== null &&
    typeof message.type === 'string'
  );
}
