# Keeping Homebase Hub Alive

This guide is for the owner, or whoever takes over: a person, or any AI tool. You don't need to be a programmer to keep the project current. GitHub does most of the work and asks for a few clicks.

For changing the code itself, read `AGENTS.md`.

## What runs by itself

| When | What | What you see |
|---|---|---|
| Every push and pull request | **CI**: lint, unit tests, the checks of the repository (secrets, dead code, versions), the build on every supported PHP, and the main browser tests in Chromium. Under 5 minutes. **Code scanning** looks for security problems in the code. | A green tick or a red cross on the commit. The run's summary page says what ran, and names each test that failed. |
| Every Monday | **CI**, in full: also every other browser test, the updater, hostile update files, Apache, nginx, the Docker image and the install scripts. | A red run in the Actions tab, only when something is wrong. |
| Every Monday | **Weekly checks**: (1) asks whether any library has a known security problem; (2) tries the next PHP version, still in development, so a break shows up months before hosts offer it. Both run on GitHub's newest system on purpose, so a problem with it shows here before CI meets it. | An issue labelled `security` or `php`, only when something is wrong. |
| The 1st of every month | **Monthly browser tests**: the same browser tests in WebKit (every iPhone browser uses it) and in Firefox, and all the Animated Designs. | An issue labelled `browsers`, only when something is wrong. |
| The 3rd of every month | **Update Tools libraries**: updates the libraries inside Tools (within their major version), rebuilds Tools, raises the version by one, writes the changelog, and opens a pull request. | A pull request "Update Tools libraries: X.Y.Z", or nothing when all is current. |
| Monthly | **Dependabot** proposes updates for GitHub's own build steps, the build tools, the test tools, the Docker images (PHP and Caddy) (one pull request per kind, versions at least 7 days old), and new major versions of Tools' libraries. Security fixes come at once. | Pull requests from Dependabot. |
| 15 November | **Weekly checks** (PHP reminder): update the PHP support dates. | An issue "Check the PHP support dates". |
| Daily, on each site (if switched on) | **Settings › Updates** checks GitHub for a new version. | "A new version is ready" in Settings. |

## The monthly routine (about 5 minutes)

1. Open the repository on github.com and go to **Pull requests**.
2. Open **Update Tools libraries: X.Y.Z**. Wait until the **CI** run is green (about 5 minutes after it opened). Checks marked *action_required* can be ignored: GitHub holds the checks of a pull request that Actions opened, and the workflow starts its own CI run instead.
3. Press **Merge pull request**, then **Confirm merge**. **Always merge before step 4:** the new version is only on `main` once merged, and a tag made earlier is refused ("The tag ... does not match the version in the code"; nothing is published). If that happened: delete that release and its tag on github.com, merge, and publish again.
4. Go to **Releases › Draft a new release**. Under *Choose a tag* type `vX.Y.Z` (the same number), choose *Create new tag on publish*, target `main`, and press **Publish release**.
5. GitHub builds the update file and adds it to the release by itself (a few minutes), then the Docker image (about 5 minutes more: PCs and ARM boards are built side by side, each on its own kind of machine).
6. On each of your sites: **Settings › Updates › Check Now**, then follow the buttons. The site downloads and checks the file, asks for your website password, and takes a snapshot first; **Go Back** undoes it.

When there is no maintenance pull request, everything was already current. Nothing to do.

**Once, after the first release with Docker (1.73.0):** GitHub makes a new image private. On github.com open your profile › **Packages › homebase-hub › Package settings**, and under *Danger Zone* choose **Change visibility › Public**. Without this nobody else can download the image.

**A Dependabot pull request for `ogl`, `three` or `vgpu` fails the designs check** (the Home Animated Designs are built into the site from those): close it and run `python3 scripts/app/build-designs.py` yourself (or ask for it), then commit the rebuilt `src/web/home/designs/`.

**Dependabot pull requests:** open each one. When its checks are green, press **Merge**. They change only the build and test tools, never your sites.

## When something fails

The calendar checks open one issue each. It names the tests that failed, and it closes by itself when the check passes again. They never hold back a release.

- **A maintenance or Dependabot pull request has a red check:** do not merge it. Leave a comment if you like, then close it. Next month tries again with newer versions, which often fixes it. If it keeps failing, it needs a person or an AI: give them this file, `AGENTS.md` and the link to the failed check.
- **An issue "Update Tools libraries failed":** nothing reached `main`, and your sites are safe. Run it again later: **Actions › Update Tools libraries › Run workflow**. (The other calendar checks are under **Actions › Weekly checks** and **Monthly browser tests**, each with **Run workflow**, where you choose which one.) If it fails again, hand it over as above.
- **…and the failed run says "GitHub Actions is not permitted to create or approve pull requests":** the update worked, but GitHub would not let it open the pull request. Turn it on once: **Settings › Actions › General › Workflow permissions**, tick **Allow GitHub Actions to create and approve pull requests**, **Save**. Then **Run workflow** again and close the issue.
- **CI's "web servers" job failed in the install-script step:** usually Ubuntu's or Debian's package servers were slow. Re-run it; if it fails twice, hand it over.
- **The release's job "build the Docker image (amd64 or arm64)" or "publish the Docker image" failed:** the release and its zip are fine, and web hosts update as usual. Open the failed run and press **Re-run failed jobs**. If it fails again, hand it over.
- **An issue labelled `security`:** a library has a known problem. If the monthly maintenance doesn't fix it within a month (or it's urgent), hand it over.
- **An issue labelled `php`:** the next PHP version breaks something. You have months: hosts offer a new PHP about a year after it appears. Hand it over before your host switches.
- **A site misbehaves after an update:** **Settings › Updates › Go Back** puts the previous version back.

## The app stores (Unraid, CasaOS, Umbrel, YunoHost)

The ready files are in `deploy/`, and people can use them from there. A listing in each store's own catalogue is a pull request or form to that project, which only you can send, and which they review. After a release, `python3 scripts/release/make-stores.py` makes the folders the stores ask for in `build/stores`:

- **Unraid:** make a public repository named `unraid-templates` with the content of `build/stores/unraid`, then fill in the form at ca.unraid.net/submit/new.
- **CasaOS:** a pull request to github.com/IceWhaleTech/CasaOS-AppStore that adds `build/stores/casaos/Apps/HomebaseHub`.
- **Umbrel:** a pull request to github.com/getumbrel/umbrel-apps that adds `build/stores/umbrel/homebase-hub` (the image is pinned by its digest).
- **YunoHost:** suggest the app at apps.yunohost.org/wishlist/add. Their catalogue wants a `homebasehub_ynh` repository of its own that someone looks after; `deploy/yunohost` is the start of it.

Each store then updates on its own schedule; the site itself always updates in Settings, Updates.

### Where each one stands

Change a line here and in the README's App Stores table when something moves: submitted, a question from the reviewer, listed.

| Where | Status | Link |
|---|---|---|
| CasaOS / ZimaOS | In review, sent 24 December 2026 (1.89.13) | https://github.com/IceWhaleTech/CasaOS-AppStore/pull/1252 |
| Unraid | Listed since 24 December 2026; the files are in github.com/Jackpison/unraid-templates | https://ca.unraid.net/apps/homebase-hub-14n8nfn1whou47 |
| Umbrel | Folder ready, not submitted | |
| YunoHost | Not suggested yet | https://apps.yunohost.org/wishlist |
| selfh.st (app directory) | Not submitted | https://selfh.st/submit |
| AlternativeTo | Not submitted | https://alternativeto.net |
| awesome-selfhosted | From 22 February 2027 (needs a first release older than 4 months) | https://github.com/awesome-selfhosted/awesome-selfhosted-data |

## Things only a person can decide

The maintenance pull request lists them under "Waiting for a person to decide":

- **A new major version of a library** (for example pdf.js 6 → 7). It can change how the library works, so someone must try it and run all the tests. Follow `AGENTS.md`: change `tools-src/package.json`, run `python3 scripts/app/build-tools.py --install`, run every check, commit.
- **PDF writer:** since 1.60 Tools uses `@cantoo/pdf-lib`, the maintained copy of pdf-lib (the original is no longer updated). The monthly maintenance updates it like the other libraries.
- **PHP versions:** when a PHP version stops getting security fixes (the dates are in `hub_php_eol()` in `src/web/hub/core/lib/boot.php`), raise `HUB_MIN_PHP` and the CI versions together.

## Handing the project over

Give the new person or AI:

1. this file;
2. `AGENTS.md` (the rules for changing the code, and every check to run);
3. the newest `Project-Handoff vN.md`, if you keep one (it holds the history and the plans).

They need nothing else. Everything is in the repository: the site in `src/`, Tools' source in `tools-src/`, the website in `website/`, the tests in `tests/`, and the scripts in `scripts/`.
