#!/bin/bash
# package-extension.sh — Creates a clean ZIP for Chrome Web Store submission

set -euo pipefail

node scripts/build-webllm.mjs

VERSION=$(node -p "require('./manifest.json').version")
OUTPUT="tc-clarity-v${VERSION}.zip"

# Remove any older build package
rm -f "$OUTPUT"

# Create clean ZIP containing only the Chrome extension runtime files
zip -r "$OUTPUT" \
  manifest.json \
  background.js \
  content-script.js \
  icons/*.png \
  lib/*.js lib/*.css \
  options/* \
  popup/* \
  sidepanel/* \
  runtime/*.html runtime/offscreen.js runtime/webllm.bundle.js runtime/*.txt runtime/catalog.json runtime/wasm/*.wasm \
  -x "*.DS_Store"

echo ""
echo "✅ Packaged successfully: $OUTPUT ($(du -h "$OUTPUT" | cut -f1))"
echo "Ready for upload to Chrome Developer Dashboard!"
