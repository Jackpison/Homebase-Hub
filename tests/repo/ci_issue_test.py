#!/usr/bin/env python3
"""scripts/ci/ci_issue.py, which tells the owner what a calendar run found: one issue per check, opened, commented on and closed, against a stand-in for GitHub.
  python3 tests/repo/ci_issue_test.py"""
import contextlib, io, json, os, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, 'scripts', 'ci'))
from ci_issue import body, log_of, main, state, why   # noqa: E402

res = []
def check(name, ok, extra=''):
    res.append(bool(ok)); print(('PASS ' if ok else 'FAIL ') + name + ('' if ok or not extra else '  -> ' + str(extra)[:500]))
def job(name, how, i=1): return {'id': i, 'name': name, 'conclusion': how}

LOG = '\n'.join('2026-12-22T19:30:00.123Z ' + x for x in ('##[group]Run python3', 'PASS a', 'FAIL b something broke  -> 3', '\x1b[31mgone\x1b[0m', '', 'FAILED TESTS:', '  import: FAIL b something broke', '  pages: TimeoutError: waited 8000 ms', 'Post job cleanup'))
check('I1 the reason is the list of failed tests, without the times GitHub puts in front', why(LOG) == ['import: FAIL b something broke', 'pages: TimeoutError: waited 8000 ms'], why(LOG))
check('I2 without that list, the failing lines, each once; without any, the end of the log', why('PASS a\nFAIL x -> 1\nFAIL x -> 1\nok') == ['FAIL x -> 1'] and why('one\ntwo') == ['one', 'two'])
W = 'browser tests (webkit'
check('I3 all of the check\'s jobs passed, one failed, none ran, or the run was stopped', [state(j, W)[0] for j in ([job(W + ', a)', 'success')], [job(W + ', a)', 'success'), job(W + ', b)', 'failure')], [job('browser tests (firefox, a)', 'failure'), job(W, 'skipped')], [job(W + ', a)', 'cancelled')])] == ['ok', 'bad', 'none', 'unknown'])
check('I4 a log cannot break out of the code block of the issue', body([job('x', 'failure')], {1: 'FAIL ```\n@everyone'}, 'u', 'd').count('```') == 2)

def play(jobs, issues):
    """Runs main() against a stand-in and returns what it wrote: [(what, data)]."""
    did = []
    def api(*a, data=None):
        path = a[-1]
        if data is not None: did.append((path.split('acme/site/')[1], data)); return '{}'
        if path.endswith('/jobs?per_page=100'): return json.dumps({'jobs': jobs})
        if '/issues?' in path: return json.dumps(issues)
        if path.endswith('/logs'): return LOG
        raise AssertionError(path)
    with contextlib.redirect_stdout(io.StringIO()): main(['--jobs', W, '--title', 'WebKit browser tests failed', '--label', 'browsers'], api, {'GH_REPO': 'acme/site', 'RUN_ID': '7'})
    return did
OPEN = [{'number': 40, 'title': 'Something else'}, {'number': 47, 'title': 'WebKit browser tests failed'}]
bad = [job(W + ', pages)', 'failure'), job(W + ', home)', 'success', 2)]
new = play(bad, OPEN[:1])
check('I5 a first failure opens an issue with its label, the failed job, the reason and the link to the run', [x[0] for x in new] == ['labels', 'issues'] and new[1][1]['labels'] == ['browsers'] and all(x in new[1][1]['body'] for x in (W + ', pages)', 'import: FAIL b something broke', 'actions/runs/7')) and 'home' not in new[1][1]['body'], new)
check('I6 a failure while the issue is open adds a comment to it, no second issue', [x[0] for x in play(bad, OPEN)] == ['issues/47/comments'])
check('I7 passing again closes the issue, with a comment', [(x[0], x[1].get('state')) for x in play([job(W + ', pages)', 'success')], OPEN)] == [('issues/47/comments', None), ('issues/47', 'closed')])
check('I8 passing with no open issue, a check that did not run, or a stopped run writes nothing', not play([job(W, 'success')], OPEN[:1]) and not play([job(W, 'skipped')], OPEN) and not play([job(W, 'cancelled')], OPEN))
check('I9 a job that stopped before its tests gives GitHub\'s own error line, without "Process completed"', why('ok\n##[error]the browser could not be installed\n##[error]Process completed with exit code 1.\nPost job cleanup.') == ['the browser could not be installed'])
def old_gh(*a, data=None):
    if '--allow-escape-sequences' in a: raise subprocess.CalledProcessError(1, 'gh', stderr='unknown flag')
    return 'the log'
def no_gh(*a, data=None): raise subprocess.CalledProcessError(1, 'gh', stderr='HTTP 410')
said = io.StringIO()
with contextlib.redirect_stdout(said): got = [log_of(lambda *a: ' '.join(a), 'p'), log_of(old_gh, 'p'), log_of(no_gh, 'p')]
check('I10 a log with colour codes is asked for in the way the new gh wants, an older gh works too, and a log that cannot be read is said so', got == ['--allow-escape-sequences p', 'the log', ''] and 'HTTP 410' in said.getvalue(), (got, said.getvalue()))
print('\n%d/%d passed' % (sum(res), len(res)))
sys.exit(0 if all(res) else 1)
