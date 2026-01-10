// Providers Editor Component
// Allows adding, editing, and deleting LLM providers

import React, { useState, useCallback } from 'react';
import type { Provider } from '../../core/types';

// =============================================================================
// Types
// =============================================================================

interface ProvidersEditorProps {
  providers: Provider[];
  onAdd: (provider: Provider) => void;
  onUpdate: (originalName: string, provider: Provider) => void;
  onRemove: (name: string) => void;
}

interface ProviderFormData {
  name: string;
  api_base_url: string;
  api_key: string;
  models: string[];
}

// =============================================================================
// Provider Form Component
// =============================================================================

interface ProviderFormProps {
  provider?: Provider;
  onSave: (provider: Provider) => void;
  onCancel: () => void;
  existingNames: string[];
  isNew?: boolean;
}

function ProviderForm({
  provider,
  onSave,
  onCancel,
  existingNames,
  isNew = false,
}: ProviderFormProps): React.ReactElement {
  const [formData, setFormData] = useState<ProviderFormData>({
    name: provider?.name || '',
    api_base_url: provider?.api_base_url || '',
    api_key: provider?.api_key || '',
    models: provider?.models || [],
  });
  const [modelInput, setModelInput] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const validate = useCallback((): boolean => {
    const newErrors: Record<string, string> = {};

    if (!formData.name.trim()) {
      newErrors.name = 'Provider name is required';
    } else if (
      isNew &&
      existingNames.some((n) => n.toLowerCase() === formData.name.toLowerCase())
    ) {
      newErrors.name = 'Provider name already exists';
    }

    if (!formData.api_key.trim()) {
      newErrors.api_key = 'API key is required';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }, [formData, isNew, existingNames]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    onSave({
      ...formData,
      name: formData.name.trim(),
      api_base_url: formData.api_base_url.trim(),
      api_key: formData.api_key.trim(),
      models: formData.models,
    });
  };

  const handleAddModel = () => {
    const model = modelInput.trim();
    if (model && !formData.models.includes(model)) {
      setFormData((prev) => ({
        ...prev,
        models: [...prev.models, model],
      }));
      setModelInput('');
    }
  };

  const handleRemoveModel = (model: string) => {
    setFormData((prev) => ({
      ...prev,
      models: prev.models.filter((m) => m !== model),
    }));
  };

  const handleModelKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAddModel();
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Name */}
      <div className="space-y-1">
        <label className="block text-sm font-medium" htmlFor="provider-name">
          Name <span className="text-red-500">*</span>
        </label>
        <input
          id="provider-name"
          type="text"
          className={`input ${errors.name ? 'border-red-500' : ''}`}
          value={formData.name}
          onChange={(e) => {
            setFormData((prev) => ({ ...prev, name: e.target.value }));
            if (errors.name) setErrors((prev) => ({ ...prev, name: '' }));
          }}
          placeholder="e.g., openai, anthropic"
        />
        {errors.name && <p className="text-xs text-red-500">{errors.name}</p>}
      </div>

      {/* API Base URL */}
      <div className="space-y-1">
        <label className="block text-sm font-medium" htmlFor="provider-url">
          API Base URL
        </label>
        <input
          id="provider-url"
          type="text"
          className="input"
          value={formData.api_base_url}
          onChange={(e) =>
            setFormData((prev) => ({ ...prev, api_base_url: e.target.value }))
          }
          placeholder="e.g., https://api.openai.com/v1"
        />
      </div>

      {/* API Key */}
      <div className="space-y-1">
        <label className="block text-sm font-medium" htmlFor="provider-key">
          API Key <span className="text-red-500">*</span>
        </label>
        <div className="relative">
          <input
            id="provider-key"
            type={showApiKey ? 'text' : 'password'}
            className={`input pr-10 ${errors.api_key ? 'border-red-500' : ''}`}
            value={formData.api_key}
            onChange={(e) => {
              setFormData((prev) => ({ ...prev, api_key: e.target.value }));
              if (errors.api_key) setErrors((prev) => ({ ...prev, api_key: '' }));
            }}
            placeholder="Enter API key"
          />
          <button
            type="button"
            className="absolute right-2 top-1/2 -translate-y-1/2 text-xs opacity-60 hover:opacity-100"
            onClick={() => setShowApiKey(!showApiKey)}
          >
            {showApiKey ? 'Hide' : 'Show'}
          </button>
        </div>
        {errors.api_key && <p className="text-xs text-red-500">{errors.api_key}</p>}
      </div>

      {/* Models */}
      <div className="space-y-1">
        <label className="block text-sm font-medium">Models</label>
        <div className="flex gap-2">
          <input
            type="text"
            className="input flex-1"
            value={modelInput}
            onChange={(e) => setModelInput(e.target.value)}
            onKeyDown={handleModelKeyDown}
            placeholder="Enter model name and press Enter"
          />
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleAddModel}
          >
            Add
          </button>
        </div>
        {formData.models.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-2">
            {formData.models.map((model) => (
              <span
                key={model}
                className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded"
                style={{
                  backgroundColor: 'var(--vscode-badge-background)',
                  color: 'var(--vscode-badge-foreground)',
                }}
              >
                {model}
                <button
                  type="button"
                  className="hover:opacity-70"
                  onClick={() => handleRemoveModel(model)}
                >
                  x
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="flex justify-end gap-2 pt-2">
        <button type="button" className="btn btn-secondary" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn">
          {isNew ? 'Add Provider' : 'Save Changes'}
        </button>
      </div>
    </form>
  );
}

// =============================================================================
// Provider Card Component
// =============================================================================

interface ProviderCardProps {
  provider: Provider;
  onEdit: () => void;
  onDelete: () => void;
}

function ProviderCard({
  provider,
  onEdit,
  onDelete,
}: ProviderCardProps): React.ReactElement {
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  return (
    <div className="card">
      <div className="flex justify-between items-start">
        <div className="flex-1">
          <h3 className="font-medium">{provider.name}</h3>
          {provider.api_base_url && (
            <code className="text-xs opacity-60 block mt-1">
              {provider.api_base_url}
            </code>
          )}
          {provider.models && provider.models.length > 0 && (
            <div className="mt-2">
              <span className="text-xs opacity-60">
                {provider.models.length} model{provider.models.length !== 1 ? 's' : ''}:
              </span>
              <div className="flex flex-wrap gap-1 mt-1">
                {provider.models.slice(0, 3).map((model) => (
                  <span
                    key={model}
                    className="text-xs px-1.5 py-0.5 rounded"
                    style={{
                      backgroundColor: 'var(--vscode-badge-background)',
                      color: 'var(--vscode-badge-foreground)',
                    }}
                  >
                    {model}
                  </span>
                ))}
                {provider.models.length > 3 && (
                  <span className="text-xs opacity-60">
                    +{provider.models.length - 3} more
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
        <div className="flex gap-1">
          <button
            className="btn btn-secondary text-xs px-2 py-1"
            onClick={onEdit}
          >
            Edit
          </button>
          {showDeleteConfirm ? (
            <>
              <button
                className="text-xs px-2 py-1 rounded"
                style={{
                  backgroundColor: 'var(--vscode-errorForeground)',
                  color: 'var(--vscode-editor-background)',
                }}
                onClick={() => {
                  onDelete();
                  setShowDeleteConfirm(false);
                }}
              >
                Confirm
              </button>
              <button
                className="btn btn-secondary text-xs px-2 py-1"
                onClick={() => setShowDeleteConfirm(false)}
              >
                Cancel
              </button>
            </>
          ) : (
            <button
              className="btn btn-secondary text-xs px-2 py-1"
              onClick={() => setShowDeleteConfirm(true)}
            >
              Delete
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// Main Component
// =============================================================================

export function ProvidersEditor({
  providers,
  onAdd,
  onUpdate,
  onRemove,
}: ProvidersEditorProps): React.ReactElement {
  const [isAdding, setIsAdding] = useState(false);
  const [editingProvider, setEditingProvider] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  const existingNames = providers.map((p) => p.name);

  const filteredProviders = providers.filter((provider) => {
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    return (
      provider.name.toLowerCase().includes(term) ||
      provider.api_base_url?.toLowerCase().includes(term) ||
      provider.models?.some((m) => m.toLowerCase().includes(term))
    );
  });

  const handleAddProvider = (provider: Provider) => {
    onAdd(provider);
    setIsAdding(false);
  };

  const handleUpdateProvider = (originalName: string, provider: Provider) => {
    onUpdate(originalName, provider);
    setEditingProvider(null);
  };

  const providerBeingEdited = editingProvider
    ? providers.find((p) => p.name === editingProvider)
    : null;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex justify-between items-center">
        <h2 className="text-lg font-semibold">
          Providers{' '}
          <span className="text-sm font-normal opacity-60">
            ({filteredProviders.length}/{providers.length})
          </span>
        </h2>
        <button className="btn" onClick={() => setIsAdding(true)}>
          Add Provider
        </button>
      </div>

      {/* Search */}
      {providers.length > 0 && (
        <div className="relative">
          <input
            type="text"
            className="input"
            placeholder="Search providers..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          {searchTerm && (
            <button
              className="absolute right-2 top-1/2 -translate-y-1/2 text-xs opacity-60 hover:opacity-100"
              onClick={() => setSearchTerm('')}
            >
              Clear
            </button>
          )}
        </div>
      )}

      {/* Add Form */}
      {isAdding && (
        <div className="card">
          <h3 className="font-medium mb-4">Add New Provider</h3>
          <ProviderForm
            onSave={handleAddProvider}
            onCancel={() => setIsAdding(false)}
            existingNames={existingNames}
            isNew
          />
        </div>
      )}

      {/* Edit Form */}
      {editingProvider && providerBeingEdited && (
        <div className="card">
          <h3 className="font-medium mb-4">Edit Provider: {editingProvider}</h3>
          <ProviderForm
            provider={providerBeingEdited}
            onSave={(p) => handleUpdateProvider(editingProvider, p)}
            onCancel={() => setEditingProvider(null)}
            existingNames={existingNames.filter((n) => n !== editingProvider)}
          />
        </div>
      )}

      {/* Provider List */}
      {!isAdding && !editingProvider && (
        <div className="space-y-2">
          {filteredProviders.length === 0 ? (
            <div className="text-center py-8 opacity-60">
              {providers.length === 0 ? (
                <>
                  <p>No providers configured</p>
                  <p className="text-sm mt-2">
                    Click "Add Provider" to add your first LLM provider.
                  </p>
                </>
              ) : (
                <p>No providers match your search</p>
              )}
            </div>
          ) : (
            filteredProviders.map((provider) => (
              <ProviderCard
                key={provider.name}
                provider={provider}
                onEdit={() => setEditingProvider(provider.name)}
                onDelete={() => onRemove(provider.name)}
              />
            ))
          )}
        </div>
      )}
    </div>
  );
}

export default ProvidersEditor;
