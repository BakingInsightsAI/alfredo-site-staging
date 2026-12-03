#!/bin/bash
# Rebuild the Astro preview before the suite reads it.
#
# This was missing, and it is the quiet kind of gap: every check pointed
# at /next/ was reading whatever was last built there by hand. A change
# to a stylesheet or a page that was never built would have been checked
# in its old form and passed, and a fix that did not work would have
# looked like a fix that did. Nothing is checked here except that the
# build succeeds and leaves the pages where the suite expects them.
set -e
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$HERE/.." && pwd)"
cd "$REPO/astro"
/usr/local/bin/python3.13 tools/export.py
npm run build
for p in index product honesty pricing pilot faq; do
  [ -f "$REPO/next/$p.html" ] || { echo "MISSING next/$p.html after the build"; exit 1; }
done
[ -f "$REPO/next/v15.css" ] || { echo "MISSING next/v15.css after the build"; exit 1; }
echo "  the preview under /next/ was rebuilt from source before it was checked"
