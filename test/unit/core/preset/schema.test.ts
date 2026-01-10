/**
 * Unit tests for schema module
 */

import { describe, it, expect } from 'vitest';
import {
  parseFieldPath,
  getValueByPath,
  setValueByPath,
  evaluateCondition,
  evaluateConditions,
  shouldShowField,
  getDynamicOptions,
  resolveOptions,
  replaceTemplateVariables,
  applyUserInputs,
  validateInput,
  getDefaultValue,
  sortFieldsByDependencies,
  buildDependencyGraph,
  getAffectedFields,
  loadConfigFromManifest,
} from '../../../../src/core/preset/schema';
import type {
  Condition,
  RequiredInput,
  PresetFile,
  ManifestFile,
  UserInputValues,
} from '../../../../src/core/types';

describe('schema', () => {
  describe('parseFieldPath', () => {
    it('should parse simple field path', () => {
      expect(parseFieldPath('name')).toEqual(['name']);
      expect(parseFieldPath('api_key')).toEqual(['api_key']);
    });

    it('should parse nested field path', () => {
      expect(parseFieldPath('Providers.name')).toEqual(['Providers', 'name']);
      expect(parseFieldPath('a.b.c')).toEqual(['a', 'b', 'c']);
    });

    it('should parse array index path', () => {
      expect(parseFieldPath('Providers[0]')).toEqual(['Providers', '0']);
      expect(parseFieldPath('items[1].name')).toEqual(['items', '1', 'name']);
    });

    it('should parse complex path', () => {
      expect(parseFieldPath('Providers[0].api_key')).toEqual([
        'Providers',
        '0',
        'api_key',
      ]);
    });
  });

  describe('getValueByPath', () => {
    it('should get simple value', () => {
      const obj = { name: 'test' };
      expect(getValueByPath(obj, 'name')).toBe('test');
    });

    it('should get nested value', () => {
      const obj = { provider: { name: 'openai' } };
      expect(getValueByPath(obj, 'provider.name')).toBe('openai');
    });

    it('should get array value', () => {
      const obj = { items: ['a', 'b', 'c'] };
      expect(getValueByPath(obj, 'items[1]')).toBe('b');
    });

    it('should return undefined for missing path', () => {
      const obj = { name: 'test' };
      expect(getValueByPath(obj, 'missing')).toBe(undefined);
      expect(getValueByPath(obj, 'missing.nested')).toBe(undefined);
    });

    it('should handle null/undefined objects', () => {
      expect(getValueByPath(null, 'name')).toBe(undefined);
      expect(getValueByPath(undefined, 'name')).toBe(undefined);
    });
  });

  describe('setValueByPath', () => {
    it('should set simple value', () => {
      const obj: any = {};
      setValueByPath(obj, 'name', 'test');
      expect(obj.name).toBe('test');
    });

    it('should set nested value', () => {
      const obj: any = {};
      setValueByPath(obj, 'provider.name', 'openai');
      expect(obj.provider.name).toBe('openai');
    });

    it('should set array value', () => {
      const obj: any = { items: ['a', 'b', 'c'] };
      setValueByPath(obj, 'items[1]', 'x');
      expect(obj.items[1]).toBe('x');
    });

    it('should create nested structure', () => {
      const obj: any = {};
      setValueByPath(obj, 'a.b.c', 'value');
      expect(obj.a.b.c).toBe('value');
    });
  });

  describe('evaluateCondition', () => {
    const values: UserInputValues = {
      provider: 'openai',
      enabled: true,
      count: 5,
      items: ['a', 'b'],
    };

    it('should evaluate eq condition', () => {
      const condition: Condition = { field: 'provider', operator: 'eq', value: 'openai' };
      expect(evaluateCondition(condition, values)).toBe(true);

      condition.value = 'anthropic';
      expect(evaluateCondition(condition, values)).toBe(false);
    });

    it('should evaluate ne condition', () => {
      const condition: Condition = { field: 'provider', operator: 'ne', value: 'anthropic' };
      expect(evaluateCondition(condition, values)).toBe(true);

      condition.value = 'openai';
      expect(evaluateCondition(condition, values)).toBe(false);
    });

    it('should evaluate gt/gte conditions', () => {
      expect(
        evaluateCondition({ field: 'count', operator: 'gt', value: 3 }, values)
      ).toBe(true);
      expect(
        evaluateCondition({ field: 'count', operator: 'gt', value: 5 }, values)
      ).toBe(false);
      expect(
        evaluateCondition({ field: 'count', operator: 'gte', value: 5 }, values)
      ).toBe(true);
    });

    it('should evaluate lt/lte conditions', () => {
      expect(
        evaluateCondition({ field: 'count', operator: 'lt', value: 10 }, values)
      ).toBe(true);
      expect(
        evaluateCondition({ field: 'count', operator: 'lt', value: 5 }, values)
      ).toBe(false);
      expect(
        evaluateCondition({ field: 'count', operator: 'lte', value: 5 }, values)
      ).toBe(true);
    });

    it('should evaluate in condition', () => {
      expect(
        evaluateCondition(
          { field: 'provider', operator: 'in', value: ['openai', 'anthropic'] },
          values
        )
      ).toBe(true);
      expect(
        evaluateCondition(
          { field: 'provider', operator: 'in', value: ['gemini', 'anthropic'] },
          values
        )
      ).toBe(false);
    });

    it('should evaluate nin condition', () => {
      expect(
        evaluateCondition(
          { field: 'provider', operator: 'nin', value: ['gemini', 'anthropic'] },
          values
        )
      ).toBe(true);
      expect(
        evaluateCondition(
          { field: 'provider', operator: 'nin', value: ['openai', 'anthropic'] },
          values
        )
      ).toBe(false);
    });

    it('should evaluate exists condition', () => {
      expect(
        evaluateCondition({ field: 'provider', operator: 'exists' }, values)
      ).toBe(true);
      expect(
        evaluateCondition({ field: 'missing', operator: 'exists' }, values)
      ).toBe(false);
    });

    it('should default to eq when no operator', () => {
      const condition: Condition = { field: 'provider', operator: 'eq', value: 'openai' };
      expect(evaluateCondition(condition, values)).toBe(true);
    });
  });

  describe('evaluateConditions', () => {
    const values: UserInputValues = {
      provider: 'openai',
      enabled: true,
    };

    it('should return true for null/undefined conditions', () => {
      expect(evaluateConditions(null as any, values)).toBe(true);
      expect(evaluateConditions(undefined as any, values)).toBe(true);
    });

    it('should evaluate single condition', () => {
      const condition: Condition = { field: 'provider', operator: 'eq', value: 'openai' };
      expect(evaluateConditions(condition, values)).toBe(true);
    });

    it('should evaluate multiple conditions with AND logic', () => {
      const conditions: Condition[] = [
        { field: 'provider', operator: 'eq', value: 'openai' },
        { field: 'enabled', operator: 'eq', value: true },
      ];
      expect(evaluateConditions(conditions, values)).toBe(true);

      conditions[1].value = false;
      expect(evaluateConditions(conditions, values)).toBe(false);
    });
  });

  describe('shouldShowField', () => {
    it('should return true when no when condition', () => {
      const field: RequiredInput = { id: 'test' };
      expect(shouldShowField(field, {})).toBe(true);
    });

    it('should evaluate when condition', () => {
      const field: RequiredInput = {
        id: 'test',
        when: { field: 'provider', operator: 'eq', value: 'openai' },
      };

      expect(shouldShowField(field, { provider: 'openai' })).toBe(true);
      expect(shouldShowField(field, { provider: 'anthropic' })).toBe(false);
    });
  });

  describe('replaceTemplateVariables', () => {
    it('should replace #{variable} in strings', () => {
      const template = 'Hello #{name}!';
      const values = { name: 'World' };
      expect(replaceTemplateVariables(template, values)).toBe('Hello World!');
    });

    it('should handle multiple variables', () => {
      const template = '#{greeting} #{name}!';
      const values = { greeting: 'Hello', name: 'World' };
      expect(replaceTemplateVariables(template, values)).toBe('Hello World!');
    });

    it('should replace missing variables with empty string', () => {
      const template = 'Hello #{name}!';
      const values = {};
      expect(replaceTemplateVariables(template, values)).toBe('Hello !');
    });

    it('should handle nested objects', () => {
      const template = {
        provider: {
          name: '#{providerName}',
          api_key: '#{apiKey}',
        },
      };
      const values = { providerName: 'openai', apiKey: 'sk-123' };

      const result = replaceTemplateVariables(template, values);

      expect(result.provider.name).toBe('openai');
      expect(result.provider.api_key).toBe('sk-123');
    });

    it('should handle arrays', () => {
      const template = ['#{a}', '#{b}', '#{c}'];
      const values = { a: '1', b: '2', c: '3' };

      const result = replaceTemplateVariables(template, values);

      expect(result).toEqual(['1', '2', '3']);
    });

    it('should handle null/undefined', () => {
      expect(replaceTemplateVariables(null, {})).toBe(null);
      expect(replaceTemplateVariables(undefined, {})).toBe(undefined);
    });

    it('should handle primitive types', () => {
      expect(replaceTemplateVariables(123, {})).toBe(123);
      expect(replaceTemplateVariables(true, {})).toBe(true);
    });
  });

  describe('applyUserInputs', () => {
    it('should apply template with user inputs', () => {
      const presetFile: PresetFile = {
        config: {},
        template: {
          Providers: [
            {
              name: '#{providerName}',
              api_key: '#{apiKey}',
            },
          ],
        },
      };

      const values = { providerName: 'openai', apiKey: 'sk-123' };
      const result = applyUserInputs(presetFile, values);

      expect(result.Providers?.[0].name).toBe('openai');
      expect(result.Providers?.[0].api_key).toBe('sk-123');
    });

    it('should replace placeholders in config when no template', () => {
      const presetFile: PresetFile = {
        config: {
          Providers: [
            {
              name: '#{providerName}',
              api_key: '#{apiKey}',
              api_base_url: 'https://api.openai.com',
              models: [],
            },
          ],
        },
      };

      const values = { providerName: 'openai', apiKey: 'sk-123' };
      const result = applyUserInputs(presetFile, values);

      expect(result.Providers?.[0].name).toBe('openai');
      expect(result.Providers?.[0].api_key).toBe('sk-123');
    });

    it('should remove schema fields from config', () => {
      const presetFile: PresetFile = {
        config: {
          apiKey: 'placeholder',
          Providers: [],
        } as any,
        schema: [{ id: 'apiKey' }],
      };

      const values = { apiKey: 'sk-123' };
      const result = applyUserInputs(presetFile, values);

      expect((result as any).apiKey).toBeUndefined();
    });

    it('should handle path-based keys in values', () => {
      const presetFile: PresetFile = {
        config: {
          Providers: [
            {
              name: 'test',
              api_key: '',
              api_base_url: '',
              models: [],
            },
          ],
        },
      };

      const values = { 'Providers[0].api_key': 'sk-123' };
      const result = applyUserInputs(presetFile, values);

      expect(result.Providers?.[0].api_key).toBe('sk-123');
    });
  });

  describe('validateInput', () => {
    it('should validate required field', () => {
      const field: RequiredInput = { id: 'test', label: 'Test' };

      expect(validateInput(field, 'value').valid).toBe(true);
      expect(validateInput(field, '').valid).toBe(false);
      expect(validateInput(field, null).valid).toBe(false);
      expect(validateInput(field, undefined).valid).toBe(false);
    });

    it('should skip validation for non-required empty field', () => {
      const field: RequiredInput = { id: 'test', required: false };

      expect(validateInput(field, '').valid).toBe(true);
      expect(validateInput(field, null).valid).toBe(true);
    });

    it('should validate number type', () => {
      const field: RequiredInput = { id: 'test', type: 'number' as any };

      expect(validateInput(field, '123').valid).toBe(true);
      expect(validateInput(field, 'abc').valid).toBe(false);
    });

    it('should validate number min/max', () => {
      const field: RequiredInput = {
        id: 'test',
        type: 'number' as any,
        min: 0,
        max: 10,
      };

      expect(validateInput(field, 5).valid).toBe(true);
      expect(validateInput(field, -1).valid).toBe(false);
      expect(validateInput(field, 11).valid).toBe(false);
    });

    it('should validate with RegExp validator', () => {
      const field: RequiredInput = {
        id: 'test',
        validator: /^sk-/,
      };

      expect(validateInput(field, 'sk-123').valid).toBe(true);
      expect(validateInput(field, 'invalid').valid).toBe(false);
    });

    it('should validate with string regex validator', () => {
      const field: RequiredInput = {
        id: 'test',
        validator: '^sk-',
      };

      expect(validateInput(field, 'sk-123').valid).toBe(true);
      expect(validateInput(field, 'invalid').valid).toBe(false);
    });

    it('should validate with function validator', () => {
      const field: RequiredInput = {
        id: 'test',
        validator: (val: any) => val.length >= 3,
      };

      expect(validateInput(field, 'abc').valid).toBe(true);
      expect(validateInput(field, 'ab').valid).toBe(false);
    });

    it('should return custom error from function validator', () => {
      const field: RequiredInput = {
        id: 'test',
        validator: (val: any) =>
          val.length >= 3 ? true : 'Must be at least 3 characters',
      };

      const result = validateInput(field, 'ab');
      expect(result.valid).toBe(false);
      expect(result.error).toBe('Must be at least 3 characters');
    });
  });

  describe('getDefaultValue', () => {
    it('should return provided defaultValue', () => {
      const field: RequiredInput = { id: 'test', defaultValue: 'default' };
      expect(getDefaultValue(field)).toBe('default');
    });

    it('should return type-based defaults', () => {
      expect(getDefaultValue({ id: 'test', type: 'confirm' as any })).toBe(false);
      expect(getDefaultValue({ id: 'test', type: 'multiselect' as any })).toEqual([]);
      expect(getDefaultValue({ id: 'test', type: 'number' as any })).toBe(0);
      expect(getDefaultValue({ id: 'test', type: 'input' as any })).toBe('');
    });
  });

  describe('sortFieldsByDependencies', () => {
    it('should sort fields with explicit dependencies', () => {
      const fields: RequiredInput[] = [
        { id: 'c', dependsOn: ['b'] },
        { id: 'b', dependsOn: ['a'] },
        { id: 'a' },
      ];

      const sorted = sortFieldsByDependencies(fields);

      expect(sorted.findIndex((f) => f.id === 'a')).toBeLessThan(
        sorted.findIndex((f) => f.id === 'b')
      );
      expect(sorted.findIndex((f) => f.id === 'b')).toBeLessThan(
        sorted.findIndex((f) => f.id === 'c')
      );
    });

    it('should sort fields with when condition dependencies', () => {
      const fields: RequiredInput[] = [
        { id: 'dependent', when: { field: 'provider', operator: 'eq', value: 'openai' } },
        { id: 'provider' },
      ];

      const sorted = sortFieldsByDependencies(fields);

      expect(sorted.findIndex((f) => f.id === 'provider')).toBeLessThan(
        sorted.findIndex((f) => f.id === 'dependent')
      );
    });
  });

  describe('buildDependencyGraph', () => {
    it('should build graph from dependsOn', () => {
      const fields: RequiredInput[] = [
        { id: 'a', dependsOn: ['b', 'c'] },
        { id: 'b' },
        { id: 'c' },
      ];

      const graph = buildDependencyGraph(fields);

      expect(graph.get('a')?.has('b')).toBe(true);
      expect(graph.get('a')?.has('c')).toBe(true);
      expect(graph.get('b')?.size).toBe(0);
    });

    it('should build graph from when conditions', () => {
      const fields: RequiredInput[] = [
        { id: 'a', when: { field: 'b', operator: 'eq', value: true } },
        { id: 'b' },
      ];

      const graph = buildDependencyGraph(fields);

      expect(graph.get('a')?.has('b')).toBe(true);
    });
  });

  describe('getAffectedFields', () => {
    it('should find affected fields', () => {
      const fields: RequiredInput[] = [
        { id: 'provider' },
        { id: 'model', when: { field: 'provider', operator: 'eq', value: 'openai' } },
        { id: 'apiKey', dependsOn: ['provider'] },
      ];

      const affected = getAffectedFields('provider', fields);

      expect(affected.has('model')).toBe(true);
      expect(affected.has('apiKey')).toBe(true);
      expect(affected.has('provider')).toBe(false);
    });
  });

  describe('loadConfigFromManifest', () => {
    it('should load config without userValues', () => {
      const manifest: ManifestFile = {
        name: 'test-preset',
        version: '1.0.0',
        Providers: [
          {
            name: 'openai',
            api_key: 'sk-123',
            api_base_url: 'https://api.openai.com',
            models: ['gpt-4'],
          },
        ],
        Router: {
          default: 'openai,gpt-4',
        },
      };

      const config = loadConfigFromManifest(manifest);

      expect(config.Providers?.[0].name).toBe('openai');
      expect(config.Router?.default).toBe('openai,gpt-4');
    });

    it('should apply userValues when present', () => {
      const manifest: ManifestFile = {
        name: 'test-preset',
        version: '1.0.0',
        Providers: [
          {
            name: '#{providerName}',
            api_key: '#{apiKey}',
            api_base_url: 'https://api.openai.com',
            models: ['gpt-4'],
          },
        ],
        userValues: {
          providerName: 'my-provider',
          apiKey: 'my-key',
        },
      };

      const config = loadConfigFromManifest(manifest);

      expect(config.Providers?.[0].name).toBe('my-provider');
      expect(config.Providers?.[0].api_key).toBe('my-key');
    });

    it('should exclude metadata fields from config', () => {
      const manifest: ManifestFile = {
        name: 'test-preset',
        version: '1.0.0',
        description: 'Test description',
        author: 'Test Author',
        Providers: [],
      };

      const config = loadConfigFromManifest(manifest);

      expect((config as any).name).toBeUndefined();
      expect((config as any).version).toBeUndefined();
      expect((config as any).description).toBeUndefined();
      expect((config as any).author).toBeUndefined();
    });
  });
});
