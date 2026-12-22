# Working on Homebase Hub

This file is for anyone changing the code, people and AI tools alike. Read it before you start.

## What is where

| Path | What it is |
|---|---|
| `src/` | The site, readable. `index.php` and `web/` are what ships. Edit here, never in `build/`. |
| `src/web/hub/core/` | The shared engine: login, settings, updates, Telegram, the bar (`assets/shell.js`, `shell.css`, `shell-admin.js`). |
| `src/web/<page>/` | Each page: `home`, `links`, `info`, `cards`, `tasks`, `files`, `tools`, `settings`. `src/web/hub/share-sw.js` is the small service worker behind Share from the phone. |
| `tools-src/` | The source of Tools (plain ES modules, esbuild). `python3 scripts/build-tools.py --install` builds it into `src/web/tools/` (index.html, sw.js, assets/); never edit `src/web/tools/assets/` by hand. See `tools-src/README.md`. |
| `src/web/hub/docs/` | `README.txt` and `CHANGELOG.md` (shipped inside every zip, closed to browsers). |
| `scripts/` | `make-admin.py` (joins the labelled parts in `src/web/hub/core/assets/admin/` into `shell-admin.js`: edit the parts, run it, commit both), `make-parts.py` (the same for the five big page scripts: `shell.js` from `assets/shell/`, Home `app.js` from `assets/app/`, `tasks.js`, `links.js` and `info.js` from the numbered folders next to them: edit the parts, run it, commit both; the parts are never shipped), `build-designs.py` (builds the Home Animated Designs from `src/web/home/designs-src/` into `src/web/home/designs/`; run it after changing a source or the `ogl`/`three`/`vgpu` versions), `build.py` (the zip), `build-tools.py` (Tools from `tools-src/`), `tools-rev.py` (Tools fingerprint), `make-site.py`, `site_pages.py` and `make-guide.py` (website, its data-built pages, and the PDF guide), `make-latest.py`, `release-notes.py`, `screenshots.py` (the website's screenshots from the real app), `maintain.py` (the monthly Tools library update that `.github/workflows/maintenance.yml` runs). |
| `deploy/` | Ready-made server setups people copy: `docker/` (the image: Dockerfile, entrypoint, compose files, Caddyfile), `nginx/` and `apache/` (VPS), `vps/install.sh` (one script for a fresh Ubuntu or Debian server), `proxmox/` (a container on Proxmox VE that runs that script), and the app-store files `unraid/`, `casaos/`, `umbrel/` (its version is raised by `release.py`) and `yunohost/` (its nginx files are made by `scripts/make-yunohost.py` from the nginx file: run it after changing that). The release workflow publishes the image to `ghcr.io/<owner>/homebase-hub`. nginx ignores `.htaccess`, so a header or closed folder changed in a `.htaccess` must change in `deploy/nginx/homebase-hub.conf` too (`tests/repo/deploy_test.py` checks). |
| `MAINTAINING.md` | Keeping the project alive without a programmer: what runs by itself, the monthly routine, what to do when something fails. |
| `tests/` | `types/` the TypeScript check files (`tsconfig.json` and one per page script; run with `npx tsc -p tests/types/tsconfig.json`); `unit/` PHP unit tests; `browser/` tests in a real browser (pages, bar, Settings, Tools, Import, accessibility, the website, installing on a phone); `server/` update, hostile-zip, core and Apache tests; `repo/` checks of the repository (release script, libraries); `fixtures/` files the tests open; `lib/` shared helpers (`helpers.py`, `annotate.py`, `prepend.php`, `seed_demo.php`). See `tests/README.md`. |
| `website/` | The GitHub Pages site: `style.css`, `theme.js`, `site.js`, `content/` (Install, Guide, Security and Licence, written by hand), `data/tools.json` (the tool list), screenshots, logo. The home page, the six feature pages, Telegram, On your phone, the tool finder and the FAQ are built from `scripts/site_pages.py`. The security policy allows no inline style or script, so colours come from classes and the numbered dots from a generated `hot.css`. |

## Rules

- Keep the root of the repository tidy: scripts go in `scripts/`, check settings in `tests/`, and there is no `docs/` folder (notes stay out of the repo). `tests/repo/root_test.py` fails on a new file or folder in the root; add one there only when a tool can find it nowhere else.
- Users' data lives in `site-data/` on their server. Never commit it, never ship it, and never write code that reads it from a browser. The build refuses to run if `src/site-data`, `src/web/hub/core/config.php` or `src/web/hub/core/data` exist.
- Never put passwords, tokens or keys in the repo, in a test, or in a commit message.
- Updates must stay safe: a zip is checked before anything changes, nothing installs without the website password, a snapshot is taken first, and Go Back must work. Do not weaken `src/web/hub/core/lib/update.php` or `ghupdate.php` without tests that prove the same safety.
- The site makes no request to another server unless the person turned that feature on or pressed a button for it. Keep it that way.
- A visitor's address and HTTPS come from `hub_ip()` and `hub_https()` (boot.php). Forwarded headers count only from Cloudflare or from an address listed in `HUB_TRUSTED_PROXY`; never read `X-Forwarded-*` anywhere else.
- Test-only shortcuts (`GH_TEST_*`, `HUB_TEST_FAVICON`, `HUB_TEST_PUBLIC`, `NT_TEST_*`) are defined only by the tests (`tests/lib/prepend.php` and the unit tests in `tests/unit/`). The site must never define them; `tests/unit/logic_test.php` checks.
- The Animated Designs (`src/web/home/designs-src/<id>/`) are React Bits components run without React (`_runtime.js`). They keep the React Bits licence (MIT + Commons Clause, not the GPL): every built file carries the banner and `THIRD-PARTY.md` lists them. They must not fetch, run text as code or use a web address (`tests/repo/designs_test.py`); anything over 120 KB is computers only. A new design: add its sources, its entry in `designs/designs.json`, run `scripts/build-designs.py`, and check it in `tests/browser/designs_test.py`.
- After changing anything in `tools-src/`, run `python3 scripts/build-tools.py --install` (it also refreshes the Tools fingerprint) and commit `src/web/tools/` with it. A new tool: `python3 scripts/new-tool.py <id> "<Name>" <section> <icon> "<description>"` writes its line in `tools-src/src/tools.json` and a starter file; the build makes the list of tool modules from `tools.json`, and `tests/repo/tools_list_test.py` fails until the tool has its own check in `tests/browser/tools_test.py`. The website's tool finder reads the same list.
- `.htaccess` files only work on Apache: a comment must be on its own line (Apache refuses `Directive value  # comment`). Test them with `tests/server/apache_test.py`.
- Every PHP file starts with `declare(strict_types=1);` (a unit test fails for one that does not). Keys and locked data are handled only in the browser: the server never gets a passphrase or a key, and the files that handle them (`files.js`, `share.js`) start with `// @ts-check` and are listed in `tsconfig.json`.
- Write plainly in everything a user reads: short sentences, the same names the screen shows, Title Case on buttons and headings in the app.
- **Every new feature and every bug fix in the PHP code gets at least one unit test** in `tests/unit/` (a new `*_test.php` is picked up by itself; for a fix, write a test that fails without it). A change to a page or a tool gets a check in the matching browser test (`tests/*_test.py`). A green run proves only what the tests cover, so do not describe it as proof that everything works.
- Do not claim something works unless you ran it and saw it work. Say what you did not test.
- Nothing overwrites anything else (`tests/repo/structure_test.py` checks): change a rule where it is instead of adding a later rule with the same selector; a page's style sheet styles a shared `ix-` part only inside the page's own elements; a screen every page shows (like "this page is private") is built once in `shell.js`; a PHP function name is used once.

## Checks before a pull request

```
npm ci --ignore-scripts
npx eslint src tools-src
npx tsc -p tests/types/tsconfig.json && npx tsc -p tests/types/tsconfig.links.json && npx tsc -p tests/types/tsconfig.home.json && npx tsc -p tests/types/tsconfig.cards.json && npx tsc -p tests/types/tsconfig.tasks.json && npx tsc -p tests/types/tsconfig.info.json && python3 tests/repo/tscheck_test.py
php tests/unit/run.php
python3 scripts/release.py --check
python3 tests/repo/release_test.py
python3 tests/repo/workflows_test.py
python3 tests/repo/ci_status_test.py
python3 tests/repo/ci_changes_test.py
python3 tests/repo/releases_test.py
python3 tests/repo/helpers_test.py && python3 tests/repo/fixed_waits_test.py && python3 tests/repo/deploy_test.py      # one rule for page errors; fixed pauses in browser tests only go down
pip install zizmor==1.30.1 && zizmor --offline --persona=auditor .github/workflows/
curl -fsSL -o phpstan.phar https://github.com/phpstan/phpstan/releases/download/2.1.33/phpstan.phar
echo "48caad125554d6b416159db71dd7fd890295ba1a24b3650b49e32752e24fd6a0  phpstan.phar" | sha256sum -c -
php -d memory_limit=1G phpstan.phar analyse -c tests/repo/phpstan.neon --no-progress
python3 tests/repo/check_libraries.py
pip install ruff==0.14.0 && ruff check                              # Python lint for tests/ and scripts/ (rules in ruff.toml)
python3 tests/repo/secrets_test.py                                   # no token or key in any file or in the last 50 commit messages
python3 tests/repo/dead_code_test.py                                 # no PHP function or constant, JavaScript function or CSS class that nothing uses
python3 tests/repo/structure_test.py                                 # nothing overwrites anything else (CSS layers, shared parts, PHP names)
python3 scripts/build.py
python3 scripts/make-site.py --no-guide
python3 tests/server/update_test.py build/site-update-X.Y.Z.zip <previous release zip> <an older release zip>
python3 tests/server/update_attack_test.py build/site-update-X.Y.Z.zip
python3 tests/server/core_test.py build/site-update-X.Y.Z.zip
python3 tests/server/fuzz_test.py build/site-update-X.Y.Z.zip
python3 tests/browser/import_test.py build/site-update-X.Y.Z.zip
python3 tests/browser/app_test.py build/site-update-X.Y.Z.zip
python3 tests/browser/tools_test.py build/site-update-X.Y.Z.zip
python3 tests/browser/pages_test.py build/site-update-X.Y.Z.zip
python3 tests/browser/nav_test.py build/site-update-X.Y.Z.zip
python3 tests/browser/a11y_test.py build/site-update-X.Y.Z.zip
for t in encrypt files lock tabs_lock tabs_kit settings_ui settings_look windows polish passkey share speed offline search tasks_more importer inert updates; do python3 tests/browser/${t}_test.py build/site-update-X.Y.Z.zip; done   # passkey, share, speed and offline run in Chromium only
python3 tests/server/files_test.py build/site-update-X.Y.Z.zip
python3 tests/browser/website_test.py build/site            # after python3 scripts/make-site.py --no-guide
python3 tests/browser/visual_compare.py build/site-update-X.Y.Z.zip <previous release zip> build/visual   # optional: a report of what changed on screen (CI no longer makes it)
sudo sh tests/server/apache_setup.sh build/site-update-X.Y.Z.zip && python3 tests/server/apache_test.py
sudo sh tests/server/nginx_setup.sh build/site-update-X.Y.Z.zip && python3 tests/server/apache_test.py http://127.0.0.1:8301   # the same checks on nginx
cp build/site-update-X.Y.Z.zip deploy/docker/site.zip && docker build -t homebase-hub:test deploy/docker && python3 tests/server/docker_test.py homebase-hub:test build/site-update-X.Y.Z.zip
sudo sh tests/server/yunohost_setup.sh build/site-update-X.Y.Z.zip && python3 tests/server/apache_test.py http://127.0.0.1:8302   # the same checks as YunoHost serves it
python3 tests/server/vps_test.py build/site-update-X.Y.Z.zip                                     # install.sh on fresh Debian 13 and Ubuntu 24.04, and the Proxmox script (Docker)
```

All of them must pass. `python3 tests/run_all.py build/site-update-X.Y.Z.zip` runs them one after another with one summary table (`--quick`: lint, unit, repo and server checks only, for small changes; `--apache` adds the Apache test). CI is light on purpose (about 5 minutes): on every pull request and every push to `main` it runs the quick checks, the PHP builds and the pages half of the browser tests in Chromium (`tests/lib/run_parallel.py` runs several tests at once). The heavy work runs only when started by hand or on the calendar in `scheduled.yml`: the update and hostile-zip server tests, Apache, nginx, Docker and the install scripts, the tools and more halves of the browser tests (two jobs side by side), and every Monday the whole CI (full-ci, Chromium); on the 1st of the month WebKit, Firefox and the Animated Designs in full; there is no daily run. To cover a risky change before a release, start Actions > CI > Run workflow on `main` and wait for it; test in Chromium only while you work: what the monthly WebKit and Firefox runs find is collected and fixed together, not before each release. The run's summary page lists what ran and why. Locally, run only the tests for the area you touched, side by side, and say which you skipped. On a docs-only change CI skips the slow jobs; `ci-ok` sums up every job.

## Release checklist

1. Pick the smallest step: raise only the last number (1.89.0 to 1.89.1), also for a redesigned page or a new feature. The middle or first number goes up only when the owner asks for it.
   On a clean working tree run `python3 scripts/release.py X.Y.Z`. It raises `HUB` in `src/web/hub/core/lib/boot.php` and every `?v=` of the old version in the pages, adds a `## X.Y.Z` section and a Version Map row to `src/web/hub/docs/CHANGELOG.md`, each with a `TODO` marker, and copies the file to the root `CHANGELOG.md`.
2. Replace the `TODO` markers (`###` headings and short bullet points in plain words; one line in the Version Map) and copy the file to the root `CHANGELOG.md` again. `python3 scripts/release.py --check` must pass; CI and the release workflow run it too.
3. If the minimum PHP changes, change `HUB_MIN_PHP` in `boot.php`; the build carries it into the zip.
4. Run every check above on the final build.
5. Commit, push `main`, and wait for CI to pass. Push nothing else until the release is out: a later push cancels nothing now, but it moves the tip of `main`.
6. Tag `vX.Y.Z` (the same number as `HUB`) and push the tag. The release workflow builds the zip, publishes the release with only that version's changelog section, and updates the website, the PDF guides and `latest.json`. No command line? On github.com open Releases, **Draft a new release**, type the tag `vX.Y.Z` under *Choose a tag* (create it on publish) and set the target to the commit CI passed on (the tip of `main` if nothing was pushed after it). The release workflow refuses a commit whose CI failed or has not finished. The workflow then adds the zip and notes to that release.
7. Check the release page and the website.

The zip is always named `site-update-X.Y.Z.zip` (dots, not underscores) and always contains the full `CHANGELOG.md`.
