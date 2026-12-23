#!/usr/bin/env python3
"""Lists what CodeQL found, one line for each finding with where its data comes from, and fails when there is any.

  python3 scripts/ci_codeql.py <folder with .sarif files, or one such file>

CodeQL uploads its findings to Security > Code scanning and ends green whatever it found, so nobody sees them in the run.
Code scanning (code-scanning.yml) runs this after it. No file to read is a failure too: that is not "nothing found"."""
import glob, json, os, sys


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


def main(where):
    files = [where] if os.path.isfile(where) else sorted(glob.glob(os.path.join(where, '**', '*.sarif'), recursive=True)) if where else []
    if not files:
        print('::error title=CodeQL::no result file in "%s"' % where); return 1
    found = [f for p in files for f in findings(json.load(open(p, encoding='utf-8')))]
    for rule, at, text, src in found:
        path, line = at.rsplit(':', 1)
        print('::error file=%s,line=%s,title=%s::%s' % (path, line, rule, text))
        print('%s  %s  %s' % (at, rule, text))
        for s in src: print('    comes from ' + s)
    print('%d finding(s) in %d file(s)' % (len(found), len(files)))
    return 1 if found else 0


if __name__ == '__main__':
    if len(sys.argv) != 2: sys.exit(__doc__)
    sys.exit(main(sys.argv[1]))
