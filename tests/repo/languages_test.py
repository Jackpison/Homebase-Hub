#!/usr/bin/env python3
"""The languages (1.89.21): one file per language in src/web/hub/core/assets/lang/, the English text as the key.
  * the list in the shell (LANGS), the list in PHP (HUB_LANGS) and the files name the same languages
  * every file can be read the way the page reads it, has the same lines, and keeps the filled-in words, <b> and the right number of plural forms
  * every line is still a text of the site, and every text given to tr() with plain words has a line
    python3 tests/repo/languages_test.py"""
import glob, json, os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, 'tests', 'lib'))
from helpers import Checks
check = Checks()
os.chdir(ROOT)
def read(p): return open(p, encoding='utf-8').read()

js = re.search(r"var LANGS = '([^']+)'", read('src/web/hub/core/assets/shell/12-language.js')).group(1).split()
php = re.findall(r"'([\w-]+)'", re.search(r'const HUB_LANGS = \[([^\]]+)\]', read('src/web/hub/core/lib/settings.php')).group(1))
files = sorted(os.path.basename(f)[:-3] for f in glob.glob('src/web/hub/core/assets/lang/*'))
check('L1 the page, the server and the files list the same %d languages' % len(js), js == php and sorted(js) == files, (js, php, files))

D, broken = {}, []
for c in files:
    t = read('src/web/hub/core/assets/lang/%s.js' % c)
    try: D[c] = json.loads(t[t.index('{'):t.rindex('}') + 1])   # what 12-language.js does
    except ValueError as e: broken.append((c, str(e)))
check('L2 every language file can be read', not broken, broken)

FORMS = {'pl': ['one', 'few', 'many'], 'uk': ['one', 'few', 'many'], 'ru': ['one', 'few', 'many'], 'cs': ['one', 'few', 'other'], 'ro': ['one', 'few', 'other']}
for c in ('id', 'vi', 'th', 'ja', 'ko', 'zh-Hans', 'zh-Hant'): FORMS[c] = ['other']
keys = [k for k in D['sv'] if k != '_forms']
marks = lambda x: set(re.findall(r'\{\w+\}', x))
bad = []
for c, d in D.items():
    want = FORMS.get(c, ['one', 'other'])
    if d.get('_forms') != want: bad.append((c, '_forms', d.get('_forms')))
    diff = set(keys) ^ (set(d) - {'_forms'})
    if diff: bad.append((c, 'lines', sorted(diff)[:5]))
    for k in keys:
        v = d.get(k, '')
        if not v.strip(): bad.append((c, 'empty', k)); continue
        got = v.split('|')
        if len(got) != (len(want) if '|' in k else 1): bad.append((c, 'forms', k, v))
        if any(marks(g) != marks(k.split('|')[-1]) for g in got): bad.append((c, 'filled-in words', k, v))
        if v.count('<b>') != k.count('<b>') or re.search(r'<(?!/?b>)', v): bad.append((c, 'tags', k, v))
check('L3 every language has the same %d lines, with their filled-in words, tags and plural forms' % len(keys), not bad, bad[:6])

src = '\n'.join(read(f) for f in glob.glob('src/web/**/*.js', recursive=True) + glob.glob('src/web/**/*.php', recursive=True) + glob.glob('src/web/*/index.html')
                if '/assets/lang/' not in f and '/tools/assets/' not in f and '/designs' not in f)
plain = src.replace("\\'", "'")
gone = [k for k in keys if not any(q + k + e in plain for q in '\'"`>' for e in '\'"`<') and not re.search(r'\b' + re.escape(k) + r':\s*[{\[]', plain)]   # Weight: { … } in the converter
check('L4 every line is a text the site still shows', not gone, gone)

used = set()
for f in ('src/web/hub/core/assets/shell.js', 'src/web/home/assets/app.js'):
    for m in re.finditer(r"\b(?:tr|msgP)\((?:'((?:\\.|[^'\\])*)'|\"((?:\\.|[^\"\\])*)\")\s*[,)]", read(f)):
        used.add((m.group(1) or m.group(2) or '').replace("\\'", "'"))
LATER = {'Welcome!', 'Choose a password to begin.', 'Password (at least 8 characters)', 'Site Name', 'Create My Site', 'Later', 'Use at least 8 characters.', 'Could not save.'}   # the first set-up: before a language can be chosen
missing = sorted(u for u in used if re.search('[A-Za-z]{2}', u) and u not in keys and u not in LATER)
check('L5 every text given to tr() in the bar and on Home has a line in the languages (%d texts)' % len(used), not missing, missing)
sys.exit(check.done())
