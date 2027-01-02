#!/usr/bin/env python3
"""scripts/ci/precheck.py picks the right checks for what changed (the pre-push script). Pure logic only: nothing is run.
    python3 tests/repo/precheck_test.py"""
import importlib.util, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
spec = importlib.util.spec_from_file_location('precheck', os.path.join(ROOT, 'scripts', 'ci', 'precheck.py'))
pc = importlib.util.module_from_spec(spec); spec.loader.exec_module(pc)
res = []
def check(name, ok, extra=''):
    res.append(ok); print(('PASS ' if ok else 'FAIL ') + name + ('' if ok else '  -> %s' % (extra,)))

p, br, sv = pc.plan(['src/web/files/assets/files.js'], False, False)
check('PR1 a Files change runs the Files browser test, lint and types', br == ['files_test'] and {'ESLint', 'TypeScript check'} <= {n for n, _ in p}, (br, [n for n, _ in p]))
p, br, sv = pc.plan(['src/web/hub/core/assets/admin/60-changelog.js', 'src/web/hub/core/assets/shell-admin.js'], False, False)
check('PR2 a Settings change runs the Settings tests', br[:3] == ['settings_test', 'settings_look_test', 'polish_test'], br)
p, br, sv = pc.plan(['tests/server/apache_test.py', 'tests/server/docker_test.py', 'tests/server/update_test.py', 'tests/server/fuzz_test.py'], False, False)
check('PR11 (1.90.3) a changed server test runs itself, except those that need a web server, an image or earlier releases first', sv == ['fuzz_test'], sv)
p, br, sv = pc.plan(['src/web/links/assets/links/40-render.js'], False, False)
check('PR10 (1.79.5) a change to a part of links.js runs the Links browser tests like the joined file', br == ['pages_test', 'tabs_kit_test', 'links_look_test', 'polish_test'], br)
p, br, sv = pc.plan(['src/web/hub/core/assets/shell/50-the-bar.js'], False, False)
check('PR11 a change to a part of shell.js runs the shell browser tests', br[:4] == ['pages_test', 'home_test', 'nav_test', 'app_test'], br)
p, br, sv = pc.plan(['src/web/hub/core/lib/update.php'], False, False)
check('PR3 update.php runs the update attack test and PHP unit tests', 'update_attack_test' in sv and 'PHP unit tests' in [n for n, _ in p], (sv, p))
p, br, sv = pc.plan(['src/web/files/assets/files.js'], True, False)
check('PR4 --fast runs no browser or server test', br == [] and sv == [])
p, br, sv = pc.plan(['MAINTAINING.md'], False, False)
check('PR5 a docs-only change runs no browser test and no lint', br == [] and 'ESLint' not in [n for n, _ in p], (br, p))
p, br, sv = pc.plan(['tests/browser/files_test.py'], False, False)
check('PR6 a changed browser test runs itself (and ruff when installed)', br == ['files_test'], br)
p, br, sv = pc.plan(['src/web/home/assets/app.js'], False, False)
check('PR7 a Home change runs the Home test', br == ['home_test'], br)
p, br, sv = pc.plan(['README.md'], False, True)
check('PR12 --all-browser runs what CI runs on a push, and every plan runs the checks of the repository', {'pages_test', 'home_test', 'settings_test'} <= set(br) and any('tests/repo/run.py' in c for _, c in p), br)
check('PR8 the version is read from boot.php text', pc.hub_version("define('HUB', '1.2.3');") == '1.2.3' and pc.hub_version('x') is None)
check('PR9 a file with no site change needs no bump', pc.version_problem(['MAINTAINING.md']) is None)
print('\n%d/%d passed' % (sum(res), len(res)))
sys.exit(0 if all(res) else 1)
