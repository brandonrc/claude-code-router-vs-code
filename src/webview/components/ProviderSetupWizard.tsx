// Provider Setup Wizard Component
// Multi-step wizard for adding providers from OpenAI-compatible endpoints

import React, { useState, useCallback, useEffect } from 'react';
import { postMessage, onMessage } from '../lib/protocol';
import type {
  ExtensionToWebViewMessage,
  DiscoveredModel,
  EndpointTestResult,
  ModelDiscoveryResult,
} from '../lib/protocol';
import type { Provider, RouterConfig } from '../../core/types';

// =============================================================================
// Types
// =============================================================================

type WizardStep = 'endpoint' | 'models' | 'mapping';

interface WizardState {
  step: WizardStep;
  endpoint: {
    baseUrl: string;
    apiKey: string;
    testing: boolean;
    testResult?: EndpointTestResult;
  };
  models: {
    fetching: boolean;
    result?: ModelDiscoveryResult;
    selected: Set<string>;
  };
  mapping: {
    default?: string;
    think?: string;
    background?: string;
    longContext?: string;
  };
}

interface ProviderSetupWizardProps {
  onComplete: (provider: Provider, routing: Partial<RouterConfig>) => void;
  onCancel: () => void;
  existingProviderNames: string[];
}

// =============================================================================
// Step Indicator Component
// =============================================================================

interface StepIndicatorProps {
  currentStep: WizardStep;
  completedSteps: Set<WizardStep>;
}

function StepIndicator({ currentStep, completedSteps }: StepIndicatorProps): React.ReactElement {
  const steps: { id: WizardStep; label: string; number: number }[] = [
    { id: 'endpoint', label: 'Endpoint', number: 1 },
    { id: 'models', label: 'Models', number: 2 },
    { id: 'mapping', label: 'Routing', number: 3 },
  ];

  return (
    <div className="flex items-center justify-center gap-2 mb-6">
      {steps.map((step, index) => {
        const isActive = step.id === currentStep;
        const isCompleted = completedSteps.has(step.id);

        return (
          <React.Fragment key={step.id}>
            {index > 0 && (
              <div
                className="w-8 h-0.5"
                style={{
                  backgroundColor: isCompleted || (index === steps.findIndex(s => s.id === currentStep))
                    ? 'var(--vscode-focusBorder)'
                    : 'var(--vscode-input-border)',
                }}
              />
            )}
            <div className="flex items-center gap-2">
              <div
                className={`w-7 h-7 rounded-full flex items-center justify-center text-sm font-medium transition-colors ${
                  isActive ? 'ring-2 ring-offset-1' : ''
                }`}
                style={{
                  backgroundColor: isCompleted
                    ? 'var(--vscode-testing-iconPassed)'
                    : isActive
                    ? 'var(--vscode-focusBorder)'
                    : 'var(--vscode-input-border)',
                  color: isCompleted || isActive
                    ? 'var(--vscode-editor-background)'
                    : 'var(--vscode-foreground)',
                  outlineColor: isActive ? 'var(--vscode-focusBorder)' : undefined,
                }}
              >
                {isCompleted ? '✓' : step.number}
              </div>
              <span
                className={`text-sm ${isActive ? 'font-medium' : 'opacity-60'}`}
              >
                {step.label}
              </span>
            </div>
          </React.Fragment>
        );
      })}
    </div>
  );
}

// =============================================================================
// Endpoint Step Component
// =============================================================================

interface EndpointStepProps {
  state: WizardState['endpoint'];
  onUpdate: (updates: Partial<WizardState['endpoint']>) => void;
  onTest: () => void;
  onNext: () => void;
}

function EndpointStep({ state, onUpdate, onTest, onNext }: EndpointStepProps): React.ReactElement {
  const [showApiKey, setShowApiKey] = useState(false);

  const canProceed = state.testResult?.success === true;

  return (
    <div className="space-y-4">
      <div className="text-center mb-4">
        <h3 className="text-lg font-medium">Connect to Endpoint</h3>
        <p className="text-sm opacity-60 mt-1">
          Enter your OpenAI-compatible endpoint URL
        </p>
      </div>

      {/* Endpoint URL */}
      <div className="space-y-1">
        <label className="block text-sm font-medium" htmlFor="endpoint-url">
          Endpoint URL <span className="text-red-500">*</span>
        </label>
        <input
          id="endpoint-url"
          type="text"
          className="input"
          value={state.baseUrl}
          onChange={(e) => onUpdate({ baseUrl: e.target.value, testResult: undefined })}
          placeholder="http://localhost:11434/v1"
        />
        <p className="text-xs opacity-60">
          Examples: http://localhost:11434/v1 (Ollama), http://localhost:1234/v1 (LM Studio)
        </p>
      </div>

      {/* API Key */}
      <div className="space-y-1">
        <label className="block text-sm font-medium" htmlFor="endpoint-key">
          API Key <span className="text-xs opacity-60">(optional for local servers)</span>
        </label>
        <div className="relative">
          <input
            id="endpoint-key"
            type={showApiKey ? 'text' : 'password'}
            className="input pr-14"
            value={state.apiKey}
            onChange={(e) => onUpdate({ apiKey: e.target.value })}
            placeholder="sk-..."
          />
          <button
            type="button"
            className="absolute right-2 top-1/2 -translate-y-1/2 text-xs opacity-60 hover:opacity-100"
            onClick={() => setShowApiKey(!showApiKey)}
          >
            {showApiKey ? 'Hide' : 'Show'}
          </button>
        </div>
      </div>

      {/* Test Connection Button */}
      <div className="flex items-center gap-3">
        <button
          className="btn btn-secondary"
          onClick={onTest}
          disabled={!state.baseUrl.trim() || state.testing}
        >
          {state.testing ? 'Testing...' : 'Test Connection'}
        </button>

        {/* Test Result */}
        {state.testResult && (
          <div className="flex items-center gap-2">
            {state.testResult.success ? (
              <>
                <span style={{ color: 'var(--vscode-testing-iconPassed)' }}>✓</span>
                <span className="text-sm">
                  Connected
                  {state.testResult.serverInfo?.models !== undefined && (
                    <span className="opacity-60">
                      {' '}({state.testResult.serverInfo.models} models found)
                    </span>
                  )}
                </span>
              </>
            ) : (
              <>
                <span style={{ color: 'var(--vscode-errorForeground)' }}>✗</span>
                <span className="text-sm" style={{ color: 'var(--vscode-errorForeground)' }}>
                  {state.testResult.error}
                </span>
              </>
            )}
          </div>
        )}
      </div>

      {/* Navigation */}
      <div className="flex justify-end pt-4">
        <button
          className="btn"
          onClick={onNext}
          disabled={!canProceed}
        >
          Next: Fetch Models
        </button>
      </div>
    </div>
  );
}

// =============================================================================
// Models Step Component
// =============================================================================

interface ModelsStepProps {
  state: WizardState['models'];
  endpointUrl: string;
  onUpdate: (updates: Partial<WizardState['models']>) => void;
  onFetch: () => void;
  onBack: () => void;
  onNext: () => void;
}

function ModelsStep({
  state,
  endpointUrl,
  onUpdate,
  onFetch,
  onBack,
  onNext,
}: ModelsStepProps): React.ReactElement {
  const models = state.result?.models || [];
  const canProceed = state.selected.size > 0;

  const handleToggleAll = () => {
    if (state.selected.size === models.length) {
      onUpdate({ selected: new Set() });
    } else {
      onUpdate({ selected: new Set(models.map((m) => m.id)) });
    }
  };

  const handleToggleModel = (modelId: string) => {
    const newSelected = new Set(state.selected);
    if (newSelected.has(modelId)) {
      newSelected.delete(modelId);
    } else {
      newSelected.add(modelId);
    }
    onUpdate({ selected: newSelected });
  };

  return (
    <div className="space-y-4">
      <div className="text-center mb-4">
        <h3 className="text-lg font-medium">Select Models</h3>
        <p className="text-sm opacity-60 mt-1">
          Choose which models to add to this provider
        </p>
      </div>

      {/* Fetch Models Button */}
      {!state.result && (
        <div className="text-center py-8">
          <button
            className="btn"
            onClick={onFetch}
            disabled={state.fetching}
          >
            {state.fetching ? 'Fetching Models...' : 'Fetch Models'}
          </button>
          <p className="text-sm opacity-60 mt-2">
            Querying {endpointUrl}/models
          </p>
        </div>
      )}

      {/* Error State */}
      {state.result && !state.result.success && (
        <div className="text-center py-8">
          <p style={{ color: 'var(--vscode-errorForeground)' }}>
            {state.result.error}
          </p>
          <button className="btn btn-secondary mt-4" onClick={onFetch}>
            Retry
          </button>
        </div>
      )}

      {/* Model List */}
      {state.result?.success && models.length > 0 && (
        <>
          <div className="flex justify-between items-center">
            <span className="text-sm opacity-60">
              {state.selected.size} of {models.length} selected
            </span>
            <button
              className="text-sm underline opacity-60 hover:opacity-100"
              onClick={handleToggleAll}
            >
              {state.selected.size === models.length ? 'Deselect All' : 'Select All'}
            </button>
          </div>

          <div
            className="max-h-64 overflow-y-auto border rounded p-2 space-y-1"
            style={{ borderColor: 'var(--vscode-input-border)' }}
          >
            {models.map((model) => (
              <label
                key={model.id}
                className="flex items-center gap-2 p-2 rounded cursor-pointer hover:bg-opacity-10"
                style={{
                  backgroundColor: state.selected.has(model.id)
                    ? 'var(--vscode-list-hoverBackground)'
                    : 'transparent',
                }}
              >
                <input
                  type="checkbox"
                  checked={state.selected.has(model.id)}
                  onChange={() => handleToggleModel(model.id)}
                  className="accent-current"
                />
                <span className="flex-1 text-sm font-mono">{model.id}</span>
                {model.owned_by && (
                  <span className="text-xs opacity-60">{model.owned_by}</span>
                )}
              </label>
            ))}
          </div>
        </>
      )}

      {/* Empty State */}
      {state.result?.success && models.length === 0 && (
        <div className="text-center py-8 opacity-60">
          No models found at this endpoint
        </div>
      )}

      {/* Navigation */}
      <div className="flex justify-between pt-4">
        <button className="btn btn-secondary" onClick={onBack}>
          Back
        </button>
        <button className="btn" onClick={onNext} disabled={!canProceed}>
          Next: Configure Routing
        </button>
      </div>
    </div>
  );
}

// =============================================================================
// Mapping Step Component
// =============================================================================

interface MappingStepProps {
  state: WizardState['mapping'];
  selectedModels: DiscoveredModel[];
  onUpdate: (updates: Partial<WizardState['mapping']>) => void;
  onBack: () => void;
  onComplete: () => void;
}

function MappingStep({
  state,
  selectedModels,
  onUpdate,
  onBack,
  onComplete,
}: MappingStepProps): React.ReactElement {
  const scenarios: { id: keyof WizardState['mapping']; label: string; description: string; required: boolean }[] = [
    { id: 'default', label: 'Default', description: 'Primary model for most requests', required: true },
    { id: 'think', label: 'Thinking', description: 'For reasoning/thinking tasks (DeepSeek R1, QwQ)', required: false },
    { id: 'background', label: 'Background', description: 'Fast model for background tasks', required: false },
    { id: 'longContext', label: 'Long Context', description: 'For large documents/codebases', required: false },
  ];

  const canComplete = !!state.default;

  return (
    <div className="space-y-4">
      <div className="text-center mb-4">
        <h3 className="text-lg font-medium">Configure Routing</h3>
        <p className="text-sm opacity-60 mt-1">
          Map models to different scenarios
        </p>
      </div>

      <div className="space-y-3">
        {scenarios.map((scenario) => (
          <div key={scenario.id} className="space-y-1">
            <label className="block text-sm font-medium" htmlFor={`mapping-${scenario.id}`}>
              {scenario.label}
              {scenario.required && <span className="text-red-500"> *</span>}
            </label>
            <select
              id={`mapping-${scenario.id}`}
              className="input"
              value={state[scenario.id] || ''}
              onChange={(e) => onUpdate({ [scenario.id]: e.target.value || undefined })}
            >
              <option value="">
                {scenario.required ? 'Select a model' : 'Not configured'}
              </option>
              {selectedModels.map((model) => (
                <option key={model.id} value={model.id}>
                  {model.id}
                </option>
              ))}
            </select>
            <p className="text-xs opacity-60">{scenario.description}</p>
          </div>
        ))}
      </div>

      {/* Navigation */}
      <div className="flex justify-between pt-4">
        <button className="btn btn-secondary" onClick={onBack}>
          Back
        </button>
        <button className="btn" onClick={onComplete} disabled={!canComplete}>
          Save Provider
        </button>
      </div>
    </div>
  );
}

// =============================================================================
// Main Wizard Component
// =============================================================================

export function ProviderSetupWizard({
  onComplete,
  onCancel,
  existingProviderNames,
}: ProviderSetupWizardProps): React.ReactElement {
  const [state, setState] = useState<WizardState>({
    step: 'endpoint',
    endpoint: {
      baseUrl: '',
      apiKey: '',
      testing: false,
    },
    models: {
      fetching: false,
      selected: new Set(),
    },
    mapping: {},
  });

  const [completedSteps, setCompletedSteps] = useState<Set<WizardStep>>(new Set());

  // Listen for test/fetch results from extension
  useEffect(() => {
    const cleanup = onMessage((message: ExtensionToWebViewMessage) => {
      switch (message.type) {
        case 'endpointTestResult':
          setState((prev) => ({
            ...prev,
            endpoint: {
              ...prev.endpoint,
              testing: false,
              testResult: message.payload,
            },
          }));
          break;

        case 'modelsDiscovered': {
          const result = message.payload;
          setState((prev) => ({
            ...prev,
            models: {
              fetching: false,
              result,
              selected: result.success
                ? new Set(result.models.map((m) => m.id))
                : prev.models.selected,
            },
          }));
          break;
        }
      }
    });

    return cleanup;
  }, []);

  // Handle test connection
  const handleTestConnection = useCallback(() => {
    setState((prev) => ({
      ...prev,
      endpoint: { ...prev.endpoint, testing: true },
    }));

    postMessage({
      type: 'testEndpoint',
      payload: {
        baseUrl: state.endpoint.baseUrl,
        apiKey: state.endpoint.apiKey || undefined,
      },
    });
  }, [state.endpoint.baseUrl, state.endpoint.apiKey]);

  // Handle fetch models
  const handleFetchModels = useCallback(() => {
    setState((prev) => ({
      ...prev,
      models: { ...prev.models, fetching: true },
    }));

    postMessage({
      type: 'fetchModels',
      payload: {
        baseUrl: state.endpoint.baseUrl,
        apiKey: state.endpoint.apiKey || undefined,
      },
    });
  }, [state.endpoint.baseUrl, state.endpoint.apiKey]);

  // Generate provider name from URL
  const generateProviderName = (baseUrl: string): string => {
    try {
      const url = new URL(baseUrl);
      const host = url.hostname;

      if (host.includes('localhost') || host === '127.0.0.1') {
        const port = url.port;
        if (port === '11434') return 'ollama';
        if (port === '1234') return 'lmstudio';
        return `local-${port}`;
      }

      const name = host
        .replace(/\.com$|\.ai$|\.io$|\.dev$/i, '')
        .replace(/[^a-zA-Z0-9]/g, '-')
        .toLowerCase();

      // Ensure unique name
      let suffix = 1;
      let uniqueName = name;
      while (existingProviderNames.includes(uniqueName)) {
        uniqueName = `${name}-${suffix}`;
        suffix++;
      }

      return uniqueName;
    } catch {
      return 'custom-provider';
    }
  };

  // Normalize base URL
  const normalizeBaseUrl = (baseUrl: string): string => {
    let url = baseUrl.trim();
    if (url.endsWith('/')) {
      url = url.slice(0, -1);
    }
    if (!url.endsWith('/v1') && !url.match(/\/v\d+$/)) {
      url = `${url}/v1`;
    }
    return url;
  };

  // Handle complete
  const handleComplete = useCallback(() => {
    const selectedModels = Array.from(state.models.selected);
    const providerName = generateProviderName(state.endpoint.baseUrl);

    const provider: Provider = {
      name: providerName,
      api_base_url: normalizeBaseUrl(state.endpoint.baseUrl),
      api_key: state.endpoint.apiKey || '${OPENAI_API_KEY}',
      models: selectedModels,
    };

    const routing: Partial<RouterConfig> = {};
    if (state.mapping.default) {
      routing.default = `${providerName}/${state.mapping.default}`;
    }
    if (state.mapping.think) {
      routing.think = `${providerName}/${state.mapping.think}`;
    }
    if (state.mapping.background) {
      routing.background = `${providerName}/${state.mapping.background}`;
    }
    if (state.mapping.longContext) {
      routing.longContext = `${providerName}/${state.mapping.longContext}`;
    }

    onComplete(provider, routing);
  }, [state, onComplete, existingProviderNames]);

  // Step navigation
  const goToStep = (step: WizardStep) => {
    setState((prev) => ({ ...prev, step }));
  };

  const completeStep = (step: WizardStep) => {
    setCompletedSteps((prev) => new Set([...prev, step]));
  };

  // Get selected models as array
  const selectedModels: DiscoveredModel[] =
    state.models.result?.models?.filter((m) => state.models.selected.has(m.id)) || [];

  return (
    <div className="card max-w-xl mx-auto">
      {/* Header */}
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-lg font-semibold">Add Provider</h2>
        <button
          className="text-sm opacity-60 hover:opacity-100"
          onClick={onCancel}
        >
          Cancel
        </button>
      </div>

      {/* Step Indicator */}
      <StepIndicator currentStep={state.step} completedSteps={completedSteps} />

      {/* Step Content */}
      {state.step === 'endpoint' && (
        <EndpointStep
          state={state.endpoint}
          onUpdate={(updates) =>
            setState((prev) => ({
              ...prev,
              endpoint: { ...prev.endpoint, ...updates },
            }))
          }
          onTest={handleTestConnection}
          onNext={() => {
            completeStep('endpoint');
            goToStep('models');
            // Auto-fetch models when moving to next step
            handleFetchModels();
          }}
        />
      )}

      {state.step === 'models' && (
        <ModelsStep
          state={state.models}
          endpointUrl={state.endpoint.baseUrl}
          onUpdate={(updates) =>
            setState((prev) => ({
              ...prev,
              models: {
                ...prev.models,
                ...updates,
                selected: updates.selected ?? prev.models.selected,
              },
            }))
          }
          onFetch={handleFetchModels}
          onBack={() => goToStep('endpoint')}
          onNext={() => {
            completeStep('models');
            // Auto-select default model
            const firstSelected = Array.from(state.models.selected)[0];
            setState((prev) => ({
              ...prev,
              step: 'mapping',
              mapping: {
                ...prev.mapping,
                default: prev.mapping.default || firstSelected,
              },
            }));
          }}
        />
      )}

      {state.step === 'mapping' && (
        <MappingStep
          state={state.mapping}
          selectedModels={selectedModels}
          onUpdate={(updates) =>
            setState((prev) => ({
              ...prev,
              mapping: { ...prev.mapping, ...updates },
            }))
          }
          onBack={() => goToStep('models')}
          onComplete={handleComplete}
        />
      )}
    </div>
  );
}

export default ProviderSetupWizard;
