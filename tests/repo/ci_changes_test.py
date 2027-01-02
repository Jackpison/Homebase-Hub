#!/usr/bin/env python3
"""Tests scripts/ci/ci_changes.py: which changes count as docs only (the slow CI jobs skip themselves), and that any doubt runs everything.
  python3 tests/repo/ci_changes_test.py"""
import json, os, subprocess, sys, tempfile
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, 'scripts', 'ci'))
from ci_changes import is_doc, is_full, code_changed, groups
sys.path.insert(0, os.path.join(ROOT, 'tests'))
from run_browser import GROUPS, PUSH

res = []
def check(name, ok, extra=''):
    res.append(bool(ok)); print(('PASS ' if ok else 'FAIL ') + name + ('' if ok or not extra else '  -> ' + str(extra)))

check('X1 README, AGENTS, tests/README and an issue template are docs', all(is_doc(f) for f in ('README.md', 'AGENTS.md', 'tests/README.md', 'tools-src/README.md', '.github/ISSUE_TEMPLATE/bug_report.md', '.github/ISSUE_TEMPLATE/config.yml')))
check('X2 CHANGELOG.md is not docs (the release check reads it)', not is_doc('CHANGELOG.md'))
check('X3 anything in src/ is not docs, even .md (it ships)', not is_doc('src/web/hub/docs/README.txt') and not is_doc('src/web/hub/docs/THIRD-PARTY.md'))
check('X4 website, workflows, scripts, tests and code are not docs', not any(is_doc(f) for f in ('website/content/install.html', 'website/style.css', '.github/workflows/ci.yml', 'scripts/app/build.py', 'tests/browser/pages_test.py', 'tools-src/src/main.js', 'package.json')))
check('X5 only docs changed: the slow jobs skip', code_changed(['README.md', 'AGENTS.md']) is False)
check('X6 docs plus one code file: everything runs', code_changed(['README.md', 'src/web/links/assets/links.js']) is True)
check('X7 the changes could not be listed, or none were found: everything runs', code_changed(None) is True and code_changed([]) is True)

def run(env, cwd=ROOT):
    e = dict(os.environ, **env); e.pop('GITHUB_STEP_SUMMARY', None)
    return dict(x.split('=', 1) for x in subprocess.run([sys.executable, os.path.join(ROOT, 'scripts', 'ci', 'ci_changes.py')], cwd=cwd, env=e, capture_output=True, text=True).stdout.strip().split('\n'))
check('X8 a new branch (before = 000...), a manual run or an unknown base: code=true', all(run(e)['code'] == 'true' for e in ({'EVENT': 'push', 'BEFORE': '0' * 40}, {'EVENT': 'workflow_dispatch'}, {'EVENT': 'pull_request', 'BASE': 'f' * 40})))
head = subprocess.run(['git', 'rev-parse', 'HEAD'], cwd=ROOT, capture_output=True, text=True).stdout.strip()
check('X9 the same commit as before (nothing changed): code=true (no doubt allowed)', run({'EVENT': 'push', 'BEFORE': head})['code'] == 'true')
with tempfile.TemporaryDirectory() as t:   # a tiny repo: one code commit, then a docs-only commit, then a code commit
    g = lambda *a: subprocess.run(['git', '-c', 'user.name=t', '-c', 'user.email=t@t', *a], cwd=t, capture_output=True, text=True, check=True).stdout.strip()
    def commit(name, words):
        os.makedirs(os.path.dirname(os.path.join(t, name)), exist_ok=True); open(os.path.join(t, name), 'w').write(words); g('add', '-A'); g('commit', '-qm', 'x'); return g('rev-parse', 'HEAD')
    g('init', '-q'); c1 = commit('a.php', '1'); c2 = commit('README.md', 'docs'); rt = lambda before: run({'EVENT': 'push', 'BEFORE': before}, t)
    check('X10 a push of a docs-only commit: code=false', rt(c1)['code'] == 'false', rt(c1))
    c3 = commit('a.php', '2')
    check('X11 a push of docs plus a later code commit: code=true, the light set', rt(c1)['code'] == 'true' and rt(c2) == {'code': 'true', 'full': 'false', 'groups': '["pages","home"]'}, rt(c2))
    commit('website/style.css', 'a{}')
    check('X12 a push that changes the website also runs its test (nothing else tests it)', json.loads(rt(c3)['groups']) == ['pages', 'home', 'tools'], rt(c3))
check('X14 a push or a pull request runs the light set, Monday and a run by hand everything', not is_full('push') and not is_full('pull_request') and is_full('schedule') and is_full('workflow_dispatch') and groups(False) == PUSH)
every = run({'EVENT': 'schedule'})
check('X15 ...everything is every group of tests/run_browser.py, the update tests and the web servers', json.loads(every['groups']) == list(GROUPS) and every['full'] == every['code'] == 'true', every)
print('\n%d/%d passed' % (sum(res), len(res)))
sys.exit(0 if all(res) else 1)
