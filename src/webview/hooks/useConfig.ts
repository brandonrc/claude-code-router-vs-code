// Configuration Hook for VS Code WebView
// Provides config state management via message passing

import { useCallback, useEffect, useReducer } from 'react';
import { onMessage, postMessage } from '../lib/protocol';
import type { CCRConfig, Provider, RouterConfig, ValidationResult } from '../../core/types';
import type { ExtensionToWebViewMessage } from '../lib/protocol';

// =============================================================================
// Types
// =============================================================================

interface ConfigState {
  config: CCRConfig | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
  validation: ValidationResult | null;
  dirty: boolean;
}

type ConfigAction =
  | { type: 'SET_CONFIG'; payload: CCRConfig }
  | { type: 'UPDATE_CONFIG'; payload: Partial<CCRConfig> }
  | { type: 'SET_LOADING'; payload: boolean }
  | { type: 'SET_SAVING'; payload: boolean }
  | { type: 'SET_ERROR'; payload: string | null }
  | { type: 'SET_VALIDATION'; payload: ValidationResult }
  | { type: 'SET_DIRTY'; payload: boolean }
  | { type: 'RESET' };

// =============================================================================
// Reducer
// =============================================================================

function configReducer(state: ConfigState, action: ConfigAction): ConfigState {
  switch (action.type) {
    case 'SET_CONFIG':
      return {
        ...state,
        config: action.payload,
        loading: false,
        error: null,
        dirty: false,
      };
    case 'UPDATE_CONFIG':
      if (!state.config) return state;
      return {
        ...state,
        config: { ...state.config, ...action.payload },
        dirty: true,
      };
    case 'SET_LOADING':
      return { ...state, loading: action.payload };
    case 'SET_SAVING':
      return { ...state, saving: action.payload };
    case 'SET_ERROR':
      return { ...state, error: action.payload, loading: false, saving: false };
    case 'SET_VALIDATION':
      return { ...state, validation: action.payload };
    case 'SET_DIRTY':
      return { ...state, dirty: action.payload };
    case 'RESET':
      return {
        config: null,
        loading: true,
        saving: false,
        error: null,
        validation: null,
        dirty: false,
      };
    default:
      return state;
  }
}

const initialState: ConfigState = {
  config: null,
  loading: true,
  saving: false,
  error: null,
  validation: null,
  dirty: false,
};

// =============================================================================
// Hook
// =============================================================================

export interface UseConfigReturn {
  // State
  config: CCRConfig | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
  validation: ValidationResult | null;
  dirty: boolean;

  // Actions
  setConfig: (config: CCRConfig) => void;
  updateConfig: (partial: Partial<CCRConfig>) => void;
  saveConfig: () => void;
  resetConfig: () => void;
  validateConfig: () => void;

  // Provider helpers
  addProvider: (provider: Provider) => void;
  updateProvider: (originalName: string, provider: Provider) => void;
  removeProvider: (name: string) => void;

  // Router helpers
  updateRouter: (router: Partial<RouterConfig>) => void;

  // Refresh
  refreshConfig: () => void;
}

export function useConfig(): UseConfigReturn {
  const [state, dispatch] = useReducer(configReducer, initialState);

  // Handle messages from extension
  useEffect(() => {
    const cleanup = onMessage((message: ExtensionToWebViewMessage) => {
      switch (message.type) {
        case 'configLoaded':
        case 'configUpdated':
          dispatch({ type: 'SET_CONFIG', payload: message.payload });
          break;
        case 'configValidation':
          dispatch({ type: 'SET_VALIDATION', payload: message.payload });
          break;
        case 'loading':
          dispatch({ type: 'SET_LOADING', payload: message.payload });
          break;
        case 'error':
          dispatch({ type: 'SET_ERROR', payload: message.payload.message });
          break;
      }
    });

    // Request initial config
    postMessage({ type: 'getConfig' });

    return cleanup;
  }, []);

  // Set config locally
  const setConfig = useCallback((config: CCRConfig) => {
    dispatch({ type: 'SET_CONFIG', payload: config });
  }, []);

  // Update config locally (marks as dirty)
  const updateConfig = useCallback((partial: Partial<CCRConfig>) => {
    dispatch({ type: 'UPDATE_CONFIG', payload: partial });
  }, []);

  // Save config to extension
  const saveConfig = useCallback(() => {
    if (!state.config) return;
    dispatch({ type: 'SET_SAVING', payload: true });
    postMessage({ type: 'saveConfig', payload: state.config });
    // Saving state will be reset when we receive configUpdated
    setTimeout(() => dispatch({ type: 'SET_SAVING', payload: false }), 1000);
  }, [state.config]);

  // Reset config
  const resetConfig = useCallback(() => {
    postMessage({ type: 'resetConfig' });
    dispatch({ type: 'RESET' });
  }, []);

  // Validate config
  const validateConfig = useCallback(() => {
    if (!state.config) return;
    postMessage({ type: 'validateConfig', payload: state.config });
  }, [state.config]);

  // Add provider
  const addProvider = useCallback(
    (provider: Provider) => {
      if (!state.config) return;
      const newProviders = [...(state.config.Providers || []), provider];
      dispatch({
        type: 'UPDATE_CONFIG',
        payload: { Providers: newProviders },
      });
      postMessage({
        type: 'addProvider',
        payload: provider,
      });
    },
    [state.config]
  );

  // Update provider
  const updateProvider = useCallback(
    (originalName: string, provider: Provider) => {
      if (!state.config) return;
      const newProviders = state.config.Providers.map((p) =>
        p.name === originalName ? provider : p
      );
      dispatch({
        type: 'UPDATE_CONFIG',
        payload: { Providers: newProviders },
      });
      postMessage({
        type: 'updateProvider',
        payload: { originalName, provider },
      });
    },
    [state.config]
  );

  // Remove provider
  const removeProvider = useCallback(
    (name: string) => {
      if (!state.config) return;
      const newProviders = state.config.Providers.filter((p) => p.name !== name);
      dispatch({
        type: 'UPDATE_CONFIG',
        payload: { Providers: newProviders },
      });
      postMessage({
        type: 'removeProvider',
        payload: { name },
      });
    },
    [state.config]
  );

  // Update router
  const updateRouter = useCallback(
    (router: Partial<RouterConfig>) => {
      if (!state.config) return;
      const newRouter = { ...(state.config.Router || {}), ...router };
      dispatch({
        type: 'UPDATE_CONFIG',
        payload: { Router: newRouter },
      });
      postMessage({
        type: 'updateRouter',
        payload: router,
      });
    },
    [state.config]
  );

  // Refresh config from extension
  const refreshConfig = useCallback(() => {
    dispatch({ type: 'SET_LOADING', payload: true });
    postMessage({ type: 'getConfig' });
  }, []);

  return {
    // State
    config: state.config,
    loading: state.loading,
    saving: state.saving,
    error: state.error,
    validation: state.validation,
    dirty: state.dirty,

    // Actions
    setConfig,
    updateConfig,
    saveConfig,
    resetConfig,
    validateConfig,

    // Provider helpers
    addProvider,
    updateProvider,
    removeProvider,

    // Router helpers
    updateRouter,

    // Refresh
    refreshConfig,
  };
}

export default useConfig;
