#!/usr/bin/env python3
"""Run before every push: it works out what you changed and runs only the checks that cover it, locally, in one pass, and
prints one table. A failure here would have been a red CI run, so fix everything it lists, run it again, then push once.
    python3 scripts/ci/precheck.py              the checks for what changed since origin/main (plus uncommitted work)
    python3 scripts/ci/precheck.py --fast       no browser tests (lint, types, unit, repo checks, version only)
    python3 scripts/ci/precheck.py --all-browser  the browser tests CI runs on a push, whatever changed
    python3 scripts/ci/precheck.py --no-bump    do not demand a version bump
    python3 scripts/ci/precheck.py --install-hook  run it automatically before every `git push` (skip once: git push --no-verify)
    python3 scripts/ci/precheck.py --plan       only print what it would run
The version rule: a push that changes the site (src/ or tools-src/) must raise the version in the same push, unless the version
in the code has no tag yet (it is still unreleased). Pass --no-bump for the rare exception.
Exit 0 only when every check passed. See MAINTAINING.md."""
import concurrent.futures, fnmatch, hashlib, os, re, shutil, subprocess, sys, time

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, 'tests'))
from run_browser import GROUPS, PUSH   # noqa: E402
PY = sys.executable
BOOT = 'src/web/hub/core/lib/boot.php'

# (path pattern, browser tests that cover it). The first column is matched against each changed file; every test runs once.
BROWSER_MAP = [
    ('src/web/files/*', ['files_test']),
    ('src/web/settings/*', ['settings_test', 'settings_look_test', 'polish_test']),
    ('src/web/hub/core/assets/admin/90-security.js', ['passkey_test', 'lock_test']),
    ('src/web/hub/core/assets/admin/*', ['settings_test', 'settings_look_test', 'polish_test']),
    ('src/web/hub/core/assets/shell-settings.css', ['settings_test', 'settings_look_test', 'polish_test']),
    ('src/web/hub/core/assets/shell-admin.js', ['settings_test', 'settings_look_test', 'polish_test']),
    ('src/web/hub/share-sw.js', ['share_test', 'push_test']),
    ('src/web/hub/core/lib/push.php', ['push_test']),
    ('src/web/hub/core/lib/notify.php', ['push_test']),
    ('src/web/hub/core/assets/admin/40-notifications.js', ['push_test']),
    ('src/web/hub/core/assets/shell/95-instant-pages-and-offline.js', ['push_test', 'offline_test']),
    ('src/web/hub/core/assets/shell*', ['pages_test', 'home_test', 'nav_test', 'app_test']),
    ('src/web/hub/core/*.php', ['pages_test', 'home_test', 'app_test']),
    ('src/web/hub/core/lib/*.php', ['pages_test', 'home_test', 'app_test']),
    ('src/web/home/designs*', ['designs_test']),
    ('src/web/home/*', ['home_test']),
    ('src/web/links/*', ['pages_test', 'tabs_kit_test', 'links_look_test', 'polish_test']),
    ('src/web/info/*', ['pages_test', 'tabs_kit_test']),
    ('src/web/cards/*', ['pages_test']),
    ('src/web/tasks/*', ['pages_test', 'tasks_more_test']),
    ('src/web/tools/*', ['tools_test']),
    ('tools-src/*', ['tools_test']),
    ('website/*', ['website_test']),
    ('website/demo/*', ['demo_test']),
    ('scripts/website/make-demo.py', ['demo_test']),
    ('tests/lib/seed_*.php', ['demo_test']),
    ('tests/lib/demo_data*', ['demo_test']),
    ('scripts/website/make-site.py', ['website_test']),
    ('scripts/website/site_pages.py', ['website_test']),
]
# these need a server, an image or earlier releases first (see AGENTS.md, Checks), so they are not started from here
OWN_SERVER = {'apache_test', 'docker_test', 'update_test', 'vps_test'}
# server tests (take the zip) for PHP that handles updates and files
SERVER_MAP = [
    ('src/web/hub/core/lib/update.php', ['update_attack_test']),
    ('src/web/hub/core/lib/ghupdate.php', ['update_attack_test']),
    ('src/web/hub/core/lib/api-updates.php', ['update_attack_test']),
    ('src/web/hub/core/lib/*', ['core_test']),
    ('src/web/hub/core/*.php', ['core_test']),
    ('src/web/files/*.php', ['files_test']),
    ('src/web/*/api.php', ['fuzz_test']),
    ('src/web/hub/core/lib/api-*', ['fuzz_test']),
]


def sh(cmd, **kw):
    return subprocess.run(cmd, cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, **kw)


def changed_files():
    """Everything that differs from origin/main: committed, staged, unstaged and new files."""
    base = 'origin/main'
    if sh(['git', 'rev-parse', '--verify', '-q', base]).returncode != 0:
        base = 'HEAD~1'
    names = set()
    for cmd in (['git', 'diff', '--name-only', base, 'HEAD'], ['git', 'diff', '--name-only'], ['git', 'diff', '--name-only', '--cached'],
                ['git', 'ls-files', '--others', '--exclude-standard']):
        names.update(x for x in sh(cmd).stdout.split('\n') if x.strip())
    return sorted(names)


def match(files, table):
    out = []
    for pat, tests in table:
        if any(fnmatch.fnmatch(f, pat) for f in files):
            out += [t for t in tests if t not in out]
    return out


def hub_version(text):
    m = re.search(r"define\('HUB', '([^']+)'\)", text)
    return m.group(1) if m else None


def version_problem(files):
    """None when fine, or the sentence that says what to do."""
    if not any(f.startswith(('src/', 'tools-src/')) for f in files):
        return None
    now = hub_version(open(os.path.join(ROOT, BOOT)).read())
    if sh(['git', 'rev-parse', '--verify', '-q', 'origin/main']).returncode != 0:
        return None
    old = hub_version(sh(['git', 'show', 'origin/main:' + BOOT]).stdout)
    if now != old:
        return None   # already raised in this push
    if not sh(['git', 'tag', '-l', 'v' + now]).stdout.strip():
        return None   # this version has no tag yet: it is still unreleased, the push joins it
    return 'the site changed but the version is still %s, which is already released: run python3 scripts/release/release.py X.Y.Z (a sub-number for small things) and fill the changelog in this same push' % now


def digest(path):
    p = os.path.join(ROOT, path)
    return hashlib.sha256(open(p, 'rb').read()).hexdigest() if os.path.isfile(p) else ''


def plan(files, fast, all_browser):
    """The ordered list of (name, command) for what changed. Pure: no running, so it can be tested."""
    src = [f for f in files if f.startswith(('src/', 'tools-src/', 'tests/types/', 'eslint.config.js'))]
    js = [f for f in src if f.endswith(('.js', '.mjs', '.ts'))]
    php = [f for f in files if f.endswith('.php')]
    py = [f for f in files if f.endswith('.py')]
    p = []
    p.append(('Version agrees everywhere', [PY, 'scripts/release/release.py', '--check']))
    if js:
        p.append(('ESLint', ['npm', 'run', '--silent', 'lint']))
        p.append(('TypeScript check', ['npm', 'run', '--silent', 'types']))
    if php or src:
        p.append(('PHP unit tests', ['php', 'tests/unit/run.php']))
    ph = os.environ.get('PHPSTAN') or next((x for x in ('phpstan.phar', '/tmp/claude-0/phpstan.phar') if os.path.isfile(x if os.path.isabs(x) else os.path.join(ROOT, x))), None)
    if php and ph:
        p.append(('PHPStan', ['php', '-d', 'memory_limit=1G', ph, 'analyse', '-c', 'tests/repo/phpstan.neon', '--no-progress']))
    if py and shutil.which('ruff'):
        p.append(('ruff', ['ruff', 'check']))
    p.append(('Checks of the repository (tests/repo)', [PY, 'tests/repo/run.py']))
    if any(f.startswith('tools-src/') for f in files):
        p.append(('Tools build is current', [PY, 'scripts/app/build-tools.py', '--check']))
    br, sv = [], []
    if not fast:
        br = match(files, BROWSER_MAP)
        sv = match(files, SERVER_MAP)
        for f in files:   # a changed test runs itself
            m = re.match(r'tests/browser/(\w+_test)\.py$', f)
            if m and m.group(1) not in br: br.append(m.group(1))
            m = re.match(r'tests/server/(\w+_test)\.py$', f)
            if m and m.group(1) not in sv and m.group(1) not in OWN_SERVER: sv.append(m.group(1))
        if all_browser and not br:
            br = [t + '_test' for g in PUSH for t in GROUPS[g]]
        if src and not br and not any(f.startswith('tools-src/') for f in files) and any(f.startswith('src/web/') for f in files):
            br = ['pages_test']   # a change to the site with no more specific test still gets the pages check
    return p, br, sv


def main(argv):
    if '--install-hook' in argv:
        hook = os.path.join(ROOT, '.git', 'hooks', 'pre-push')
        open(hook, 'w').write('#!/bin/sh\n# installed by scripts/ci/precheck.py: runs the checks for what changed before every push (skip once: git push --no-verify)\n'
                              'only_tags=1\nwhile read local_ref local_sha remote_ref remote_sha; do case "$local_ref" in refs/tags/*) ;; *) only_tags=0 ;; esac; done\n'
                              '[ "$only_tags" = 1 ] && exit 0\nexec python3 scripts/ci/precheck.py "$@"\n')
        os.chmod(hook, 0o755)
        print('Installed: %s. It runs before every git push.' % hook)
        return 0
    fast, all_b, nobump, only_plan = '--fast' in argv, '--all-browser' in argv, '--no-bump' in argv, '--plan' in argv
    files = changed_files()
    if not files:
        print('Nothing differs from origin/main: nothing to check.')
        return 0
    steps, br, sv = plan(files, fast, all_b)
    print('Changed: %d file(s). Checks: %d, browser: %s, server: %s' % (len(files), len(steps), ', '.join(br) or 'none', ', '.join(sv) or 'none'))
    if only_plan:
        for n, c in steps: print('  ', n)
        return 0
    rows = []
    admin_before = digest('src/web/hub/core/assets/shell-admin.js')
    if any('assets/admin/' in f for f in files):
        sh([PY, 'scripts/app/make-admin.py'])
        rows.append(('shell-admin.js is built from its parts', True, 'rebuilt' if digest('src/web/hub/core/assets/shell-admin.js') != admin_before else 'unchanged', 0.0, ''))
    PART_DIRS = ('assets/shell/', 'assets/app/', 'assets/tasks/', 'assets/links/', 'assets/info/')
    if any(d in f for f in files for d in PART_DIRS):
        sh([PY, 'scripts/app/make-parts.py'])
        rows.append(('the page scripts are built from their parts', True, '', 0.0, ''))
    bump = None if nobump else version_problem(files)
    rows.append(('Version raised when the site changed', bump is None, bump or '', 0.0, ''))

    def run(name, cmd):
        t = time.time()
        p = sh(cmd)
        out = p.stdout
        tal = re.findall(r'^(\d+)/(\d+) passed', out, re.M)
        ok = p.returncode == 0 and all(a == b for a, b in tal)
        return name, ok, '/'.join(map(str, (sum(int(a) for a, _ in tal), sum(int(b) for _, b in tal)))) if tal else '', time.time() - t, out
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as ex:
        rows += list(ex.map(lambda s: run(*s), steps))
    if br or sv:
        z = sh([PY, 'scripts/app/build.py'])
        zips = sorted(f for f in os.listdir(os.path.join(ROOT, 'build')) if f.startswith('site-update-') and f.endswith('.zip')) if os.path.isdir(os.path.join(ROOT, 'build')) else []
        if z.returncode != 0 or not zips:
            rows.append(('Build the zip', False, '', 0.0, z.stdout))
        else:
            want = 'site-update-%s.zip' % hub_version(open(os.path.join(ROOT, BOOT)).read())
            zp = 'build/' + (want if want in zips else zips[-1])
            jobs = [('browser/' + t, [os.path.join('tests', 'browser', t + '.py'), zp]) for t in br] + [('server/' + t, [os.path.join('tests', 'server', t + '.py'), zp]) for t in sv]
            if 'website_test' in br:
                sh([PY, 'scripts/website/make-site.py', '--no-guide'])
                jobs = [(n, [c[0], 'build/site'] if n.endswith('website_test') else c) for n, c in jobs]
            with concurrent.futures.ThreadPoolExecutor(max_workers=3) as ex:
                rows += list(ex.map(lambda j: run(j[0], [PY] + j[1]), jobs))
    print('\n%-44s %-6s %-9s %s' % ('Check', 'Result', 'Passed', 'Seconds'))
    bad = 0
    for n, ok, c, s, out in rows:
        print('%-44s %-6s %-9s %5.0f%s' % (n, 'ok' if ok else 'FAIL', c if ok else '', s, ('  ' + c) if (not ok and c) else ''))
        bad += not ok
    for n, ok, c, s, out in rows:
        if not ok and out:
            lines = [x for x in out.split('\n') if re.search(r'FAIL|Error|error|Traceback|\bat line\b|waiting for', x)] or out.split('\n')[-12:]
            print('\n--- %s\n%s' % (n, '\n'.join(lines[:14])))
    print('\n%s' % ('All %d checks passed. Push once.' % len(rows) if not bad else '%d check(s) failed: fix them all, run this again, then push once.' % bad))
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
