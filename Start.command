#!/bin/sh
# Blinkpress for Apple Silicon and 64-bit glibc Linux. No elevated operations.
set -eu
umask 077
unset bp_session_key
bp_session_key=${SMARTSPECTRA_API_KEY-}
unset SMARTSPECTRA_API_KEY SMARTSPECTRA_CAPI_PATH NODE_OPTIONS NODE_PATH NODE_EXTRA_CA_CERTS
unset NODE_TLS_REJECT_UNAUTHORIZED TAR_OPTIONS CDPATH
export NODE_USE_SYSTEM_CA=1 NODE_USE_ENV_PROXY=1
installed=$(command -v node 2>/dev/null || :)
PATH=/usr/bin:/bin:/usr/sbin:/sbin
export PATH
fail() { printf '%s\n' "Blinkpress: $*" >&2; exit 1; }
[ ! -L "$0" ] || fail 'Open Start.command directly in the extracted project folder.'
cd -P "$(dirname "$0")" || fail 'Cannot open the app directory.'
for file in package.json package-lock.json quick-setup.cjs server.cjs; do
  [ -f "$file" ] && [ ! -L "$file" ] || fail 'Extract the entire Blinkpress ZIP into a writable folder.'
done
printf '%s\n' 'Blinkpress | Camera studio' 'Leave this terminal open. Press Ctrl+C to quit.' \
  'Setup checks the software and lists cameras. It does not start capture.' \
  '[1/4] Checking Node.js 24 and npm...'

# Archive checksums from https://nodejs.org/en/blog/release/v24.24.0
host=$(uname -s)
cpu=$(uname -m)
if [ "$host" = Darwin ] && [ "$cpu" = x86_64 ] && [ "$(sysctl -n hw.optional.arm64 2>/dev/null || :)" = 1 ]; then
  cpu=arm64
fi
case "$host-$cpu" in
  Darwin-arm64)
    platform=darwin-arm64
    digest=a729e07b7a04780eaf657544ab0a6d6c25a64a06f835cbc4caf50d9fe4126e14
    cache="$HOME/Library/Caches/Blinkpress" ;;
  Linux-x86_64)
    platform=linux-x64
    digest=dde10a3a9dc4b3a942ecd0aef322dd9ed3ad869eebe7988cfba8101efd6ea937
    cache="$HOME/.cache/Blinkpress" ;;
  Linux-aarch64|Linux-arm64)
    platform=linux-arm64
    digest=b6f6681e3560e4d61ffbcd6686e25640624276f4b6b28015647bbeee0fb9a5a8
    cache="$HOME/.cache/Blinkpress" ;;
  *) fail 'This launcher supports Apple Silicon and Linux x64 or ARM64 with glibc.' ;;
esac
compatible() {
  case "$1" in /*) ;; *) return 1 ;; esac
  [ -x "$1" ] && "$1" -e '
    const path = require("node:path");
    const npm = path.resolve(path.dirname(process.execPath), "../lib/node_modules/npm/bin/npm-cli.js");
    process.exit(process.platform + "-" + process.arch === process.argv[1] &&
      process.versions.node.startsWith("24.") && require("node:fs").existsSync(npm) ? 0 : 1);
  ' "$platform" >/dev/null 2>&1
}

if compatible "$installed"; then
  node="$installed"
else
  bundle=node-v24.24.0-$platform
  case "$cache" in /*) ;; *) fail 'The user cache directory must have an absolute path.' ;; esac
  [ ! -L "$cache" ] && [ ! -L "$cache/$bundle" ] || fail 'Choose a private cache directory without symlinks.'
  mkdir -p "$cache"
  if [ ! -d "$cache/$bundle" ]; then
    printf '%s\n' 'Downloading an official private Node.js runtime from nodejs.org...'
    stage=$(mktemp -d "$cache/.setup.XXXXXXXX")
    trap 'rm -rf "$stage"' EXIT
    trap 'exit 1' HUP INT TERM
    archive="$stage/runtime.tar.gz"
    url="https://nodejs.org/dist/v24.24.0/$bundle.tar.gz"
    if command -v curl >/dev/null 2>&1; then
      curl -q --fail --show-error --location --proto '=https' --proto-redir '=https' \
        --connect-timeout 20 --max-time 600 --retry 2 -o "$archive" "$url"
    elif command -v wget >/dev/null 2>&1; then
      wget --no-config --https-only --tries=2 --timeout=60 -O "$archive" "$url"
    else
      fail 'The private Node download requires curl or wget.'
    fi
    if command -v sha256sum >/dev/null 2>&1; then
      actual=$(sha256sum < "$archive")
    else
      actual=$(shasum -a 256 < "$archive")
    fi
    [ "${actual%% *}" = "$digest" ] || fail 'Node archive checksum mismatch. Download stopped.'
    tar -xzf "$archive" -C "$stage"
    mv "$stage/$bundle" "$cache/"
    rm -rf "$stage"
    trap - EXIT HUP INT TERM
  fi
  node="$cache/$bundle/bin/node"
  [ ! -L "$node" ] && compatible "$node" || fail 'The private Node.js runtime cannot run on this computer.'
fi
"$node" quick-setup.cjs
[ -z "${BLINKPRESS_SETUP_ONLY-}" ] || exit 0
if [ -n "$bp_session_key" ]; then export SMARTSPECTRA_API_KEY="$bp_session_key"; fi
unset bp_session_key
exec "$node" server.cjs --open --quick
