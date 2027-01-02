#!/usr/bin/env python3
"""Checks the GitHub workflow files (.github/workflows/*.yml) keep their safety settings:
every outside Action is pinned to a full commit SHA, every checkout drops the token from git's settings,
every job has a time limit, and npm never runs install scripts. Plain text checks, no YAML library needed.
  python3 tests/repo/workflows_test.py"""
import glob, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FILES = sorted(glob.glob(os.path.join(ROOT, '.github', 'workflows', '*.yml')))
SETUP = os.path.join(ROOT, '.github', 'actions', 'setup', 'action.yml')   # the steps every test job starts with
OWN = '$/.github/actions/setup'                                           # ...as the workflows name it: from this repository, at the commit that runs
def read(*path): return open(os.path.join(ROOT, *path), encoding='utf-8').read()
def flow(name): return read('.github', 'workflows', name)
res = []
def check(name, ok, extra=''):
    res.append(bool(ok)); print(('PASS ' if ok else 'FAIL ') + name + ('' if ok or not extra else '  -> ' + str(extra)[:400]))

def jobs(text):
    """{job id: the job's lines} for the jobs: block (job ids are indented two spaces)."""
    out, cur, inside = {}, None, False
    for line in text.split('\n'):
        if re.match(r'^jobs:\s*$', line): inside = True; continue
        if inside and re.match(r'^\S', line): inside = False
        if not inside: continue
        m = re.match(r'^  ([A-Za-z0-9_-]+):\s*$', line)
        if m: cur = m.group(1); out[cur] = []
        elif cur: out[cur].append(line)
    return out

check('W0 the workflow folder has exactly these seven workflows', {os.path.basename(f) for f in FILES} == {'ci.yml', 'code-scanning.yml', 'pages.yml', 'release.yml', 'browsers.yml', 'scheduled.yml', 'maintenance.yml'}, [os.path.basename(f) for f in FILES])
unpinned, nocred, notime, scripts = [], [], [], []
for f in FILES + [SETUP]:
    name = os.path.basename(f); lines = open(f, encoding='utf-8').read().split('\n')
    for i, line in enumerate(lines):
        if re.search(r'\bnpm ci\b(?!.*--ignore-scripts)', line): scripts.append('%s:%d' % (name, i + 1))
        m = re.match(r'^\s*(?:-\s*)?uses:\s*([^\s#]+)', line)
        if not m or m.group(1) == OWN: continue
        if not re.match(r'^[^@\s]+@[0-9a-f]{40}$', m.group(1)): unpinned.append('%s:%d %s' % (name, i + 1, m.group(1)))
        if m.group(1).startswith('actions/checkout@'):
            # the next lines of the same step, up to the next step
            step = []
            for nxt in lines[i + 1:]:
                if re.match(r'^\s*-\s', nxt) or not nxt.startswith('        '): break
                step.append(nxt)
            if not any(re.search(r'persist-credentials:\s*false', s) for s in step): nocred.append('%s:%d' % (name, i + 1))
    for job, body in jobs('\n'.join(lines)).items():
        if not any(re.match(r'^    timeout-minutes:\s*\d+', b) for b in body): notime.append('%s: %s' % (name, job))
check('W1 every outside Action is pinned to a 40-character commit SHA', not unpinned, unpinned)
check('W2 every checkout has persist-credentials: false (no step needs the token kept in git)', not nocred, nocred)
check('W3 every job has a time limit (timeout-minutes)', not notime, notime)
check('W4 every npm ci has --ignore-scripts (no package runs its own install script)', not scripts, scripts)
bt = open(os.path.join(ROOT, 'scripts', 'app', 'build-tools.py'), encoding='utf-8').read()
check('W5 scripts/app/build-tools.py installs with --ignore-scripts too', "'--ignore-scripts'" in bt and not re.search(r"\['npm', 'ci'(?![^\]]*--ignore-scripts)", bt))
ci, br, wk, mt, rel, cs, pages = (flow(x) for x in ('ci.yml', 'browsers.yml', 'scheduled.yml', 'maintenance.yml', 'release.yml', 'code-scanning.yml', 'pages.yml'))
setup, db = read('.github', 'actions', 'setup', 'action.yml'), read('.github', 'dependabot.yml')
cij, brj, wkj, mtj, rj = (jobs(x) for x in (ci, br, wk, mt, rel))
def text(j, name): return '\n'.join(j.get(name, []))
def key(j, name, k):   # one line of a job, such as its if: or runs-on:
    m = re.search(r'^    %s: (.+?)(\s+#.*)?$' % k, text(j, name), re.M)
    return m.group(1) if m else ''

# ---- CI ----
check('W6 CI checks the committed Tools against a fresh build', 'scripts/app/build-tools.py --check' in ci)
others = [j for j in cij if j != 'ci-ok']
check('W8 ci-ok needs every other CI job and runs even when one failed; it is green only when each passed or was not needed',
      sorted(x.strip() for x in key(cij, 'ci-ok', 'needs').strip('[]').split(',')) == sorted(others) and key(cij, 'ci-ok', 'if') == 'always()'
      and 'all(.[]; .result == "success" or .result == "skipped")' in text(cij, 'ci-ok'), (key(cij, 'ci-ok', 'needs'), others))
check('W9 a push runs the quick checks, the build and the browser tests; the update tests and the web servers only on Monday or by hand; only the browser tests skip when documents changed',
      key(cij, 'quick', 'if') == key(cij, 'build', 'if') == '' and 'needs.changes.outputs.code' in key(cij, 'browsers', 'if')
      and all("needs.changes.outputs.full == 'true'" in key(cij, j, 'if') for j in ('server', 'web-servers')) and "cron: '47 3 * * 1'" in ci, {j: key(cij, j, 'if') for j in others})
check('W15 the browser jobs of CI are the groups of tests/run_browser.py, in Chromium, each failed test tried once more (never more)',
      'fromJSON(needs.changes.outputs.groups)' in text(cij, 'browsers') and 'tests/run_browser.py build/site-update-*.zip "$GROUP" --retry' in ci and 'browser: chromium' in ci
      and not re.search(r'browser: (firefox|webkit)', ci))
check('W14 CI runs the JavaScript lint and type check, the Python lint (ruff, pinned) and PHPStan', all(x in ci for x in ('npm run --silent lint', 'npm run --silent types', '/tmp/rf/bin/ruff check', 'phpstan.phar analyse')) and re.search(r'ruff==\d', ci) and os.path.isfile(os.path.join(ROOT, 'ruff.toml')))
check('W17 CI runs every check of the repository itself (tests/repo/run.py), with enough history for the secret check of the commit messages', 'python3 tests/repo/run.py' in text(cij, 'quick') and 'fetch-depth: 50' in text(cij, 'quick'))
check('W22 what CI downloads and runs (PHPStan, actionlint) has a fixed version and is checked against its SHA-256 first',
      all(re.search(r'curl -fsSL -o %s https://github\.com/\S+/releases/download/v?\d[^\n]*\n\s*echo "[0-9a-f]{64}  %s" \| sha256sum -c -' % (f, f), ci) for f in (r'phpstan\.phar', r'actionlint\.tar\.gz')) and './actionlint' in ci)
check('W26 the workflow files and the shared setup are checked by zizmor at its strictest', '--persona=auditor .github/' in ci)
check('W27 a run on main is never cancelled, by CI or by Code scanning: the release asks for both results', all("cancel-in-progress: ${{ github.event_name == 'pull_request' }}" in x for x in (ci, cs)))

# ---- the shared setup ----
uses = [(os.path.basename(f), m.group(1)) for f in FILES for m in re.finditer(r'uses: (\S*\.github/actions/\S+)', open(f, encoding='utf-8').read())]
given = set(re.findall(r'^          (\w+): ', '\n'.join(re.findall(r'uses: \$/\.github/actions/setup\n        with:\n((?:          .*\n)+)', ci + br)), re.M))
known = set(re.findall(r'^  (\w+):\n    description', setup, re.M))
check('W10 every test job uses the one setup, from this repository at the commit that runs ($/, never a path on the machine), and gives it only inputs it has', len(uses) == 5 and all(u == OWN for _, u in uses) and given <= known and len(known) == 2, (uses, given, known))
check('W10b no workflow installs a browser or a test package by itself', not [os.path.basename(f) for f in FILES if re.search(r'playwright install|pip install[^\n]*tests/requirements\.txt', open(f, encoding='utf-8').read())])
sh = read('tests', 'lib', 'ci_build.sh')
check('W10c the browser installs with a time limit and new tries, and a failed browser or build stops the job', "limits='45 90 120'" in sh and 'Acquire::http::Timeout' in sh and 'Dir::Cache::archives' in sh and '~/.cache/apt-packages' in setup and 'timeout -k 10 "$limit"' in sh and sh.count('exit 1') == 2 and '--with-deps' not in sh)

# ---- the release ----
check('W7 the release waits for the tests and refuses unless every job passed, before it builds the zip', 'scripts/ci/ci_status.py "$GITHUB_SHA"' in rel and rel.index('scripts/ci/ci_status.py') < rel.index('scripts/app/build.py'))
dk, dt = text(rj, 'docker'), text(rj, 'docker-tags')
check('W25 the Docker image: amd64 and arm64 each built on its own machine (no emulation) from the checked release zip, pushed by digest; docker-tags needs both, tags X.Y.Z, X.Y and latest, and alone may sign',
      'needs: release' in dk and 'sha256sum -c' in dk and 'push-by-digest=true' in dk and 'platforms: linux/${{ matrix.arch }}' in dk and 'qemu' not in rel.lower()
      and 'attestations' not in dk and 'id-token' not in dk and 'needs: docker' in dt and '[ "$n" = 2 ]' in dt
      and all(t in dt for t in ('-t "$IMG:$V"', '-t "$IMG:${V%.*}"', '-t "$IMG:latest"', 'attestations: write', 'subject-digest: ${{ steps.tag.outputs.digest }}')), sorted(rj))
other = ''.join(open(f, encoding='utf-8').read() for f in FILES if not f.endswith('release.yml'))
check('W23 the release gives the zip a signed build note (attestation), in a step that cannot stop the release, and no other workflow can write attestations (the website needs id-token for its own deploy)',
      re.search(r'attest-build-provenance@[0-9a-f]{40}[^\n]*\n\s+with:\s*\n\s+subject-path: build/site-update-\*\.zip', rel) and re.search(r'continue-on-error: true\n\s+uses: actions/attest-build-provenance', rel)
      and 'id-token: write' in rel and 'attestations: write' in rel and 'attestations' not in other)
notes = read('scripts', 'release', 'release-notes.py')
extra = rel.split('Add the PDF guide to the release', 1)[-1].split('\n  docker:', 1)[0]
check('W29 a release carries compose.yaml and install.sh next to the zip, then the PDF guide in a step that cannot stop it, the notes say which file is for whom, and the list shows a name while each file keeps its own (sites look for site-update-X.Y.Z.zip)',
      rel.count('"${FILES[@]}"') == 2 and all('"%s#Homebase-Hub' % f in rel for f in ('build/site-update-$V.zip', 'build/site-update-$V.zip.sha256', 'deploy/docker/compose.yaml', 'deploy/vps/install.sh')) and 'continue-on-error: true' in extra and 'Homebase-Hub-Guide.pdf#Homebase-Hub-Guide (PDF)" --clobber' in extra
      and all('`%s`' % f in notes for f in ('site-update-X.Y.Z.zip', 'compose.yaml', 'install.sh', 'Homebase-Hub-Guide.pdf', 'site-update-X.Y.Z.zip.sha256')))
check('W28 the PDF guides are made with the package versions the tests use', "grep -E '^(reportlab|pillow)==' tests/requirements.txt" in pages and len(re.findall(r'^(?:reportlab|pillow)==\d', read('tests', 'requirements.txt'), re.M)) == 2)

# ---- the calendar ----
check('W16 WebKit and Firefox run every group on the 1st of the month or by hand, never on a push; the designs run in full',
      "cron: '31 4 1 * *'" in br and br.count('cron:') == 1 and 'workflow_dispatch:' in br and not re.search(r'pull_request|push:', br) and '["webkit","firefox"]' in br and '--browser "$BROWSER" --retry' in br and 'designs --full' in br)
import json, subprocess   # noqa: E402
listed = json.loads(subprocess.run([sys.executable, os.path.join(ROOT, 'tests', 'run_browser.py'), '--groups', 'full'], capture_output=True, text=True).stdout)
m = re.search(r'group: \[([^\]]+)\]', br)
check('W16f ...every group but the designs, which need Chromium', m and [x.strip() for x in m.group(1).split(',')] == [g for g in listed if g != 'designs'], (m and m.group(1), listed))
check('W12 every Monday: known security problems and the next PHP version (its development build); 15 November: the PHP checklist; each also by hand',
      all(x in wk for x in ("cron: '17 6 * * 1'", "cron: '0 8 15 11 *'", "php-version: 'nightly'", 'tests/unit/run.php', 'check_libraries.py --audit', 'npm audit', 'workflow_dispatch:'))
      and set(wkj) == {'security', 'next-php', 'report', 'remind'} and all("github.event.schedule == '17 6 * * 1'" in key(wkj, j, 'if') for j in ('security', 'next-php')) and "github.event.schedule == '0 8 15 11 *'" in key(wkj, 'remind', 'if'), sorted(wkj))
reports = {'browsers.yml': brj, 'scheduled.yml': wkj, 'maintenance.yml': mtj}
writers = [(f, j) for f, js in reports.items() for j in js if 'issues: write' in text(js, j)]
check('W29 each calendar workflow ends with one report job that runs even when a check failed; besides the yearly reminder only that job may write issues, and it runs none of the tests',
      sorted(writers) == [('browsers.yml', 'report'), ('maintenance.yml', 'report'), ('scheduled.yml', 'remind'), ('scheduled.yml', 'report')]
      and all('always()' in key(js, 'report', 'if') and 'scripts/ci/ci_issue.py' in text(js, 'report') and sorted(key(js, 'report', 'needs').strip('[]').split(', ')) == sorted(j for j in js if j not in ('report', 'remind')) for js in reports.values()), writers)
names = {f: [re.sub(r'\$\{\{.*', '', key(js, j, 'name')) for j in js] for f, js in reports.items()}
wanted = [(f, x) for f, js in reports.items() for x in re.findall(r'--jobs "([^"]+)"', text(js, 'report'))]
check('W30 every name a report looks for is a job of that workflow (a renamed job would never be reported)', len(wanted) == 6 and all(any(n and (n.startswith(x) or x.startswith(n)) for n in names[f]) for f, x in wanted), (wanted, names))
pushes = [l for l in mt.split('\n') if 'git push' in l]
trig = mt[mt.index('\non:'):mt.index('\npermissions:')]
check('W11 the monthly maintenance runs only on its schedule or by hand, and pushes only a maintenance/ branch (never main)',
      'schedule:' in trig and 'workflow_dispatch:' in trig and not any(x in trig for x in ('push:', 'pull_request', 'workflow_run', 'issue')) and 'permissions: {}' in mt
      and len(pushes) == 1 and 'refs/heads/${BRANCH}' in pushes[0] and 'BRANCH="maintenance/' in mt and 'case "$BRANCH" in maintenance/*)' in mt and 'main' not in pushes[0], pushes)
check('W13 CodeQL and Semgrep run on every push to main and every pull request, and weekly; a finding of either fails the run', all(x in cs for x in ('python3 scripts/ci/ci_codeql.py "$SARIF"', 'steps.analyze.outputs.sarif-output', 'push:', 'pull_request:', 'schedule:', 'github/codeql-action/analyze@', 'semgrep scan', '--error', 'security-events: write')))
sys.path.insert(0, os.path.join(ROOT, 'scripts', 'app'))
cfg = open(os.path.join(ROOT, '.github/codeql/codeql-config.yml'), encoding='utf-8').read(); skip = cfg[cfg.index('paths-ignore:'):].split('\n')
import importlib   # noqa: E402
parts = [os.path.relpath(d, ROOT) for d in importlib.import_module('make-parts').part_dirs()] + ['src/web/hub/core/assets/admin']
check('W13c CodeQL skips the parts of the big scripts (pieces it cannot read) and never the joined files', all('  - ' + d in skip for d in parts) and not any(x.strip().endswith('.js') for x in skip), parts)
check('W13b Semgrep is pinned to one version and has time enough for big files (--timeout 0: with a limit a slow machine skips a rule without saying so)', re.search(r'semgrep==\d+\.\d+\.\d+', cs) is not None and '--error --timeout 0 ' in cs)
check('W16d Dependabot: once a month, one group per kind, a version only once it is 7 days old; the shared setup too; for Tools only new major versions (the monthly maintenance takes the rest)',
      db.count('package-ecosystem:') == 7 and all(db.count(x) == 7 for x in ('interval: monthly', 'default-days: 7', 'patterns: ["*"]')) and 'interval: weekly' not in db
      and 'directories: [/, /.github/actions/setup]' in db and 'package-ecosystem: docker\n' in db and 'package-ecosystem: docker-compose' in db
      and 'version-update:semver-minor' in db[db.index('directory: /tools-src'):])

# ---- every workflow ----
bad_names, loose, gone = [], [], []
for f in FILES:
    for i, line in enumerate(open(f, encoding='utf-8').read().split('\n')):
        at = '%s:%d' % (os.path.basename(f), i + 1)
        m = re.match(r'^\s*(?:-\s+)?(?:name|run):\s+(.*)$', line)
        if m and m.group(1)[:1] not in ('"', "'", '|', '>') and re.search(r':(\s|$)|\s#', m.group(1).split('   #')[0]): bad_names.append(at)
        m = re.match(r'^\s*runs-on:\s*(\S+)', line)
        if m and m.group(1) != 'ubuntu-24.04' and not (at.startswith('scheduled.yml') and m.group(1) == 'ubuntu-latest') \
                and not (at.startswith('release.yml') and line.strip() == 'runs-on: ${{ matrix.runner }}'): loose.append(at + ' ' + m.group(1))
        gone += [at + ' ' + x for x in re.findall(r'(?<![\w./-])((?:tests|scripts)/[\w./-]+\.(?:py|sh|php|yml|neon|txt|json))', line) if not os.path.exists(os.path.join(ROOT, x))]
check('W20 no unquoted name or command holds a colon and a space (or " #"): YAML reads that as a new key or a comment and the workflow does not start', not bad_names, bad_names)
runners = re.findall(r'runner: (\S+) \}', rel)
check('W21 every job runs on ubuntu-24.04 (the Docker build also on ubuntu-24.04-arm); only the two Monday checks use ubuntu-latest, as the canary for the next move of that label',
      not loose and wk.count('runs-on: ubuntu-latest') == 2 and runners == ['ubuntu-24.04', 'ubuntu-24.04-arm'], (loose, runners))
check('W31 every script and test a workflow names exists', not gone, gone)
print('\n%d/%d passed' % (sum(res), len(res)))
sys.exit(0 if all(res) else 1)
