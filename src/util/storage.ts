import * as vscode from 'vscode';

const ADMIN_KEY_SECRET = 'openaiOrgUsageMeter.adminApiKey';

/**
 * Wrapper for VS Code SecretStorage to manage the OpenAI admin API key.
 * Never logs or exposes the key value.
 */
export class StorageManager {
    constructor(private secretStorage: vscode.SecretStorage) { }

    async storeApiKey(apiKey: string): Promise<void> {
        await this.secretStorage.store(ADMIN_KEY_SECRET, apiKey);
    }

    async retrieveApiKey(): Promise<string | undefined> {
        return await this.secretStorage.get(ADMIN_KEY_SECRET);
    }

    async clearApiKey(): Promise<void> {
        await this.secretStorage.delete(ADMIN_KEY_SECRET);
    }
}
