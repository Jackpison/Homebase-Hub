"""The invented example data (demo_data.json) for the website pictures (scripts/website/screenshots.py) and the live demo (scripts/website/make-demo.py)."""
import datetime
import json
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
TILES = ['#e5484d', '#3b82f6', '#8b5cf6', '#10b981', '#f59e0b', '#ec4899', '#06b6d4', '#f97316', '#6366f1', '#14b8a6']
FONTS = ('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf')


def load():
    with open(os.path.join(HERE, 'demo_data.json'), encoding='utf-8') as f: return json.load(f)


def links(icons):
    """The links, each with a small coloured tile (its first letter) written into the folder `icons`, where Fetch Icons saves them."""
    from PIL import Image, ImageDraw, ImageFont
    os.makedirs(icons, exist_ok=True); data = load()['links']
    font = next((f for f in FONTS if os.path.isfile(f)), None)
    for x in [x for t in data['tabs'] for c in t['categories'] for x in c['links']]:
        name = re.sub(r'[^a-z0-9]', '', x['title'].lower()) + '.png'
        im = Image.new('RGBA', (64, 64), (0, 0, 0, 0)); dr = ImageDraw.Draw(im)
        dr.rounded_rectangle((2, 2, 62, 62), radius=16, fill=TILES[sum(map(ord, x['title'])) % len(TILES)])
        if font: dr.text((32, 33), x['title'][0].upper(), font=ImageFont.truetype(font, 34), fill='white', anchor='mm')
        im.save(os.path.join(icons, name)); x['icon'] = 'icons/' + name
    return data


def tasks(today):
    """The tasks, due around `today`."""
    return [dict(t, due=(today + datetime.timedelta(days=t['due'])).isoformat()) for t in load()['tasks']]
