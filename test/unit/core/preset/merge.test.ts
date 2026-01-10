/**
 * Unit tests for merge module
 */

import { describe, it, expect, vi } from 'vitest';
import {
  mergeConfig,
  mergeConfigSync,
  MergeStrategy,
  type MergeCallbacks,
} from '../../../../src/core/preset/merge';
import type { Provider, RouterConfig, TransformerConfig } from '../../../../src/core/types';

describe('merge', () => {
  describe('mergeConfigSync', () => {
    describe('Providers merging', () => {
      it('should add new providers', () => {
        const baseConfig = {
          Providers: [
            { name: 'openai', api_key: 'key1', api_base_url: 'url1', models: [] },
          ],
        };

        const presetConfig = {
          Providers: [
            { name: 'anthropic', api_key: 'key2', api_base_url: 'url2', models: [] },
          ],
        };

        const result = mergeConfigSync(baseConfig, presetConfig);

        expect(result.Providers).toHaveLength(2);
        expect(result.Providers.find((p: Provider) => p.name === 'openai')).toBeDefined();
        expect(result.Providers.find((p: Provider) => p.name === 'anthropic')).toBeDefined();
      });

      it('should overwrite existing providers by name', () => {
        const baseConfig = {
          Providers: [
            { name: 'openai', api_key: 'old-key', api_base_url: 'url1', models: [] },
          ],
        };

        const presetConfig = {
          Providers: [
            { name: 'openai', api_key: 'new-key', api_base_url: 'url2', models: ['gpt-4'] },
          ],
        };

        const result = mergeConfigSync(baseConfig, presetConfig, MergeStrategy.OVERWRITE);

        expect(result.Providers).toHaveLength(1);
        expect(result.Providers[0].api_key).toBe('new-key');
        expect(result.Providers[0].api_base_url).toBe('url2');
        expect(result.Providers[0].models).toEqual(['gpt-4']);
      });

      it('should handle empty base providers', () => {
        const baseConfig = {};
        const presetConfig = {
          Providers: [
            { name: 'openai', api_key: 'key', api_base_url: 'url', models: [] },
          ],
        };

        const result = mergeConfigSync(baseConfig, presetConfig);

        expect(result.Providers).toHaveLength(1);
        expect(result.Providers[0].name).toBe('openai');
      });
    });

    describe('Router merging', () => {
      it('should add new router rules', () => {
        const baseConfig = {
          Router: {
            default: 'openai,gpt-4',
          },
        };

        const presetConfig = {
          Router: {
            think: 'anthropic,claude-3',
          },
        };

        const result = mergeConfigSync(baseConfig, presetConfig);

        expect(result.Router.default).toBe('openai,gpt-4');
        expect(result.Router.think).toBe('anthropic,claude-3');
      });

      it('should overwrite existing router rules with overwrite strategy', () => {
        const baseConfig = {
          Router: {
            default: 'openai,gpt-4',
          },
        };

        const presetConfig = {
          Router: {
            default: 'anthropic,claude-3',
          },
        };

        const result = mergeConfigSync(baseConfig, presetConfig, MergeStrategy.OVERWRITE);

        expect(result.Router.default).toBe('anthropic,claude-3');
      });

      it('should keep existing router rules with skip strategy', () => {
        const baseConfig = {
          Router: {
            default: 'openai,gpt-4',
          },
        };

        const presetConfig = {
          Router: {
            default: 'anthropic,claude-3',
          },
        };

        const result = mergeConfigSync(baseConfig, presetConfig, MergeStrategy.SKIP);

        expect(result.Router.default).toBe('openai,gpt-4');
      });

      it('should handle empty base router', () => {
        const baseConfig = {};
        const presetConfig = {
          Router: {
            default: 'openai,gpt-4',
          },
        };

        const result = mergeConfigSync(baseConfig, presetConfig);

        expect(result.Router.default).toBe('openai,gpt-4');
      });

      it('should ignore null/undefined values in preset', () => {
        const baseConfig = {
          Router: {
            default: 'openai,gpt-4',
          },
        };

        const presetConfig = {
          Router: {
            default: null,
            think: undefined,
            background: 'anthropic,claude-3',
          },
        };

        const result = mergeConfigSync(baseConfig, presetConfig);

        expect(result.Router.default).toBe('openai,gpt-4');
        expect(result.Router.background).toBe('anthropic,claude-3');
      });
    });

    describe('Transformers merging', () => {
      it('should add new transformers', () => {
        const baseConfig = {
          transformers: [
            { path: '/path/a', use: ['trans1'] },
          ],
        };

        const presetConfig = {
          transformers: [
            { path: '/path/b', use: ['trans2'] },
          ],
        };

        const result = mergeConfigSync(baseConfig, presetConfig);

        expect(result.transformers).toHaveLength(2);
      });

      it('should overwrite transformers with same path', () => {
        const baseConfig = {
          transformers: [
            { path: '/path/a', use: ['old-trans'] },
          ],
        };

        const presetConfig = {
          transformers: [
            { path: '/path/a', use: ['new-trans'] },
          ],
        };

        const result = mergeConfigSync(baseConfig, presetConfig, MergeStrategy.OVERWRITE);

        expect(result.transformers).toHaveLength(1);
        expect(result.transformers[0].use).toEqual(['new-trans']);
      });

      it('should add transformers without path directly', () => {
        const baseConfig = {
          transformers: [
            { path: '/path/a', use: ['trans1'] },
          ],
        };

        const presetConfig = {
          transformers: [
            { use: ['global-trans'] },
          ],
        };

        const result = mergeConfigSync(baseConfig, presetConfig);

        expect(result.transformers).toHaveLength(2);
      });

      it('should handle empty transformers', () => {
        const baseConfig = {
          transformers: [],
        };

        const presetConfig = {
          transformers: [
            { path: '/path/a', use: ['trans1'] },
          ],
        };

        const result = mergeConfigSync(baseConfig, presetConfig);

        expect(result.transformers).toHaveLength(1);
      });
    });

    describe('Other config merging', () => {
      it('should add new top-level config', () => {
        const baseConfig = {
          LOG: true,
        };

        const presetConfig = {
          PORT: 8080,
        };

        const result = mergeConfigSync(baseConfig, presetConfig);

        expect(result.LOG).toBe(true);
        expect(result.PORT).toBe(8080);
      });

      it('should overwrite existing config with overwrite strategy', () => {
        const baseConfig = {
          PORT: 3000,
        };

        const presetConfig = {
          PORT: 8080,
        };

        const result = mergeConfigSync(baseConfig, presetConfig, MergeStrategy.OVERWRITE);

        expect(result.PORT).toBe(8080);
      });

      it('should keep existing config with skip strategy', () => {
        const baseConfig = {
          PORT: 3000,
        };

        const presetConfig = {
          PORT: 8080,
        };

        const result = mergeConfigSync(baseConfig, presetConfig, MergeStrategy.SKIP);

        expect(result.PORT).toBe(3000);
      });

      it('should not include excluded keys', () => {
        const baseConfig = {
          Providers: [],
          Router: {},
          transformers: [],
        };

        const presetConfig = {
          Providers: [{ name: 'test', api_key: '', api_base_url: '', models: [] }],
          Router: { default: 'test' },
          transformers: [{ use: ['trans'] }],
          extra: 'value',
        };

        const result = mergeConfigSync(baseConfig, presetConfig);

        // These should be handled by their specific merge logic
        expect(result.Providers).toHaveLength(1);
        expect(result.Router.default).toBe('test');
        expect(result.transformers).toHaveLength(1);
        expect(result.extra).toBe('value');
      });
    });
  });

  describe('mergeConfig (async)', () => {
    it('should work with ask strategy and callbacks', async () => {
      const baseConfig = {
        Router: {
          default: 'old-value',
        },
      };

      const presetConfig = {
        Router: {
          default: 'new-value',
        },
      };

      const callbacks: MergeCallbacks = {
        onRouterConflict: vi.fn().mockResolvedValue(true),
      };

      const result = await mergeConfig(
        baseConfig,
        presetConfig,
        MergeStrategy.ASK,
        callbacks
      );

      expect(callbacks.onRouterConflict).toHaveBeenCalledWith(
        'default',
        'old-value',
        'new-value'
      );
      expect(result.Router.default).toBe('new-value');
    });

    it('should keep value when callback returns false', async () => {
      const baseConfig = {
        Router: {
          default: 'old-value',
        },
      };

      const presetConfig = {
        Router: {
          default: 'new-value',
        },
      };

      const callbacks: MergeCallbacks = {
        onRouterConflict: vi.fn().mockResolvedValue(false),
      };

      const result = await mergeConfig(
        baseConfig,
        presetConfig,
        MergeStrategy.ASK,
        callbacks
      );

      expect(result.Router.default).toBe('old-value');
    });

    it('should handle transformer conflicts with callback', async () => {
      const baseConfig = {
        transformers: [
          { path: '/path/a', use: ['old'] },
        ],
      };

      const presetConfig = {
        transformers: [
          { path: '/path/a', use: ['new'] },
        ],
      };

      const callbacks: MergeCallbacks = {
        onTransformerConflict: vi.fn().mockResolvedValue('overwrite'),
      };

      const result = await mergeConfig(
        baseConfig,
        presetConfig,
        MergeStrategy.ASK,
        callbacks
      );

      expect(callbacks.onTransformerConflict).toHaveBeenCalledWith('/path/a');
      expect(result.transformers[0].use).toEqual(['new']);
    });

    it('should keep transformer when callback returns keep', async () => {
      const baseConfig = {
        transformers: [
          { path: '/path/a', use: ['old'] },
        ],
      };

      const presetConfig = {
        transformers: [
          { path: '/path/a', use: ['new'] },
        ],
      };

      const callbacks: MergeCallbacks = {
        onTransformerConflict: vi.fn().mockResolvedValue('keep'),
      };

      const result = await mergeConfig(
        baseConfig,
        presetConfig,
        MergeStrategy.ASK,
        callbacks
      );

      expect(result.transformers[0].use).toEqual(['old']);
    });

    it('should handle config conflicts with callback', async () => {
      const baseConfig = {
        PORT: 3000,
      };

      const presetConfig = {
        PORT: 8080,
      };

      const callbacks: MergeCallbacks = {
        onConfigConflict: vi.fn().mockResolvedValue(true),
      };

      const result = await mergeConfig(
        baseConfig,
        presetConfig,
        MergeStrategy.ASK,
        callbacks
      );

      expect(callbacks.onConfigConflict).toHaveBeenCalledWith('PORT');
      expect(result.PORT).toBe(8080);
    });

    it('should work without callbacks', async () => {
      const baseConfig = {
        Router: {
          default: 'old-value',
        },
      };

      const presetConfig = {
        Router: {
          default: 'new-value',
          think: 'new-think',
        },
      };

      const result = await mergeConfig(baseConfig, presetConfig, MergeStrategy.OVERWRITE);

      expect(result.Router.default).toBe('new-value');
      expect(result.Router.think).toBe('new-think');
    });
  });

  describe('edge cases', () => {
    it('should handle empty configs', () => {
      const result = mergeConfigSync({}, {});
      expect(result).toEqual({});
    });

    it('should handle null preset values gracefully', () => {
      const baseConfig = {
        Router: { default: 'value' },
      };

      const presetConfig = {
        Router: null,
      };

      const result = mergeConfigSync(baseConfig, presetConfig as any);
      expect(result.Router).toEqual({ default: 'value' });
    });

    it('should preserve base config when preset has no matching keys', () => {
      const baseConfig = {
        Providers: [{ name: 'test', api_key: '', api_base_url: '', models: [] }],
        Router: { default: 'value' },
        extra: 'data',
      };

      const presetConfig = {
        newKey: 'newValue',
      };

      const result = mergeConfigSync(baseConfig, presetConfig);

      expect(result.Providers).toEqual(baseConfig.Providers);
      expect(result.Router).toEqual(baseConfig.Router);
      expect(result.extra).toBe('data');
      expect(result.newKey).toBe('newValue');
    });
  });
});
