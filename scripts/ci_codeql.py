#!/usr/bin/env python3
"""Lists what CodeQL found, one line for each finding with where its data comes from, and fails when there is any.

  python3 scripts/ci_codeql.py <folder with .sarif files, or one such file>

CodeQL uploads its findings to Security > Code scanning and ends green whatever it found, so nobody sees them in the run.
Code scanning (code-scanning.yml) runs this after it. No file to read is a failure too: that is not "nothing found"."""
import glob, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# findings somebody looked at and tested: (rule, file, words of the line it points at, why it is safe). Anything else in that file still counts.
REVIEWED = [
    ('js/xss-through-dom', 'src/web/info/assets/info.js', 'bx.el.prev.innerHTML=on?(ta.value.trim()?rich(ta.value)',
     'the note preview: rich() escapes every word before it adds its own tags; pages_test.py P98 feeds it hostile notes'),
]


def spot(loc):
    p = loc.get('physicalLocation', {})
    return '%s:%s' % (p.get('artifactLocation', {}).get('uri', '?'), p.get('region', {}).get('startLine', '?'))


def findings(data):
    """[(rule, file:line, message, [where the data comes from])], each source once."""
    out = []
    for run in data.get('runs', []):
        for r in run.get('results', []):
            src = []
            for flow in r.get('codeFlows', []):
                for t in flow.get('threadFlows', []):
                    first = spot(t['locations'][0]['location']) if t.get('locations') else ''
                    if first and first not in src: src.append(first)
            out.append((r.get('ruleId', '?'), spot((r.get('locations') or [{}])[0]), r.get('message', {}).get('text', '').split('\n')[0], src))
    return out


def reviewed(rule, at, root=ROOT):
    path, line = at.rsplit(':', 1)
    for r, p, words, why in REVIEWED:
        if (rule, path) != (r, p) or not line.isdigit(): continue
        text = open(os.path.join(root, p), encoding='utf-8').read().split('\n')
        if int(line) <= len(text) and words in text[int(line) - 1]: return why
    return ''


def main(where, root=ROOT):
    files = [where] if os.path.isfile(where) else sorted(glob.glob(os.path.join(where, '**', '*.sarif'), recursive=True)) if where else []
    if not files:
        print('::error title=CodeQL::no result file in "%s"' % where); return 1
    found = [f for p in files for f in findings(json.load(open(p, encoding='utf-8')))]
    new = [f for f in found if not reviewed(f[0], f[1], root)]
    for rule, at, _, _ in found:
        if reviewed(rule, at, root): print('%s  %s  looked at before: %s' % (at, rule, reviewed(rule, at, root)))
    for rule, at, text, src in new:
        path, line = at.rsplit(':', 1)
        print('::error file=%s,line=%s,title=%s::%s' % (path, line, rule, text))
        print('%s  %s  %s' % (at, rule, text))
        for s in src: print('    comes from ' + s)
    print('%d finding(s) to fix, %d looked at before, in %d result file(s)' % (len(new), len(found) - len(new), len(files)))
    return 1 if new else 0


if __name__ == '__main__':
    if len(sys.argv) != 2: sys.exit(__doc__)
    sys.exit(main(sys.argv[1]))
