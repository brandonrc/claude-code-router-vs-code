// Preset Management Commands
import * as vscode from 'vscode';
import type { PresetService } from '../services/PresetService';
import type { ConfigService } from '../services/ConfigService';
import type { PresetSource } from '../../core/types';

export function registerPresetCommands(
  context: vscode.ExtensionContext,
  presetService: PresetService,
  configService: ConfigService
): vscode.Disposable[] {
  return [
    registerInstallPresetCommand(context, presetService),
    registerExportPresetCommand(context, presetService, configService),
    registerManagePresetsCommand(context, presetService),
    registerDeletePresetCommand(context, presetService),
  ];
}

function registerInstallPresetCommand(
  context: vscode.ExtensionContext,
  presetService: PresetService
): vscode.Disposable {
  return vscode.commands.registerCommand('ccr.installPreset', async () => {
    // Ask for preset source type
    const sourceType = await vscode.window.showQuickPick(
      [
        { label: 'From File', description: 'Install from local file', value: 'file' },
        { label: 'From URL', description: 'Install from URL', value: 'url' },
        { label: 'From GitHub', description: 'Install from GitHub repository', value: 'github' },
      ],
      {
        placeHolder: 'Select preset source',
        title: 'CCR: Install Preset',
      }
    );

    if (!sourceType) {
      return;
    }

    let source: PresetSource;

    switch (sourceType.value) {
      case 'file': {
        const files = await vscode.window.showOpenDialog({
          canSelectFiles: true,
          canSelectFolders: true,
          canSelectMany: false,
          filters: {
            'Preset Files': ['json', 'zip'],
          },
          title: 'Select Preset File or Directory',
        });

        if (!files || files.length === 0) {
          return;
        }

        source = { type: 'local', path: files[0].fsPath };
        break;
      }

      case 'url': {
        const url = await vscode.window.showInputBox({
          prompt: 'Enter preset URL',
          placeHolder: 'https://example.com/preset.json',
          title: 'CCR: Install Preset from URL',
          validateInput: (value) => {
            try {
              new URL(value);
              return null;
            } catch {
              return 'Please enter a valid URL';
            }
          },
        });

        if (!url) {
          return;
        }

        source = { type: 'url', url };
        break;
      }

      case 'github': {
        const repo = await vscode.window.showInputBox({
          prompt: 'Enter GitHub repository (owner/repo)',
          placeHolder: 'username/preset-name',
          title: 'CCR: Install Preset from GitHub',
          validateInput: (value) => {
            if (!/^[\w-]+\/[\w-]+$/.test(value)) {
              return 'Please enter in format: owner/repo';
            }
            return null;
          },
        });

        if (!repo) {
          return;
        }

        source = { type: 'github', repo };
        break;
      }

      default:
        return;
    }

    // Install preset
    try {
      await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: 'Installing preset...',
          cancellable: false,
        },
        async () => {
          await presetService.installPreset(source);
        }
      );

      vscode.window.showInformationMessage('Preset installed successfully');

      // Refresh presets tree
      vscode.commands.executeCommand('ccr.refreshPresets');
    } catch (error) {
      vscode.window.showErrorMessage(`Failed to install preset: ${error}`);
    }
  });
}

function registerExportPresetCommand(
  context: vscode.ExtensionContext,
  presetService: PresetService,
  configService: ConfigService
): vscode.Disposable {
  return vscode.commands.registerCommand('ccr.exportPreset', async () => {
    // Get preset name
    const name = await vscode.window.showInputBox({
      prompt: 'Enter preset name',
      placeHolder: 'my-preset',
      title: 'CCR: Export Preset',
      validateInput: (value) => {
        if (!value || value.trim().length === 0) {
          return 'Preset name is required';
        }
        if (!/^[\w-]+$/.test(value)) {
          return 'Preset name can only contain letters, numbers, underscores, and hyphens';
        }
        return null;
      },
    });

    if (!name) {
      return;
    }

    // Get optional description
    const description = await vscode.window.showInputBox({
      prompt: 'Enter preset description (optional)',
      placeHolder: 'A brief description of this preset',
      title: 'CCR: Export Preset - Description',
    });

    // Get optional author
    const author = await vscode.window.showInputBox({
      prompt: 'Enter author name (optional)',
      placeHolder: 'Your Name',
      title: 'CCR: Export Preset - Author',
    });

    try {
      const config = await configService.getConfig();
      const result = await presetService.exportPreset(name, config, {
        description: description || undefined,
        author: author || undefined,
      });

      const openFolder = await vscode.window.showInformationMessage(
        `Preset exported successfully (${result.sanitizedCount} sensitive fields sanitized)`,
        'Open Folder'
      );

      if (openFolder === 'Open Folder') {
        vscode.env.openExternal(vscode.Uri.file(result.path));
      }

      // Refresh presets tree
      vscode.commands.executeCommand('ccr.refreshPresets');
    } catch (error) {
      vscode.window.showErrorMessage(`Failed to export preset: ${error}`);
    }
  });
}

function registerManagePresetsCommand(
  context: vscode.ExtensionContext,
  presetService: PresetService
): vscode.Disposable {
  return vscode.commands.registerCommand('ccr.managePresets', async () => {
    const presets = await presetService.listPresets();

    if (presets.length === 0) {
      vscode.window.showInformationMessage(
        'No presets installed. Use "CCR: Install Preset" to add one.'
      );
      return;
    }

    const presetItems = presets.map((preset) => ({
      label: preset.name,
      description: preset.metadata?.description || '',
      detail: preset.metadata?.author ? `by ${preset.metadata.author}` : preset.path,
      preset,
    }));

    const selected = await vscode.window.showQuickPick(presetItems, {
      placeHolder: 'Select a preset to manage',
      title: 'CCR: Manage Presets',
    });

    if (!selected) {
      return;
    }

    // Show actions for selected preset
    const action = await vscode.window.showQuickPick(
      [
        { label: 'Apply', description: 'Apply this preset to current config' },
        { label: 'View Details', description: 'Show preset information' },
        { label: 'Delete', description: 'Remove this preset' },
      ],
      {
        placeHolder: `Select action for "${selected.label}"`,
        title: `CCR: Manage Preset - ${selected.label}`,
      }
    );

    if (!action) {
      return;
    }

    switch (action.label) {
      case 'Apply':
        // TODO: Show dynamic form for user values if preset has schema
        vscode.window.showInformationMessage(
          'Preset application with dynamic forms coming soon. Use the WebView UI for now.'
        );
        break;

      case 'View Details': {
        const preset = await presetService.loadPreset(selected.preset.name);
        const details = [
          `Name: ${selected.preset.name}`,
          `Version: ${preset.metadata?.version || 'N/A'}`,
          `Author: ${preset.metadata?.author || 'N/A'}`,
          `Description: ${preset.metadata?.description || 'N/A'}`,
          `Providers: ${preset.config.Providers?.length || 0}`,
          `Has Schema: ${preset.schema ? 'Yes' : 'No'}`,
        ].join('\n');

        vscode.window.showInformationMessage(details, { modal: true });
        break;
      }

      case 'Delete': {
        const confirm = await vscode.window.showWarningMessage(
          `Are you sure you want to delete preset "${selected.label}"?`,
          { modal: true },
          'Delete'
        );

        if (confirm === 'Delete') {
          await presetService.deletePreset(selected.preset.name);
          vscode.window.showInformationMessage('Preset deleted');
          vscode.commands.executeCommand('ccr.refreshPresets');
        }
        break;
      }
    }
  });
}

function registerDeletePresetCommand(
  context: vscode.ExtensionContext,
  presetService: PresetService
): vscode.Disposable {
  return vscode.commands.registerCommand(
    'ccr.deletePreset',
    async (item?: { name: string }) => {
      const name = item?.name;

      if (!name) {
        // Called from command palette, show picker
        vscode.commands.executeCommand('ccr.managePresets');
        return;
      }

      const confirm = await vscode.window.showWarningMessage(
        `Are you sure you want to delete preset "${name}"?`,
        { modal: true },
        'Delete'
      );

      if (confirm === 'Delete') {
        try {
          await presetService.deletePreset(name);
          vscode.window.showInformationMessage('Preset deleted');
          vscode.commands.executeCommand('ccr.refreshPresets');
        } catch (error) {
          vscode.window.showErrorMessage(`Failed to delete preset: ${error}`);
        }
      }
    }
  );
}
