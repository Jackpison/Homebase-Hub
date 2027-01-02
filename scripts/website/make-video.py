#!/usr/bin/env python3
"""The short video on the website: python3 scripts/website/make-video.py build/site-update-X.Y.Z.zip [--still 2,7.6,15]
Records the real app with the invented example data, one picture per video frame, and draws those pictures on a 3D stage in Chromium (captions,
turns between the pages, motion blur). Writes website/video/tour.mp4, tour.webm and tour-poster.webp, and a 1440p copy into build/video/.
It takes about 25 minutes. --still draws only those seconds into build/video/still.png. Needs PHP, ffmpeg, Playwright with Chromium, Pillow and numpy.
Run it when a page it shows looks different now, after scripts/website/screenshots.py --webp (the wall of screens uses those pictures)."""
import datetime, glob, http.cookiejar, importlib.util, io, json, multiprocessing as mp, os, re, shutil, subprocess, sys, tempfile, time, urllib.request, zipfile
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); LIB = os.path.join(ROOT, 'tests', 'lib'); WORK = os.path.join(ROOT, 'build', 'video'); OUT = os.path.join(ROOT, 'website', 'video')
sys.path[:0] = [LIB, os.path.join(ROOT, 'scripts', 'website')]
import demo_data   # noqa: E402
_sp = importlib.util.spec_from_file_location('banner', os.path.join(ROOT, 'scripts', 'website', 'make-banner.py')); mb = importlib.util.module_from_spec(_sp); _sp.loader.exec_module(mb); icon = mb.icon
os.environ['PHP_CLI_SERVER_WORKERS'] = '4'
UA = 'Mozilla/5.0 (X11; Linux x86_64) HomebaseShots/1.0'; PW = 'correct horse battery staple'; PASS = 'a passphrase for the video 61'
VW, VH, DSF = 1280, 720, 2          # the app's window while it is recorded
FPS, W, H, SCALE, PARTS = 30, 1920, 1080, 4 / 3, 32   # the video: drawn at 1440p, in parts that run side by side
VER = ''; META = {}; T0 = []; CUT = [0, 0, 0]; TR = .8   # set by main(): the recordings, when each page comes in, when the phones and the ending start, the end


# ---------------------------------------------------------------- recording the app
IST=datetime.timezone(datetime.timedelta(hours=5,minutes=30)); today=datetime.datetime.now(IST).date()
EVENING = datetime.datetime.combine(today,datetime.time(19,42),tzinfo=IST)
STEP="""(dt)=>{for(const a of document.getAnimations()){try{let t;if(a.playState==='running'){a.pause();t=0}else if(a.playState==='paused')t=a.currentTime||0;else continue;
 const e=a.effect.getComputedTiming().endTime;if(t+dt>=e)a.finish();else a.currentTime=t+dt}catch(x){}}}"""
class Site:
    def __init__(s,zp,port):
        s.d=tempfile.mkdtemp(); zipfile.ZipFile(zp).extractall(s.d)
        s.p=subprocess.Popen(['php','-S','127.0.0.1:%d'%port,'-t',s.d],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,env=dict(os.environ,HUB_TRUSTED_PROXY='127.0.0.1')); time.sleep(1)
        s.b='http://127.0.0.1:%d'%port; s.cj=http.cookiejar.CookieJar(); s.op=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(s.cj)); s.csrf=''
        r=s.post('/web/hub/core/api.php?action=setup',{'password':PW}); s.csrf=r.get('csrf') or json.loads(s.op.open(urllib.request.Request(s.b+'/web/hub/core/api.php?action=state',headers={'User-Agent':UA})).read())['csrf']
        s.post('/web/links/api.php?action=save',{'data':demo_data.links(s.d+'/web/hub/media/links/icons')}); s.post('/web/tasks/api.php',{'action':'save','tasks':demo_data.tasks(today),'rev':0})
        for f,a in (('seed_demo.php',[]),('seed_visits.php',[]),('seed_home.php',['glance'])): subprocess.run(['php',LIB+'/'+f,s.d]+a,check=True,capture_output=True)
        s.cookies=[{'name':c.name,'value':c.value,'domain':'127.0.0.1','path':'/'} for c in s.cj]
    def post(s,path,b):
        rq=urllib.request.Request(s.b+path,data=json.dumps(b).encode(),headers={'User-Agent':UA,'Content-Type':'application/json','X-Hub-CSRF':s.csrf,'X-Requested-With':'bookmarks'},method='POST'); return json.loads(s.op.open(rq).read())
class Rec:
    def __init__(r,name,site,b,out,w=VW,h=VH,dsf=DSF,theme='dark'):
        r.s=site; r.n=0; r.meta=[]; r.cams=[]; r.x,r.y=w*.62,h*.8; r.down=0; r.name=name; r.out=out+'/'+name; shutil.rmtree(r.out,ignore_errors=True); os.makedirs(r.out); r.w,r.h=w,h
        c=b.new_context(user_agent=UA,viewport={'width':w,'height':h},device_scale_factor=dsf,timezone_id='Asia/Kolkata',extra_http_headers={'X-Forwarded-Proto':'https'}); c.add_cookies(site.cookies); c.set_default_timeout(20000)
        c.add_init_script("try{localStorage.setItem('ix-seen-ver','%s');localStorage.setItem('hub-theme','%s');sessionStorage.setItem('hl-welcomed','1');Math.random=()=>.9;localStorage.setItem('tools.v3',JSON.stringify({recent:['pdf-merge','image-resize','qr-generator','pdf-sign']}))}catch(e){}"%(VER,theme))
        c.route('**/*',lambda q:q.continue_() if q.request.url.startswith((site.b,'data:','blob:')) else q.abort()); r.c=c; r.pg=c.new_page()
    def go(r,url,wait=2200,clock=True):
        if clock: r.c.clock.install(time=EVENING)
        r.pg.goto(r.s.b+url,wait_until='domcontentloaded'); r.pg.wait_for_timeout(wait)
    def start(r):
        r.pg.mouse.move(r.x,r.y); r.pg.wait_for_timeout(300); r.c.clock.pause_at(EVENING+datetime.timedelta(minutes=2)); r.pg.evaluate("document.activeElement&&document.activeElement.blur()")
    def frame(r,k=1):
        for _ in range(k):
            r.c.clock.run_for(33); r.pg.evaluate(STEP,33.34); r.pg.screenshot(path='%s/%04d.jpg'%(r.out,r.n),type='jpeg',quality=97,animations='allow',caret='initial')
            r.meta.append([round(r.x,1),round(r.y,1),r.down]); r.n+=1; r.down=max(0,r.down-1)
    def cam(r,x,y,z,d=26): r.cams.append([r.n,x,y,z,d])
    def move(r,x,y,k=16):
        a,b=r.x,r.y
        for i in range(1,k+1):
            t=i/k; t=t*t*t*(t*(6*t-15)+10); r.x=a+(x-a)*t; r.y=b+(y-b)*t; r.pg.mouse.move(r.x,r.y); r.frame()
    def to(r,loc,k=16,dx=.5,dy=.5):
        q=loc.bounding_box(); r.move(q['x']+q['width']*dx,q['y']+q['height']*dy,k)
    def click(r): r.pg.mouse.down(); r.down=9; r.frame(2); r.pg.mouse.up(); r.frame()
    def type(r,t,every=2):
        for ch in t: r.pg.keyboard.type(ch); r.frame(every)
    def real(r,ms): r.pg.evaluate("1"); time.sleep(ms/1000)
    def wait(r,js,most=150):   # a server answer: real time passes, the page's own clock moves a little
        for _ in range(most):
            if r.pg.evaluate(js): return
            r.c.clock.run_for(10); time.sleep(.04)
        raise Exception('waited for '+js)
    def end(r):
        json.dump(dict(w=r.w,h=r.h,n=r.n,cur=r.meta,cams=r.cams),open(r.out+'/meta.json','w')); print(r.name,r.n,'frames'); r.c.close()
def doc(col,title):   # a drawn page, so the preview looks like a real document
    im=Image.new('RGB',(1240,1754),'white'); d=ImageDraw.Draw(im); d.rectangle((0,0,1240,250),fill=col); d.text((90,85),title,font=ImageFont.truetype(demo_data.FONTS[0],78),fill='white')
    for k in range(20): y=340+k*62; d.rounded_rectangle((90,y,90+(1060 if k%5 else 420),y+(22 if k%5 else 34)),8,fill=(205,210,220) if k%5 else col)
    f=io.BytesIO(); im.save(f,'PDF',resolution=150); return f.getvalue()
def home(s,b,o):
    r=Rec('home',s,b,o); r.go('/web/home/',3000); r.start(); r.cam(.5,.55,1.0,1); r.frame(8); r.cam(.5,.3,1.03,80); r.move(420,560,30); r.frame(52); r.end()
def links(s,b,o):
    r=Rec('links',s,b,o); r.go('/web/links/'); r.start(); r.frame(12); r.pg.keyboard.press('Control+k'); r.cam(0.97,0,1.26); r.frame(12); r.type('cloud',3); r.wait("document.querySelectorAll('#ix-sres mark').length>2"); r.frame(24)
    r.pg.keyboard.press('ArrowDown'); r.frame(9); r.pg.keyboard.press('ArrowDown'); r.frame(26); r.end()
def tasks(s,b,o):
    r=Rec('tasks',s,b,o); r.go('/web/tasks/'); r.start(); r.frame(6); q=r.pg.locator('#qadd'); r.cam(.86,0,1.2); r.to(q,14,.2); r.click(); r.type('Gym 1500 monthly tomorrow 7pm',1); r.frame(8); r.to(r.pg.locator('#qaf button.pri'),12); r.click()
    r.wait("document.body.innerText.includes('Gym')"); r.frame(8); r.cam(.8,1,1.12,30); r.frame(20); r.move(500,455,14); r.frame(26); r.end()
def cards(s,b,o):
    r=Rec('cards',s,b,o); r.go('/web/cards/'); r.pg.click('button:has-text("Wallet")'); r.pg.wait_for_timeout(900); r.start(); r.cam(0.5,0.45,1.06,80); r.frame(8); r.move(300,430,22); r.frame(8); r.move(640,470,20); r.frame(26); r.end()
def files(s,b,o):
    r=Rec('files',s,b,o); pg=r.pg; pg.goto(s.b+'/web/settings/#security/data-protection'); pg.wait_for_selector('#ix-en1'); pg.fill('#ix-en1',PASS); pg.fill('#ix-en2',PASS); pg.check('#ix-eack'); pg.click('#ix-encst .ix-st-next')
    pg.wait_for_selector('#ix-epw',state='visible'); pg.fill('#ix-epw',PW); pg.click('#ix-encst .ix-st-next')
    for _ in range(100):
        if pg.evaluate("fetch('/web/hub/core/api.php?action=sv_get',{credentials:'same-origin'}).then(r=>r.json()).then(j=>!!(j.pp&&j.vault))"): break
        pg.wait_for_timeout(300)
    pg.goto(s.b+'/web/files/',wait_until='domcontentloaded'); pg.wait_for_timeout(2500)
    nm=lambda n:'#list .row .nm[title="%s"]'%n
    def up(n,d,m): pg.set_input_files('#pick',{'name':n,'mimeType':m,'buffer':d})
    up('Rent agreement.pdf',doc((180,83,9),'Rent agreement'),'application/pdf'); pg.wait_for_selector('#ix-skp'); pg.fill('#ix-skp',PASS); pg.check('#ix-skk'); pg.click('#ix-skg'); pg.wait_for_selector(nm('Rent agreement.pdf'),timeout=30000)
    def scene(sky,low,hill,sun):
        im=Image.new('RGB',(1200,860)); dr=ImageDraw.Draw(im)
        for y in range(860): dr.line((0,y,1200,y),fill=tuple(int(sky[k]+(low[k]-sky[k])*y/620) if y<620 else low[k] for k in range(3)))
        dr.ellipse((800,150,960,310),fill=sun)
        for q,p in enumerate(([(0,430),(380,560),(820,690),(1200,760)],[(1200,520),(760,640),(300,760),(0,830)])): dr.polygon(p+([(1200,860),(0,860)] if q==0 else [(0,860),(1200,860)]),fill=tuple(int(v*(1-.32*q)) for v in hill))
        f=io.BytesIO(); im.save(f,'JPEG',quality=88); return f.getvalue()
    for n,d,m in (('Travel plan.pdf',doc((14,116,144),'Travel plan'),'application/pdf'),('Hills.jpg',scene((126,186,238),(222,238,250),(62,112,178),(255,250,225)),'image/jpeg'),('Invoice 1042.pdf',doc((124,58,237),'Invoice 1042'),'application/pdf')): up(n,d,m); pg.wait_for_selector(nm(n),timeout=30000)
    for n in ('Photos','Receipts','Work'): pg.click('#newb'); pg.click('.pm button:has-text("New Folder")'); pg.fill('#dname',n); pg.click('#dform .act .pri'); pg.wait_for_selector(nm(n))
    r.go('/web/files/',2800); r.start(); r.frame(12); r.cam(0.6,0,1.1)
    up('Sunset Bay.jpg',scene((244,150,104),(250,206,146),(44,122,116),(255,232,170)),'image/jpeg'); r.frame(6); r.wait("!!document.querySelector('%s')"%nm('Sunset Bay.jpg').replace("'","\\'")); r.frame(16); pg.evaluate("(()=>{const u=document.getElementById('ups');if(u)u.hidden=true})()"); r.c.clock.run_for(9000); r.frame(2)
    r.to(pg.locator('.nm[title="Sunset Bay.jpg"], [title="Sunset Bay.jpg"]').locator('visible=true').first,18,.4); r.click(); r.wait("!!document.querySelector('#det:not([hidden]) .star')"); r.cam(1,0,1.18); r.frame(12); r.to(pg.locator('#det .star'),14); r.click(); r.frame(26); r.end()
def tools(s,b,o):
    r=Rec('tools',s,b,o); r.go('/web/tools/',2600); r.start(); r.frame(12); q=r.pg.locator('#tools-q'); r.cam(0.42,0,1.2); r.to(q,14,.3); r.click(); r.type('qr',4); r.frame(12); r.pg.keyboard.press('Enter'); r.wait("location.hash==='#/tool/qr-generator'&&!!document.querySelector('#root canvas')"); r.frame(8)
    u=r.pg.locator('#root input[type=url]'); r.cam(0.96,0.25,1.1); r.to(u,10,.5); r.click(); u.fill(''); r.type('https://jackpison.github.io/Homebase-Hub/demo/',1); r.frame(34); r.end()
def phone(s,b,o):
    for n,u in (('p-home','/web/home/'),('p-tasks','/web/tasks/'),('p-links','/web/links/')):
        r=Rec(n,s,b,o,390,844,2); r.go(u,2600); r.start(); r.frame(1); r.end()
SCENES = dict(home=home, links=links, tasks=tasks, cards=cards, files=files, tools=tools, phone=phone)


def record(a):
    i,n,zp,out=a; s=Site(zp,8700+i)
    try:
        with sync_playwright() as p:
            b=p.chromium.launch(args=['--no-sandbox'])
            try: SCENES[n](s, b, out)
            except Exception as e: return '%s: %s' % (n, str(e)[:500])
            b.close()
    finally: s.p.terminate(); shutil.rmtree(s.d,ignore_errors=True)


# ---------------------------------------------------------------- the stage
FILES = ['--no-sandbox', '--allow-file-access-from-files']
# id, page colour, icon, caption (the part after | is drawn in the page's colours), chip icon, chip
SC=[('home','#ffb81f','home','Start your day|on one page','clock','Weather, tasks and notes on Home'),
    ('links','#4a8dff','link','Find anything|with one search','search','Links, notes, tasks and tools'),
    ('tasks','#ff5a76','tasks','Type a task|the way you say it','bell','It reminds you when it is due'),
    ('cards','#22c55e','card','Every card|at a glance','card','Limits, fees and expiry dates'),
    ('files','#1cabf2','folder','Your files,|locked in your browser','lock','Your server cannot read them'),
    ('tools','#ff8a2b','tools','%d tools|that run in your browser'%mb.NT,'check','Nothing to install')]


def f(n,i=None):
    g=sorted(glob.glob(WORK+'/rec/%s/*.jpg'%n)); return 'file://'+g[-1 if i is None else i]
def words(c):
    a,b=c.split('|'); return ''.join('<span class="w"><b>%s</b></span> '%x for x in a.split())+''.join('<span class="w g"><b>%s</b></span> '%x for x in b.split())
def page():
    SH = 'file://%s/website/img/' % ROOT; TP, TO, END = CUT
    wall = [SH+'info.webp',f('links'),SH+'s-health.webp',f('cards'),f('files'),f('tasks'),f('home'),f('tools'),SH+'search.webp',SH+'tasks-analytics.webp',SH+'cards.webp',SH+'s-notifications.webp',f('links',0),SH+'tools-calculators.webp',f('files',0),SH+'info-doc.webp']
    cap=''.join('<div class="cap" id="cap-%s" style="--c:%s"><i>%s</i><h2>%s</h2></div>'%(i,c,icon(ic),words(t)) for i,c,ic,t,*_ in SC+[('phone','#a55bff','phone','On your phone,|with notifications')])
    win=''.join('<div class="win" id="win-%s" style="--c:%s"><div class="scr"><img class="fr"><svg class="cur" viewBox="0 0 24 24"><path d="M4 2l15.5 11.6-7 .9 4 7.6-3.1 1.6-3.9-7.7L4 21z" fill="#fff" stroke="#111" stroke-width="1.5" stroke-linejoin="round"/></svg><em class="rip"></em><u class="gl"></u></div><div class="chip">%s<span>%s</span></div></div>'%(i,c,icon(ci),ct) for i,c,_,_,ci,ct in SC)
    tiles=''.join('<div class="t" style="--c:%s"><i>%s</i><div><b>%s</b><span>%s</span></div></div>'%(c,icon(i),n,s) for i,n,s,c in mb.PAGES)
    ph=''.join('<div class="ph" id="ph%d"><img src="%s">%s</div>'%(k,f('p-'+n),'<div class="no"><img src="file://%s/website/brand/logo-192.png"><div><b>Homebase Hub<small>now</small></b><span>Due today: Back up photos</span></div></div>'%ROOT if k==1 else '') for k,n in enumerate(['links','tasks','home']))
    w=''.join('<img src="%s">'%x for x in wall)
    return '''<!doctype html><meta charset="utf-8"><base href="file://%s/website/"><style>
@font-face{font-family:M;src:url(fonts/manrope.woff2);font-weight:200 800}@font-face{font-family:B;src:url(fonts/bricolage-grotesque.woff2);font-weight:600 800}
*{box-sizing:border-box;margin:0}body{width:1920px;height:1080px;overflow:hidden;background:#07070c;color:#f8f5ee;font-family:M;position:relative}
.fx{position:absolute;inset:-200px;pointer-events:none}.dots{position:absolute;inset:0;background:radial-gradient(rgba(255,255,255,.1) 1.1px,transparent 1.7px) 0 0/34px 34px;-webkit-mask-image:radial-gradient(ellipse at 50%% 45%%,#000,transparent 75%%)}
.stage{position:absolute;inset:0;perspective:2300px;perspective-origin:50%% 46%%}
.win{position:absolute;left:228px;top:196px;width:1464px;height:823.5px;transform-style:preserve-3d;will-change:transform}
.scr{position:absolute;inset:0;border-radius:20px;overflow:hidden;background:#0d0d10;box-shadow:0 0 0 1.5px rgba(255,255,255,.2),0 60px 120px -20px #000,0 0 150px -20px color-mix(in srgb,var(--c) 55%%,transparent)}
.fr{position:absolute;left:0;top:0;width:100%%;height:100%%;transform-origin:0 0}
.cur{position:absolute;left:0;top:0;width:40px;height:40px;filter:drop-shadow(0 4px 6px rgba(0,0,0,.6));margin:-3px 0 0 -6px}.rip{position:absolute;left:0;top:0;width:90px;height:90px;margin:-45px;border-radius:50%%;border:4px solid var(--c);background:color-mix(in srgb,var(--c) 25%%,transparent)}
.gl{position:absolute;inset:-20%%;background:linear-gradient(105deg,transparent 42%%,rgba(255,255,255,.22) 49%%,rgba(255,255,255,.34) 50%%,rgba(255,255,255,.22) 51%%,transparent 58%%)}
.chip{position:absolute;left:-74px;bottom:-26px;display:flex;align-items:center;gap:14px;padding:17px 26px 17px 18px;border-radius:20px;font:700 27px M;white-space:nowrap;background:linear-gradient(160deg,color-mix(in srgb,var(--c) 34%%,#15151f),#15151f 80%%);border:1.5px solid color-mix(in srgb,var(--c) 60%%,transparent);box-shadow:0 26px 60px -10px #000}
.chip svg{width:46px;height:46px;padding:10px;border-radius:13px;background:linear-gradient(160deg,color-mix(in srgb,var(--c) 88%%,#fff),color-mix(in srgb,var(--c) 80%%,#000))}
.cap{position:absolute;left:0;right:0;top:58px;display:flex;justify-content:center;align-items:center;gap:28px}.cap>i{flex:none;display:grid;place-items:center;width:88px;height:88px;border-radius:26px;background:linear-gradient(160deg,color-mix(in srgb,var(--c) 85%%,#fff),color-mix(in srgb,var(--c) 78%%,#000));box-shadow:0 14px 50px -6px color-mix(in srgb,var(--c) 80%%,transparent),inset 0 1.5px 0 rgba(255,255,255,.45)}.cap>i svg{width:50px;height:50px}
h2{font:800 72px/1.16 B;letter-spacing:-.035em;white-space:nowrap}.w{display:inline-block;overflow:hidden;padding:0 .05em .1em 0;margin-bottom:-.1em}.w b{display:inline-block;font-weight:800}.w.g b{background:linear-gradient(100deg,color-mix(in srgb,var(--c) 75%%,#fff),var(--c));-webkit-background-clip:text;background-clip:text;color:transparent;padding-right:.04em}
.wall{position:absolute;width:2700px;display:grid;grid-template-columns:repeat(4,1fr);gap:30px;transform-origin:50%% 50%%}.wall img{width:100%%;aspect-ratio:1.7;object-fit:cover;object-position:top;border-radius:20px;border:1.5px solid rgba(255,255,255,.24);box-shadow:0 40px 80px -20px #000}
.shade{position:absolute;inset:0}.in{position:absolute;left:96px;top:150px}.br{display:flex;align-items:center;gap:24px;font:800 52px B;letter-spacing:-.02em}.br img{width:92px;height:92px}
h1{margin:44px 0 26px;font:800 112px/1.03 B;letter-spacing:-.045em}h1 .l{display:block;overflow:hidden;padding-bottom:.1em;margin-bottom:-.06em}h1 .l b{display:inline-block;font-weight:800}h1 .q b{background:linear-gradient(90deg,#ffb01f,#ff5a4f 45%%,#e0489b 72%%,#a55bff);-webkit-background-clip:text;background-clip:text;color:transparent;padding-right:.05em}
.sub{font-size:36px;color:#cdc9da}.row{position:absolute;left:60px;right:60px;bottom:56px;display:grid;grid-template-columns:repeat(7,1fr);gap:16px;perspective:1400px}
.t{display:flex;align-items:center;gap:17px;padding:20px 18px;border-radius:26px;border:1.5px solid color-mix(in srgb,var(--c) 45%%,transparent);background:linear-gradient(160deg,color-mix(in srgb,var(--c) 22%%,#12121b),#12121b 75%%)}.t i{flex:none;display:grid;place-items:center;width:66px;height:66px;border-radius:19px;background:linear-gradient(160deg,color-mix(in srgb,var(--c) 88%%,#fff),color-mix(in srgb,var(--c) 80%%,#000))}.t svg{width:38px;height:38px}.t b{display:block;font-size:29px;line-height:1.2}.t span{font-size:20px;color:#c0bccf;white-space:nowrap}
.ph{position:absolute;left:757px;top:200px;width:406px;height:866px;border-radius:62px;padding:12px;background:linear-gradient(150deg,#5a5a68,#1b1b22 30%%,#1b1b22 70%%,#4a4a57);box-shadow:0 70px 120px -30px #000,0 0 140px -30px #a55bff}.ph>img{display:block;width:100%%;height:100%%;object-fit:cover;object-position:top;border-radius:51px}
.no{position:absolute;left:26px;right:26px;top:30px;display:flex;gap:13px;align-items:center;padding:14px 16px;border-radius:24px;background:rgba(48,48,60,.97);box-shadow:0 24px 50px -8px #000,0 0 0 1px rgba(255,255,255,.18)}.no img{width:52px;height:52px}.no div{flex:1;min-width:0}.no b{display:flex;justify-content:space-between;font-size:18px}.no small{font-weight:500;color:#b9b6c6}.no span{font-size:18px;color:#e6e3ee;white-space:nowrap}
.out{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}.out>img{width:150px;height:150px}.out h1{margin:30px 0 20px;font-size:124px}.out .btn{display:flex;align-items:center;gap:18px;margin-top:44px;padding:24px 46px;border-radius:30px;font:800 40px M;color:#1c1300;background:linear-gradient(180deg,#ffd45c,#ffb81f);box-shadow:0 20px 80px -10px rgba(255,184,31,.6);position:relative;overflow:hidden}.out .url{margin-top:28px;font:700 36px M;color:#f8f5ee}.out .url s{text-decoration:none;color:#9b97aa;font-weight:500}
.btn u{position:absolute;inset:0;background:linear-gradient(105deg,transparent 35%%,rgba(255,255,255,.75) 50%%,transparent 65%%)}
</style><div class="fx" id="fx"></div><div class="dots" id="dots"></div>
<div class="stage" id="s0"><div class="wall" id="wall">%s</div></div><div class="shade" id="shade"></div>
<div class="stage" id="s1">%s%s</div>%s
<div class="in" id="in"><div class="br" id="br"><img src="brand/logo-192.png">Homebase Hub</div><h1><span class="l"><b>Your everyday apps.</b></span><span class="l q"><b>Your own server.</b></span></h1><p class="sub">One private place for what you open every day.</p></div><div class="row" id="row">%s</div>
<div class="out" id="out"><img src="brand/logo-512.png"><h1><span class="l"><b>Your everyday apps.</b></span><span class="l q"><b>Your own server.</b></span></h1><p class="sub">Free and open source. No database. Your data stays with you.</p><div class="btn">Try the live demo<u></u></div><div class="url">jackpison.github.io<s>/</s>Homebase-Hub</div></div>
<script>const D=%s;%s</script>'''%(ROOT,w,win,ph,cap,tiles,json.dumps(dict(t0=T0,ids=[s[0] for s in SC],col=[s[1] for s in SC],meta=META,TP=TP,TO=TO,END=END,TR=TR,dir=WORK+'/rec/')),JS)
JS=r'''
const $=i=>document.getElementById(i),cl=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),mix=(a,b,t)=>a+(b-a)*t;
const out=t=>1-Math.pow(1-cl(t),4),inn=t=>Math.pow(cl(t),3),io=t=>{t=cl(t);return t*t*t*(t*(6*t-15)+10)},back=t=>{t=cl(t);const c=1.5;return 1+(c+1)*Math.pow(t-1,3)+c*Math.pow(t-1,2)};
const show=(e,o)=>{e.style.display=o<=.001?'none':'';e.style.opacity=o};
const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
// how each page comes in and goes out: x, y, z, rotX, rotY, rotZ
const IN=[[330,60,-1500,20,-26,9],[1750,40,-700,0,-68,4],[1750,40,-700,0,-68,4],[0,1250,-500,-64,0,0],[-1750,40,-700,0,68,-4],[1750,40,-700,0,-68,4]],
 OUT=[[-1750,40,-700,0,68,-4],[-1750,40,-700,0,68,-4],[0,-1250,-500,64,0,0],[1750,40,-700,0,-68,4],[-1750,40,-700,0,68,-4],[0,-60,-2300,24,0,0]];
const N=D.ids.length,ends=D.t0.map((t,i)=>i<N-1?D.t0[i+1]:D.TP);
function words(cap,t,te){const o=1-io((t-te)/.35),ic=cap.querySelector('i'),k=back((t)/.6);show(cap,t<0?0:o);if(t<0)return;ic.style.transform=`scale(${Math.max(0,k)}) rotate(${(1-k)*-50}deg)`;
 cap.querySelectorAll('.w b').forEach((b,j)=>{const q=out((t-.12-j*.07)/.6);b.style.opacity=q>.02?1:0;b.style.transform=`translateY(${(1-q)*125}%) rotate(${(1-q)*7}deg)`});cap.style.transform=`translateY(${-inn((t-te)/.35)*46}px)`}
function lines(root,t){root.querySelectorAll('h1 .l b').forEach((b,j)=>{const q=out((t-j*.13)/.8);b.style.opacity=q>.02?1:0;b.style.transform=`translateY(${(1-q)*125}%) rotate(${(1-q)*4}deg)`})}
window.need=T=>{const r=[];D.ids.forEach((id,i)=>{if(T<D.t0[i]-.01||T>ends[i]+D.TR)return;const n=D.meta[id].n;r.push([i,cl(Math.floor((T-D.t0[i]-.35)*30+1e-6),0,n-1)])});return r};
window.render=async T=>{
 // the glow behind everything takes the colour of the page
 const keys=[['#ffb81f',0],...D.col.map((c,i)=>[c,D.t0[i]+.4]),['#a55bff',D.TP+.4],['#ff8a4a',D.TO+.4]];let c=hex(keys[0][0]);for(let k=1;k<keys.length;k++){const q=io((T-keys[k][1]+.4)/.8),h=hex(keys[k][0]);c=c.map((v,j)=>mix(v,h[j],q))}
 const C=a=>`rgba(${c.map(Math.round)},${a})`,s=Math.sin,X=50+7*s(T*.6),Y=54+5*s(T*.8+1);
 $('fx').style.background=`radial-gradient(1000px 700px at ${X}% ${Y}%,${C(.34)},${C(.1)} 55%,transparent),radial-gradient(900px 560px at ${10+4*s(T*.5)}% 6%,rgba(255,184,31,.2),transparent 70%),radial-gradient(900px 560px at ${90+4*s(T*.45+2)}% 8%,rgba(165,91,255,.24),transparent 70%),radial-gradient(900px 480px at ${50+6*s(T*.4+4)}% 102%,rgba(224,72,155,.17),transparent 70%)`;
 $('dots').style.backgroundPosition=`${-T*9}px ${T*5}px`;
 // the wall of screens: opening and ending
 const a=T<D.t0[0]+1.2,z=T>D.TO-.3,wl=$('wall');show($('s0'),a||z?1:0);show($('shade'),a||z?1:0);
 if(a){const g=io((T-D.t0[0]+.25)/1.15),e=out(T/2.2);wl.style.left='300px';wl.style.top='-560px';wl.style.transform=`translate3d(${mix(260,0,e)-T*26-g*500}px,${mix(120,0,e)-T*16}px,${mix(-500,0,e)+g*1500}px) rotateX(18deg) rotateY(-16deg) rotateZ(10deg)`;wl.style.opacity=cl(T/.5)*(1-io((T-D.t0[0]-.25)/.7));
  $('shade').style.background=`linear-gradient(transparent 60%,rgba(7,7,12,.95) 86%),linear-gradient(90deg,#07070c 33%,rgba(7,7,12,.62) 47%,transparent 64%)`;$('shade').style.opacity=1-io((T-D.t0[0]+.1)/.7)}
 if(z){const t=T-D.TO+.3,e=out(t/1.9);wl.style.left='-390px';wl.style.top='-480px';wl.style.transform=`translate3d(${-t*22}px,${-t*14}px,${mix(900,-260,e)}px) rotateX(18deg) rotateY(-14deg) rotateZ(9deg)`;wl.style.opacity=cl(t/.6);$('shade').style.background='radial-gradient(ellipse 62% 62% at 50% 50%,rgba(7,7,12,.9) 40%,rgba(7,7,12,.3))';$('shade').style.opacity=io(t/.8)}
 {const t=T-.25,x=io((T-D.t0[0]+.35)/.6);show($('in'),T<D.t0[0]+.4?1-x:0);$('in').style.transform=`translateX(${-x*260}px)`;const k=back(t/.7);$('br').style.opacity=cl(t*3);$('br').querySelector('img').style.transform=`scale(${Math.max(0,k)}) rotate(${(1-k)*-40}deg)`;lines($('in'),t-.15);const p=$('in').querySelector('.sub');p.style.opacity=io((t-.6)/.5);p.style.transform=`translateY(${(1-out((t-.6)/.6))*24}px)`;
  show($('row'),T<D.t0[0]+.5?1:0);[...$('row').children].forEach((e,j)=>{const q=back((t-.45-j*.07)/.65),y=inn((T-D.t0[0]+.4-j*.03)/.5);e.style.transform=`translateY(${(1-q)*190+y*240}px) rotateX(${(1-q)*-70}deg)`;e.style.opacity=cl((t-.45-j*.07)*6)})}
 // the pages
 const wait=[];
 D.ids.forEach((id,i)=>{const w=$('win-'+id),t=T-D.t0[i],te=T-ends[i],on=t>=-.01&&te<=D.TR;w.style.display=on?'':'none';words($('cap-'+id),t-.2,ends[i]-D.t0[i]-.2-.15+.1);if(!on)return;
  const q=1-out(t/(i?1.05:1.25)),o=inn(te/D.TR),A=IN[i],B=OUT[i],P=A.map((v,k)=>v*q+B[k]*o);
  w.style.transform=`translate3d(${P[0]}px,${P[1]}px,${P[2]+t*9}px) rotateX(${P[3]+1.6*s(t*.9+i)}deg) rotateY(${P[4]+3.2*s(t*.75+i*2+.6)}deg) rotateZ(${P[5]}deg)`;w.style.opacity=cl(t/.25)*(1-io((te-.45)/.35));w.style.zIndex=te>0?1:2;
  const m=D.meta[id],n=cl(Math.floor((t-.35)*30+1e-6),0,m.n-1),fl=(t-.35)*30;let cam=[.5,.5,1];for(const [f0,x,y,zz,d] of m.cams){const e=io((fl-f0)/d);cam=[mix(cam[0],x,e),mix(cam[1],y,e),mix(cam[2],zz,e)]}
  const [cx,cy,zz]=cam,im=w.querySelector('.fr'),SW=1464,SH=823.5,ox=-(zz-1)*SW*cx,oy=-(zz-1)*SH*cy;im.style.transform=`translate(${ox}px,${oy}px) scale(${zz})`;
  const u=`file://${D.dir}${id}/${String(n).padStart(4,'0')}.jpg`;if(im.src!==u){im.src=u;wait.push(im.decode())}
  const K=SW/m.w,f=cl(fl,0,m.n-1),n1=Math.min(m.n-1,n+1),fx=f-n,ax=mix(m.cur[n][0],m.cur[n1][0],fx),ay=mix(m.cur[n][1],m.cur[n1][1],fx),px=ax*K*zz+ox,py=ay*K*zz+oy,cu=w.querySelector('.cur'),dn=m.cur[n][2];cu.style.transform=`translate(${px}px,${py}px) scale(${dn>5?.84:1})`;cu.style.display=id==='home'||id==='links'?'none':'';
  const r=w.querySelector('.rip');r.style.display=dn?'':'none';const rr=1-(dn-fx)/9;r.style.transform=`translate(${px}px,${py}px) scale(${.25+out(rr)*.95})`;r.style.opacity=1-rr;
  w.querySelector('.gl').style.transform=`translateX(${mix(-75,85,io((t-.35)/1.15))}%)`;
  const ch=w.querySelector('.chip'),b=back((t-1.05)/.6);ch.style.opacity=cl((t-1.05)*5);ch.style.transform=`translate3d(0,${(1-b)*70}px,${70+18*s(t*1.4)}px) scale(${.8+.2*b})`});
 // the phones
 {const t=T-D.TP,te=T-D.TO,o=inn((te+.35)/.75);words($('cap-phone'),t-.25,D.TO-D.TP-.35-.25);[0,1,2].forEach(k=>{const e=$('ph'+k),side=k-1,q=1-out((t-.12-(side?.16:0))/1.15);show(e,t>0&&te<.5?cl(t*3)*(1-io((te+.1)/.4)):0);e.style.zIndex=side?1:3;
  e.style.transform=`translate3d(${side*(470-q*330)}px,${q*1150+(side?26:0)+10*s(t*1.3+k)-o*160}px,${(side?-170:60)-o*900}px) rotateY(${side*(-24+q*60)+3*s(t*.8)}deg) rotateX(${q*30}deg) rotateZ(${side*1.5}deg)`});
  const no=document.querySelector('.no'),b=back((t-1.15)/.65);no.style.opacity=cl((t-1.15)*7);no.style.transform=`translateY(${(1-b)*-130}px) scale(${.86+.14*b})`}
 // the ending
 {const t=T-D.TO-.2,O=$('out');show(O,t>0?1:0);if(t>0){const k=back(t/.75),lo=O.querySelector('img');lo.style.transform=`scale(${Math.max(0,k)}) rotate(${(1-k)*-60}deg)`;lines(O,t-.2);const p=(e,d)=>{const q=out((t-d)/.7);e.style.opacity=cl((t-d)*4);e.style.transform=`translateY(${(1-q)*40}px)`};p(O.querySelector('.sub'),.75);p(O.querySelector('.btn'),.95);p(O.querySelector('.url'),1.15);O.querySelector('.btn u').style.transform=`translateX(${mix(-110,110,io((t-1.6)/.9))}%)`}}
 await Promise.all(wait);
};
const pre=[...document.images].filter(i=>i.src);window.ready=Promise.all([document.fonts.load('800 50px B'),document.fonts.load('700 20px M'),...pre.map(i=>i.decode().catch(()=>{}))]);
'''


def subs(T):   # how many pictures make one frame: most while the camera moves fastest
    cut=T0+list(CUT[:2])
    if any(-.03<T-t<.42 for t in cut): return 12
    if any(-.35<T-t<.95 for t in cut): return 5
    return 3 if T<1.5 or any(.9<T-t<1.7 for t in cut) else 1
def shot(pg,T): pg.evaluate('t=>render(t)',T); return pg.screenshot(type='jpeg',quality=99)
def part(k):
    n,total=PARTS,round(CUT[2]*FPS)
    with sync_playwright() as p:
        b=p.chromium.launch(args=FILES); pg=b.new_page(viewport={'width':W,'height':H},device_scale_factor=SCALE); er=[]; pg.on('pageerror',lambda e:er.append(str(e))); pg.goto('file://'+WORK+'/stage.html'); pg.evaluate('ready')
        lo,hi=total*k//n,total*(k+1)//n; w,h=round(W*SCALE),round(H*SCALE)
        ff=subprocess.Popen(['ffmpeg','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','%dx%d'%(w,h),'-r',str(FPS),'-i','-','-c:v','libx264','-preset','ultrafast','-qp','6','-pix_fmt','yuv444p',WORK+'/part.%02d.mkv'%k],stdin=subprocess.PIPE)
        for i in range(lo,hi):
            T=i/FPS; m=subs(T); acc=None
            for j in range(m):
                im=np.asarray(Image.open(io.BytesIO(shot(pg,T+j*.55/FPS/m))).convert('RGB'),dtype=np.uint16); acc=im.copy() if acc is None else acc+im
            ff.stdin.write((acc//m).astype(np.uint8).tobytes())
        ff.stdin.close(); ff.wait(); b.close(); return er[:2]


def timeline():
    META.update({s[0]: json.load(open(WORK + '/rec/%s/meta.json' % s[0])) for s in SC}); t = 2.9
    for s in SC: T0.append(round(t, 3)); t += META[s[0]]['n'] / FPS + .25 - TR + .35
    CUT[0] = round(t, 3); CUT[1] = round(CUT[0] + 3.3, 3); CUT[2] = round(CUT[1] + 4.1, 3)
    with open(WORK + '/stage.html', 'w', encoding='utf-8') as w: w.write(page())


def encode():
    parts = ''.join("file '%s'\n" % f for f in sorted(glob.glob(WORK + '/part.*.mkv')))
    with open(WORK + '/list.txt', 'w') as w: w.write(parts)
    # the exact rounding modes: ffmpeg's quick ones turn the dark grey slightly green
    def run(size, codec, out):
        vf = 'scale=%sflags=lanczos+accurate_rnd+full_chroma_int+full_chroma_inp:in_color_matrix=bt601:out_color_matrix=bt709:out_range=tv:sws_dither=ed,format=yuv420p' % size
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', WORK + '/list.txt', '-vf', vf] + codec
                       + ['-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-an', out], check=True); print(os.path.basename(out), os.path.getsize(out) // 1024, 'KB')
    h264 = ['-c:v', 'libx264', '-preset', 'slow', '-x264-params', 'aq-mode=3', '-movflags', '+faststart', '-crf']
    run('1920:1080:', h264 + ['19', '-profile:v', 'high'], OUT + '/tour.mp4')
    run('1920:1080:', ['-c:v', 'libvpx-vp9', '-crf', '28', '-b:v', '0', '-row-mt', '1', '-tile-columns', '2', '-cpu-used', '3', '-deadline', 'good'], OUT + '/tour.webm')
    run('', h264 + ['16'], WORK + '/homebase-hub-1440p.mp4')
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-ss', '1.9', '-i', OUT + '/tour.mp4', '-frames:v', '1', WORK + '/poster.png'], check=True)
    Image.open(WORK + '/poster.png').convert('RGB').save(OUT + '/tour-poster.webp', 'WEBP', quality=88, method=6)


def main(args):
    global VER
    zp = os.path.abspath(args[0]); VER = re.search(r'(\d+\.\d+\.\d+)', os.path.basename(zp)).group(1)
    shutil.rmtree(WORK, ignore_errors=True); os.makedirs(WORK)
    with mp.Pool(4) as pool: bad = [x for x in pool.map(record, [(i, n, zp, WORK + '/rec') for i, n in enumerate(SCENES)], chunksize=1) if x]
    if bad: sys.exit('Not recorded: ' + '; '.join(bad))
    timeline()
    if '--still' in args:
        with sync_playwright() as p:
            b = p.chromium.launch(args=FILES); pg = b.new_page(viewport={'width': W, 'height': H}); pg.goto('file://' + WORK + '/stage.html'); pg.evaluate('ready')
            ims = [Image.open(io.BytesIO(shot(pg, float(t)))).convert('RGB').resize((960, 540)) for t in args[args.index('--still') + 1].split(',')]; b.close()
        o = Image.new('RGB', (960, 550 * len(ims)))
        for k, i in enumerate(ims): o.paste(i, (0, 550 * k))
        o.save(WORK + '/still.png'); print(WORK + '/still.png'); return
    with mp.Pool(4) as pool: bad = [x for e in pool.imap_unordered(part, range(PARTS), chunksize=1) for x in e]
    if bad: sys.exit('The stage had an error: ' + bad[0])
    encode()


if __name__ == '__main__':
    if len(sys.argv) < 2: sys.exit(__doc__)
    main(sys.argv[1:])
