#!/bin/sh
# Push to GitHub using GITHUB_TOKEN secret
set -e

if [ -z "$GITHUB_TOKEN" ]; then
  echo "Error: GITHUB_TOKEN secret not set"
  exit 1
fi

REPO="DOMA-2023/wizfood"
URL="https://x-access-token:${GITHUB_TOKEN}@github.com/${REPO}.git"

git remote set-url origin "$URL"
git push origin main --force
git remote set-url origin "https://github.com/${REPO}.git"
echo "Push to ${REPO} complete."
