// Configuration Editor Component
// Integrates ProvidersEditor and RouterEditor for full config management

import React, { useState, useCallback } from 'react';
import type { CCRConfig, Provider, RouterConfig } from '../../core/types';
import { postMessage } from '../lib/protocol';
import { ProvidersEditor } from './ProvidersEditor';
import { RouterEditor } from './RouterEditor';
import { ProviderSetupWizard } from './ProviderSetupWizard';

// =============================================================================
// Types
// =============================================================================

interface ConfigEditorProps {
  config: CCRConfig;
  onConfigChange?: (config: CCRConfig) => void;
}

type ConfigSection = 'providers' | 'router' | 'advanced';

// =============================================================================
// Section Navigation
// =============================================================================

interface SectionNavProps {
  activeSection: ConfigSection;
  onSectionChange: (section: ConfigSection) => void;
  providerCount: number;
}

function SectionNav({
  activeSection,
  onSectionChange,
  providerCount,
}: SectionNavProps): React.ReactElement {
  const sections: { id: ConfigSection; label: string; badge?: number }[] = [
    { id: 'providers', label: 'Providers', badge: providerCount },
    { id: 'router', label: 'Router' },
    { id: 'advanced', label: 'Advanced' },
  ];

  return (
    <div className="flex gap-1 mb-4 border-b border-vscode-input-border">
      {sections.map((section) => (
        <button
          key={section.id}
          className={`px-3 py-2 text-sm transition-colors ${
            activeSection === section.id
              ? 'border-b-2 font-medium'
              : 'opacity-60 hover:opacity-100'
          }`}
          style={{
            borderColor:
              activeSection === section.id
                ? 'var(--vscode-focusBorder)'
                : 'transparent',
          }}
          onClick={() => onSectionChange(section.id)}
        >
          {section.label}
          {section.badge !== undefined && section.badge > 0 && (
            <span
              className="ml-1.5 px-1.5 py-0.5 text-xs rounded-full"
              style={{
                backgroundColor: 'var(--vscode-badge-background)',
                color: 'var(--vscode-badge-foreground)',
              }}
            >
              {section.badge}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

// =============================================================================
// Advanced Settings Component
// =============================================================================

interface AdvancedSettingsProps {
  config: CCRConfig;
  onChange: (partial: Partial<CCRConfig>) => void;
}

function AdvancedSettings({
  config,
  onChange,
}: AdvancedSettingsProps): React.ReactElement {
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">Advanced Settings</h2>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Host */}
        <div className="space-y-1">
          <label className="block text-sm font-medium" htmlFor="config-host">
            Host
          </label>
          <input
            id="config-host"
            type="text"
            className="input"
            value={config.HOST || '127.0.0.1'}
            onChange={(e) => onChange({ HOST: e.target.value })}
            placeholder="127.0.0.1"
          />
        </div>

        {/* Port */}
        <div className="space-y-1">
          <label className="block text-sm font-medium" htmlFor="config-port">
            Port
          </label>
          <input
            id="config-port"
            type="number"
            className="input"
            value={config.PORT || 3456}
            onChange={(e) => onChange({ PORT: parseInt(e.target.value) || 3456 })}
            placeholder="3456"
          />
        </div>

        {/* API Timeout */}
        <div className="space-y-1">
          <label className="block text-sm font-medium" htmlFor="config-timeout">
            API Timeout (ms)
          </label>
          <input
            id="config-timeout"
            type="number"
            className="input"
            value={config.API_TIMEOUT_MS || 600000}
            onChange={(e) =>
              onChange({ API_TIMEOUT_MS: parseInt(e.target.value) || 600000 })
            }
            placeholder="600000"
          />
        </div>

        {/* Proxy URL */}
        <div className="space-y-1">
          <label className="block text-sm font-medium" htmlFor="config-proxy">
            Proxy URL
          </label>
          <input
            id="config-proxy"
            type="text"
            className="input"
            value={config.PROXY_URL || ''}
            onChange={(e) => onChange({ PROXY_URL: e.target.value })}
            placeholder="http://proxy:port"
          />
        </div>

        {/* Custom Router Path */}
        <div className="space-y-1 md:col-span-2">
          <label className="block text-sm font-medium" htmlFor="config-router-path">
            Custom Router Path
          </label>
          <input
            id="config-router-path"
            type="text"
            className="input"
            value={config.CUSTOM_ROUTER_PATH || ''}
            onChange={(e) => onChange({ CUSTOM_ROUTER_PATH: e.target.value })}
            placeholder="/path/to/custom-router.js"
          />
          <p className="text-xs opacity-60">
            Path to a custom JavaScript router function file
          </p>
        </div>
      </div>

      {/* Logging */}
      <div className="card">
        <h3 className="font-medium mb-3">Logging</h3>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="config-log"
              checked={config.LOG || false}
              onChange={(e) => onChange({ LOG: e.target.checked })}
              className="rounded"
            />
            <label htmlFor="config-log" className="text-sm cursor-pointer">
              Enable logging
            </label>
          </div>
          {config.LOG && (
            <div className="flex items-center gap-2">
              <label htmlFor="config-log-level" className="text-sm">
                Level:
              </label>
              <select
                id="config-log-level"
                className="input w-auto"
                value={config.LOG_LEVEL || 'info'}
                onChange={(e) => onChange({ LOG_LEVEL: e.target.value })}
              >
                <option value="fatal">Fatal</option>
                <option value="error">Error</option>
                <option value="warn">Warn</option>
                <option value="info">Info</option>
                <option value="debug">Debug</option>
                <option value="trace">Trace</option>
              </select>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// Main Component
// =============================================================================

export function ConfigEditor({
  config,
  onConfigChange,
}: ConfigEditorProps): React.ReactElement {
  const [activeSection, setActiveSection] = useState<ConfigSection>('providers');
  const [localConfig, setLocalConfig] = useState<CCRConfig>(config);
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [showSetupWizard, setShowSetupWizard] = useState(false);

  // Update local config when prop changes
  React.useEffect(() => {
    setLocalConfig(config);
    setIsDirty(false);
  }, [config]);

  const updateConfig = useCallback(
    (partial: Partial<CCRConfig>) => {
      setLocalConfig((prev) => ({ ...prev, ...partial }));
      setIsDirty(true);
      onConfigChange?.({ ...localConfig, ...partial });
    },
    [localConfig, onConfigChange]
  );

  // Provider operations
  const handleAddProvider = useCallback(
    (provider: Provider) => {
      const newProviders = [...(localConfig.Providers || []), provider];
      updateConfig({ Providers: newProviders });
      postMessage({ type: 'addProvider', payload: provider });
    },
    [localConfig.Providers, updateConfig]
  );

  // Handle wizard completion - adds provider and updates routing
  const handleWizardComplete = useCallback(
    (provider: Provider, routing: Partial<RouterConfig>) => {
      // Add the new provider
      const newProviders = [...(localConfig.Providers || []), provider];
      const newRouter = { ...(localConfig.Router || {}), ...routing };

      updateConfig({ Providers: newProviders, Router: newRouter });
      postMessage({ type: 'addProvider', payload: provider });
      postMessage({ type: 'updateRouter', payload: routing });

      setShowSetupWizard(false);
    },
    [localConfig.Providers, localConfig.Router, updateConfig]
  );

  const handleUpdateProvider = useCallback(
    (originalName: string, provider: Provider) => {
      const newProviders = (localConfig.Providers || []).map((p) =>
        p.name === originalName ? provider : p
      );
      updateConfig({ Providers: newProviders });
      postMessage({
        type: 'updateProvider',
        payload: { originalName, provider },
      });
    },
    [localConfig.Providers, updateConfig]
  );

  const handleRemoveProvider = useCallback(
    (name: string) => {
      const newProviders = (localConfig.Providers || []).filter(
        (p) => p.name !== name
      );
      updateConfig({ Providers: newProviders });
      postMessage({ type: 'removeProvider', payload: { name } });
    },
    [localConfig.Providers, updateConfig]
  );

  // Router operations
  const handleRouterChange = useCallback(
    (router: Partial<RouterConfig>) => {
      const newRouter = { ...(localConfig.Router || {}), ...router };
      updateConfig({ Router: newRouter });
      postMessage({ type: 'updateRouter', payload: router });
    },
    [localConfig.Router, updateConfig]
  );

  const handleForceUseImageAgentChange = useCallback(
    (value: boolean) => {
      updateConfig({ forceUseImageAgent: value });
    },
    [updateConfig]
  );

  // Save configuration
  const handleSave = useCallback(() => {
    setIsSaving(true);
    postMessage({ type: 'saveConfig', payload: localConfig });
    setTimeout(() => {
      setIsSaving(false);
      setIsDirty(false);
    }, 1000);
  }, [localConfig]);

  // Show wizard overlay
  if (showSetupWizard) {
    return (
      <div className="space-y-4">
        <ProviderSetupWizard
          onComplete={handleWizardComplete}
          onCancel={() => setShowSetupWizard(false)}
          existingProviderNames={(localConfig.Providers || []).map((p) => p.name)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Section Navigation */}
      <SectionNav
        activeSection={activeSection}
        onSectionChange={setActiveSection}
        providerCount={localConfig.Providers?.length || 0}
      />

      {/* Section Content */}
      <div className="min-h-[400px]">
        {activeSection === 'providers' && (
          <>
            {/* Quick Actions */}
            <div className="mb-4 p-3 rounded border" style={{ borderColor: 'var(--vscode-input-border)' }}>
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-medium">Quick Setup</h3>
                  <p className="text-sm opacity-60">
                    Connect to Ollama, vLLM, LM Studio, or any OpenAI-compatible endpoint
                  </p>
                </div>
                <button
                  className="btn"
                  onClick={() => setShowSetupWizard(true)}
                >
                  Setup Provider
                </button>
              </div>
            </div>

            <ProvidersEditor
              providers={localConfig.Providers || []}
              onAdd={handleAddProvider}
              onUpdate={handleUpdateProvider}
              onRemove={handleRemoveProvider}
            />
          </>
        )}

        {activeSection === 'router' && (
          <RouterEditor
            router={localConfig.Router || {}}
            providers={localConfig.Providers || []}
            forceUseImageAgent={localConfig.forceUseImageAgent}
            onChange={handleRouterChange}
            onForceUseImageAgentChange={handleForceUseImageAgentChange}
          />
        )}

        {activeSection === 'advanced' && (
          <AdvancedSettings config={localConfig} onChange={updateConfig} />
        )}
      </div>

      {/* Save Bar */}
      {isDirty && (
        <div
          className="fixed bottom-0 left-0 right-0 p-4 flex justify-end gap-2"
          style={{
            backgroundColor: 'var(--vscode-editor-background)',
            borderTop: '1px solid var(--vscode-panel-border)',
          }}
        >
          <span className="text-sm opacity-60 mr-auto self-center">
            You have unsaved changes
          </span>
          <button
            className="btn btn-secondary"
            onClick={() => {
              setLocalConfig(config);
              setIsDirty(false);
            }}
          >
            Discard
          </button>
          <button className="btn" onClick={handleSave} disabled={isSaving}>
            {isSaving ? 'Saving...' : 'Save Configuration'}
          </button>
        </div>
      )}
    </div>
  );
}

export default ConfigEditor;
