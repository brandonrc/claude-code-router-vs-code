// Model Discovery Service
// Fetches available models from OpenAI-compatible endpoints

export interface DiscoveredModel {
  id: string;
  name: string;
  created?: number;
  owned_by?: string;
  object?: string;
}

export interface ModelDiscoveryResult {
  success: boolean;
  models: DiscoveredModel[];
  error?: string;
  endpoint: string;
}

export interface EndpointTestResult {
  success: boolean;
  error?: string;
  latencyMs?: number;
  serverInfo?: {
    version?: string;
    models?: number;
  };
}

export interface ModelDiscoveryOptions {
  timeout?: number;
  signal?: AbortSignal;
}

/**
 * Service for discovering models from OpenAI-compatible endpoints.
 * Works with Ollama, vLLM, llama.cpp, LM Studio, and other OpenAI-compatible servers.
 */
export class ModelDiscoveryService {
  private static readonly DEFAULT_TIMEOUT = 10000;

  /**
   * Normalizes a base URL to ensure consistent format
   */
  static normalizeBaseUrl(baseUrl: string): string {
    let url = baseUrl.trim();
    // Remove trailing slash
    if (url.endsWith('/')) {
      url = url.slice(0, -1);
    }
    // Add /v1 if not present and doesn't end with version
    if (!url.endsWith('/v1') && !url.match(/\/v\d+$/)) {
      url = `${url}/v1`;
    }
    return url;
  }

  /**
   * Test connection to an endpoint
   */
  static async testConnection(
    baseUrl: string,
    apiKey?: string,
    options?: ModelDiscoveryOptions
  ): Promise<EndpointTestResult> {
    const normalizedUrl = this.normalizeBaseUrl(baseUrl);
    const startTime = Date.now();

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };

      if (apiKey) {
        headers['Authorization'] = `Bearer ${apiKey}`;
      }

      const response = await fetch(`${normalizedUrl}/models`, {
        method: 'GET',
        headers,
        signal: options?.signal ?? AbortSignal.timeout(
          options?.timeout ?? this.DEFAULT_TIMEOUT
        ),
      });

      const latencyMs = Date.now() - startTime;

      if (!response.ok) {
        return {
          success: false,
          error: `Server returned ${response.status}: ${response.statusText}`,
          latencyMs,
        };
      }

      const data = await response.json();
      const models = Array.isArray(data.data) ? data.data : [];

      return {
        success: true,
        latencyMs,
        serverInfo: {
          models: models.length,
        },
      };
    } catch (error) {
      const latencyMs = Date.now() - startTime;
      return {
        success: false,
        error: this.formatError(error),
        latencyMs,
      };
    }
  }

  /**
   * Fetch models from an OpenAI-compatible endpoint
   */
  static async fetchModels(
    baseUrl: string,
    apiKey?: string,
    options?: ModelDiscoveryOptions
  ): Promise<ModelDiscoveryResult> {
    const normalizedUrl = this.normalizeBaseUrl(baseUrl);

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };

      if (apiKey) {
        headers['Authorization'] = `Bearer ${apiKey}`;
      }

      const response = await fetch(`${normalizedUrl}/models`, {
        method: 'GET',
        headers,
        signal: options?.signal ?? AbortSignal.timeout(
          options?.timeout ?? this.DEFAULT_TIMEOUT
        ),
      });

      if (!response.ok) {
        return {
          success: false,
          models: [],
          error: `Server returned ${response.status}: ${response.statusText}`,
          endpoint: normalizedUrl,
        };
      }

      const data = await response.json();

      // Handle standard OpenAI /v1/models response format
      if (!data.data || !Array.isArray(data.data)) {
        return {
          success: false,
          models: [],
          error: 'Invalid response format: expected { data: [...] }',
          endpoint: normalizedUrl,
        };
      }

      const models: DiscoveredModel[] = data.data.map((model: any) => ({
        id: model.id,
        name: model.id, // Use ID as name, can be enhanced later
        created: model.created,
        owned_by: model.owned_by,
        object: model.object,
      }));

      // Sort models alphabetically by ID
      models.sort((a, b) => a.id.localeCompare(b.id));

      return {
        success: true,
        models,
        endpoint: normalizedUrl,
      };
    } catch (error) {
      return {
        success: false,
        models: [],
        error: this.formatError(error),
        endpoint: normalizedUrl,
      };
    }
  }

  /**
   * Fetch models from multiple endpoints in parallel
   */
  static async fetchModelsFromMultiple(
    endpoints: Array<{ baseUrl: string; apiKey?: string; name?: string }>,
    options?: ModelDiscoveryOptions
  ): Promise<Map<string, ModelDiscoveryResult>> {
    const results = new Map<string, ModelDiscoveryResult>();

    const promises = endpoints.map(async (endpoint) => {
      const result = await this.fetchModels(
        endpoint.baseUrl,
        endpoint.apiKey,
        options
      );
      const key = endpoint.name ?? endpoint.baseUrl;
      results.set(key, result);
    });

    await Promise.all(promises);
    return results;
  }

  /**
   * Detect the type of server based on response characteristics
   */
  static async detectServerType(
    baseUrl: string,
    apiKey?: string,
    options?: ModelDiscoveryOptions
  ): Promise<'ollama' | 'vllm' | 'openai' | 'lmstudio' | 'unknown'> {
    const normalizedUrl = this.normalizeBaseUrl(baseUrl);

    try {
      const headers: Record<string, string> = {};
      if (apiKey) {
        headers['Authorization'] = `Bearer ${apiKey}`;
      }

      const response = await fetch(`${normalizedUrl}/models`, {
        method: 'GET',
        headers,
        signal: options?.signal ?? AbortSignal.timeout(
          options?.timeout ?? this.DEFAULT_TIMEOUT
        ),
      });

      if (!response.ok) {
        return 'unknown';
      }

      const data = await response.json();

      // Check for Ollama-specific patterns
      if (baseUrl.includes(':11434') || baseUrl.includes('ollama')) {
        return 'ollama';
      }

      // Check for vLLM patterns (often includes engine info)
      const serverHeader = response.headers.get('server');
      if (serverHeader?.toLowerCase().includes('vllm')) {
        return 'vllm';
      }

      // Check for LM Studio patterns
      if (baseUrl.includes(':1234') || baseUrl.includes('lmstudio')) {
        return 'lmstudio';
      }

      // Check for OpenAI patterns
      if (baseUrl.includes('openai.com') || baseUrl.includes('api.openai')) {
        return 'openai';
      }

      // Check model patterns
      if (data.data && Array.isArray(data.data)) {
        const modelIds = data.data.map((m: any) => m.id || '').join(' ');
        if (modelIds.includes('gpt-') || modelIds.includes('davinci')) {
          return 'openai';
        }
        if (modelIds.includes(':') && modelIds.includes('latest')) {
          return 'ollama';
        }
      }

      return 'unknown';
    } catch {
      return 'unknown';
    }
  }

  /**
   * Format error message for display
   */
  private static formatError(error: unknown): string {
    if (error instanceof Error) {
      if (error.name === 'AbortError' || error.name === 'TimeoutError') {
        return 'Connection timed out';
      }
      if (error.message.includes('ECONNREFUSED')) {
        return 'Connection refused - is the server running?';
      }
      if (error.message.includes('ENOTFOUND')) {
        return 'Server not found - check the URL';
      }
      if (error.message.includes('certificate')) {
        return 'SSL certificate error - try using http:// or check certificate';
      }
      return error.message;
    }
    return String(error);
  }

  /**
   * Filter models based on capabilities
   * Useful for filtering reasoning-capable models
   */
  static filterModels(
    models: DiscoveredModel[],
    filter: {
      pattern?: RegExp;
      includes?: string[];
      excludes?: string[];
    }
  ): DiscoveredModel[] {
    return models.filter((model) => {
      const id = model.id.toLowerCase();

      if (filter.pattern && !filter.pattern.test(model.id)) {
        return false;
      }

      if (filter.includes?.length) {
        const hasInclude = filter.includes.some((inc) =>
          id.includes(inc.toLowerCase())
        );
        if (!hasInclude) return false;
      }

      if (filter.excludes?.length) {
        const hasExclude = filter.excludes.some((exc) =>
          id.includes(exc.toLowerCase())
        );
        if (hasExclude) return false;
      }

      return true;
    });
  }

  /**
   * Get suggested models for specific scenarios
   * Based on common naming patterns
   */
  static suggestModelsForScenarios(
    models: DiscoveredModel[]
  ): Record<string, DiscoveredModel[]> {
    const suggestions: Record<string, DiscoveredModel[]> = {
      default: models, // All models can be default
      think: [],
      background: [],
      longContext: [],
    };

    for (const model of models) {
      const id = model.id.toLowerCase();

      // Reasoning/thinking models
      if (
        id.includes('r1') ||
        id.includes('qwq') ||
        id.includes('o1') ||
        id.includes('reasoning') ||
        id.includes('think')
      ) {
        suggestions.think.push(model);
      }

      // Smaller/faster models for background tasks
      if (
        id.includes('mini') ||
        id.includes('small') ||
        id.includes('fast') ||
        id.includes('7b') ||
        id.includes('8b') ||
        id.includes('1.5b')
      ) {
        suggestions.background.push(model);
      }

      // Large context models
      if (
        id.includes('128k') ||
        id.includes('long') ||
        id.includes('32k') ||
        id.includes('100k')
      ) {
        suggestions.longContext.push(model);
      }
    }

    return suggestions;
  }
}
