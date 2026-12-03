#!/bin/bash
# The whole suite again, against the same preview in light mode.
#
# checks/lightcopy.sh serves a copy of the tree with data-theme="light"
# already on <html>, which is the one difference between the two runs.
# Every check, every threshold and every rule is the same.
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
bash "$HERE/sync.sh" >/dev/null
# sync rebuilds pagesroot, so the production shaped tree is rebuilt too,
# and only then is there anything to make a light copy of.
bash "$HERE/prodshape.sh" | tail -2
bash "$HERE/lightcopy.sh"
export PREVIEW=1
export THEME=light
export BASE="http://127.0.0.1:8806/alfredo-site-staging/next-light/"
export BASE_ROOT="http://127.0.0.1:8806/"
export SITE_LABEL="alfredo-site-staging/next-light"
export SPEED_BASE="http://127.0.0.1:8817/alfredo-prod/next-light/"
export NOSHIFT_BASE="http://127.0.0.1:8817/alfredo-prod/next-light/"
export AI_TREE="$HERE/.work/pagesroot/alfredo-site-staging/next-light"
export AI_MACHINE_FILES="$HERE/.work/pagesroot/alfredo-site-staging"
export CSS_URL="v15.css"
exec bash "$HERE/checks.sh"
