// WebView Main Application
// Main entry point for the VS Code WebView with improved state management

import React, { useEffect, useState, useCallback } from 'react';
import { onMessage, postMessage, getState, setState } from './lib/protocol';
import type { CCRConfig, PresetInfo } from '../core/types';
import type { ExtensionToWebViewMessage, ToastPayload } from './lib/protocol';

// Lazy load components for better performance
const ConfigEditor = React.lazy(() => import('./components/ConfigEditor'));
const PresetsPanel = React.lazy(() => import('./components/PresetsPanel'));

// =============================================================================
// Types
// =============================================================================

type Tab = 'config' | 'presets';

interface AppState {
  activeTab: Tab;
  config: CCRConfig | null;
  presets: PresetInfo[];
  loading: boolean;
  error: string | null;
}

interface Toast {
  id: number;
  message: string;
  variant: 'success' | 'error' | 'warning' | 'info';
  duration: number;
}

// =============================================================================
// Toast Component
// =============================================================================

interface ToastContainerProps {
  toasts: Toast[];
  onDismiss: (id: number) => void;
}

function ToastContainer({ toasts, onDismiss }: ToastContainerProps): React.ReactElement {
  return (
    <div className="fixed bottom-4 right-4 z-50 space-y-2">
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </div>
  );
}

interface ToastItemProps {
  toast: Toast;
  onDismiss: (id: number) => void;
}

function ToastItem({ toast, onDismiss }: ToastItemProps): React.ReactElement {
  useEffect(() => {
    if (toast.duration > 0) {
      const timer = setTimeout(() => onDismiss(toast.id), toast.duration);
      return () => clearTimeout(timer);
    }
  }, [toast.id, toast.duration, onDismiss]);

  const bgColors: Record<Toast['variant'], string> = {
    success: 'var(--vscode-testing-iconPassed)',
    error: 'var(--vscode-errorForeground)',
    warning: 'var(--vscode-editorWarning-foreground)',
    info: 'var(--vscode-textLink-foreground)',
  };

  return (
    <div
      className="flex items-center gap-2 px-4 py-2 rounded shadow-lg text-sm max-w-sm"
      style={{
        backgroundColor: 'var(--vscode-editor-background)',
        borderLeft: `3px solid ${bgColors[toast.variant]}`,
        border: '1px solid var(--vscode-panel-border)',
      }}
    >
      <span className="flex-1">{toast.message}</span>
      <button
        className="opacity-60 hover:opacity-100 text-xs"
        onClick={() => onDismiss(toast.id)}
      >
        x
      </button>
    </div>
  );
}

// =============================================================================
// Loading Spinner Component
// =============================================================================

function LoadingSpinner(): React.ReactElement {
  return (
    <div className="flex items-center justify-center h-screen">
      <div className="flex flex-col items-center gap-3">
        <div
          className="w-8 h-8 border-2 rounded-full animate-spin"
          style={{
            borderColor: 'var(--vscode-foreground)',
            borderTopColor: 'transparent',
          }}
        />
        <span className="text-vscode-foreground opacity-60">Loading...</span>
      </div>
    </div>
  );
}

// =============================================================================
// Error Display Component
// =============================================================================

interface ErrorDisplayProps {
  error: string;
  onRetry: () => void;
}

function ErrorDisplay({ error, onRetry }: ErrorDisplayProps): React.ReactElement {
  return (
    <div className="flex items-center justify-center h-screen">
      <div className="text-center space-y-4 max-w-md px-4">
        <div
          className="text-lg font-medium"
          style={{ color: 'var(--vscode-errorForeground)' }}
        >
          Configuration Error
        </div>
        <p className="text-sm opacity-60">{error}</p>
        <button className="btn" onClick={onRetry}>
          Retry
        </button>
      </div>
    </div>
  );
}

// =============================================================================
// Tab Navigation Component
// =============================================================================

interface TabNavProps {
  activeTab: Tab;
  onTabChange: (tab: Tab) => void;
  presetCount: number;
}

function TabNav({ activeTab, onTabChange, presetCount }: TabNavProps): React.ReactElement {
  const tabs: { id: Tab; label: string; badge?: number }[] = [
    { id: 'config', label: 'Configuration' },
    { id: 'presets', label: 'Presets', badge: presetCount },
  ];

  return (
    <div className="flex gap-2 mb-4 border-b" style={{ borderColor: 'var(--vscode-input-border)' }}>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          className={`px-4 py-2 text-sm transition-colors ${
            activeTab === tab.id
              ? 'border-b-2 font-medium'
              : 'opacity-60 hover:opacity-100'
          }`}
          style={{
            borderColor: activeTab === tab.id ? 'var(--vscode-focusBorder)' : 'transparent',
            color: 'var(--vscode-foreground)',
          }}
          onClick={() => onTabChange(tab.id)}
        >
          {tab.label}
          {tab.badge !== undefined && tab.badge > 0 && (
            <span
              className="ml-1.5 px-1.5 py-0.5 text-xs rounded-full"
              style={{
                backgroundColor: 'var(--vscode-badge-background)',
                color: 'var(--vscode-badge-foreground)',
              }}
            >
              {tab.badge}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

// =============================================================================
// Main App Component
// =============================================================================

export function App(): React.ReactElement {
  // Initialize state from VS Code persisted state
  const [state, setStateValue] = useState<AppState>(() => {
    const savedState = getState<AppState>();
    return savedState || {
      activeTab: 'config',
      config: null,
      presets: [],
      loading: true,
      error: null,
    };
  });

  const [toasts, setToasts] = useState<Toast[]>([]);
  const [toastIdCounter, setToastIdCounter] = useState(0);

  // Persist state to VS Code whenever it changes
  useEffect(() => {
    setState(state);
  }, [state]);

  // Add toast notification
  const addToast = useCallback(
    (payload: ToastPayload) => {
      const id = toastIdCounter;
      setToastIdCounter((prev) => prev + 1);
      setToasts((prev) => [
        ...prev,
        {
          id,
          message: payload.message,
          variant: payload.variant,
          duration: payload.duration || 5000,
        },
      ]);
    },
    [toastIdCounter]
  );

  // Dismiss toast
  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Handle messages from extension
  useEffect(() => {
    const cleanup = onMessage((message: ExtensionToWebViewMessage) => {
      switch (message.type) {
        case 'configLoaded':
        case 'configUpdated':
          setStateValue((s) => ({
            ...s,
            config: message.payload,
            loading: false,
            error: null,
          }));
          break;

        case 'presetsLoaded':
          setStateValue((s) => ({
            ...s,
            presets: message.payload,
          }));
          break;

        case 'presetInstalled':
          setStateValue((s) => ({
            ...s,
            presets: [...s.presets, message.payload],
          }));
          addToast({
            message: `Preset "${message.payload.name}" installed successfully`,
            variant: 'success',
          });
          break;

        case 'presetDeleted':
          setStateValue((s) => ({
            ...s,
            presets: s.presets.filter((p) => p.name !== message.payload.name),
          }));
          addToast({
            message: `Preset "${message.payload.name}" deleted`,
            variant: 'info',
          });
          break;

        case 'loading':
          setStateValue((s) => ({
            ...s,
            loading: message.payload,
          }));
          break;

        case 'error':
          setStateValue((s) => ({
            ...s,
            error: message.payload.message,
            loading: false,
          }));
          addToast({
            message: message.payload.message,
            variant: 'error',
          });
          break;

        case 'toast':
          addToast(message.payload);
          break;

        case 'themeChanged':
          // Theme is handled by VS Code CSS variables automatically
          break;
      }
    });

    // Request initial data on mount
    postMessage({ type: 'ready' });
    postMessage({ type: 'getConfig' });
    postMessage({ type: 'getPresets' });

    return cleanup;
  }, [addToast]);

  // Tab change handler
  const handleTabChange = useCallback((tab: Tab) => {
    setStateValue((s) => ({ ...s, activeTab: tab }));
  }, []);

  // Retry handler for errors
  const handleRetry = useCallback(() => {
    setStateValue((s) => ({ ...s, loading: true, error: null }));
    postMessage({ type: 'getConfig' });
    postMessage({ type: 'getPresets' });
  }, []);

  // Config change handler
  const handleConfigChange = useCallback((config: CCRConfig) => {
    setStateValue((s) => ({ ...s, config }));
  }, []);

  // Render loading state
  if (state.loading && !state.config) {
    return <LoadingSpinner />;
  }

  // Render error state
  if (state.error && !state.config) {
    return <ErrorDisplay error={state.error} onRetry={handleRetry} />;
  }

  return (
    <div
      className="min-h-screen p-4"
      style={{
        backgroundColor: 'var(--vscode-editor-background)',
        color: 'var(--vscode-foreground)',
      }}
    >
      {/* Tab Navigation */}
      <TabNav
        activeTab={state.activeTab}
        onTabChange={handleTabChange}
        presetCount={state.presets.length}
      />

      {/* Tab Content */}
      <React.Suspense fallback={<LoadingSpinner />}>
        {state.activeTab === 'config' && state.config && (
          <ConfigEditor
            config={state.config}
            onConfigChange={handleConfigChange}
          />
        )}
        {state.activeTab === 'presets' && (
          <PresetsPanel
            presets={state.presets}
            providers={state.config?.Providers}
          />
        )}
      </React.Suspense>

      {/* Toast Notifications */}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default App;
