#!/usr/bin/env python3
"""Print the GitHub release notes of one version, its CHANGELOG.md section and which file is for whom: python3 scripts/release/release-notes.py 1.38.0"""
import os, re, sys
ver = sys.argv[1].lstrip('v')
FILES = '''---

### Downloads

- **Already running Homebase Hub:** no download needed. Open *Settings > Updates* in your site.
- **Web hosting (cPanel and others):** *Homebase-Hub-X.Y.Z (web hosting, zip)*, which downloads as `site-update-X.Y.Z.zip`. Upload it to your domain's folder, extract it there and open your domain.
- **Docker, on a server or Raspberry Pi:** `compose.yaml`, put it in an empty folder, run `docker compose up -d` there and open `http://your-server:8080`. Already running it? `docker compose pull && docker compose up -d`.
- **Windows or Mac:** the same `compose.yaml` with Docker Desktop, then open `http://localhost:8080`.
- **A fresh server with Ubuntu 24.04+ or Debian 13+:** `install.sh`, read it, then run `sudo bash install.sh hub.example.com` with your domain, or `sudo bash install.sh --lan` on a home network.
- **Unraid:** search for *Homebase-Hub* in the *Apps* tab.
- **The guide, to read offline:** `Homebase-Hub-Guide.pdf`.

Other systems (Synology, TrueNAS, CasaOS, Proxmox, YunoHost) are in the [Install guide](https://jackpison.github.io/Homebase-Hub/install/). Something does not work, or is a feature missing? Please [open an issue](https://github.com/Jackpison/Homebase-Hub/issues/new/choose).

The SHA-256 checksum of the zip is in `site-update-X.Y.Z.zip.sha256`.
'''
t = open(os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), 'CHANGELOG.md'), encoding='utf-8').read()
m = re.search(r'^## ' + re.escape(ver) + r'\b[^\n]*\n(.*?)(?=^---\s*$|^## )', t, re.M | re.S)
if not m: sys.exit('No section for version ' + ver)
print('## Changelog ' + ver + '\n' + m.group(1).strip() + '\n')
print(FILES.replace('X.Y.Z', ver))
