// Presets Panel Component
// Full preset management UI with dynamic configuration forms

import React, { useState, useCallback, useEffect } from 'react';
import type {
  PresetInfo,
  PresetFile,
  UserInputValues,
  Provider,
} from '../../core/types';
import { postMessage, onMessage } from '../lib/protocol';
import type { ExtensionToWebViewMessage } from '../lib/protocol';
import { DynamicForm } from './DynamicForm';

// =============================================================================
// Types
// =============================================================================

interface PresetsPanelProps {
  presets: PresetInfo[];
  providers?: Provider[];
}

type ViewMode = 'list' | 'detail' | 'install';

// =============================================================================
// Preset Card Component
// =============================================================================

interface PresetCardProps {
  preset: PresetInfo;
  onViewDetail: () => void;
  onApply: () => void;
  onDelete: () => void;
}

function PresetCard({
  preset,
  onViewDetail,
  onApply,
  onDelete,
}: PresetCardProps): React.ReactElement {
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  return (
    <div className="card">
      <div className="flex justify-between items-start">
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <h3 className="font-medium">{preset.name}</h3>
            {preset.metadata?.version && (
              <span
                className="text-xs px-1.5 py-0.5 rounded"
                style={{
                  backgroundColor: 'var(--vscode-badge-background)',
                  color: 'var(--vscode-badge-foreground)',
                }}
              >
                v{preset.metadata.version}
              </span>
            )}
          </div>
          {preset.metadata?.description && (
            <p className="text-sm opacity-60 mt-1">
              {preset.metadata.description}
            </p>
          )}
          <div className="flex gap-3 mt-2 text-xs opacity-50">
            {preset.metadata?.author && <span>by {preset.metadata.author}</span>}
            {preset.metadata?.sourceType && (
              <span className="capitalize">{preset.metadata.sourceType}</span>
            )}
          </div>
          {preset.metadata?.keywords && preset.metadata.keywords.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-2">
              {preset.metadata.keywords.slice(0, 3).map((keyword) => (
                <span
                  key={keyword}
                  className="text-xs px-1.5 py-0.5 rounded opacity-60"
                  style={{ backgroundColor: 'var(--vscode-textBlockQuote-background)' }}
                >
                  {keyword}
                </span>
              ))}
              {preset.metadata.keywords.length > 3 && (
                <span className="text-xs opacity-50">
                  +{preset.metadata.keywords.length - 3}
                </span>
              )}
            </div>
          )}
        </div>
        <div className="flex gap-1">
          <button
            className="btn btn-secondary text-xs px-2 py-1"
            onClick={onViewDetail}
          >
            Details
          </button>
          <button
            className="btn text-xs px-2 py-1"
            onClick={onApply}
          >
            Apply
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
// Install Form Component
// =============================================================================

interface InstallFormProps {
  onInstall: (url: string, name?: string) => void;
  onCancel: () => void;
  isInstalling: boolean;
}

function InstallForm({
  onInstall,
  onCancel,
  isInstalling,
}: InstallFormProps): React.ReactElement {
  const [url, setUrl] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) {
      setError('Repository URL is required');
      return;
    }
    onInstall(url.trim(), name.trim() || undefined);
  };

  return (
    <div className="card">
      <h3 className="font-medium mb-4">Install Preset</h3>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1">
          <label className="block text-sm font-medium" htmlFor="preset-url">
            GitHub Repository <span className="text-red-500">*</span>
          </label>
          <input
            id="preset-url"
            type="text"
            className={`input ${error ? 'border-red-500' : ''}`}
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              if (error) setError('');
            }}
            placeholder="user/repo or https://github.com/user/repo"
            disabled={isInstalling}
          />
          {error && <p className="text-xs text-red-500">{error}</p>}
          <p className="text-xs opacity-60">
            Enter a GitHub repository URL or owner/repo format
          </p>
        </div>

        <div className="space-y-1">
          <label className="block text-sm font-medium" htmlFor="preset-name">
            Preset Name (optional)
          </label>
          <input
            id="preset-name"
            type="text"
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Leave empty to use repository name"
            disabled={isInstalling}
          />
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onCancel}
            disabled={isInstalling}
          >
            Cancel
          </button>
          <button type="submit" className="btn" disabled={isInstalling}>
            {isInstalling ? 'Installing...' : 'Install'}
          </button>
        </div>
      </form>
    </div>
  );
}

// =============================================================================
// Preset Detail Component
// =============================================================================

interface PresetDetailProps {
  preset: PresetFile;
  presetName: string;
  providers: Provider[];
  onApply: (values: UserInputValues) => void;
  onClose: () => void;
  isApplying: boolean;
}

function PresetDetail({
  preset,
  presetName,
  providers,
  onApply,
  onClose,
  isApplying,
}: PresetDetailProps): React.ReactElement {
  const metadata = preset.metadata;
  const hasSchema = preset.schema && preset.schema.length > 0;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex justify-between items-start">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold">{metadata?.name || presetName}</h2>
            {metadata?.version && (
              <span
                className="text-xs px-1.5 py-0.5 rounded"
                style={{
                  backgroundColor: 'var(--vscode-badge-background)',
                  color: 'var(--vscode-badge-foreground)',
                }}
              >
                v{metadata.version}
              </span>
            )}
          </div>
          {metadata?.author && (
            <p className="text-sm opacity-60 mt-1">by {metadata.author}</p>
          )}
        </div>
        <button className="btn btn-secondary text-sm" onClick={onClose}>
          Back
        </button>
      </div>

      {/* Description */}
      {metadata?.description && (
        <p className="text-sm">{metadata.description}</p>
      )}

      {/* Links */}
      <div className="flex gap-4 text-sm">
        {metadata?.homepage && (
          <button
            className="opacity-60 hover:opacity-100 hover:underline"
            onClick={() =>
              postMessage({
                type: 'openExternal',
                payload: { url: metadata.homepage! },
              })
            }
          >
            Homepage
          </button>
        )}
        {metadata?.repository && (
          <button
            className="opacity-60 hover:opacity-100 hover:underline"
            onClick={() =>
              postMessage({
                type: 'openExternal',
                payload: { url: metadata.repository! },
              })
            }
          >
            Repository
          </button>
        )}
      </div>

      {/* Keywords */}
      {metadata?.keywords && metadata.keywords.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {metadata.keywords.map((keyword) => (
            <span
              key={keyword}
              className="text-xs px-2 py-1 rounded"
              style={{ backgroundColor: 'var(--vscode-textBlockQuote-background)' }}
            >
              {keyword}
            </span>
          ))}
        </div>
      )}

      {/* Configuration Preview */}
      {preset.config && (
        <div className="card">
          <h3 className="font-medium mb-2">Configuration Preview</h3>
          <div className="text-xs space-y-1 opacity-60">
            {preset.config.Providers && (
              <p>
                {preset.config.Providers.length} provider(s) will be configured
              </p>
            )}
            {preset.config.Router && (
              <p>Router scenarios will be updated</p>
            )}
          </div>
        </div>
      )}

      {/* Dynamic Form or Quick Apply */}
      {hasSchema ? (
        <div className="card">
          <h3 className="font-medium mb-4">Configuration Required</h3>
          <DynamicForm
            schema={preset.schema!}
            providers={providers}
            onSubmit={onApply}
            onCancel={onClose}
            isSubmitting={isApplying}
            submitLabel="Apply Preset"
          />
        </div>
      ) : (
        <div className="flex gap-2">
          <button className="btn" onClick={() => onApply({})} disabled={isApplying}>
            {isApplying ? 'Applying...' : 'Apply Preset'}
          </button>
        </div>
      )}
    </div>
  );
}

// =============================================================================
// Main Component
// =============================================================================

export function PresetsPanel({
  presets,
  providers = [],
}: PresetsPanelProps): React.ReactElement {
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [selectedPreset, setSelectedPreset] = useState<PresetFile | null>(null);
  const [selectedPresetName, setSelectedPresetName] = useState<string>('');
  const [isInstalling, setIsInstalling] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  // Listen for preset loaded event
  useEffect(() => {
    const cleanup = onMessage((message: ExtensionToWebViewMessage) => {
      switch (message.type) {
        case 'presetLoaded':
          setSelectedPreset(message.payload);
          setViewMode('detail');
          break;
        case 'presetInstalled':
          setIsInstalling(false);
          setViewMode('list');
          break;
        case 'error':
          setIsInstalling(false);
          setIsApplying(false);
          break;
      }
    });
    return cleanup;
  }, []);

  const handleViewDetail = useCallback((preset: PresetInfo) => {
    setSelectedPresetName(preset.name);
    postMessage({ type: 'getPreset', payload: { name: preset.name } });
  }, []);

  const handleApplyFromList = useCallback((preset: PresetInfo) => {
    setSelectedPresetName(preset.name);
    postMessage({ type: 'getPreset', payload: { name: preset.name } });
  }, []);

  const handleApplyPreset = useCallback(
    (values: UserInputValues) => {
      setIsApplying(true);
      postMessage({
        type: 'applyPreset',
        payload: { name: selectedPresetName, values },
      });
      setTimeout(() => {
        setIsApplying(false);
        setViewMode('list');
        setSelectedPreset(null);
      }, 1000);
    },
    [selectedPresetName]
  );

  const handleDeletePreset = useCallback((name: string) => {
    postMessage({ type: 'deletePreset', payload: { name } });
  }, []);

  const handleInstallPreset = useCallback((url: string, name?: string) => {
    setIsInstalling(true);
    postMessage({
      type: 'installPreset',
      payload: {
        source: { type: 'github', repo: url },
        name,
      },
    });
  }, []);

  const filteredPresets = presets.filter((preset) => {
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    return (
      preset.name.toLowerCase().includes(term) ||
      preset.metadata?.description?.toLowerCase().includes(term) ||
      preset.metadata?.author?.toLowerCase().includes(term) ||
      preset.metadata?.keywords?.some((k) => k.toLowerCase().includes(term))
    );
  });

  // Render based on view mode
  if (viewMode === 'install') {
    return (
      <div className="space-y-4">
        <InstallForm
          onInstall={handleInstallPreset}
          onCancel={() => setViewMode('list')}
          isInstalling={isInstalling}
        />
      </div>
    );
  }

  if (viewMode === 'detail' && selectedPreset) {
    return (
      <PresetDetail
        preset={selectedPreset}
        presetName={selectedPresetName}
        providers={providers}
        onApply={handleApplyPreset}
        onClose={() => {
          setViewMode('list');
          setSelectedPreset(null);
        }}
        isApplying={isApplying}
      />
    );
  }

  // List view
  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex justify-between items-center">
        <h2 className="text-lg font-semibold">
          Installed Presets{' '}
          <span className="text-sm font-normal opacity-60">
            ({filteredPresets.length}/{presets.length})
          </span>
        </h2>
        <button className="btn" onClick={() => setViewMode('install')}>
          Install Preset
        </button>
      </div>

      {/* Search */}
      {presets.length > 0 && (
        <div className="relative">
          <input
            type="text"
            className="input"
            placeholder="Search presets..."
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

      {/* Presets List */}
      {filteredPresets.length === 0 ? (
        <div className="text-center py-8 opacity-60">
          {presets.length === 0 ? (
            <>
              <p>No presets installed</p>
              <p className="text-sm mt-2">
                Click "Install Preset" to add a configuration preset from GitHub.
              </p>
            </>
          ) : (
            <p>No presets match your search</p>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {filteredPresets.map((preset) => (
            <PresetCard
              key={preset.name}
              preset={preset}
              onViewDetail={() => handleViewDetail(preset)}
              onApply={() => handleApplyFromList(preset)}
              onDelete={() => handleDeletePreset(preset.name)}
            />
          ))}
        </div>
      )}

      {/* Help Text */}
      <div
        className="text-xs opacity-60 p-3 rounded"
        style={{ backgroundColor: 'var(--vscode-textBlockQuote-background)' }}
      >
        <strong>Tip:</strong> Presets contain pre-configured providers and router settings.
        Install presets from GitHub repositories or use the command palette
        (Ctrl+Shift+P / Cmd+Shift+P) for more options.
      </div>
    </div>
  );
}

export default PresetsPanel;
