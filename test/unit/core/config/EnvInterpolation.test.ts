// Unit tests for EnvInterpolation module
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  interpolateString,
  interpolateEnvVars,
  hasEnvVarReference,
  extractEnvVarNames,
  extractAllEnvVarNames,
  validateEnvVars,
} from '../../../../src/core/config/EnvInterpolation';

describe('EnvInterpolation', () => {
  // Store original env values
  const originalEnv = { ...process.env };

  beforeEach(() => {
    // Set up test environment variables
    process.env.TEST_API_KEY = 'test-key-123';
    process.env.TEST_BASE_URL = 'https://api.example.com';
    process.env.TEST_SECRET = 'super-secret';
    process.env.EMPTY_VAR = '';
  });

  afterEach(() => {
    // Restore original env
    process.env = { ...originalEnv };
  });

  describe('interpolateString', () => {
    it('should replace $VAR_NAME syntax', () => {
      const result = interpolateString('Bearer $TEST_API_KEY');
      expect(result).toBe('Bearer test-key-123');
    });

    it('should replace ${VAR_NAME} syntax', () => {
      const result = interpolateString('Bearer ${TEST_API_KEY}');
      expect(result).toBe('Bearer test-key-123');
    });

    it('should handle multiple variables in one string', () => {
      const result = interpolateString(
        '$TEST_BASE_URL/auth?key=$TEST_API_KEY'
      );
      expect(result).toBe('https://api.example.com/auth?key=test-key-123');
    });

    it('should handle mixed syntax', () => {
      const result = interpolateString('${TEST_BASE_URL} and $TEST_API_KEY');
      expect(result).toBe('https://api.example.com and test-key-123');
    });

    it('should keep original reference for undefined variables', () => {
      const result = interpolateString('$UNDEFINED_VARIABLE');
      expect(result).toBe('$UNDEFINED_VARIABLE');
    });

    it('should keep ${VAR} reference for undefined variables', () => {
      const result = interpolateString('${UNDEFINED_VARIABLE}');
      expect(result).toBe('${UNDEFINED_VARIABLE}');
    });

    it('should replace undefined with empty string when replaceUndefined is true', () => {
      const result = interpolateString('value: $UNDEFINED_VARIABLE', {
        replaceUndefined: true,
      });
      expect(result).toBe('value: ');
    });

    it('should use custom default value when provided', () => {
      const result = interpolateString('$UNDEFINED_VARIABLE', {
        replaceUndefined: true,
        defaultValue: 'default',
      });
      expect(result).toBe('default');
    });

    it('should use custom env object', () => {
      const customEnv = { CUSTOM_VAR: 'custom-value' };
      const result = interpolateString('$CUSTOM_VAR', { env: customEnv });
      expect(result).toBe('custom-value');
    });

    it('should handle empty string values', () => {
      const result = interpolateString('value:$EMPTY_VAR:end');
      expect(result).toBe('value::end');
    });

    it('should not replace lowercase variable names', () => {
      // The regex only matches uppercase
      const result = interpolateString('$lowercase_var');
      expect(result).toBe('$lowercase_var');
    });

    it('should handle variables with numbers', () => {
      process.env.VAR_123 = 'numbered';
      const result = interpolateString('$VAR_123');
      expect(result).toBe('numbered');
    });

    it('should handle variable at start of string', () => {
      const result = interpolateString('$TEST_API_KEY is the key');
      expect(result).toBe('test-key-123 is the key');
    });

    it('should handle variable at end of string', () => {
      const result = interpolateString('The key is $TEST_API_KEY');
      expect(result).toBe('The key is test-key-123');
    });

    it('should return unchanged string with no variables', () => {
      const result = interpolateString('plain text without variables');
      expect(result).toBe('plain text without variables');
    });
  });

  describe('interpolateEnvVars', () => {
    it('should interpolate string values', () => {
      const result = interpolateEnvVars('$TEST_API_KEY');
      expect(result).toBe('test-key-123');
    });

    it('should interpolate values in objects', () => {
      const config = {
        apiKey: '$TEST_API_KEY',
        baseUrl: '${TEST_BASE_URL}',
      };
      const result = interpolateEnvVars(config);
      expect(result).toEqual({
        apiKey: 'test-key-123',
        baseUrl: 'https://api.example.com',
      });
    });

    it('should interpolate values in arrays', () => {
      const config = ['$TEST_API_KEY', '${TEST_BASE_URL}'];
      const result = interpolateEnvVars(config);
      expect(result).toEqual(['test-key-123', 'https://api.example.com']);
    });

    it('should handle nested objects', () => {
      const config = {
        provider: {
          auth: {
            key: '$TEST_API_KEY',
          },
          url: '$TEST_BASE_URL',
        },
      };
      const result = interpolateEnvVars(config);
      expect(result).toEqual({
        provider: {
          auth: {
            key: 'test-key-123',
          },
          url: 'https://api.example.com',
        },
      });
    });

    it('should handle arrays in objects', () => {
      const config = {
        keys: ['$TEST_API_KEY', '$TEST_SECRET'],
        urls: ['${TEST_BASE_URL}/v1', '${TEST_BASE_URL}/v2'],
      };
      const result = interpolateEnvVars(config);
      expect(result).toEqual({
        keys: ['test-key-123', 'super-secret'],
        urls: ['https://api.example.com/v1', 'https://api.example.com/v2'],
      });
    });

    it('should preserve non-string primitive values', () => {
      const config = {
        port: 3000,
        enabled: true,
        ratio: 1.5,
        nothing: null,
      };
      const result = interpolateEnvVars(config);
      expect(result).toEqual(config);
    });

    it('should handle mixed content objects', () => {
      const config = {
        name: 'MyProvider',
        apiKey: '$TEST_API_KEY',
        port: 8080,
        enabled: true,
        endpoints: ['$TEST_BASE_URL/api'],
      };
      const result = interpolateEnvVars(config);
      expect(result).toEqual({
        name: 'MyProvider',
        apiKey: 'test-key-123',
        port: 8080,
        enabled: true,
        endpoints: ['https://api.example.com/api'],
      });
    });

    it('should not mutate the original object', () => {
      const original = { key: '$TEST_API_KEY' };
      const result = interpolateEnvVars(original);
      expect(original.key).toBe('$TEST_API_KEY');
      expect(result.key).toBe('test-key-123');
    });

    it('should handle empty objects and arrays', () => {
      expect(interpolateEnvVars({})).toEqual({});
      expect(interpolateEnvVars([])).toEqual([]);
    });

    it('should pass options through for nested interpolation', () => {
      const config = {
        key: '$UNDEFINED_VAR',
      };
      const result = interpolateEnvVars(config, {
        replaceUndefined: true,
        defaultValue: 'fallback',
      });
      expect(result).toEqual({ key: 'fallback' });
    });
  });

  describe('hasEnvVarReference', () => {
    it('should return true for $VAR syntax', () => {
      expect(hasEnvVarReference('$TEST_VAR')).toBe(true);
    });

    it('should return true for ${VAR} syntax', () => {
      expect(hasEnvVarReference('${TEST_VAR}')).toBe(true);
    });

    it('should return true for string with env var in middle', () => {
      expect(hasEnvVarReference('prefix $VAR suffix')).toBe(true);
    });

    it('should return false for plain text', () => {
      expect(hasEnvVarReference('plain text')).toBe(false);
    });

    it('should return false for empty string', () => {
      expect(hasEnvVarReference('')).toBe(false);
    });

    it('should return false for lowercase variables', () => {
      expect(hasEnvVarReference('$lowercase')).toBe(false);
    });

    it('should handle multiple calls consistently', () => {
      // Test that regex lastIndex doesn't cause issues
      expect(hasEnvVarReference('$VAR')).toBe(true);
      expect(hasEnvVarReference('$VAR')).toBe(true);
      expect(hasEnvVarReference('plain')).toBe(false);
      expect(hasEnvVarReference('$VAR')).toBe(true);
    });
  });

  describe('extractEnvVarNames', () => {
    it('should extract single $VAR name', () => {
      const names = extractEnvVarNames('$API_KEY');
      expect(names).toEqual(['API_KEY']);
    });

    it('should extract single ${VAR} name', () => {
      const names = extractEnvVarNames('${SECRET_KEY}');
      expect(names).toEqual(['SECRET_KEY']);
    });

    it('should extract multiple variable names', () => {
      const names = extractEnvVarNames('$API_KEY and ${BASE_URL}');
      expect(names).toContain('API_KEY');
      expect(names).toContain('BASE_URL');
      expect(names).toHaveLength(2);
    });

    it('should return unique names only', () => {
      const names = extractEnvVarNames('$VAR and $VAR again');
      expect(names).toEqual(['VAR']);
    });

    it('should return empty array for no variables', () => {
      const names = extractEnvVarNames('plain text');
      expect(names).toEqual([]);
    });

    it('should handle variables with numbers', () => {
      const names = extractEnvVarNames('$VAR_1 and $VAR_2');
      expect(names).toContain('VAR_1');
      expect(names).toContain('VAR_2');
    });
  });

  describe('extractAllEnvVarNames', () => {
    it('should extract from string', () => {
      const names = extractAllEnvVarNames('$API_KEY');
      expect(names).toEqual(['API_KEY']);
    });

    it('should extract from object', () => {
      const names = extractAllEnvVarNames({
        key: '$API_KEY',
        url: '${BASE_URL}',
      });
      expect(names).toContain('API_KEY');
      expect(names).toContain('BASE_URL');
    });

    it('should extract from nested objects', () => {
      const names = extractAllEnvVarNames({
        level1: {
          level2: {
            key: '$DEEP_VAR',
          },
        },
      });
      expect(names).toEqual(['DEEP_VAR']);
    });

    it('should extract from arrays', () => {
      const names = extractAllEnvVarNames(['$VAR1', '$VAR2']);
      expect(names).toContain('VAR1');
      expect(names).toContain('VAR2');
    });

    it('should extract from mixed structures', () => {
      const names = extractAllEnvVarNames({
        strings: ['$ARRAY_VAR'],
        nested: { key: '$NESTED_VAR' },
        direct: '$DIRECT_VAR',
      });
      expect(names).toContain('ARRAY_VAR');
      expect(names).toContain('NESTED_VAR');
      expect(names).toContain('DIRECT_VAR');
    });

    it('should return unique names', () => {
      const names = extractAllEnvVarNames({
        key1: '$SAME_VAR',
        key2: '$SAME_VAR',
      });
      expect(names).toEqual(['SAME_VAR']);
    });

    it('should handle non-string primitives', () => {
      const names = extractAllEnvVarNames({
        num: 123,
        bool: true,
        nil: null,
      });
      expect(names).toEqual([]);
    });
  });

  describe('validateEnvVars', () => {
    it('should return valid when all vars are set', () => {
      const result = validateEnvVars({
        key: '$TEST_API_KEY',
        url: '${TEST_BASE_URL}',
      });
      expect(result.valid).toBe(true);
      expect(result.missing).toEqual([]);
      expect(result.found).toContain('TEST_API_KEY');
      expect(result.found).toContain('TEST_BASE_URL');
    });

    it('should return invalid when some vars are missing', () => {
      const result = validateEnvVars({
        key: '$TEST_API_KEY',
        missing: '$UNDEFINED_VAR',
      });
      expect(result.valid).toBe(false);
      expect(result.missing).toEqual(['UNDEFINED_VAR']);
      expect(result.found).toEqual(['TEST_API_KEY']);
    });

    it('should return valid for no variables', () => {
      const result = validateEnvVars({ key: 'plain-value' });
      expect(result.valid).toBe(true);
      expect(result.missing).toEqual([]);
      expect(result.found).toEqual([]);
    });

    it('should use custom env for validation', () => {
      const result = validateEnvVars(
        { key: '$CUSTOM_VAR' },
        { env: { CUSTOM_VAR: 'value' } }
      );
      expect(result.valid).toBe(true);
      expect(result.found).toEqual(['CUSTOM_VAR']);
    });

    it('should handle nested structures', () => {
      const result = validateEnvVars({
        nested: {
          key: '$TEST_API_KEY',
          missing: '$NOT_SET',
        },
      });
      expect(result.valid).toBe(false);
      expect(result.missing).toEqual(['NOT_SET']);
      expect(result.found).toEqual(['TEST_API_KEY']);
    });
  });

  describe('edge cases', () => {
    it('should handle deeply nested structures', () => {
      const deep = {
        l1: {
          l2: {
            l3: {
              l4: {
                l5: '$TEST_API_KEY',
              },
            },
          },
        },
      };
      const result = interpolateEnvVars(deep);
      expect(result.l1.l2.l3.l4.l5).toBe('test-key-123');
    });

    it('should handle array of objects', () => {
      const arr = [
        { name: 'provider1', key: '$TEST_API_KEY' },
        { name: 'provider2', key: '$TEST_SECRET' },
      ];
      const result = interpolateEnvVars(arr);
      expect(result[0].key).toBe('test-key-123');
      expect(result[1].key).toBe('super-secret');
    });

    it('should handle special characters in values', () => {
      process.env.SPECIAL_CHARS = 'value with $pecial & <chars>';
      const result = interpolateString('$SPECIAL_CHARS');
      expect(result).toBe('value with $pecial & <chars>');
    });

    it('should handle URL-like values', () => {
      const result = interpolateString('${TEST_BASE_URL}/api/v1/users');
      expect(result).toBe('https://api.example.com/api/v1/users');
    });

    it('should handle JSON-like strings', () => {
      process.env.JSON_VAL = '{"key":"value"}';
      const result = interpolateString('$JSON_VAL');
      expect(result).toBe('{"key":"value"}');
    });
  });
});
