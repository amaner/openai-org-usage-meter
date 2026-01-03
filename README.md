# OpenAI Org Usage Meter

A VS Code extension that monitors OpenAI organization-level completions usage with real-time metrics.

## Features

- **Status Bar Widget**: Displays input tokens, output tokens, and request count at a glance
- **Bottom Pane View**: Detailed usage breakdown with configurable time windows (60m, 24h, 7d)
- **Flexible Grouping**: View usage by model, project ID, or API key ID
- **Auto-refresh**: Configurable polling interval (default: 60 seconds)
- **Secure Storage**: Admin API keys stored in VS Code SecretStorage

## Installation

This extension is distributed as a `.vsix` file for manual installation in VS Code-compatible editors.

### Windsurf

1. Download the `.vsix` file
2. Open Windsurf
3. Go to Extensions view (Ctrl+Shift+X / Cmd+Shift+X)
4. Click the "..." menu at the top of the Extensions panel
5. Select "Install from VSIX..."
6. Choose the downloaded `openai-org-usage-meter-<version>.vsix` file

### Antigravity

1. Download the `.vsix` file
2. Open Antigravity
3. Use one of the following methods:
   - **Via Extensions UI**: Go to Extensions → "..." menu → "Install from VSIX..."
   - **Via Command Palette**: Run "Extensions: Install from VSIX..."
   - **Import Extensions**: Look for "Import VS Code extensions" command if available

## Setup

1. After installation, set your OpenAI admin API key:
   - Click the status bar item that says "OpenAI Meter: Set Key", or
   - Open Command Palette (Ctrl+Shift+P / Cmd+Shift+P)
   - Run: `OpenAI Meter: Set Admin Key`
   - Enter your admin API key (starts with `sk-...`)

2. Test the connection:
   - Run: `OpenAI Meter: Test Connection`
   - You should see a success message with current usage totals

## Usage

### Status Bar

The status bar (bottom-right) shows:
```
In: <input tokens>  Out: <output tokens>  Req: <requests>  (<time window>)
```

Click the status bar item to open the detailed usage view.

### Usage View

1. Open the "OpenAI Meter" view from the Activity Bar
2. Select time window: 60m, 24h, or 7d
3. Select grouping: Model, Project ID, or API Key ID
4. View totals and breakdown table
5. Click "Refresh" for manual updates

### Commands

- **OpenAI Meter: Set Admin Key** - Configure your admin API key
- **OpenAI Meter: Test Connection** - Verify API access and show current totals
- **OpenAI Meter: Refresh Now** - Force immediate refresh
- **OpenAI Meter: Clear Stored Key** - Remove saved API key

## Configuration

Add these settings to your `settings.json`:

```json
{
  // Refresh interval in seconds (default: 60)
  "openaiOrgUsageMeter.refreshIntervalSeconds": 60,
  
  // Default time window: "60m", "24h", or "7d"
  "openaiOrgUsageMeter.defaultWindow": "60m",
  
  // Default grouping: "model", "project_id", or "api_key_id"
  "openaiOrgUsageMeter.defaultGroupBy": "model",
  
  // Filter by specific models (optional)
  "openaiOrgUsageMeter.modelsFilter": ["gpt-4o", "gpt-4o-mini"],
  
  // OpenAI API base URL (default: https://api.openai.com)
  "openaiOrgUsageMeter.apiBaseUrl": "https://api.openai.com",
  
  // Optional organization ID header
  "openaiOrgUsageMeter.orgIdHeader": "",
  
  // Additional custom headers (optional)
  "openaiOrgUsageMeter.additionalHeaders": {
    "X-Custom-Header": "value"
  }
}
```

## Troubleshooting

### No data showing
- Ensure you've set a valid admin API key
- Check that your key has sufficient permissions
- Open the Output panel and select "OpenAI Org Usage Meter" to view logs
- Try running "OpenAI Meter: Test Connection"

### Rate limiting errors
- The extension implements exponential backoff for 429 errors
- Increase `refreshIntervalSeconds` to reduce API calls
- Check logs for backoff events

### Connection errors
- Verify your `apiBaseUrl` is correct
- Check network connectivity
- Ensure your API key hasn't expired

## Data Privacy

- Your admin API key is stored securely in VS Code's SecretStorage
- API keys are never logged or exposed in the output
- All API communication uses HTTPS
- Usage data is cached locally for 30 seconds to reduce API calls

## License

MIT

## Support

For issues, questions, or feature requests, please check the logs in the Output panel ("OpenAI Org Usage Meter" channel).
