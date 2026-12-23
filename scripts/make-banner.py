#!/usr/bin/env python3
"""The project's banner, drawn from the website's fonts, icons and screenshots: python3 scripts/make-banner.py
Writes website/brand/social-preview.png (1280 x 640: the picture shown when someone shares a link) and
website/brand/banner.webp (twice that size: the top of the README). Run it after the screenshots or the number of tools changed.
Needs Playwright with Chromium."""
import ast, os, re
from PIL import Image
from playwright.sync_api import sync_playwright
from site_pages import NT, ROOT

W = os.path.join(ROOT, 'website')
SITE = open(os.path.join(ROOT, 'scripts', 'make-site.py'), encoding='utf-8').read()
ICONS = ast.literal_eval(re.search(r'(?ms)^ICONS = (\{.*?^\})', SITE).group(1))
PAGES = [('home', 'Home', 'Start page', '#ffb81f'), ('link', 'Links', 'Bookmarks', '#4a8dff'), ('note', 'Info', 'Notes', '#b26bff'), ('card', 'Cards', 'Bank cards', '#22c55e'),
         ('tasks', 'Tasks', 'Reminders', '#ff5a76'), ('folder', 'Files', 'Locked files', '#1cabf2'), ('tools', 'Tools', '%d tools' % NT, '#ff8a2b')]


def icon(n): return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">%s</svg>' % ICONS[n]


def page():
    tiles = ''.join('<div class="t" style="--c:%s"><i>%s</i><div><b>%s</b><span>%s</span></div></div>' % (c, icon(i), n, s) for i, n, s, c in PAGES)
    facts = ''.join('<li>%s%s</li>' % (icon(i), t) for i, t in [('server', 'Self-hosted'), ('check', 'No database'), ('code', 'Free and open source')])
    return '''<!doctype html><meta charset="utf-8"><base href="file://%s/"><style>
@font-face{font-family:M;src:url(fonts/manrope.woff2);font-weight:200 800}@font-face{font-family:B;src:url(fonts/bricolage-grotesque.woff2);font-weight:600 800}
*{box-sizing:border-box;margin:0}body{position:relative;width:1280px;height:640px;overflow:hidden;font-family:M;color:#f8f5ee;background:radial-gradient(60%% 80%% at 88%% 0,rgba(255,184,31,.26),transparent 70%%),radial-gradient(55%% 75%% at 0 100%%,rgba(122,82,255,.30),transparent 70%%),#07070c}
.l{position:absolute;left:56px;top:56px;width:600px}.n{display:flex;align-items:center;gap:16px;font:800 34px B;letter-spacing:-.02em}.n img{width:58px;height:58px}
h1{margin:34px 0 18px;font:800 65px/1.04 B;letter-spacing:-.04em}h1 span{display:block;background:linear-gradient(90deg,#ffb01f,#ff5a4f 45%%,#e0489b 72%%,#a55bff);-webkit-background-clip:text;background-clip:text;color:transparent;padding-bottom:.08em}
p{font-size:23px;line-height:1.4;color:#c9c5d6;white-space:nowrap}ul{display:flex;gap:24px;padding:0;margin-top:26px;list-style:none;font-weight:700;font-size:17px}li{display:flex;gap:8px;align-items:center}li svg{width:21px;height:21px;color:#ffc21a}
.f{position:absolute;left:728px;top:58px;width:760px;border-radius:18px;overflow:hidden;border:1px solid rgba(255,255,255,.2);box-shadow:0 40px 90px -20px #000,0 0 120px -30px rgba(255,184,31,.5)}.f img{display:block;width:100%%}
.p{position:absolute;left:664px;top:170px;width:156px;border-radius:26px;border:5px solid #1b1e29;box-shadow:0 26px 60px -8px #000;overflow:hidden}.p img{display:block;width:100%%}
.g{position:absolute;left:0;right:0;bottom:0;height:250px;background:linear-gradient(transparent,rgba(7,7,12,.94) 55%%)}
.r{position:absolute;left:40px;right:40px;bottom:34px;display:grid;grid-template-columns:repeat(7,1fr);gap:10px}
.t{display:flex;align-items:center;gap:11px;padding:13px 12px;border-radius:18px;border:1px solid color-mix(in srgb,var(--c) 45%%,transparent);background:linear-gradient(160deg,color-mix(in srgb,var(--c) 20%%,#12121b),#12121b 75%%)}
.t i{flex:none;display:grid;place-items:center;width:44px;height:44px;border-radius:13px;color:#fff;background:linear-gradient(160deg,color-mix(in srgb,var(--c) 88%%,#fff),color-mix(in srgb,var(--c) 80%%,#000))}.t svg{width:25px;height:25px}
.t b{display:block;font-size:19px;line-height:1.2}.t span{font-size:14px;color:#c0bccf;white-space:nowrap}
</style><div class="f"><img src="img/home-2.webp"></div><div class="g"></div><div class="p"><img src="img/m-tasks.webp"></div>
<div class="l"><div class="n"><img src="brand/logo-192.png">Homebase Hub</div><h1>Your whole day,<span>in one private place.</span></h1>
<p>A start page and everyday apps, on your own server.</p><ul>%s</ul></div><div class="r">%s</div>''' % (W, facts, tiles)


def main():
    big, tmp = os.path.join(W, 'brand', 'banner.webp'), os.path.join(ROOT, 'build', 'banner'); os.makedirs(os.path.dirname(tmp), exist_ok=True)
    with open(tmp + '.html', 'w', encoding='utf-8') as f: f.write(page())
    with sync_playwright() as p:
        b = p.chromium.launch(); pg = b.new_page(viewport={'width': 1280, 'height': 640}, device_scale_factor=2)
        pg.goto('file://' + tmp + '.html'); pg.evaluate('document.fonts.ready'); pg.screenshot(path=tmp + '.png'); b.close()
    im = Image.open(tmp + '.png').convert('RGB'); im.save(big, 'WEBP', quality=88, method=6)
    im.resize((1280, 640), Image.LANCZOS).save(os.path.join(W, 'brand', 'social-preview.png'), optimize=True)
    for f in ('.html', '.png'): os.remove(tmp + f)
    print('banner made:', ', '.join('%s %d KB' % (f, os.path.getsize(os.path.join(W, 'brand', f)) // 1024) for f in ('banner.webp', 'social-preview.png')))


if __name__ == '__main__': main()
