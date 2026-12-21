#!/usr/bin/env python3
"""Keeps the code from overwriting itself (1.87.3). Fails when:
  S1 a style sheet sets something that a later rule with the same selector in the same file always replaces (dead layers: shell.css had
     78 of them, the page sheets 170). A later value an older browser may not understand (color-mix() and the like) is a fallback, so it stays.
  S2 a page's style sheet restyles a shared part (an ix- class or id) on its own, without anything of the page in the selector: that
     changes the shared part on that page only, and a fix to the shared part then misses it (Files' own "page is private" screen).
  S3 a PHP function is defined in two files, unless both are entry files that no other file loads (they never run together).
  S4 ESLint still checks the joined scripts with no-redeclare, so a function in one part can't silently replace one in another part.
  S5 the "this page is private" screen is built in one place only (shell.js, HUB.privateScreen).
It also proves its own rules on small made-up samples.   python3 tests/repo/structure_test.py"""
import glob, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.chdir(ROOT)
res = []
def check(name, ok, extra=''):
    res.append(bool(ok)); print(('PASS ' if ok else 'FAIL ') + name + ('' if ok or not extra else '  -> ' + str(extra)[:900]))


# ---------- S0: every style sheet closes what it opens, and has no text outside a rule ----------
def broken(src):
    t = re.sub(r'/\*.*?\*/', '', src, flags=re.S)
    t = re.sub(r'"(?:[^"\\]|\\.)*"|\'(?:[^\'\\]|\\.)*\'', '""', t)
    d = 0
    for line_no, line in enumerate(t.split('\n'), 1):
        for c in line:
            d += {'{': 1, '}': -1}.get(c, 0)
            if d < 0: return 'an extra } on line %d' % line_no
    return 'a { never closed' if d else ''

check('S0a a stray half of a rule (an extra closing brace) is found', broken('.a{color:red}\n  background:red}\n.b{x:y}') == 'an extra } on line 2' and broken('.a{content:"}"}') == '')
# ---------- CSS: rules with their @media/@supports context and their declarations ----------
def css_rules(src):
    src = re.sub(r'/\*.*?\*/', '', src, flags=re.S)
    out = []
    def walk(text, ctx):
        i = 0
        while i < len(text):
            j = text.find('{', i)
            if j < 0: return
            pre = text[i:j].strip().split(';')[-1].strip()
            depth, k = 1, j + 1
            while k < len(text) and depth:
                depth += {'{': 1, '}': -1}.get(text[k], 0); k += 1
            body = text[j + 1:k - 1]
            if pre.startswith('@keyframes') or pre.startswith('@font-face') or pre.startswith('@-webkit-keyframes'): pass
            elif pre.startswith('@'): walk(body, ctx + (re.sub(r'\s+', ' ', pre),))
            else:
                decls = []
                for d in re.split(r';(?![^(]*\))', body):
                    if ':' not in d: continue
                    p, v = d.split(':', 1)
                    decls.append((p.strip().lower(), v.strip(), bool(re.search(r'!\s*important\s*$', v))))
                out.append((ctx, re.sub(r'\s+', ' ', pre), decls))
            i = k
    walk(src, ())
    return out

MODERN = re.compile(r'color-mix\(|oklch\(|oklab\(|\blch\(|\blab\(|light-dark\(|\d(dvh|svh|lvh|cqw|cqh|cqi)\b|anchor\(|round\(|text-wrap|:has\(', re.I)

def dead_layers(src):
    rules, dead = css_rules(src), []
    for n, (ctx, sel, decls) in enumerate(rules):
        for p, v, imp in decls:
            for ctx2, sel2, decls2 in rules[n + 1:]:
                if sel2 != sel or ctx2 not in ((), ctx): continue
                if any(p2 == p and (imp2 or not imp) and not MODERN.search(v2) for p2, v2, imp2 in decls2):
                    dead.append('%s { %s: %s }' % (sel[:80], p, v[:40])); break
    return dead

check('S1a the dead-layer finder finds a replaced value, and keeps a fallback, an @media value and a stronger !important',
      dead_layers('.a{color:red;margin:0}.a{color:blue}') == ['.a { color: red }']
      and dead_layers('.a{color:#000}.a{color:color-mix(in srgb,red 50%,blue)}') == []
      and dead_layers('@media (max-width:9px){.a{color:red}}.b{}.a{margin:0}') == []
      and dead_layers('.a{color:red!important}.a{color:blue}') == []
      and dead_layers('@media print{.a{color:red}}.a{color:blue}') == ['.a { color: red }'])

SHEETS = sorted(f for f in glob.glob('src/web/**/*.css', recursive=True) + glob.glob('tools-src/src/**/*.css', recursive=True)
                if '/vendor/' not in f and '/designs' not in f and not f.startswith('src/web/tools/assets/'))
bad0 = {f: b for f in SHEETS for b in [broken(open(f, encoding='utf-8').read())] if b}
check('S0 every style sheet closes what it opens (a stray "}" makes the browser drop the rule after it)', not bad0, bad0)
bad = {f: d for f in SHEETS for d in [dead_layers(open(f, encoding='utf-8').read())] if d}
check('S1 no style sheet sets something a later rule with the same selector always replaces (%d sheets)' % len(SHEETS), not bad,
      '; '.join('%s: %d, first %s' % (f, len(d), d[0]) for f, d in bad.items()))


# ---------- S2: a page's style sheet only touches a shared part through something of its own ----------
def unscoped(sel):
    s = re.sub(r':(not|has|is|where)\((?:[^()]|\([^()]*\))*\)', '', sel)
    s = re.sub(r'\[[^\]]*\]', '', s); s = re.sub(r'::?[a-z-]+(\([^)]*\))?', '', s)
    toks = [t for t in re.findall(r'[.#][A-Za-z_][\w-]*|(?<![\w.#-])[a-z][a-z0-9]*', s) if t not in ('html', 'body')]
    return any('ix-' in t for t in toks) and all(t.startswith(('.ix-', '#ix-')) for t in toks)

check('S2a a bare shared part counts as reaching in; the same part under a page\'s own box does not',
      unscoped('#ix-private .ix-ico') and unscoped('html[data-ix-nav=top] .ix-pt') and not unscoped('.wpick .ix-apk') and not unscoped('#dlg .ix-srow>select'))

PAGE_SHEETS = ['src/web/home/assets/app.css', 'src/web/links/assets/links.css', 'src/web/info/assets/info.css', 'src/web/cards/assets/cards.css',
               'src/web/tasks/assets/tasks.css', 'src/web/files/assets/files.css', 'src/web/files/assets/share.css', 'src/web/files/assets/filecard.css',
               'tools-src/src/styles.css']
reach = []
for f in PAGE_SHEETS:
    for ctx, sel, decls in css_rules(open(f, encoding='utf-8').read()):
        if any(c.startswith('@media print') for c in ctx): continue   # printing a page may hide the bar
        reach += ['%s: %s' % (f.split('/')[-1], s.strip()) for s in sel.split(',') if unscoped(s.strip())]
check('S2 no page style sheet restyles a shared ix- part on its own (only inside something of the page, or for printing)', not reach, reach)


# ---------- S3: PHP functions ----------
php = sorted(glob.glob('src/**/*.php', recursive=True))
loaded = set()
for f in php:
    for m in re.finditer(r"require(?:_once)?\s*\(?\s*(?:__DIR__\s*\.\s*'([^']+)'|HUB_WEB\s*\.\s*'([^']+)')", open(f, encoding='utf-8').read()):
        target = os.path.normpath(os.path.join(os.path.dirname(f), m.group(1).lstrip('/'))) if m.group(1) else os.path.normpath('src/web/' + m.group(2).lstrip('/'))
        loaded.add(target)
where = {}
for f in php:
    for name in re.findall(r'^\s*function\s+([A-Za-z_]\w*)\s*\(', open(f, encoding='utf-8').read(), re.M):
        where.setdefault(name.lower(), []).append(f)
clash = {n: fs for n, fs in where.items() if len(set(fs)) > 1 and any(os.path.normpath(x) in loaded for x in fs)}
check('S3a the list of files other files load was read (boot, settings, files and tasks libraries among them)',
      {'src/web/hub/core/lib/backup.php', 'src/web/files/lib.php', 'src/web/tasks/lib.php', 'src/web/home/lib.php'} <= loaded, sorted(loaded)[:8])
check('S3 no PHP function is defined in two files that can run together', not clash, clash)


# ---------- S4: ESLint keeps the joined scripts free of a second function with the same name ----------
cfg = open('eslint.config.js', encoding='utf-8').read()
check('S4 ESLint checks src/web with no-redeclare, and the joined scripts (shell.js, shell-admin.js, app.js, tasks.js, links.js, info.js) are not ignored',
      "'no-redeclare': 'error'" in cfg and "files: ['src/web/**/*.js']" in cfg
      and not re.search(r"ignores:[^\]]*'src/web/hub/core/assets/shell(-admin)?\.js'", cfg))


# ---------- S5: one private screen ----------
own = [f for f in glob.glob('src/web/**/*.js', recursive=True) if 'id="ix-private"' in open(f, encoding='utf-8').read()
       and not f.startswith('src/web/hub/core/assets/shell') and not f.startswith('src/web/tools/')]
check('S5 only the shared bar builds the "this page is private" screen (HUB.privateScreen); no page writes its own', not own, own)

print('\n%d/%d passed' % (sum(res), len(res)))
sys.exit(0 if all(res) else 1)
