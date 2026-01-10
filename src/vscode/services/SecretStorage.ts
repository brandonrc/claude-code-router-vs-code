// Secret Storage Service
import * as vscode from 'vscode';
import type { ISecretStorageService } from '../../core/types';

const API_KEY_PREFIX = 'ccr.apiKey.';

export class SecretStorageService implements ISecretStorageService {
  constructor(private secrets: vscode.SecretStorage) {}

  /**
   * Store API key securely
   */
  async storeApiKey(provider: string, apiKey: string): Promise<void> {
    const key = `${API_KEY_PREFIX}${provider}`;
    await this.secrets.store(key, apiKey);
  }

  /**
   * Retrieve API key
   */
  async getApiKey(provider: string): Promise<string | undefined> {
    const key = `${API_KEY_PREFIX}${provider}`;
    return this.secrets.get(key);
  }

  /**
   * Delete API key
   */
  async deleteApiKey(provider: string): Promise<void> {
    const key = `${API_KEY_PREFIX}${provider}`;
    await this.secrets.delete(key);
  }

  /**
   * List all stored provider names
   */
  async listProviders(): Promise<string[]> {
    // VS Code SecretStorage doesn't provide a list method
    // We need to track stored providers separately
    // For now, return empty array - this would need enhancement
    return [];
  }

  /**
   * Store arbitrary secret
   */
  async store(key: string, value: string): Promise<void> {
    await this.secrets.store(key, value);
  }

  /**
   * Get arbitrary secret
   */
  async get(key: string): Promise<string | undefined> {
    return this.secrets.get(key);
  }

  /**
   * Delete arbitrary secret
   */
  async delete(key: string): Promise<void> {
    await this.secrets.delete(key);
  }
}
