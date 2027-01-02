#!/usr/bin/env python3
"""The one list of browser tests (GROUPS in tests/run_browser.py) is complete, so CI and the monthly runs cannot forget a test, and no two tests share a port.
  python3 tests/repo/browser_groups_test.py"""
import glob, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path[:0] = [os.path.join(ROOT, 'tests'), os.path.join(ROOT, 'scripts', 'ci')]
from run_browser import ALONE, CHROMIUM, GROUPS, PUSH, pick   # noqa: E402
import precheck   # noqa: E402

res = []
def check(name, ok, extra=''):
    res.append(bool(ok)); print(('PASS ' if ok else 'FAIL ') + name + ('' if ok or not extra else '  -> ' + str(extra)[:400]))

files = {os.path.basename(f)[:-8]: open(f, encoding='utf-8').read() for f in glob.glob(os.path.join(ROOT, 'tests', 'browser', '*_test.py'))}
listed = [n for g in GROUPS.values() for n in g]
check('B1 every browser test is in exactly one group, and every listed test exists', sorted(listed) == sorted(files), sorted(set(listed) ^ set(files)) or 'one is listed twice')
check('B2 a push runs groups that exist, and only known tests are marked', set(PUSH) <= set(GROUPS) and ALONE | CHROMIUM <= set(files))
ports = {}
for n, t in files.items():
    for x in set(re.findall(r'(?:page_site\(__doc__, |PORT = |Site\([^()]*?, |Site\(sys\.argv\[1\], )(8\d{3})\b', t)): ports.setdefault(x, []).append(n)
check('B3 no two browser tests use the same port (they run side by side)', len(ports) >= 20 and not [v for v in ports.values() if len(v) > 1], {k: v for k, v in ports.items() if len(v) > 1} or len(ports))
skip = {n for n, t in files.items() if re.search(r"^if browser_name\(\) != 'chromium'", t, re.M)}
check('B4 a test that says it needs Chromium is marked so in the list', skip <= CHROMIUM, sorted(skip - CHROMIUM))
check('B5 names are found with and without _test, a group gives its tests, each once', pick(['files_test', 'files']) == GROUPS['files'])
known = {t[:-5] for _, ts in precheck.BROWSER_MAP for t in ts}
check('B6 scripts/ci/precheck.py names only tests that exist', known <= set(files), sorted(known - set(files)))
mute = sorted(n for n, t in files.items() if not re.search(r'^\s*(sys\.exit\((check\.done\(\)|0 if|1 if|not )|k\.finish\(\))', t, re.M))
check('B7 every browser test ends with a result code, so a FAIL line also fails the run', not mute, mute)
print('\n%d/%d passed' % (sum(res), len(res)))
sys.exit(0 if all(res) else 1)
