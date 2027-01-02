#!/usr/bin/env python3
"""Tests scripts/ci/ci_status.py's decision (the release waits for CI and refuses unless every job passed), with made-up check runs.
  python3 tests/repo/ci_status_test.py"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), 'scripts', 'ci'))
from ci_status import WORKFLOWS, decide, jobs_of

res = []
def check(name, ok, extra=''):
    res.append(bool(ok)); print(('PASS ' if ok else 'FAIL ') + name + ('' if ok or not extra else '  -> ' + str(extra)))
def run(name, status='completed', conclusion='success'): return {'name': name, 'status': status, 'conclusion': conclusion}

GREEN = [run('ci-ok'), run('changes'), run('build (every supported PHP)'), run('server (updates, hostile zips, core)'), run('browser (pages)')]
check('C1 every job passed: ok', decide(GREEN)[0] == 'ok', decide(GREEN))
check('C2 one job failed: fail, and it is named', decide(GREEN + [run('apache (the .htaccess files)', conclusion='failure')]) == ('fail', 'The tests failed on this commit: apache (the .htaccess files)'))
check('C3 a cancelled or timed-out job counts as failed', all(decide(GREEN + [run('x', conclusion=c)])[0] == 'fail' for c in ('cancelled', 'timed_out', 'action_required', 'stale')))
check('C4 a job still running: wait', decide(GREEN + [run('browser (home)', status='in_progress', conclusion=None)])[0] == 'wait')
check('C5 a failure wins over a job still running (no need to wait)', decide(GREEN + [run('a', 'in_progress', None), run('b', conclusion='failure')])[0] == 'fail')
check('C6 no check runs at all (CI never ran): wait, then the time limit refuses', decide([])[0] == 'wait')
check('C7 only other checks, no ci-ok yet: wait', decide([run('build (every supported PHP)')])[0] == 'wait')
check('C8 skipped jobs count as passed (docs-only pushes)', decide(GREEN + [run('tests (browser)', conclusion='skipped')])[0] == 'ok')
# (1.89.5) only the newest CI and Code scanning runs of the commit count
def fake(runs, jobs):
    return lambda path: {'workflow_runs': [{'id': i} for i in runs[path.split('/')[1]]]} if path.startswith('workflows/') else {'jobs': [dict(j, id=1) for j in jobs[int(path.split('/')[1])]]}
SCAN = [run('Semgrep (PHP and JavaScript)')]
got = jobs_of('abc', fake({'ci.yml': [5, 9], 'code-scanning.yml': [7]}, {5: [run('quick checks', conclusion='failure')], 9: GREEN, 7: SCAN}))
check('C9 CI run again after a failure: the newest run counts, so the release may go', decide(got)[0] == 'ok' and len(got) == len(GREEN) + 1, got)
check('C12 a Semgrep finding stops the release', decide(jobs_of('abc', fake({'ci.yml': [9], 'code-scanning.yml': [7]}, {9: GREEN, 7: [run('Semgrep', conclusion='failure')]})))[0] == 'fail')
check('C13 Code scanning has not started yet: wait', decide(jobs_of('abc', fake({'ci.yml': [9], 'code-scanning.yml': []}, {9: GREEN}))) == ('wait', 'still running: Code scanning'))
check('C14 the monthly WebKit and Firefox runs are never asked for: they cannot stop a release', sorted(WORKFLOWS) == ['ci.yml', 'code-scanning.yml'])
check('C10 (1.86.16) a job GitHub still calls in_progress but that has its result counts as finished', decide(GREEN + [run('changes', 'in_progress', 'success')])[0] == 'ok')
check('C11 (1.86.16) and one like that which failed counts as failed', decide(GREEN + [run('changes', 'in_progress', 'failure')]) == ('fail', 'The tests failed on this commit: changes'))
print('\n%d/%d passed' % (sum(res), len(res)))
sys.exit(0 if all(res) else 1)
