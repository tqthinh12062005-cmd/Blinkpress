#!/bin/sh
set -eu
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  echo 'Install Node.js 24 from nodejs.org, then run this command again.'
  exit 1
fi
if [ ! -f node_modules/@smartspectra/node-sdk/package.json ]; then
  npm ci --no-audit --no-fund
fi
node doctor.cjs
exec node server.cjs --open
