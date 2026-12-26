#!/bin/sh
# First start: copy the site into the volume. Later starts: when this image is newer than the site, update the site
# (update-site.php: checked first, the old version saved, your data never touched). HUB_IMAGE_UPDATES=off leaves that to
# Settings > Updates. A site that is newer than the image stays as it is.
set -eu
SITE=/var/www/html
# Unraid's "Use Tailscale" switch with Serve runs Tailscale inside this container, so HTTPS visitors arrive from localhost.
if [ -n "${TAILSCALE_SERVE_PORT:-}" ]; then
  export HUB_TRUSTED_PROXY="${HUB_TRUSTED_PROXY:+$HUB_TRUSTED_PROXY,}127.0.0.1,::1"
fi
if [ ! -f "$SITE/index.php" ]; then
  # shellcheck disable=SC2010
  if [ -n "$(ls -A "$SITE" 2>/dev/null | grep -vxE 'site-data|\.tailscale_state' || true)" ]; then
    echo "Homebase Hub: $SITE has files but no index.php. Use an empty volume (your data folder site-data may stay)." >&2
    exit 1
  fi
  # A drive without file owners (exFAT, NTFS, some network shares) refuses chown. That is fine while the web server may write there; if not, say so before anything is copied.
  T="$SITE/.hub-check"; mkdir -p "$T"; chown www-data:www-data "$SITE" "$T" 2>/dev/null || true
  if ! setpriv --reuid=www-data --regid=www-data --init-groups touch "$T/x" 2>/dev/null; then
    rm -rf "$T"
    echo "Homebase Hub: the web server cannot write to $SITE. The folder is probably on a drive or share that does not keep file owners (exFAT, NTFS, SMB, NFS). Use a folder on a Linux drive (ext4, btrfs, xfs, zfs)." >&2
    exit 1
  fi
  rm -rf "$T"
  echo "Homebase Hub: first start, copying the site into $SITE"
  unzip -q -n /usr/src/homebase-hub/site.zip -d "$SITE"
  chown -R www-data:www-data "$SITE" 2>/dev/null || echo "Homebase Hub: this drive does not keep file owners; the site runs, but a Linux drive (ext4, btrfs) is safer." >&2
elif [ "${HUB_IMAGE_UPDATES:-on}" != off ]; then
  setpriv --reuid=www-data --regid=www-data --init-groups php /usr/local/lib/homebase-hub/update-site.php "$SITE" /usr/src/homebase-hub/site.zip || true
fi
# Tailscale's private key (made by that switch before this script runs) belongs to root only, not to the web server.
for d in "$SITE/.tailscale_state" "$SITE/site-data/.tailscale_state"; do
  if [ -d "$d" ]; then { chown -R root:root "$d" && chmod 700 "$d"; } 2>/dev/null || echo "Homebase Hub: could not close $d to the web server on this drive." >&2; fi
done
exec docker-php-entrypoint "$@"
