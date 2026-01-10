/**
 * Configuration merge strategies
 * Ported from @CCR/shared for VS Code extension
 */

import type {
  MergeStrategy,
  Provider,
  RouterConfig,
  TransformerConfig,
} from '../types';

// Re-export MergeStrategy for convenience
export { MergeStrategy } from '../types';

/**
 * Merge Provider configuration
 * Overwrite if provider exists, otherwise add
 */
function mergeProviders(
  existing: Provider[],
  incoming: Provider[]
): Provider[] {
  const result = [...existing];
  const existingNames = new Map(
    existing.map((p) => [p.name, result.findIndex((x) => x.name === p.name)])
  );

  for (const provider of incoming) {
    const existingIndex = existingNames.get(provider.name);
    if (existingIndex !== undefined) {
      // Provider exists, overwrite directly
      result[existingIndex] = provider;
    } else {
      // New provider, add directly
      result.push(provider);
    }
  }

  return result;
}

/**
 * Merge Router configuration
 */
async function mergeRouter(
  existing: RouterConfig,
  incoming: RouterConfig,
  strategy: MergeStrategy,
  onRouterConflict?: (
    key: string,
    existingValue: any,
    newValue: any
  ) => Promise<boolean>
): Promise<RouterConfig> {
  const result = { ...existing };

  for (const [key, value] of Object.entries(incoming)) {
    if (value === undefined || value === null) {
      continue;
    }

    const existingValue = result[key as keyof RouterConfig];

    if (existingValue === undefined || existingValue === null) {
      // No such routing rule in existing config, add directly
      (result as any)[key] = value;
    } else {
      // Conflict exists
      if (strategy === 'ask' && onRouterConflict) {
        const shouldOverwrite = await onRouterConflict(key, existingValue, value);
        if (shouldOverwrite) {
          (result as any)[key] = value;
        }
      } else if (strategy === 'overwrite') {
        (result as any)[key] = value;
      } else if (strategy === 'merge') {
        // For Router, merge strategy equals skip, keep existing value
        // Or can ask user
      }
      // skip strategy: keep existing value, do nothing
    }
  }

  return result;
}

/**
 * Merge Transformer configuration
 */
async function mergeTransformers(
  existing: TransformerConfig[],
  incoming: TransformerConfig[],
  strategy: MergeStrategy,
  onTransformerConflict?: (
    transformerPath: string
  ) => Promise<'keep' | 'overwrite' | 'skip'>
): Promise<TransformerConfig[]> {
  if (!existing || existing.length === 0) {
    return incoming;
  }

  if (!incoming || incoming.length === 0) {
    return existing;
  }

  // Transformer merge logic: match by path
  const result = [...existing];
  const existingPaths = new Set(existing.map((t) => t.path));

  for (const transformer of incoming) {
    if (!transformer.path) {
      // Transformer without path, add directly
      result.push(transformer);
      continue;
    }

    if (existingPaths.has(transformer.path)) {
      // Transformer with same path already exists
      if (strategy === 'ask' && onTransformerConflict) {
        const action = await onTransformerConflict(transformer.path);
        if (action === 'overwrite') {
          const index = result.findIndex((t) => t.path === transformer.path);
          result[index] = transformer;
        }
        // keep and skip do nothing
      } else if (strategy === 'overwrite') {
        const index = result.findIndex((t) => t.path === transformer.path);
        result[index] = transformer;
      }
      // merge and skip strategies: keep existing
    } else {
      // New transformer, add directly
      result.push(transformer);
    }
  }

  return result;
}

/**
 * Merge other top-level configurations
 */
async function mergeOtherConfig(
  existing: any,
  incoming: any,
  strategy: MergeStrategy,
  onConfigConflict?: (key: string) => Promise<boolean>,
  excludeKeys: string[] = ['Providers', 'Router', 'transformers']
): Promise<any> {
  const result = { ...existing };

  for (const [key, value] of Object.entries(incoming)) {
    if (excludeKeys.includes(key)) {
      continue;
    }

    if (value === undefined || value === null) {
      continue;
    }

    const existingValue = result[key];

    if (existingValue === undefined || existingValue === null) {
      // No such field in existing config, add directly
      result[key] = value;
    } else {
      // Conflict exists
      if (strategy === 'ask' && onConfigConflict) {
        const shouldOverwrite = await onConfigConflict(key);
        if (shouldOverwrite) {
          result[key] = value;
        }
      } else if (strategy === 'overwrite') {
        result[key] = value;
      }
      // merge and skip strategies: keep existing value
    }
  }

  return result;
}

/**
 * Merge interaction callback interface
 */
export interface MergeCallbacks {
  onRouterConflict?: (
    key: string,
    existingValue: any,
    newValue: any
  ) => Promise<boolean>;
  onTransformerConflict?: (
    transformerPath: string
  ) => Promise<'keep' | 'overwrite' | 'skip'>;
  onConfigConflict?: (key: string) => Promise<boolean>;
}

/**
 * Main configuration merge function
 * @param baseConfig Base configuration (existing configuration)
 * @param presetConfig Preset configuration
 * @param strategy Merge strategy
 * @param callbacks Interactive callback functions
 * @returns Merged configuration
 */
export async function mergeConfig(
  baseConfig: any,
  presetConfig: any,
  strategy: MergeStrategy = 'ask' as MergeStrategy,
  callbacks?: MergeCallbacks
): Promise<any> {
  const result = { ...baseConfig };

  // Merge Providers
  if (presetConfig.Providers) {
    result.Providers = mergeProviders(
      result.Providers || [],
      presetConfig.Providers
    );
  }

  // Merge Router
  if (presetConfig.Router) {
    result.Router = await mergeRouter(
      result.Router || {},
      presetConfig.Router,
      strategy,
      callbacks?.onRouterConflict
    );
  }

  // Merge transformers
  if (presetConfig.transformers) {
    result.transformers = await mergeTransformers(
      result.transformers || [],
      presetConfig.transformers,
      strategy,
      callbacks?.onTransformerConflict
    );
  }

  // Merge other configurations
  const otherConfig = await mergeOtherConfig(
    result,
    presetConfig,
    strategy,
    callbacks?.onConfigConflict
  );

  return otherConfig;
}

/**
 * Synchronous version for simple merge without conflict resolution
 */
export function mergeConfigSync(
  baseConfig: any,
  presetConfig: any,
  strategy: MergeStrategy = 'overwrite' as MergeStrategy
): any {
  const result = { ...baseConfig };

  // Merge Providers
  if (presetConfig.Providers) {
    result.Providers = mergeProviders(
      result.Providers || [],
      presetConfig.Providers
    );
  }

  // Merge Router
  if (presetConfig.Router) {
    const routerResult = { ...result.Router };
    for (const [key, value] of Object.entries(presetConfig.Router)) {
      if (value === undefined || value === null) {
        continue;
      }
      const existingValue = routerResult[key as keyof RouterConfig];
      if (existingValue === undefined || existingValue === null) {
        (routerResult as any)[key] = value;
      } else if (strategy === 'overwrite') {
        (routerResult as any)[key] = value;
      }
      // skip strategy: keep existing
    }
    result.Router = routerResult;
  }

  // Merge transformers
  if (presetConfig.transformers) {
    if (!result.transformers || result.transformers.length === 0) {
      result.transformers = presetConfig.transformers;
    } else {
      const existingPaths = new Set(result.transformers.map((t: any) => t.path));
      for (const transformer of presetConfig.transformers) {
        if (!transformer.path || !existingPaths.has(transformer.path)) {
          result.transformers.push(transformer);
        } else if (strategy === 'overwrite') {
          const index = result.transformers.findIndex(
            (t: any) => t.path === transformer.path
          );
          result.transformers[index] = transformer;
        }
      }
    }
  }

  // Merge other configurations
  const excludeKeys = ['Providers', 'Router', 'transformers'];
  for (const [key, value] of Object.entries(presetConfig)) {
    if (excludeKeys.includes(key)) {
      continue;
    }
    if (value === undefined || value === null) {
      continue;
    }
    const existingValue = result[key];
    if (existingValue === undefined || existingValue === null) {
      result[key] = value;
    } else if (strategy === 'overwrite') {
      result[key] = value;
    }
  }

  return result;
}
