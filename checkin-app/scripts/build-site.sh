#!/usr/bin/env bash
# Builds the whole site for GitHub Pages into one folder:
# the landing page exactly as it is in the repository root, plus the check-in app under /habits/.
# Usage: checkin-app/scripts/build-site.sh [output folder, default _site]
# Needs VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in the environment (or checkin-app/.env.local).
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
out="${1:-$root/_site}"

rm -rf "$out"
mkdir -p "$out"
# Make the path absolute: the script changes folder below, and the workflow passes a relative path.
out="$(cd "$out" && pwd)"

# 1. The landing page: every tracked file outside the app, the database and repo tooling.
cd "$root"
git ls-files | while IFS= read -r f; do
  case "$f" in
    checkin-app/* | supabase/* | .github/* | .* | README*) continue ;;
  esac
  mkdir -p "$out/$(dirname "$f")"
  cp "$f" "$out/$f"
done

# 2. The check-in app under /habits/.
cd "$root/checkin-app"
npm run build
mkdir -p "$out/habits"
cp -R dist/. "$out/habits/"

# Serve files as they are (no Jekyll processing).
touch "$out/.nojekyll"

# Never publish a site without the landing page or the app.
for f in index.html early-access/index.html privacy/index.html CNAME habits/index.html; do
  [ -s "$out/$f" ] || { echo "Missing in the built site: $f" >&2; exit 1; }
done

echo "Site ready in $out"
