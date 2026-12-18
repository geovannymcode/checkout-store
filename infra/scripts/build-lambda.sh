#!/usr/bin/env bash
# Builds the API and packages it with production dependencies only into infra/build/lambda.zip.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="$ROOT/infra/build"
STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT

cd "$ROOT/backend"
npm ci --silent
npm run build --silent

cp package.json package-lock.json "$STAGE/"
cp -R dist "$STAGE/dist"
(cd "$STAGE" && npm ci --omit=dev --ignore-scripts --silent)
find "$STAGE/dist" -name '*.map' -delete

mkdir -p "$OUT"
rm -f "$OUT/lambda.zip"
(cd "$STAGE" && zip -qr "$OUT/lambda.zip" dist node_modules package.json)
echo "Lambda bundle: $OUT/lambda.zip ($(du -h "$OUT/lambda.zip" | cut -f1))"
