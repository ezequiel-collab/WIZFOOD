#!/bin/sh
# Push to GitHub using GITHUB_TOKEN secret
set -e

if [ -z "$GITHUB_TOKEN" ]; then
  echo "Error: GITHUB_TOKEN secret not set"
  exit 1
fi

push_to() {
  REPO="$1"
  URL="https://x-access-token:${GITHUB_TOKEN}@github.com/${REPO}.git"
  git remote set-url origin "$URL"
  git push origin main --force
  echo "Push to ${REPO} complete."
}

push_to "DOMA-2023/wizfood"
push_to "ezequiel-collab/WIZFOOD"

git remote set-url origin "https://github.com/DOMA-2023/wizfood.git"
