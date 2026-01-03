import * as vscode from 'vscode';
import { GroupedMetrics, TimeWindow, GroupByOption } from '../openai/usageTypes';

/**
 * Webview provider for the usage view in the bottom pane
 */
export class UsageViewProvider implements vscode.WebviewViewProvider {
    private view?: vscode.WebviewView;
    private hasApiKey: boolean = false;
    private currentMetrics?: GroupedMetrics;
    private currentWindow: TimeWindow = TimeWindow.MINUTES_60;
    private currentGroupBy: GroupByOption = GroupByOption.MODEL;
    private lastUpdated?: string;
    private errorMessage?: string;

    constructor(
        private readonly extensionUri: vscode.Uri,
        private readonly onWindowChange: (window: TimeWindow) => void,
        private readonly onGroupByChange: (groupBy: GroupByOption) => void,
        private readonly onRefresh: () => void
    ) { }

    resolveWebviewView(
        webviewView: vscode.WebviewView,
        context: vscode.WebviewViewResolveContext,
        token: vscode.CancellationToken
    ): void | Thenable<void> {
        this.view = webviewView;

        webviewView.webview.options = {
            enableScripts: true,
            localResourceRoots: [this.extensionUri],
        };

        webviewView.webview.html = this.getHtmlContent();

        // Handle messages from webview
        webviewView.webview.onDidReceiveMessage((message) => {
            switch (message.type) {
                case 'windowChange':
                    this.currentWindow = message.window;
                    this.onWindowChange(message.window);
                    break;
                case 'groupByChange':
                    this.currentGroupBy = message.groupBy;
                    this.onGroupByChange(message.groupBy);
                    break;
                case 'refresh':
                    this.onRefresh();
                    break;
                case 'setKey':
                    vscode.commands.executeCommand('openaiOrgUsageMeter.setAdminKey');
                    break;
            }
        });
    }

    setApiKeyStatus(hasKey: boolean): void {
        this.hasApiKey = hasKey;
        this.updateView();
    }

    updateMetrics(metrics: GroupedMetrics, window: TimeWindow, groupBy: GroupByOption, lastUpdated?: string): void {
        this.currentMetrics = metrics;
        this.currentWindow = window;
        this.currentGroupBy = groupBy;
        this.lastUpdated = lastUpdated;
        this.errorMessage = undefined;
        this.updateView();
    }

    showError(error: string): void {
        this.errorMessage = error;
        this.updateView();
    }

    private updateView(): void {
        if (this.view) {
            this.view.webview.html = this.getHtmlContent();
        }
    }

    private getHtmlContent(): string {
        if (!this.hasApiKey) {
            return this.getSetupHtml();
        }

        return this.getUsageHtml();
    }

    private getSetupHtml(): string {
        return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline';">
  <title>OpenAI Meter Setup</title>
  <style>
    body {
      padding: 20px;
      font-family: var(--vscode-font-family);
      color: var(--vscode-foreground);
    }
    .setup-container {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-height: 200px;
      text-align: center;
    }
    button {
      margin-top: 16px;
      padding: 8px 16px;
      background: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
      border: none;
      cursor: pointer;
      font-size: 14px;
    }
    button:hover {
      background: var(--vscode-button-hoverBackground);
    }
    h2 {
      margin-bottom: 8px;
    }
    p {
      color: var(--vscode-descriptionForeground);
      margin-bottom: 16px;
    }
  </style>
</head>
<body>
  <div class="setup-container">
    <h2>OpenAI Org Usage Meter</h2>
    <p>Set your OpenAI admin API key to get started</p>
    <button onclick="setKey()">Set Admin Key</button>
  </div>
  <script>
    const vscode = acquireVsCodeApi();
    function setKey() {
      vscode.postMessage({ type: 'setKey' });
    }
  </script>
</body>
</html>`;
    }

    private getUsageHtml(): string {
        const metrics = this.currentMetrics;
        const errorBanner = this.errorMessage
            ? `<div class="error-banner">⚠️ ${this.escapeHtml(this.errorMessage)}</div>`
            : '';

        const totalsHtml = metrics
            ? `
        <div class="totals">
          <div class="total-item">
            <div class="total-label">Input Tokens</div>
            <div class="total-value">${this.formatNumber(metrics.overall.inputTokens)}</div>
          </div>
          <div class="total-item">
            <div class="total-label">Output Tokens</div>
            <div class="total-value">${this.formatNumber(metrics.overall.outputTokens)}</div>
          </div>
          <div class="total-item">
            <div class="total-label">Total Tokens</div>
            <div class="total-value">${this.formatNumber(metrics.overall.totalTokens)}</div>
          </div>
          <div class="total-item">
            <div class="total-label">Requests</div>
            <div class="total-value">${this.formatNumber(metrics.overall.requests)}</div>
          </div>
        </div>
      `
            : '<p>Loading metrics...</p>';

        const breakdownHtml = metrics && Object.keys(metrics.byGroup).length > 0
            ? `
        <h3>Breakdown by ${this.currentGroupBy}</h3>
        <table>
          <thead>
            <tr>
              <th>${this.getGroupByLabel(this.currentGroupBy)}</th>
              <th>Input</th>
              <th>Output</th>
              <th>Total</th>
              <th>Requests</th>
            </tr>
          </thead>
          <tbody>
            ${Object.entries(metrics.byGroup)
                .sort(([, a], [, b]) => b.totalTokens - a.totalTokens)
                .map(
                    ([key, m]) => `
              <tr>
                <td>${this.escapeHtml(key)}</td>
                <td>${this.formatNumber(m.inputTokens)}</td>
                <td>${this.formatNumber(m.outputTokens)}</td>
                <td>${this.formatNumber(m.totalTokens)}</td>
                <td>${this.formatNumber(m.requests)}</td>
              </tr>
            `
                )
                .join('')}
          </tbody>
        </table>
      `
            : '';

        const lastUpdatedHtml = this.lastUpdated
            ? `<div class="last-updated">Last updated: ${this.escapeHtml(this.lastUpdated)}<br><em>Usage data may be delayed by a few minutes.</em></div>`
            : '';

        return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline';">
  <title>OpenAI Usage</title>
  <style>
    body {
      padding: 12px;
      font-family: var(--vscode-font-family);
      color: var(--vscode-foreground);
      font-size: 13px;
    }
    .controls {
      display: flex;
      gap: 12px;
      margin-bottom: 16px;
      align-items: center;
    }
    select, button {
      padding: 4px 8px;
      background: var(--vscode-dropdown-background);
      color: var(--vscode-dropdown-foreground);
      border: 1px solid var(--vscode-dropdown-border);
      font-size: 13px;
    }
    button {
      background: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
      border: none;
      cursor: pointer;
    }
    button:hover {
      background: var(--vscode-button-hoverBackground);
    }
    .error-banner {
      background: var(--vscode-inputValidation-errorBackground);
      border: 1px solid var(--vscode-inputValidation-errorBorder);
      color: var(--vscode-inputValidation-errorForeground);
      padding: 8px;
      margin-bottom: 12px;
      border-radius: 3px;
    }
    .totals {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 12px;
      margin-bottom: 20px;
    }
    .total-item {
      background: var(--vscode-editor-background);
      padding: 12px;
      border-radius: 4px;
      border: 1px solid var(--vscode-panel-border);
    }
    .total-label {
      font-size: 11px;
      color: var(--vscode-descriptionForeground);
      margin-bottom: 4px;
      text-transform: uppercase;
    }
    .total-value {
      font-size: 18px;
      font-weight: bold;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 8px;
    }
    th, td {
      text-align: left;
      padding: 6px 8px;
      border-bottom: 1px solid var(--vscode-panel-border);
    }
    th {
      font-weight: bold;
      background: var(--vscode-editor-background);
      position: sticky;
      top: 0;
    }
    td:not(:first-child), th:not(:first-child) {
      text-align: right;
    }
    h3 {
      margin: 20px 0 8px 0;
      font-size: 14px;
    }
    .last-updated {
      margin-top: 16px;
      padding-top: 12px;
      border-top: 1px solid var(--vscode-panel-border);
      font-size: 11px;
      color: var(--vscode-descriptionForeground);
    }
    .last-updated em {
      font-style: italic;
    }
  </style>
</head>
<body>
  ${errorBanner}
  <div class="controls">
    <select id="windowSelect" onchange="windowChanged()">
      <option value="60m" ${this.currentWindow === TimeWindow.MINUTES_60 ? 'selected' : ''}>Last 60 minutes</option>
      <option value="24h" ${this.currentWindow === TimeWindow.HOURS_24 ? 'selected' : ''}>Last 24 hours</option>
      <option value="7d" ${this.currentWindow === TimeWindow.DAYS_7 ? 'selected' : ''}>Last 7 days</option>
    </select>
    <select id="groupBySelect" onchange="groupByChanged()">
      <option value="model" ${this.currentGroupBy === GroupByOption.MODEL ? 'selected' : ''}>Group by Model</option>
      <option value="project_id" ${this.currentGroupBy === GroupByOption.PROJECT_ID ? 'selected' : ''}>Group by Project</option>
      <option value="api_key_id" ${this.currentGroupBy === GroupByOption.API_KEY_ID ? 'selected' : ''}>Group by API Key</option>
    </select>
    <button onclick="refresh()">Refresh</button>
  </div>
  ${totalsHtml}
  ${breakdownHtml}
  ${lastUpdatedHtml}
  <script>
    const vscode = acquireVsCodeApi();
    function windowChanged() {
      const window = document.getElementById('windowSelect').value;
      vscode.postMessage({ type: 'windowChange', window });
    }
    function groupByChanged() {
      const groupBy = document.getElementById('groupBySelect').value;
      vscode.postMessage({ type: 'groupByChange', groupBy });
    }
    function refresh() {
      vscode.postMessage({ type: 'refresh' });
    }
  </script>
</body>
</html>`;
    }

    private getGroupByLabel(groupBy: GroupByOption): string {
        switch (groupBy) {
            case GroupByOption.MODEL:
                return 'Model';
            case GroupByOption.PROJECT_ID:
                return 'Project ID';
            case GroupByOption.API_KEY_ID:
                return 'API Key ID';
            default:
                return 'Group';
        }
    }

    private formatNumber(num: number): string {
        return num.toLocaleString();
    }

    private escapeHtml(text: string): string {
        const div = { textContent: text } as any;
        const p = { innerHTML: '' } as any;
        p.appendChild({ ...div, nodeType: 3 } as any);
        return text.replace(/[&<>"']/g, (m) => {
            return {
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                '"': '&quot;',
                "'": '&#39;',
            }[m] || m;
        });
    }
}
