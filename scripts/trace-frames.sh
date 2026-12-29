#!/usr/bin/env bash
# Dumps a Playwright trace's screencast frames and error-context data-* lines
# so an agent can inspect a failed browser test without an interactive GUI.
#
#   bash scripts/trace-frames.sh <run-id|trace.zip> [test-title-grep]
#
# With a GitHub Actions run id, downloads playwright-report-* artifacts into
# /tmp/trace-<id>/ and finds matching trace.zip files. Unzips screencast/
# frames, lists them with timestamps, copies the first, middle and last three
# to /tmp/trace-<id>/<title>/frame-<n>.jpg, prints error-context.md lines
# carrying data-* attributes, and prints the image paths for Read.
set -euo pipefail

# Prints the one-line usage to stderr.
usage() {
  cat >&2 <<'EOF'
Usage: scripts/trace-frames.sh <run-id|trace.zip> [test-title-grep]
EOF
}

if [ "${1:-}" = "-h" ] || [ "${1:-}" = "--help" ]; then
  usage
  exit 0
fi

if [ $# -lt 1 ]; then
  usage
  exit 1
fi

target=$1
title_grep=${2:-}

if [[ "$target" =~ ^[0-9]+$ ]]; then
  out_dir="/tmp/trace-$target"
  mkdir -p "$out_dir"
  if [ -z "$(find "$out_dir" -name 'trace.zip' 2>/dev/null)" ]; then
    gh run download "$target" -p 'playwright-report-*' -D "$out_dir"
  fi
  mapfile -t all_traces < <(find "$out_dir" -name 'trace.zip' | sort)
  if [ ${#all_traces[@]} -eq 0 ]; then
    echo "No trace.zip found in $out_dir" >&2
    exit 1
  fi
  if [ -n "$title_grep" ]; then
    mapfile -t traces < <(printf '%s\n' "${all_traces[@]}" | grep -i -- "$title_grep" || true)
    if [ ${#traces[@]} -eq 0 ]; then
      echo "No trace.zip matched '$title_grep'. Available:" >&2
      printf '  %s\n' "${all_traces[@]}" >&2
      exit 1
    fi
  else
    traces=("${all_traces[@]}")
  fi
elif [ -f "$target" ]; then
  out_dir="/tmp/trace-local"
  mkdir -p "$out_dir"
  traces=("$target")
else
  echo "Expected a numeric run-id or an existing trace.zip file: $target" >&2
  exit 1
fi

# Unzips one trace's screencast frames, lists them with offsets, copies the first,
# middle and last three (all when 9 or fewer) as JPEGs and prints its error-context data-* lines.
process_trace() {
  local trace_zip=$1
  local trace_dir title dest unzip_dir err_ctx
  trace_dir=$(dirname "$trace_zip")
  title=$(basename "$trace_dir")
  if [ -z "$title" ] || [ "$title" = "." ] || [ "$title" = "/" ]; then
    title="trace"
  fi
  dest="$out_dir/$title"
  unzip_dir="$dest/_unzipped"
  mkdir -p "$dest" "$unzip_dir"

  echo "=== $title ==="
  echo "Trace: $trace_zip"

  unzip -q -o "$trace_zip" 'screencast/*' -d "$unzip_dir" 2>/dev/null || true

  mapfile -t frames < <(
    find "$unzip_dir/screencast" -maxdepth 1 -type f 2>/dev/null \
      | awk -F- '{ ts=$NF; sub(/\.[^.]+$/, "", ts); print ts, $0 }' \
      | sort -n \
      | cut -d' ' -f2-
  )

  local total=${#frames[@]}
  if [ "$total" -eq 0 ]; then
    echo "No screencast frames in trace."
  else
    local first_ts base
    base=$(basename "${frames[0]}")
    first_ts=${base##*-}
    first_ts=${first_ts%%.*}

    echo "Screencast frames ($total):"
    local i ts rel_ms rel_s
    for ((i = 0; i < total; i++)); do
      base=$(basename "${frames[$i]}")
      ts=${base##*-}
      ts=${ts%%.*}
      if [[ "$ts" =~ ^[0-9]+$ ]] && [[ "$first_ts" =~ ^[0-9]+$ ]]; then
        rel_ms=$((ts - first_ts))
        rel_s=$(awk -v ms="$rel_ms" 'BEGIN { printf "%.2fs", ms / 1000 }')
      else
        rel_s="?"
      fi
      printf '  [%02d] +%s (%s) %s\n' "$((i + 1))" "$rel_s" "$ts" "$base"
    done

    local -a pick=()
    if [ "$total" -le 9 ]; then
      for ((i = 0; i < total; i++)); do
        pick+=("$i")
      done
    else
      local mid=$((total / 2))
      pick=(0 1 2 $((mid - 1)) "$mid" $((mid + 1)) $((total - 3)) $((total - 2)) $((total - 1)))
    fi

    echo "Sampled frames:"
    local out_path
    for idx in "${pick[@]}"; do
      out_path=$(printf '%s/frame-%02d.jpg' "$dest" "$((idx + 1))")
      cp "${frames[$idx]}" "$out_path"
      echo "  $out_path"
    done
  fi

  err_ctx="$trace_dir/error-context.md"
  if [ -f "$err_ctx" ]; then
    echo "error-context.md data-* lines ($err_ctx):"
    grep -n 'data-' "$err_ctx" || echo "  (none)"
  else
    echo "No error-context.md found beside trace.zip"
  fi
  echo ""
}

for trace_zip in "${traces[@]}"; do
  process_trace "$trace_zip"
done
