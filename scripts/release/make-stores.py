#!/usr/bin/env python3
"""Makes the folders the app stores ask for, from deploy/ (nothing is sent anywhere; you hand them in yourself).
    python3 scripts/release/make-stores.py [out folder, default build/stores]
  umbrel/homebase-hub/        for a pull request to getumbrel/umbrel-apps: the image is pinned by the digest of this version's published image
  casaos/Apps/HomebaseHub/    for a pull request to IceWhaleTech/CasaOS-AppStore, with its icon and pictures
  unraid/                     the content of a public repository of its own, for the form at ca.unraid.net/submit/new
Run it after the release of this version is out: the Umbrel folder needs the published image. Needs Pillow."""
import json, os, re, shutil, sys, urllib.request
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
IMAGE, RAW = 'jackpison/homebase-hub', 'https://raw.githubusercontent.com/Jackpison/Homebase-Hub/main/'
CASA = 'https://cdn.jsdelivr.net/gh/IceWhaleTech/CasaOS-AppStore@main/Apps/HomebaseHub/'
SHOTS = ('home-1', 'links', 'info', 'tasks')
PROFILE = """<?xml version="1.0" encoding="utf-8"?>
<CommunityApplications>
  <Profile>Homebase Hub: links, notes, cards, tasks, encrypted files and tools on your own server.</Profile>
  <Icon>%s</Icon>
  <WebPage>https://jackpison.github.io/Homebase-Hub/</WebPage>
</CommunityApplications>
"""


def read(*p):
    with open(os.path.join(ROOT, *p), encoding='utf-8') as f: return f.read()


def write(p, text):
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, 'w', encoding='utf-8') as f: f.write(text)


def no_notes(text):
    """Without the lines at the top that are for this repository only."""
    return re.sub(r'\A(?:#[^\n]*\n)+', '', text)


def digest(tag):
    """The digest of the published image for every processor (its index), from ghcr.io."""
    with urllib.request.urlopen('https://ghcr.io/token?scope=repository:%s:pull' % IMAGE, timeout=30) as r: token = json.load(r)['token']
    rq = urllib.request.Request('https://ghcr.io/v2/%s/manifests/%s' % (IMAGE, tag), method='HEAD', headers={'Authorization': 'Bearer ' + token, 'Accept': 'application/vnd.oci.image.index.v1+json'})
    with urllib.request.urlopen(rq, timeout=30) as r: d = r.headers['Docker-Content-Digest']
    if not re.fullmatch(r'sha256:[0-9a-f]{64}', d or ''): sys.exit('No digest for %s:%s' % (IMAGE, tag))
    return d


def umbrel(out, ver, pin):
    d = os.path.join(out, 'umbrel', 'homebase-hub')
    write(os.path.join(d, 'umbrel-app.yml'), no_notes(read('deploy', 'umbrel', 'umbrel-app.yml')))
    tag = 'ghcr.io/%s:%s' % (IMAGE, ver)
    write(os.path.join(d, 'docker-compose.yml'), no_notes(read('deploy', 'umbrel', 'docker-compose.yml')).replace(tag + '\n', tag + '@' + pin + '\n'))
    write(os.path.join(d, 'data', 'site', '.gitkeep'), '')


def casaos(out, ver):
    d = os.path.join(out, 'casaos', 'Apps', 'HomebaseHub'); t = no_notes(read('deploy', 'casaos', 'docker-compose.yml'))
    t = t.replace('homebase-hub:latest', 'homebase-hub:' + ver)
    t = t.replace(RAW + 'src/web/hub/core/assets/brand/logo-512.png', CASA + 'icon.png')
    t = t.replace('thumbnail: ' + RAW + 'website/img/home-1.webp', 'thumbnail: ' + CASA + 'thumbnail.png')
    t = re.sub(r'(  screenshot_link:\n)(?:    - [^\n]*\n)+', lambda m: m.group(1) + ''.join('    - %sscreenshot-%d.png\n' % (CASA, i + 1) for i in range(len(SHOTS))), t)
    write(os.path.join(d, 'docker-compose.yml'), t)
    shutil.copy(os.path.join(ROOT, 'src/web/hub/core/assets/brand/logo-512.png'), os.path.join(d, 'icon.png'))
    for i, n in enumerate(SHOTS):
        with Image.open(os.path.join(ROOT, 'website', 'img', n + '.webp')) as im: im = im.convert('RGB')
        im.thumbnail((1280, 1280)); im.save(os.path.join(d, 'screenshot-%d.png' % (i + 1)), optimize=True)
        if i == 0: im.thumbnail((784, 784)); im.save(os.path.join(d, 'thumbnail.png'), optimize=True)


def unraid(out):
    d = os.path.join(out, 'unraid')
    write(os.path.join(d, 'templates', 'homebase-hub.xml'), read('deploy', 'unraid', 'homebase-hub.xml').replace('Homebase-Hub/main/deploy/unraid/homebase-hub.xml', 'unraid-templates/main/templates/homebase-hub.xml'))
    write(os.path.join(d, 'ca_profile.xml'), PROFILE % (RAW + 'src/web/hub/core/assets/brand/logo-512.png'))
    write(os.path.join(d, 'README.md'), '# Unraid templates\n\nThe Unraid template of [Homebase Hub](https://github.com/Jackpison/Homebase-Hub). Help: [issues](https://github.com/Jackpison/Homebase-Hub/issues).\n')
    shutil.copy(os.path.join(ROOT, 'LICENSE'), os.path.join(d, 'LICENSE'))


def main():
    out = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'build', 'stores'))
    ver = re.search(r"define\('HUB', '([^']+)'\)", read('src', 'web', 'hub', 'core', 'lib', 'boot.php')).group(1)
    casaos(out, ver); unraid(out)
    try: pin = digest(ver)
    except OSError as e: sys.exit('The CasaOS and Unraid folders are in %s. Umbrel needs the published image %s:%s: %s' % (out, IMAGE, ver, e))
    umbrel(out, ver, pin); print('The folders for version %s are in %s' % (ver, out))


if __name__ == '__main__': main()
