#!/usr/bin/env bash
# Push ToolDeck and switch on GitHub Pages for woosikhan/tooldeck.
# Run from the site folder: bash deploy.sh
set -euo pipefail
cd "$(dirname "$0")"

REPO="woosikhan/tooldeck"

if ! git remote get-url origin >/dev/null 2>&1; then
  git remote add origin "https://github.com/${REPO}.git"
fi

git push -u origin main

# Enable GitHub Pages from the main branch root (idempotent: reports if it already exists)
gh api "repos/${REPO}/pages" -X POST \
  -f "source[branch]=main" -f "source[path]=/" 2>/dev/null \
  || gh api "repos/${REPO}/pages" -X PUT \
       -f "source[branch]=main" -f "source[path]=/" >/dev/null

gh api "repos/${REPO}/pages" --jq '.html_url'
echo "Build usually takes 30-90 seconds. Check: https://${REPO%%/*}.github.io/${REPO##*/}/"
