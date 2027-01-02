# Working on Homebase Hub

This file is for anyone changing the code, people and AI tools alike. Read it before you start.

## What is where

| Path | What it is |
|---|---|
| `src/` | The site, readable. `index.php` and `web/` are what ships. Edit here, never in `build/`. |
| `src/web/hub/core/` | The shared engine: login, settings, updates, Telegram, the bar (`assets/shell.js`, `shell.css`, `shell-admin.js`). |
| `src/web/hub/core/api.php`, `lib/api-*.php` | The site API. `api.php` does the same-site checks and finds the subject; each subject (login, security, backup, updates...) is one file, `lib/api-<subject>.php`, with its actions (not a folder of its own: the updater on people's sites accepts PHP only in the folders it knows). A new action: its name in `API_ACTIONS`, its case in that file; `tests/unit/site/api_subjects_test.php` checks that the two agree. |
| `src/web/<page>/` | Each page: `home`, `links`, `info`, `cards`, `tasks`, `files`, `tools`, `settings`. `src/web/hub/share-sw.js` is the small service worker behind Share from the phone and the notifications on your devices. |
| `tools-src/` | The source of Tools (plain ES modules, esbuild). `python3 scripts/app/build-tools.py --install` builds it into `src/web/tools/` (index.html, sw.js, assets/); never edit `src/web/tools/assets/` by hand. See `tools-src/README.md`. |
| `src/web/hub/core/assets/lang/` | The languages of the interface, one file each, the English text as the key (`shell/12-language.js` reads them, `HUB.tr()` uses them). A page with its own texts has a folder here (`lang/links/`), read only on that page and listed in `LANG_PAGES`. `src/web/hub/core/lib/lang/` has the messages the server sends. A key that ends in `##files` is the same English word with another meaning on that page; the ending is never shown. |
| `src/web/hub/docs/` | `README.txt` and `CHANGELOG.md` (shipped inside every zip, closed to browsers). |
| `scripts/app/` | What builds the app. `build.py` (the zip), `make-admin.py` (joins the labelled parts in `src/web/hub/core/assets/admin/` into `shell-admin.js`: edit the parts, run it, commit both), `make-parts.py` (the same for the five big page scripts: `shell.js` from `assets/shell/`, Home `app.js` from `assets/app/`, `tasks.js`, `links.js` and `info.js` from the numbered folders next to them; the parts are never shipped), `build-designs.py` (builds the Home Animated Designs from `src/web/home/designs-src/` into `src/web/home/designs/`; run it after changing a source or the `ogl`/`three`/`vgpu` versions; `prepare-shaders.mjs` is its step for Aero Shards), `build-tools.py` (Tools from `tools-src/`), `new-tool.py` (starts a new tool), `tools-rev.py` (Tools fingerprint). |
| `scripts/website/` | What builds the website. `make-site.py`, `site_pages.py` and `make-guide.py` (the website, its data-built pages, and the PDF guide with its `fonts/`), `screenshots.py` (from the real app), `make-banner.py` (the README banner and the picture for shared links, made from those screenshots), `make-demo.py` (the live demo, from a release zip and `website/demo/`), `make-video.py` (the 32-second video, recorded from the real app; takes about 25 minutes, `--still` checks single moments). |
| `scripts/release/` | What a release needs. `release.py` (the version number), `release-notes.py`, `make-latest.py` (`latest.json`), `make-stores.py` (the folders the app stores ask for, from `deploy/`), `make-yunohost.py`. |
| `scripts/ci/` | The checks and the upkeep. `precheck.py` (run it before every push), `ci_*.py` (used by the workflows), `maintain.py` and `overrides.py` (the monthly Tools library update that `.github/workflows/maintenance.yml` runs). |
| `deploy/` | Ready-made server setups people copy: `docker/` (the image: Dockerfile, entrypoint, compose files, Caddyfile), `nginx/` and `apache/` (VPS), `vps/install.sh` (one script for a fresh Ubuntu or Debian server), `proxmox/` (a container on Proxmox VE that runs that script), and the app-store files `unraid/`, `casaos/`, `umbrel/` (its version is raised by `release.py`) and `yunohost/` (its nginx files are made by `scripts/release/make-yunohost.py` from the nginx file: run it after changing that). The release workflow publishes the image to `ghcr.io/<owner>/homebase-hub`. nginx ignores `.htaccess`, so a header or closed folder changed in a `.htaccess` must change in `deploy/nginx/homebase-hub.conf` too (`tests/repo/deploy_test.py` checks). |
| `MAINTAINING.md` | Keeping the project alive without a programmer: what runs by itself, the monthly routine, what to do when something fails. |
| `tests/` | `types/` the TypeScript check files (`tsconfig.json` and one per page script; run with `npm run types`); `unit/` PHP unit tests; `browser/` tests in a real browser (pages, bar, Settings, Tools, Import, accessibility, the website, installing on a phone); `server/` update, hostile-zip, core and Apache tests; `repo/` checks of the repository (release script, libraries); `fixtures/` files the tests open; `lib/` shared helpers (`helpers.py`, `annotate.py`, `prepend.php`, `seed_demo.php`). See `tests/README.md`. |
| `website/` | The GitHub Pages site: `style.css`, `theme.js`, `site.js`, `content/` (Install, Guide, Security and Licence, written by hand), `data/tools.json` (the tool list), screenshots, logo. The home page, the six feature pages, Telegram, On your phone, the tool finder and the FAQ are built from `scripts/website/site_pages.py`. `demo/` is the live demo: the app itself, run in the visitor's browser by a service worker with PHP compiled for browsers (`npm ci` there; it never ships in the zip and asks no other site). The security policy allows no inline style or script, so colours come from classes and the numbered dots from a generated `hot.css`. |

### The server files by subject

The PHP of the site stays flat in `src/web/hub/core/lib/`: the updater on every installed site refuses a zip with PHP in a folder it does not know, so a new folder there would lock people out of updates. The names say the subject instead (`tests/repo/folders_test.py` checks that every file is in this list).

| Subject | Files in `core/lib/` |
|---|---|
| The start of every page, settings, texts | `boot.php`, `settings.php`, `presets.php`, `say.php`, `fetch.php`, `api-site.php`, `api-settings.php` |
| Login, security and encryption | `auth.php`, `passkey.php`, `approval.php`, `vault.php`, `api-login.php`, `api-security.php`, `api-encryption.php` |
| Backups | `backup.php`, `cloud.php`, `api-backup.php`, `api-cloud.php` |
| Updates | `update.php`, `ghupdate.php`, `api-updates.php` |
| Notifications | `notify.php`, `push.php`, `notelog.php`, `api-notifications.php` |
| Health and upkeep | `health.php`, `overview.php`, `activity.php`, `cleanup.php`, `api-health.php` |

## Rules

- Keep the root of the repository tidy: scripts go in the folder of their job in `scripts/`, check settings in `tests/`, and there is no `docs/` folder (notes stay out of the repo). `tests/repo/root_test.py` fails on a new file or folder in the root; add one there only when a tool can find it nowhere else.
- Users' data lives in `site-data/` on their server. Never commit it, never ship it, and never write code that reads it from a browser. The build refuses to run if `src/site-data`, `src/web/hub/core/config.php` or `src/web/hub/core/data` exist.
- Never put passwords, tokens or keys in the repo, in a test, or in a commit message.
- Updates must stay safe: a zip is checked before anything changes, nothing installs without the website password, a snapshot is taken first, and Go Back must work. The one exception is Docker: starting a newer image counts as permission (`deploy/docker/update-site.php`, which uses the same updater; `HUB_IMAGE_UPDATES=off` turns it off). Do not weaken `src/web/hub/core/lib/update.php` or `ghupdate.php` without tests that prove the same safety.
- The site makes no request to another server unless the person turned that feature on or pressed a button for it. Keep it that way.
- A visitor's address and HTTPS come from `hub_ip()` and `hub_https()` (boot.php). Forwarded headers count only from Cloudflare or from an address listed in `HUB_TRUSTED_PROXY`; never read `X-Forwarded-*` anywhere else.
- Test-only shortcuts (`GH_TEST_*`, `HUB_TEST_FAVICON`, `HUB_TEST_PUBLIC`, `NT_TEST_*`) are defined only by the tests (`tests/lib/prepend.php` and the unit tests in `tests/unit/`). The site must never define them; `tests/unit/site/logic_test.php` checks.
- The Animated Designs (`src/web/home/designs-src/<id>/`) are React Bits components run without React (`_runtime.js`). They keep the React Bits licence (MIT + Commons Clause, not the GPL): every built file carries the banner and `THIRD-PARTY.md` lists them. They must not fetch, run text as code or use a web address (`tests/repo/designs_test.py`); anything over 120 KB is computers only. A new design: add its sources, its entry in `designs/designs.json`, run `scripts/app/build-designs.py`, and check it in `tests/browser/designs_test.py`.
- After changing anything in `tools-src/`, run `python3 scripts/app/build-tools.py --install` (it also refreshes the Tools fingerprint) and commit `src/web/tools/` with it. A new tool: `python3 scripts/app/new-tool.py <id> "<Name>" <section> <icon> "<description>"` writes its line in `tools-src/src/tools.json` and a starter file; the build makes the list of tool modules from `tools.json`, and `tests/repo/tools_list_test.py` fails until the tool has its own check in `tests/browser/tools_test.py`. The website's tool finder reads the same list.
- `.htaccess` files only work on Apache: a comment must be on its own line (Apache refuses `Directive value  # comment`). Test them with `tests/server/apache_test.py`.
- Every PHP file starts with `declare(strict_types=1);` (a unit test fails for one that does not). Keys and locked data are handled only in the browser: the server never gets a passphrase or a key, and the files that handle them (`files.js`, `share.js`) start with `// @ts-check` and are listed in `tsconfig.json`.
- Write plainly in everything a user reads: short sentences, the same names the screen shows, Title Case on buttons and headings in the app.
- **Every new feature and every bug fix in the PHP code gets at least one unit test** in the folder of its subject in `tests/unit/` (`security`, `updates`, `backup`, `notifications`, `pages`, `site`; a new `*_test.php` is picked up by itself; for a fix, write a test that fails without it). A change to a page or a tool gets a check in the matching browser test (`tests/*_test.py`). A green run proves only what the tests cover, so do not describe it as proof that everything works.
- **Text on the bar, on Home and on the pages in `LANG_PAGES` goes through `tr('…')`** (`HUB.tr` on the pages), as whole sentences with `{name}` for what is filled in and `'{n} task|{n} tasks'` for numbers, never joined from pieces. Add the same line to every file in `assets/lang/` (`tests/repo/languages_test.py` fails until it is there); a new language also goes in `LANGS` (`12-language.js`) and `HUB_LANGS` (`settings.php`). Never pass a name, title or note somebody typed. Tools does the same: `tr` comes from `tools-src/src/ui.js`, the names in `tools.json` count too, and its lines are in `assets/lang/tools/`. The tours, the hover hints and the Quick Tips have their lines in `lang/help/` (read when the first one opens). The page of a shared file (`files/share.js`) works without the shell: it has its own small `tr` and `LANGS`, follows the visitor's browser and reads `lang/share/`. The version notes stay English. A text the server sends itself (Telegram, notifications) goes through `say('…')` (`src/web/hub/core/lib/say.php`) with a line in every file in `lib/lang/`, dates through `say_date()`; `tests/unit/notifications/say_test.php` fails until it is there. The logs and what an API answers stay English. A message the server makes from pieces goes through `trm()` where it is shown, and its pieces are listed in `PIECES` in that test.
- Do not claim something works unless you ran it and saw it work. Say what you did not test.
- Nothing overwrites anything else (`tests/repo/structure_test.py` checks): change a rule where it is instead of adding a later rule with the same selector; a page's style sheet styles a shared `ix-` part only inside the page's own elements; a screen every page shows (like "this page is private") is built once in `shell.js`; a PHP function name is used once.

## Checks before a pull request

```
npm ci --ignore-scripts
npm run lint && npm run types                                        # ESLint, and the type check of every page script
php tests/unit/run.php
python3 scripts/release/release.py --check
python3 tests/repo/run.py                                            # every check of the repository itself: secrets, dead code, nothing overwritten, workflows, versions...
pip install ruff==0.17.8 && ruff check                               # Python lint for tests/ and scripts/ (rules in ruff.toml)
pip install zizmor==1.33.1 && zizmor --offline --persona=auditor .github/
curl -fsSL -o phpstan.phar https://github.com/phpstan/phpstan/releases/download/2.4.1/phpstan.phar
echo "cffaef13a39181cf196706da6540a9a987430306716044860cb04677d5406690  phpstan.phar" | sha256sum -c -
php -d memory_limit=1G phpstan.phar analyse -c tests/repo/phpstan.neon --no-progress
python3 tests/repo/check_libraries.py
python3 scripts/app/build.py
python3 scripts/website/make-site.py --no-guide
python3 tests/server/update_test.py build/site-update-X.Y.Z.zip <previous release zip> <an older release zip>
python3 tests/server/update_attack_test.py build/site-update-X.Y.Z.zip
python3 tests/server/core_test.py build/site-update-X.Y.Z.zip
python3 tests/server/fuzz_test.py build/site-update-X.Y.Z.zip
python3 tests/run_browser.py build/site-update-X.Y.Z.zip             # every browser test, in groups, several at once (the one list: GROUPS in that file)
python3 tests/run_browser.py build/site-update-X.Y.Z.zip home tasks_more   # or only the groups and tests you name
python3 tests/server/files_test.py build/site-update-X.Y.Z.zip
python3 tests/browser/visual_compare.py build/site-update-X.Y.Z.zip <previous release zip> build/visual   # optional: a report of what changed on screen (CI no longer makes it)
sudo sh tests/server/apache_setup.sh build/site-update-X.Y.Z.zip && python3 tests/server/apache_test.py
sudo sh tests/server/nginx_setup.sh build/site-update-X.Y.Z.zip && python3 tests/server/apache_test.py http://127.0.0.1:8301   # the same checks on nginx
cp build/site-update-X.Y.Z.zip deploy/docker/site.zip && docker build -t homebase-hub:test deploy/docker && python3 tests/server/docker_test.py homebase-hub:test build/site-update-X.Y.Z.zip
sudo sh tests/server/yunohost_setup.sh build/site-update-X.Y.Z.zip && python3 tests/server/apache_test.py http://127.0.0.1:8302   # the same checks as YunoHost serves it
python3 tests/server/vps_test.py build/site-update-X.Y.Z.zip                                     # install.sh on fresh Debian 13 and Ubuntu 24.04, and the Proxmox script (Docker)
```

All of them must pass. `python3 scripts/ci/precheck.py` picks and runs the ones that cover what you changed (run it before every push); `python3 tests/run_all.py build/site-update-X.Y.Z.zip` runs everything with one summary table (`--quick`: no browser; `--apache` adds the Apache test).

What runs on GitHub (`.github/workflows/`; every test job starts with the shared setup in `.github/actions/setup`):

| Workflow | When | What |
|---|---|---|
| **CI** (`ci.yml`) | every push and pull request | quick checks, the build on every supported PHP, and the `pages` and `home` groups of browser tests in Chromium: under 5 minutes |
| **CI**, in full | every Monday, or by hand | also the other browser groups, the update and hostile-zip tests, Apache, nginx, Docker and the install scripts |
| **Code scanning** (`code-scanning.yml`) | every push and pull request, weekly | CodeQL and Semgrep; a finding of either fails the run and is named in it (`scripts/ci/ci_codeql.py` holds the few that were looked at and are safe, with the reason) |
| **Release** (`release.yml`) | a tag `vX.Y.Z` | waits for CI and Code scanning on that commit, then the zip, the notes, the website and the Docker image: about 3 minutes |
| **Website** (`pages.yml`) | a change to the website or the changelog, and each release | the website, the PDF guides and `latest.json` |
| **Weekly checks** (`scheduled.yml`) | every Monday; 15 November | known security problems and the next PHP; the yearly PHP checklist |
| **Monthly browser tests** (`browsers.yml`) | the 1st, or by hand | every group in WebKit and Firefox, and all Animated Designs |
| **Update Tools libraries** (`maintenance.yml`) | the 3rd, or by hand | a pull request with newer libraries for Tools |

Keep it light: the heavy work runs only on the calendar or by hand. A new browser test goes into one group in `tests/run_browser.py` (a check fails until it does), a new check of the repository is any `tests/repo/*_test.py` (picked up by itself). What the calendar runs find is reported by `scripts/ci/ci_issue.py`, one issue per check, which closes itself; those runs never hold back a push or a release. Test in Chromium only while you work: what WebKit and Firefox find is collected and fixed together, not before each release. To cover a risky change before a release, start Actions > CI > Run workflow on `main` and wait for it. Locally, run only the tests for the area you touched, side by side, and say which you skipped.

## Release checklist

**When:** about once a week. Everything collects on `dev` first (the app, the website, the README and these notes); `main` changes only for a release. Security fixes, and a bug that loses data or breaks the site, go out at once. So keep `dev` ready to release: finish and test a change before pushing it, and don't leave half of one there. The version is raised once, when the release is made (step 1), not with each change.

1. Pick the smallest step: raise only the last number (1.89.0 to 1.89.1), also for a redesigned page or a new feature. The middle or first number goes up only when the owner asks for it.
   On a clean working tree run `python3 scripts/release/release.py X.Y.Z`. It raises `HUB` in `src/web/hub/core/lib/boot.php` and every `?v=` of the old version in the pages, adds a `## X.Y.Z` section and a Version Map row to `src/web/hub/docs/CHANGELOG.md`, each with a `TODO` marker, and copies the file to the root `CHANGELOG.md`.
2. Replace the `TODO` markers (`###` headings and short bullet points in plain words; one line in the Version Map) and copy the file to the root `CHANGELOG.md` again. `python3 scripts/release/release.py --check` must pass; CI and the release workflow run it too.
3. If the minimum PHP changes, change `HUB_MIN_PHP` in `boot.php`; the build carries it into the zip.
4. Run every check above on the final build.
5. Commit on `dev`, push it, and open a pull request from `dev` into `main`. When its checks pass, use **Squash and merge** (GitHub signs that commit), then wait for CI on `main`. Merge nothing else until the release is out: it would move the tip of `main`.
6. Tag `vX.Y.Z` (the same number as `HUB`) and push the tag. The release workflow builds the zip, publishes the release with only that version's changelog section, and updates the website, the PDF guides and `latest.json`. No command line? On github.com open Releases, **Draft a new release**, type the tag `vX.Y.Z` under *Choose a tag* (create it on publish) and set the target to the commit CI passed on (the tip of `main` if nothing was pushed after it). The release workflow refuses a commit whose CI failed or has not finished. The workflow then adds the zip and notes to that release.
7. Check the release page and the website.

The zip is always named `site-update-X.Y.Z.zip` (dots, not underscores) and always contains the full `CHANGELOG.md`.
