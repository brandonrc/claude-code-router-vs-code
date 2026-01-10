// Presets Hook for VS Code WebView
// Provides preset state management via message passing

import { useCallback, useEffect, useReducer } from 'react';
import { onMessage, postMessage } from '../lib/protocol';
import type { PresetInfo, PresetFile, PresetSource, UserInputValues } from '../../core/types';
import type { ExtensionToWebViewMessage } from '../lib/protocol';

// =============================================================================
// Types
// =============================================================================

interface PresetsState {
  presets: PresetInfo[];
  selectedPreset: PresetFile | null;
  loading: boolean;
  installing: boolean;
  error: string | null;
}

type PresetsAction =
  | { type: 'SET_PRESETS'; payload: PresetInfo[] }
  | { type: 'SET_SELECTED_PRESET'; payload: PresetFile | null }
  | { type: 'ADD_PRESET'; payload: PresetInfo }
  | { type: 'REMOVE_PRESET'; payload: string }
  | { type: 'SET_LOADING'; payload: boolean }
  | { type: 'SET_INSTALLING'; payload: boolean }
  | { type: 'SET_ERROR'; payload: string | null };

// =============================================================================
// Reducer
// =============================================================================

function presetsReducer(state: PresetsState, action: PresetsAction): PresetsState {
  switch (action.type) {
    case 'SET_PRESETS':
      return {
        ...state,
        presets: action.payload,
        loading: false,
      };
    case 'SET_SELECTED_PRESET':
      return {
        ...state,
        selectedPreset: action.payload,
      };
    case 'ADD_PRESET':
      return {
        ...state,
        presets: [...state.presets, action.payload],
        installing: false,
      };
    case 'REMOVE_PRESET':
      return {
        ...state,
        presets: state.presets.filter((p) => p.name !== action.payload),
      };
    case 'SET_LOADING':
      return { ...state, loading: action.payload };
    case 'SET_INSTALLING':
      return { ...state, installing: action.payload };
    case 'SET_ERROR':
      return { ...state, error: action.payload, loading: false, installing: false };
    default:
      return state;
  }
}

const initialState: PresetsState = {
  presets: [],
  selectedPreset: null,
  loading: true,
  installing: false,
  error: null,
};

// =============================================================================
// Hook
// =============================================================================

export interface UsePresetsReturn {
  // State
  presets: PresetInfo[];
  selectedPreset: PresetFile | null;
  loading: boolean;
  installing: boolean;
  error: string | null;

  // Actions
  refreshPresets: () => void;
  loadPreset: (name: string) => void;
  clearSelectedPreset: () => void;
  installPreset: (source: PresetSource, name?: string) => void;
  applyPreset: (name: string, values: UserInputValues) => void;
  deletePreset: (name: string) => void;
  exportPreset: (name: string) => void;
}

export function usePresets(): UsePresetsReturn {
  const [state, dispatch] = useReducer(presetsReducer, initialState);

  // Handle messages from extension
  useEffect(() => {
    const cleanup = onMessage((message: ExtensionToWebViewMessage) => {
      switch (message.type) {
        case 'presetsLoaded':
          dispatch({ type: 'SET_PRESETS', payload: message.payload });
          break;
        case 'presetLoaded':
          dispatch({ type: 'SET_SELECTED_PRESET', payload: message.payload });
          break;
        case 'presetInstalled':
          dispatch({ type: 'ADD_PRESET', payload: message.payload });
          break;
        case 'presetDeleted':
          dispatch({ type: 'REMOVE_PRESET', payload: message.payload.name });
          break;
        case 'loading':
          dispatch({ type: 'SET_LOADING', payload: message.payload });
          break;
        case 'error':
          dispatch({ type: 'SET_ERROR', payload: message.payload.message });
          break;
      }
    });

    // Request initial presets
    postMessage({ type: 'getPresets' });

    return cleanup;
  }, []);

  // Refresh presets from extension
  const refreshPresets = useCallback(() => {
    dispatch({ type: 'SET_LOADING', payload: true });
    postMessage({ type: 'getPresets' });
  }, []);

  // Load a preset's details
  const loadPreset = useCallback((name: string) => {
    postMessage({ type: 'getPreset', payload: { name } });
  }, []);

  // Clear selected preset
  const clearSelectedPreset = useCallback(() => {
    dispatch({ type: 'SET_SELECTED_PRESET', payload: null });
  }, []);

  // Install preset from source
  const installPreset = useCallback((source: PresetSource, name?: string) => {
    dispatch({ type: 'SET_INSTALLING', payload: true });
    postMessage({
      type: 'installPreset',
      payload: { source, name },
    });
  }, []);

  // Apply preset with values
  const applyPreset = useCallback((name: string, values: UserInputValues) => {
    postMessage({
      type: 'applyPreset',
      payload: { name, values },
    });
  }, []);

  // Delete preset
  const deletePreset = useCallback((name: string) => {
    postMessage({
      type: 'deletePreset',
      payload: { name },
    });
  }, []);

  // Export preset
  const exportPreset = useCallback((name: string) => {
    postMessage({
      type: 'exportPreset',
      payload: { name },
    });
  }, []);

  return {
    // State
    presets: state.presets,
    selectedPreset: state.selectedPreset,
    loading: state.loading,
    installing: state.installing,
    error: state.error,

    // Actions
    refreshPresets,
    loadPreset,
    clearSelectedPreset,
    installPreset,
    applyPreset,
    deletePreset,
    exportPreset,
  };
}

export default usePresets;
