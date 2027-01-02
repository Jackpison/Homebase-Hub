#!/bin/sh
# CI only (.github/actions/setup): builds the zip (WEBSITE=true: and the website) while the browser named in BROWSER installs.
# The browser's Ubuntu packages take about 15 seconds (WebKit, 211 MB of them: 30). Now and then a download stalls: apt drops it after 8 seconds
# without data and goes on where it stopped, and each try has a time limit too, so the next one starts clean and keeps what is already there.
# The packages stay in ~/.cache/apt-packages, which the setup keeps between runs: then nothing is downloaded at all.
set -u
( python3 scripts/app/build.py && if [ "${WEBSITE:-}" = true ]; then python3 scripts/website/make-site.py --no-guide; fi ) > build.log 2>&1 &
build=$!
ok=1
if [ -n "${BROWSER:-}" ]; then
  ok=0
  debs=$HOME/.cache/apt-packages; mkdir -p "$debs/partial"
  printf 'Dir::Cache::archives "%s";\nAPT::Keep-Downloaded-Packages "true";\nAcquire::http::Timeout "8";\nAcquire::https::Timeout "8";\nAcquire::Retries "6";\nAcquire::http::Pipeline-Depth "0";\n' "$debs" | sudo tee /etc/apt/apt.conf.d/99homebase-ci > /dev/null
  if [ "$BROWSER" = webkit ]; then limits='90 150 240'; else limits='45 90 120'; fi
  for limit in $limits; do
    if sudo timeout -k 10 "$limit" "$(command -v python)" -m playwright install-deps "$BROWSER"; then ok=1; break; fi
    echo "::warning::installing the browser's system packages failed or took over $limit seconds; trying again"
    sudo killall -q apt-get dpkg || true
    sleep 3
    sudo DEBIAN_FRONTEND=noninteractive dpkg --configure -a || true   # a stopped install leaves dpkg half done: finish it, or every retry fails
  done
  sudo rm -rf "$debs/partial" "$debs/lock"; sudo chown -R "$(id -u)" "$debs"   # apt's own files: the cache step could not read them
  if [ "$ok" = 1 ]; then timeout 300 python -m playwright install "$BROWSER" || ok=0; fi
fi
wait "$build"; built=$?
cat build.log
[ "$ok" = 1 ] || { echo "::error::the browser could not be installed"; exit 1; }
[ "$built" = 0 ] || { echo "::error::the zip could not be built"; exit 1; }
