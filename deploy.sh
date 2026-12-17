#!/bin/bash

set -e

cd /home/www/betterdo

# Fetch and compare changes
git fetch
CHANGED=$(git diff --name-only HEAD origin/main)

# Debugging
echo "Changed files:"
echo "$CHANGED"

# Reset and pull latest
git checkout .
git pull origin main

# Install dependencies
yarn install --immutable

# Keeps hashed assets from the last 3 app builds so tabs on a previous version can still lazy-load chunks.
# Entry points are copied last so they never reference missing assets.
BUILD_HISTORY_DIR=app/.builds
KEEP_BUILDS=3

list_assets() {
  (cd "$1" && find . -type f | sed 's|^\./||' | sort)
}

build_app() {
  local staging
  staging=$(mktemp -d)
  yarn workspace app build --outDir "$staging"
  mkdir -p app/dist/assets "$BUILD_HISTORY_DIR"

  # First run: record what's already live so the current build isn't pruned
  if [ -z "$(ls -A "$BUILD_HISTORY_DIR")" ]; then
    list_assets app/dist/assets > "$BUILD_HISTORY_DIR/00000000T000000.txt"
  fi
  list_assets "$staging/assets" > "$BUILD_HISTORY_DIR/$(date -u +%Y%m%dT%H%M%S).txt"

  cp -a "$staging/assets/." app/dist/assets/
  find "$staging" -mindepth 1 -maxdepth 1 ! -name assets -exec cp -a {} app/dist/ \;
  prune_assets
  rm -rf "$staging"
}

prune_assets() {
  local keep
  ls -1 "$BUILD_HISTORY_DIR"/*.txt | sort -r | tail -n +$((KEEP_BUILDS + 1)) | xargs -r rm --
  keep=$(mktemp)
  sort -u "$BUILD_HISTORY_DIR"/*.txt > "$keep"
  if [ -s "$keep" ]; then
    list_assets app/dist/assets | comm -23 - "$keep" | (cd app/dist/assets && xargs -r -d '\n' rm --)
  fi
  rm "$keep"
}

# Detect global changes that require full rebuild
GLOBAL_FILES=$(echo "$CHANGED" | grep -E '^(CHANGELOG\.md|package\.json|yarn\.lock|shared/)' || true)

if [ -n "$GLOBAL_FILES" ]; then
  echo "⚠️ Global/shared files changed – running full build"
  yarn build:website
  build_app
  yarn build:api
  pm2 restart betterdo
else
  # Build only what's changed
  if echo "$CHANGED" | grep -q '^website/'; then
    echo "📦 Changes detected in website/ — building..."
    yarn build:website
  else
    echo "✅ No changes in website/"
  fi

  if echo "$CHANGED" | grep -q '^app/'; then
    echo "📦 Changes detected in app/ — building..."
    build_app
  else
    echo "✅ No changes in app/"
  fi

  if echo "$CHANGED" | grep -q '^api/'; then
    echo "📦 Changes detected in api/ — building..."
    yarn build:api
    pm2 restart betterdo
  else
    echo "✅ No changes in api/"
  fi
fi

