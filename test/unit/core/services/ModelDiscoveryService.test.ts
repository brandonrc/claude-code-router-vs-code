// ModelDiscoveryService Tests
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  ModelDiscoveryService,
  type DiscoveredModel,
} from '../../../../src/core/services/ModelDiscoveryService';

describe('ModelDiscoveryService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('normalizeBaseUrl', () => {
    it('should remove trailing slash', () => {
      expect(ModelDiscoveryService.normalizeBaseUrl('http://localhost:11434/')).toBe(
        'http://localhost:11434/v1'
      );
    });

    it('should add /v1 if not present', () => {
      expect(ModelDiscoveryService.normalizeBaseUrl('http://localhost:11434')).toBe(
        'http://localhost:11434/v1'
      );
    });

    it('should not duplicate /v1 if already present', () => {
      expect(ModelDiscoveryService.normalizeBaseUrl('http://localhost:11434/v1')).toBe(
        'http://localhost:11434/v1'
      );
    });

    it('should handle other version paths', () => {
      expect(ModelDiscoveryService.normalizeBaseUrl('http://localhost:11434/v2')).toBe(
        'http://localhost:11434/v2'
      );
    });

    it('should trim whitespace', () => {
      expect(ModelDiscoveryService.normalizeBaseUrl('  http://localhost:11434  ')).toBe(
        'http://localhost:11434/v1'
      );
    });
  });

  describe('testConnection', () => {
    it('should return success when endpoint responds with 200', async () => {
      const mockResponse = {
        ok: true,
        status: 200,
        json: vi.fn().mockResolvedValue({ data: [{ id: 'model1' }] }),
      };

      global.fetch = vi.fn().mockResolvedValue(mockResponse);

      const result = await ModelDiscoveryService.testConnection('http://localhost:11434');

      expect(result.success).toBe(true);
      expect(result.serverInfo?.models).toBe(1);
      expect(result.latencyMs).toBeDefined();
    });

    it('should return failure when endpoint returns non-200', async () => {
      const mockResponse = {
        ok: false,
        status: 401,
        statusText: 'Unauthorized',
      };

      global.fetch = vi.fn().mockResolvedValue(mockResponse);

      const result = await ModelDiscoveryService.testConnection('http://localhost:11434');

      expect(result.success).toBe(false);
      expect(result.error).toContain('401');
    });

    it('should return failure on network error', async () => {
      global.fetch = vi.fn().mockRejectedValue(new Error('ECONNREFUSED'));

      const result = await ModelDiscoveryService.testConnection('http://localhost:11434');

      expect(result.success).toBe(false);
      expect(result.error).toContain('Connection refused');
    });

    it('should handle timeout errors', async () => {
      const timeoutError = new Error('Timeout');
      timeoutError.name = 'TimeoutError';
      global.fetch = vi.fn().mockRejectedValue(timeoutError);

      const result = await ModelDiscoveryService.testConnection('http://localhost:11434');

      expect(result.success).toBe(false);
      expect(result.error).toContain('timed out');
    });

    it('should include API key in Authorization header when provided', async () => {
      const mockResponse = {
        ok: true,
        json: vi.fn().mockResolvedValue({ data: [] }),
      };

      global.fetch = vi.fn().mockResolvedValue(mockResponse);

      await ModelDiscoveryService.testConnection('http://localhost:11434', 'sk-test-key');

      expect(global.fetch).toHaveBeenCalledWith(
        'http://localhost:11434/v1/models',
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: 'Bearer sk-test-key',
          }),
        })
      );
    });
  });

  describe('fetchModels', () => {
    it('should return models from endpoint', async () => {
      const mockModels = [
        { id: 'gpt-4', owned_by: 'openai', created: 1234567890 },
        { id: 'gpt-3.5-turbo', owned_by: 'openai', created: 1234567890 },
      ];

      const mockResponse = {
        ok: true,
        json: vi.fn().mockResolvedValue({ data: mockModels }),
      };

      global.fetch = vi.fn().mockResolvedValue(mockResponse);

      const result = await ModelDiscoveryService.fetchModels('http://localhost:11434');

      expect(result.success).toBe(true);
      expect(result.models).toHaveLength(2);
      expect(result.models[0].id).toBe('gpt-3.5-turbo'); // Sorted alphabetically
      expect(result.models[1].id).toBe('gpt-4');
    });

    it('should handle empty model list', async () => {
      const mockResponse = {
        ok: true,
        json: vi.fn().mockResolvedValue({ data: [] }),
      };

      global.fetch = vi.fn().mockResolvedValue(mockResponse);

      const result = await ModelDiscoveryService.fetchModels('http://localhost:11434');

      expect(result.success).toBe(true);
      expect(result.models).toHaveLength(0);
    });

    it('should handle invalid response format', async () => {
      const mockResponse = {
        ok: true,
        json: vi.fn().mockResolvedValue({ models: ['test'] }), // Wrong format
      };

      global.fetch = vi.fn().mockResolvedValue(mockResponse);

      const result = await ModelDiscoveryService.fetchModels('http://localhost:11434');

      expect(result.success).toBe(false);
      expect(result.error).toContain('Invalid response format');
    });

    it('should handle server errors', async () => {
      const mockResponse = {
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
      };

      global.fetch = vi.fn().mockResolvedValue(mockResponse);

      const result = await ModelDiscoveryService.fetchModels('http://localhost:11434');

      expect(result.success).toBe(false);
      expect(result.error).toContain('500');
    });

    it('should handle network errors', async () => {
      global.fetch = vi.fn().mockRejectedValue(new Error('ENOTFOUND'));

      const result = await ModelDiscoveryService.fetchModels('http://localhost:11434');

      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('should handle SSL certificate errors', async () => {
      global.fetch = vi.fn().mockRejectedValue(new Error('certificate error'));

      const result = await ModelDiscoveryService.fetchModels('http://localhost:11434');

      expect(result.success).toBe(false);
      expect(result.error).toContain('SSL certificate');
    });
  });

  describe('fetchModelsFromMultiple', () => {
    it('should fetch from multiple endpoints in parallel', async () => {
      const mockResponse = {
        ok: true,
        json: vi.fn().mockResolvedValue({ data: [{ id: 'model1' }] }),
      };

      global.fetch = vi.fn().mockResolvedValue(mockResponse);

      const endpoints = [
        { baseUrl: 'http://localhost:11434', name: 'ollama' },
        { baseUrl: 'http://localhost:1234', name: 'lmstudio' },
      ];

      const results = await ModelDiscoveryService.fetchModelsFromMultiple(endpoints);

      expect(results.size).toBe(2);
      expect(results.get('ollama')?.success).toBe(true);
      expect(results.get('lmstudio')?.success).toBe(true);
    });

    it('should use baseUrl as key when name not provided', async () => {
      const mockResponse = {
        ok: true,
        json: vi.fn().mockResolvedValue({ data: [] }),
      };

      global.fetch = vi.fn().mockResolvedValue(mockResponse);

      const endpoints = [{ baseUrl: 'http://localhost:11434' }];

      const results = await ModelDiscoveryService.fetchModelsFromMultiple(endpoints);

      expect(results.has('http://localhost:11434')).toBe(true);
    });
  });

  describe('filterModels', () => {
    const testModels: DiscoveredModel[] = [
      { id: 'deepseek-r1:70b', name: 'deepseek-r1:70b' },
      { id: 'qwen2.5:32b', name: 'qwen2.5:32b' },
      { id: 'llama3:8b', name: 'llama3:8b' },
      { id: 'mistral:7b', name: 'mistral:7b' },
    ];

    it('should filter by regex pattern', () => {
      const result = ModelDiscoveryService.filterModels(testModels, {
        pattern: /deepseek/,
      });

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('deepseek-r1:70b');
    });

    it('should filter by includes', () => {
      const result = ModelDiscoveryService.filterModels(testModels, {
        includes: ['qwen', 'llama'],
      });

      expect(result).toHaveLength(2);
    });

    it('should filter by excludes', () => {
      const result = ModelDiscoveryService.filterModels(testModels, {
        excludes: ['7b', '8b'],
      });

      expect(result).toHaveLength(2);
      expect(result.map((m) => m.id)).toContain('deepseek-r1:70b');
      expect(result.map((m) => m.id)).toContain('qwen2.5:32b');
    });

    it('should combine multiple filters', () => {
      const result = ModelDiscoveryService.filterModels(testModels, {
        includes: ['deepseek', 'qwen'],
        excludes: ['32b'],
      });

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('deepseek-r1:70b');
    });
  });

  describe('suggestModelsForScenarios', () => {
    const testModels: DiscoveredModel[] = [
      { id: 'deepseek-r1:70b', name: 'deepseek-r1:70b' },
      { id: 'qwq:32b', name: 'qwq:32b' },
      { id: 'llama3:8b', name: 'llama3:8b' },
      { id: 'mistral:7b', name: 'mistral:7b' },
      { id: 'qwen2.5-128k:32b', name: 'qwen2.5-128k:32b' },
      { id: 'phi3-mini:3.8b', name: 'phi3-mini:3.8b' },
    ];

    it('should suggest all models for default', () => {
      const suggestions = ModelDiscoveryService.suggestModelsForScenarios(testModels);

      expect(suggestions.default).toHaveLength(6);
    });

    it('should suggest reasoning models for think', () => {
      const suggestions = ModelDiscoveryService.suggestModelsForScenarios(testModels);

      expect(suggestions.think.map((m) => m.id)).toContain('deepseek-r1:70b');
      expect(suggestions.think.map((m) => m.id)).toContain('qwq:32b');
    });

    it('should suggest smaller models for background', () => {
      const suggestions = ModelDiscoveryService.suggestModelsForScenarios(testModels);

      expect(suggestions.background.map((m) => m.id)).toContain('llama3:8b');
      expect(suggestions.background.map((m) => m.id)).toContain('mistral:7b');
      expect(suggestions.background.map((m) => m.id)).toContain('phi3-mini:3.8b');
    });

    it('should suggest long context models', () => {
      const suggestions = ModelDiscoveryService.suggestModelsForScenarios(testModels);

      expect(suggestions.longContext.map((m) => m.id)).toContain('qwen2.5-128k:32b');
    });
  });

  describe('detectServerType', () => {
    it('should detect ollama from port', async () => {
      const mockResponse = {
        ok: true,
        json: vi.fn().mockResolvedValue({ data: [] }),
        headers: new Map(),
      };
      mockResponse.headers.get = vi.fn().mockReturnValue(null);

      global.fetch = vi.fn().mockResolvedValue(mockResponse);

      const result = await ModelDiscoveryService.detectServerType(
        'http://localhost:11434'
      );

      expect(result).toBe('ollama');
    });

    it('should detect lmstudio from port', async () => {
      const mockResponse = {
        ok: true,
        json: vi.fn().mockResolvedValue({ data: [] }),
        headers: new Map(),
      };
      mockResponse.headers.get = vi.fn().mockReturnValue(null);

      global.fetch = vi.fn().mockResolvedValue(mockResponse);

      const result = await ModelDiscoveryService.detectServerType(
        'http://localhost:1234'
      );

      expect(result).toBe('lmstudio');
    });

    it('should detect openai from domain', async () => {
      const mockResponse = {
        ok: true,
        json: vi.fn().mockResolvedValue({ data: [] }),
        headers: new Map(),
      };
      mockResponse.headers.get = vi.fn().mockReturnValue(null);

      global.fetch = vi.fn().mockResolvedValue(mockResponse);

      const result = await ModelDiscoveryService.detectServerType(
        'https://api.openai.com/v1'
      );

      expect(result).toBe('openai');
    });

    it('should return unknown on error', async () => {
      global.fetch = vi.fn().mockRejectedValue(new Error('Network error'));

      const result = await ModelDiscoveryService.detectServerType(
        'http://localhost:8080'
      );

      expect(result).toBe('unknown');
    });

    it('should return unknown for unrecognized endpoints', async () => {
      const mockResponse = {
        ok: true,
        json: vi.fn().mockResolvedValue({ data: [] }),
        headers: new Map(),
      };
      mockResponse.headers.get = vi.fn().mockReturnValue(null);

      global.fetch = vi.fn().mockResolvedValue(mockResponse);

      const result = await ModelDiscoveryService.detectServerType(
        'http://localhost:8080'
      );

      expect(result).toBe('unknown');
    });
  });
});
