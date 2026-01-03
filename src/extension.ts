import * as vscode from 'vscode';
import { StorageManager } from './util/storage';
import { Logger } from './util/logger';
import { UsageClient } from './openai/usageClient';
import { UsageViewProvider } from './ui/webview';
import {
    TimeWindow,
    GroupByOption,
    BucketWidth,
    UsageFetchParams,
} from './openai/usageTypes';

let storageManager: StorageManager;
let logger: Logger;
let usageClient: UsageClient;
let viewProvider: UsageViewProvider;
let statusBarItem: vscode.StatusBarItem;
let refreshTimer: NodeJS.Timeout | undefined;

export function activate(context: vscode.ExtensionContext) {
    logger = Logger.getInstance();
    logger.info('OpenAI Org Usage Meter extension activating');

    // Initialize components
    storageManager = new StorageManager(context.secrets);
    usageClient = new UsageClient();

    // Create status bar item
    statusBarItem = vscode.window.createStatusBarItem(
        vscode.StatusBarAlignment.Right,
        100
    );
    statusBarItem.command = 'openaiOrgUsageMeter.openUsageView';
    statusBarItem.text = 'OpenAI Meter: Set Key';
    statusBarItem.show();
    context.subscriptions.push(statusBarItem);

    // Create webview provider
    viewProvider = new UsageViewProvider(
        context.extensionUri,
        (window) => handleWindowChange(window),
        (groupBy) => handleGroupByChange(groupBy),
        () => handleRefreshNow()
    );

    context.subscriptions.push(
        vscode.window.registerWebviewViewProvider(
            'openaiOrgUsageMeter.usageView',
            viewProvider
        )
    );

    // Register commands
    context.subscriptions.push(
        vscode.commands.registerCommand(
            'openaiOrgUsageMeter.setAdminKey',
            () => handleSetAdminKey()
        )
    );

    context.subscriptions.push(
        vscode.commands.registerCommand(
            'openaiOrgUsageMeter.testConnection',
            () => handleTestConnection()
        )
    );

    context.subscriptions.push(
        vscode.commands.registerCommand(
            'openaiOrgUsageMeter.refreshNow',
            () => handleRefreshNow()
        )
    );

    context.subscriptions.push(
        vscode.commands.registerCommand(
            'openaiOrgUsageMeter.clearStoredKey',
            () => handleClearStoredKey()
        )
    );

    context.subscriptions.push(
        vscode.commands.registerCommand(
            'openaiOrgUsageMeter.openUsageView',
            () => handleOpenUsageView()
        )
    );

    // Initialize and start refresh loop
    initializeExtension();
}

export function deactivate() {
    if (refreshTimer) {
        clearInterval(refreshTimer);
    }
    logger.info('OpenAI Org Usage Meter extension deactivated');
}

async function initializeExtension() {
    const apiKey = await storageManager.retrieveApiKey();

    if (apiKey) {
        viewProvider.setApiKeyStatus(true);
        startRefreshLoop();
        await refreshUsageData();
    } else {
        viewProvider.setApiKeyStatus(false);
        logger.info('No API key configured');
    }
}

async function handleSetAdminKey() {
    const apiKey = await vscode.window.showInputBox({
        prompt: 'Enter your OpenAI admin API key',
        password: true,
        placeHolder: 'sk-...',
        ignoreFocusOut: true,
    });

    if (!apiKey) {
        return;
    }

    try {
        await storageManager.storeApiKey(apiKey);
        logger.info('API key stored successfully');
        viewProvider.setApiKeyStatus(true);
        vscode.window.showInformationMessage('OpenAI admin key saved successfully');

        // Start refresh loop and fetch initial data
        startRefreshLoop();
        await refreshUsageData();
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        logger.error('Failed to store API key', error as Error);
        vscode.window.showErrorMessage(`Failed to save API key: ${errorMessage}`);
    }
}

async function handleTestConnection() {
    const apiKey = await storageManager.retrieveApiKey();

    if (!apiKey) {
        vscode.window.showWarningMessage('Please set your API key first');
        return;
    }

    try {
        const config = vscode.workspace.getConfiguration('openaiOrgUsageMeter');
        const params = getUsageFetchParams(TimeWindow.MINUTES_60, GroupByOption.MODEL, config);

        logger.info('Testing connection...');
        const metrics = await usageClient.fetchUsage(apiKey, params);

        const message = `Connection successful!\n\nLast 60 minutes:\nInput: ${metrics.overall.inputTokens.toLocaleString()}\nOutput: ${metrics.overall.outputTokens.toLocaleString()}\nTotal: ${metrics.overall.totalTokens.toLocaleString()}\nRequests: ${metrics.overall.requests.toLocaleString()}`;

        vscode.window.showInformationMessage(message);
        logger.info('Connection test passed');
    } catch (error) {
        logger.error('Connection test failed', error as Error);
        vscode.window.showErrorMessage(`Connection failed: ${(error as Error).message}`);
    }
}

async function handleRefreshNow() {
    logger.info('Manual refresh triggered');
    await refreshUsageData();
}

async function handleClearStoredKey() {
    const confirm = await vscode.window.showWarningMessage(
        'Are you sure you want to clear the stored API key?',
        { modal: true },
        'Yes',
        'No'
    );

    if (confirm !== 'Yes') {
        return;
    }

    try {
        await storageManager.clearApiKey();
        logger.info('API key cleared');

        if (refreshTimer) {
            clearInterval(refreshTimer);
            refreshTimer = undefined;
        }

        statusBarItem.text = 'OpenAI Meter: Set Key';
        viewProvider.setApiKeyStatus(false);

        vscode.window.showInformationMessage('API key cleared successfully');
    } catch (error) {
        logger.error('Failed to clear API key', error as Error);
        vscode.window.showErrorMessage('Failed to clear API key');
    }
}

function handleOpenUsageView() {
    vscode.commands.executeCommand('openaiOrgUsageMeter.usageView.focus');
}

let currentWindow: TimeWindow = TimeWindow.MINUTES_60;
let currentGroupBy: GroupByOption = GroupByOption.MODEL;

async function handleWindowChange(window: TimeWindow) {
    currentWindow = window;
    logger.info(`Window changed to ${window}`);
    await refreshUsageData();
}

async function handleGroupByChange(groupBy: GroupByOption) {
    currentGroupBy = groupBy;
    logger.info(`GroupBy changed to ${groupBy}`);
    await refreshUsageData();
}

function startRefreshLoop() {
    const config = vscode.workspace.getConfiguration('openaiOrgUsageMeter');
    const intervalSeconds = config.get<number>('refreshIntervalSeconds', 60);

    // Clear existing timer
    if (refreshTimer) {
        clearInterval(refreshTimer);
    }

    // Set up new timer
    refreshTimer = setInterval(() => {
        refreshUsageData();
    }, intervalSeconds * 1000);

    logger.info(`Refresh loop started with interval ${intervalSeconds}s`);
}

async function refreshUsageData() {
    const apiKey = await storageManager.retrieveApiKey();

    if (!apiKey) {
        return;
    }

    try {
        const config = vscode.workspace.getConfiguration('openaiOrgUsageMeter');

        // Use current window and groupBy, or defaults from config
        const window = currentWindow || (config.get<TimeWindow>('defaultWindow', TimeWindow.MINUTES_60));
        const groupBy = currentGroupBy || (config.get<GroupByOption>('defaultGroupBy', GroupByOption.MODEL));

        const params = getUsageFetchParams(window, groupBy, config);

        logger.debug(`Refreshing usage data: window=${window}, groupBy=${groupBy}`);
        const metrics = await usageClient.fetchUsage(apiKey, params);
        const lastUpdated = usageClient.getLastUpdated(params);

        // Update status bar
        updateStatusBar(metrics.overall.inputTokens, metrics.overall.outputTokens, metrics.overall.requests, window);

        // Update webview
        viewProvider.updateMetrics(metrics, window, groupBy, lastUpdated);

        logger.debug('Usage data refreshed successfully');
    } catch (error) {
        logger.error('Failed to refresh usage data', error as Error);
        viewProvider.showError(`Failed to fetch data: ${(error as Error).message}`);
        statusBarItem.text = '$(warning) OpenAI Meter: Error';
    }
}

function getUsageFetchParams(
    window: TimeWindow,
    groupBy: GroupByOption,
    config: vscode.WorkspaceConfiguration
): UsageFetchParams {
    const modelsFilter = config.get<string[]>('modelsFilter', []);

    let startTime: number;
    let bucketWidth: BucketWidth;
    let limit: number;

    switch (window) {
        case TimeWindow.MINUTES_60:
            startTime = Math.floor(Date.now() / 1000) - 3600; // 60 minutes ago
            bucketWidth = BucketWidth.MINUTE;
            limit = 60;
            break;
        case TimeWindow.HOURS_24:
            startTime = Math.floor(Date.now() / 1000) - 86400; // 24 hours ago
            bucketWidth = BucketWidth.HOUR;
            limit = 24;
            break;
        case TimeWindow.DAYS_7:
            startTime = Math.floor(Date.now() / 1000) - 604800; // 7 days ago
            bucketWidth = BucketWidth.DAY;
            limit = 7;
            break;
        default:
            startTime = Math.floor(Date.now() / 1000) - 3600;
            bucketWidth = BucketWidth.MINUTE;
            limit = 60;
    }

    return {
        startTime,
        bucketWidth,
        limit,
        groupBy,
        modelsFilter: modelsFilter.length > 0 ? modelsFilter : undefined,
    };
}

function updateStatusBar(inputTokens: number, outputTokens: number, requests: number, window: TimeWindow) {
    const windowLabel = getWindowLabel(window);
    statusBarItem.text = `In: ${formatShort(inputTokens)}  Out: ${formatShort(outputTokens)}  Req: ${formatShort(requests)}  (${windowLabel})`;
}

function getWindowLabel(window: TimeWindow): string {
    switch (window) {
        case TimeWindow.MINUTES_60:
            return '60m';
        case TimeWindow.HOURS_24:
            return '24h';
        case TimeWindow.DAYS_7:
            return '7d';
        default:
            return '60m';
    }
}

function formatShort(num: number): string {
    if (num >= 1000000) {
        return (num / 1000000).toFixed(1) + 'M';
    } else if (num >= 1000) {
        return (num / 1000).toFixed(1) + 'K';
    } else {
        return num.toString();
    }
}
