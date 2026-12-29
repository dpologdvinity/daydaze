#!/usr/bin/env bash
# Official Blender Lab MCP server (https://www.blender.org/lab/mcp-server/).
#   bash scripts/blender-mcp.sh setup   one-time: clone, build+install the Blender extension, uv venv
#   bash scripts/blender-mcp.sh         MCP entrypoint: start headless Blender if needed, run the stdio server
# Port 9877 (not the add-on default 9876, which the community mcp-for-blender uses).
set -euo pipefail
SRC="${XDG_CACHE_HOME:-$HOME/.cache}/blender_mcp_src/blender_mcp"
VENV="${XDG_DATA_HOME:-$HOME/.local/share}/blender-mcp-official/.venv"
export BLENDER_MCP_PORT="${BLENDER_MCP_PORT:-9877}"
# True when the MCP port already has a listener (headless Blender is running).
up() { ss -ltn 2>/dev/null | grep -q "127.0.0.1:${BLENDER_MCP_PORT}"; }

if [[ "${1:-}" == "setup" ]]; then
  [[ -d "$SRC" ]] || git clone -q --depth 1 https://projects.blender.org/lab/blender_mcp.git "$SRC"
  build="$(mktemp -d)"
  blender -b --factory-startup --command extension build --source-dir "$SRC/addon/blender_mcp_addon" --output-dir "$build"
  blender -b --command extension install-file -r user_default --enable "$build"/mcp-*.zip
  rm -rf "$build"
  uv venv -q "$VENV"
  uv pip install -q --python "$VENV/bin/python" "$SRC/mcp"
  exit 0
fi

# --online-mode: the add-on refuses to start without it (local socket only).
if ! up; then
  mkdir -p /tmp/blender-mcp-official && cd /tmp/blender-mcp-official
  setsid nohup blender --background --online-mode --command blender_mcp --port "$BLENDER_MCP_PORT" \
    >/tmp/blender-mcp-official/blender.log 2>&1 </dev/null &
  for _ in $(seq 1 50); do up && break; sleep 0.5; done
fi
exec "$VENV/bin/blender-mcp" "$@"
