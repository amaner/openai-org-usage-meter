# Developer Guide

## Local Development Setup

### Prerequisites

- Node.js 18+ and npm
- VS Code or compatible editor

### Initial Setup

1. Clone or download the repository
2. Install dependencies:
   ```bash
   npm install
   ```

### Project Structure

```
openai-org-usage-meter/
├── src/
│   ├── extension.ts           # Main extension entry point
│   ├── openai/
│   │   ├── usageClient.ts     # OpenAI API client with pagination
│   │   └── usageTypes.ts      # TypeScript types
│   ├── metrics/
│   │   └── aggregator.ts      # Metrics aggregation logic
│   ├── ui/
│   │   └── webview.ts         # Webview provider for bottom pane
│   ├── util/
│   │   ├── logger.ts          # OutputChannel logger
│   │   └── storage.ts         # SecretStorage wrapper
│   └── test/
│       ├── smoke.test.ts      # Unit tests
│       ├── fixtures/          # Test data
│       └── suite/             # Test suite setup
├── out/                       # Compiled JavaScript (generated)
├── package.json               # Extension manifest
├── tsconfig.json              # TypeScript config
└── .vscodeignore              # Files to exclude from VSIX
```

## Development Workflow

### Compile TypeScript

```bash
npm run compile
```

This compiles all `.ts` files in `src/` to `.js` in `out/`.

### Watch Mode

For continuous compilation during development:

```bash
npm run watch
```

This watches for changes and recompiles automatically.

### Run Extension in Development Mode

1. Open the project in VS Code
2. Press `F5` or select "Run > Start Debugging"
3. A new "Extension Development Host" window will open
4. The extension will be loaded and activated
5. Test your changes in this window

### Debug Logs

- The extension creates an OutputChannel named "OpenAI Org Usage Meter"
- View logs: View → Output → Select "OpenAI Org Usage Meter" from dropdown
- Logs show refresh events, API calls, errors (never shows API keys)

## Testing

### Run Unit Tests

```bash
npm test
```

This runs the Mocha test suite defined in `src/test/`.

### Test Coverage

Current tests cover:
- Metrics aggregation with fixture data
- Grouping by model/project/API key
- Defensive parsing of malformed responses
- Edge cases (empty buckets, missing fields)

### Adding Tests

1. Add test files to `src/test/` with `.test.ts` extension
2. Use the Mocha `suite()` and `test()` functions
3. Add fixtures to `src/test/fixtures/` as needed

## Packaging

### Create VSIX

```bash
npm run package
```

This uses `@vscode/vsce` to create a `.vsix` file:
- Output: `openai-org-usage-meter-<version>.vsix`
- Ready for manual installation in VS Code forks

### What Gets Packaged

The `.vscodeignore` file controls what's excluded:
- Source files (`src/**`, `tsconfig.json`)
- Tests (`test/**`)
- Source maps (`**/*.map`)
- Development files (`.vscode/**`)

Only the compiled `out/` directory and necessary metadata are included.

## Architecture

### Extension Activation

- Activation events: `onCommand`, `onView` (no "onStartup")
- Lazy activation prevents unnecessary background polling
- Status bar and view provider registered on activation

### Data Flow

1. **Timer triggers** → `refreshUsageData()`
2. **Fetch from API** → `UsageClient.fetchUsage()`
   - Builds URL with query params
   - Handles pagination (follows `next_page`)
   - Implements retry logic for 429/5xx
   - Returns cached data if available
3. **Aggregate metrics** → `MetricsAggregator`
   - Sums buckets into totals
   - Groups by selected dimension
4. **Update UI** → Status bar + webview
   - Status bar shows compact summary
   - Webview shows detailed breakdown

### Caching Strategy

- Cache duration: 30 seconds (configurable in code)
- Cache key: combination of window + groupBy + modelsFilter
- On error: return stale cache if available

### Rate Limiting

- Exponential backoff on 429 errors
- Max backoff: 60 seconds
- Retry attempts: 3 max per request

## Configuration

### Extension Settings Schema

All settings defined in `package.json` under `contributes.configuration`.

User settings accessed via:
```typescript
const config = vscode.workspace.getConfiguration('openaiOrgUsageMeter');
const interval = config.get<number>('refreshIntervalSeconds', 60);
```

### Secret Storage

API key stored securely:
```typescript
// Store
await context.secrets.store('openaiOrgUsageMeter.adminApiKey', apiKey);

// Retrieve
const apiKey = await context.secrets.get('openaiOrgUsageMeter.adminApiKey');

// Delete
await context.secrets.delete('openaiOrgUsageMeter.adminApiKey');
```

## Contributing

### Code Style

- TypeScript strict mode enabled
- Use descriptive variable names
- Document complex logic with comments
- Never log sensitive data (API keys, headers)

### Pull Requests

- Run `npm run compile` and `npm test` before submitting
- Ensure no TypeScript errors
- Update README if adding features
- Add tests for new functionality

## Troubleshooting Development Issues

### Extension not activating
- Check activation events in `package.json`
- Look for errors in Debug Console (F12 in Extension Development Host)
- Verify `main` entry point is `./out/extension.js`

### TypeScript errors
- Run `npm run compile` to see all errors
- Check `tsconfig.json` configuration
- Ensure all dependencies are installed

### Tests failing
- Check test output for specific errors
- Verify fixture data in `src/test/fixtures/`
- Ensure test runner is configured correctly

### VSIX packaging fails
- Check for errors in `package.json`
- Verify all required fields are present
- Ensure `vsce` is installed: `npm install -g @vscode/vsce`

## API Reference

### OpenAI Usage API

Endpoint: `GET /v1/organization/usage/completions`

Key parameters:
- `start_time` (required): Unix timestamp
- `bucket_width`: `1m`, `1h`, or `1d`
- `limit`: Max buckets to return
- `group_by[]`: Grouping dimension(s)
- `models[]`: Filter by model names
- `page`: Pagination token

Response includes:
- `data` or `buckets`: Array of time buckets
- `next_page`: Pagination token if more data
- `has_more`: Boolean indicating more pages

See [OpenAI Platform Documentation](https://platform.openai.com/docs/api-reference/usage) for details.

## License

MIT
