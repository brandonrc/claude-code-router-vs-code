// Environment Variable Interpolation Module
// Provides pure functions to interpolate environment variables in configuration objects
// Supports both $VAR_NAME and ${VAR_NAME} syntax

/**
 * Regular expression to match environment variable references.
 * Matches:
 * - ${VAR_NAME} - braced syntax
 * - $VAR_NAME - unbraced syntax (uppercase letters, numbers, underscores)
 */
const ENV_VAR_REGEX = /\$\{([^}]+)\}|\$([A-Z_][A-Z0-9_]*)/g;

/**
 * Options for environment variable interpolation
 */
export interface InterpolationOptions {
  /**
   * Custom environment object to use instead of process.env.
   * Useful for testing or providing additional variables.
   */
  env?: Record<string, string | undefined>;

  /**
   * If true, undefined environment variables will be replaced with empty string.
   * If false (default), the original reference is kept.
   */
  replaceUndefined?: boolean;

  /**
   * Default value to use when environment variable is not found
   * and replaceUndefined is true. Defaults to empty string.
   */
  defaultValue?: string;
}

/**
 * Interpolate environment variables in a string value.
 *
 * @param value - The string to interpolate
 * @param options - Interpolation options
 * @returns The interpolated string
 *
 * @example
 * // Using process.env.API_KEY = "secret123"
 * interpolateString("Bearer $API_KEY") // "Bearer secret123"
 * interpolateString("Bearer ${API_KEY}") // "Bearer secret123"
 * interpolateString("$UNDEFINED_VAR") // "$UNDEFINED_VAR" (kept as-is)
 * interpolateString("$UNDEFINED_VAR", { replaceUndefined: true }) // ""
 */
export function interpolateString(
  value: string,
  options: InterpolationOptions = {}
): string {
  const {
    env = process.env as Record<string, string | undefined>,
    replaceUndefined = false,
    defaultValue = '',
  } = options;

  return value.replace(ENV_VAR_REGEX, (match, braced, unbraced) => {
    const varName = braced || unbraced;
    const envValue = env[varName];

    if (envValue !== undefined) {
      return envValue;
    }

    // Variable not found
    if (replaceUndefined) {
      return defaultValue;
    }

    // Keep original reference
    return match;
  });
}

/**
 * Recursively interpolate environment variables in an object.
 * Handles strings, arrays, and nested objects.
 *
 * @param obj - The object to interpolate
 * @param options - Interpolation options
 * @returns A new object with interpolated values
 *
 * @example
 * const config = {
 *   apiKey: "$API_KEY",
 *   urls: ["$BASE_URL/api", "$BASE_URL/auth"],
 *   nested: { secret: "${SECRET}" }
 * };
 * interpolateEnvVars(config);
 * // Result: { apiKey: "actual-key", urls: ["http://example.com/api", ...], ... }
 */
export function interpolateEnvVars<T>(
  obj: T,
  options: InterpolationOptions = {}
): T {
  if (typeof obj === 'string') {
    return interpolateString(obj, options) as unknown as T;
  }

  if (Array.isArray(obj)) {
    return obj.map((item) => interpolateEnvVars(item, options)) as unknown as T;
  }

  if (obj !== null && typeof obj === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(obj)) {
      result[key] = interpolateEnvVars(value, options);
    }
    return result as T;
  }

  // Return primitives (numbers, booleans, null, undefined) as-is
  return obj;
}

/**
 * Check if a string contains environment variable references.
 *
 * @param value - The string to check
 * @returns True if the string contains env var references
 *
 * @example
 * hasEnvVarReference("$API_KEY") // true
 * hasEnvVarReference("${SECRET}") // true
 * hasEnvVarReference("plain text") // false
 */
export function hasEnvVarReference(value: string): boolean {
  // Reset regex lastIndex for consistent results
  ENV_VAR_REGEX.lastIndex = 0;
  return ENV_VAR_REGEX.test(value);
}

/**
 * Extract all environment variable names from a string.
 *
 * @param value - The string to scan
 * @returns Array of unique environment variable names
 *
 * @example
 * extractEnvVarNames("$API_KEY and ${SECRET}")
 * // ["API_KEY", "SECRET"]
 */
export function extractEnvVarNames(value: string): string[] {
  const names = new Set<string>();
  let match: RegExpExecArray | null;

  // Use a new regex instance to avoid lastIndex issues
  const regex = /\$\{([^}]+)\}|\$([A-Z_][A-Z0-9_]*)/g;

  while ((match = regex.exec(value)) !== null) {
    const varName = match[1] || match[2];
    names.add(varName);
  }

  return Array.from(names);
}

/**
 * Recursively extract all environment variable names from an object.
 *
 * @param obj - The object to scan
 * @returns Array of unique environment variable names
 */
export function extractAllEnvVarNames(obj: unknown): string[] {
  const names = new Set<string>();

  function scan(value: unknown): void {
    if (typeof value === 'string') {
      for (const name of extractEnvVarNames(value)) {
        names.add(name);
      }
    } else if (Array.isArray(value)) {
      for (const item of value) {
        scan(item);
      }
    } else if (value !== null && typeof value === 'object') {
      for (const v of Object.values(value)) {
        scan(v);
      }
    }
  }

  scan(obj);
  return Array.from(names);
}

/**
 * Validate that all required environment variables are set.
 *
 * @param obj - The object to validate
 * @param options - Interpolation options (for custom env)
 * @returns Object with validation results
 */
export function validateEnvVars(
  obj: unknown,
  options: InterpolationOptions = {}
): {
  valid: boolean;
  missing: string[];
  found: string[];
} {
  const { env = process.env as Record<string, string | undefined> } = options;
  const allNames = extractAllEnvVarNames(obj);
  const missing: string[] = [];
  const found: string[] = [];

  for (const name of allNames) {
    if (env[name] !== undefined) {
      found.push(name);
    } else {
      missing.push(name);
    }
  }

  return {
    valid: missing.length === 0,
    missing,
    found,
  };
}
