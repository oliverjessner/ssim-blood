#!/usr/bin/env bash
# Replay the supplied prototype in isolation. Keep its saved results intact.
set -eu
cd "$(dirname "$0")/.."
mkdir -p .local
folder=$(mktemp -d "$PWD/.local/replay.XXXXXX")
echo "Replay directory: $folder"
mkdir -p "$folder/ssim" "$folder/ssim-data"
cp -R ssim/core "$folder/ssim/"
cp ssim/*.mjs ssim/{addon.c,build.sh,rust.rs,package.json,package-lock.json} "$folder/ssim/"
cp ssim-data/generate.cjs "$folder/ssim-data/"
if test -f bench/data/astronaut.png; then
  cp bench/data/astronaut.png "$folder/ssim-data/"
fi
export NODE_INCLUDE=${NODE_INCLUDE:-"$(node -p "require('node:path').resolve(process.execPath,'../../include/node')")"}
export BLOOD_OFFLINE=1
cd "$folder"
node ssim-data/generate.cjs
cd ssim
npm ci --ignore-scripts --no-audit --no-fund
if test "$(uname -s)" = Darwin; then
  sed -e 's/-shared/-bundle -undefined dynamic_lookup/' \
      -e 's/-Wl,--exclude-libs,ALL -Wl,--gc-sections -s/-Wl,-dead_strip/' build.sh > mac.sh
  bash mac.sh
else
  bash build.sh
fi
node validate.mjs
node sizes.mjs
node pack.mjs
node node.mjs
node browser.mjs
node report.mjs
