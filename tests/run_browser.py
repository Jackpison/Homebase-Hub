#!/usr/bin/env python3
"""The browser tests: the one list of them, and what runs them. CI, the monthly browser tests, tests/run_all.py and you all use this file, so a
new test is added in one place (GROUPS below; tests/repo/browser_groups_test.py fails until it is there).

  python3 tests/run_browser.py build/site-update-X.Y.Z.zip pages home            these groups, several tests at once, one after another group
  python3 tests/run_browser.py build/site-update-X.Y.Z.zip files_test search     single tests, by name
      --browser firefox|webkit    another engine (default chromium); a test that needs Chromium is left out and named
      -j 3                        how many at once (default 3; WebKit and Firefox 2: with three they missed timings on a busy machine)
      --retry                     a failed test runs once more, alone; passing then, it is named as shaky (CI does this)
  python3 tests/run_browser.py --groups push|full        the groups of a push, or all of them, as JSON (for CI's job list)
The website test needs the built website: python3 scripts/website/make-site.py --no-guide."""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tests', 'lib'))
import run_parallel   # noqa: E402

# Each group is one job in CI, and the jobs run side by side: keep them about equally long, and under 3 minutes of tests.
# A push runs PUSH; Monday and a run started by hand run every group.
GROUPS = {
    'pages': ['pages', 'nav', 'import', 'app', 'search', 'inert', 'settings', 'plain_http'],
    'home': ['home', 'a11y', 'settings_ui'],
    'settings': ['settings_look', 'polish', 'windows', 'updates', 'tasks_more', 'tabs_kit', 'cards_money', 'links_look', 'languages', 'help_languages'],
    'files': ['files', 'lock', 'tabs_lock', 'encrypt', 'passkey', 'share', 'push', 'offline', 'speed'],
    'tools': ['tools', 'tools_languages', 'website', 'importer', 'demo'],
    'designs': ['designs'],
}
PUSH = ['pages', 'home']
ALONE = {'speed', 'designs'}   # after the others, with the machine to itself: speed measures time, the designs are drawn by software
CHROMIUM = {'app', 'plain_http', 'settings', 'inert', 'passkey', 'share', 'push', 'offline', 'speed', 'designs'}   # these need something only Chromium offers to a test


def command(name, zip_path, browser, extra=()):
    target = 'build/site' if name == 'website' else zip_path
    return '%s|tests/browser/%s_test.py %s --browser %s%s' % (name.replace('_', ' '), name, target, browser, ''.join(' ' + x for x in extra))


def pick(words):
    """The tests for a mix of group names and test names, in order, each once."""
    out = []
    for w in words:
        w = w[:-5] if w.endswith('_test') else w
        names = GROUPS.get(w) or [w]
        for n in names:
            if not any(n in g for g in GROUPS.values()): sys.exit('No browser test or group called "%s". Groups: %s' % (w, ', '.join(GROUPS)))
            if n not in out: out.append(n)
    return out


def main(argv):
    if argv[:1] == ['--groups'] and argv[1:] and argv[1] in ('push', 'full'):
        print(json.dumps(PUSH if argv[1] == 'push' else list(GROUPS), separators=(',', ':'))); return 0
    browser, jobs, retry, words, extra = 'chromium', 0, [], [], []
    it = iter(argv)
    for a in it:
        if a == '--browser': browser = next(it, '')
        elif a == '-j': jobs = int(next(it, '3'))
        elif a == '--retry': retry = ['--retry', '1']
        elif a == '--full': extra = ['--full']   # the designs test, all of them drawn
        else: words.append(a)
    if not words or browser not in ('chromium', 'firefox', 'webkit'): sys.exit(__doc__)
    names = pick(words[1:] or list(GROUPS))
    left_out = [n for n in names if browser != 'chromium' and n in CHROMIUM]
    if left_out: print('Chromium only, left out: ' + ', '.join(left_out), flush=True)
    names = [n for n in names if n not in left_out]
    together, alone = [n for n in names if n not in ALONE], [n for n in names if n in ALONE]
    bad = 0
    if together: bad |= run_parallel.main(['-j', str(jobs or (3 if browser == 'chromium' else 2))] + retry + [command(n, words[0], browser) for n in together])
    if alone: bad |= run_parallel.main(['-j', '1'] + retry + [command(n, words[0], browser, extra) for n in alone])
    return bad


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
