# Tests

These run on your own computer. Nothing here is part of the update zip.

**The browser tests** have one list, in groups: `tests/run_browser.py` (CI, the monthly runs, `run_all.py` and `precheck.py` all read it). `python3 tests/run_browser.py ZIP` runs all, `... ZIP home files_test` the groups or tests you name, several at once.

**All at once:** `python3 tests/run_all.py build/site-update-X.Y.Z.zip` runs every check below in order and prints one table (check, result, passed, seconds). `--quick` runs only lint, unit, repo and server checks (about 2 minutes); `--browser firefox|webkit` runs the browser tests in another engine (CI runs Chromium only; WebKit and Firefox run on the 1st of the month, `browsers.yml`); `--apache` adds the Apache test (needs sudo); `--prev` and `--old` give the update test its zips (otherwise they are downloaded and checked against their `.sha256`).

| Folder | What is in it |
|---|---|
| `unit/` | PHP unit tests (`php tests/unit/run.php`), in a folder per subject: `security/`, `updates/`, `backup/`, `notifications/`, `pages/`, `site/` |
| `browser/` | Tests in a real browser: `updates_test` (1.86.17: Settings > Updates against a stand-in for GitHub: Check Now, Release Notes, Download and Check, Apply with the website password, Go Back, and Choose a Zip; port 8991, stand-in 8124), `offline_test` (1.72.0: instant pages, Offline Reading), `search_test` (1.72.0: the search everywhere, screen-reader wiring, the [ and ] keys), `tasks_more_test` (1.72.0: more repeats, calendars you follow, the new Home widgets), `importer_test` (1.72.0: the Import Center), `pages_test` (every page, Cards, Tasks and the windows; port 8195), `home_test` (everything about Home; port 8196), `nav_test`, `settings_test`, `settings_ui_test` (Settings windows, Hide From Visitors, Backup tabs, Export Bookmarks, calendar link, shortcuts), `polish_test` (1.65.0: switches, theme switch, tooltips, button hover, Hold to Delete, swipe in Tasks, count-up, Presets and Surprise Me), `windows_test` (1.64.1: every window checked against the shared rules, one screenshot each with `HUB_SHEET=dir`), `settings_look_test` (the look of the Settings windows and page, the Files grid, nothing wider than a phone), `tools_test`, `import_test`, `a11y_test`, `app_test`, `website_test`, and for 1.61.0 `encrypt_test`, `files_test`, `lock_test`, `tabs_lock_test`, `tabs_kit_test` (1.63.0: the tabs of Links and Info: drag, the Edit Tab window, tab icons), `passkey_test` and `share_test` (Chromium only), `speed_test` (a slowed phone, Chromium only) |
| `server/` | Tests of the server side: `update_test`, `update_attack_test`, `core_test`, `fuzz_test`, `files_test`, Apache (`apache_setup.sh`, `apache_test.py`), nginx (`nginx_setup.sh`), YunoHost's nginx (`yunohost_setup.sh`), Docker (`docker_test.py`) and the install scripts (`vps_test.py`) |
| `repo/` | Checks of the repository itself: `tscheck_test` (the JavaScript type check: `tsconfig.json` is strict for Files and Import, and so are `.cards`, `.tasks` and `.info`; `tsconfig.links.json` and `.home` check more loosely; one config each because page scripts share one global scope), `build_test`, `release_test`, `check_libraries`, `workflows_test`, `ci_status_test`, `ci_changes_test`, `releases_test`, and more: `python3 tests/repo/run.py` runs every one, side by side |
| `fixtures/` | Files the tests open: PDFs, pictures, a HEIC photo, the favicon stand-in, bookmark exports |
| `lib/` | Shared helpers: `helpers.py` (sites, logins, paths), `releases.py` (the previous release and its zip), `annotate.py` (CI annotations), `page_site.py` (the site and the browser `pages_test` and `home_test` share), `run_parallel.py` (runs several tests at once, as CI does), `ci_build.sh` (CI: the zip and the browser, side by side), `prepend.php` (test-only shortcuts), `seed_demo.php` (demo data), `phpstan-bootstrap.php` |

`requirements.txt` stays here (Dependabot and the pip cache look for it in `tests/`).

## Unit tests (PHP, no browser)

`php tests/unit/run.php` runs every `tests/unit/<subject>/*_test.php` on its own fresh copy of `src/`. Telegram is replaced by `telegram_stub.php`, a local stand-in, through `NT_TEST_API`, which only the tests define. It takes a few seconds and needs only PHP 8.3 with openssl and curl.

- `snooze_test.php`: the Snooze buttons, `/snooze`, the daily digest and the Due Now card.
- `telegram_test.php`: login alerts (off, on, paused logins, a restore), the bot's commands (`/help`, `/add`, `/today`, `/week`, `/done`, `/status`, `/backup`, a message from another chat), the backup file it sends, token checks and device names, and that a task or site name with `<` or `&` can never break a message (Telegram refuses stray HTML).
- `links_visits_test.php`: Links' visit counts: once per browser per link every 30 minutes, only real links, never encrypted tabs or (for visitors) private ones; counts follow a moved link and reset on a new address; backups carry them.
- `home_pick_test.php`: Home's backgrounds (no repeats; the tags match `app.js`), the removed Welcome Text, the Starter theme and your own themes.
- `nav_settings_test.php`: the bar style is top, side or dock; a new site takes the setup browser's time zone and Follow Device, while existing sites keep theirs.
- `logic_test.php`: `/add` parsing, money, repeat dates, completing tasks, the Favicon helpers, the PHP support notice, safe names in an update zip, backup encryption, and a check that no PHP file defines a test shortcut.

- `changelog_latest_test.php`: Settings > Overview's "What's New" gets only the newest version's notes, not the whole changelog.
- `editbar_test.php`: the edit bar's look per page (Settings of each page > Edit Bar), kept in the site settings as editBar.
- `fetch_test.php`: the one fetcher for other websites (`hub_fetch`, core/boot.php) that Home's pictures and Links' icons and titles use.
- `firstrun_test.php`: a page with nothing on it says what to do and offers the first step (Links, Cards, Files; Tasks already did).
- `home_private_test.php`: Home's "Hide From Visitors" switch: saved (default off), a visitor's page is only a log-in screen, and a visitor can start no photo download.
- `home_widgets_test.php`: the widget settings, the Scratch Pad, Home's links moving to Links once, and the two Tasks actions Home uses.
- `info_restore_test.php`: Info Undo (1.62.0): a deleted box or tab comes back with its text (`restore` in `save_boxes` and `save_tabs`); locked text only into an encrypted tab.
- `layout_test.php`: the layout of 1.50 and later (web/hub/core, web/hub/media, web/hub/docs) and the one before (web/core-data, web/docs).
- `links_keep_test.php`: Links keeps an earlier version before a save every 10 minutes, and always when the save asks for it (Import Bookmarks).
- `manifest_test.php`: install on a phone: the site's own path, the owner's logo as an app icon, and the web app manifest.
- `presets_test.php`: Tools' saved presets (lib/presets.php): kept on the server, checked, size-limited, and part of the site backup.
- `strict_test.php`: every PHP file of the site runs in strict mode (`declare(strict_types=1)` before anything else).
- `tasks_calendar_test.php`: the Tasks calendar link: off until turned on, one secret key (a new key ends the old one), a valid iCalendar feed.
- `unify_test.php`: code that used to exist in several copies now lives once; these checks stop a copy from coming back.
- `updater_test.php`: the updater's upload and staging rules (lib/update.php): strict piece numbers, a refused zip clears an older checked one.
- `vault_test.php`: the site key (lib/vault.php): the wrapped key that locks Files, Cards and Tools presets; the server only holds it wrapped.
- `versions_test.php`: earlier versions: a new copy never overwrites one made in the same second (`hub_version_path`).

Add a new `*_test.php` next to them. `lib.php` gives you `t('what should happen', $ok)`.

## Visual changes

`python3 tests/browser/visual_compare.py build/site-update-X.Y.Z.zip previous.zip OUTDIR` installs both zips with the same demo data, photographs ten views (Home, Links, Info, Cards, Tasks, Tools, Settings, Look, and Cards and Links on a phone) in Chromium, and writes `OUTDIR/<view>-before.png`, `-after.png`, `-diff.png` (changed pixels in red) and `summary.md` (how much of each view changed). It is a report, not a test: it fails only when a view cannot be shown or is not logged in. CI no longer runs it; run it by hand before a release if you want to look at what changed.

## Static analysis

`tests/repo/phpstan.neon` (level 5, raised from 3 in 1.61.0; level 6 asks for the type of every array and is not worth it yet) is run by CI with a pinned PHPStan, and CI checks the download's SHA-256 before it runs it. See AGENTS.md for the command. To raise the PHPStan version, change the version and the checksum in both `.github/workflows/ci.yml` and `AGENTS.md` (get the new checksum with `sha256sum phpstan.phar`). The checksum is pinned when you first download a version, so it guards against the file changing later, not against a bad first download. `tests/lib/phpstan-bootstrap.php` only tells it the folder constants that `boot.php` defines at run time.

## Python packages

`pip install -r tests/requirements.txt`, then `python3 -m playwright install chromium`. Every package is pinned to the version the tests pass with; Dependabot proposes the bumps each week (for these, the npm build tools and the GitHub Actions).

The libraries bundled inside the site (pdf.js, JSZip, libheif, ONNX Runtime Web, jsPDF, pdf-lib, React in Tools) are copied files, not npm packages, so Dependabot does not see them. `check_libraries.py` and the weekly security check (`.github/workflows/scheduled.yml`, job `security`, which runs `check_libraries.py --audit` and `npm audit` every Monday and opens an issue labelled `security` on a failure) cover them.

## Release script and lint

- `python3 scripts/release/release.py --check`: `HUB`, every `?v=` on the pages, the newest changelog heading, the top Version Map row and the root `CHANGELOG.md` agree, no `TODO` marker is left, `src/site-data` does not exist, and the Tools fingerprint is current.
- `zizmor --offline --persona=auditor .github/` (zizmor 1.33.1 from pip): Trail of Bits' checker for workflow files, at its strictest setting. Fix what it finds; never silence it. actionlint (1.7.12, in CI's build job) finds mistakes in the same files; it only leaves out one message about GitHub's `$/` syntax, which it does not know yet.
- `python3 tests/repo/secrets_test.py`: no token, key or private key in any file git tracks or in the last 50 commit messages (GitHub, Slack, AWS, Google, Anthropic and OpenAI keys, Telegram bot tokens), and the check's own patterns catch a made-up sample of each, in a file and in a commit message. CI runs it with the workflow checks.
- `python3 tests/repo/dead_code_test.py`: nothing in `src/` that nothing uses: a PHP function or constant, a top-level JavaScript function, or a CSS class that no page or script names (a class a script builds from pieces is listed in the test). It also checks that every picture in `website/img` is shown somewhere and that every picture README.md and the guide show exists. It proves its own rules on made-up samples.
- `python3 tests/repo/maintain_test.py`, `presets_test.py` and `tools_list_test.py`: the monthly Tools update (`scripts/ci/maintain.py`), the starter presets of Tools, and Tools' one list (`tools.json`: a file, a section, an icon and a check for every tool, and no document naming a removed tool).
- `python3 tests/server/info_restore_test.py`: Info Undo through the real endpoint: a box and a tab come back in place with their text, a locked tab needs the site key, a stale page, a full tab and a visitor are refused (port 8780).
- `python3 tests/repo/parallel_test.py`: `tests/lib/run_parallel.py`, which CI uses to run several browser tests at the same time (they overlap, output keeps its order, a failure or crash gives exit code 1 and an annotation); with `--retry 1` (CI) a failed test runs once more, alone, and passing then it shows as a "flaky" warning, never hidden; a second failure stays red).
- `python3 tests/repo/helpers_test.py`: what counts as a page error. `page_errors()` in `tests/lib/helpers.py` leaves out only two browser notices (a request to the test site cut off by a page change, and WebKit's ResizeObserver notice); every browser test uses it.
- `python3 tests/repo/designs_test.py [zip]`: the Home Animated Designs: built from their sources, the React Bits banner on every file, no fetch or eval, size limits (computers-only above 120 KB), and the zip carries the built files but not the sources. `tests/browser/designs_test.py` (Chromium): a design is drawn on a new site, each one draws, Preview does not save, Save keeps your choices, a phone never fetches the computers-only ones, Reduce Motion keeps to the designs that can stand still. The full CI runs the quick version (4 designs drawn, alone); `--full` (all 15 drawn, longer loops) runs on the 1st of each month in `browsers.yml` (Actions > Monthly browser tests > Run workflow > designs). Unit: `tests/unit/pages/home_designs_test.php`.
- `python3 tests/repo/deploy_test.py`: the server files in `deploy/` keep up with the site: every security policy in the `.htaccess` files is in the nginx file, base images are pinned by digest, and Caddy is the only trusted proxy in `compose.caddy.yaml`; the install scripts check the SHA-256 before they install anything; the Unraid, CasaOS, Umbrel and YunoHost files point at the right image, version and folders; the YunoHost nginx files are up to date (shellcheck runs on the scripts when it is installed).
- `python3 tests/repo/fixed_waits_test.py`: fixed pauses (`wait_for_timeout`, `time.sleep`) in the browser tests can only go down, per file. Wait for the thing itself (`wait_js`, `until`, `settle`). `wait_js` also waits until a page no longer shows its last copy (instant pages, `fresh=False` to test that state).
- `python3 tests/repo/ci_changes_test.py`: which changes count as docs only (`scripts/ci/ci_changes.py`): then the browser tests skip and the `ci-ok` job still passes; any doubt runs them. Also which groups run on a push (`pages`, `home`, and `tools` when the website changed) and on a full run (all).
- `python3 tests/repo/browser_groups_test.py`: every browser test is in exactly one group, and no two share a port.
- `python3 tests/repo/ci_issue_test.py`: how the calendar runs report (`scripts/ci/ci_issue.py`): one issue per check, opened, commented on and closed, against a stand-in for GitHub.
- `python3 tests/repo/ci_status_test.py`: the release waits for CI and Code scanning on the tagged commit (`scripts/ci/ci_status.py`, up to 15 minutes; the newest run of each) and refuses to build unless every job passed; this tests that decision with made-up runs. The monthly and weekly checks never count.
- `python3 tests/repo/releases_test.py`: `tests/lib/releases.py` picks the previous release (the newest one older than the build, compared as numbers); CI uses `python3 tests/lib/releases.py previous` and `download TAG DIR` (checked against the release's `.sha256`).
- `python3 tests/repo/workflows_test.py`: the workflow files keep their safety settings: every outside Action pinned to a full commit SHA, `persist-credentials: false` on every checkout, a time limit on every job, `npm ci --ignore-scripts` everywhere (also in `build-tools.py`), CI checks the committed Tools against a fresh build, the release checks CI before it builds, `ci-ok` needs every other job, every test job uses the one shared setup, only one job per calendar workflow may write issues, and every script a workflow names exists.
- `python3 tests/repo/release_test.py`: tests `release.py` itself on a temporary copy of the repo (a bump, then each thing broken in turn must fail the check). Needs git.
- `npx eslint src tools-src`: `no-undef`, `no-redeclare`, `no-dupe-keys`, `no-unreachable` and `no-const-assign` on the readable scripts in `src/web` and the Tools source in `tools-src/` (not the built Tools files, not `vendor/`). `eslint.config.js` lists each page's real globals and says why.

## Update tests

`update_test.py` installs real zips into temporary folders, runs each site with PHP's built-in server, and checks updating from GitHub and by upload against a local stand-in for GitHub. It covers the full update, a wrong checksum, a wrong size, damaged and cut-off downloads, a wrong version, a broken `latest.json`, the API fallback (asked at most once a day), redirects to other hosts, the security token, the daily check switch, upgrading from the previous release, the notes preview, and Go Back.

```
npm ci --ignore-scripts
python3 scripts/app/build.py                        # CURRENT
python3 tests/server/update_test.py build/site-update-1.40.0.zip site-update-1.39.0.zip site-update-1.37.0.zip
```

The three zips are: the one just built, the latest published release, and any older release. The script makes the "next" version itself (the current zip with its patch number raised).

It needs PHP 8.3 or newer with curl, zip and mbstring, and free ports from 8123. Every check prints PASS or FAIL, then a total.

PHP's built-in server ignores `.htaccess`, so the browser blocks on `site-data`, `web/hub/docs` and `lib` are not tested here.

`prepend.php` is loaded only by these tests (`php -d auto_prepend_file=...`). It points the site at the stand-in. The site itself never defines those constants.

## CI annotations

`annotate.py` passes a test's output through and turns each FAIL line (and a crash's last line) into a GitHub annotation, so failures show on the run page without opening the log.

## Shared helper

`helpers.py` holds what the tests that run a real site share: `Site(zip, port)` installs a zip into `/tmp/site<port>`, starts PHP's built-in server, sets the site up and logs in; `site.get()` and `site.post()` call the API as that browser (cookies, User-Agent, security token); `site.client('other/1.0')` is a second browser on the same site; `site.chunks()` uploads a zip in pieces; `mutate_zip()` makes a copy of a release with another version or PHP minimum; `Checks()` prints PASS or FAIL and the total. It also has `--browser` handling for the browser tests.

## Core features

`python3 tests/server/core_test.py build/site-update-X.Y.Z.zip` (no browser, about a minute, ports 8700 to 8760):

- **Backup and restore:** with demo data, a full backup, a change, a restore (whole and one part), a one-tab backup merged back, Earlier Versions undoing a restore, and a file that is not a backup refused. An encrypted backup opens with the right passphrase (the same PBKDF2 and AES-GCM steps the browser uses) and not with a wrong one. A backup never holds the password, its hash, the two-step secret, recovery codes, the passphrase or the backup key.
- **Two-step login:** turned on with a code computed in the test (RFC 6238), then the password alone is not enough, a wrong code and a reused code are refused, a recovery code works once, New Recovery Codes replaces the old ones, a trusted browser skips the code but never the password, and Log Out Other Devices, one device from the Devices list, and a password change each end the other sessions.
- **Start Over:** needs ERASE and the password; afterwards pages, media, settings, Telegram, the watch list and the passphrase are gone, and the password and two-step login remain.
- **Login lockout:** five wrong passwords pause logins for 15 minutes, then 30, never more than a day. The test moves the clock by editing the rate-limit file in its own copy instead of waiting. The limit is per address: another browser at the same address shares the pause, a second address (127.0.0.2) does not. A right password clears the count for that address.
- **Security token:** every action in `api.php` that changes something (found by reading the file) refuses a request without the token, with a wrong one, and from a visitor who is not logged in.

## Hostile update zips

`python3 tests/server/update_attack_test.py build/site-update-X.Y.Z.zip` (about a minute, ports 8800 to 8810, a few hundred MB in `/tmp`). Each zip goes through the real upload and check and must be refused with a sentence (never a PHP error, a blank page or a 500), and afterwards the version, `files_scan`, `site-data` and the code are unchanged and nothing was written outside the site. Cases: `../` and `..\` paths, absolute paths and drive letters, a null byte, names over 200 characters, 120 folders deep, duplicates and names that differ only in case, non-ASCII names, symlinks, files outside `web/` and `index.php`, `site-data`, `config.php`, the pictures folder, PHP files in the wrong place, a fingerprint that does not match, files missing from or extra to the list, a list naming a path outside the site, a missing or broken `manifest.json`, a PHP syntax error, no updater, a version mismatch, an older version, `minPhp` 99.0, a declared size of 2 GB, a zip bomb (60 MB of zeros declared as 1 KB), 474 MB unpacked, an upload over 128 MB, files that are not zips, the zip cut at 50 places and 200 random bit flips (fixed seed), and the chunk upload abused (bad id, n or i, out of order, twice, no token, a second upload while one is staged).

Two cases are by design, not refusals: the **same version** is accepted as a repair of the installed files (the screen says so), and a **bit flip in a field no file depends on** (a date or an attribute) can still give a valid zip; the test then checks that every file matched its fingerprint. Many cases use a smaller but valid update (the release without the Tools files) so that 250 uploads take seconds, not minutes.

## Hostile input

`python3 tests/server/fuzz_test.py build/site-update-X.Y.Z.zip` (no browser, about a minute, port 8790): every action of every `api.php` (found by reading the files) gets about 40 odd requests, as a visitor and as the owner: wrong types, a 100 KB name, broken JSON, deep nesting, addresses that point inside the server. None may answer 5xx (except a plain refusal that says `ok:false`), print a PHP message, or let a visitor change anything. Then 40 tasks are added at the same moment (every one must be saved and the save counter must match) and 30 settings are saved at once (no data file may be damaged). `tests/browser/inert_test.py` (Chromium, port 8791) saves script-like text (`<img onerror>`, `javascript:` addresses, a closing `</script>`) in a task, a bookmark, an Info note and the site name, opens every page that shows them and checks that nothing runs, no link is live and the security policy refuses nothing.

## Import Bookmarks

`python3 tests/browser/import_test.py build/site-update-X.Y.Z.zip [--browser ...]` (port 8850) runs Links > Import Bookmarks in a real browser with the exports in `tests/bookmarks/` (Chrome, Firefox with its folder descriptions, Safari without an outer list, 12 levels deep, duplicates, a hostile file, an empty file, a web page that is not bookmarks) plus a PNG, 5,001 links, a file over 5 MB and 3,000 links made by the test. It checks the preview numbers, the result message, exactly what Links saved, a private new tab, an existing tab (its links kept, nothing added twice), that encrypted tabs are never offered, the six-tab limit, that nothing from the hostile file ran or became markup, undo through Earlier Versions, that the importer loads only when first used, and axe on the open dialog.

## Tools

`python3 tests/browser/tools_test.py build/site-update-X.Y.Z.zip [build/tools-new] [--browser chromium|firefox|webkit]` (port 8960; needs PHP, Playwright, axe-core, Pillow, pypdf and cryptography). It installs a site and drives every one of the 36 tools with real files: the app (search, favourites and recent tools carried over from the old Tools, Organise, Settings, light and dark), conversions checked by opening the output (HEIC and TIFF in, AVIF out, a photo under a target size, exact resize and crop sizes, round PNGs, 300 dpi ID photos and print sheets), background removal on the device, GPS read from a photo and removed, a 21-layout collage and its PDF, and the PDF tools checked with pypdf (merge, split, organize, AES-256 protect and unlock, stamps, signatures, annotations, the text layer, and OCR of a rendered image), plus axe on 26 pages in dark and light. Give `build/tools-new` (from `python3 scripts/app/build-tools.py`) to test a build before installing it.

## Settings and Home

`python3 tests/browser/settings_test.py build/site-update-X.Y.Z.zip [--browser ...]` (port 8970): Telegram > Backups > Send Backup Now waits as long as the server may take (4 minutes) and is never left stuck on "Sending..." when no answer comes; Settings > System > Updates links to the project on GitHub; Home accepts uploads of up to 128 MB; the first request after an update removes the old Tools `config.json`; and the simpler Settings: the menu in its groups Web Setting, Data Setting and System Setting, Appearance with Look, Presets and Colors (all 166 presets still there), the 1.48 address `#system` still working, a font chosen in Look surviving a save made after changing the accent, the Security cards keeping their icons inside, and a site search without field checkboxes.

`python3 tests/browser/nav_test.py build/site-update-X.Y.Z.zip [--browser ...] [--shots DIR]` (port 8231): the bar in all three styles (Top Bar, Sidebar, Bottom Dock) at 1280 and 390 pixels: the pages listed and the current one marked, no sideways scroll, Backup and the gear (Settings) in every style, the Top Bar sliding away on scroll down and back on scroll up or `/`, the phone panel and sheet opening and closing with Escape, the dock never covering the end of a page, the red Backup icon, and no movement with reduced motion. `--shots DIR` also saves screenshots of each style, including Home, Tools and Settings.

## Website

`python3 tests/browser/website_test.py build/site [--browser chromium|firefox|webkit]` (after `python3 scripts/website/make-site.py --no-guide`; needs Playwright and axe-core). It checks the built site and then drives it in a real browser:

- **Files:** every link, image, script and style on every page exists; every `#anchor` exists; the sitemap lists real pages; the old `install.html` addresses still forward; every link from the README to the website works (pages and anchors such as `#p-links`); the tools on the website are exactly the tools in the Tools bundle (`website/data/tools.json` against `src/web/tools/assets/index-ToolsAll.js`, so a new tool fails this test until the list is updated).
- **Policy:** no inline style or script, no event-handler attributes, nothing from other sites (the pages carry a policy that allows none), and no console error or policy violation on any page at 1280 and 390 pixels.
- **Basics:** a title, a 50 to 200 character description, one h1 and a canonical address on each page; alt text on every image.
- **Behaviour:** light and dark follow the device (`color_scheme`), the toggle overrides and is remembered; the tour tabs work by mouse, by arrow keys, by `/#p-info` links, and with scripts off all six panels show; the look picker re-colours the buttons and is remembered across pages; the example Telegram chat; the tool finder (search, category chips, no match); the question search; the phone menu and the phone steps.
- **Layout and accessibility:** no sideways scrolling at 390 or 1280 pixels; axe (WCAG 2.1 A and AA) on every page in dark and in light.

Colours are CSS `light-dark()` values, so one set follows the device; `theme.js` only sets `data-theme` when the visitor has used the toggle. Axe cannot judge text over the soft glows behind the heroes: look at screenshots when you change those.

## Install on a phone

`python3 tests/browser/app_test.py build/site-update-X.Y.Z.zip` (Chromium, ports 8890-8891): the manifest is valid JSON served as `application/manifest+json`, GET only and public; `start_url` (Home) is inside `scope` (the site root); every icon exists as a PNG of the stated size; the name and shortcuts follow a changed site name and the bar's names, order and hidden pages; all of this also from a sub-folder install (`/hub/`); every page has the manifest, theme colour and iPhone tags and they resolve; Chromium's `Page.getInstallabilityErrors` and `Page.getAppManifest` report nothing for the top, Home and the sub-folder Home; no service worker exists apart from Tools' own; the Settings card shows its steps, hides Install until the browser offers it, then opens the browser's prompt once. Chromium needs no service worker to install the site, so none was added. The Apache test (A7) checks the manifest and its icons with the real `.htaccess` files.

## Library check

`python3 tests/repo/check_libraries.py` checks that the two known problems in bundled libraries (pdf.js in Tools and SheetJS in Cards) cannot be reached: every place that opens a PDF sets `isEvalSupported:false`, and no code reads Excel files. With `--audit` it also asks npm for advisories on the exact versions and fails on any new one. CI runs the offline part on every push.

## Browser tests

Need Playwright with Chromium (`pip install -r tests/requirements.txt`, then `python3 -m playwright install chromium`). The tests take `--browser chromium|firefox|webkit` (default Chromium; install the engine first with `python3 -m playwright install firefox webkit`), except the ones listed under CHROMIUM in `tests/run_browser.py`: they need what only Chromium has (offline and service worker controls, a made-up passkey device, Chrome's own measurements).

Checks skipped in an engine: none. A check that cannot work in an engine is skipped by name, with the reason written here.

One difference in how the test runs: `pages_test.py` and `home_test.py` add each page's `.htaccess` security policy (the header Apache sends) by fetching the page itself and handing it to the browser. WebKit then fails every request that page makes (the browser stays logged out), so in WebKit the pages keep only their own `<meta>` policy, and P4 checks against that. The full header policies are checked in Chromium, Firefox and the Apache job. P7 logs in without any of this, in every engine.

Refused content is found in every engine through the standard `securitypolicyviolation` event (`CSP_REPORTER` in `helpers.py`); each engine words its own console message differently.

- `python3 tests/browser/tools_test.py build/site-update-X.Y.Z.zip`: every tool opens without an error, and real PDFs and images go through the main tools (convert, compress, merge, text, resize, QR, and the PDF tools with page previews).
- `python3 tests/browser/pages_test.py build/site-update-X.Y.Z.zip`: every page and every Settings section loads with no error and no broken request, every page (Tools too) shows the site logo as its tab icon, Text Sizes opens from the Page Settings of Links, Info and Cards, and the Cards Excel export opens.
- `python3 tests/browser/a11y_test.py build/site-update-X.Y.Z.zip`: axe-core (WCAG 2.1 A and AA) on every app page in dark and light mode, and on Links' Import Bookmarks dialog and Settings > General.

The fixture files (`fixture-*.pdf`, `fixture-image.png`, `favicon-fixture.png`) are small test inputs made for these tests.

## On real Apache

The `.htaccess` files (security policies, private folders, caching, the page pre-loading header) only work on Apache, and PHP's test server ignores them.

```
sudo sh tests/server/apache_setup.sh build/site-update-X.Y.Z.zip   # installs Apache with PHP and serves the zip on port 8300
python3 tests/server/apache_test.py
```

It checks that every page answers with its policy and pre-loading header, private files and folders are refused, the rules file has its type, and in a browser nothing is refused and Tools loads its main file once.

`apache_setup.sh` uses `deploy/apache/homebase-hub.conf` as shipped.

## On nginx and in Docker (1.73.0)

nginx ignores `.htaccess`, so `deploy/nginx/homebase-hub.conf` repeats its rules; the Apache checks run against it unchanged:

```
sudo sh tests/server/nginx_setup.sh build/site-update-X.Y.Z.zip   # nginx with PHP-FPM on port 8301, the shipped file
python3 tests/server/apache_test.py http://127.0.0.1:8301
cp build/site-update-X.Y.Z.zip deploy/docker/site.zip && docker build -t homebase-hub:test deploy/docker
python3 tests/server/docker_test.py homebase-hub:test build/site-update-X.Y.Z.zip
```

`docker_test.py` checks the first start, the PHP extensions, setup, every Apache check inside the container, an update and Go Back inside it (its self-check must find the site although the outside port differs), a new container on the same volume, `HUB_TRUSTED_PROXY`, a volume with other files, and `compose.caddy.yaml` with HTTPS (`CADDY_IMAGE` replaces the Caddy image where Docker Hub cannot be reached). `tests/repo/deploy_test.py` checks that the nginx file still matches the `.htaccess` files and the Docker files keep their safety settings. Since 1.73.1 `docker_test.py` also runs the image on a plain folder of the host (as Unraid, CasaOS and Umbrel do) and starts `deploy/casaos/docker-compose.yml`.

## As YunoHost serves it, and the install scripts (1.73.1)

```
sudo sh tests/server/yunohost_setup.sh build/site-update-X.Y.Z.zip   # a separate nginx on port 8302 with YunoHost's own header lines
python3 tests/server/apache_test.py http://127.0.0.1:8302
python3 tests/server/vps_test.py build/site-update-X.Y.Z.zip          # needs Docker
```

YunoHost's server block replaces the security headers of every answer, so the package sets them back; the Apache checks prove each page still has its own. `vps_test.py` runs `deploy/vps/install.sh` in fresh Debian 13 and Ubuntu 24.04 containers: the refusals (wrong SHA-256, no domain, bad folder, a site already there), the install, every Apache check, setup, an update and Go Back. Then the Proxmox script runs with stand-in `pct`, `pveam` and `pvesh` commands that act inside a container, so its whole flow runs, including the download of the newest release from GitHub. Behind a proxy: `VPS_HOST_NETWORK=1`, `VPS_CA` and `VPS_PREP` (see the top of the file). Not tested: a real Proxmox host, a real YunoHost, Unraid, CasaOS or Umbrel themselves, and Let's Encrypt (the tests use `--lan`).

## Screenshots

`scripts/website/screenshots.py` installs a zip, adds invented demo data (`seed_demo.php`), and saves dark, light and phone screenshots with Playwright and Chromium. The website and the guide use these.
