import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  test: {
    name: 'vscode-ccr',
    root: __dirname,

    // Test file patterns
    include: ['test/**/*.test.ts', 'test/**/*.test.tsx'],
    exclude: ['test/e2e/**', 'node_modules', 'dist'],

    // Environment
    environment: 'node',

    // Setup files
    setupFiles: ['./test/setup.ts'],

    // Enable parallel execution
    pool: 'threads',
    poolOptions: {
      threads: {
        singleThread: false,
        maxThreads: 4,
        minThreads: 1,
      },
    },

    // Coverage configuration
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts', 'src/**/*.tsx'],
      exclude: [
        'src/**/*.d.ts',
        'src/**/*.test.ts',
        'src/**/*.test.tsx',
        'src/webview/**', // WebView tested separately with jsdom
      ],
      reporter: ['text', 'json', 'html'],
      reportsDirectory: './coverage',
      thresholds: {
        lines: 35,
        branches: 70,
        functions: 70,
        statements: 35,
      },
    },

    // Reporters
    reporters: ['default'],

    // Globals
    globals: true,

    // Mock configuration - use clearMocks instead of mockReset to preserve mock implementations
    clearMocks: true,
    restoreMocks: false,

    // Timeout
    testTimeout: 10000,
  },

  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@core': path.resolve(__dirname, './src/core'),
      '@vscode': path.resolve(__dirname, './src/vscode'),
      '@webview': path.resolve(__dirname, './src/webview'),
      // Mock vscode module
      vscode: path.resolve(__dirname, './__mocks__/vscode.ts'),
    },
  },
});
