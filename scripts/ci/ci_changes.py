#!/usr/bin/env python3
"""Decides what a CI run does (ci.yml, job "changes"). Prints lines for $GITHUB_OUTPUT, and a summary in plain words on the run's page:
  code=true|false      false when only documents changed: the browser tests skip. Any doubt (a new branch, no base) means true.
  full=true|false      true on Monday and when started by hand: every group of browser tests, the update tests and the web servers too
  groups=[...]         the groups of browser tests to run (tests/run_browser.py)
Reads EVENT, BEFORE (push) and BASE (pull request) from the environment.
Documents: *.md outside src/, except CHANGELOG.md (the release check reads it), and .github/ISSUE_TEMPLATE/. The website is not a document:
the Website workflow runs no tests."""
import json, os, re, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, 'tests'))
from run_browser import GROUPS, PUSH   # noqa: E402


def is_doc(path):
    if path.startswith('.github/ISSUE_TEMPLATE/'): return True
    return path.endswith('.md') and not path.startswith('src/') and os.path.basename(path) != 'CHANGELOG.md'


def code_changed(files):
    """files: changed paths, or None when they could not be listed (then run everything)."""
    return True if not files else not all(is_doc(f) for f in files)


def is_full(event):
    return event in ('workflow_dispatch', 'schedule')


def groups(full, files=None):
    """The groups for this run. A push runs PUSH, and the website's group too when the website changed: nothing else tests it."""
    if full: return list(GROUPS)
    site = any(f.startswith('website/') or f in ('scripts/website/make-site.py', 'scripts/website/site_pages.py') for f in files or [])
    return PUSH + (['tools'] if site else [])


def changed_files(env=os.environ):
    event = env.get('EVENT', '')
    base = env.get('BASE', '') if event == 'pull_request' else env.get('BEFORE', '') if event == 'push' else ''
    if not re.fullmatch(r'[0-9a-f]{40}', base or '') or set(base) == {'0'}: return None   # a new branch, a full run, no base
    try:
        subprocess.run(['git', 'cat-file', '-e', base + '^{commit}'], check=True, capture_output=True)
        out = subprocess.run(['git', 'diff', '--name-only', base, 'HEAD'], check=True, capture_output=True, text=True).stdout
    except subprocess.CalledProcessError:
        return None
    return [f for f in out.splitlines() if f.strip()]


if __name__ == '__main__':
    files = changed_files(); full = is_full(os.environ.get('EVENT', '')); code = full or code_changed(files); todo = groups(full, files)
    print('code=%s\nfull=%s\ngroups=%s' % (str(code).lower(), str(full).lower(), json.dumps(todo, separators=(',', ':'))))
    said = ['### What this run does', '', '- Quick checks, and the build on every supported PHP: always',
            '- Browser tests (Chromium): ' + (', '.join(todo) if code else 'none, only documents changed'),
            '- Updates, hostile zips and every web server: ' + ('yes' if full else 'no (they run every Monday, and when CI is started by hand)')]
    if os.environ.get('GITHUB_STEP_SUMMARY'): open(os.environ['GITHUB_STEP_SUMMARY'], 'a').write('\n'.join(said) + '\n')
    print('Changed: %s' % ('(could not tell: run everything)' if files is None else ', '.join(files[:20]) or '(nothing)'), file=sys.stderr)
