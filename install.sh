#!/usr/bin/env bash
set -eu
src=$(cd "$(dirname "$0")" && pwd)
dst="$HOME/hackathon/version3/fieldkit"
mkdir -p "$dst"
for file in "$src"/*; do
  case "$file" in
    *.js|*.py|*.md|*.bat|*.webmanifest|*.svg|*.html|*.css|*.txt|*.sh)
      if [ "$src" != "$dst" ]; then cp "$file" "$dst/"; fi ;;
  esac
done
cd "$dst"
python -m unittest -q
if command -v termux-wake-lock >/dev/null; then termux-wake-lock || true; fi
exec python run.py
