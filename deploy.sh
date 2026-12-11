#!/usr/bin/env bash
# Publish ToolDeck: push main, then mirror it to gh-pages (the branch GitHub Pages serves).
# Run from the site folder: bash deploy.sh
set -euo pipefail
cd "$(dirname "$0")"

REPO="woosikhan/tooldeck"

git push origin main
git push origin main:gh-pages

echo
echo "Pushed. GitHub Pages build status:"
gh api "repos/${REPO}/pages" --jq '"\(.status) · \(.html_url) · source \(.source.branch)\(.source.path)"'
echo "Live: https://woosikhan.github.io/tooldeck/"
echo
echo "Note: this GitHub connection cannot create repositories or change Pages settings"
echo "(no administration/pages permission), so the site is served from the gh-pages branch,"
echo "which GitHub enabled automatically when it was first pushed. Keep pushing both branches."
