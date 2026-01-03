
## Comprehensive agent prompt: “OpenAI Org Usage Meter (Completions-only)”

**Role:** You are a senior TypeScript engineer building a VS Code-compatible extension that works in VS Code forks (specifically Antigravity and Windsurf) via VSIX sideloading.

### Goal

Create an editor extension named **“OpenAI Org Usage Meter”** that shows **org-level completions usage** (tokens in, tokens out, total tokens, request count) by polling OpenAI’s **Usage API**:

`GET /v1/organization/usage/completions` ([OpenAI Platform][3])

This endpoint supports:

* `start_time` (required, unix seconds) ([OpenAI Platform][3])
* `bucket_width` = `1m|1h|1d` ([OpenAI Platform][3])
* `group_by[]` including `model`, `project_id`, `api_key_id`, `user_id`, etc. ([OpenAI Platform][3])
* `models[]` filter ([OpenAI Platform][3])
* `limit` with max bucket counts depending on width ([OpenAI Platform][3])
* pagination via `page` / `next_page` ([OpenAI Platform][3])

Authentication is Bearer API key. ([OpenAI Platform][4])
Use an **admin key** as the user will provide it.

### Non-goals (for now)

* Do **not** include costs/spend, images/audio/embeddings usage, or per-request local instrumentation.
* Do **not** require VS Code Marketplace publishing.

---

## UX requirements

### 1) Status bar widget

Add a status bar item (right side) that updates every **60 seconds** (configurable). It must show:

* `In: <sum input>  Out: <sum output>  Req: <sum requests>  (<window>)`

Default window: **Last 60 minutes**, computed via:

* `start_time = now - 3600`
* `bucket_width = 1m`
* `limit = 60`

### 2) Bottom pane view (like Antigravity Query)

Add a dedicated view container in the Activity Bar called **“OpenAI Meter”** with a view named **“Usage (Completions)”** that shows:

* Current time window selector: `60m`, `24h`, `7d`
* Totals: input, output, total, requests
* Breakdown table by **model** (default), with a dropdown to switch grouping:

  * `model` (default)
  * `project_id`
  * `api_key_id`

Implementation detail: use `group_by[]` to request grouped usage from the API. ([OpenAI Platform][3])

### 3) Commands

Provide command palette commands:

* `OpenAI Meter: Set Admin Key` (stores key in SecretStorage)
* `OpenAI Meter: Test Connection` (calls API for last 60m, shows success + top-line totals)
* `OpenAI Meter: Refresh Now`
* `OpenAI Meter: Clear Stored Key`

### 4) Configuration settings (settings.json)

Add settings under `openaiOrgUsageMeter.*`:

* `refreshIntervalSeconds` (default 60)
* `defaultWindow` (enum: `60m|24h|7d`, default `60m`)
* `defaultGroupBy` (enum: `model|project_id|api_key_id`, default `model`)
* `modelsFilter` (string array, optional → passed as `models[]`) ([OpenAI Platform][3])
* `orgIdHeader` (string, optional) — if set, send an organization header on requests (implement as an optional header; do not hardcode its name unless confirmed in docs; make it user-configurable as `additionalHeaders` too)
* `apiBaseUrl` (default `https://api.openai.com`)

Also add `openaiOrgUsageMeter.additionalHeaders` as an object map, allowing advanced users to add arbitrary headers without code changes.

---

## Implementation requirements

### Project structure

Create a new extension repo with:

* `package.json` (extension manifest, contributes views/commands/settings)
* `tsconfig.json`
* `src/extension.ts` (activation, commands, status bar, view provider)
* `src/openai/usageClient.ts` (HTTP client + pagination handling)
* `src/openai/usageTypes.ts` (types for API response and internal normalized metrics)
* `src/metrics/aggregator.ts` (sum across buckets, compute per-group totals)
* `src/ui/webview.ts` (webview HTML + message passing)
* `src/util/logger.ts` (no secrets ever; use OutputChannel)
* `src/util/storage.ts` (SecretStorage wrapper)
* `src/test/smoke.test.ts` (minimal test runnable via `npm test`)

### HTTP client behavior

* Use Node 18+ `fetch` (or a tiny dependency-free alternative).
* Always set:

  * `Authorization: Bearer <admin key>` ([OpenAI Platform][4])
  * `Content-Type: application/json`
* Implement pagination:

  * If response includes `next_page`, keep requesting with `page=<next_page>` until exhausted. ([OpenAI Platform][3])
* Rate limiting / backoff:

  * On 429/5xx: exponential backoff up to 60s, show a subtle warning in UI.
* Caching:

  * Cache last successful response for each (window, groupBy, modelsFilter) for at least 30 seconds to avoid UI spam.

### Normalization / aggregation

* Parse returned buckets and sum:

  * input tokens
  * output tokens
  * total tokens
  * request count
* Also compute per-group totals based on the chosen `group_by[]`.
* Make sure the UI still works if some fields are missing (defensive coding).

### Security

* Admin key must only live in SecretStorage.
* Never log the key; never include it in webview messages.
* Ensure webview uses a strict CSP and only communicates via `postMessage`.

---

## Addendum based on first sonnet 4.5 thinking plan

## 1) Activation events: don’t “activate on load”

In `package.json`, avoid “activate on extension load” because forks can be a little quirky and you don’t want unnecessary background polling.

Use activation events like:

* `onCommand:openaiOrgUsageMeter.setAdminKey`
* `onCommand:openaiOrgUsageMeter.testConnection`
* `onView:openaiOrgUsageMeter.usageView`

This ensures the extension wakes up when the user opens the pane or uses the command.

## 2) Status bar click: open the view reliably

Status bar click-to-open is a little inconsistent across forks unless you drive it via a command.

Do:

* statusBarItem.command = `openaiOrgUsageMeter.openUsageView`
* implement that command to focus the view container

## 3) Make the “group_by” dropdown a UI-only concept

On the API side, you’ll pass `group_by[]=model` etc. But the response shape may differ depending on grouping.

So in the aggregator, normalize into:

* `overallTotals`
* `byGroup: Record<string, Totals>`

even if the API returns nested arrays.

## 4) Be defensive about the Usage API response fields

The plan mentions `buckets`, `aggregated_by`, `request_count`. In practice, the org usage endpoints commonly return “bucketed results” and per-bucket metrics, but field names can differ (ex: `results`, `data`, `buckets`, `requests`, etc.).

So implement:

* strict runtime guards / fallbacks
* “best-effort parsing” with clear error banners when the shape is unknown

This prevents “works in tests, fails in production” when OpenAI adjusts response format.

## 5) Use `URLSearchParams` and repeatable query keys correctly

For arrays (`group_by[]`, `models[]`), use repeated query params:

* `group_by[]=model&group_by[]=project_id`
* `models[]=gpt-4.1&models[]=gpt-4o-mini`

Don’t JSON-encode arrays into a single param.

## 6) Add an explicit “last updated” and “data delayed” hint

Org usage endpoints can lag slightly. Add in the UI:

* “Last refreshed: HH:MM:SS”
* “Usage data may be delayed by a few minutes.”

This reduces confusion when the user compares live request logs vs org totals.

## 7) Packaging: include `@vscode/vsce` + scripts

Make sure the repo includes:

* `npm run compile`
* `npm run package` → `vsce package`

And `.vscodeignore` should exclude:

* `src/**`
* `**/*.map`
* `node_modules/**` (vsce handles deps)
* `test/**` if not needed at runtime

## 8) Logging: add a dedicated OutputChannel name

Create `OpenAI Org Usage Meter` output channel and log:

* refresh started/finished
* current window/groupBy
* backoff events
  Never log headers.

## 9) Add a “dry-run” mode for testing without calling OpenAI

For unit tests, include a sample JSON fixture and test parsing/aggregation without network.

---

## Packaging + install requirements (Windsurf + Antigravity)

### Build artifacts

* Produce a `.vsix` using `vsce package`.
* Output: `openai-org-usage-meter-<version>.vsix`

### Installation instructions to include in README

* **Windsurf:** install via the Extensions UI “Install from VSIX” flow (common approach for Windsurf users). ([PlatformIO Community][1])
* **Antigravity:** document both:

  * “Install from VSIX” if present, and
  * any Antigravity-specific CLI/import flow if the editor exposes it (users report an “Import VS Code extensions” command and other VSIX instructions). ([Reddit][5])

Do not assume Marketplace access exists in either editor.

---

## Acceptance tests / Definition of Done

1. **No key set**:

* Status bar shows `OpenAI Meter: Set Key`
* View shows a setup screen with a button to run “Set Admin Key”

2. **Key set + Test Connection**:

* Succeeds and shows totals for last 60m (even if zero)

3. **Refresh loop**:

* Every 60s, status bar updates (no flicker; debounced)

4. **Bottom pane**:

* Switching window 60m/24h/7d updates totals
* Switching grouping updates breakdown table

5. **Robustness**:

* If API errors or rate limits, UI shows last cached values + a warning banner
* Extension never crashes on malformed/partial API responses

6. **Packaging**:

* `npm run compile` works
* `vsce package` produces a `.vsix`
* README contains install steps for Windsurf + Antigravity

---

## Engineering notes

* Keep the entire extension dependency-light.
* Prefer clear, testable modules over clever code.
* Provide a `DEVELOPER.md` with:

  * local dev run instructions
  * how to load extension in development mode
  * how to package VSIX

---