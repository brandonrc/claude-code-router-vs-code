// Provider Setup Service
// Manages the wizard flow for setting up new providers

import type { Provider, RouterConfig, CCRConfig } from '../types';
import {
  ModelDiscoveryService,
  type DiscoveredModel,
  type ModelDiscoveryResult,
  type EndpointTestResult,
} from './ModelDiscoveryService';

export interface ProviderSetupState {
  step: 'endpoint' | 'models' | 'mapping' | 'complete';
  endpoint: {
    baseUrl: string;
    apiKey: string;
    tested: boolean;
    testResult?: EndpointTestResult;
  };
  models: {
    fetched: boolean;
    result?: ModelDiscoveryResult;
    selected: DiscoveredModel[];
  };
  mapping: {
    default?: string;
    think?: string;
    background?: string;
    longContext?: string;
  };
  provider?: Provider;
}

export interface ProviderSetupEvents {
  onStateChange?: (state: ProviderSetupState) => void;
  onStepChange?: (step: ProviderSetupState['step']) => void;
  onError?: (error: string) => void;
  onComplete?: (provider: Provider, routing: Partial<RouterConfig>) => void;
}

/**
 * Service to manage the multi-step provider setup wizard flow.
 * Coordinates between endpoint configuration, model discovery, and scenario mapping.
 */
export class ProviderSetupService {
  private state: ProviderSetupState;
  private events: ProviderSetupEvents;

  constructor(events: ProviderSetupEvents = {}) {
    this.events = events;
    this.state = this.createInitialState();
  }

  private createInitialState(): ProviderSetupState {
    return {
      step: 'endpoint',
      endpoint: {
        baseUrl: '',
        apiKey: '',
        tested: false,
      },
      models: {
        fetched: false,
        selected: [],
      },
      mapping: {},
    };
  }

  /**
   * Reset the wizard to initial state
   */
  reset(): void {
    this.state = this.createInitialState();
    this.notifyStateChange();
  }

  /**
   * Get current wizard state
   */
  getState(): ProviderSetupState {
    return { ...this.state };
  }

  /**
   * Update endpoint configuration
   */
  setEndpoint(baseUrl: string, apiKey: string = ''): void {
    this.state.endpoint = {
      baseUrl,
      apiKey,
      tested: false,
      testResult: undefined,
    };
    // Reset subsequent steps
    this.state.models = { fetched: false, selected: [] };
    this.state.mapping = {};
    this.notifyStateChange();
  }

  /**
   * Test the current endpoint connection
   */
  async testConnection(): Promise<EndpointTestResult> {
    const { baseUrl, apiKey } = this.state.endpoint;

    if (!baseUrl) {
      const result: EndpointTestResult = {
        success: false,
        error: 'Endpoint URL is required',
      };
      this.state.endpoint.testResult = result;
      this.notifyStateChange();
      return result;
    }

    const result = await ModelDiscoveryService.testConnection(baseUrl, apiKey || undefined);
    this.state.endpoint.tested = true;
    this.state.endpoint.testResult = result;
    this.notifyStateChange();
    return result;
  }

  /**
   * Proceed to model discovery step
   */
  async proceedToModels(): Promise<boolean> {
    if (!this.state.endpoint.tested || !this.state.endpoint.testResult?.success) {
      this.events.onError?.('Please test the connection first');
      return false;
    }

    this.state.step = 'models';
    this.notifyStepChange();
    return true;
  }

  /**
   * Fetch models from the configured endpoint
   */
  async fetchModels(): Promise<ModelDiscoveryResult> {
    const { baseUrl, apiKey } = this.state.endpoint;

    const result = await ModelDiscoveryService.fetchModels(baseUrl, apiKey || undefined);
    this.state.models.fetched = true;
    this.state.models.result = result;

    if (result.success && result.models.length > 0) {
      // Auto-select all models by default
      this.state.models.selected = result.models;
    }

    this.notifyStateChange();
    return result;
  }

  /**
   * Select/deselect models from the discovered list
   */
  selectModels(modelIds: string[]): void {
    if (!this.state.models.result?.models) return;

    this.state.models.selected = this.state.models.result.models.filter(
      (m) => modelIds.includes(m.id)
    );
    this.notifyStateChange();
  }

  /**
   * Proceed to scenario mapping step
   */
  proceedToMapping(): boolean {
    if (!this.state.models.fetched || !this.state.models.result?.success) {
      this.events.onError?.('Please fetch models first');
      return false;
    }

    if (this.state.models.selected.length === 0) {
      this.events.onError?.('Please select at least one model');
      return false;
    }

    // Auto-suggest mappings based on model patterns
    const suggestions = ModelDiscoveryService.suggestModelsForScenarios(
      this.state.models.selected
    );

    // Set defaults if we have suggestions
    if (this.state.models.selected.length > 0) {
      this.state.mapping.default = this.state.models.selected[0].id;
    }
    if (suggestions.think.length > 0) {
      this.state.mapping.think = suggestions.think[0].id;
    }
    if (suggestions.background.length > 0) {
      this.state.mapping.background = suggestions.background[0].id;
    }
    if (suggestions.longContext.length > 0) {
      this.state.mapping.longContext = suggestions.longContext[0].id;
    }

    this.state.step = 'mapping';
    this.notifyStepChange();
    return true;
  }

  /**
   * Update scenario mapping
   */
  setMapping(
    scenario: keyof ProviderSetupState['mapping'],
    modelId: string | undefined
  ): void {
    this.state.mapping[scenario] = modelId;
    this.notifyStateChange();
  }

  /**
   * Complete the wizard and generate provider config
   */
  complete(): { provider: Provider; routing: Partial<RouterConfig> } | null {
    if (!this.state.models.selected.length) {
      this.events.onError?.('No models selected');
      return null;
    }

    // Generate provider name from endpoint
    const providerName = this.generateProviderName(this.state.endpoint.baseUrl);

    // Create provider config
    const provider: Provider = {
      name: providerName,
      api_base_url: ModelDiscoveryService.normalizeBaseUrl(this.state.endpoint.baseUrl),
      api_key: this.state.endpoint.apiKey || '${OPENAI_API_KEY}',
      models: this.state.models.selected.map((m) => m.id),
    };

    // Create routing config for mapped scenarios
    const routing: Partial<RouterConfig> = {};
    if (this.state.mapping.default) {
      routing.default = `${providerName}/${this.state.mapping.default}`;
    }
    if (this.state.mapping.think) {
      routing.think = `${providerName}/${this.state.mapping.think}`;
    }
    if (this.state.mapping.background) {
      routing.background = `${providerName}/${this.state.mapping.background}`;
    }
    if (this.state.mapping.longContext) {
      routing.longContext = `${providerName}/${this.state.mapping.longContext}`;
    }

    this.state.provider = provider;
    this.state.step = 'complete';
    this.notifyStepChange();

    this.events.onComplete?.(provider, routing);
    return { provider, routing };
  }

  /**
   * Go back to previous step
   */
  goBack(): void {
    switch (this.state.step) {
      case 'models':
        this.state.step = 'endpoint';
        break;
      case 'mapping':
        this.state.step = 'models';
        break;
      case 'complete':
        this.state.step = 'mapping';
        break;
    }
    this.notifyStepChange();
  }

  /**
   * Check if can proceed to next step
   */
  canProceed(): boolean {
    switch (this.state.step) {
      case 'endpoint':
        return this.state.endpoint.tested && !!this.state.endpoint.testResult?.success;
      case 'models':
        return this.state.models.selected.length > 0;
      case 'mapping':
        return !!this.state.mapping.default;
      default:
        return false;
    }
  }

  /**
   * Generate provider name from endpoint URL
   */
  private generateProviderName(baseUrl: string): string {
    try {
      const url = new URL(baseUrl);
      const host = url.hostname;

      // Handle common patterns
      if (host.includes('localhost') || host === '127.0.0.1') {
        const port = url.port;
        if (port === '11434') return 'ollama';
        if (port === '1234') return 'lmstudio';
        return `local-${port}`;
      }

      // Use hostname without common suffixes
      return host
        .replace(/\.com$|\.ai$|\.io$|\.dev$/i, '')
        .replace(/[^a-zA-Z0-9]/g, '-')
        .toLowerCase();
    } catch {
      return 'custom-provider';
    }
  }

  private notifyStateChange(): void {
    this.events.onStateChange?.(this.getState());
  }

  private notifyStepChange(): void {
    this.events.onStepChange?.(this.state.step);
    this.notifyStateChange();
  }

  /**
   * Import from an existing provider for editing
   */
  importProvider(provider: Provider, routing?: RouterConfig): void {
    this.state = {
      step: 'mapping',
      endpoint: {
        baseUrl: provider.api_base_url,
        apiKey: provider.api_key,
        tested: true,
        testResult: { success: true },
      },
      models: {
        fetched: true,
        result: {
          success: true,
          models: provider.models.map((id) => ({ id, name: id })),
          endpoint: provider.api_base_url,
        },
        selected: provider.models.map((id) => ({ id, name: id })),
      },
      mapping: {
        default: this.extractModelFromRoute(routing?.default, provider.name),
        think: this.extractModelFromRoute(routing?.think, provider.name),
        background: this.extractModelFromRoute(routing?.background, provider.name),
        longContext: this.extractModelFromRoute(routing?.longContext, provider.name),
      },
      provider,
    };
    this.notifyStateChange();
  }

  /**
   * Extract model ID from route (e.g., "provider/model" -> "model")
   */
  private extractModelFromRoute(
    route: string | undefined,
    providerName: string
  ): string | undefined {
    if (!route) return undefined;
    const prefix = `${providerName}/`;
    if (route.startsWith(prefix)) {
      return route.slice(prefix.length);
    }
    return undefined;
  }

  /**
   * Validate the current configuration
   */
  validate(): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (!this.state.endpoint.baseUrl) {
      errors.push('Endpoint URL is required');
    }

    if (this.state.step === 'models' || this.state.step === 'mapping') {
      if (!this.state.models.selected.length) {
        errors.push('At least one model must be selected');
      }
    }

    if (this.state.step === 'mapping') {
      if (!this.state.mapping.default) {
        errors.push('Default model must be selected');
      }
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }
}

/**
 * Helper function to apply wizard result to existing config
 */
export function applyProviderSetupToConfig(
  config: CCRConfig,
  provider: Provider,
  routing: Partial<RouterConfig>,
  options: { replaceProvider?: boolean; replaceRouting?: boolean } = {}
): CCRConfig {
  const newConfig = { ...config };

  // Update providers
  const existingIndex = newConfig.Providers.findIndex(
    (p) => p.name === provider.name
  );

  if (existingIndex >= 0) {
    if (options.replaceProvider) {
      newConfig.Providers = [...newConfig.Providers];
      newConfig.Providers[existingIndex] = provider;
    }
  } else {
    newConfig.Providers = [...newConfig.Providers, provider];
  }

  // Update routing
  if (options.replaceRouting) {
    newConfig.Router = { ...routing } as RouterConfig;
  } else {
    newConfig.Router = { ...newConfig.Router, ...routing };
  }

  return newConfig;
}
