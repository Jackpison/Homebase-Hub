#!/usr/bin/env python3
"""Everything is in the folder of its subject: the build scripts, the unit tests, and the list of server files in AGENTS.md."""
import glob, os, re, subprocess, sys
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
bad = 0
def check(name, ok, why=''):
    global bad
    print(('PASS ' if ok else 'FAIL ') + name + ('' if ok else '  -> %s' % (why,))); bad += not ok
def names(*p): return sorted(f for f in os.listdir(os.path.join(ROOT, *p)) if f != '__pycache__')
read = lambda f: open(os.path.join(ROOT, f), encoding='utf-8', errors='replace').read()

check('FO1 every script is in the folder of its job (scripts/app, ci, release, website)', names('scripts') == ['app', 'ci', 'release', 'website'], names('scripts'))
unit = names('tests', 'unit'); own = [x for x in unit if os.path.isdir(os.path.join(ROOT, 'tests', 'unit', x))]
check('FO2 every unit test is in the folder of its subject, where run.php finds it', own == ['backup', 'notifications', 'pages', 'security', 'site', 'updates']
      and [x for x in unit if x not in own] == ['lib.php', 'run.php', 'telegram_stub.php'], unit)

gone = []
for f in subprocess.run(['git', 'ls-files'], cwd=ROOT, capture_output=True, text=True, check=True).stdout.split('\n'):
    if not re.search(r'\.(py|md|yml|js|mjs|json|sh|php|txt|toml|neon|conf)$|Dockerfile$', f) or re.search(r'CHANGELOG\.md$|package-lock|^src/web/tools/assets/|/lang/|folders_test', f) or not os.path.isfile(os.path.join(ROOT, f)): continue
    for m in re.finditer(r'(?<![\w./-])(scripts/[\w/-]+\.(?:py|mjs)|tests/(?:unit|repo|lib|server|browser)/[\w/-]+\.(?:py|php|sh))(?![\w])', read(f)):
        if not m.group(1).endswith('/x_test.py') and not os.path.isfile(os.path.join(ROOT, m.group(1))): gone.append('%s names %s' % (f, m.group(1)))
check('FO3 no file names a script or a test that is not there (a move must change every mention)', not gone, gone)

guide = read('AGENTS.md'); part = guide[guide.index('### The server files by subject'):guide.index('## Rules')]
listed = re.findall(r'`([\w-]+\.php)`', part); have = [os.path.basename(f) for f in glob.glob(os.path.join(ROOT, 'src/web/hub/core/lib/*.php'))]
check('FO4 every server file is in the list by subject in AGENTS.md, once', sorted(listed) == sorted(have), sorted(set(listed) ^ set(have)))
sys.exit(1 if bad else 0)
