#!/usr/bin/env python3
"""Checks the GitHub workflow files (.github/workflows/*.yml) keep their safety settings:
every outside Action is pinned to a full commit SHA, every checkout drops the token from git's settings,
every job has a time limit, and npm never runs install scripts. Plain text checks, no YAML library needed.
  python3 tests/repo/workflows_test.py"""
import glob, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FILES = sorted(glob.glob(os.path.join(ROOT, '.github', 'workflows', '*.yml')))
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

check('W0 the workflow folder has exactly the six workflows (the three on a calendar are one since 2026-11: scheduled.yml)', {os.path.basename(f) for f in FILES} == {'ci.yml', 'code-scanning.yml', 'pages.yml', 'release.yml', 'scheduled.yml', 'maintenance.yml'}, [os.path.basename(f) for f in FILES])
unpinned, nocred, notime, scripts = [], [], [], []
for f in FILES:
    name = os.path.basename(f); lines = open(f, encoding='utf-8').read().split('\n')
    for i, line in enumerate(lines):
        if re.search(r'\bnpm ci\b(?!.*--ignore-scripts)', line): scripts.append('%s:%d' % (name, i + 1))
        m = re.match(r'^\s*(?:-\s*)?uses:\s*([^\s#]+)', line)
        if not m or m.group(1).startswith('./'): continue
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
bt = open(os.path.join(ROOT, 'scripts', 'build-tools.py'), encoding='utf-8').read()
check('W5 scripts/build-tools.py installs with --ignore-scripts too', "'--ignore-scripts'" in bt and not re.search(r"\['npm', 'ci'(?![^\]]*--ignore-scripts)", bt))
ci = open(os.path.join(ROOT, '.github', 'workflows', 'ci.yml'), encoding='utf-8').read()
check('W6 CI checks the committed Tools against a fresh build', 'scripts/build-tools.py --check' in ci)
rel = open(os.path.join(ROOT, '.github', 'workflows', 'release.yml'), encoding='utf-8').read()
check('W7 the release waits for CI and refuses unless every job passed, before it builds the zip', 'scripts/ci_status.py' in rel and 'checks: read' in rel and rel.index('scripts/ci_status.py') < rel.index('scripts/build.py'))
cij = jobs(ci)
others = [j for j in cij if j != 'ci-ok']
okbody = '\n'.join(cij.get('ci-ok', []))
m = re.search(r'needs:\s*\[([^\]]*)\]', okbody)
check('W8 ci-ok needs every other CI job and runs even when one failed (if: always())', m and sorted(x.strip() for x in m.group(1).split(',')) == sorted(others) and 'if: always()' in okbody, (m and m.group(1), others))
gated = [j for j in others if "if: needs.changes.outputs.code == 'true'" in '\n'.join(cij[j])]
check('W9 on a docs-only change only the slow jobs skip; changes and build always run', sorted(gated) == ['apache', 'browsers', 'server'], gated)
check('W10 browsers install in named steps, the Ubuntu packages with a time limit and retries (no --with-deps in one step)', '--with-deps' not in ci and ci.count('playwright install-deps') == 2 and ci.count('for i in 1 2 3') == 2)
mt = open(os.path.join(ROOT, '.github', 'workflows', 'maintenance.yml'), encoding='utf-8').read()
trig = mt[mt.index('\non:'):mt.index('\npermissions:')]
pushes = [l for l in mt.split('\n') if 'git push' in l]
check('W11 the monthly maintenance runs only on its schedule or by hand, and pushes only a maintenance/ branch (never main)',
      'schedule:' in trig and 'workflow_dispatch:' in trig and not any(x in trig for x in ('push:', 'pull_request', 'workflow_run', 'issue')) and 'permissions: {}' in mt
      and len(pushes) == 1 and 'refs/heads/${BRANCH}' in pushes[0] and 'BRANCH="maintenance/' in mt and 'case "$BRANCH" in maintenance/*)' in mt and 'main' not in pushes[0], pushes)
wk = open(os.path.join(ROOT, '.github', 'workflows', 'scheduled.yml'), encoding='utf-8').read()
check('W12 the weekly check also tries the next PHP version (development build) and reports a break in its own issue', 'next-php:' in wk and "php-version: 'nightly'" in wk and 'tests/unit/run.php' in wk and '--label php' in wk)
cs = open(os.path.join(ROOT, '.github', 'workflows', 'code-scanning.yml'), encoding='utf-8').read()
check('W13 CodeQL and Semgrep run on every push to main and every pull request, and weekly; a Semgrep finding fails the run', all(x in cs for x in ('push:', 'pull_request:', 'schedule:', 'github/codeql-action/analyze@', 'semgrep scan', '--error', 'security-events: write')))
check('W13b Semgrep is pinned to one version and has time enough for big files (--timeout 60; the default gave up on shell-admin.js)', re.search(r'semgrep==\d+\.\d+\.\d+', cs) is not None and '--timeout 60' in cs)
check('W14 CI runs the JavaScript type check', 'npx tsc -p tests/types/tsconfig.json' in ci)
bj = '\n'.join(cij['browsers'])
ci_code = '\n'.join(l.split('   #')[0] for l in ci.split('\n') if not l.strip().startswith('#'))   # the comments may say Firefox
check('W15 CI runs the browser tests in Chromium only: the pages half on every push, the tools half when the matrix from ci_changes.py says so (Tools, designs, a release, a manual run); WebKit, Firefox and the visual report job are not in CI (WebKit and Firefox run in scheduled.yml)',
      'fromJSON(needs.changes.outputs.matrix)' in bj and 'browser: [chromium]' in bj and 'part: [pages] or [pages, tools, more]' in bj and not re.search(r'firefox|webkit', ci_code, re.I) and 'visual' not in cij,
      [x for x in ('firefox', 'webkit', 'visual') if x in ci_code.lower() or x in cij])
ff = wk
check('W16 Firefox runs on the 1st of the month and by hand, runs the page tests and the accessibility check, and reports a failure in its own issue (label browsers)',
      "cron: '41 5 1 * *'" in ff and 'workflow_dispatch:' in ff and 'BROWSER: firefox' in ff and 'settings_look' in ff and 'a11y_test' in ff and 'website_test' in ff and '--label browsers' in ff
      and 'issues: write' in ff and 'timeout-minutes:' in ff and 'permissions: {}' in ff and not re.search(r'pull_request|push:', ff))
check('W17 CI runs the secret check', 'tests/repo/secrets_test.py' in ci)
check('W18 several browser tests run at once through run_parallel.py, and only the slow-phone test (it measures time) runs alone (-j 1)',
      bj.count('tests/lib/run_parallel.py --retry 1 -j 3') == 3 and 'tests/lib/run_parallel.py --retry 1 -j 2' in wk and 'run_parallel.py --retry 1 -j 1 "slow phone|' in bj and 'speed_test' not in bj.replace('run_parallel.py --retry 1 -j 1 "slow phone|tests/browser/speed_test.py', '') and 'tests/repo/parallel_test.py' in ci)
check('W19 CI lints the Python (ruff, pinned, rules in ruff.toml) and the build job reads enough history for the commit-message secret check',
      'ruff==' in ci and '/tmp/rf/bin/ruff check' in ci and os.path.isfile(os.path.join(ROOT, 'ruff.toml')) and re.search(r'fetch-depth: 50', '\n'.join(cij['build'])))
bad_names = []
for f in FILES:
    for i, line in enumerate(open(f, encoding='utf-8').read().split('\n')):
        m = re.match(r'^\s*(?:-\s+)?name:\s+(.*)$', line)
        if m and m.group(1)[:1] not in ('"', "'") and re.search(r':(\s|$)|\s#', m.group(1)): bad_names.append('%s:%d' % (os.path.basename(f), i + 1))
check('W20 no unquoted step or job name holds a colon and a space (or " #"): YAML reads that as a new key or a comment and CI does not start', not bad_names, bad_names)
def jobs_of(text):   # {job: {'if': ..., 'runs-on': ...}} read from the job blocks (no YAML library needed)
    out, cur = {}, None
    for line in text[text.index('\njobs:\n'):].split('\n')[2:]:
        m = re.match(r'^  ([\w-]+):\s*$', line)
        if m: cur = out.setdefault(m.group(1), {}); continue
        m = re.match(r'^    (if|runs-on):\s*(.+?)(\s+#.*)?$', line)
        if m and cur is not None: cur[m.group(1)] = m.group(2)
    return out
sj = jobs_of(wk); crons = {'check': "'17 6 * * 1'", 'next-php': "'17 6 * * 1'", 'firefox': "'41 5 1 * *'", 'webkit': "'31 4 1 * *'", 'designs': "'23 6 1 * *'", 'full-ci': "'47 3 * * 1'", 'remind': "'0 8 15 11 *'"}
gates = {j: str(sj.get(j, {}).get('if', '')) for j in crons}
check('W16b every scheduled job runs only on its own schedule or when chosen by hand (WebKit and Firefox once a month, never on the weekly run); a run by hand starts the security check unless told otherwise',
      set(sj) == set(crons) and all(('github.event.schedule == ' + c) in gates[j] and "inputs.check" in gates[j] for j, c in crons.items())
      and 'default: security' in wk and all(("cron: " + c) in wk for c in set(crons.values())), gates)
check('W16e the weekly full CI (there is no daily run) only starts ci.yml on main (actions: write, nothing else) and runs when chosen by hand too', 'gh workflow run ci.yml --ref main' in wk and 'actions: write' in wk and "inputs.check" in str(sj['full-ci'].get('if', '')) and "'47 3 * * *'" not in wk)
wb = wk[wk.index('  webkit:\n'):wk.index('  designs:\n')]
check('W16f WebKit runs on the 1st of the month and by hand, two tests at a time, covers both halves (pages, tools), and reports a failure in its own issue (label browsers)',
      "BROWSER: webkit" in wb and '-j 2' in wb and all(x in wb for x in ('pages_test', 'tools_test', 'polish_test', 'a11y_test', 'website_test', 'files_test', 'settings_look_test')) and '--label browsers' in wb
      and 'issues: write' in wb and 'timeout-minutes:' in wb and not re.search(r'pull_request|push:', wb))
check('W16c the security and next-PHP jobs stay on ubuntu-latest (the canary); the others are pinned', sj['check']['runs-on'] == 'ubuntu-latest' and sj['next-php']['runs-on'] == 'ubuntu-latest'
      and sj['firefox']['runs-on'] == 'ubuntu-24.04' and sj['webkit']['runs-on'] == 'ubuntu-24.04' and sj['designs']['runs-on'] == 'ubuntu-24.04' and sj['full-ci']['runs-on'] == 'ubuntu-24.04' and sj['remind']['runs-on'] == 'ubuntu-24.04')
db = open(os.path.join(ROOT, '.github', 'dependabot.yml'), encoding='utf-8').read()
check('W16d Dependabot: once a month, one group per kind, a version only once it is 7 days old; for Tools only new major versions (the monthly maintenance takes the rest)',
      db.count('package-ecosystem:') == 6 and all(db.count(x) == 6 for x in ('interval: monthly', 'default-days: 7', 'patterns: ["*"]')) and 'interval: weekly' not in db
      and 'package-ecosystem: docker\n' in db and 'package-ecosystem: docker-compose' in db
      and 'version-update:semver-minor' in db[db.index('directory: /tools-src'):])
loose = []
for f in FILES:
    for i, line in enumerate(open(f, encoding='utf-8').read().split('\n')):
        m = re.match(r'^\s*runs-on:\s*(\S+)', line)
        if m and m.group(1) != 'ubuntu-24.04' and not (os.path.basename(f) == 'scheduled.yml' and m.group(1) == 'ubuntu-latest') \
                and not (os.path.basename(f) == 'release.yml' and line.strip() == 'runs-on: ${{ matrix.runner }}'): loose.append('%s:%d %s' % (os.path.basename(f), i + 1, m.group(1)))
runners = re.findall(r'runner: (\S+) \}', rel)
check('W21 every job runs on ubuntu-24.04 (the Docker build also on ubuntu-24.04-arm); only the weekly check uses ubuntu-latest, as the canary for the next move of that label',
      not loose and wk.count('runs-on: ubuntu-latest') >= 2 and rel.count('runs-on: ${{ matrix.runner }}') == 1 and runners == ['ubuntu-24.04', 'ubuntu-24.04-arm'], (loose, runners))
rj = jobs(rel)
dk, dt = '\n'.join(rj.get('docker', [])), '\n'.join(rj.get('docker-tags', []))
check('W25 the Docker image: amd64 and arm64 each built on its own machine (no emulation) from the checked release zip, pushed by digest; docker-tags needs both, tags X.Y.Z, X.Y and latest, and alone may sign',
      'needs: release' in dk and 'sha256sum -c' in dk and 'push-by-digest=true' in dk and 'platforms: linux/${{ matrix.arch }}' in dk and 'qemu' not in rel.lower()
      and 'attestations' not in dk and 'id-token' not in dk and 'needs: docker' in dt and '[ "$n" = 2 ]' in dt
      and all(t in dt for t in ('-t "$IMG:$V"', '-t "$IMG:${V%.*}"', '-t "$IMG:latest"', 'attestations: write', 'subject-digest: ${{ steps.tag.outputs.digest }}')), sorted(rj))
check('W22 CI runs actionlint, downloaded at a fixed version and checked against its SHA-256 before it runs',
      re.search(r'actionlint/releases/download/v[0-9.]+/actionlint_[0-9.]+_linux_amd64\.tar\.gz', ci) and re.search(r'echo "[0-9a-f]{64}  actionlint\.tar\.gz" \| sha256sum -c -', ci) and './actionlint' in ci)
other = ''.join(open(f, encoding='utf-8').read() for f in FILES if not f.endswith('release.yml'))
check('W23 the release gives the zip a signed build note (attestation), in a step that cannot stop the release, and no other workflow can write attestations (Pages needs id-token for its own deploy)',
      'actions/attest-build-provenance@' in rel and re.search(r'attest-build-provenance@[0-9a-f]{40}[^\n]*\n\s+with:\s*\n\s+subject-path: build/site-update-\*\.zip', rel) and re.search(r'continue-on-error: true\n\s+uses: actions/attest-build-provenance', rel)
      and 'id-token: write' in rel and 'attestations: write' in rel and 'attestations' not in other)
check('W24 CI runs the dead-code check', 'tests/repo/dead_code_test.py' in ci)
print('\n%d/%d passed' % (sum(res), len(res)))
sys.exit(0 if all(res) else 1)
