#!/bin/bash
# The whole suite, run against the v14 preview under /next/ instead of
# the site at the root. Same checks, same rules, different inputs: not
# one check's selectors or thresholds were changed to fit the rebuild.
#
# speed and noshift read the production shaped copy, which is the point
# of them: no staging banner, the analytics beacon present, gzip on, and
# caching headers as the real host sends them. prodshape.sh builds the
# Astro preview inside that copy too, from the same flipped site.yaml,
# so what they measure under /next/ is the preview as it would ship and
# not the development build with a banner across the top.
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
export PREVIEW=1
export BASE="http://127.0.0.1:8806/alfredo-site-staging/next/"
export BASE_ROOT="http://127.0.0.1:8806/"
export SITE_LABEL="alfredo-site-staging/next"
export SPEED_BASE="http://127.0.0.1:8817/alfredo-prod/next/"
export NOSHIFT_BASE="http://127.0.0.1:8817/alfredo-prod/next/"
export AI_TREE="$HERE/.work/pagesroot/alfredo-site-staging/next"
# robots.txt, sitemap.xml and llms.txt are the site's and there is one
# set of them, at the root. The preview is a sibling folder of pages and
# correctly has none of its own.
export AI_MACHINE_FILES="$HERE/.work/pagesroot/alfredo-site-staging"
# the preview's pages sit one directory below the stylesheets they share
export CSS_URL="../ember.css"
export OLD_BASE="http://127.0.0.1:8806/alfredo-site-staging/"
exec bash "$HERE/checks.sh"
