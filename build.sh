#!/bin/sh
# Builds the live site from app/ and screens/ with the Blood tool in builder/. Run it from anywhere, then commit everything it changed.
set -e
cd "$(dirname "$0")"
PATH="$HOME/.blood/bin:$PATH"
command -v blood >/dev/null || { echo "Install Blood 0.0.28 first: sh install.sh --version 0.0.28, from github.com/anomalyco/blood tools/install"; exit 1; }
ESBUILD="${ESBUILD:-node_modules/.bin/esbuild}"
[ -x "$ESBUILD" ] || npm install --no-save --no-package-lock --no-audit --no-fund esbuild@0.25
(cd builder && blood test && blood build -o ../pdp_build)
./pdp_build app static dist "$ESBUILD" --live
# Files from older builds stay, so a phone still holding yesterday's page can load the rest of it.
cp -R dist/. .
rm -rf dist
