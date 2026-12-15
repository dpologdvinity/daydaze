#!/usr/bin/env bash
# Starts the one shared threejs-devtools MCP server that Claude, Codex and
# Antigravity all connect to over HTTP (http://localhost:9231/mcp), instead of
# each agent spawning its own copy over stdio.
#   bash scripts/threejs-devtools-server.sh      # leave it running; Ctrl-C stops it
#
# - Fixed ports: the bridge on 9230 (not 9222, which Chrome remote debugging
#   and the chrome-devtools MCP use) and MCP on 9231.
# - DEV_URL pins the Vite dev server; without it the server waits on :3000.
# - It launches its own headless full Chromium (CDP on 9229, shareable with
#   Playwright MCP) so nothing opens in a desktop browser. Playwright's
#   headless shell segfaults here, so the full chromium build is used.
set -euo pipefail

if ss -ltn | grep -q ':9231 '; then
  echo "threejs-devtools: already running on http://localhost:9231/mcp" >&2
  exit 0
fi

CHROME_PATH="$(ls -d "$HOME"/.cache/ms-playwright/chromium-*/chrome-linux64/chrome 2>/dev/null | sort -V | tail -1 || true)"
if [[ -z "$CHROME_PATH" ]]; then
  echo "threejs-devtools: no Playwright chromium found; run: npx playwright install chromium" >&2
  exit 1
fi

export CHROME_PATH
export BRIDGE_PORT=9230 HTTP_PORT=9231 CDP_PORT=9229 HEADLESS=true
export DEV_URL="${DEV_URL:-http://localhost:5173}"
exec npx -y --package threejs-devtools-mcp --package puppeteer-core threejs-devtools-mcp-http
