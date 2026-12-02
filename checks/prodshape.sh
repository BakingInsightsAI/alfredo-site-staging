#!/bin/bash
# Build the source the way production is built (staging: false), so the
# first screen and the page lengths are measured without the preview
# banner. It is a copy: the repository is not touched.
set -e
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$HERE/.." && pwd)"
W="$HERE/.work"
rm -rf "$W/prodshape" "$W/pagesroot/alfredo-prod"
mkdir -p "$W/prodshape"
tar -cf - -C "$REPO" --exclude=.git --exclude=checks/.work --exclude=astro . \
  | (cd "$W/prodshape" && tar -xf -)
cd "$W/prodshape"
/usr/local/bin/python3.13 - <<'PY'
import pathlib
p = pathlib.Path('src/data/site.yaml'); s = p.read_text()
assert s.count('staging: true') == 1
p.write_text(s.replace('staging: true', 'staging: false', 1))
PY
/usr/local/bin/python3.13 build.py >/dev/null
mkdir -p "$W/pagesroot/alfredo-prod"
tar -cf - --exclude=.git . | (cd "$W/pagesroot/alfredo-prod" && tar -xf -)
echo "  production shape rebuilt: banner $(grep -c staging-bar "$W/pagesroot/alfredo-prod/index.html") beacon $(grep -c cloudflareinsights "$W/pagesroot/alfredo-prod/index.html")"
