#!/bin/bash
# The whole suite, in one command, so no check can be quietly skipped.
# Every check runs; the run does not stop at the first failure, and the exit
# code is non zero if any of them failed.
#
# A check counts as failed if it exits non zero OR if its output contains a
# word that means failure. Several of these harnesses only print and always
# exit 0, which is the other way a check can miss something.
#
# Paths come from this file's own location, so a fresh clone can run the
# suite with no setup. Pass a BASE to point the whole suite somewhere else,
# which is how the Astro preview under /next/ is checked with the same
# rules and different inputs.
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$HERE/.." && pwd)"
W="$HERE/.work"
cd "$HERE" || exit 1
mkdir -p "$W/out"

# Five inputs, each overridable, each the exact default the check used
# before it moved into the repository. They are passed per step rather than
# exported, because the three checks that read a different tree would
# otherwise be handed the first one: noshift measures the production shaped
# copy on 8817 and speed measures it over gzip, and a single exported BASE
# silently pointed both of them at the banner build.
: "${BASE:=http://127.0.0.1:8806/alfredo-site-staging/}"
: "${BASE_ROOT:=http://127.0.0.1:8806/}"
: "${SPEED_BASE:=http://127.0.0.1:8817/alfredo-site-staging/}"
: "${NOSHIFT_BASE:=http://127.0.0.1:8817/alfredo-prod/}"
: "${AI_TREE:=$W/pagesroot/alfredo-site-staging}"
: "${SITE_LABEL:=alfredo-site-staging}"

bash "$HERE/prodshape.sh" >/dev/null   # the production shaped copy the last checks measure
bash "$HERE/serve.sh" >/dev/null
fail=0
step () {
  local name="$1"; shift
  echo; echo "=============== $name"
  local log="$W/out/last-$name.log" bad=0
  "$@" > "$log" 2>&1 || bad=1
  # Case sensitive on purpose: these harnesses shout in capitals when they
  # fail, and write the same words in lower case when they pass ("0 below the
  # floor"). Matching either way would mark every passing run as a failure.
  grep -qE 'BELOW THE FLOOR|FAIL|OPACITY 0|BELOW THE FOLD|Traceback|MISSING|OVER WHAT IS ALLOWED|TOKEN RULE\(S\) BROKEN|SPEED NUMBER|MOVED MORE THAN|RULE\(S\) BROKEN|CARD LAYOUT FAULT|CANNOT|KEYBOARD CANNOT|need work|ANCHOR\(S\) MISSING' "$log" && bad=1
  if [ $bad -eq 0 ]; then tail -4 "$log"
  else fail=1; echo "  FAILED. Full output in $log"; tail -25 "$log"; fi
}
step build    /usr/local/bin/python3.13 "$REPO/build.py" --check
step words    env BASE="$BASE" node "$HERE/words.js"        # every copy rule, on every page
step visible  env BASE="$BASE" node "$HERE/visible.js" --shots   # nothing with text left at opacity 0
step fold     env BASE="$BASE" node "$HERE/fold.js"          # the 700px phone first screen
step cards    env BASE="$BASE" node "$HERE/cards.js"         # the plan cards keep out of each other's way
step examples env BASE="$BASE" node "$HERE/examples.js"      # no example on two pages
step anchors  env BASE="$BASE" node "$HERE/anchors.js"       # every link with a fragment lands
step appkeys  env BASE="$BASE" node "$HERE/appkeys.js"       # the Action Center by keyboard alone
step rules    env BASE="$BASE" node "$HERE/rules.js"         # 12px, one record, the real figure, the loop, the tabs
step motion   env BASE="$BASE" node "$HERE/motion.js"        # the motion, state and glass tokens
step speed    env SPEED_BASE="$SPEED_BASE" node "$HERE/speed.js"         # LCP, INP and CLS, throttled
step states   env BASE="$BASE" node "$HERE/states.js"        # contrast in states a sweep never reaches
step noshift  env BASE="$NOSHIFT_BASE" node "$HERE/noshift.js"       # nothing moves while the page loads
step widths   env BASE="$BASE" node "$HERE/widths.js"
step qa       env BASE="$BASE" node "$HERE/qa.js"
step pixels   env BASE_ROOT="$BASE_ROOT" node "$HERE/pixels.js" "$SITE_LABEL"
step pixopen  env BASE_ROOT="$BASE_ROOT" node "$HERE/pixels.js" "$SITE_LABEL" --open
step focus    env BASE="$BASE" node "$HERE/focus.js"
step form     env BASE="$BASE" node "$HERE/form_test.js"
step ai       /usr/local/bin/python3.13 "$HERE/aicheck.py" "$AI_TREE"
echo
[ $fail -eq 0 ] && echo "  ALL CHECKS PASSED" || echo "  SOMETHING FAILED, see above"
exit $fail
