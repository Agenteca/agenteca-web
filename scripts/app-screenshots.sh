#!/usr/bin/env bash
# Takes again the pictures of the app shown on /download (public/app/*.webp), in every language.
# Needs a built agenteca-desktop next to this repository, xvfb-run, and Python with Pillow.
# The app runs with an empty home folder and only shows a page and a plan: nothing is installed.
# define-goal is short and has no script, so what the pictures say about it is the whole truth.
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
app="${1:-$here/../agenteca-desktop}"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
mkdir -p "$here/public/app" "$work/home/.config"

shot() { # <name> <language> <locale> <action>
  (
    cd "$app"
    env -u WAYLAND_DISPLAY HOME="$work/home" XDG_CONFIG_HOME="$work/home/.config" \
      XDG_DATA_HOME="$work/home/.local/share" LANGUAGE="$3" LANG="$3.UTF-8" \
      AGENTECA_USER_DATA="$work/data-$2" AGENTECA_THEME=light AGENTECA_NO_UPDATE_CHECK=1 DO_NOT_TRACK=1 \
      AGENTECA_SCREENSHOT_WAIT=9000 AGENTECA_OPEN=define-goal@agenteca AGENTECA_ACTION="$4" AGENTECA_TOOLS=claude,codex \
      timeout 90 xvfb-run -a -s '-screen 0 2600x1900x24' node_modules/.bin/electron . --no-sandbox --disable-gpu \
      --ozone-platform=x11 --force-device-scale-factor=1.6 --hide-scrollbars --screenshot="$work/$1-$2.png" >/dev/null 2>&1
  )
  python3 - "$work/$1-$2.png" "$here/public/app/$1-$2.webp" "$1" <<'PY'
import sys
from PIL import Image
image = Image.open(sys.argv[1]).convert('RGB')
width, height = image.size
if sys.argv[3] == 'plan':
    # The plan alone, to be readable: the list of the catalog is in the other picture.
    box, size = (0.328, 0.064, 1, 0.84), (1200, 917)
else:
    # The top of the window: what is below is the rest of a list.
    box, size = (0, 0, 1, 0.9366), (1600, 992)
image = image.crop((round(box[0] * width), round(box[1] * height), round(box[2] * width), round(box[3] * height)))
image.resize(size, Image.LANCZOS).save(sys.argv[2], 'WEBP', quality=82, method=6)
PY
  echo "$1-$2.webp"
}

for pair in en:en_US fr:fr_FR es:es_ES zh:zh_CN hi:hi_IN; do
  shot page "${pair%%:*}" "${pair##*:}" ''
  shot plan "${pair%%:*}" "${pair##*:}" install
done
