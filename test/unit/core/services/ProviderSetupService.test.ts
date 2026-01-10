// ProviderSetupService Tests
import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  ProviderSetupService,
  applyProviderSetupToConfig,
} from '../../../../src/core/services/ProviderSetupService';
import type { CCRConfig, Provider, RouterConfig } from '../../../../src/core/types';

// Mock ModelDiscoveryService
vi.mock('../../../../src/core/services/ModelDiscoveryService', () => ({
  ModelDiscoveryService: {
    testConnection: vi.fn(),
    fetchModels: vi.fn(),
    normalizeBaseUrl: vi.fn((url: string) => {
      let u = url.trim();
      if (u.endsWith('/')) u = u.slice(0, -1);
      if (!u.endsWith('/v1')) u = `${u}/v1`;
      return u;
    }),
    suggestModelsForScenarios: vi.fn(() => ({
      default: [],
      think: [],
      background: [],
      longContext: [],
    })),
  },
}));

import { ModelDiscoveryService } from '../../../../src/core/services/ModelDiscoveryService';

describe('ProviderSetupService', () => {
  let service: ProviderSetupService;
  let onStateChange: ReturnType<typeof vi.fn>;
  let onStepChange: ReturnType<typeof vi.fn>;
  let onError: ReturnType<typeof vi.fn>;
  let onComplete: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    onStateChange = vi.fn();
    onStepChange = vi.fn();
    onError = vi.fn();
    onComplete = vi.fn();

    service = new ProviderSetupService({
      onStateChange,
      onStepChange,
      onError,
      onComplete,
    });
  });

  describe('initial state', () => {
    it('should start at endpoint step', () => {
      const state = service.getState();
      expect(state.step).toBe('endpoint');
    });

    it('should have empty endpoint config', () => {
      const state = service.getState();
      expect(state.endpoint.baseUrl).toBe('');
      expect(state.endpoint.apiKey).toBe('');
      expect(state.endpoint.tested).toBe(false);
    });

    it('should have no fetched models', () => {
      const state = service.getState();
      expect(state.models.fetched).toBe(false);
      expect(state.models.selected).toHaveLength(0);
    });

    it('should have empty mapping', () => {
      const state = service.getState();
      expect(state.mapping.default).toBeUndefined();
      expect(state.mapping.think).toBeUndefined();
    });
  });

  describe('setEndpoint', () => {
    it('should update endpoint configuration', () => {
      service.setEndpoint('http://localhost:11434', 'sk-test');

      const state = service.getState();
      expect(state.endpoint.baseUrl).toBe('http://localhost:11434');
      expect(state.endpoint.apiKey).toBe('sk-test');
      expect(state.endpoint.tested).toBe(false);
    });

    it('should trigger state change event', () => {
      service.setEndpoint('http://localhost:11434');

      expect(onStateChange).toHaveBeenCalled();
    });

    it('should reset subsequent steps when endpoint changes', () => {
      // Setup initial state with models
      service.setEndpoint('http://localhost:11434');

      const state = service.getState();
      expect(state.models.fetched).toBe(false);
      expect(state.mapping.default).toBeUndefined();
    });
  });

  describe('testConnection', () => {
    it('should call ModelDiscoveryService.testConnection', async () => {
      vi.mocked(ModelDiscoveryService.testConnection).mockResolvedValue({
        success: true,
        latencyMs: 50,
        serverInfo: { models: 5 },
      });

      service.setEndpoint('http://localhost:11434', 'sk-test');
      const result = await service.testConnection();

      expect(ModelDiscoveryService.testConnection).toHaveBeenCalledWith(
        'http://localhost:11434',
        'sk-test'
      );
      expect(result.success).toBe(true);
    });

    it('should update state with test result', async () => {
      vi.mocked(ModelDiscoveryService.testConnection).mockResolvedValue({
        success: true,
        latencyMs: 50,
      });

      service.setEndpoint('http://localhost:11434');
      await service.testConnection();

      const state = service.getState();
      expect(state.endpoint.tested).toBe(true);
      expect(state.endpoint.testResult?.success).toBe(true);
    });

    it('should handle empty URL', async () => {
      const result = await service.testConnection();

      expect(result.success).toBe(false);
      expect(result.error).toContain('required');
    });
  });

  describe('proceedToModels', () => {
    it('should not proceed if connection not tested', async () => {
      service.setEndpoint('http://localhost:11434');

      const result = await service.proceedToModels();

      expect(result).toBe(false);
      expect(onError).toHaveBeenCalledWith('Please test the connection first');
    });

    it('should not proceed if connection test failed', async () => {
      vi.mocked(ModelDiscoveryService.testConnection).mockResolvedValue({
        success: false,
        error: 'Connection refused',
      });

      service.setEndpoint('http://localhost:11434');
      await service.testConnection();

      const result = await service.proceedToModels();

      expect(result).toBe(false);
    });

    it('should proceed and change step on success', async () => {
      vi.mocked(ModelDiscoveryService.testConnection).mockResolvedValue({
        success: true,
        latencyMs: 50,
      });

      service.setEndpoint('http://localhost:11434');
      await service.testConnection();

      const result = await service.proceedToModels();

      expect(result).toBe(true);
      expect(service.getState().step).toBe('models');
      expect(onStepChange).toHaveBeenCalledWith('models');
    });
  });

  describe('fetchModels', () => {
    it('should fetch models from endpoint', async () => {
      const mockModels = [
        { id: 'model1', name: 'model1' },
        { id: 'model2', name: 'model2' },
      ];

      vi.mocked(ModelDiscoveryService.fetchModels).mockResolvedValue({
        success: true,
        models: mockModels,
        endpoint: 'http://localhost:11434/v1',
      });

      service.setEndpoint('http://localhost:11434');
      const result = await service.fetchModels();

      expect(result.success).toBe(true);
      expect(result.models).toHaveLength(2);
    });

    it('should auto-select all models on success', async () => {
      const mockModels = [
        { id: 'model1', name: 'model1' },
        { id: 'model2', name: 'model2' },
      ];

      vi.mocked(ModelDiscoveryService.fetchModels).mockResolvedValue({
        success: true,
        models: mockModels,
        endpoint: 'http://localhost:11434/v1',
      });

      service.setEndpoint('http://localhost:11434');
      await service.fetchModels();

      const state = service.getState();
      expect(state.models.selected).toHaveLength(2);
    });
  });

  describe('selectModels', () => {
    it('should update selected models', async () => {
      const mockModels = [
        { id: 'model1', name: 'model1' },
        { id: 'model2', name: 'model2' },
        { id: 'model3', name: 'model3' },
      ];

      vi.mocked(ModelDiscoveryService.fetchModels).mockResolvedValue({
        success: true,
        models: mockModels,
        endpoint: 'http://localhost:11434/v1',
      });

      service.setEndpoint('http://localhost:11434');
      await service.fetchModels();

      service.selectModels(['model1', 'model3']);

      const state = service.getState();
      expect(state.models.selected).toHaveLength(2);
      expect(state.models.selected.map((m) => m.id)).toContain('model1');
      expect(state.models.selected.map((m) => m.id)).toContain('model3');
    });
  });

  describe('proceedToMapping', () => {
    it('should not proceed if no models selected', async () => {
      const result = service.proceedToMapping();

      expect(result).toBe(false);
      expect(onError).toHaveBeenCalled();
    });

    it('should proceed when models are selected', async () => {
      const mockModels = [{ id: 'model1', name: 'model1' }];

      vi.mocked(ModelDiscoveryService.fetchModels).mockResolvedValue({
        success: true,
        models: mockModels,
        endpoint: 'http://localhost:11434/v1',
      });

      service.setEndpoint('http://localhost:11434');
      await service.fetchModels();

      const result = service.proceedToMapping();

      expect(result).toBe(true);
      expect(service.getState().step).toBe('mapping');
    });

    it('should set default mapping to first selected model', async () => {
      const mockModels = [
        { id: 'model1', name: 'model1' },
        { id: 'model2', name: 'model2' },
      ];

      vi.mocked(ModelDiscoveryService.fetchModels).mockResolvedValue({
        success: true,
        models: mockModels,
        endpoint: 'http://localhost:11434/v1',
      });

      service.setEndpoint('http://localhost:11434');
      await service.fetchModels();
      service.proceedToMapping();

      const state = service.getState();
      expect(state.mapping.default).toBe('model1');
    });
  });

  describe('setMapping', () => {
    it('should update scenario mapping', () => {
      service.setMapping('think', 'reasoning-model');

      const state = service.getState();
      expect(state.mapping.think).toBe('reasoning-model');
    });

    it('should allow clearing mapping', () => {
      service.setMapping('think', 'model1');
      service.setMapping('think', undefined);

      const state = service.getState();
      expect(state.mapping.think).toBeUndefined();
    });
  });

  describe('complete', () => {
    it('should return null if no models selected', () => {
      const result = service.complete();

      expect(result).toBeNull();
      expect(onError).toHaveBeenCalledWith('No models selected');
    });

    it('should generate provider and routing config', async () => {
      const mockModels = [
        { id: 'model1', name: 'model1' },
        { id: 'model2', name: 'model2' },
      ];

      vi.mocked(ModelDiscoveryService.fetchModels).mockResolvedValue({
        success: true,
        models: mockModels,
        endpoint: 'http://localhost:11434/v1',
      });

      service.setEndpoint('http://localhost:11434', 'sk-test');
      await service.fetchModels();
      service.proceedToMapping();
      service.setMapping('default', 'model1');
      service.setMapping('think', 'model2');

      const result = service.complete();

      expect(result).not.toBeNull();
      expect(result?.provider.name).toBe('ollama');
      expect(result?.provider.api_base_url).toBe('http://localhost:11434/v1');
      expect(result?.provider.models).toContain('model1');
      expect(result?.provider.models).toContain('model2');
      expect(result?.routing.default).toBe('ollama/model1');
      expect(result?.routing.think).toBe('ollama/model2');
    });

    it('should call onComplete callback', async () => {
      const mockModels = [{ id: 'model1', name: 'model1' }];

      vi.mocked(ModelDiscoveryService.fetchModels).mockResolvedValue({
        success: true,
        models: mockModels,
        endpoint: 'http://localhost:11434/v1',
      });

      service.setEndpoint('http://localhost:11434');
      await service.fetchModels();
      service.proceedToMapping();
      service.setMapping('default', 'model1');

      service.complete();

      expect(onComplete).toHaveBeenCalled();
    });
  });

  describe('goBack', () => {
    it('should navigate from models to endpoint', async () => {
      vi.mocked(ModelDiscoveryService.testConnection).mockResolvedValue({
        success: true,
        latencyMs: 50,
      });

      service.setEndpoint('http://localhost:11434');
      await service.testConnection();
      await service.proceedToModels();

      service.goBack();

      expect(service.getState().step).toBe('endpoint');
    });

    it('should navigate from mapping to models', async () => {
      const mockModels = [{ id: 'model1', name: 'model1' }];

      vi.mocked(ModelDiscoveryService.fetchModels).mockResolvedValue({
        success: true,
        models: mockModels,
        endpoint: 'http://localhost:11434/v1',
      });

      service.setEndpoint('http://localhost:11434');
      await service.fetchModels();
      service.proceedToMapping();

      service.goBack();

      expect(service.getState().step).toBe('models');
    });
  });

  describe('canProceed', () => {
    it('should return false at endpoint step without test', () => {
      expect(service.canProceed()).toBe(false);
    });

    it('should return true at endpoint step with successful test', async () => {
      vi.mocked(ModelDiscoveryService.testConnection).mockResolvedValue({
        success: true,
        latencyMs: 50,
      });

      service.setEndpoint('http://localhost:11434');
      await service.testConnection();

      expect(service.canProceed()).toBe(true);
    });
  });

  describe('reset', () => {
    it('should reset to initial state', async () => {
      const mockModels = [{ id: 'model1', name: 'model1' }];

      vi.mocked(ModelDiscoveryService.fetchModels).mockResolvedValue({
        success: true,
        models: mockModels,
        endpoint: 'http://localhost:11434/v1',
      });

      service.setEndpoint('http://localhost:11434');
      await service.fetchModels();
      service.proceedToMapping();

      service.reset();

      const state = service.getState();
      expect(state.step).toBe('endpoint');
      expect(state.endpoint.baseUrl).toBe('');
      expect(state.models.fetched).toBe(false);
    });
  });

  describe('validate', () => {
    it('should require endpoint URL', () => {
      const result = service.validate();

      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Endpoint URL is required');
    });

    it('should pass with valid endpoint', () => {
      service.setEndpoint('http://localhost:11434');

      const result = service.validate();

      expect(result.valid).toBe(true);
    });
  });

  describe('importProvider', () => {
    it('should import existing provider for editing', () => {
      const provider: Provider = {
        name: 'test-provider',
        api_base_url: 'http://localhost:8080/v1',
        api_key: 'sk-test',
        models: ['model1', 'model2'],
      };

      const routing: RouterConfig = {
        default: 'test-provider/model1',
        think: 'test-provider/model2',
      };

      service.importProvider(provider, routing);

      const state = service.getState();
      expect(state.step).toBe('mapping');
      expect(state.endpoint.baseUrl).toBe('http://localhost:8080/v1');
      expect(state.models.selected).toHaveLength(2);
      expect(state.mapping.default).toBe('model1');
      expect(state.mapping.think).toBe('model2');
    });
  });
});

describe('applyProviderSetupToConfig', () => {
  const baseConfig: CCRConfig = {
    Providers: [
      { name: 'existing', api_base_url: 'http://test', api_key: 'key', models: [] },
    ],
    Router: { default: 'existing/model' },
  };

  it('should add new provider to config', () => {
    const newProvider: Provider = {
      name: 'new-provider',
      api_base_url: 'http://localhost:11434/v1',
      api_key: 'sk-test',
      models: ['model1'],
    };

    const routing: Partial<RouterConfig> = { default: 'new-provider/model1' };

    const result = applyProviderSetupToConfig(baseConfig, newProvider, routing);

    expect(result.Providers).toHaveLength(2);
    expect(result.Providers[1].name).toBe('new-provider');
  });

  it('should merge routing with existing router config', () => {
    const newProvider: Provider = {
      name: 'new-provider',
      api_base_url: 'http://localhost:11434/v1',
      api_key: 'sk-test',
      models: ['model1'],
    };

    const routing: Partial<RouterConfig> = { think: 'new-provider/model1' };

    const result = applyProviderSetupToConfig(baseConfig, newProvider, routing);

    expect(result.Router.default).toBe('existing/model');
    expect(result.Router.think).toBe('new-provider/model1');
  });

  it('should replace provider when replaceProvider is true', () => {
    const updatedProvider: Provider = {
      name: 'existing',
      api_base_url: 'http://updated',
      api_key: 'new-key',
      models: ['new-model'],
    };

    const result = applyProviderSetupToConfig(
      baseConfig,
      updatedProvider,
      {},
      { replaceProvider: true }
    );

    expect(result.Providers).toHaveLength(1);
    expect(result.Providers[0].api_base_url).toBe('http://updated');
  });

  it('should replace routing when replaceRouting is true', () => {
    const newProvider: Provider = {
      name: 'new-provider',
      api_base_url: 'http://localhost:11434/v1',
      api_key: 'sk-test',
      models: ['model1'],
    };

    const routing: Partial<RouterConfig> = { think: 'new-provider/model1' };

    const result = applyProviderSetupToConfig(baseConfig, newProvider, routing, {
      replaceRouting: true,
    });

    expect(result.Router.default).toBeUndefined();
    expect(result.Router.think).toBe('new-provider/model1');
  });
});
