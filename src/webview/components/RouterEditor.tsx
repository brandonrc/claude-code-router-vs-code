// Router Editor Component
// Allows configuring model routing for different scenarios

import React from 'react';
import type { RouterConfig, Provider } from '../../core/types';

// =============================================================================
// Types
// =============================================================================

interface RouterEditorProps {
  router: RouterConfig;
  providers: Provider[];
  forceUseImageAgent?: boolean;
  onChange: (router: Partial<RouterConfig>) => void;
  onForceUseImageAgentChange?: (value: boolean) => void;
}

interface ModelOption {
  value: string;
  label: string;
  provider: string;
  model: string;
}

// =============================================================================
// Scenario Descriptions
// =============================================================================

const SCENARIO_INFO: Record<string, { label: string; description: string }> = {
  default: {
    label: 'Default',
    description: 'The default model used for most requests',
  },
  background: {
    label: 'Background',
    description: 'Model for background tasks (typically lightweight)',
  },
  think: {
    label: 'Think',
    description: 'Model for thinking-intensive tasks (Plan Mode)',
  },
  longContext: {
    label: 'Long Context',
    description: 'Model for requests exceeding context threshold',
  },
  webSearch: {
    label: 'Web Search',
    description: 'Model for web search related tasks',
  },
  image: {
    label: 'Image',
    description: 'Model for image-related tasks (beta)',
  },
};

// =============================================================================
// Model Select Component
// =============================================================================

interface ModelSelectProps {
  id: string;
  value: string;
  options: ModelOption[];
  onChange: (value: string) => void;
  placeholder?: string;
}

function ModelSelect({
  id,
  value,
  options,
  onChange,
  placeholder = 'Select a model...',
}: ModelSelectProps): React.ReactElement {
  // Group options by provider
  const groupedOptions = options.reduce<Record<string, ModelOption[]>>((acc, opt) => {
    if (!acc[opt.provider]) {
      acc[opt.provider] = [];
    }
    acc[opt.provider].push(opt);
    return acc;
  }, {});

  return (
    <select
      id={id}
      className="input"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">{placeholder}</option>
      {Object.entries(groupedOptions).map(([provider, models]) => (
        <optgroup key={provider} label={provider}>
          {models.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.model}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}

// =============================================================================
// Scenario Card Component
// =============================================================================

interface ScenarioCardProps {
  scenario: keyof typeof SCENARIO_INFO;
  value: string;
  options: ModelOption[];
  onChange: (value: string) => void;
  extra?: React.ReactNode;
}

function ScenarioCard({
  scenario,
  value,
  options,
  onChange,
  extra,
}: ScenarioCardProps): React.ReactElement {
  const info = SCENARIO_INFO[scenario];

  return (
    <div className="card">
      <div className="flex flex-col gap-2">
        <div>
          <label
            htmlFor={`router-${scenario}`}
            className="block text-sm font-medium"
          >
            {info.label}
          </label>
          <p className="text-xs opacity-60">{info.description}</p>
        </div>
        <div className="flex gap-2 items-center">
          <div className="flex-1">
            <ModelSelect
              id={`router-${scenario}`}
              value={value}
              options={options}
              onChange={onChange}
            />
          </div>
          {extra}
        </div>
        {value && (
          <div className="text-xs opacity-60">
            Selected: <code>{value}</code>
          </div>
        )}
      </div>
    </div>
  );
}

// =============================================================================
// Main Component
// =============================================================================

export function RouterEditor({
  router,
  providers,
  forceUseImageAgent,
  onChange,
  onForceUseImageAgentChange,
}: RouterEditorProps): React.ReactElement {
  // Build model options from providers
  const modelOptions: ModelOption[] = providers.flatMap((provider) => {
    if (!provider.models || provider.models.length === 0) return [];
    return provider.models.map((model) => ({
      value: `${provider.name},${model}`,
      label: `${provider.name}, ${model}`,
      provider: provider.name,
      model,
    }));
  });

  const handleScenarioChange = (scenario: string, value: string) => {
    onChange({ [scenario]: value });
  };

  const handleThresholdChange = (value: number) => {
    onChange({ longContextThreshold: value });
  };

  if (modelOptions.length === 0) {
    return (
      <div className="space-y-4">
        <h2 className="text-lg font-semibold">Router Configuration</h2>
        <div className="card">
          <p className="opacity-60">
            No models available. Add a provider with models first.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h2 className="text-lg font-semibold">Router Configuration</h2>
      </div>

      <p className="text-sm opacity-60">
        Configure which model should handle different types of requests.
        Format: provider,model
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Default */}
        <ScenarioCard
          scenario="default"
          value={router.default || ''}
          options={modelOptions}
          onChange={(v) => handleScenarioChange('default', v)}
        />

        {/* Background */}
        <ScenarioCard
          scenario="background"
          value={router.background || ''}
          options={modelOptions}
          onChange={(v) => handleScenarioChange('background', v)}
        />

        {/* Think */}
        <ScenarioCard
          scenario="think"
          value={router.think || ''}
          options={modelOptions}
          onChange={(v) => handleScenarioChange('think', v)}
        />

        {/* Long Context */}
        <ScenarioCard
          scenario="longContext"
          value={router.longContext || ''}
          options={modelOptions}
          onChange={(v) => handleScenarioChange('longContext', v)}
          extra={
            <div className="w-32">
              <input
                type="number"
                className="input text-xs"
                value={router.longContextThreshold || 60000}
                onChange={(e) => handleThresholdChange(parseInt(e.target.value) || 60000)}
                placeholder="Threshold"
                title="Token threshold for long context routing"
              />
            </div>
          }
        />

        {/* Web Search */}
        <ScenarioCard
          scenario="webSearch"
          value={router.webSearch || ''}
          options={modelOptions}
          onChange={(v) => handleScenarioChange('webSearch', v)}
        />

        {/* Image */}
        <ScenarioCard
          scenario="image"
          value={router.image || ''}
          options={modelOptions}
          onChange={(v) => handleScenarioChange('image', v)}
          extra={
            onForceUseImageAgentChange && (
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="forceUseImageAgent"
                  checked={forceUseImageAgent || false}
                  onChange={(e) => onForceUseImageAgentChange(e.target.checked)}
                  className="rounded"
                />
                <label
                  htmlFor="forceUseImageAgent"
                  className="text-xs cursor-pointer"
                  title="Force use image agent for all image requests"
                >
                  Force
                </label>
              </div>
            )
          }
        />
      </div>

      {/* Help text */}
      <div className="text-xs opacity-60 p-3 rounded" style={{ backgroundColor: 'var(--vscode-textBlockQuote-background)' }}>
        <strong>Note:</strong> Routes are evaluated in order: image, webSearch, longContext, think, background, default.
        If a scenario is not configured, the request falls through to the next matching scenario.
      </div>
    </div>
  );
}

export default RouterEditor;
