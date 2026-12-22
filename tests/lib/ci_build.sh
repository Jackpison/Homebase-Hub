#!/bin/sh
# CI only (.github/actions/setup): builds the zip (WEBSITE=true: and the website) while the browser named in BROWSER installs.
# The browser's Ubuntu packages take about 15 seconds; now and then Ubuntu's server hangs, so each try has a time limit and the next one starts
# clean (a try used to get 2 minutes, which made one push in ten 2 minutes slower).
set -u
( python3 scripts/build.py && if [ "${WEBSITE:-}" = true ]; then python3 scripts/make-site.py --no-guide; fi ) > build.log 2>&1 &
build=$!
ok=1
if [ -n "${BROWSER:-}" ]; then
  ok=0
  for limit in 45 90 120; do
    if sudo timeout -k 10 "$limit" "$(command -v python)" -m playwright install-deps "$BROWSER"; then ok=1; break; fi
    echo "::warning::installing the browser's system packages failed or took over $limit seconds; trying again"
    sudo killall -q apt-get dpkg || true
    sleep 3
    sudo DEBIAN_FRONTEND=noninteractive dpkg --configure -a || true   # a stopped install leaves dpkg half done: finish it, or every retry fails
  done
  if [ "$ok" = 1 ]; then timeout 300 python -m playwright install "$BROWSER" || ok=0; fi
fi
wait "$build"; built=$?
cat build.log
[ "$ok" = 1 ] || { echo "::error::the browser could not be installed"; exit 1; }
[ "$built" = 0 ] || { echo "::error::the zip could not be built"; exit 1; }
