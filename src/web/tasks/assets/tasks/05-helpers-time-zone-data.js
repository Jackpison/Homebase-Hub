/* ---------- helpers ---------- */
/** @type {(id: string) => any} */   // (any: the page knows which element each id is)
const $=id=>document.getElementById(id);
const esc=HUB.esc;   // the shell's HTML escaper (shell.js, loaded first)
const HF=HUB.fetch;
const tr=HUB.tr,trm=HUB.trm;HUB.trDom(document);   // (1.90.0) the site's language
const GL=HUB.loc==="th"?"th-u-ca-gregory":HUB.loc;   // the language dates are written in; none for English, which follows Tasks Settings > Dates (Thai with the years the filters show)
const toast=m=>window.HUB?HUB.toast(m):alert(m);
const uid=()=>{const a=new Uint8Array(5);crypto.getRandomValues(a);return [...a].map(b=>b.toString(16).padStart(2,"0")).join("")};
const pad=n=>String(n).padStart(2,"0");
const ymd=d=>d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
const parse=s=>{const[y,m,d]=String(s).split("-").map(Number);return new Date(y,(m||1)-1,d||1,12)};
const days=(a,b)=>Math.round((a-b)/864e5);
const dim=(y,m)=>new Date(y,m+1,0).getDate();
const addDays=(s,n)=>{const d=parse(s);d.setDate(d.getDate()+n);return ymd(d)};
const cap=s=>s.charAt(0).toLocaleUpperCase(GL)+s.slice(1);   // a month or a weekday that stands on its own: many languages write them small
const names=(o,n,d,loc=GL||"en-US")=>{const f=new Intl.DateTimeFormat(loc,o);return Array.from({length:n},(_,i)=>f.format(d(i)))};
const MONTHS=names({month:"long"},12,i=>new Date(2026,i,1,12)).map(cap),MSHORT=names({month:"short"},12,i=>new Date(2026,i,1,12));
/** @param {"long"|"short"|"narrow"} weekday @param {string} [loc] */
const weekdays=(weekday,loc)=>names({weekday},7,i=>new Date(2026,1,1+i,12),loc);   // 0 is Sunday
const DOW=weekdays("long"),DSHORT=weekdays("short"),DLETTER=weekdays("narrow");
/** "2026-11" -> November 2026 */
const monthYear=(ym,inText)=>{const s=new Intl.DateTimeFormat(GL||"en-US",{month:"long",year:"numeric"}).format(parse(ym+"-01"));return inText?s:cap(s)};
const SVG=(p,c)=>'<svg class="'+(c||"i")+'" viewBox="0 0 24 24" aria-hidden="true"><path d="'+p+'"/></svg>';
const IC={check:"M5 12.5l4.5 4.5L19 7.5",edit:"M13 21h8M15 5l4 4M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z",dots:"M5 12h.01M12 12h.01M19 12h.01",x:"M6 6l12 12M18 6L6 18",
  copy:"M9 9h11v11H9zM5 15H4V4h11v1",skip:"M5 5l9 7-9 7zM17 5v14",pause:"M8 5v14M16 5v14",play:"M7 5l12 7-12 7z",prev:"M15 6l-6 6 6 6",next:"M9 6l6 6-6 6",
  trash:"M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",undo:"M9 14L4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3",open:"M14 4h6v6M20 4l-9 9M18 14v6H4V6h6",
  link:"M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",note:"M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6",
  rep:"M17 2l4 4-4 4M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v1a4 4 0 0 1-4 4H3",clock:"M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2",
  globe:"M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z",shop:"M3 21h18M5 21V9l7-5 7 5v12M9 21v-6h6v6"};

/* ---------- the site's time zone (Settings > General; India Standard Time by default) ---------- */
const TZ=()=>(window.HUB&&HUB.tz&&HUB.tz())||"Asia/Kolkata";
const partsMemo=new Map();
const tzFmt=new Map();   // (1.82.7) one formatter per time zone: making a new one for every date took most of the time Tasks needed to open
function partsTz(date){
  try{
    const z=TZ();let f=tzFmt.get(z);if(!f){f=new Intl.DateTimeFormat("en-CA",{timeZone:z,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});tzFmt.set(z,f)}
    const mk=z+"|"+Math.floor(date.getTime()/60000),hit=partsMemo.get(mk);if(hit)return hit;   // (1.84.10) a minute is the finest part shown: the same minute gives the same answer
    const p=f.formatToParts(date);
    const g=t=>(p.find(x=>x.type===t)||{}).value;
    const r={d:g("year")+"-"+g("month")+"-"+g("day"),t:g("hour")+":"+g("minute")};
    if(partsMemo.size>3000)partsMemo.clear();partsMemo.set(mk,r);return r;
  }catch(e){return{d:ymd(date),t:pad(date.getHours())+":"+pad(date.getMinutes())}}
}
const nowTz=()=>partsTz(new Date());
const tsDay=ts=>partsTz(new Date(ts*1000)).d;   // the site's date of a moment
const todayS=()=>nowTz().d;
const today=()=>parse(todayS());
const TF=GL&&new Intl.DateTimeFormat(GL,new Intl.DateTimeFormat(GL,{hour:"numeric"}).resolvedOptions().hour12?{hour:"numeric",minute:"2-digit"}:{hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
const timeL=hm=>{const[h,m]=hm.split(":").map(Number);return /** @type {Intl.DateTimeFormat} */ (TF).format(new Date(2026,0,1,h,m))};
const t12=hm=>{if(!hm)return"";if(TF)return timeL(hm);const[h,m]=hm.split(":").map(Number);return(h%12||12)+":"+pad(m)+" "+(h<12?"AM":"PM")};
const LOC=()=>GL||(SET.dates==="us"?"en-US":"en-IN");   // Tasks Settings > Dates
const WS=()=>SET.week==="mon"?1:0;                  // Tasks Settings > Week Starts On
const dfCache=new Map();   // (1.84.10) one date formatter per language and shape: toLocaleDateString made a new one for every task (2000 tasks took 130 ms here)
const fmtD=(s,o,loc=LOC())=>{const k=loc+(o?JSON.stringify(o):"");let f=dfCache.get(k);if(!f){f=new Intl.DateTimeFormat(loc,o||{day:"numeric",month:"short",year:"numeric"});dfCache.set(k,f)}return f.format(parse(s))};
const fmtLong=s=>{const d=parse(s);if(GL)return cap(fmtD(s,{weekday:"long",day:"numeric",month:"long",year:"numeric"}));return d.toLocaleDateString(LOC(),{weekday:"long"})+", "+d.getDate()+" "+MONTHS[d.getMonth()]+" "+d.getFullYear()};
const weekEnd=s=>addDays(s,6);   // "This Week" = today and the next 6 days (rolling, so it never ends on a Saturday with nothing in it)
const monthEnd=s=>s.slice(0,8)+pad(dim(+s.slice(0,4),+s.slice(5,7)-1));

/* ---------- data ---------- */
const SET_DEF={title:"",currency:"INR",soon:7,start:"",range:"",cal:"",sort:"",stats:true,week:"sun",dates:"in"};
let T=[],LOG=[],SET={...SET_DEF},REV=0,loaded=false;
const LOG_MAX=500;
const VKEY="tasks-view4";
const VDEF={view:"list",cal:true,range:"all",st:"",year:"",month:"",cat:"",rep:"",cur:"",price:"",where:"",sort:"due",group:"smart",q:"",day:"",calM:"",calV:"month",calSel:"",hide:[],wk:0,ap:"n365",acur:"",dk:"",dyear:"",dq:""};
/** @type {any} */
let V={...VDEF};
try{Object.assign(V,JSON.parse(localStorage.getItem(VKEY)||"{}")||{})}catch(e){}
if(!["list","cal","an","done"].includes(V.view))V.view="list";
if(!["month","week","year"].includes(V.calV))V.calV="month";
if(!Array.isArray(V.hide))V.hide=[];
V.q="";V.day="";V.dq="";V.calSel="";V.calM="";V.wk=0;
const keepView=()=>{try{localStorage.setItem(VKEY,JSON.stringify({...V,q:"",day:"",dq:"",calSel:"",calM:"",wk:0}))}catch(e){}};

