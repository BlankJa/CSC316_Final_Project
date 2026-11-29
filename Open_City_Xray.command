#!/bin/sh
# Finder opens .command files in Terminal.
CDPATH= cd -- "$(dirname "$0")" || exit 1
if ! command -v python3 >/dev/null 2>&1; then
  echo "City X-ray needs Python 3. Install Python 3, then double-click this file again." >&2
  exit 1
fi
exec python3 -u scripts/serve_local.py
