# Getting Started

## Quick Start for Users

The extension is ready to use! To install and use it:

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Compile the TypeScript code**:
   ```bash
   npm run compile
   ```

3. **Package the extension** (creates a `.vsix` file):
   ```bash
   npm run package
   ```

4. **Install the VSIX**:
   - Open VS Code, Windsurf, or Antigravity
   - Go to Extensions → "..." menu → "Install from VSIX..."
   - Select the generated `openai-org-usage-meter-0.1.0.vsix` file

5. **Configure your API key**:
   - Run command: `OpenAI Meter: Set Admin Key`
   - Enter your OpenAI admin API key

6. **Start monitoring**:
   - Click the status bar item to open the usage view
   - Or open the "OpenAI Meter" view from the Activity Bar

## For Developers

See [DEVELOPER.md](./DEVELOPER.md) for detailed development instructions.

## Prerequisites

- Node.js 18+ and npm installed
- An OpenAI admin API key with usage access

## Troubleshooting

If `npm` is not found, install it:
```bash
sudo apt install npm  # Ubuntu/Debian
```

For other issues, see [README.md](./README.md) and [DEVELOPER.md](./DEVELOPER.md).
