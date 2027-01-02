#!/usr/bin/env python3
"""scripts/ci/ci_codeql.py, which makes a CodeQL finding fail the Code scanning run instead of only showing it under Security.
  python3 tests/repo/ci_codeql_test.py"""
import contextlib, io, json, os, sys, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, 'scripts', 'ci'))
from ci_codeql import REVIEWED, main   # noqa: E402

res = []
def check(name, ok, extra=''):
    res.append(bool(ok)); print(('PASS ' if ok else 'FAIL ') + name + ('' if ok or not extra else '  -> ' + str(extra)[:500]))


def at(path, line): return {'physicalLocation': {'artifactLocation': {'uri': path}, 'region': {'startLine': line}}}


def run(results, name='js.sarif', notes=()):
    with tempfile.TemporaryDirectory() as d:
        if results is not None: json.dump({'runs': [{'results': results, 'invocations': [{'toolExecutionNotifications': list(notes)}]}]}, open(os.path.join(d, name), 'w'))
        out = io.StringIO()
        with contextlib.redirect_stdout(out): code = main(d)
        return code, out.getvalue()


one = {'ruleId': 'py/x', 'message': {'text': 'Something leaks.\nMore'}, 'locations': [at('tests/a.py', 7)],
       'codeFlows': [{'threadFlows': [{'locations': [{'location': at('tests/b.py', 3)}, {'location': at('tests/a.py', 7)}]}]}] * 2}
check('Q1 nothing found passes', run([])[0] == 0, run([]))
code, out = run([one])
check('Q2 a finding fails, and the run names the file, the line, the rule and where the data comes from (once)',
      code == 1 and '::error file=tests/a.py,line=7,title=py/x::Something leaks.' in out and out.count('comes from tests/b.py:3') == 1, out)
check('Q3 no result file is a failure, not "nothing found"', run(None)[0] == 1 and main('') == 1)
rule, path, words, why = REVIEWED[0]
line = next(i for i, x in enumerate(open(os.path.join(ROOT, path), encoding='utf-8').read().split('\n'), 1) if words in x)
mk = lambda r, n: {'ruleId': r, 'message': {'text': 'm'}, 'locations': [at(path, n)]}
check('Q4 a finding that was looked at passes, with its reason; the same rule on another line, or another rule on that line, does not',
      run([mk(rule, line)])[0] == 0 and why in run([mk(rule, line)])[1] and run([mk(rule, line + 1)])[0] == 1 and run([mk('js/other', line)])[0] == 1)
gone = [r[1] for r in REVIEWED if r[2] not in open(os.path.join(ROOT, r[1]), encoding='utf-8').read() or len(r[3]) < 20]
check('Q5 every reviewed line still exists and says why it is safe', not gone, gone)
note = lambda level: {'level': level, 'locations': [at('src/a.js', 45)], 'message': {'text': 'A parse error occurred: `Unexpected token`. Check the syntax.'}}
code, out = run([], notes=[note('warning')])
check('Q6 a file CodeQL could not read fails the run and is named; its list of files it did read does not', code == 1 and 'src/a.js:45  A parse error occurred' in out and run([], notes=[note('none'), note('note')])[0] == 0, out)
print('\n%d/%d passed' % (sum(res), len(res))); sys.exit(0 if all(res) else 1)
