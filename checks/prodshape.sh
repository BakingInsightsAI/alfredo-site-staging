#!/bin/bash
# Build the source the way production is built (staging: false), so the
# first screen, the page lengths and the speed numbers are measured
# without the preview banner. It is a copy: the repository is not
# touched.
#
# The v14 preview is built here too, from the same flipped copy, so that
# /next/ can be measured in the same shape as the root rather than with
# its banner still on. node_modules is linked rather than copied: it is
# 208 packages and none of them change.
set -e
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$HERE/.." && pwd)"
W="$HERE/.work"
rm -rf "$W/prodshape" "$W/pagesroot/alfredo-prod"
mkdir -p "$W/prodshape"
tar -cf - -C "$REPO" --exclude=.git --exclude=checks/.work \
    --exclude=astro/node_modules --exclude=astro/.astro --exclude=next . \
  | (cd "$W/prodshape" && tar -xf -)
cd "$W/prodshape"
/usr/local/bin/python3.13 - <<'PY'
import pathlib
p = pathlib.Path('src/data/site.yaml'); s = p.read_text()
assert s.count('staging: true') == 1
p.write_text(s.replace('staging: true', 'staging: false', 1))
PY
/usr/local/bin/python3.13 build.py >/dev/null

# the preview, from the same flipped copy
if [ -d "$REPO/astro/node_modules" ]; then
  ln -s "$REPO/astro/node_modules" "$W/prodshape/astro/node_modules"
  ( cd "$W/prodshape/astro" \
    && /usr/local/bin/python3.13 tools/export.py >/dev/null \
    && npx --no-install astro build >/dev/null 2>&1 )
else
  echo "  WARNING: astro/node_modules is missing, so /next/ was not built in the production shape"
fi

mkdir -p "$W/pagesroot/alfredo-prod"
tar -cf - --exclude=.git --exclude=astro . | (cd "$W/pagesroot/alfredo-prod" && tar -xf -)
echo "  production shape rebuilt:"
echo "    root  banner $(grep -c staging-bar "$W/pagesroot/alfredo-prod/index.html") beacon $(grep -c cloudflareinsights "$W/pagesroot/alfredo-prod/index.html")"
if [ -f "$W/pagesroot/alfredo-prod/next/index.html" ]; then
  echo "    next  banner $(grep -c staging-bar "$W/pagesroot/alfredo-prod/next/index.html") beacon $(grep -c cloudflareinsights "$W/pagesroot/alfredo-prod/next/index.html")"
else
  echo "    next  NOT BUILT"
fi
