// Select Model Command
import * as vscode from 'vscode';
import type { ConfigService } from '../services/ConfigService';

interface ModelQuickPickItem extends vscode.QuickPickItem {
  provider: string;
  model: string;
}

type RouterScenario = 'default' | 'background' | 'think' | 'longContext' | 'webSearch' | 'image';

export function registerSelectModelCommand(
  context: vscode.ExtensionContext,
  configService: ConfigService
): vscode.Disposable {
  return vscode.commands.registerCommand('ccr.selectModel', async () => {
    try {
      const config = await configService.getConfig();

      // Get all available models from providers
      const modelItems: ModelQuickPickItem[] = [];

      for (const provider of config.Providers || []) {
        for (const model of provider.models || []) {
          modelItems.push({
            label: model,
            description: provider.name,
            detail: `${provider.api_base_url}`,
            provider: provider.name,
            model: model,
          });
        }
      }

      if (modelItems.length === 0) {
        vscode.window.showWarningMessage(
          'No models configured. Please add providers first.'
        );
        return;
      }

      // First, select which router scenario to configure
      const scenarioItems: vscode.QuickPickItem[] = [
        {
          label: 'default',
          description: config.Router?.default || 'Not set',
          detail: 'Default model for general requests',
        },
        {
          label: 'background',
          description: config.Router?.background || 'Not set',
          detail: 'Model for background tasks',
        },
        {
          label: 'think',
          description: config.Router?.think || 'Not set',
          detail: 'Model for thinking/reasoning tasks (Plan Mode)',
        },
        {
          label: 'longContext',
          description: config.Router?.longContext || 'Not set',
          detail: 'Model for long context requests',
        },
        {
          label: 'webSearch',
          description: config.Router?.webSearch || 'Not set',
          detail: 'Model for web search tasks',
        },
        {
          label: 'image',
          description: config.Router?.image || 'Not set',
          detail: 'Model for image-related tasks',
        },
      ];

      const selectedScenario = await vscode.window.showQuickPick(scenarioItems, {
        placeHolder: 'Select router scenario to configure',
        title: 'CCR: Select Model - Choose Scenario',
      });

      if (!selectedScenario) {
        return;
      }

      // Then, select the model for that scenario
      const selectedModel = await vscode.window.showQuickPick(modelItems, {
        placeHolder: `Select model for "${selectedScenario.label}" scenario`,
        title: `CCR: Select Model - ${selectedScenario.label}`,
        matchOnDescription: true,
        matchOnDetail: true,
      });

      if (!selectedModel) {
        return;
      }

      // Update the router configuration
      const modelString = `${selectedModel.provider},${selectedModel.model}`;
      const routerUpdate: Partial<typeof config.Router> = {
        [selectedScenario.label as RouterScenario]: modelString,
      };

      await configService.updateRouter(routerUpdate);

      vscode.window.showInformationMessage(
        `Set ${selectedScenario.label} model to ${selectedModel.model} (${selectedModel.provider})`
      );
    } catch (error) {
      vscode.window.showErrorMessage(`Failed to select model: ${error}`);
    }
  });
}
