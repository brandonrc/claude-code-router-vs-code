/**
 * Unit tests for sensitiveFields module
 */

import { describe, it, expect } from 'vitest';
import {
  isSensitiveField,
  isEnvPlaceholder,
  extractEnvVarName,
  generateEnvVarName,
  sanitizeConfig,
  sanitizeConfigSync,
  fillSensitiveInputs,
} from '../../../../src/core/preset/sensitiveFields';

describe('sensitiveFields', () => {
  describe('isSensitiveField', () => {
    it('should detect api_key field', () => {
      expect(isSensitiveField('api_key')).toBe(true);
      expect(isSensitiveField('API_KEY')).toBe(true);
      expect(isSensitiveField('apiKey')).toBe(true);
      expect(isSensitiveField('APIKEY')).toBe(true);
    });

    it('should detect secret fields', () => {
      expect(isSensitiveField('secret')).toBe(true);
      expect(isSensitiveField('SECRET')).toBe(true);
      expect(isSensitiveField('api_secret')).toBe(true);
    });

    it('should detect token fields', () => {
      expect(isSensitiveField('token')).toBe(true);
      expect(isSensitiveField('TOKEN')).toBe(true);
      expect(isSensitiveField('auth_token')).toBe(true);
    });

    it('should detect password fields', () => {
      expect(isSensitiveField('password')).toBe(true);
      expect(isSensitiveField('PASSWORD')).toBe(true);
      expect(isSensitiveField('passwd')).toBe(true);
    });

    it('should detect key fields', () => {
      expect(isSensitiveField('private_key')).toBe(true);
      expect(isSensitiveField('privateKey')).toBe(true);
      expect(isSensitiveField('access_key')).toBe(true);
      expect(isSensitiveField('accessKey')).toBe(true);
    });

    it('should not detect non-sensitive fields', () => {
      expect(isSensitiveField('name')).toBe(false);
      expect(isSensitiveField('url')).toBe(false);
      expect(isSensitiveField('model')).toBe(false);
      expect(isSensitiveField('description')).toBe(false);
    });
  });

  describe('isEnvPlaceholder', () => {
    it('should detect ${VAR} format', () => {
      expect(isEnvPlaceholder('${MY_VAR}')).toBe(true);
      expect(isEnvPlaceholder('${API_KEY}')).toBe(true);
      expect(isEnvPlaceholder('${TEST_123}')).toBe(true);
    });

    it('should detect $VAR format', () => {
      expect(isEnvPlaceholder('$MY_VAR')).toBe(true);
      expect(isEnvPlaceholder('$API_KEY')).toBe(true);
      expect(isEnvPlaceholder('$TEST_123')).toBe(true);
    });

    it('should not detect non-placeholders', () => {
      expect(isEnvPlaceholder('sk-123456')).toBe(false);
      expect(isEnvPlaceholder('my-value')).toBe(false);
      expect(isEnvPlaceholder('')).toBe(false);
      expect(isEnvPlaceholder(123)).toBe(false);
      expect(isEnvPlaceholder(null)).toBe(false);
    });

    it('should handle whitespace', () => {
      expect(isEnvPlaceholder('  ${MY_VAR}  ')).toBe(true);
      expect(isEnvPlaceholder('  $MY_VAR  ')).toBe(true);
    });
  });

  describe('extractEnvVarName', () => {
    it('should extract from ${VAR} format', () => {
      expect(extractEnvVarName('${MY_VAR}')).toBe('MY_VAR');
      expect(extractEnvVarName('${API_KEY}')).toBe('API_KEY');
    });

    it('should extract from $VAR format', () => {
      expect(extractEnvVarName('$MY_VAR')).toBe('MY_VAR');
      expect(extractEnvVarName('$API_KEY')).toBe('API_KEY');
    });

    it('should return null for invalid formats', () => {
      expect(extractEnvVarName('sk-123456')).toBe(null);
      expect(extractEnvVarName('my-value')).toBe(null);
      expect(extractEnvVarName('')).toBe(null);
    });
  });

  describe('generateEnvVarName', () => {
    it('should generate correct env var name', () => {
      expect(generateEnvVarName('provider', 'openai', 'api_key')).toBe(
        'OPENAI_API_KEY'
      );
      expect(generateEnvVarName('transformer', 'custom', 'secret')).toBe(
        'CUSTOM_SECRET'
      );
    });

    it('should handle special characters', () => {
      expect(generateEnvVarName('global', 'my-provider', 'api-key')).toBe(
        'MY_PROVIDER_API_KEY'
      );
    });

    it('should avoid duplication when prefix equals field', () => {
      expect(generateEnvVarName('global', 'API_KEY', 'API_KEY')).toBe('API_KEY');
    });
  });

  describe('sanitizeConfig', () => {
    it('should sanitize api_key fields', async () => {
      const config = {
        Providers: [
          {
            name: 'openai',
            api_key: 'sk-123456',
            api_base_url: 'https://api.openai.com',
          },
        ],
      };

      const result = await sanitizeConfig(config);

      expect(result.sanitizedCount).toBe(1);
      expect(result.sanitizedConfig.Providers[0].api_key).toMatch(/^\$\{.+\}$/);
      expect(result.sanitizedConfig.Providers[0].api_base_url).toBe(
        'https://api.openai.com'
      );
    });

    it('should keep existing env placeholders', async () => {
      const config = {
        api_key: '${MY_API_KEY}',
        secret: '$MY_SECRET',
      };

      const result = await sanitizeConfig(config);

      expect(result.sanitizedCount).toBe(0);
      expect(result.sanitizedConfig.api_key).toBe('${MY_API_KEY}');
      expect(result.sanitizedConfig.secret).toBe('$MY_SECRET');
    });

    it('should handle nested objects', async () => {
      const config = {
        provider: {
          auth: {
            api_key: 'secret-key',
            token: 'my-token',
          },
        },
      };

      const result = await sanitizeConfig(config);

      expect(result.sanitizedCount).toBe(2);
      expect(result.sanitizedConfig.provider.auth.api_key).toMatch(
        /^\$\{.+\}$/
      );
      expect(result.sanitizedConfig.provider.auth.token).toMatch(/^\$\{.+\}$/);
    });

    it('should handle arrays', async () => {
      const config = {
        items: [{ api_key: 'key1' }, { api_key: 'key2' }],
      };

      const result = await sanitizeConfig(config);

      expect(result.sanitizedCount).toBe(2);
      expect(result.sanitizedConfig.items[0].api_key).toMatch(/^\$\{.+\}$/);
      expect(result.sanitizedConfig.items[1].api_key).toMatch(/^\$\{.+\}$/);
    });

    it('should not modify original config', async () => {
      const config = {
        api_key: 'my-secret-key',
      };

      await sanitizeConfig(config);

      expect(config.api_key).toBe('my-secret-key');
    });
  });

  describe('sanitizeConfigSync', () => {
    it('should work synchronously', () => {
      const config = {
        api_key: 'my-key',
      };

      const result = sanitizeConfigSync(config);

      expect(result.sanitizedCount).toBe(1);
      expect(result.sanitizedConfig.api_key).toMatch(/^\$\{.+\}$/);
    });
  });

  describe('fillSensitiveInputs', () => {
    it('should fill env placeholders with values', () => {
      const config = {
        api_key: '${API_KEY}',
        url: 'https://api.example.com',
      };

      const inputs = {
        api_key: 'my-actual-key',
      };

      const result = fillSensitiveInputs(config, inputs);

      expect(result.api_key).toBe('my-actual-key');
      expect(result.url).toBe('https://api.example.com');
    });

    it('should keep placeholder if no input provided', () => {
      const config = {
        api_key: '${API_KEY}',
        secret: '${SECRET}',
      };

      const inputs = {
        api_key: 'my-key',
        // secret not provided
      };

      const result = fillSensitiveInputs(config, inputs);

      expect(result.api_key).toBe('my-key');
      expect(result.secret).toBe('${SECRET}');
    });

    it('should handle nested objects', () => {
      const config = {
        provider: {
          api_key: '${PROVIDER_API_KEY}',
        },
      };

      const inputs = {
        'provider.api_key': 'nested-key',
      };

      const result = fillSensitiveInputs(config, inputs);

      expect(result.provider.api_key).toBe('nested-key');
    });

    it('should handle arrays', () => {
      const config = {
        items: [{ api_key: '${KEY_0}' }, { api_key: '${KEY_1}' }],
      };

      const inputs = {
        'items[0].api_key': 'key-0',
        'items[1].api_key': 'key-1',
      };

      const result = fillSensitiveInputs(config, inputs);

      expect(result.items[0].api_key).toBe('key-0');
      expect(result.items[1].api_key).toBe('key-1');
    });

    it('should not modify original config', () => {
      const config = {
        api_key: '${API_KEY}',
      };

      const inputs = {
        api_key: 'filled-key',
      };

      fillSensitiveInputs(config, inputs);

      expect(config.api_key).toBe('${API_KEY}');
    });
  });
});
