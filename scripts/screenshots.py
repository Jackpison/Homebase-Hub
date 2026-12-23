#!/usr/bin/env python3
"""Screenshots of the real app with demo data: python3 scripts/screenshots.py build/site-update-X.Y.Z.zip OUTDIR [--webp]
--webp also writes them into website/img as WebP (with the cut-out versions the pages use).
Needs PHP and Playwright with Chromium. Pages load only from the local test server."""
import sys, os, io, time, json, subprocess, shutil, zipfile, urllib.request, http.cookiejar, re, datetime, http.server
os.environ['PHP_CLI_SERVER_WORKERS']='6'
from playwright.sync_api import sync_playwright
UA='Mozilla/5.0 (X11; Linux x86_64) HomebaseShots/1.0'; PW='correct horse battery staple'
ZIP=sys.argv[1]; OUT=sys.argv[2]; os.makedirs(OUT,exist_ok=True)
D='/tmp/shotsite3'; shutil.rmtree(D,ignore_errors=True); os.makedirs(D); zipfile.ZipFile(ZIP).extractall(D)
# HUB_TRUSTED_PROXY with the header in ctx(): the pictures of Settings say HTTPS is on, as it is on a real site
php=subprocess.Popen(['php','-S','127.0.0.1:8140','-t',D],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,env=dict(os.environ,HUB_TRUSTED_PROXY='127.0.0.1')); time.sleep(1)
B='http://127.0.0.1:8140'; cj=http.cookiejar.CookieJar(); op=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj)); csrf=''
def call(a,b=None):
    rq=urllib.request.Request(B+'/web/hub/core/api.php?action='+a,data=json.dumps(b).encode() if b is not None else None,headers={'User-Agent':UA,'Content-Type':'application/json','X-Hub-CSRF':csrf},method='POST' if b is not None else 'GET')
    return json.loads(op.open(rq).read())
def post(path,b):
    rq=urllib.request.Request(B+path,data=json.dumps(b).encode(),headers={'User-Agent':UA,'Content-Type':'application/json','X-Hub-CSRF':csrf,'X-Requested-With':'bookmarks'},method='POST'); return json.loads(op.open(rq).read())
call('state'); t=open(D+'/site-data/core/SETUP-CODE.php').read().replace('<?php','')
code=re.search(r'([A-Z0-9]{4}(?:-[A-Z0-9]{4})+|[A-Z0-9]{8,})',t).group(1)
r=call('setup',{'code':code,'password':PW}); csrf=r.get('csrf') or call('state')['csrf']
links={'tabs': [{'id': 'main', 'title': 'Links', 'categories': [{'title': 'Mail', 'links': [{'title': 'Gmail', 'url': 'https://mail.google.com'}, {'title': 'Outlook', 'url': 'https://outlook.com'}, {'title': 'iCloud Mail', 'url': 'https://icloud.com/mail'}, {'title': 'Proton Mail', 'url': 'https://proton.me/mail'}]}, {'title': 'Social Media', 'links': [{'title': 'YouTube', 'url': 'https://youtube.com'}, {'title': 'Reddit', 'url': 'https://reddit.com'}, {'title': 'Mastodon', 'url': 'https://mastodon.social'}, {'title': 'Bluesky', 'url': 'https://bsky.app'}, {'title': 'Facebook', 'url': 'https://facebook.com'}, {'title': 'Instagram', 'url': 'https://instagram.com'}]}, {'title': 'Shopping', 'links': [{'title': 'Amazon', 'url': 'https://amazon.com'}, {'title': 'Etsy', 'url': 'https://etsy.com'}, {'title': 'eBay', 'url': 'https://ebay.com'}]}, {'title': 'AI', 'links': [{'title': 'Claude', 'url': 'https://claude.ai'}, {'title': 'Gemini', 'url': 'https://gemini.google.com'}, {'title': 'ChatGPT', 'url': 'https://chatgpt.com'}]}, {'title': 'Forums', 'links': [{'title': 'GitHub', 'url': 'https://github.com'}, {'title': 'Hacker News', 'url': 'https://news.ycombinator.com'}, {'title': 'Lobsters', 'url': 'https://lobste.rs'}, {'title': 'Stack Overflow', 'url': 'https://stackoverflow.com'}, {'title': 'XDA Forums', 'url': 'https://xda-developers.com'}]}, {'title': 'Web', 'links': [{'title': 'Wikipedia', 'url': 'https://wikipedia.org'}, {'title': 'Archive.org', 'url': 'https://archive.org'}, {'title': 'Can I Use', 'url': 'https://caniuse.com'}]}, {'title': 'Cloud', 'links': [{'title': 'Drive', 'url': 'https://drive.google.com'}, {'title': 'Dropbox', 'url': 'https://dropbox.com'}, {'title': 'Mega', 'url': 'https://mega.nz'}, {'title': 'pCloud', 'url': 'https://pcloud.com'}]}, {'title': 'Hosting', 'links': [{'title': 'Cloudflare', 'url': 'https://cloudflare.com'}, {'title': 'Namecheap', 'url': 'https://namecheap.com'}, {'title': 'Hetzner', 'url': 'https://hetzner.com'}, {'title': 'DigitalOcean', 'url': 'https://digitalocean.com'}, {'title': 'Porkbun', 'url': 'https://porkbun.com'}]}, {'title': 'Server', 'links': [{'title': 'Router', 'url': 'http://192.168.1.1'}, {'title': 'Media Server', 'url': 'http://192.168.1.30'}, {'title': 'Printer', 'url': 'http://192.168.1.20'}]}, {'title': 'Bank', 'links': [{'title': 'Example Bank', 'url': 'https://example.com/bank'}, {'title': 'Example Card', 'url': 'https://example.com/card'}]}, {'title': 'Government', 'links': [{'title': 'Tax Portal', 'url': 'https://example.com/tax'}, {'title': 'Driving Licence', 'url': 'https://example.com/licence'}, {'title': 'Passport Office', 'url': 'https://example.com/passport'}, {'title': 'Council Services', 'url': 'https://example.com/council'}]}]}, {'id': 'tools', 'title': 'Tools', 'categories': [{'title': 'Dev Tools', 'links': [{'title': 'Regex101', 'url': 'https://regex101.com'}, {'title': 'JSON Crack', 'url': 'https://jsoncrack.com'}, {'title': 'Excalidraw', 'url': 'https://excalidraw.com'}]}, {'title': 'Design', 'links': [{'title': 'Figma', 'url': 'https://figma.com'}, {'title': 'Coolors', 'url': 'https://coolors.co'}]}]}, {'id': 'media', 'title': 'Media', 'categories': [{'title': 'Music', 'links': [{'title': 'Bandcamp', 'url': 'https://bandcamp.com'}, {'title': 'Radio Garden', 'url': 'https://radio.garden'}]}, {'title': 'Video', 'links': [{'title': 'Vimeo', 'url': 'https://vimeo.com'}, {'title': 'Twitch', 'url': 'https://twitch.tv'}]}]}, {'id': 'misc', 'title': 'Misc', 'categories': [{'title': 'Learning', 'links': [{'title': 'Khan Academy', 'url': 'https://khanacademy.org'}, {'title': 'Coursera', 'url': 'https://coursera.org'}]}, {'title': 'Maps and Travel', 'links': [{'title': 'OpenStreetMap', 'url': 'https://openstreetmap.org'}, {'title': 'Wikivoyage', 'url': 'https://wikivoyage.org'}]}]}, {'id': 'priv', 'title': 'Private', 'private': True, 'categories': [{'title': 'Accounts', 'links': [{'title': 'Bank', 'url': 'https://example.com/bank'}, {'title': 'Health Portal', 'url': 'https://example.com/health'}]}]}]}
# Demo icons: the sandbox has no internet for Fetch Icons, so each link gets a small coloured tile with its first letter, saved where Fetch Icons saves them
from PIL import Image, ImageDraw, ImageFont
IC = D + '/web/hub/media/links/icons'; os.makedirs(IC, exist_ok=True)
TILES = ['#e5484d', '#3b82f6', '#8b5cf6', '#10b981', '#f59e0b', '#ec4899', '#06b6d4', '#f97316', '#6366f1', '#14b8a6']
FNT = next((f for f in ('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf') if os.path.isfile(f)), None)
for t in links['tabs']:
    for c in t['categories']:
        for l in c['links']:
            name = re.sub(r'[^a-z0-9]', '', l['title'].lower()) + '.png'
            col = TILES[sum(map(ord, l['title'])) % len(TILES)]
            im = Image.new('RGBA', (64, 64), (0, 0, 0, 0)); dr = ImageDraw.Draw(im); dr.rounded_rectangle((2, 2, 62, 62), radius=16, fill=col)
            if FNT: dr.text((32, 33), l['title'][0].upper(), font=ImageFont.truetype(FNT, 34), fill='white', anchor='mm')
            im.save(IC + '/' + name); l['icon'] = 'icons/' + name
print('links',post('/web/links/api.php?action=save',{'data':links}).get('ok'))
today=datetime.date.today(); d=lambda n:(today+datetime.timedelta(days=n)).isoformat()
tasks=[{'name':'Renew domain name','due':d(12),'repeat':{'n':1,'unit':'year'},'price':1199,'cur':'INR','cat':'Website','pay':'Card'},
 {'name':'Pay hosting','due':d(3),'repeat':{'n':1,'unit':'month'},'price':499,'cur':'INR','cat':'Website','pay':'Card'},
 {'name':'Back up photos','due':d(0),'repeat':{'n':1,'unit':'week'},'cat':'Home'},
 {'name':'Change smoke alarm batteries','due':d(40),'repeat':{'n':6,'unit':'month'},'cat':'Home'},
 {'name':'Library books due','due':d(-2),'repeat':{'n':0,'unit':'none'},'cat':'Errands'},
 {'name':'Music streaming','due':d(8),'repeat':{'n':1,'unit':'month'},'price':119,'cur':'INR','cat':'Subscriptions','pay':'Card'},
 {'name':'Car insurance','due':d(55),'repeat':{'n':1,'unit':'year'},'price':18500,'cur':'INR','cat':'Car','pay':'Bank transfer'},
 {'name':'Dentist check-up','due':d(21),'repeat':{'n':6,'unit':'month'},'cat':'Health'},
 {'name':'Cloud storage','due':d(16),'repeat':{'n':1,'unit':'month'},'price':75,'cur':'INR','cat':'Subscriptions','pay':'Card'}]
print('tasks',post('/web/tasks/api.php',{'action':'save','tasks':tasks,'rev':0}).get('ok'))
print(subprocess.run(['php',os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'tests', 'lib', 'seed_demo.php'),D],capture_output=True,text=True).stdout.strip())
# Home's widgets (1.51): a countdown, a pinned note, World Clock and Weather. The forecast is written as if the server had saved it,
# so nothing asks Open-Meteo.
HOME_SEED = r'''
require $argv[1] . '/web/home/lib.php';
$info = hub_read_guarded(hub_dir('info') . '/info.php'); $tab = $info['tabs'][0]; $box = $tab['boxes'][0];
$d = fn($n) => date('Y-m-d', strtotime("$n days"));
$s = load_site();
$s['widgets'] = clean_widgets(['style' => $argv[2], 'clock' => true, 'list' => array_map(fn($id) => ['id' => $id, 'on' => true], ['today', 'countdown', 'weather', 'note', 'calendar', 'worldclock', 'quote', 'tools', 'pad']),
  'countdown' => ['name' => 'Goa Trip', 'date' => $d(12)], 'note' => ['tab' => $tab['id'], 'box' => $box['id']],
  'zones' => [['tz' => 'Europe/London', 'name' => 'London'], ['tz' => 'America/New_York', 'name' => 'New York']], 'weather' => ['town' => 'Bengaluru', 'unit' => 'c']]);
write_json(SITE_FILE, clean_site($s));
$days = [[$d(0), 29, 19, 'Partly cloudy', 'partly'], [$d(1), 27, 19, 'Rain', 'rain'], [$d(2), 28, 18, 'Mostly clear', 'sun']];
write_json(weather_file(), ['key' => 'bengaluru|c', 'town' => 'bengaluru', 'place' => ['name' => 'Bengaluru, Karnataka', 'lat' => 12.97, 'lon' => 77.59], 'saved' => time() + 86400,
  'data' => ['temp' => 27, 'text' => 'Partly cloudy', 'pic' => 'partly', 'day' => true, 'place' => 'Bengaluru, Karnataka', 'unit' => '°C', 'saved' => time() + 86400,
             'days' => array_map(fn($x) => ['date' => $x[0], 'max' => $x[1], 'min' => $x[2], 'text' => $x[3], 'pic' => $x[4]], $days)]]);
pad_write("Ask about the rent receipt.");
'''
CLOUD_SEED = r'''
require $argv[1] . '/web/home/lib.php'; require_once $argv[1] . '/web/hub/core/lib/cloud.php';
$d = cl_load();
cl_save(array_merge($d, ['type' => 's3', 'url' => 'https://s3.eu-central-003.backblazeb2.com', 'region' => 'eu-central-003', 'bucket' => 'my-homebase-backups', 'user' => 'example-access-key', 'pass' => 'example-secret-key',
  'dir' => 'Homebase Hub', 'every' => 1, 'keep' => 14, 'on' => true, 'last' => time() - 3600, 'lastName' => 'homebase-hub-backup-' . date('Y-m-d') . '.enc.json', 'lastSize' => 27300000, 'error' => '']));
'''
VISITS = r'''
require $argv[1] . '/web/links/lib.php';
$d = hub_read_guarded(hub_dir('links') . '/bookmarks.php');
foreach (['https://news.ycombinator.com' => 14, 'https://github.com' => 23, 'https://www.wikipedia.org' => 6, 'https://stackoverflow.com' => 9, 'https://www.openstreetmap.org' => 3, 'http://192.168.1.1' => 4, 'https://bandcamp.com' => 2] as $u => $n)
    for ($i = 0; $i < $n; $i++) visits_add($u, 'shot' . $i, $d, false, time() - 3600 * $i);
'''
subprocess.run(['php', '-r', VISITS, '--', D], check=True)
def home_seed(style): subprocess.run(['php', '-r', HOME_SEED, '--', D, style], check=True)
cookies=[{'name':c.name,'value':c.value,'domain':'127.0.0.1','path':'/'} for c in cj]
def snap(pg,name,url=None,wait=1800,click=None,full=False):
    if url: pg.goto(B+url,wait_until='domcontentloaded'); pg.reload(wait_until='domcontentloaded')
    pg.wait_for_timeout(wait)
    if click:
        try: pg.locator(click).first.click(timeout=4000); pg.wait_for_timeout(1200)
        except Exception as e: print('  click failed',name,str(e)[:80])
    pg.screenshot(path=f'{OUT}/{name}.png',full_page=full); print(name)
def waitjs(pg, expr, timeout=20000):
    """Waits until a JavaScript expression is true: it polls evaluate(), because the pages' security policy refuses Playwright's string waits."""
    end = time.time() + timeout / 1000
    while time.time() < end:
        try:
            if pg.evaluate(expr): return True
        except Exception: pass
        pg.wait_for_timeout(500)
    raise Exception('waited for: ' + expr[:80])
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox'])
    def ctx(w,h,theme):
        c=b.new_context(user_agent=UA,viewport={'width':w,'height':h},device_scale_factor=1,timezone_id='Asia/Kolkata',extra_http_headers={'X-Forwarded-Proto':'https'}); c.add_cookies(cookies)
        c.add_init_script("try{localStorage.setItem('ix-seen-ver','%s');localStorage.setItem('hub-theme','%s')}catch(e){}" % (re.search(r'(\d+\.\d+\.\d+)',os.path.basename(ZIP)).group(1),theme))
        c.route('**/*',lambda r: r.continue_() if r.request.url.startswith(B) or r.request.url.startswith('data:') else r.abort()); return c
    for theme in ('dark','light'):
        pg=ctx(1440,900,theme).new_page(); s='' if theme=='dark' else '-light'
        snap(pg,'links'+s,'/web/links/'); snap(pg,'info'+s,'/web/info/'); snap(pg,'cards'+s,'/web/cards/'); snap(pg,'tasks'+s,'/web/tasks/')
        if theme=='dark':
            snap(pg,'info-doc','/web/info/',click='text=Trip Notes')
            # Links > Import Bookmarks with a preview of a Chrome export
            pg.goto(B+'/web/links/',wait_until='domcontentloaded'); pg.wait_for_timeout(1500)
            pg.evaluate("document.querySelector('#importBmBtn').click()"); pg.wait_for_selector('#impDlg[open]')
            pg.set_input_files('#impFile',os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'tests','fixtures','bookmarks','chrome.html')); pg.wait_for_timeout(800)
            pg.screenshot(path=f'{OUT}/links-import.png'); print('links-import')
            snap(pg,'tasks-calendar','/web/tasks/',click='#stats [data-view="cal"]')
            snap(pg,'tasks-analytics','/web/tasks/',click='#stats [data-view="an"]')
            snap(pg,'tools','/web/tools/')
            for n,h in [('general','general'),('appearance','look'),('presets','themes'),('colors','colors'),('security','security'),('telegram','telegram'),('backup','backup'),('updates','updates'),('health','health'),('features','features')]:
                snap(pg,'s-'+n,'/web/settings/#'+h)
            lt=ctx(1440,900,'light').new_page()   # the light copies now: the Cloud Backup below would make Health ask for a schedule
            for n,h in (('general','general'),('appearance','look'),('telegram','telegram'),('backup','backup'),('health','health')): snap(lt,'s-'+n+'-light','/web/settings/#'+h)
            lt.context.close()
            # (1.79.5, 1.79.6) Cloud Backup to an S3 bucket, made-up values written as a save would (the server refuses to save an address it cannot reach from here):
            # the card starts folded, and opens as a short list with Edit
            subprocess.run(['php','-r',CLOUD_SEED,'--',D],check=True)
            pg.goto(B+'/web/settings/#backup',wait_until='domcontentloaded'); pg.wait_for_selector('#ix-clexp',state='attached',timeout=20000); pg.wait_for_timeout(600)
            pg.click('#ix-clexp'); pg.wait_for_selector('#ix-cloud .ix-clsum',timeout=15000); pg.wait_for_timeout(600)
            pg.evaluate("document.querySelector('#ix-cloud .ix-bkw').scrollIntoView({block:'start'})"); pg.wait_for_timeout(500)
            pg.screenshot(path=f'{OUT}/s-cloud.png'); print('s-cloud')
        else:
            snap(pg,'tools-light','/web/tools/')
        # Search with a word typed (results from every page), and Cards as a Wallet
        pg.goto(B+'/web/links/',wait_until='domcontentloaded'); pg.wait_for_timeout(1500); pg.keyboard.press('Control+k'); pg.wait_for_timeout(500)
        pg.keyboard.type('cloud',delay=60); pg.wait_for_timeout(1500); pg.screenshot(path=f'{OUT}/search{s}.png'); print('search'+s)
        snap(pg,'cards-wallet'+s,'/web/cards/',click='button:has-text("Wallet")'); pg.click('button:has-text("Table")'); pg.wait_for_timeout(500)
    # Home (1440 x 683, as on the website): the Glass Dock with Today open, Glance and Expand, and what a visitor sees
    # Home shows the time: photograph it at a quarter to eight in the evening (India), not at whatever time this runs
    EVENING=datetime.datetime.combine(today, datetime.time(19, 42), tzinfo=datetime.timezone(datetime.timedelta(hours=5, minutes=30)))
    def evening(c): c.clock.install(time=EVENING); return c
    def photo(c, n): c.add_init_script('Math.random = () => %s' % n); return c   # which starter photo Home picks: .5 the forest lake, .9 the mountains
    hc=ctx(1440,683,'dark'); hc.add_init_script("try{sessionStorage.setItem('hl-welcomed','1');localStorage.setItem('tools.v3',JSON.stringify({recent:['pdf-merge','image-resize','qr-generator','pdf-sign']}))}catch(e){}")
    hp=photo(evening(hc),.9).new_page(); home_seed('dock')
    snap(hp,'home-1','/web/home/',click='#wChips [data-w=today]')
    home_seed('glance'); photo(hc,.5); snap(hp,'home-2','/web/home/')
    vc=b.new_context(user_agent=UA,viewport={'width':1440,'height':683},device_scale_factor=1,timezone_id='Asia/Kolkata')
    vc.add_init_script("try{sessionStorage.setItem('hl-welcomed','1');document.cookie='hl_seen=0;path=/'}catch(e){}"); vc.route('**/*',lambda r: r.continue_() if r.request.url.startswith(B) or r.request.url.startswith('data:') else r.abort())
    vp=evening(vc).new_page(); vp.goto(B+'/web/home/',wait_until='domcontentloaded'); vp.wait_for_timeout(800); vp.click('#nextBg'); snap(vp,'home-3',wait=2500)
    home_seed('dock')
    m=ctx(390,844,'dark').new_page()
    m.context.add_init_script("try{sessionStorage.setItem('hl-welcomed','1')}catch(e){}"); photo(evening(m.context),.9)
    for n,u in [('m-home','/web/home/'),('m-links','/web/links/'),('m-tasks','/web/tasks/'),('m-info','/web/info/'),('m-cards','/web/cards/'),('m-files','/web/files/'),('m-settings','/web/settings/#general'),('m-tools','/web/tools/')]: snap(m,n,u)
    # ---- 1.60: the settings of every page, edit mode, the login window, new tools (dark) ----
    def item(pg, label):   # presses a page's menu item (the pencil menu or the edit bar both use these buttons)
        pg.evaluate("(l) => document.querySelector('[data-hub=\"item\"][data-hub-label=\"' + l + '\"]').click()", label); pg.wait_for_timeout(1200)
    def shot(pg, name, full=False): pg.screenshot(path=f'{OUT}/{name}.png', full_page=full); print(name)
    for theme in ('dark', 'light'):
        sx = '' if theme == 'dark' else '-light'; pg = ctx(1440, 900, theme).new_page()
        for app, label in [('links', 'Links Settings'), ('info', 'Info Settings'), ('cards', 'Cards Settings'), ('tasks', 'Tasks Settings')]:
            pg.goto(B + '/web/' + app + '/', wait_until='domcontentloaded'); pg.wait_for_timeout(1800); item(pg, label); shot(pg, app + '-settings' + sx)
        if theme == 'dark':
            pg.goto(B + '/web/cards/', wait_until='domcontentloaded'); pg.wait_for_timeout(1800); item(pg, 'Holders'); shot(pg, 'cards-holders')
            pg.goto(B + '/web/cards/', wait_until='domcontentloaded'); pg.wait_for_timeout(1800); item(pg, 'Banks'); shot(pg, 'cards-banks')
            # the pencil menu, then editing with the edit bar at the bottom
            pg.goto(B + '/web/links/', wait_until='domcontentloaded'); pg.wait_for_timeout(1800); pg.locator('[data-ix=account]:visible').first.click(); pg.wait_for_timeout(600); shot(pg, 'links-menu')
            pg.locator('#ix-pop button').first.click(); pg.wait_for_timeout(1400); pg.hover('#ix-ebar .ix-eb >> nth=0'); pg.wait_for_timeout(400); shot(pg, 'links-edit')
            pg.goto(B + '/web/cards/', wait_until='domcontentloaded'); pg.wait_for_timeout(1800); pg.locator('[data-ix=account]:visible').first.click(); pg.wait_for_timeout(500); pg.locator('#ix-pop button').first.click(); pg.wait_for_timeout(1400); shot(pg, 'cards-edit')
            # Tools: a section, calculators, documents, presets and both layouts
            T = B + '/web/tools/'
            def tool(i, w=2200): pg.goto(T + '#/', wait_until='domcontentloaded'); pg.wait_for_timeout(500); pg.goto(T + '#/tool/' + i); pg.wait_for_timeout(w)
            pg.goto(T + '#/s/calculators', wait_until='domcontentloaded'); pg.wait_for_timeout(2000); shot(pg, 'tools-calculators')
            tool('loan-emi'); shot(pg, 'tools-emi')
            tool('sip-calculator'); shot(pg, 'tools-sip')
            pg.evaluate("localStorage.removeItem('tools.invoice.v1')"); tool('invoice-generator')
            for l, v in [('Business Name', 'Sharma Traders'), ('Tax ID', '27AAAAA0000A1Z5'), ('Phone', '+91 98765 43210'), ('Email', 'accounts@sharmatraders.in'), ('Customer Name', 'Mehta & Sons'),
                         ('Customer Tax ID', '27BBBBB1111B1Z6'), ('Description 1', 'Steel rods, 12 mm'), ('Quantity 1', '10'), ('Rate 1', '450')]: pg.get_by_label(l, exact=True).fill(v)
            pg.locator('#root textarea').first.fill('14, Market Road\nPune 411001'); pg.locator('#root textarea').nth(1).fill('22, Station Road\nMumbai 400001')
            pg.get_by_role('button', name='Add Item', exact=True).click(); pg.get_by_label('Description 2', exact=True).fill('Delivery'); pg.get_by_label('Rate 2', exact=True).fill('500')
            pg.get_by_label('Split the tax into two halves').check(); pg.get_by_label('Payment Details or Notes').fill('Bank: HDFC Bank, A/c 50100123456789, IFSC HDFC0001234')
            pg.evaluate('document.activeElement.blur(); scrollTo(0, 0)'); pg.wait_for_timeout(400); shot(pg, 'tools-invoice')
            with pg.expect_download() as dl: pg.get_by_role('button', name='Download PDF', exact=True).click()
            pdf = f'{OUT}/invoice.pdf'; shutil.copy(dl.value.path(), pdf)
            if shutil.which('pdftoppm'): subprocess.run(['pdftoppm', '-r', '110', '-png', '-singlefile', '-f', '1', '-l', '1', pdf, f'{OUT}/tools-invoice-pdf'], check=False); print('tools-invoice-pdf')
            tool('text-compare'); pg.get_by_label('Original text').fill('Dear Ravi,\nThe meeting is on Monday at 10 am.\nPlease bring the reports.\nThanks'); pg.get_by_label('Changed text').fill('Dear Ravi,\nThe meeting is on Tuesday at 11 am.\nPlease bring the reports and the budget.\nThanks,\nAsha'); pg.wait_for_timeout(700); shot(pg, 'tools-compare')
            tool('qr-generator'); pg.fill('#root input[type=url]', 'https://example.com/hello'); pg.wait_for_timeout(400)
            with pg.expect_download() as dl: pg.get_by_role('button', name='Download PNG', exact=True).click()
            qr = f'{OUT}/qr-in.png'; shutil.copy(dl.value.path(), qr)
            pg.get_by_role('button', name='Save as Preset', exact=True).click(); pg.get_by_label('Preset name').fill('Black and White'); pg.get_by_role('button', name='Save', exact=True).click(); pg.wait_for_timeout(800)
            tool('pdf-sign'); pg.get_by_role('button', name='Type', exact=True).click(); pg.get_by_label('Your name', exact=True).fill('Asha Rao'); pg.wait_for_timeout(300)
            pg.get_by_role('button', name='Save as Preset', exact=True).click(); pg.get_by_label('Preset name').fill('My Signature'); pg.get_by_role('button', name='Save', exact=True).click(); pg.wait_for_timeout(4700)   # the message fades first
            pg.evaluate("document.querySelector('#root .pbar').scrollIntoView({block: 'center'})"); pg.wait_for_timeout(300); shot(pg, 'tools-preset')
            pg.goto(T + '#/settings'); pg.wait_for_timeout(1800); shot(pg, 'tools-settings')
            pg.get_by_role('button', name='Tabs on Top', exact=True).click(); pg.wait_for_timeout(400); tool('loan-emi'); shot(pg, 'tools-tabs')
            pg.goto(T + '#/settings'); pg.get_by_role('button', name='Side Menu', exact=True).click(); pg.wait_for_timeout(300)
            # Home Settings and the Widgets window (Home photographed in the evening, as above)
            hp2 = evening(ctx(1440, 900, 'dark')).new_page(); hp2.goto(B + '/web/home/', wait_until='domcontentloaded'); hp2.wait_for_timeout(2500)
            # Home loads its settings when you choose from its menu, so go through the corner menu as a person does
            hp2.click('[data-ix=corner]'); hp2.wait_for_timeout(500); hp2.locator('#ix-pop button', has_text='Home Settings').click(); hp2.wait_for_timeout(1300); shot(hp2, 'home-settings')
            hp2.goto(B + '/web/home/', wait_until='domcontentloaded'); hp2.wait_for_timeout(2500); hp2.click('[data-ix=corner]'); hp2.wait_for_timeout(500)
            hp2.locator('#ix-pop button', has_text='Edit This Page').click(); hp2.wait_for_timeout(1500); item(hp2, 'Widgets'); shot(hp2, 'home-widgets')
            # the login window, as a visitor sees it, on a computer and a phone
            for w, h, n in [(1440, 900, 'login'), (390, 844, 'm-login')]:
                lc = b.new_context(user_agent=UA, viewport={'width': w, 'height': h}, device_scale_factor=1 if w > 500 else 2, timezone_id='Asia/Kolkata')
                lc.route('**/*', lambda r: r.continue_() if r.request.url.startswith(B) or r.request.url.startswith('data:') else r.abort())
                lp = lc.new_page(); lp.goto(B + '/web/links/', wait_until='domcontentloaded'); lp.wait_for_timeout(1500)
                lp.evaluate("setTimeout(() => HUB.login(), 0); 0"); lp.wait_for_timeout(1000); shot(lp, n)
    # ---- 1.61 and 1.62: the passphrase and Security, Files, Files Settings, the calendar link, Info Undo (dark). Last, because setting the
    # passphrase locks Cards and the private tabs for the pictures that come after it. ----
    PASS = 'a passphrase for the pictures 61'
    fx = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'tests', 'fixtures')
    fb = lambda n: open(os.path.join(fx, n), 'rb').read()
    pg = ctx(1440, 900, 'dark').new_page()
    # (1.78.2) the passphrase is a three-step Stepper in Security > Lock Private Data (1.86.0): Passphrase -> Confirm It's You (sets it) -> Recovery Key
    pg.goto(B + '/web/settings/#security/data-protection'); pg.wait_for_selector('#ix-en1', timeout=20000)
    pg.fill('#ix-en1', PASS); pg.fill('#ix-en2', PASS); pg.check('#ix-eack'); pg.click('#ix-encst .ix-st-next')
    pg.wait_for_selector('#ix-epw', state='visible', timeout=10000); pg.fill('#ix-epw', PW); pg.click('#ix-encst .ix-st-next')
    waitjs(pg, "fetch('/web/hub/core/api.php?action=sv_get', {credentials: 'same-origin'}).then(r => r.json()).then(j => !!(j.pp && j.vault))", 60000)
    snap(pg, 's-encryption', '/web/settings/#security/data-protection', full=True)
    snap(pg, 's-security', '/web/settings/#security'); snap(pg, 's-passkeys', '/web/settings/#security/password', full=True)
    # Files: a few files with real-looking names, a folder, a star and a share link
    pg.goto(B + '/web/files/', wait_until='domcontentloaded'); waitjs(pg, "!!(window.__files && __files.state().started)")
    def clean(pg):   # let the message fade and hide the Transfers panel, so the picture shows the page
        pg.wait_for_timeout(4500); pg.evaluate("(() => { const u = document.getElementById('ups'); if (u) u.hidden = true; })()")
    def up(name, data, mime): pg.set_input_files('#pick', {'name': name, 'mimeType': mime, 'buffer': data})
    up('Rent agreement.pdf', fb('fixture-3pages.pdf'), 'application/pdf')
    pg.wait_for_selector('#ix-skp', timeout=20000); pg.fill('#ix-skp', PASS); pg.check('#ix-skk'); pg.click('#ix-skg'); pg.wait_for_selector('#list .row .nm[title="Rent agreement.pdf"]', timeout=30000)
    up('Passport scan.pdf', fb('fixture-2pages.pdf'), 'application/pdf'); up('Holiday photo.png', fb('fixture-image.png'), 'image/png')
    up('Router settings.txt', b'Router: 192.168.1.1\nWi-Fi: Homebase-5G\nBackup the config every month.\n', 'text/plain'); up('Invoice 1042.pdf', fb('fixture-2pages.pdf'), 'application/pdf')
    pg.wait_for_selector('#list .row .nm[title="Invoice 1042.pdf"]', timeout=30000); pg.wait_for_timeout(800)
    def scene(sky, low, hill, sun):   # a drawn landscape, so the pictures show real thumbnails and no one's photo
        im = Image.new('RGB', (1200, 860)); dr = ImageDraw.Draw(im)
        for y in range(860): dr.line((0, y, 1200, y), fill=tuple(int(sky[k] + (low[k] - sky[k]) * y / 620) if y < 620 else low[k] for k in range(3)))
        dr.ellipse((800, 150, 960, 310), fill=sun)
        for q, pts in enumerate(([(0, 430), (380, 560), (820, 690), (1200, 760)], [(1200, 520), (760, 640), (300, 760), (0, 830)])):
            dr.polygon(pts + ([(1200, 860), (0, 860)] if q == 0 else [(0, 860), (1200, 860)]), fill=tuple(int(v * (1 - .32 * q)) for v in hill))
        bf = io.BytesIO(); im.save(bf, 'JPEG', quality=88); return bf.getvalue()
    for fn, a in (('Hills.jpg', ((126, 186, 238), (222, 238, 250), (62, 112, 178), (255, 250, 225))), ('Sunset Bay.jpg', ((244, 150, 104), (250, 206, 146), (44, 122, 116), (255, 232, 170)))): up(fn, scene(*a), 'image/jpeg')
    pg.wait_for_selector('#list .row .nm[title="Sunset Bay.jpg"]', timeout=30000)
    for nf in ('Photos', 'Receipts', 'Work', 'Home Documents'):
        pg.click('#newb'); pg.click('.pm button:has-text("New Folder")'); pg.fill('#dname', nf); pg.click('#dform .act .pri'); pg.wait_for_selector('#list .row .nm[title="%s"]' % nf, timeout=15000)
    rowf = lambda n: pg.locator('#list .row', has=pg.locator('.nm[title="%s"]' % n))
    def menuf(n, it): pg.evaluate("(() => { const u = document.getElementById('ups'); if (u) u.hidden = true; })()"); rowf(n).locator('.more').click(); pg.locator('.pm button', has_text=it).first.click()
    rowf('Sunset Bay.jpg').locator('.nm').click(); pg.wait_for_selector('#det:not([hidden]) .star', timeout=8000); pg.click('#det .star'); pg.wait_for_timeout(800)   # the star in the details panel
    menuf('Rent agreement.pdf', 'Share Link'); pg.wait_for_selector('#dform button:has-text("Make a New Link")'); pg.click('#dform button:has-text("Make a New Link")'); pg.wait_for_selector('#dform .lk', timeout=15000); pg.wait_for_timeout(600)
    pg.evaluate("window.scrollTo({ top: 0, behavior: 'instant' })"); clean(pg); shot(pg, 'files-share'); pg.keyboard.press('Escape'); pg.wait_for_timeout(500)
    if not pg.evaluate("!!document.querySelector('#det:not([hidden])') && !!document.querySelector('#det .star')"): rowf('Sunset Bay.jpg').locator('.nm').click()   # a second click would un-pick it
    pg.wait_for_selector('#det:not([hidden])', timeout=8000); pg.wait_for_timeout(700); clean(pg)
    pg.mouse.move(700, 860); pg.evaluate("document.activeElement.blur(); window.scrollTo({ top: 0, behavior: 'instant' })"); pg.wait_for_timeout(400); shot(pg, 'files')
    pg.click('[data-ix=theme]:visible'); pg.mouse.move(700, 860); pg.wait_for_timeout(1500); shot(pg, 'files-light'); pg.click('[data-ix=theme]:visible'); pg.wait_for_timeout(1200)
    item(pg, 'Files Settings'); clean(pg); shot(pg, 'files-settings'); pg.keyboard.press('Escape'); pg.wait_for_timeout(400)
    # Tasks Settings: the calendar link
    pg.goto(B + '/web/tasks/', wait_until='domcontentloaded'); pg.wait_for_selector('#sdlg', state='attached'); pg.wait_for_timeout(1200); pg.evaluate("document.getElementById('sdlg').showModal()")
    pg.check('#s-calon'); waitjs(pg, "document.getElementById('s-calurl').value.includes('calendar.php?k=')", 10000)
    pg.evaluate("document.getElementById('s-calurl').scrollIntoView({block: 'center'})"); pg.wait_for_timeout(500); shot(pg, 'tasks-calendar-link')
    # Info: a deleted box and its Undo message
    pg.goto(B + '/web/info/', wait_until='domcontentloaded'); pg.wait_for_timeout(2000)
    pg.evaluate("[...document.querySelectorAll('.box')].find(b => b.offsetParent).querySelector('[data-r=cfg]').click()"); pg.wait_for_selector('#bxdlg[open]')
    def hold_del():   # (1.78.2) Delete is a Hold-to-Delete button: press it for a little over a second
        bb = pg.locator('#bxdel').bounding_box(); pg.mouse.move(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2); pg.mouse.down(); pg.wait_for_timeout(1300); pg.mouse.up()
    hold_del()
    if pg.evaluate("document.getElementById('bxdel').textContent.includes('Its Text')"): hold_del()
    pg.wait_for_selector('#ix-toast.on .ix-tact', timeout=10000); pg.wait_for_timeout(500); shot(pg, 'info-undo')
    b.close()
php.terminate()

# ---- the website's pictures: every PNG as WebP in website/img, plus the cut-out versions the pages use ----
if '--webp' in sys.argv:
    from PIL import Image
    IMG = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'website', 'img')
    CROPS = {'links-crop': ('links', 560), 'info-crop': ('info', 600), 'info-doc-crop': ('info-doc', 640), 'cards-crop': ('cards', 640), 'tools-crop': ('tools', 700),
             'tasks-analytics-crop': ('tasks-analytics', 900), 'shot-links': ('links', 709), 'shot-info': ('info', 709), 'shot-tasks': ('tasks', 709), 'shot-tools': ('tools', 709)}
    for f in sorted(os.listdir(OUT)):
        if f.endswith('.png') and f != 'qr-in.png':
            Image.open(os.path.join(OUT, f)).convert('RGB').save(os.path.join(IMG, f[:-4] + '.webp'), 'WEBP', quality=82, method=6)
    for name, (src, hgt) in CROPS.items():
        im = Image.open(os.path.join(OUT, src + '.png')).convert('RGB'); im.crop((0, 0, im.width, min(hgt, im.height))).save(os.path.join(IMG, name + '.webp'), 'WEBP', quality=82, method=6)
    made = {f[:-4] for f in os.listdir(OUT) if f.endswith('.png') and f != 'qr-in.png'} | set(CROPS)
    stale = sorted(f for f in os.listdir(IMG) if f.endswith('.webp') and f[:-5] not in made)
    if stale:   # (1.86.19) a picture this script no longer makes would stay old for ever: say so, and fail
        print('website/img has pictures this script did not make (remove them, or make them here):', ', '.join(stale)); sys.exit(1)
    print('website/img updated')
