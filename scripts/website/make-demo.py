#!/usr/bin/env python3
"""The live demo on the website: python3 scripts/website/make-demo.py site-update-X.Y.Z.zip build/site
Writes build/site/demo: the app from that zip, run entirely in the visitor's browser by a service worker (website/demo/sw.js) with PHP compiled
for the browser (WordPress Playground, in website/demo/package.json). There is no server, and every visitor has their own copy with invented data.
The PHP and HTML files go into one file, site.json, which the service worker reads; all other files are the ones from the zip.
Run scripts/website/make-site.py first: it empties build/site."""
import base64, hashlib, json, os, re, shutil, subprocess, sys, tempfile, zipfile
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC, LIB = os.path.join(ROOT, 'website', 'demo'), os.path.join(ROOT, 'tests', 'lib')
sys.path.insert(0, LIB)
import demo_data   # noqa: E402

TEXT = ('.php', '.html', '.json', '.md', '.txt')                     # what the PHP code reads itself
SKIP = re.compile(r'(^|/)(\.htaccess|sw\.js|share-sw\.js|offline-sw\.js)$')   # the demo has one service worker; the app's own would take its pages away
PHP = os.path.join('node_modules', '@php-wasm', 'web-8-4', 'asyncify')


def read(*p):
    with open(os.path.join(*p), encoding='utf-8') as f: return f.read()


def main(zip_path, site):
    out = os.path.join(os.path.abspath(site), 'demo'); shutil.rmtree(out, ignore_errors=True); os.makedirs(out)
    if not os.path.isdir(os.path.join(SRC, 'node_modules')): subprocess.run(['npm', 'ci', '--ignore-scripts', '--no-audit', '--no-fund'], cwd=SRC, check=True)
    text, names, dirs, csp = {}, [], set(), {}
    with zipfile.ZipFile(zip_path) as z:
        ver = re.search(rb"define\('HUB', '([\d.]+)'\)", z.read('web/hub/core/lib/boot.php')).group(1).decode()
        for n in z.namelist():
            if n.endswith('/'): dirs.add(n.rstrip('/')); continue
            if '..' in n.split('/') or n.startswith('/'): sys.exit('A strange name in the zip: ' + n)
            b = z.read(n)
            if n.endswith('.htaccess') and (m := re.search(rb'Content-Security-Policy "([^"]+)"', b)): csp[n.split('/')[1]] = m.group(1).decode()   # the policy the page has on a real site
            if SKIP.search(n): continue
            if n.endswith(TEXT) and '/assets/' not in n.replace('web/hub/core/assets/', ''): text[n] = b.decode('utf-8')
            elif '/tools/assets/' not in n: names.append(n)
            if not n.endswith(('.php', '.html', '.md', '.txt')):
                f = os.path.join(out, n); os.makedirs(os.path.dirname(f), exist_ok=True)
                with open(f, 'wb') as w: w.write(b)
    with tempfile.TemporaryDirectory() as t:
        data = demo_data.load(); data['links'] = demo_data.links(t)
        icons = {'web/hub/media/links/icons/' + f: base64.b64encode(open(os.path.join(t, f), 'rb').read()).decode() for f in sorted(os.listdir(t))}
    seed = {f: read(LIB, f) for f in ('seed_demo.php', 'seed_visits.php', 'seed_home.php')}
    # the scripts read the site's folder from the command line; here seed.php sets it, and loads them one after another
    seed.update({'seed.php': read(SRC, 'seed.php'), 'data.json': json.dumps(data, ensure_ascii=False)})
    pack = json.dumps({'text': text, 'seed': seed, 'icons': icons, 'names': names, 'dirs': sorted(dirs)}, ensure_ascii=False, separators=(',', ':'))
    with open(os.path.join(out, 'site.json'), 'w', encoding='utf-8') as w: w.write(pack)
    wasm = next(os.path.join(d, f) for d, _, fs in os.walk(os.path.join(SRC, PHP)) for f in fs if f == 'php_8_4.wasm')
    shutil.copyfile(wasm, os.path.join(out, 'php.wasm'))
    build = ver + '-' + hashlib.sha256((pack + read(SRC, 'sw.js') + read(SRC, 'package-lock.json')).encode()).hexdigest()[:8]
    subprocess.run([os.path.join(SRC, 'node_modules', '.bin', 'esbuild'), 'sw.js', '--bundle', '--minify', '--format=iife', '--platform=browser', '--legal-comments=eof', '--log-level=error', '--define:import.meta.url=self.location.href',
                    '--define:__BUILD__=' + json.dumps(build), '--define:__WASM_SIZE__=%d' % os.path.getsize(wasm), '--define:__CSP__=' + json.dumps(csp)]
                   + ['--external:' + m for m in ('fs', 'path', 'worker_threads', 'events', 'tls', 'net', 'crypto')] + ['--outfile=' + os.path.join(out, 'demo-sw.js')], cwd=SRC, check=True)
    for f in ('loader.js', 'demo.css', 'demo-bar.js', 'demo-bar.css'): shutil.copy(os.path.join(SRC, f), out)
    # every address of the app starts the demo when the service worker is not there yet (a first visit, a shared link)
    first = read(SRC, 'start.html'); pages = ['index.html', 'start.html'] + [n for n in text if n.endswith('/index.html')] + ['web/home/index.html']
    for n in pages:
        f = os.path.join(out, n); os.makedirs(os.path.dirname(f), exist_ok=True)
        with open(f, 'w', encoding='utf-8') as w: w.write(first.replace('{{ROOT}}', '../' * n.count('/') or './'))
    print('demo %s: %d files in site.json (%d KB), %d start pages' % (build, len(text), len(pack) // 1024, len(pages)))


if __name__ == '__main__':
    if len(sys.argv) != 3: sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
