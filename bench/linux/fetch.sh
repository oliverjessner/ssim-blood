#!/usr/bin/env bash
# Only the optional, private cross-platform test needs these fixture files.
set -euo pipefail
cd "$(dirname "$0")/../.."
mkdir -p .local/linux
while read -r sha url; do
  target=".local/linux/${url##*/}"
  if [[ ! -f "$target" ]]; then
    curl -fsSL --proto '=https' --retry 2 --max-time 120 "$url" -o "$target.part"
    printf '%s  %s\n' "$sha" "$target.part" | shasum -a 256 -c -
    mv "$target.part" "$target"
  else
    printf '%s  %s\n' "$sha" "$target" | shasum -a 256 -c -
  fi
done < bench/linux/sources.txt
