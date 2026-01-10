// Test setup file for Vitest
import { vi } from 'vitest';

// Mock VS Code module globally
vi.mock('vscode', () => import('../__mocks__/vscode'));

// Global test utilities
global.console = {
  ...console,
  // Suppress console output during tests unless debugging
  // log: vi.fn(),
  // debug: vi.fn(),
  // info: vi.fn(),
  // Preserve error and warn for debugging
  error: console.error,
  warn: console.warn,
};
