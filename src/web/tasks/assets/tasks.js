/*! Homebase Hub - https://github.com/Jackpison/Homebase-Hub
 * Copyright (C) 2026 Jackpison
 * SPDX-License-Identifier: GPL-3.0-only
 * This program is free software: you can redistribute it and/or modify it under the terms of the GNU General Public License
 * as published by the Free Software Foundation, version 3 of the License. It is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.
 * See the GNU General Public License (the LICENSE file) for more details.
 */
// @ts-check
"use strict";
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

/* ---------- dates and repeats ---------- */
// (1.72.0) more repeats: weekly on chosen weekdays (wd: 0 Sunday .. 6 Saturday), monthly on the last day (on "last") or the nth weekday
// (on "nth", nth 1..4 or -1 = the last, dow). The server works the next date out the same way (tasks/lib.php tasks_next_date).
const ordinal=(n,tr=HUB.tr)=>[tr("1st"),tr("2nd"),tr("3rd"),tr("4th")][n-1];
function nthWeekday(y,m,nth,dow){const dm=dim(y,m);if(nth<0){const last=new Date(y,m,dm,12).getDay();return dm-((last-dow+7)%7)}const first=new Date(y,m,1,12).getDay();return Math.min(dm,1+((dow-first+7)%7)+7*(nth-1))}
function nextDate(s,rep,day){
  const d=parse(s),n=Math.max(1,rep.n|0);
  if(rep.unit==="day"){d.setDate(d.getDate()+n);return ymd(d)}
  if(rep.unit==="week"&&Array.isArray(rep.wd)&&rep.wd.length){
    const mon=new Date(d);mon.setDate(d.getDate()-((d.getDay()+6)%7));
    for(let i=1;i<=7*n+7;i++){const c=new Date(d);c.setDate(d.getDate()+i);const cm=new Date(c);cm.setDate(c.getDate()-((c.getDay()+6)%7));
      if(rep.wd.includes(c.getDay())&&Math.round((+cm-+mon)/604800000)%n===0)return ymd(c)}
  }
  if(rep.unit==="week"){d.setDate(d.getDate()+7*n);return ymd(d)}
  if(rep.unit==="month"&&(rep.on==="last"||rep.on==="nth")){
    let y=d.getFullYear(),m=d.getMonth()+n;y+=Math.floor(m/12);m=((m%12)+12)%12;
    return ymd(new Date(y,m,rep.on==="last"?dim(y,m):nthWeekday(y,m,rep.nth,rep.dow),12));
  }
  if(rep.unit==="month"||rep.unit==="year"){
    let y=d.getFullYear(),m=d.getMonth()+(rep.unit==="month"?n:0);
    if(rep.unit==="year")y+=n;
    y+=Math.floor(m/12);m=((m%12)+12)%12;
    return ymd(new Date(y,m,Math.min(day||d.getDate(),dim(y,m)),12));
  }
  return s;
}
function dates(t,from,to){
  const out=[];let s=t.due,guard=0;
  if(t.repeat.unit==="none")return s>=from&&s<=to?[s]:[];
  while(s<=to&&guard++<3000){if(s>=from)out.push(s);if(out.length>=400)break;s=nextDate(s,t.repeat,t.day)}
  return out;
}
/** a repeat in words, in the site's language (or in English, for the PDF) */
function repLabel(r,tr=HUB.tr,loc=GL,short=DSHORT,long=DOW){
  const n=r.n|0||1,u=r.unit;
  if(u==="none")return tr("One-Time");
  if(u==="week"&&Array.isArray(r.wd)&&r.wd.length){
    if(n===1&&r.wd.join()==="1,2,3,4,5")return tr("Every Weekday");
    const nm=r.wd.map(x=>short[x]),days=loc?new Intl.ListFormat(loc,{type:"conjunction"}).format(nm):nm.length>1?nm.slice(0,-1).join(", ")+" and "+nm[nm.length-1]:nm[0];
    return n===1?tr("Every {days}",{days}):tr("Every {n} Week on {days}|Every {n} Weeks on {days}",{n,days});
  }
  const often=n===1?{day:tr("Daily"),week:tr("Weekly"),month:tr("Monthly"),year:tr("Yearly")}[u]:u==="month"&&n===3?tr("Quarterly"):
    u==="day"?tr("Every {n} Day|Every {n} Days",{n}):u==="week"?tr("Every {n} Week|Every {n} Weeks",{n}):u==="month"?tr("Every {n} Month|Every {n} Months",{n}):tr("Every {n} Year|Every {n} Years",{n});
  if(u==="month"&&r.on==="last")return tr("{often} on the Last Day",{often});
  if(u==="month"&&r.on==="nth")return r.nth<0?tr("{often} on the Last {day}",{often,day:long[r.dow]}):tr("{often} on the {nth} {day}",{often,nth:ordinal(r.nth,tr),day:long[r.dow]});
  return often;
}
/** the same in English */
function repEnglish(r){
  const fill=(s,v={})=>(s.includes("|")?s.split("|")[v.n===1?0:1]:s).replace(/\{(\w+)\}/g,(m,k)=>v[k]??m);
  return repLabel(r,fill,"",weekdays("short","en-US"),weekdays("long","en-US"));
}
function repKind(r){
  if(r.unit==="none")return"none";
  if(r.unit==="month"&&[1,3,6].includes(r.n))return"m"+r.n;
  if((r.unit==="day"||r.unit==="week"||r.unit==="year")&&r.n===1)return r.unit;
  return"other";
}
const perYear=r=>({day:365,week:52.18,month:12,year:1}[r.unit]||0)*(r.unit==="week"&&Array.isArray(r.wd)&&r.wd.length?r.wd.length:1)/(r.n||1);
const lead=t=>t.remind>=0?t.remind:SET.soon;
const REMIND={0:"On the Day",1:"1 Day Before",3:"3 Days Before",7:"1 Week Before",14:"2 Weeks Before",30:"1 Month Before",60:"2 Months Before"};
const remindText=n=>REMIND[n]?tr(REMIND[n]):tr("{n} Day Before|{n} Days Before",{n});
/** late | today | soon | up | paused | done. A task due today whose time has passed is overdue. */
function stateOf(t,date){
  if(t.status==="done")return"done";
  if(t.status==="paused")return"paused";
  const n=nowTz(),d=days(parse(date||t.due),parse(n.d));
  if(d<0)return"late";
  if(d===0)return(t.time&&t.time<=n.t&&(!date||date===t.due))?"late":"today";
  return d<=lead(t)?"soon":"up";
}
function whenText(st,date,t){
  const d=days(parse(date),today());
  if(st==="done")return tr("Done");
  if(st==="paused")return tr("Paused");
  if(d===0)return st==="late"?tr("Overdue Since {time}",{time:t12(t.time)}):tr("Due Today");
  if(d===1)return tr("Tomorrow");
  if(d<0)return tr("{n} Day Overdue|{n} Days Overdue",{n:-d});
  if(d<45)return tr("In {n} Day|In {n} Days",{n:d});
  const m=Math.round(d/30.4);return m<18?tr("In {n} Month|In {n} Months",{n:m}):tr("In {n} Year|In {n} Years",{n:Math.round(d/365)});
}
/** each category keeps one of eight colors */
function catColor(c){let h=0;for(const ch of String(c).toLowerCase())h=(h*31+(ch.codePointAt(0)||0))>>>0;return"var(--c"+(h%8)+")"}

/* ---------- money: every task can have its own currency ---------- */
const CURS=HUB.currencies();   // the shell's list, the same as in Cards
const curOf=t=>t.cur||SET.currency||"";
const NF={};
function money(v,cur){
  if(v==null||v==="")return"";
  cur=cur??SET.currency;
  const frac=Math.abs(v%1)>0.004?2:0,k=cur+"|"+frac;   // 1,200 but 12.50
  if(!NF[k]){try{NF[k]=cur?new Intl.NumberFormat(cur==="INR"?"en-IN":"en-US",{style:"currency",currency:cur,maximumFractionDigits:frac,minimumFractionDigits:frac}):new Intl.NumberFormat("en-IN",{maximumFractionDigits:frac,minimumFractionDigits:frac})}catch(e){NF[k]=new Intl.NumberFormat("en-IN",{maximumFractionDigits:2})}}
  return NF[k].format(v);
}
/** {INR: 1200, USD: 30} -> ["₹1,200", "$30"] (the page currency first) */
function sumList(map){
  return Object.keys(map).filter(c=>map[c]).sort((a,b)=>(a===SET.currency?-1:b===SET.currency?1:a.localeCompare(b))).map(c=>money(Math.round(map[c]*100)/100,c));
}
const sums=map=>sumList(map).join(" + ");
const addTo=(map,t,v)=>{if(v){const c=curOf(t);map[c]=(map[c]||0)+v}};

/* ---------- loading and saving ---------- */
function privateScreen(){
  HUB.privateScreen(document.title||"Tasks","Log in to see your tasks.");
}
function take(j){takeLists(j);SET={...SET_DEF,...(j.settings||{})};REV=j.rev|0;for(const k in NF)delete NF[k];loaded=true;setBase(j)}
/** The server's lists. A task that is here already stays the same object: an open editor, card, menu or Undo keeps pointing at it. */
function takeLists(j){
  const old=new Map(T.map(t=>[t.id,t]));
  T=(Array.isArray(j.tasks)?j.tasks:[]).map(n=>{const o=old.get(n.id);if(!o)return n;for(const k in o)if(!(k in n))delete o[k];return Object.assign(o,n)});
  LOG=Array.isArray(j.log)?j.log:[];
}
/* what the server had last (as text), to tell which changes were made here when somebody else saved in the meantime */
let BASE="";
const setBase=j=>{BASE=JSON.stringify({tasks:j.tasks||[],log:j.log||[],settings:{...SET_DEF,...(j.settings||SET)}})};
const same=(a,b)=>{const c=x=>JSON.stringify(x,(k,v)=>v&&typeof v==="object"&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort((p,q)=>p[0]<q[0]?-1:1)):v);return c(a)===c(b)};
/** Somebody else (Telegram, Home, another window) saved first: my changes go on top of their list. A task changed in both places keeps
    theirs; then the answer is false. */
function mergeOnto(j){
  const by=l=>new Map((l||[]).map(x=>[x.id,x])),b=JSON.parse(BASE),was=by(b.tasks),mine=JSON.parse(JSON.stringify(T)),here=by(mine),myLog=LOG,mySet=SET;
  let clean=true;const tasks=[];
  for(const n of j.tasks||[]){
    const w=was.get(n.id),m=here.get(n.id);
    if(!w||(m&&same(m,w)))tasks.push(n);            // new there, or not touched here
    else if(same(n,w)){if(m)tasks.push(m)}          // only changed (or deleted) here
    else{tasks.push(n);if(!m||!same(m,n))clean=false}
  }
  const theirs=by(j.tasks);
  for(const m of mine)if(!theirs.has(m.id)){const w=was.get(m.id);if(!w)tasks.push(m);else if(!same(m,w))clean=false}   // added here; or deleted there
  const bl=by(b.log),ml=by(myLog),log=(j.log||[]).filter(e=>!bl.has(e.id)||ml.has(e.id)),have=by(log);
  for(const e of myLog)if(!bl.has(e.id)&&!have.has(e.id)&&(clean||tasks.some(t=>t.id===e.task&&(t.history||[]).some(h=>h.t===e.t&&h.d===e.d))))log.push(e);
  const setMine=!same(mySet,b.settings);
  take(j);takeLists({tasks,log});if(setMine)SET=mySet;
  return clean;
}
// Tasks Settings > When the Page Opens: applied once per page load, on top of what this browser remembers
let opened=false;
function openWith(){
  applyLook();if(opened)return;opened=true;
  if(SET.start)V.view=SET.start;
  if(SET.range){V.range=SET.range;V.st="";V.day=""}
  if(SET.sort)V.sort=SET.sort;
  if(SET.cal)V.cal=SET.cal==="on";
}
function applyLook(){document.title=SET.title||tr("Tasks")}   // (1.84.14) Page Title, as on the other pages
async function load(){
  // (1.72.0) instant: this tab's last copy shows at once while the fresh list loads
  const HB=window.HUB,sn=HB&&HB.snap?HB.snap.get("tasks"):null;
  if(sn&&Array.isArray(sn.tasks)){take(sn);openWith();HB.snap.stale(true);drawFilters();render()}
  try{
    const r=await HF("api.php",{cache:"no-store"});
    const j=await r.json();
    if(HB&&HB.snap){HB.snap.put("tasks",j.auth?j:null);HB.snap.stale(false)}
    if(j.private&&!j.auth){privateScreen();return}
    take(j);openWith();setStatus("Saved on the server.");
  }catch(e){if(HB&&HB.snap)HB.snap.stale(false);$("list").innerHTML='<div class="empty"><h2>'+tr("Tasks Couldn't Load")+'</h2><p>'+tr("The server didn't answer. Check your connection, then reload the page.")+'</p><button type="button" class="btn">'+tr("Reload")+'</button></div>';$("list").querySelector("button").onclick=()=>location.reload();return}
  drawFilters();render();fromHash();takeImport();
}
/* (1.72.0) the Import Center (Settings > Backup & Restore > Import) hands over tasks from a calendar or Todoist: added unless the same
   name is already due that day, saved as usual, with Undo */
function takeImport(){
  const p=window.HUB&&HUB.importTake?HUB.importTake("tasks"):null;if(!p||!Array.isArray(p.items))return;
  const have=new Set(T.map(t=>t.name.toLowerCase()+"|"+t.due)),n=now(),ids=new Set();let dup=0;
  for(const x of p.items){
    const name=String(x&&x.name||"").trim().slice(0,120),due=/^\d{4}-\d{2}-\d{2}$/.test(x&&x.due)?x.due:todayS();if(!name)continue;
    const key=name.toLowerCase()+"|"+due;if(have.has(key)){dup++;continue}have.add(key);
    const rep=x.repeat&&["day","week","month","year"].includes(x.repeat.unit)?x.repeat:{n:1,unit:"none"};
    const t={id:uid(),name,due,time:/^\d{2}:\d{2}$/.test(x.time||"")?x.time:"",repeat:rep,price:null,cur:"",mode:"",cat:String(x.cat||"").slice(0,40),remind:-1,url:"",notes:String(x.notes||"").slice(0,4000),
      updated:n,day:+due.slice(8,10),pay:"",auto:false,status:"active",created:n,doneAt:0,history:[]};
    T.push(t);ids.add(t.id);
  }
  if(ids.size){save();drawFilters();render()}
  const msg=(ids.size?tr("Added {n} task from {name}.|Added {n} tasks from {name}.",{n:ids.size,name:trm(p.src||"the import")}):tr("Nothing new to add."))+(dup?" "+tr("Already here: {n}.",{n:dup}):"");
  snack(msg,ids.size?()=>{T=T.filter(t=>!ids.has(t.id));save();drawFilters();render()}:undefined);
}
/* Saving: the whole list goes to the server. `ver` counts changes made here, so an answer for an older list never
   replaces changes made while it was on its way. */
let saveT=0,big=false,saving=false,again=false,ver=0,savedVer=0;
function setStatus(m){HUB.savedLine($("status"),m)}
function save(){ver++;clearTimeout(saveT);setStatus("Saving…");saveT=setTimeout(()=>{saveT=0;push()},0)}   // at once (it waited a third of a second until 1.89.19, and leaving the page in that moment lost the change); changes made while one is on its way go together after it
// Leaving the page: what is not sent yet goes now. One that has to wait for the save on its way, or a long list still on its way, may not arrive, so the browser asks first.
addEventListener("pagehide",()=>{if(saveT&&!saving){clearTimeout(saveT);saveT=0;push()}});
addEventListener("beforeunload",e=>{if(saving&&(again||saveT||big)){e.preventDefault();e.returnValue=""}});
document.addEventListener("hub:retry",()=>{setStatus("Saving…");push()});   // (1.89.15) a save the host's firewall blocked, sent again when you come back (00-head.js)
async function push(){
  if(saving){again=true;return}
  saving=true;
  const sent=ver;
  try{
    const body=JSON.stringify({action:"save",rev:REV,tasks:T,log:LOG,settings:SET});big=body.length>15000;   // a longer list may not arrive once the page is left (hubFetch)
    const r=await HF("api.php",{method:"POST",headers:{"Content-Type":"application/json"},body});
    const j=await r.json().catch(()=>({}));
    if(r.status===401){setStatus(tr("You were logged out. Log in to save your change."));if(window.HUB)HUB.login("Log in to save your change.").then(()=>push(),()=>{});return}
    if(r.status===409&&j.data){if(!mergeOnto(j.data))toast("Tasks were changed in another window. Showing the latest version; make your change again.");ver++;drawFilters();render();again=true;return}
    if(!r.ok||!j.ok)throw{why:HUB.failWhy(r.status,j.error)};   // (1.86.20) the shell's one reason
    REV=j.rev;savedVer=sent;if(Array.isArray(j.tasks))setBase({...j,settings:JSON.parse(body).settings});
    if(ver!==sent){again=true;return}   // changed meanwhile: send the newer list (finally below)
    if(Array.isArray(j.tasks)){takeLists(j);render()}
    setStatus("Saved on the server.");
  }catch(e){setStatus(trm(e&&e.why||"Couldn't reach the server.")+" "+tr("Your change is kept on this page and will be saved with the next change."))}
  finally{saving=false;if(again){again=false;push()}}
}
/** Back on this page: what Telegram, Home or another window changed meanwhile shows, and a change that could not be sent goes now. */
let fresh=Date.now();
async function refresh(){
  if(!loaded||saving||saveT||Date.now()-fresh<20000)return;
  fresh=Date.now();if(ver!==savedVer){push();return}
  try{
    const r=await HF("api.php",{cache:"no-store"}),j=await r.json();
    if(!j.auth||!Array.isArray(j.tasks)||(j.rev|0)===REV||ver!==savedVer||saving||document.querySelector("dialog[open]"))return;
    take(j);if(window.HUB&&HUB.snap)HUB.snap.put("tasks",j);drawFilters();render();
  }catch{}
}

/* ---------- what's on screen ---------- */
const modeName=m=>m==="online"?tr("Online"):m==="offline"?tr("Offline"):"";
function matches(t){
  const q=V.q.trim().toLowerCase();
  if(q&&!(t.name+" "+t.cat+" "+t.notes+" "+repLabel(t.repeat)+" "+(t.mode||"")+" "+modeName(t.mode)+" "+curOf(t)).toLowerCase().includes(q))return false;
  if(V.cat&&(V.cat==="-"?t.cat!=="":t.cat!==V.cat))return false;
  if(V.rep&&repKind(t.repeat)!==V.rep)return false;
  if(V.cur&&curOf(t)!==V.cur)return false;
  if(V.where&&t.mode!==V.where)return false;
  if(V.price==="paid"&&t.price==null||V.price==="free"&&t.price!=null)return false;
  return true;
}
function rangeEnd(r){const t0=todayS();return r==="week"?weekEnd(t0):r==="month"?monthEnd(t0):r==="year"?t0.slice(0,4)+"-12-31":""}
/** the rows for a range: All Tasks = each task once at its next date; This Week / Month / Year = every date until then, overdue ones first */
function rowsFor(range){
  const t0=todayS(),end=rangeEnd(range),stOk=st=>!V.st||(V.st==="soon"?st==="soon"||st==="today":st===V.st);
  const dateOk=d=>(!V.year||d.slice(0,4)===V.year)&&(!V.month||d.slice(5,7)===V.month);
  const rows=[];
  for(const t of T){
    if(t.status==="done"||!matches(t))continue;
    if(V.day){if(t.status==="active")dates(t,V.day,V.day).forEach(d=>rows.push({t,d,st:d===t.due?stateOf(t,d):"up",occ:d!==t.due}));continue}
    if(range==="all"){const st=stateOf(t);if(stOk(st)&&dateOk(t.due))rows.push({t,d:t.due,st,occ:false});continue}
    if(t.status!=="active")continue;
    if(t.due<t0){if(stOk("late")&&dateOk(t.due))rows.push({t,d:t.due,st:"late",occ:false})}
    dates(t,t.due<t0?t0:t.due,end).forEach(d=>{if(d<t0)return;const st=d===t.due?stateOf(t,d):"up";if(stOk(st)&&dateOk(d))rows.push({t,d,st,occ:d!==t.due})});
  }
  return rows;
}
function rowsNow(){
  const rows=rowsFor(V.range),last=x=>x.st==="paused"?1:0;
  const by={
    due:(a,b)=>last(a)-last(b)||a.d.localeCompare(b.d)||(a.t.time||"99").localeCompare(b.t.time||"99")||a.t.name.localeCompare(b.t.name),
    "due-":(a,b)=>last(a)-last(b)||b.d.localeCompare(a.d)||a.t.name.localeCompare(b.t.name),
    price:(a,b)=>(a.t.price??Infinity)-(b.t.price??Infinity)||by.due(a,b),
    "price-":(a,b)=>(b.t.price??-1)-(a.t.price??-1)||by.due(a,b),
    name:(a,b)=>a.t.name.localeCompare(b.t.name,undefined,{sensitivity:"base"})||by.due(a,b),
    cat:(a,b)=>(a.t.cat||"\uffff").localeCompare(b.t.cat||"\uffff")||by.due(a,b),
    on:(a,b)=>({online:0,offline:1,"":2}[a.t.mode||""]-{online:0,offline:1,"":2}[b.t.mode||""])||by.due(a,b),
    off:(a,b)=>({offline:0,online:1,"":2}[a.t.mode||""]-{offline:0,online:1,"":2}[b.t.mode||""])||by.due(a,b),
    new:(a,b)=>b.t.created-a.t.created||by.due(a,b),
    upd:(a,b)=>b.t.updated-a.t.updated||by.due(a,b)
  };
  rows.sort(by[V.sort]||by.due);
  return rows;
}
const ST_ORDER={late:0,today:1,soon:2,up:3,paused:4,done:5};
const ST_NAME={late:"Overdue",today:"Due Today",soon:"Due Soon",up:"Coming Up",paused:"Paused",done:"Done"};
function groupKey(r){
  if(V.group==="smart"){
    if(r.st==="paused")return"9";
    const d=days(parse(r.d),today());
    if(d<0||(d===0&&r.st==="late"))return"0";
    if(d===0)return"1";if(d===1)return"2";if(d<=6)return"3";if(d<=13)return"4";
    if(r.d<=monthEnd(todayS()))return"5";
    return"6-"+r.d.slice(0,7);
  }
  if(r.st==="paused"&&(V.group==="month"||V.group==="year"))return"~";
  if(V.group==="month")return r.d.slice(0,7);
  if(V.group==="year")return r.d.slice(0,4);
  if(V.group==="cat")return r.t.cat||"";
  if(V.group==="where")return{online:"1",offline:"2"}[r.t.mode]||"3";
  if(V.group==="state")return String(ST_ORDER[r.st]);
  return"";
}
function groupName(k){
  if(V.group==="smart"){
    if(k[0]==="6"){return monthYear(k.slice(2))}
    return{0:tr("Overdue"),1:tr("Today"),2:tr("Tomorrow"),3:tr("This Week"),4:tr("Next Week"),5:tr("Later This Month"),9:tr("Paused")}[k]||"";
  }
  if(k==="~")return tr("Paused");
  if(V.group==="month")return monthYear(k);
  if(V.group==="year")return k;
  if(V.group==="cat")return k||tr("No Category");
  if(V.group==="where")return{1:tr("Online"),2:tr("Offline"),3:tr("Online or Offline Not Set")}[k];
  if(V.group==="state")return tr(ST_NAME[Object.keys(ST_ORDER).find(s=>String(ST_ORDER[s])===k)]);
  return"";
}
const modeTag=m=>m==="online"?'<span class="tag on">'+SVG(IC.globe,"")+tr("Online")+'</span>':m==="offline"?'<span class="tag off">'+SVG(IC.shop,"")+tr("Offline")+'</span>':"";
function tagsHtml(t){
  return [t.cat?'<span class="tag cat" style="--cc:'+catColor(t.cat)+'">'+esc(t.cat)+'</span>':"",
    '<span class="tag">'+SVG(IC.rep,"")+esc(repLabel(t.repeat))+'</span>',
    modeTag(t.mode),
    t.time?'<span class="tag">'+SVG(IC.clock,"")+t12(t.time)+'</span>':"",
    t.notes?'<span class="tag notes" data-tip="'+esc(t.id)+'" tabindex="0" aria-label="'+esc(tr("Notes")+": "+t.notes.slice(0,200))+'">'+SVG(IC.note,"")+tr("Notes")+'</span>':""].join("");
}
const COLL=new Set();
function rowHtml(r){
  const t=r.t,st=r.st,d=parse(r.d),ds=days(d,today());
  let dl=st==="late"?whenText(st,r.d,t):ds===0?tr("Today"):ds===1?tr("Tomorrow"):fmtD(r.d,d.getFullYear()===today().getFullYear()?{weekday:"short",day:"numeric",month:"short"}:{weekday:"short",day:"numeric",month:"short",year:"numeric"});
  if(t.time&&st!=="late"&&st!=="paused")dl+=", "+t12(t.time);
  if(st==="paused")dl=tr("Paused");
  const cb=t.status==="paused"?'<button type="button" class="cb pz" data-a="resume" aria-label="'+esc(tr("Resume {name}",{name:t.name}))+'" title="'+esc(tr("Resume"))+'">'+SVG(IC.play,"")+'</button>'
    :r.occ?'<span class="cb occ" aria-hidden="true"></span>'
    :'<button type="button" class="cb" data-a="done" aria-label="'+esc(tr("Mark {name} done",{name:t.name}))+'" title="'+esc(t.repeat.unit==="none"?tr("Mark Done"):tr("Mark Done and Move to the Next Date"))+'">'+SVG(IC.check,"")+'</button>';
  return '<div class="row s-'+st+(r.occ?' occ':'')+'" data-id="'+esc(t.id)+'" role="button" tabindex="0" aria-label="'+esc(t.name)+', '+esc(whenText(st,r.d,t))+'">'+cb+
    '<div class="nm"><b>'+esc(t.name)+'</b><span class="meta"><span class="dl">'+esc(dl)+'</span>'+
    (t.repeat.unit!=="none"?'<span class="mt">'+SVG(IC.rep,"")+esc(repLabel(t.repeat))+'</span>':"")+
    (t.cat?'<span class="mt mc" style="--cc:'+catColor(t.cat)+'"><i></i>'+esc(t.cat)+'</span>':"")+
    (t.mode?'<span class="mt">'+SVG(t.mode==="online"?IC.globe:IC.shop,"")+modeName(t.mode)+'</span>':"")+
    (r.occ?'<span class="mt"><em>'+tr("Later Date")+'</em></span>':"")+
    (t.notes?'<span class="mt notes" data-tip="'+esc(t.id)+'" tabindex="0" aria-label="'+esc(tr("Notes")+": "+t.notes.slice(0,200))+'">'+SVG(IC.note,"")+tr("Notes")+'</span>':"")+
    '</span></div>'+
    '<div class="amt num'+(t.price==null?" none":"")+'">'+(t.price==null?"":esc(money(t.price,curOf(t))))+'</div>'+
    '<div class="act"><button type="button" class="ib" data-a="more" aria-label="'+esc(tr("More for {name}",{name:t.name}))+'" title="'+esc(tr("More"))+'" aria-haspopup="menu">'+SVG(IC.dots,"")+'</button></div></div>';
}
const nTasks=n=>tr("{n} Task|{n} Tasks",{n});
function render(){
  if(!loaded)return;
  $("vlist").hidden=V.view!=="list";$("vcal").hidden=V.view!=="cal";$("van").hidden=V.view!=="an";$("vdone").hidden=V.view!=="done";
  $("app").dataset.view=V.view;   // the style sheet shows the buttons and the add box a view can use (Analytics and Completed add nothing)
  drawStats();hideTip();
  if(V.view!=="list")drawHead([]);
  if(V.view==="cal")return drawCalView();
  if(V.view==="an")return drawAnalytics();
  if(V.view==="done")return drawDone();
  drawStrip();drawChips();
  const rows=rowsNow(),list=$("list"),evs=V.day?evList(evOn(V.day)):"";drawHead(rows);
  if(!T.some(t=>t.status!=="done")){
    list.innerHTML='<div class="empty"><h2>'+tr("No Tasks Yet")+'</h2><p>'+tr("Add renewals, bills, subscriptions and anything else with a date. The one due next is always at the top.")+'</p><button type="button" class="btn pri" data-a="new">'+SVG("M12 5v14M5 12h14")+tr("Add Your First Task")+'</button></div>';
    $("count").textContent="";return;
  }
  if(!rows.length){
    list.innerHTML=evs+'<div class="empty"><h2>'+tr("Nothing Here")+'</h2><p>'+(V.day?esc(tr("No tasks on {date}.",{date:fmtD(V.day)})):{week:tr("Nothing is due this week with these filters."),month:tr("Nothing is due this month with these filters."),year:tr("Nothing is due this year with these filters.")}[V.range]||tr("No task fits these filters."))+'</p><button type="button" class="btn" data-a="clear">'+tr("Show All")+'</button></div>';
    $("count").textContent="";return;
  }
  const groups=new Map();
  for(const r of rows){const k=groupKey(r);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r)}
  let keys=[...groups.keys()];
  if(V.group==="cat")keys.sort((a,b)=>(a||"\uffff").localeCompare(b||"\uffff"));
  else if(V.group!=="none")keys.sort((a,b)=>a==="~"?1:b==="~"?-1:V.sort==="due-"&&(V.group==="month"||V.group==="year")?b.localeCompare(a):a.localeCompare(b,undefined,{numeric:true}));
  list.innerHTML=evs+keys.map(k=>{
    const g=groups.get(k),m={};g.forEach(r=>addTo(m,r.t,r.t.price||0));const sm=sums(m),shut=COLL.has(k);
    return (V.group==="none"?"":'<h2 class="gh gk-'+(V.group==="smart"?k[0]:"x")+(shut?" closed":"")+'" data-g="'+esc(k)+'" role="button" tabindex="0" aria-expanded="'+!shut+'"><span>'+esc(groupName(k))+'</span>'+SVG("M6 9l6 6 6-6","")+'<small class="num">'+g.length+(sm&&SET.stats!==false?" · "+esc(sm):"")+'</small></h2>')+(shut?"":'<div class="tbx">'+g.map(rowHtml).join("")+'</div>');
  }).join("");
  const m={};rows.forEach(r=>addTo(m,r.t,r.t.price||0));
  $("count").textContent=nTasks(rows.length)+(sums(m)?", "+tr("{sum} in Total",{sum:sums(m)}):"");
}

/* ---------- a task typed in plain words: "Netflix 649 monthly 5 Nov 9.30pm" -> name, price, repeat, date and time ----------
   The server reads the same words the same way (nt_parse_add in notify.php: Telegram and Home). Both are checked with one list,
   tests/fixtures/quick_add.json: a new way to write something goes there first. */
const QMON="january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec";
const QDAY="monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tues|tue|wed|thurs|thur|thu|fri|sat|sun";
const QCUR=/** @type {[string,RegExp][]} */ ([["INR",/₹|rs|inr|rupee/],["USD",/\$|usd|dollar/],["EUR",/€|eur/],["GBP",/£|gbp|pound/],["JPY",/¥|jpy|yen/]]);
/* the page's own language, next to English: today and tomorrow, the days, the months, and the word before a time */
const QAT={de:"um|am|bis|ab",fr:"à|le|avant",es:"a las|a la|el",it:"alle|il|entro",pt:"às|as|em|no",nl:"om|op",sv:"klockan|kl|på|den",da:"klokken|kl|på|den",nb:"klokken|kl|på|den",fi:"klo",pl:"o",cs:"v",ro:"la|pe",el:"στις",uk:"о",ru:"в",tr:"saat",id:"pukul|jam",vi:"lúc"};
const rxEsc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
let QL=/** @type {any} */ (null);
function quickWords(){
  if(QL)return QL;
  QL={day:{},wd:{},mon:{},at:""};
  if(!GL)return QL;
  try{
    const rel=new Intl.RelativeTimeFormat(GL,{numeric:"auto"});
    [0,1,2].forEach(n=>{const w=rel.format(n,"day").toLowerCase();if(!/\d/.test(w))QL.day[w]=n});
    for(let i=0;i<7;i++)QL.wd[new Intl.DateTimeFormat(GL,{weekday:"long"}).format(new Date(2026,1,1+i,12)).toLowerCase()]=i;
    for(let i=0;i<12;i++)["long","short"].forEach(l=>{const o=/** @type {any} */ ({day:"numeric",month:l}),p=new Intl.DateTimeFormat(GL,o).formatToParts(new Date(2026,i,5,12)).find(x=>x.type==="month");if(p&&/\p{L}/u.test(p.value))QL.mon[p.value.toLowerCase().replace(/\.$/,"")]=i});
    QL.at=QAT[GL.slice(0,2)]||"";
  }catch(e){}
  return QL;
}
/** @param {string} src  @param {string} [base] the date when none is written  @param {{d:string,t:string}} [at] now */
function parseQuick(src,base,at){
  const nowT=at||nowTz(),t0=nowT.d,L=quickWords(),any=o=>Object.keys(o).sort((a,b)=>b.length-a.length).map(rxEsc).join("|");
  let s=" "+String(src).replace(/\s+/g," ").trim().replace(/\b([ap])\.\s?m\b\.?/gi,"$1m")+" ";
  const t={repeat:/** @type {any} */ ({n:1,unit:"none"}),cur:"",price:/** @type {number|null} */ (null),time:"",due:"",name:""};
  // a word is taken out with the small word before it ("by Friday", "due on 5 Nov", "at 9pm") and the comma after it
  const pre="\\s(?:due\\s+)?(?:(?:at|by|on|before|until|till|around"+(L.at?"|"+L.at:"")+")\\s+|@\\s*)?",end="[,;.]?(?=\\s)";
  const take=(re,p)=>{const m=s.match(new RegExp((p??pre)+re+end,"iu"));if(m)s=s.replace(m[0]," ");return m};
  const hm=(h,mi)=>pad(h)+":"+pad(mi),wday=x=>["su","mo","tu","we","th","fr","sa"].indexOf(x.slice(0,2).toLowerCase()),dow=d=>parse(d).getDay();
  const real=(y,m,d)=>{const x=y+"-"+pad(m)+"-"+pad(d);return m>0&&m<13&&ymd(parse(x))===x?x:""};
  const soon=(m,d)=>{const y=+t0.slice(0,4),a=real(y,m,d);return a&&a>=t0?a:real(y+1,m,d)};   // no year written: the next such date
  const next=(w,from)=>addDays(t0,((w-dow(t0)+7)%7)||(from?7:0));
  const nth=d=>{for(let i=0;i<3;i++){const b=parse(t0.slice(0,8)+"01");b.setMonth(b.getMonth()+i);const x=real(b.getFullYear(),b.getMonth()+1,d);if(x&&x>=t0)return x}return""};
  let m,due="",said=false,part="",late=false;
  // in 45 minutes, in 2 hours
  if(m=take("in\\s+(an?|\\d{1,3})\\s+(min|mins|minutes?|h|hrs?|hours?)")){
    const n=/^a/i.test(m[1])?1:+m[1],k=parse(t0).getTime()+(+nowT.t.slice(0,2)*60+ +nowT.t.slice(3)+n*(/^m/i.test(m[2])?1:60)-720)*60000,d=new Date(k);
    due=ymd(d);t.time=hm(d.getHours(),d.getMinutes());said=true;
  }
  // repeats
  if(m=take("(?:every\\s+)?weekdays?"))t.repeat={n:1,unit:"week",wd:[1,2,3,4,5]};
  else if(m=take("(?:every\\s+weekend|weekends)"))t.repeat={n:1,unit:"week",wd:[0,6]};
  else if(m=take("(?:every|each)\\s+((?:"+QDAY+")s?(?:(?:\\s*,\\s*|\\s+and\\s+|\\s*&\\s*|\\s+)(?:and\\s+)?(?:"+QDAY+")s?)*)"))
    t.repeat={n:1,unit:"week",wd:[...new Set(m[1].toLowerCase().match(/[a-z]+/g).filter(x=>x!=="and").map(wday))].sort((a,b)=>a-b)};
  else if(m=take("(?:every|each)\\s+(\\d{1,2})(?:st|nd|rd|th)")){t.repeat={n:1,unit:"month"};due=nth(+m[1]);said=!!due}
  else if(m=take("(?:every|each)\\s+(morning|afternoon|evening|night)")){t.repeat={n:1,unit:"day"};part=m[1]}
  else if(m=take("every\\s+(other|\\d{1,2}|two|three|six)\\s+(day|week|month|year)s?"))t.repeat={n:Math.max(1,{other:2,two:2,three:3,six:6}[m[1].toLowerCase()]||+m[1]),unit:m[2].toLowerCase()};
  else if(m=take("(fortnightly|bi-?weekly|every\\s+fortnight|half[- ]yearly|quarterly|every\\s+quarter)"))t.repeat=/^h/i.test(m[1])?{n:6,unit:"month"}:/quarter/i.test(m[1])?{n:3,unit:"month"}:{n:2,unit:"week"};
  else if(m=take("(?:(daily|weekly|monthly|yearly|annually|annual)|(?:every|each|per)\\s+(day|week|month|year))"))
    t.repeat={n:1,unit:m[2]?m[2].toLowerCase():{d:"day",w:"week",m:"month"}[m[1][0].toLowerCase()]||"year"};
  // times
  if(!t.time){
    if(m=take("(\\d{1,2})(?:\\s?[:.h]\\s?([0-5]\\d)|\\s([0-5]\\d)|([0-5]\\d))?\\s*(am|pm)")){
      const h=+m[1];if(h<24)t.time=hm(h>12?h:h%12+(/p/i.test(m[5])?12:0),+(m[2]||m[3]||m[4]||0));
    }
    else if(m=take("([01]?\\d|2[0-3])[:h]([0-5]\\d)(?:\\s*(?:uhr|h))?"))t.time=hm(+m[1],+m[2]);
    else if(m=take("([01]?\\d|2[0-3])\\.([0-5]\\d)(?:\\s*(?:uhr|h))?","\\s(?:due\\s+)?(?:(?:at|by|before|until|till|around"+(L.at?"|"+L.at:"")+")\\s+|@\\s*)")){t.time=hm(+m[1],+m[2]);late=!GL&&+m[1]<12&&m[1].length<2}
    else if(m=take("(noon|midday|midnight)"))t.time=/^m.*t$/i.test(m[1])?"23:59":"12:00";
  }
  // parts of the day: they name the day's usual hour, or say which 9 is meant
  if(m=take("(?:(tonight)|this\\s+(morning|afternoon|evening))")){due=t0;said=true;part=m[1]?"tonight":m[2]}
  else if(!part&&(m=s.match(new RegExp("\\s((?:today|tomorrow|tmrw?|"+QDAY+")\\s+)(morning|afternoon|evening|night)"+end,"iu")))){part=m[2];s=s.replace(m[0]," "+m[1].trim())}
  // dates
  const word=any(L.day),wds=any(L.wd),mons=QMON+(GL?"|"+any(L.mon):""),mi=x=>{x=x.toLowerCase();const i="jan feb mar apr may jun jul aug sep oct nov dec".split(" ").indexOf(x.slice(0,3));return(x in L.mon?L.mon[x]:i)+1};
  if(said){}
  else if(m=take("(?:the\\s+)?day\\s+after\\s+tomorrow"))due=addDays(t0,2);
  else if(m=take("(today|tomorrow|tmrw?|tomorow"+(word?"|"+word:"")+")")){const w=m[1].toLowerCase();due=addDays(t0,w==="today"?0:w in L.day?L.day[w]:1);said=true}
  else if(m=take("in\\s+(an?|\\d{1,3})\\s+(day|week|month|year)s?")){const n=/^a/i.test(m[1])?1:+m[1],u=m[2].toLowerCase();due=nextDate(t0,{n,unit:u},+t0.slice(8))}
  else if(m=take("(?:next|the\\s+next)\\s+(week|month|year)"))due=nextDate(t0,{n:1,unit:m[1].toLowerCase()},+t0.slice(8));
  else if(m=take("(?:(?:this|the)\\s+)weekend"))due=dow(t0)===0?t0:next(6);
  else if(m=take("(?:the\\s+)?end\\s+of\\s+(?:the\\s+|this\\s+)?month"))due=monthEnd(t0);
  else if(m=take("(\\d{4})-(\\d{1,2})-(\\d{1,2})"))due=real(+m[1],+m[2],+m[3]);
  else if(m=take("(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th|\\.)?\\s+(?:of\\s+|de\\s+)?("+mons+")\\.?(?:,?\\s+(?:de\\s+)?(\\d{4}))?"))due=m[3]?real(+m[3],mi(m[2]),+m[1]):soon(mi(m[2]),+m[1]);
  else if(m=take("("+mons+")\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?"))due=m[3]?real(+m[3],mi(m[1]),+m[2]):soon(mi(m[1]),+m[2]);
  else if(m=take("(\\d{1,2})([/.-])(\\d{1,2})\\2(\\d{4}|\\d{2})")||take("(\\d{1,2})(/)(\\d{1,2})")){   // 5/12 is 5 December; month first when Tasks Settings writes dates that way, or when the other order is no date
    let a=+m[1],b=+m[3];if(b>12||(SET.dates==="us"&&!GL&&m[2]==="/"&&a<13))[a,b]=[b,a];
    due=m[4]?real(+(m[4].length===2?"20"+m[4]:m[4]),b,a):soon(b,a);
  }
  else if(m=take("the\\s+(\\d{1,2})(?:st|nd|rd|th)"))due=nth(+m[1]);
  else if(m=take("(?:(?:next|this|coming)\\s+)?(monday|tuesday|wednesday|thursday|friday|saturday|sunday)"))due=next(wday(m[1]),true);
  else if(m=take("("+QDAY+")","\\s(?:due\\s+)?(?:on|by|before|next|this|until)\\s+"))due=next(wday(m[1]),true);
  else if(wds&&(m=take("("+wds+")")))due=next(L.wd[m[1].toLowerCase()],true);
  // "at 9" once the date is out: only as the last words, so "at 9 Elm Street" stays a name
  if(!t.time&&(m=s.match(new RegExp("\\s(?:at"+(L.at?"|"+L.at:"")+"|by|@)\\s*([01]?\\d|2[0-3])(?:\\s*(?:o'?\\s?clock|uhr|h))?[,;.]?\\s*$","iu")))){s=s.slice(0,m.index)+" ";t.time=hm(+m[1],0);late=!GL&&+m[1]>0&&+m[1]<12&&m[1].length<2}
  // no am or pm: the evening after "tonight"; 1 to 6 is the afternoon; today it is the next one to come
  if(late){const h=+t.time.slice(0,2);if(/night|evening|afternoon/i.test(part)||h<7||(!part&&(due||base||t0)===t0&&t.time<=nowT.t))t.time=hm(h+12,+t.time.slice(3))}
  if(part&&!t.time)t.time={morning:"09:00",afternoon:"15:00",evening:"19:00",tonight:"20:00",night:"21:00"}[part.toLowerCase()];
  // the price: a number with a currency anywhere, or the last thing written ("Buy 2 eggs" has none)
  const num="(\\d[\\d.,]*)",sign="(₹|rs\\.?|inr|\\$|usd|€|eur|£|gbp|¥|jpy)",unit="(₹|rs|inr|rupees?|\\$|usd|dollars?|€|eur|euros?|£|gbp|pounds?|¥|jpy|yen)";
  if(m=take(sign+"\\s?"+num,"\\s"))m=[m[0],m[2],m[1]];else if(!(m=take(num+"\\s?"+unit,"\\s")))m=s.match(new RegExp("\\s"+num+"\\s*$"));
  if(m){
    const last=m[1].replace(/[.,]+$/,"").match(/^(.*?)(?:[.,](\d{1,2}))?$/),v=last?+(last[1].replace(/[.,]/g,"")+"."+(last[2]||0)):NaN;
    if(v>=0&&v<1e10){t.price=Math.round(v*100)/100;if(!m[2])s=s.slice(0,m[0].length*-1);const c=(m[2]||"").toLowerCase();if(c)t.cur=(QCUR.find(x=>x[1].test(c))||[""])[0]}
  }
  let name=s.replace(/\s+/g," ").replace(/\s+([,;.])/g,"$1").replace(/^[\s,;.–-]+|[\s,;–-]+$/g,"");
  if(due||t.time||t.repeat.unit!=="none")name=name.replace(/\s+(?:at|by|on|due|before|every|until)$/i,"");
  t.name=name?name.charAt(0).toUpperCase()+name.slice(1):"";
  t.due=due||base||V.day||t0;
  if(t.repeat.wd&&!t.repeat.wd.includes(dow(t.due))||!due&&t.repeat.wd&&t.time&&t.due===t0&&t.time<=nowT.t){let d=t.due;do d=addDays(d,1);while(!t.repeat.wd.includes(dow(d)));t.due=d}
  else if(!due&&t.time&&t.due===t0&&t.time<=nowT.t)t.due=addDays(t0,1);   // 9am typed in the afternoon: tomorrow
  return t;
}
/* ---------- side panel: lists, views and categories ---------- */
const TI={today:"M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4",
  late:"M12 8v5M12 17h.01M10.3 3.9L2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z",
  week:"M4 6h16v15H4zM4 10h16M8 3v4M16 3v4M8 15h8",month:"M4 6h16v15H4zM4 10h16M8 3v4M16 3v4M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01",
  all:"M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01",paused:"M8 5v14M16 5v14",
  cal:"M4 6h16v15H4zM4 10h16M8 3v4M16 3v4",an:"M4 20V10M10 20V4M16 20v-7M22 20H2",done:"M5 12.5l4.5 4.5L19 7.5"};
/* what each list shows. Its number and opening it use the same choice, so the number is always what you see. */
const LISTS={all:()=>({range:"all",st:"",year:"",month:"",cat:"",rep:"",cur:"",price:"",where:"",q:"",day:""}),
  today:()=>({range:"all",st:"",cat:"",day:todayS()}),late:()=>({range:"all",st:"late",cat:"",day:""}),
  week:()=>({range:"week",st:"",cat:"",day:""}),month:()=>({range:"month",st:"",cat:"",day:""}),paused:()=>({range:"all",st:"paused",cat:"",day:""})};
const NOCAT="-";
function rowsWith(o){const was=V;V={...V,...o};try{return rowsFor(V.range)}finally{V=was}}
/** everything due in the next 12 months (an overdue task counts once) */
function yearAhead(){
  const t0=todayS(),m={};
  for(const t of T){
    if(t.status!=="active"||!t.price)continue;
    const late=stateOf(t)==="late",n=dates(t,t0,addDays(t0,364)).filter(d=>!(late&&d===t.due)).length+Number(late);
    if(n)addTo(m,t,t.price*n);
  }
  return sumList(m);
}
function drawStats(){
  const box=$("stats"),lv=V.view==="list",had=box.contains(document.activeElement)?/** @type {any} */ (document.activeElement).dataset:null;
  const on={today:V.day===todayS(),late:V.st==="late",paused:V.st==="paused"},plain=!V.st&&!V.day&&!V.cat;
  on.week=plain&&V.range==="week";on.month=plain&&V.range==="month";on.all=plain&&V.range==="all"&&!V.year&&!V.month;
  const row=(attr,k,label,end,pressed,zero)=>'<button type="button" class="srow k-'+k+(zero?" zero":"")+'" '+attr+' aria-pressed="'+!!pressed+'"><i class="ico">'+SVG(TI[k],"")+'</i><span class="sl">'+label+'</span>'+end+'</button>';
  const list=(k,label)=>{const n=rowsWith(LISTS[k]()).length;return row('data-s="'+k+'"',k,label,'<b class="n num">'+n+'</b>',lv&&on[k],!n)};
  const view=(k,label,end)=>row('data-view="'+k+'"',k,label,end,V.view===k,false);
  const ly=SET.stats!==false?yearAhead():[],ms=todayS().slice(0,7),dm=LOG.filter(e=>tsDay(e.t).startsWith(ms)).length;   // done this month
  const every={},shown={};
  for(const t of T)if(t.status!=="done")every[t.cat||NOCAT]=(every[t.cat||NOCAT]||0)+1;
  rowsWith({range:"all",st:"",day:"",cat:""}).forEach(r=>{shown[r.t.cat||NOCAT]=(shown[r.t.cat||NOCAT]||0)+1});
  const cats=Object.keys(every).filter(c=>c!==NOCAT).sort((a,b)=>every[b]-every[a]||a.localeCompare(b));
  if(cats.length&&every[NOCAT])cats.push(NOCAT);
  box.innerHTML=list("all",tr("Tasks"))+list("today",tr("Today"))+list("late",tr("Overdue"))+list("week",tr("This Week"))+list("month",tr("This Month"))+list("paused",tr("Paused"))+
    '<h2 class="slh">'+tr("Views")+'</h2>'+view("cal",tr("Calendar"),"")+view("an",tr("Analytics"),ly.length?'<em class="num" title="'+esc(tr("Due in the next 12 months"))+'">'+esc(tr("{sum} a year",{sum:ly[0]+(ly.length>1?" +":"")}))+'</em>':"")+
    view("done",tr("Completed"),dm?'<em class="num">'+tr("{n} this month",{n:dm})+'</em>':"")+
    (V.view==="cal"?'<div class="calside"><h2 class="slh">'+tr("Calendars")+'</h2>'+calRows()+'</div>':"")+
    (cats.length?'<h2 class="slh">'+tr("Categories")+'</h2>'+cats.map(c=>'<button type="button" class="srow crw'+(shown[c]?"":" zero")+'" data-c="'+esc(c)+'" aria-pressed="'+(lv&&V.cat===c)+'"><i class="cdot"'+(c===NOCAT?"":' style="--cc:'+catColor(c)+'"')+'></i><span class="sl">'+(c===NOCAT?tr("No Category"):esc(c))+'</span><b class="n num">'+(shown[c]||0)+'</b></button>').join(""):"");
  const bs=[...box.querySelectorAll("button")];
  if(had){const b=bs.find(x=>x.dataset.s===had.s&&x.dataset.view===had.view&&x.dataset.c===had.c&&x.dataset.cal===had.cal);if(b)b.focus({preventScroll:true})}
  const cur=bs.find(x=>x.getAttribute("aria-pressed")==="true");   // on a phone the lists are one row to swipe: the open one stays in view
  if(cur&&box.scrollWidth>box.clientWidth+1){const r=cur.getBoundingClientRect(),w=box.getBoundingClientRect();if(r.left<w.left)box.scrollLeft-=w.left-r.left+10;else if(r.right>w.right-10)box.scrollLeft+=r.right-w.right+10}
}
$("stats").onclick=e=>{
  if(calPress(e))return;
  const b=/** @type {any} */ (e.target).closest("button");if(!b)return;const{s,view,c}=b.dataset,again=b.getAttribute("aria-pressed")==="true"&&s!=="all";
  if(view)V.view=view;
  else if(c)Object.assign(V,{view:"list",range:"all",st:"",day:"",cat:again?"":c});
  else Object.assign(V,LISTS[s](),{view:"list"},again?{range:"all",st:"",day:""}:{});   // the open list pressed again: back to Tasks
  keepView();drawFilters();render();
};
/* the big title above the list follows what is selected */
function drawHead(rows){
  let k="all",title=tr("Tasks");
  if(V.view==="an"){k="an";title=tr("Analytics")}
  else if(V.view==="cal"){k="cal";title=tr("Calendar")}
  else if(V.view==="done"){k="done";title=tr("Completed")}
  else if(V.day){k=V.day===todayS()?"today":"day";title=V.day===todayS()?tr("Today"):cap(fmtD(V.day,{weekday:"long",day:"numeric",month:"long"}))}
  else if(V.st==="late"){k="late";title=tr("Overdue")}
  else if(V.st==="paused"){k="paused";title=tr("Paused")}
  else if(V.st==="soon"){k="week";title=tr("Due Soon")}
  else if(V.cat){k="cat";title=V.cat==="-"?tr("No Category"):V.cat}
  else if(V.range!=="all"){k=V.range;title={week:tr("This Week"),month:tr("This Month"),year:tr("This Year")}[V.range]}
  const h=$("ttl");h.textContent=title;h.dataset.k=k;
  if(V.view==="cal")return;   // drawCalView writes the line under the title
  if(V.view!=="list"){$("tsub").textContent=V.view==="an"?tr("What your tasks cost, and when"):tr("What you marked done or skipped");return}
  const m={};rows.forEach(r=>addTo(m,r.t,r.t.price||0));
  $("tsub").textContent=nTasks(rows.length)+(sums(m)&&SET.stats!==false?" · "+sums(m):"");
}
function quickAdd(inp,base){
  const p=parseQuick(inp.value,base);
  if(!p.name){inp.focus();return}
  const n=now(),t={id:uid(),name:p.name.slice(0,120),due:p.due,time:p.time,repeat:p.repeat,price:p.price,cur:p.cur,mode:"",cat:V.cat&&V.cat!=="-"?V.cat:"",remind:-1,url:"",notes:"",updated:n,
    day:+p.due.slice(8,10),pay:"",auto:false,status:"active",created:n,doneAt:0,history:[]};
  T.push(t);inp.value="";quickSee();touch();
  snack(tr('"{name}" Added for {date}.',{name:t.name,date:fmtD(t.due)+(t.time?", "+t12(t.time):"")}),()=>{T=T.filter(x=>x.id!==t.id);touch()});
}
const quickDay=()=>V.view==="cal"?V.calSel||todayS():"";
$("qaf").onsubmit=e=>{e.preventDefault();quickAdd($("qadd"),quickDay())};
/* under the box while you type: what was read from the words, so a date or a time that was missed shows before the task is saved */
function quickSee(){
  const v=$("qadd").value.trim(),box=$("qsee"),p=v?parseQuick(v,quickDay()):null;
  const on=p&&(p.time||p.price!=null||p.repeat.unit!=="none"||p.due!==(quickDay()||V.day||todayS()));
  box.hidden=!on;if(!on||!p)return;
  const d=days(parse(p.due),today()),chip=(ic,x)=>'<span class="tag">'+SVG(ic,"")+esc(x)+'</span>';
  box.innerHTML='<b>'+esc(p.name||tr("Give the task a name."))+'</b>'+chip(TI.cal,d===0?tr("Today"):d===1?tr("Tomorrow"):fmtD(p.due,{weekday:"short",day:"numeric",month:"short",year:p.due.slice(0,4)===todayS().slice(0,4)?undefined:"numeric"}))+
    (p.time?chip(IC.clock,t12(p.time)):"")+(p.repeat.unit!=="none"?chip(IC.rep,repLabel(p.repeat)):"")+(p.price!=null?'<span class="tag num">'+esc(money(p.price,p.cur||SET.currency))+'</span>':"");
}
$("qadd").addEventListener("input",quickSee);

/* ---------- what falls on each day (for the week strip and Calendar) ---------- */
const weekStart=s=>addDays(s,-((parse(s).getDay()-WS()+7)%7));
const weekOrder=l=>[0,1,2,3,4,5,6].map(i=>cap(l[(i+WS())%7]));   // the names of the days, from the first day of the week
/** {day: [{t, d, st, occ} for tasks, {log, d, st:"done"} for what was marked done that day]} */
function dayItems(from,to){
  const on={},tm=x=>(x.t&&x.t.time)||"99";
  for(const t of T){
    if(t.status!=="active"||!matches(t))continue;
    dates(t,from,to).forEach(d=>(on[d]=on[d]||[]).push({t,d,st:d===t.due?stateOf(t,d):"up",occ:d!==t.due}));
  }
  const q=V.q.trim().toLowerCase();
  for(const e of LOG)if(e.k==="paid"&&e.d>=from&&e.d<=to&&(!q||(e.name+" "+e.cat).toLowerCase().includes(q))&&(!V.cat||(V.cat==="-"?!e.cat:e.cat===V.cat)))(on[e.d]=on[e.d]||[]).push({log:e,d:e.d,st:"done"});
  for(const d in on)on[d].sort((a,b)=>ST_ORDER[a.st]-ST_ORDER[b.st]||tm(a).localeCompare(tm(b))||itName(a).localeCompare(itName(b)));
  return on;
}
const itName=x=>x.t?x.t.name:x.log.name,itPrice=x=>x.t?x.t.price:x.log.p,itCur=x=>x.t?curOf(x.t):(x.log.cur||SET.currency),itCat=x=>x.t?x.t.cat:x.log.cat,itId=x=>x.t?x.t.id:(x.log.task||"");
/** what is still to pay on these items, by currency (done ones count as paid, not due) */
function dueMap(list){const m={};list.forEach(x=>{if(x.st!=="done"&&itPrice(x)!=null){const c=itCur(x);m[c]=(m[c]||0)+itPrice(x)}});return m}
function paidMap(list){const m={};list.forEach(x=>{if(x.st==="done"&&itPrice(x)!=null){const c=itCur(x);m[c]=(m[c]||0)+itPrice(x)}});return m}
function compactMap(m){const ks=Object.keys(m).filter(c=>m[c]).sort((a,b)=>a===SET.currency?-1:b===SET.currency?1:a.localeCompare(b));return ks.length?compact(m[ks[0]],ks[0])+(ks.length>1?" +":""):""}
const tShort=hm=>{if(!hm)return"";if(TF)return timeL(hm);const[h,m]=hm.split(":").map(Number);return(h%12||12)+(m?":"+pad(m):"")+(h<12?"am":"pm")};
const noteOf=x=>x.st==="done"?tr("Done"):x.st==="late"?tr("Overdue"):x.occ?tr("Later Date"):"";
const itTip=x=>itName(x)+(itPrice(x)!=null?", "+money(itPrice(x),itCur(x)):"")+(x.t&&x.t.time?", "+t12(x.t.time):"")+(noteOf(x)?" ("+noteOf(x)+")":"");
const ccOf=x=>itCat(x)?catColor(itCat(x)):"var(--mute)";

/* ---------- week strip above the list: seven days, a press shows that day's tasks ---------- */
function drawStrip(){
  const box=$("cal");box.hidden=!V.cal;$("calbtn").setAttribute("aria-pressed",String(V.cal));
  if(!V.cal)return;
  const t0=todayS(),off=V.wk|0,from=addDays(t0,7*off),to=addDays(from,6),on=dayItems(from,to),sh=/** @type {any} */ ({day:"numeric",month:"short"});
  const had=box.contains(document.activeElement)?/** @type {any} */ (document.activeElement).dataset:null;
  box.innerHTML=(off?'<div class="wkh"><b>'+esc(fmtD(from,sh)+" – "+fmtD(to,sh))+'</b><button type="button" class="btn" data-wk="0">'+tr("Back to Today")+'</button></div>':"")+
    '<button type="button" class="ib wka" data-wk="-1" aria-label="'+esc(tr("Previous Week"))+'">'+SVG(IC.prev,"")+'</button>'+
    [0,1,2,3,4,5,6].map(i=>{
      const d=addDays(from,i),it=on[d]||[],x=it[0],col=y=>y.st==="up"?ccOf(y):"var(--pc)";
      return '<button type="button" class="wkd'+(d===t0?" today":"")+(d<t0?" past":"")+'" data-day="'+d+'" aria-pressed="'+(V.day===d)+'" title="'+esc(fmtD(d,{weekday:"long",day:"numeric",month:"long"})+(it.length?": "+it.map(itTip).join("; "):""))+'">'+
        '<small>'+(d===t0&&tr("Today").length>5?'<span class="tl">'+tr("Today")+'</span><span class="ts">'+cap(DSHORT[parse(d).getDay()])+'</span>':d===t0?tr("Today"):cap(DSHORT[parse(d).getDay()]))+'</small><b class="num">'+(+d.slice(8))+'</b>'+
        '<em>'+(x?'<i class="s-'+x.st+'" style="background:'+col(x)+'"></i><span class="s-'+x.st+'">'+esc(itName(x))+'</span>'+(it.length>1?'<u>+'+(it.length-1)+'</u>':""):"")+'</em>'+
        '<span class="dots">'+it.slice(0,4).map(y=>'<i class="s-'+y.st+'" style="background:'+col(y)+'"></i>').join("")+'</span></button>';
    }).join("")+
    '<button type="button" class="ib wka" data-wk="1" aria-label="'+esc(tr("Next Week"))+'">'+SVG(IC.next,"")+'</button>';
  if(had){const b=[...box.querySelectorAll("button")].find(y=>had.day?y.dataset.day===had.day:y.dataset.wk===had.wk);if(b)b.focus({preventScroll:true})}
}
const moveWeek=n=>{V.wk=n?(V.wk|0)+n:0;drawStrip()};
$("cal").onclick=e=>{
  const w=/** @type {any} */ (e.target).closest("[data-wk]");if(w)return moveWeek(+w.dataset.wk);
  const d=/** @type {any} */ (e.target).closest("[data-day]");if(!d)return;
  V.day=V.day===d.dataset.day?"":d.dataset.day;render();
};
/* on a touch screen a swipe over the days goes a week on or back */
let wkx=/** @type {number[] | null} */ (null);
$("cal").addEventListener("touchstart",e=>{const t=e.touches[0];wkx=e.touches.length===1?[t.clientX,t.clientY]:null},{passive:true});
$("cal").addEventListener("touchend",e=>{if(!wkx)return;const t=e.changedTouches[0],dx=t.clientX-wkx[0],dy=t.clientY-wkx[1];wkx=null;if(Math.abs(dx)>45&&Math.abs(dx)>2*Math.abs(dy)){e.preventDefault();moveWeek(dx<0?1:-1)}});
const showWeek=v=>{V.cal=v;keepView();drawFilters();render()};
$("calbtn").onclick=()=>showWeek(!V.cal);

/* (1.86.6) Tasks Settings, drawn by the shared builder from this description. It comes before the parts that use its fields. */
HUB.settingsWindow("sdlg",{title:"Tasks Settings",form:{id:"sform",method:"dialog"},foot:{cancel:"s-cancel",save:"s-save",btn:"btn"},parts:[
  {name:"General",rows:[{std:"title",id:"s-title",ph:"Tasks"},{std:"tour",id:"sTour",page:"Tasks",desc:"A short look at the list, the views, Add and filters."},
    {title:"Default Currency",desc:"For tasks without their own.",id:"s-cur",opts:[]},
    {title:"Due Soon",desc:"A task's own Remind Me comes first.",id:"s-soon",opts:[["0","Only on the Day"],["1","1 Day Before"],["3","3 Days Before"],["7","1 Week Before"],["14","2 Weeks Before"],["30","1 Month Before"]]}]},
  {name:"Privacy",rows:[{std:"always",id:"s-onlyme",page:"Tasks"}]},
  {name:"Look",rows:[{title:"Show Amounts",desc:"Totals above the list, and a year's spending beside Analytics.",id:"s-stats",sw:1},
    {title:"Week Starts On",desc:"For the calendar and This Week.",id:"s-week",seg:1,opts:[["sun","Sunday"],["mon","Monday"]]},
    {title:"Dates",desc:"How a date is written.",id:"s-dates",seg:1,opts:[["in","16 Oct 2026"],["us","Oct 16, 2026"]]},
    {std:"editbar",id:"s-editbar"}]},
  {name:"When the Page Opens",rows:[
    {title:"Open On",desc:"Where I Left Off keeps what this browser used last.",id:"s-start",opts:[["","Where I Left Off"],["list","Tasks"],["cal","Calendar"],["an","Analytics"],["done","Completed"]]},
    {title:"Show",desc:"Which tasks the list starts with.",id:"s-range",opts:[["","Where I Left Off"],["all","Tasks"],["week","This Week"],["month","This Month"],["year","This Year"]]},
    {title:"Sort By",desc:"The order of the list.",id:"s-sort",opts:[["","Where I Left Off"],["due","Due Date"],["due-","Latest First"],["price-","Price, High to Low"],["price","Price, Low to High"],["name","Name, A to Z"],["cat","Category"]]},
    {title:"Week Strip",desc:"The row of days above the list.",id:"s-cal",seg:1,opts:[["","Where I Left Off"],["on","Shown"],["off","Hidden"]]}]},
  {name:"Calendars",rows:[{title:"Other Calendars",rt:"calendar",desc:"Show Google, Apple or Outlook events here, or your tasks there.",ctl:'<button type="button" class="btn" id="s-calopen">'+esc(tr("Connect a Calendar"))+'</button>'}]}]});
if(GL)$("s-dates").closest(".ix-rcw").hidden=true;   // the language says how a date is written
/* ---------- other calendars in Tasks (Google, Apple, Outlook, holidays): their events, read-only, beside the tasks ----------
   The server fetches them (api.php?action=subs). Which ones show is this browser's own choice (V.hide), like the view. */
/** @type {{cals:any[],events:any[],stale?:boolean}} */
let SUBS={cals:[],events:[]};
const CALCOL=["#4cc9f0","#5b8cff","#a78bfa","#f472b6","#ff7a6b","#ffa94d","#e9c93f","#5fd68a"];
const subCal=id=>SUBS.cals.find(c=>c.id===id)||{name:tr("Calendar"),color:CALCOL[0]};
const calOn=id=>!V.hide.includes(id);
let evDays=/** @type {{k:any,f:string,m:Map<string,any[]>}} */ ({k:null,f:"",m:new Map()});
/** The events of one day from the ticked calendars (and the search): whole days first, the longest first, then by time. */
function evOn(d){
  const q=V.q.trim().toLowerCase(),f=V.hide.join()+"|"+q;
  if(evDays.k!==SUBS.events||evDays.f!==f){
    const m=/** @type {Map<string,any[]>} */ (new Map());
    SUBS.events.forEach((e,i)=>{if(calOn(e.c)&&(!q||(e.s+" "+(e.l||"")).toLowerCase().includes(q))){e.i=i;const l=m.get(e.d);if(l)l.push(e);else m.set(e.d,[e])}});
    const len=e=>e.m?+e.m.split("/")[1]:1;
    m.forEach(l=>l.sort((a,b)=>(a.t||"").localeCompare(b.t||"")||len(b)-len(a)||a.i-b.i));
    evDays={k:SUBS.events,f,m};
  }
  return evDays.m.get(d)||[];
}
const evTime=e=>e.t?t12(e.t)+(e.e?" – "+t12(e.e):""):tr("All Day");
const evDay=e=>e.m?tr("Day {n} of {total}",{n:e.m.split("/")[0],total:e.m.split("/")[1]}):"";
function evHtml(e,cls){
  const c=subCal(e.c),tip=[c.name+": "+e.s,evTime(e),evDay(e),e.l].filter(Boolean).join(", ");
  const at='class="ev '+cls+(e.t?"":" all")+'" data-ev="'+e.i+'" style="--ec:'+esc(c.color)+'" title="'+esc(tip)+'"';
  if(cls==="evp")return '<span '+at+'>'+(e.t?'<em>'+tShort(e.t)+'</em>':'')+'<span>'+esc(e.s)+'</span></span>';
  const sub=cls==="evc"?[e.t?tShort(e.t)+(e.e?"–"+tShort(e.e):""):evDay(e),e.l]:[evTime(e),evDay(e),e.l,c.name];
  return '<div '+at+' role="button" tabindex="0"><b>'+esc(e.s)+'</b><small>'+esc(sub.filter(Boolean).join(" · "))+'</small></div>';
}
const evList=ev=>ev.length?'<div class="evl"><p class="sub">'+tr("From Your Calendars")+'</p>'+ev.map(e=>evHtml(e,"evr")).join("")+'</div>':"";
/** An event pressed anywhere: its card. */
function evPress(e){
  const x=/** @type {any} */ (e.target).closest("[data-ev]");if(!x)return false;
  openEvent(SUBS.events[+x.dataset.ev]);return true;
}
let evNow=/** @type {any} */ (null);
function openEvent(e){
  if(!e)return;
  const c=subCal(e.c),dlg=$("vdlg");cardT=null;evNow=e;hideTip();
  dlg.className="s-ev";dlg.style.setProperty("--ec",c.color);
  $("vtags").innerHTML='<span class="tag evtag"><i></i>'+esc(c.name)+'</span>';$("vname").textContent=e.s;
  $("vprice").textContent=evTime(e);$("vwhen").textContent=evDay(e);
  $("vbody").innerHTML='<dl class="vdl"><dt>'+tr("Date")+'</dt><dd>'+esc(fmtLong(e.d))+'</dd>'+(e.l?'<dt>'+tr("Place")+'</dt><dd>'+(/^https?:\/\/\S+$/.test(e.l)?'<a href="'+esc(e.l)+'" target="_blank" rel="noopener noreferrer">'+esc(e.l)+'</a>':esc(e.l))+'</dd>':"")+'</dl><p class="hint">'+tr("Change it in the calendar it comes from.")+'</p>';
  $("vfoot").innerHTML='<button type="button" class="btn" data-c="close">'+tr("Close")+'</button><button type="button" class="btn pri" data-c="evtask">'+SVG("M12 5v14M5 12h14")+tr("Add as a Task")+'</button>';
  dlg.showModal();
}
/* the list of calendars: a tick shows or hides one, the dots change it. Beside the lists on a computer, over the calendar on a phone. */
function calRows(){
  const row=(id,name,color,edit,bad)=>'<div class="calr"><button type="button" class="calt" data-cal="'+esc(id)+'" aria-pressed="'+calOn(id)+'" style="--ec:'+esc(color)+'"><i class="eye">'+SVG(IC.check,"")+'</i><span class="sl">'+esc(name)+'</span>'+(bad?'<i class="calbad" title="'+esc(bad)+'">'+SVG(TI.late,"")+'</i>':"")+'</button>'+
    '<button type="button" class="ib" data-caledit="'+esc(id)+'" aria-label="'+esc(edit)+'" title="'+esc(edit)+'">'+SVG(IC.dots,"")+'</button></div>';
  return row("me",tr("My Tasks"),"var(--acc)",tr("Show My Tasks Elsewhere"),"")+
    SUBS.cals.map(c=>row(c.id,c.name,c.color,tr("Change {name}",{name:c.name}),c.error?trm(c.error):"")).join("")+
    '<button type="button" class="caln" data-caledit="">'+SVG("M12 5v14M5 12h14","")+'<span>'+tr("Connect a Calendar")+'</span></button>';
}
function calPress(e){
  const b=/** @type {any} */ (e.target).closest("[data-cal],[data-caledit]");if(!b)return false;
  if(b.dataset.cal){
    const id=b.dataset.cal,box=b.closest(".calrow,.calside"),x=box.closest(".calrow")?box.scrollLeft:0;
    V.hide=calOn(id)?[...V.hide,id]:V.hide.filter(i=>i!==id);keepView();render();
    const again=[...document.querySelectorAll(box.className==="calrow"?".calrow [data-cal]":".calside [data-cal]")].find(y=>/** @type {any} */ (y).dataset.cal===id);
    if(again){/** @type {any} */ (again).focus({preventScroll:true});if(x)/** @type {any} */ (again.closest(".calrow")).scrollLeft=x}
  }else openCals(b.dataset.caledit===""?"in":b.dataset.caledit==="me"?"out":b.dataset.caledit);
  return true;
}
let subsAgain=false;
function subsGot(j){
  SUBS=j;if(V.hide.length){const had=V.hide.length;V.hide=V.hide.filter(id=>id==="me"||j.cals.some(c=>c.id===id));if(V.hide.length!==had)keepView()}
  if(loaded&&(V.view==="cal"||V.day))render();
}
async function subsLoad(){
  try{const r=await HF("api.php?action=subs",{cache:"no-store"}),j=await r.json();if(!j||!j.ok)return;subsGot(j);
    if(j.stale&&!subsAgain){subsAgain=true;subsPost({action:"sub_refresh"})}}catch{}
}
/** Sends one change. Returns "" when it worked, else why not. */
async function subsPost(body){
  try{const r=await HF("api.php",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}),j=await r.json();
    if(!j.ok)return trm(j.error||"That did not work.");
    subsGot(j);return""}catch{return tr("Can't reach the server.")}
}
/* ---------- Connect a Calendar: one window for both ways, and for changing a connected calendar ----------
   CW.way: "in" (another calendar's events here), "out" (my tasks in another calendar) or the id of a connected calendar. */
/** @type {any} */
let CW={way:"in",app:"google",busy:false,err:"",f:{}};
let CAL={on:false,link:"",got:false};   // the secret link of my tasks
const CALAPP={google:["Google","#4285f4",TI.cal],apple:["Apple","#8e8e93","M12 7c-1.500-1.200-5.500-1.200-6 3.500C5.600 15 8.500 20 10.200 20c.8 0 1.100-.5 1.800-.5s1 .5 1.800.5c1.500 0 3.400-3 4-5.300-2.500-1.200-2.600-4.800-.2-6.200C16.400 6.500 13.500 6 12 7zM12 6c0-2 1.200-3.200 2.800-3.500"],
  outlook:["Outlook","#0f6cbd","M3 7h18v12H3zM3.500 7.500l8.500 6 8.500-6"],holidays:["Holidays","#e5484d","M5 21V4M5 5h13l-2.500 4L18 13H5"],other:["Other","#3f9d74",IC.link]};
/* the countries Google keeps a public holiday calendar for */
const HOLIDAYS={US:"usa",GB:"uk",CA:"canadian",AU:"australian",NZ:"new_zealand",IE:"irish",IN:"indian",ID:"indonesian",MY:"malaysia",SG:"singapore",PH:"philippines",HK:"hong_kong",TW:"taiwan",CN:"china",JP:"japanese",KR:"south_korea",VN:"vietnamese",TH:"th",DE:"german",AT:"austrian",CH:"ch",FR:"french",IT:"italian",ES:"spain",PT:"portuguese",BR:"brazilian",MX:"mexican",AR:"ar",CL:"cl",CO:"co",PE:"pe",NL:"dutch",BE:"be",LU:"lu",DK:"danish",SE:"swedish",NO:"norwegian",FI:"finnish",IS:"is",EE:"ee",PL:"polish",CZ:"czech",SK:"slovak",HU:"hungarian",RO:"romanian",BG:"bulgarian",GR:"greek",HR:"croatian",SI:"slovenian",RS:"rs",RU:"russian",UA:"ukrainian",TR:"turkish",IL:"jewish",SA:"saudiarabian",AE:"ae",EG:"eg",MA:"ma",NG:"ng",KE:"ke",PK:"pk",BD:"bd",LK:"lk",NP:"np"};
const holidayUrl=c=>"https://calendar.google.com/calendar/ical/"+({"pt-BR":"pt-br","zh-Hans":"zh-cn","zh-Hant":"zh-tw",nb:"no"}[GL]||GL||"en")+"."+HOLIDAYS[c]+".official%23holiday%40group.v.calendar.google.com/public/basic.ics";
function countries(){
  let nm=c=>c;try{const n=new Intl.DisplayNames([GL||"en"],{type:"region"});nm=c=>n.of(c)||c}catch{}
  return Object.keys(HOLIDAYS).map(c=>[c,nm(c)]).sort((a,b)=>a[1].localeCompare(b[1],GL||"en"));
}
function myCountry(){   // a guess: the region of the browser's language
  for(const l of navigator.languages||[]){const r=(/-([A-Z]{2})\b/.exec(l)||[])[1];if(r&&HOLIDAYS[r])return r}
  return TZ()==="Asia/Kolkata"||TZ()==="Asia/Calcutta"?"IN":"US";
}
/** The address only works at home: a service on the internet cannot open it. */
const atHome=()=>location.protocol!=="https:"||/^(localhost|\d+\.\d+\.\d+\.\d+|\[.*)$|^[^.]+$|\.(local|lan|home|internal|arpa)$/i.test(location.hostname);
const inSteps=()=>({
  google:[tr("Open Google Calendar's settings on a computer and choose your calendar on the left."),tr("Go down to <b>Integrate calendar</b>."),tr("Copy <b>Secret address in iCal format</b> and paste it below.")],
  apple:[tr("On an iPhone, open <b>Calendar</b>, press <b>Calendars</b>, then the ⓘ beside yours."),tr("Turn on <b>Public Calendar</b> and press <b>Share Link</b>."),tr("Copy the link and paste it below.")],
  outlook:[tr("Open Outlook's calendar settings on a computer and choose <b>Shared calendars</b>."),tr("Under <b>Publish a calendar</b>, choose yours and <b>Can view all details</b>, then press <b>Publish</b>."),tr("Copy the <b>ICS</b> link and paste it below.")],
  other:[tr("Look for a calendar link: it ends in <b>.ics</b> or starts with <b>webcal://</b>. Schools, clubs and booking sites often have one."),tr("Copy the link and paste it below.")]
}[CW.app]||[]);
const IN_OPEN={google:"https://calendar.google.com/calendar/r/settings",outlook:"https://outlook.live.com/calendar/0/options/calendar/SharedCalendars"};
const calUrl=()=>CAL.link?new URL(CAL.link,location.href).href:"";
function calDialog(){
  const c=SUBS.cals.find(x=>x.id===CW.way),f=CW.f,out=CW.way==="out",btn=(k,l,cls)=>'<button type="button" class="btn '+(cls||"")+'" data-w="'+k+'"'+(CW.busy?" disabled":"")+'>'+l+'</button>';
  const steps=l=>'<ol class="cwst">'+l.map(x=>'<li><span>'+x+'</span></li>').join("")+'</ol>';
  const field=(k,l,ph,max,type)=>'<label class="fl">'+l+'<input data-f="'+k+'" type="'+(type||"text")+'" maxlength="'+max+'" value="'+esc(f[k]||"")+'" placeholder="'+esc(ph)+'" autocomplete="off" spellcheck="false"></label>';
  const color='<div class="fl" id="cwcl">'+tr("Color")+'<div class="cwcol" role="group" aria-labelledby="cwcl">'+CALCOL.map((x,i)=>'<button type="button" data-col="'+x+'" style="--ec:'+x+'" aria-pressed="'+(f.color===x)+'" aria-label="'+esc(tr("Color {n}",{n:i+1}))+'">'+SVG(IC.check,"")+'</button>').join("")+'</div></div>';
  let h="",foot="";
  if(c){
    const at=t=>new Date(t*1000).toLocaleString(LOC(),{day:"numeric",month:"short",hour:"numeric",minute:"2-digit",timeZone:TZ()});
    h='<div class="cwnow'+(c.error?" bad":"")+'">'+SVG(c.error?TI.late:IC.check,"")+'<div><b>'+(c.error?esc(trm(c.error)):tr("{n} event|{n} events",{n:c.n}))+'</b><small>'+esc(c.show)+(c.good?" · "+esc(c.error?tr("Last worked {date}",{date:at(c.good)}):tr("Checked {date}",{date:at(c.at)})):"")+'</small></div>'+btn("again",tr("Refresh"))+'</div>'+
      field("name",tr("Name"),"",40)+color+field("url",tr("New Address (Optional)"),tr("Only when the old link stopped working"),2000,"url");
    foot='<button type="button" class="btn left danger" data-w="del">'+SVG(IC.trash)+tr("Disconnect")+'</button>'+btn("save",CW.busy?tr("Fetching…"):tr("Save"),"pri");
  }else{
    h='<div class="cwway" role="group" aria-label="'+esc(tr("Direction"))+'">'+[["in","M12 4v11M7.500 11l4.500 4.500 4.500-4.500M5 20h14",tr("Show Another Calendar Here"),tr("Its events appear beside your tasks.")],["out","M12 16V5M7.500 9L12 4.500 16.500 9M5 20h14",tr("Show My Tasks Elsewhere"),tr("Your tasks appear in Google, Apple or Outlook.")]]
      .map(w=>'<button type="button" data-way="'+w[0]+'" aria-pressed="'+(CW.way===w[0])+'"><i>'+SVG(w[1],"")+'</i><span><b>'+w[2]+'</b><small>'+w[3]+'</small></span></button>').join("")+'</div>'+
      '<div class="cwapp" role="group" aria-label="'+esc(tr("Calendar App"))+'">'+Object.keys(CALAPP).filter(k=>!out||k!=="holidays").map(k=>'<button type="button" data-app="'+k+'" aria-pressed="'+(CW.app===k)+'"><i style="--ec:'+CALAPP[k][1]+'">'+SVG(CALAPP[k][2],"")+'</i><span>'+(k==="holidays"?tr("Holidays"):k==="other"?tr("Other"):CALAPP[k][0])+'</span></button>').join("")+'</div>';
    if(!out){
      const go=IN_OPEN[CW.app];
      h+=(CW.app==="holidays"?'<p class="hint">'+tr("The public holidays of a country, from Google's public calendars.")+'</p><label class="fl">'+tr("Country")+'<select data-f="country">'+countries().map(x=>'<option value="'+x[0]+'"'+(x[0]===f.country?" selected":"")+'>'+esc(x[1])+'</option>').join("")+'</select></label>'
        :steps(inSteps())+(go?'<a class="btn cwgo" href="'+go+'" target="_blank" rel="noopener noreferrer">'+SVG(IC.open,"")+(CW.app==="google"?tr("Open Google Calendar"):tr("Open Outlook"))+'</a>':"")+
          field("url",tr("Calendar Address"),"https://…",2000,"url")+field("name",tr("Name (Optional)"),tr("Its own name when left empty"),40))+color+
        '<p class="hint">'+tr("Only for reading. Checked every hour.")+'</p>';
      foot=btn("cancel",tr("Cancel"))+btn("add",CW.busy?tr("Fetching…"):tr("Connect"),"pri");
    }else if(!CAL.on){
      h+='<p class="hint">'+tr("Your calendar app reads your tasks from a secret link. Anyone with the link sees your task names, so give it only to your own calendar.")+'</p>';
      foot=btn("cancel",tr("Cancel"))+btn("mk",tr("Make My Link"),"pri");
    }else{
      const u=calUrl(),w=u.replace(/^https?:/,"webcal:"),far=CW.app==="google"||CW.app==="outlook";
      const go={google:["https://calendar.google.com/calendar/r?cid="+encodeURIComponent(w),tr("Add to Google Calendar")],apple:[w,tr("Add to Apple Calendar")],outlook:["https://outlook.live.com/calendar/0/addfromweb?url="+encodeURIComponent(u)+"&name="+encodeURIComponent(SET.title||tr("Tasks")),tr("Add to Outlook")]}[CW.app];
      h+=(far&&atHome()?'<p class="cwnow bad">'+SVG(TI.late,"")+'<span>'+tr("This site's address only works at home, so Google and Outlook can't open the link. Apple Calendar on your own devices can.")+'</span></p>':"")+
        steps([{google:tr("Press the button and confirm <b>Add</b>."),apple:tr("Press the button on your iPhone, iPad or Mac and confirm <b>Subscribe</b>."),outlook:tr("Press the button and confirm. For a work account, use Outlook's own <b>Subscribe from web</b> and paste the link."),other:tr("Paste this link where your calendar app asks for a calendar address.")}[CW.app]])+
        (go?'<a class="btn pri cwgo" href="'+esc(go[0])+'"'+(CW.app==="apple"?"":' target="_blank" rel="noopener noreferrer"')+'>'+SVG(IC.open,"")+go[1]+'</a>':"")+
        '<label class="fl">'+tr("Your Link")+'<span class="cwlk"><input id="cw-url" readonly value="'+esc(u)+'" autocomplete="off" spellcheck="false">'+btn("copy",tr("Copy"))+'</span></label><p class="hint">'+tr("Anyone with the link sees your task names. The calendar app decides how often it looks for changes, often every few hours.")+'</p>';
      foot='<button type="button" class="btn left danger" data-w="off">'+tr("Turn the Link Off")+'</button>'+btn("renew",tr("Make a New Link"));
    }
  }
  $("cdlgt").textContent=c?c.name:tr("Connect a Calendar");
  $("cwb").innerHTML=h+'<p class="err" role="alert">'+esc(CW.err)+'</p>';$("cwf").innerHTML=foot;
}
/** @param {string} way */
function openCals(way){
  const c=SUBS.cals.find(x=>x.id===way);
  CW={way,app:CW.app,busy:false,err:"",f:{color:c?c.color:CALCOL.find(x=>!SUBS.cals.some(y=>y.color===x))||CALCOL[0],name:c?c.name:"",url:"",country:myCountry()}};
  if(way==="out"&&CW.app==="holidays")CW.app="google";
  calDialog();if(!$("cdlg").open)$("cdlg").showModal();
  if(!CAL.got)calLink(null);
}
/** The secret link: null asks for it, else {on} or {renew}. */
async function calLink(body){
  try{const r=await HF("api.php"+(body?"":"?action=cal"),body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"cal_set",...body})}:{cache:"no-store"}),j=await r.json();
    if(j&&j.ok)CAL={on:!!j.on,link:j.link||"",got:true};else CW.err=trm((j&&j.error)||"The calendar link could not be changed.")}catch{if(body)CW.err=tr("Can't reach the server.")}
  if($("cdlg").open&&CW.way==="out")calDialog();
}
async function calWork(body,done){
  if(CW.busy)return;CW.busy=true;CW.err="";calDialog();
  const err=await subsPost(body);CW.busy=false;CW.err=err;
  if(err||!done){calDialog();if(!err)snack(tr("Fetched again."));const u=$("cwb").querySelector('[data-f="url"]');if(err&&u)u.focus();return}
  $("cdlg").close();snack(done);
}
$("cwb").addEventListener("input",e=>{const x=/** @type {any} */ (e.target);if(x.dataset.f)CW.f[x.dataset.f]=x.value});
$("cwb").addEventListener("keydown",e=>{if(e.key!=="Enter"||!/** @type {any} */ (e.target).matches("input[data-f]"))return;e.preventDefault();/** @type {any} */ ($("cwf").querySelector(".pri")).click()});
$("cdlg").addEventListener("click",async e=>{
  const b=/** @type {any} */ (e.target).closest("[data-way],[data-app],[data-col],[data-w]");if(!b)return;
  const{way,app,col,w}=b.dataset,f=CW.f,c=SUBS.cals.find(x=>x.id===CW.way);
  if(way||app||col){
    if(way){CW.way=way;if(way==="out"&&CW.app==="holidays")CW.app="google"}else if(app)CW.app=app;else f.color=col;
    CW.err="";calDialog();const k=way?"way":app?"app":"col",x=[...$("cwb").querySelectorAll("[data-"+k+"]")].find(y=>/** @type {any} */ (y).dataset[k]===b.dataset[k]);if(x)/** @type {any} */ (x).focus();
  }else if(w==="cancel")$("cdlg").close();
  else if(w==="add"){
    const url=CW.app==="holidays"?holidayUrl(f.country):f.url.trim();
    if(!url){CW.err=tr("Paste the calendar's address first.");calDialog();$("cwb").querySelector('[data-f="url"]').focus();return}
    calWork({action:"sub_add",url,name:CW.app==="holidays"?"":f.name,color:f.color},tr("Connected. Its events are in the Calendar."));
  }else if(w==="save")calWork({action:"sub_set",id:CW.way,name:f.name,color:f.color,url:f.url.trim()},tr("Saved."));
  else if(w==="again")calWork({action:"sub_refresh",id:CW.way},"");
  else if(w==="del"&&c){if(confirm(tr("Disconnect {name}? Its events leave Tasks. The calendar itself is not changed.",{name:c.name})))calWork({action:"sub_del",id:CW.way},tr("Disconnected."))}
  else if(w==="mk")calLink({on:true});
  else if(w==="off"){if(confirm(tr("Turn the link off? Calendars that use it stop getting your tasks.")))calLink({on:false})}
  else if(w==="renew"){if(confirm(tr("Make a new link? The old link stops working, so calendars using it need the new one.")))calLink({renew:true})}
  else if(w==="copy"){if(await HUB.copy(calUrl()))snack(tr("Link copied."));else{$("cw-url").select();snack(tr("Press Ctrl+C to copy the link."))}}
});
/* ---------- the Calendar view: a month, a week or a year, and the chosen day on the right ---------- */
const calBase=()=>/^\d{4}-\d{2}$/.test(V.calM)?V.calM:todayS().slice(0,7);
function pillHtml(x){
  const id=itId(x),drag=x.t&&!x.occ;
  return '<span class="pl s-'+x.st+(x.occ?" occ":"")+'"'+(id?' data-id="'+esc(id)+'"':'')+(drag?' draggable="true"':'')+' style="--cc:'+ccOf(x)+'" title="'+esc(itTip(x))+'">'+
    (x.t&&x.t.time&&x.st!=="done"?'<em>'+tShort(x.t.time)+'</em>':'')+'<span>'+esc(itName(x))+'</span></span>';
}
/* what a day holds, in the order a day goes: whole-day events, tasks without a time, then everything with a time */
function dayHtml(d,it,task,cls){
  const ev=evOn(d),rank=x=>x.st==="done"?3:x.t&&x.t.time?2:1,tm=x=>x.t&&x.t.time&&x.st!=="done"?x.t.time:"";
  return [...ev.map(e=>({r:e.t?2:0,k:e.t,h:()=>evHtml(e,cls),c:subCal(e.c).color})),...it.map(x=>({r:rank(x),k:tm(x),h:()=>task(x),c:x.st==="up"?ccOf(x):"",st:x.st}))]
    .map((x,i)=>({...x,i})).sort((a,b)=>a.r-b.r||a.k.localeCompare(b.k)||a.i-b.i);
}
function wcardHtml(x){
  const id=itId(x),drag=x.t&&!x.occ,p=itPrice(x);
  const bits=[p!=null?money(p,itCur(x)):"",x.t&&x.t.time?tShort(x.t.time):"",itCat(x)||"",noteOf(x)].filter(Boolean);
  return '<div class="wc s-'+x.st+(x.occ?" occ":"")+'"'+(id?' data-id="'+esc(id)+'"':'')+(drag?' draggable="true"':'')+' style="--cc:'+ccOf(x)+'" title="'+esc(itTip(x))+'"><b>'+esc(itName(x))+'</b>'+(bits.length?'<span class="num">'+esc(bits.join(" · "))+'</span>':'')+'</div>';
}
function doneRowHtml(e){
  return '<div class="row s-done" data-id="'+esc(e.task||"")+'" role="button" tabindex="0" aria-label="'+esc(e.name+", "+tr("Done"))+'"><span class="cb dn" aria-hidden="true">'+SVG(IC.check,"")+'</span>'+
    '<div class="nm"><b>'+esc(e.name)+'</b><span class="meta"><span class="dl">'+tr("Done")+'</span>'+(e.cat?'<span class="mt mc" style="--cc:'+catColor(e.cat)+'"><i></i>'+esc(e.cat)+'</span>':"")+'</span></div>'+
    '<div class="amt num">'+(e.p==null?"":esc(money(e.p,e.cur||SET.currency)))+'</div><div class="act"></div></div>';
}
function drawCalView(){
  const box=$("vcal"),t0=todayS(),mode=V.calV,sel=V.calSel||t0,base=calBase();
  /** @type {any} */
  let from,to,on;
  let title="",body="",scope="";
  if(mode==="year"){
    const y=+base.slice(0,4);from=y+"-01-01";to=y+"-12-31";on=mine(from,to);title=String(y);scope=tr("{when} at a Glance",{when:y});
    // how much is due each day, in the page currency (or how many tasks, when nothing has a price)
    const cur=SET.currency,val={};let byMoney=false;
    for(const d in on){const m=dueMap(on[d]);if(m[cur]){val[d]=m[cur];byMoney=true}}
    if(!byMoney)for(const d in on){const n=on[d].filter(x=>x.st!=="done").length;if(n)val[d]=n}
    const mx=Math.max(1,...Object.values(val)),lvl=v=>{if(!v)return"";const r=Math.sqrt(v/mx);return r>.75?" h4":r>.5?" h3":r>.28?" h2":" h1"};
    body='<div class="yg">'+MONTHS.map((mn,mi)=>{
      const mk=y+"-"+pad(mi+1),first=mk+"-01",n=dim(y,mi),lead=(parse(first).getDay()-WS()+7)%7,its=[];
      for(let d=1;d<=n;d++)its.push(...(on[mk+"-"+pad(d)]||[]));
      const open=its.filter(x=>x.st!=="done"),mt=compactMap(dueMap(its));
      let cells="";for(let i=0;i<lead;i++)cells+='<span></span>';
      for(let d=1;d<=n;d++){const ds=mk+"-"+pad(d),it=on[ds]||[];
        cells+='<button type="button" class="yd'+lvl(val[ds])+(ds===t0?" today":"")+(it.some(x=>x.st==="late")?" lt":"")+'" data-day="'+ds+'" title="'+esc(fmtD(ds,{weekday:"short",day:"numeric",month:"short"})+(it.length?": "+it.map(itName).slice(0,4).join(", ")+(it.length>4?"…":""):""))+'">'+d+'</button>'}
      return '<div class="ym'+(mk===t0.slice(0,7)?" now":"")+'"><button type="button" class="ymh" data-month="'+mk+'"><b>'+mn+'</b><small class="num">'+(open.length?open.length+(mt?" · "+esc(mt):""):tr("Free"))+'</small></button>'+
        '<div class="ymg">'+weekOrder(DLETTER).map(w=>'<i>'+w+'</i>').join("")+cells+'</div></div>';
    }).join("")+'</div><div class="ylg">'+tr("Less")+'<i style="background:color-mix(in srgb,var(--acc) 20%,transparent)"></i><i style="background:color-mix(in srgb,var(--acc) 40%,transparent)"></i><i style="background:color-mix(in srgb,var(--acc) 65%,transparent)"></i><i style="background:var(--acc)"></i>'+(byMoney?tr("More to Pay"):tr("More Tasks"))+'</div>';
  }else if(mode==="week"){
    const s0=weekStart(sel),ds=[0,1,2,3,4,5,6].map(i=>addDays(s0,i));from=ds[0];to=ds[6];on=mine(from,to);scope=tr("Week at a Glance");
    title=fmtD(from,{day:"numeric",month:"short"})+" – "+fmtD(to,{day:"numeric",month:"short",year:"numeric"});
    body='<div class="wg">'+ds.map((d,i)=>{const it=on[d]||[],m=sums(dueMap(it));
      return '<div class="wcol'+(d===t0?" today":"")+(d===sel?" sel":"")+'" data-day="'+d+'"><div class="wch"><small>'+weekOrder(DSHORT)[i]+'</small><b class="num">'+(+d.slice(8))+'</b><span class="num">'+esc(m)+'</span></div>'+
        '<div class="wcl">'+(dayHtml(d,it,wcardHtml,"evc").map(x=>x.h()).join("")||'<p class="wce">'+tr("Free")+'</p>')+'</div>'+
        '<button type="button" class="wadd" data-addday="'+d+'" aria-label="'+esc(tr("Add a task on {date}",{date:fmtD(d,{weekday:"long",day:"numeric",month:"long"})}))+'" title="'+esc(tr("Add a Task"))+'">'+SVG("M12 5v14M5 12h14","")+'</button></div>'}).join("")+'</div>';
  }else{
    const start=weekStart(base+"-01"),cells=[];
    for(let i=0;i<42;i++)cells.push(addDays(start,i));
    if(cells[35].slice(0,7)!==base)cells.length=35;
    from=cells[0];to=cells[cells.length-1];on=mine(from,to);title=monthYear(base);scope=tr("{when} at a Glance",{when:MONTHS[+base.slice(5,7)-1]});
    body='<div class="mg r'+(cells.length/7)+'">'+weekOrder(DSHORT).map(w=>'<div class="wdh">'+w+'</div>').join("")+cells.map(d=>{
      const it=on[d]||[],wd=parse(d).getDay(),mt=compactMap(dueMap(it)),all=dayHtml(d,it,pillHtml,"evp"),fit=all.length>4?3:4;
      return '<div class="cd'+(d.slice(0,7)!==base?" out":"")+(d===t0?" today":"")+(d===sel?" sel":"")+(wd===0||wd===6?" we":"")+'" data-day="'+d+'" role="button" tabindex="0" title="'+esc(fmtD(d,{weekday:"long",day:"numeric",month:"long"})+(it.length?", "+tr("{n} task|{n} tasks",{n:it.length}):"")+(all.length>it.length?", "+tr("{n} event|{n} events",{n:all.length-it.length}):""))+'">'+
        '<div class="cdh"><span class="n num">'+(+d.slice(8))+'</span>'+(mt?'<small class="num">'+esc(mt)+'</small>':'')+'</div>'+
        all.slice(0,fit).map(x=>x.h()).join("")+(all.length>fit?'<span class="more">'+tr("+{n} More",{n:all.length-fit})+'</span>':'')+
        (all.length?'<span class="dots">'+all.slice(0,4).map(x=>'<i'+(x.st?' class="s-'+x.st+'"':'')+(x.c?' style="--pc:'+esc(x.c)+'"':'')+'></i>').join("")+'</span>':'')+'</div>';
    }).join("")+'</div>';
  }
  // the range on screen, for the line under the title and the summary
  const inRange=[];for(const d in on)if(mode!=="month"||d.slice(0,7)===base)inRange.push(...on[d]);
  const open=inRange.filter(x=>x.st!=="done"),dueS=sums(dueMap(inRange));
  $("tsub").textContent=title+" · "+(open.length?nTasks(open.length)+(dueS&&SET.stats!==false?" · "+dueS:""):tr("Nothing Due"));
  const here=mode==="year"?base.slice(0,4)===t0.slice(0,4):mode==="week"?weekStart(sel)===weekStart(t0):base===t0.slice(0,7);
  const q0=$("agq"),typed=q0&&(q0.value||q0===document.activeElement)?[q0.value,q0===document.activeElement,q0.selectionStart]:null;   // a redraw (a save's answer, a new minute) keeps what is being typed
  box.innerHTML='<div class="calrow" role="group" aria-label="'+esc(tr("Calendars"))+'">'+calRows()+'</div><div class="cvh"><button type="button" class="ib navb" data-cv="-1" aria-label="'+esc(tr("Previous"))+'">'+SVG(IC.prev,"")+'</button><button type="button" class="ib navb" data-cv="1" aria-label="'+esc(tr("Next"))+'">'+SVG(IC.next,"")+'</button>'+
      '<h2>'+esc(title)+'</h2>'+(here&&sel===t0?'':'<button type="button" class="btn" data-cv="0" style="height:34px">'+tr("Today")+'</button>')+'<span class="sp"></span>'+
      '<div class="seg" id="cvmode" role="group" aria-label="'+esc(tr("Calendar Range"))+'">'+[["month",tr("Month")],["week",tr("Week")],["year",tr("Year")]].map(o=>'<button type="button" data-mode="'+o[0]+'" aria-pressed="'+(mode===o[0])+'">'+o[1]+'</button>').join("")+'</div></div>'+
    '<div class="cvb"><div class="cvmain">'+body+(mode!=="year"?'<p class="cvtip">'+tr("Click a day to see it on the right, double-click to add a task there. Drag a task to another day to move its date.")+'</p>':'<p class="cvtip">'+tr("Click a month to open it, or a day to see what is due.")+'</p>')+'</div>'+
    '<aside class="ag" id="agenda" aria-label="'+esc(tr("The Chosen Day"))+'">'+agendaHtml(sel)+summaryHtml(scope,inRange)+'</aside></div>';
  if(typed){const q=$("agq");q.value=typed[0];if(typed[1]){q.focus({preventScroll:true});q.setSelectionRange(typed[2],typed[2])}}
}
/* My Tasks unticked in the list of calendars: only the other calendars show */
const mine=(from,to)=>calOn("me")?dayItems(from,to):{};
function agendaHtml(d){
  const t0=todayS(),it=(mine(d,d)[d]||[]),ev=evOn(d),open=it.filter(x=>x.st!=="done"),m=sums(dueMap(it)),rel=days(parse(d),today());
  const late=d===t0&&calOn("me")?T.filter(t=>t.status==="active"&&t.due<t0&&matches(t)).sort((a,b)=>a.due.localeCompare(b.due)):[];
  const rows=it.map(x=>x.t?rowHtml({t:x.t,d:x.d,st:x.st,occ:x.occ}):doneRowHtml(x.log)).join("");
  return '<div class="agc"><div class="agh'+(d===t0?" today":"")+'"><small>'+(rel===0?tr("Today"):rel===1?tr("Tomorrow"):rel===-1?tr("Yesterday"):esc(cap(DOW[parse(d).getDay()])))+'</small>'+
      '<h3>'+esc(cap(fmtD(d,{weekday:rel>=-1&&rel<=1?"long":undefined,day:"numeric",month:"long"})))+'</h3><p class="num">'+(open.length?nTasks(open.length)+(m&&SET.stats!==false?" · "+esc(m):""):it.length?tr("All Done"):tr("Nothing Due"))+(ev.length?" · "+tr("{n} event|{n} events",{n:ev.length}):"")+'</p></div>'+
    '<form class="aga" id="agf" autocomplete="off">'+SVG("M12 5v14M5 12h14")+'<input type="text" id="agq" maxlength="200" placeholder="'+esc(tr("Add to {date}…",{date:fmtD(d,{weekday:"short",day:"numeric",month:"short"})}))+'" aria-label="'+esc(tr("Quick Add a Task on This Day"))+'"></form>'+
    '<div class="agl">'+(rows||(late.length||ev.length?"":'<p class="none">'+(d<t0?tr("Nothing was due this day."):tr("Nothing due. Type above to add a task here."))+'</p>'))+
      evList(ev)+
      (late.length?'<p class="sub late">'+tr("Still Overdue")+'</p>'+late.map(t=>rowHtml({t,d:t.due,st:"late",occ:false})).join(""):"")+'</div></div>';
}
function summaryHtml(scope,list){
  const open=list.filter(x=>x.st!=="done"),done=list.filter(x=>x.st==="done"),late=open.filter(x=>x.st==="late");
  const byDay={};open.forEach(x=>{if(itPrice(x)!=null&&itCur(x)===SET.currency)byDay[x.d]=(byDay[x.d]||0)+itPrice(x)});
  const busy=Object.entries(byDay).sort((a,b)=>b[1]-a[1])[0],dm=sums(dueMap(list)),pm=sums(paidMap(list)),show=SET.stats!==false;
  return '<div class="agc ags"><h4>'+esc(scope)+'</h4><div class="agsg">'+
    '<div title="'+esc(dm)+'"><span>'+tr("To Pay")+'</span><b class="num">'+(show&&dm?esc(sumList(dueMap(list))[0]):open.length)+'</b><small class="num">'+tr("{n} task|{n} tasks",{n:open.length})+(show&&sumList(dueMap(list)).length>1?" · + "+esc(sumList(dueMap(list)).slice(1).join(" + ")):"")+'</small></div>'+
    '<div class="ok" title="'+esc(pm)+'"><span>'+tr("Done")+'</span><b class="num">'+(show&&pm?esc(sumList(paidMap(list))[0]):done.length)+'</b><small>'+tr("{n} marked done",{n:done.length})+'</small></div>'+
    '<div class="'+(late.length?"bad":"")+'"><span>'+tr("Overdue")+'</span><b class="num">'+late.length+'</b><small>'+(late.length?tr("needs attention"):tr("all on time"))+'</small></div>'+
    '<div><span>'+tr("Biggest Day")+'</span><b>'+(busy?esc(fmtD(busy[0],{day:"numeric",month:"short"})):"—")+'</b><small class="num">'+(busy&&show?esc(money(busy[1],SET.currency)):tr("no priced tasks"))+'</small></div>'+
  '</div></div>';
}
function calMove(step){
  const t0=todayS();
  if(step===0){V.calM="";V.calSel="";return}
  if(V.calV==="week"){V.calSel=addDays(V.calSel||t0,7*step);V.calM=V.calSel.slice(0,7);return}
  const b=calBase();let y=+b.slice(0,4),m=+b.slice(5,7)-1;
  if(V.calV==="year")y+=step;else{m+=step;y+=Math.floor(m/12);m=((m%12)+12)%12}
  V.calM=y+"-"+pad(m+1);
  // the chosen day follows into the month on screen
  if(V.calV==="month"){const ds=V.calM===t0.slice(0,7)?t0:V.calM+"-01";V.calSel=ds===t0?"":ds}
}
$("vcal").onclick=e=>{
  if(calPress(e)||evPress(e))return;
  const cv=/** @type {any} */ (e.target).closest("[data-cv]");if(cv){calMove(+cv.dataset.cv);drawCalView();return}
  const md=/** @type {any} */ (e.target).closest("[data-mode]");
  if(md){const k=md.dataset.mode;if(k===V.calV)return;
    if(k==="week"&&!V.calSel&&calBase()!==todayS().slice(0,7))V.calSel=calBase()+"-01";
    if(k!=="week"&&V.calSel)V.calM=V.calSel.slice(0,7);
    V.calV=k;keepView();drawCalView();return}
  const mh=/** @type {any} */ (e.target).closest("[data-month]");if(mh){V.calV="month";V.calM=mh.dataset.month;V.calSel=mh.dataset.month===todayS().slice(0,7)?"":mh.dataset.month+"-01";keepView();drawCalView();return}
  const ad=/** @type {any} */ (e.target).closest("[data-addday]");if(ad){openEditor(null,false,ad.dataset.addday);return}
  if(/** @type {any} */ (e.target).closest("#agenda"))return agendaClick(e);
  const it=/** @type {any} */ (e.target).closest(".pl[data-id],.wc[data-id]");
  if(it){const t=find(it.dataset.id);if(t){openCard(t);return}}
  const d=/** @type {any} */ (e.target).closest("[data-day]");if(!d)return;
  const ds=d.dataset.day;
  if(V.calV==="year"){V.calV="month";V.calM=ds.slice(0,7);V.calSel=ds;keepView();drawCalView()}
  else{   // only the highlight and the day on the right change, so a double-click still finds its day
    V.calSel=ds===todayS()?"":ds;
    $("vcal").querySelectorAll(".cd.sel,.wcol.sel").forEach(x=>x.classList.remove("sel"));d.classList.add("sel");
    const a=$("agenda").querySelector(".agc");if(a)a.outerHTML=agendaHtml(ds);
  }
  if(innerWidth<=980)$("agenda").scrollIntoView({block:"start",behavior:"smooth"});
};
$("vcal").ondblclick=e=>{if(/** @type {any} */ (e.target).closest("#agenda,.pl,.wc,[data-ev],[data-cv],[data-mode]"))return;const d=/** @type {any} */ (e.target).closest(".cd[data-day],.wcol[data-day]");if(d)openEditor(null,false,d.dataset.day)};
$("vcal").onkeydown=e=>{
  if((e.key==="Enter"||e.key===" ")&&e.target.matches(".cd,.row,[data-ev]")){e.preventDefault();e.target.click()}
};
$("vcal").onsubmit=e=>{if(e.target.id!=="agf")return;e.preventDefault();quickAdd($("agq"),V.calSel||todayS());setTimeout(()=>{const q=$("agq");if(q)q.focus()},30)};
function agendaClick(e){
  const b=/** @type {any} */ (e.target).closest("[data-a]"),row=/** @type {any} */ (e.target).closest(".row"),t=row&&find(row.dataset.id);if(!t)return;
  if(!b)return openCard(t);
  if(b.dataset.a==="more")return moreMenu(b,t);
  act[b.dataset.a]&&act[b.dataset.a](t);
}
/* drag a task to another day: its due date moves there (repeats keep going from the new date) */
let dragId="";
$("vcal").addEventListener("dragstart",e=>{const p=e.target.closest&&/** @type {any} */ (e.target).closest("[draggable][data-id]");if(!p)return;dragId=p.dataset.id;e.dataTransfer.effectAllowed="move";try{e.dataTransfer.setData("text/plain",dragId)}catch(x){}hideTip()});
$("vcal").addEventListener("dragend",()=>{dragId="";document.querySelectorAll("#vcal .drop").forEach(x=>x.classList.remove("drop"))});
$("vcal").addEventListener("dragover",e=>{if(!dragId)return;const d=/** @type {any} */ (e.target).closest(".cd[data-day],.wcol[data-day]");if(!d)return;e.preventDefault();e.dataTransfer.dropEffect="move";
  document.querySelectorAll("#vcal .drop").forEach(x=>{if(x!==d)x.classList.remove("drop")});d.classList.add("drop")});
$("vcal").addEventListener("drop",e=>{
  const d=/** @type {any} */ (e.target).closest(".cd[data-day],.wcol[data-day]"),t=find(dragId);dragId="";
  document.querySelectorAll("#vcal .drop").forEach(x=>x.classList.remove("drop"));
  if(!d||!t)return;e.preventDefault();const to=d.dataset.day;if(to===t.due)return;
  withUndo(tr('"{name}" Moved to {date}.',{name:t.name,date:fmtD(to)}),()=>{t.due=to;t.day=+to.slice(8,10);t.updated=now()});
});

/* ---------- filter chips, filters ---------- */
function drawChips(){
  const c=[];
  if(V.day)c.push(["day",fmtD(V.day,{weekday:"short",day:"numeric",month:"short"})]);
  if(V.st)c.push(["st",{late:tr("Only Overdue"),soon:tr("Only Due Soon"),paused:tr("Only Paused")}[V.st]]);
  if(V.year)c.push(["year",tr("Year {year}",{year:V.year})]);
  if(V.month)c.push(["month",MONTHS[+V.month-1]]);
  if(V.cat)c.push(["cat",V.cat==="-"?tr("No Category"):V.cat]);
  if(V.rep)c.push(["rep",$("frep").selectedOptions[0]?.textContent||V.rep]);
  if(V.cur)c.push(["cur",V.cur]);
  if(V.price)c.push(["price",V.price==="paid"?tr("Has a Price"):tr("No Price")]);
  if(V.where)c.push(["where",modeName(V.where)]);
  if(V.q.trim())c.push(["q","“"+V.q.trim()+"”"]);
  $("chips").innerHTML=c.map(x=>'<button type="button" class="chip" data-rm="'+x[0]+'" aria-label="'+esc(tr("Remove filter: {name}",{name:x[1]}))+'">'+esc(x[1])+SVG(IC.x,"")+'</button>').join("")+
    (c.length>1?'<button type="button" class="clear" data-rm="*">'+tr("Clear All")+'</button>':"");
  const n=["st","year","month","cat","rep","cur","price","where"].filter(k=>V[k]).length+Number(V.range==="year")+Number(V.group!=="smart");
  $("fdot").textContent=n?String(n):"";$("fbtn").setAttribute("aria-label",n?tr("Filters, {n} on",{n}):tr("Filters"));
  $("sortw").classList.toggle("on",V.sort!=="due");
}
function drawFilters(){
  const years=new Set(),y0=today().getFullYear();
  for(const t of T){years.add(t.due.slice(0,4));if(t.repeat.unit!=="none"&&t.status==="active"){years.add(String(y0));years.add(String(y0+1))}}
  if(V.year)years.add(V.year);
  $("fyear").innerHTML='<option value="">'+tr("Any Year")+'</option>'+[...years].sort().map(y=>'<option'+(V.year===y?" selected":"")+'>'+y+'</option>').join("");
  $("fmonth").innerHTML='<option value="">'+tr("Any Month")+'</option>'+MONTHS.map((m,i)=>'<option value="'+pad(i+1)+'"'+(V.month===pad(i+1)?" selected":"")+'>'+m+'</option>').join("");
  const cats=[...new Set(T.map(t=>t.cat).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
  if(V.cat&&V.cat!=="-"&&!cats.includes(V.cat))V.cat="";
  $("fcat").innerHTML='<option value="">'+tr("Any Category")+'</option>'+cats.map(c=>'<option value="'+esc(c)+'"'+(V.cat===c?" selected":"")+'>'+esc(c)+'</option>').join("")+'<option value="-"'+(V.cat==="-"?" selected":"")+'>'+tr("No Category")+'</option>';
  const curs=[...new Set(T.map(curOf).filter(Boolean))].sort();
  $("fcur").innerHTML='<option value="">'+tr("Any Currency")+'</option>'+curs.map(c=>'<option'+(V.cur===c?" selected":"")+'>'+c+'</option>').join("");
  const SUGG=["Subscription","Insurance","Bill","Domain","Hosting","Card Fee","Tax","Loan","Rent","Health","Vehicle","Membership","Warranty","Document"].map(c=>tr(c));
  $("cats").innerHTML=[...new Set([...cats,...SUGG])].map(c=>'<option value="'+esc(c)+'">').join("");
  $("fst").value=V.st;$("frep").value=V.rep;$("fprice").value=V.price;$("fsort").value=$("fsort2").value=V.sort;$("frange").value=V.range;$("fwhere").value=V.where;$("fwk").value=V.cal?"1":"";$("fgroup").value=V.group;$("q").value=V.q;$("qx").hidden=!V.q;if(V.q)findBox(true);
}
function setView(k,v){V[k]=v;keepView();drawFilters();render()}
$("fsort2").innerHTML=$("fsort").innerHTML;   // on a phone Sort and Week Strip are in Filters
/* on a phone the search box and the add box open from their buttons */
const pop1=(cls,btn,on)=>{$("app").classList.toggle(cls,on);$(btn).setAttribute("aria-expanded",String(on))};
const findBox=on=>pop1("finding","sbtn",on);
$("sbtn").onclick=()=>{const on=!$("app").classList.contains("finding");findBox(on);if(on)$("q").focus();else if(V.q)$("qx").click()};
$("addp").onclick=()=>{const on=!$("app").classList.contains("adding");pop1("adding","addp",on);if(on)$("qadd").focus()};
$("q").oninput=e=>{V.q=e.target.value;$("qx").hidden=!V.q;render()};
$("qx").onclick=()=>{V.q="";$("q").value="";$("qx").hidden=true;render();if(document.activeElement===$("qx")||$("app").classList.contains("finding"))$("q").focus()};
[["fst","st"],["fyear","year"],["fmonth","month"],["fcat","cat"],["frep","rep"],["fcur","cur"],["fprice","price"],["fwhere","where"],["fsort","sort"],["fsort2","sort"],["fgroup","group"]].forEach(([id,k])=>$(id).onchange=e=>setView(k,e.target.value));
$("frange").onchange=e=>{V.day="";setView("range",e.target.value)};$("fwk").onchange=e=>showWeek(!!e.target.value);
$("fbtn").onclick=()=>{const f=$("filters"),open=f.hidden;f.hidden=!open;$("fbtn").setAttribute("aria-expanded",String(open))};
const clearFilters=()=>Object.assign(V,LISTS.all());
$("chips").onclick=e=>{
  const b=/** @type {any} */ (e.target).closest("[data-rm]");if(!b)return;
  if(b.dataset.rm==="*")clearFilters();else V[b.dataset.rm]="";
  keepView();drawFilters();render();
};

/* ---------- notes on hover ---------- */
let tipEl=/** @type {any} */ (null);
function showTip(el){
  const t=find(el.dataset.tip);if(!t||!t.notes)return;
  hideTip();tipEl=document.createElement("div");tipEl.className="tip";tipEl.setAttribute("role","tooltip");
  tipEl.innerHTML='<b>'+tr("Notes")+'</b>'+esc(t.notes.length>700?t.notes.slice(0,700)+"…":t.notes);
  document.body.appendChild(tipEl);
  const r=el.getBoundingClientRect(),w=tipEl.offsetWidth,h=tipEl.offsetHeight;
  tipEl.style.left=Math.max(10,Math.min(innerWidth-w-10,r.left))+"px";
  tipEl.style.top=(r.bottom+h+10>innerHeight?r.top-h-8:r.bottom+8)+"px";
}
function hideTip(){if(tipEl){tipEl.remove();tipEl=null}}
document.addEventListener("mouseover",e=>{const n=/** @type {any} */ (e.target).closest("[data-tip]");if(n)showTip(n)});
document.addEventListener("mouseout",e=>{const n=/** @type {any} */ (e.target).closest("[data-tip]");if(n&&!n.contains(e.relatedTarget))hideTip()});
document.addEventListener("focusin",e=>{const n=/** @type {any} */ (e.target).closest("[data-tip]");if(n)showTip(n);else hideTip()});
addEventListener("scroll",hideTip,{passive:true});

/* ---------- completed: the last 500 things you marked done or skipped ---------- */
function drawDone(){
  const q=V.dq.trim().toLowerCase(),years=[...new Set(LOG.map(e=>tsDay(e.t).slice(0,4)))].sort().reverse();
  if(V.dyear&&!years.includes(V.dyear))V.dyear="";
  $("dyear").innerHTML='<option value="">'+tr("Any Year")+'</option>'+years.map(y=>'<option'+(V.dyear===y?" selected":"")+'>'+y+'</option>').join("");
  document.querySelectorAll("#dkind button").forEach((/** @type {any} */ b)=>b.setAttribute("aria-pressed",String(b.dataset.k===V.dk)));
  const rows=LOG.filter(e=>(!V.dk||e.k===V.dk)&&(!V.dyear||tsDay(e.t).startsWith(V.dyear))&&(!q||(e.name+" "+e.cat).toLowerCase().includes(q))).slice().sort((a,b)=>b.t-a.t);
  if(!LOG.length){$("dcount").textContent="";$("dlist").innerHTML='<div class="empty"><h2>'+tr("Nothing Completed Yet")+'</h2><p>'+tr("When you mark a task done (or skip a date), it shows up here with the date and price. The last {n} are kept.",{n:LOG_MAX})+'</p></div>';return}
  const paid={};rows.forEach(e=>{if(e.k==="paid"&&e.p!=null){const c=e.cur||SET.currency;paid[c]=(paid[c]||0)+e.p}});
  const entries=(n,m)=>tr("{n} Entry|{n} Entries",{n})+(sums(m)?", "+tr("{sum} Paid",{sum:sums(m)}):"");
  $("dcount").textContent=entries(rows.length,paid)+(LOG.length>=LOG_MAX?". "+tr("Only the last {n} are kept.",{n:LOG_MAX}):"");
  if(!rows.length){$("dlist").innerHTML='<div class="empty"><h2>'+tr("Nothing Matches")+'</h2><p>'+tr("No completed entry fits these filters.")+'</p></div>';return}
  const groups=new Map();
  for(const e of rows){const k=tsDay(e.t).slice(0,7);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(e)}
  $("dlist").innerHTML=[...groups].map(([k,g])=>{
    const m={};g.forEach(e=>{if(e.k==="paid"&&e.p!=null){const c=e.cur||SET.currency;m[c]=(m[c]||0)+e.p}});
    return '<h2 class="gh">'+esc(monthYear(k))+'<small class="num">'+esc(entries(g.length,m))+'</small></h2>'+g.map(e=>{
      const d=parse(tsDay(e.t)),live=find(e.task);
      return '<div class="crow'+(e.k==="skip"?" skip":"")+'" data-log="'+esc(e.id)+'"'+(live?' role="button" tabindex="0" style="cursor:pointer" aria-label="'+esc(tr("Open {name}",{name:e.name}))+'"':'')+'>'+
        '<div class="dt num"><b>'+d.getDate()+'</b><small>'+d.toLocaleDateString(LOC(),{month:"short"})+'</small></div>'+
        '<div class="nm"><b>'+esc(e.name)+'</b><span class="tags"><span class="badge'+(e.k==="skip"?" skip":"")+'">'+(e.k==="skip"?tr("Skipped"):tr("Done"))+'</span>'+
          (e.cat?'<span class="tag cat" style="--cc:'+catColor(e.cat)+'">'+esc(e.cat)+'</span>':"")+
          modeTag(e.mode)+'</span></div>'+
        '<div class="cov">'+esc(tr("Due {date}",{date:fmtD(e.d)}))+'</div>'+
        '<div class="amt num'+(e.p==null?" none":"")+'">'+(e.p==null?"—":esc(money(e.p,e.cur||SET.currency)))+'</div>'+
        '<div class="act"><button type="button" class="ib" data-a="lmore" aria-label="'+esc(tr("More for {name}",{name:e.name}))+'" title="'+esc(tr("More"))+'">'+SVG(IC.dots,"")+'</button></div></div>';
    }).join("");
  }).join("");
}
$("dq").oninput=e=>{V.dq=e.target.value;drawDone()};
$("dkind").onclick=e=>{const b=/** @type {any} */ (e.target).closest("[data-k]");if(b)setView("dk",b.dataset.k)};
$("dyear").onchange=e=>setView("dyear",e.target.value);
$("dlist").onclick=e=>{
  const row=/** @type {any} */ (e.target).closest("[data-log]");if(!row)return;
  const en=LOG.find(x=>x.id===row.dataset.log);if(!en)return;
  const b=/** @type {any} */ (e.target).closest("[data-a]");
  if(!b){const t=find(en.task);if(t)openCard(t);return}
  const t=find(en.task);
  menu(b,[...(t?[["open",tr("Open Task"),IC.open],"-"]:[]),["del",tr("Delete This Entry"),IC.trash,"danger"]],k=>{
    if(k==="open")openCard(t);
    if(k==="del")withUndo(tr("Entry Deleted."),()=>{LOG=LOG.filter(x=>x.id!==en.id)});
  });
};
$("dlist").onkeydown=e=>{if((e.key==="Enter"||e.key===" ")&&e.target.matches("[data-log]")){e.preventDefault();e.target.click()}};

/* ---------- analytics ---------- */
const PERIODS=[["m0",tr("This Month")],["n30",tr("Next 30 Days")],["n90",tr("Next 3 Months")],["n365",tr("Next 12 Months")],["y0",tr("This Year")],["y1",tr("Next Year")],["p365",tr("Last 12 Months (Paid)")]];
function periodRange(p){
  const t0=todayS(),y=+t0.slice(0,4);
  if(p==="m0")return[t0.slice(0,8)+"01",monthEnd(t0),false];
  if(p==="n30")return[t0,addDays(t0,29),false];
  if(p==="n90")return[t0,addDays(t0,89),false];
  if(p==="y0")return[y+"-01-01",y+"-12-31",false];
  if(p==="y1")return[(y+1)+"-01-01",(y+1)+"-12-31",false];
  if(p==="p365")return[addDays(t0,-364),t0,true];
  return[t0,addDays(t0,364),false];
}
/** every payment in the period in one currency: done ones (Completed) before today, planned ones from today */
function payments(p,cur){
  const[from,to,past]=periodRange(p),t0=todayS(),out=[],paidTo=past?to:addDays(t0,-1);
  for(const e of LOG)if(e.k==="paid"&&e.p!=null&&(e.cur||SET.currency)===cur&&e.d>=from&&e.d<=paidTo)out.push({id:e.task,n:e.name,cat:e.cat,mode:e.mode,rep:null,d:e.d,v:e.p,paid:true});
  if(!past)for(const t of T){
    if(t.status!=="active"||t.price==null||curOf(t)!==cur)continue;
    const x={id:t.id,n:t.name,cat:t.cat,mode:t.mode,rep:t.repeat};
    if(t.due<t0&&from<=t0&&to>=t0)out.push({...x,d:t0,v:t.price});
    dates(t,from>t0?from:t0,to).forEach(d=>out.push({...x,d,v:t.price}));
  }
  return out;
}
function compact(v,cur){
  const sym=(money(0,cur)||"").replace(/[\d.,\s]/g,""),r=(n,d)=>String(Math.round(n/d*10)/10);
  if(cur==="INR")return sym+(v>=1e7?r(v,1e7)+"Cr":v>=1e5?r(v,1e5)+"L":v>=1e3?r(v,1e3)+"K":Math.round(v));
  return sym+(v>=1e6?r(v,1e6)+"M":v>=1e3?r(v,1e3)+"K":Math.round(v));
}
/** paid (marked done) in one currency between two dates */
function paidBetween(from,to,cur){let v=0;for(const e of LOG)if(e.k==="paid"&&e.p!=null&&(e.cur||SET.currency)===cur&&e.d>=from&&e.d<=to)v+=e.p;return v}
function drawAnalytics(){
  const box=$("van"),curs=[...new Set([...T.map(curOf),...LOG.map(e=>e.cur||SET.currency)].filter(Boolean))].sort((a,b)=>a===SET.currency?-1:b===SET.currency?1:a.localeCompare(b));
  const cur=curs.includes(V.acur)?V.acur:(curs[0]||SET.currency);
  if(!T.length&&!LOG.length){box.innerHTML='<div class="empty"><h2>'+tr("Nothing to Show Yet")+'</h2><p>'+tr("Add tasks with prices and your budget appears here, by category and by month.")+'</p><button type="button" class="btn pri" id="anadd">'+tr("Add Task")+'</button></div>';$("anadd").onclick=()=>openEditor();return}
  const pays=payments(V.ap,cur),[from,to,past]=/** @type {[string, string, boolean]} */ (periodRange(V.ap)),t0=todayS(),f=v=>money(Math.round(v),cur),pct=v=>total?Math.round(v/total*100)+"%":"0%";
  const total=pays.reduce((s,x)=>s+x.v,0),months=Math.max(1,Math.round(days(parse(to),parse(from))/30.44));
  const byCat={},byMonth={},split={online:0,offline:0,"":0},often={};
  const oftenKey=r=>!r?tr("Done Earlier"):repLabel(r);
  for(const x of pays){
    const c=x.cat||NOCAT;byCat[c]=(byCat[c]||0)+x.v;
    const mk=x.d.slice(0,7);byMonth[mk]=(byMonth[mk]||0)+x.v;
    split[x.mode||""]+=x.v;const o=oftenKey(x.rep);often[o]=(often[o]||0)+x.v;
  }
  const catName=c=>c===NOCAT?tr("No Category"):c,cats=Object.entries(byCat).sort((a,b)=>b[1]-a[1]),maxC=cats.length?cats[0][1]:1;
  const mlist=[];{let d=parse(from.slice(0,7)+"-01");const end=to.slice(0,7);while(ymd(d).slice(0,7)<=end&&mlist.length<24){mlist.push(ymd(d).slice(0,7));d=new Date(d.getFullYear(),d.getMonth()+1,1,12)}}
  const mvals=mlist.map(k=>byMonth[k]||0),maxM=Math.max(1,...mvals),avgM=total/months;
  const bigM=mlist[mvals.indexOf(Math.max(...mvals))];
  // the same length of time just before this period, from what was marked done (only for periods that start today or later)
  const len=days(parse(to),parse(from)),prevFrom=addDays(from,-len-1),prevTo=addDays(from,-1),prev=paidBetween(prevFrom,prevTo,cur);
  const prevN=LOG.filter(e=>e.k==="paid"&&e.p!=null&&(e.cur||SET.currency)===cur&&e.d>=prevFrom&&e.d<=prevTo).length;
  const delta=prev>0&&prevN>=3&&prev>=total*0.25?Math.round((total-prev)/prev*100):null;   // only with real history to compare
  // repeating costs: every active repeating task with a price, per month and per year
  const reps=T.filter(t=>t.status==="active"&&t.repeat.unit!=="none"&&t.price!=null&&curOf(t)===cur).map(t=>({t,y:t.price*perYear(t.repeat)})).sort((a,b)=>b.y-a.y);
  const repY=reps.reduce((s,x)=>s+x.y,0),aYear=tr("{sum} a year",{sum:f(repY)});
  // the next 30 days, in date order, with a running total
  const soon=payments("n30",cur).filter(x=>!x.paid).sort((a,b)=>a.d.localeCompare(b.d)||b.v-a.v);
  const soonT=soon.reduce((s,x)=>s+x.v,0);
  // price changes: what was paid last time against the price now
  const changes=[];
  for(const t of T){if(t.status==="done"||t.price==null||curOf(t)!==cur)continue;
    const h=(t.history||[]).filter(x=>x.k==="paid"&&x.p!=null);if(!h.length)continue;
    const last=h[h.length-1].p;if(last&&last!==t.price)changes.push({t,a:last,b:t.price,p:Math.round((t.price-last)/last*100)})}
  changes.sort((a,b)=>Math.abs(b.p)-Math.abs(a.p));
  // a few plain-language findings
  const ins=[];
  if(bigM&&total){const v={month:esc(monthYear(bigM,true)),sum:esc(f(byMonth[bigM])),avg:esc(f(avgM))};
    ins.push(["↑",byMonth[bigM]>avgM*1.5?tr("The biggest month is <b>{month}</b> with <b>{sum}</b>, well above the average of {avg} a month.",v):tr("The biggest month is <b>{month}</b> with <b>{sum}</b>, close to the average of {avg} a month.",v)])}
  if(cats[0]&&total){const v={name:esc(catName(cats[0][0])),pct:pct(cats[0][1])};
    ins.push(["◔",cats[1]?tr("<b>{name}</b> is {pct} of the spending, then {name2} ({pct2}).",{...v,name2:esc(catName(cats[1][0])),pct2:pct(cats[1][1])}):tr("<b>{name}</b> is {pct} of the spending.",v)])}
  if(repY)ins.push(["⟳",tr("Repeating tasks cost <b>{sum} a month</b>, {year} a year, across {n} task.|Repeating tasks cost <b>{sum} a month</b>, {year} a year, across {n} tasks.",{sum:esc(f(repY/12)),year:esc(f(repY)),n:reps.length})]);
  if(soon.length)ins.push(["◷",tr("<b>{n} payment</b> in the next 30 days, {sum} in total; the next is {name} on {date}.|<b>{n} payments</b> in the next 30 days, {sum} in total; the next is {name} on {date}.",{n:soon.length,sum:esc(f(soonT)),name:esc(soon[0].n),date:esc(fmtD(soon[0].d,{day:"numeric",month:"short"}))})]);
  if(changes.some(c=>c.p>0)){const c=changes.find(x=>x.p>0);ins.push(["▲",tr("<b>{name}</b> costs {p}% more than you paid last time ({a} → {b}).",{name:esc(c.t.name),p:c.p,a:esc(f(c.a)),b:esc(f(c.b))})])}
  const ofEntries=Object.entries(often).sort((a,b)=>b[1]-a[1]),ofCol=i=>"var(--c"+((i*3+4)%8)+")";
  const nPays=n=>tr("{n} Payment|{n} Payments",{n});
  const tile=(label,val,sub,extra)=>'<div class="tile">'+'<small>'+label+'</small><b class="num">'+val+'</b><span>'+sub+'</span>'+(extra||"")+'</div>';
  box.innerHTML='<div class="an-top"><select class="sel" id="ap" aria-label="'+esc(tr("Period"))+'">'+PERIODS.map(p=>'<option value="'+p[0]+'"'+(V.ap===p[0]?" selected":"")+'>'+p[1]+'</option>').join("")+'</select>'+
      (curs.length>1?'<div class="seg" id="acur" role="group" aria-label="'+esc(tr("Currency"))+'">'+curs.map(c=>'<button type="button" data-c="'+c+'" aria-pressed="'+(c===cur)+'">'+c+'</button>').join("")+'</div>':'')+
      '<span class="count" style="margin:0">'+esc(tr("{from} to {to}",{from:fmtD(from),to:fmtD(to)}))+'</span><span style="flex:1"></span><button type="button" class="btn" id="yrbtn">'+SVG("M4 4h16v16H4zM8 15v-3M12 15V8M16 15v-5")+tr("Year in Review (PDF)")+'</button></div>'+
    '<div class="tiles">'+
      tile(past?tr("Paid"):from<t0?tr("Paid and To Pay"):tr("To Pay"),esc(f(total)),nPays(pays.length),
        delta!==null?'<em class="delta '+(delta>0?"up":"down")+'" title="'+esc(tr("Compared with what you paid in the same length of time before"))+'">'+(delta>0?"▲ ":"▼ ")+tr("{p}% vs before",{p:Math.abs(delta)})+'</em>':"")+
      tile(tr("Per Month, Average"),esc(f(avgM)),tr("Over {n} Month|Over {n} Months",{n:months}))+
      tile(tr("Repeating, per Month"),esc(f(repY/12)),esc(aYear))+
      tile(tr("Next 30 Days"),esc(f(soonT)),nPays(soon.length))+'</div>'+
    (ins.length?'<div class="card an-ins"><h3>'+tr("At a Glance")+'</h3><ul>'+ins.map(x=>'<li><i aria-hidden="true">'+x[0]+'</i><span>'+x[1]+'</span></li>').join("")+'</ul></div>':'')+
    '<div class="card an-month"><div class="an-h"><h3>'+tr("By Month")+'</h3><span class="legend"><span><i style="background:var(--acc)"></i>'+tr("To Pay")+'</span>'+(mlist.some(k=>past||k<t0.slice(0,7))?'<span><i style="background:color-mix(in srgb,var(--acc) 45%,transparent)"></i>'+tr("Paid")+'</span>':'')+'<span><i class="avg"></i>'+esc(tr("Average {sum}",{sum:f(avgM)}))+'</span></span></div>'+
      '<div class="cols ac">'+(avgM?'<span class="avgl" style="bottom:calc(18px + (100% - 34px) * '+(avgM/maxM).toFixed(4)+')" aria-hidden="true"></span>':'')+mlist.map((k,i)=>{const v=mvals[i],[yy,mm]=k.split("-"),span=mlist[0].slice(0,4)!==mlist[mlist.length-1].slice(0,4),lab=k===bigM||k===t0.slice(0,7);
        return '<div class="col'+(k===t0.slice(0,7)?" now":"")+'" tabindex="0" data-tt="'+esc(monthYear(k)+": "+f(v))+'" data-month="'+k+'"><em class="num">'+(v&&lab?esc(compact(v,cur)):"")+'</em><span class="b"><i class="'+(past||k<t0.slice(0,7)?"past":"")+'" style="height:'+(v/maxM*100)+'%"></i></span><small>'+MSHORT[+mm-1]+(span&&(i===0||mm==="01")?" ’"+yy.slice(2):"")+'</small></div>'}).join("")+'</div></div>'+
    '<div class="cards2">'+
      '<div class="card"><h3>'+tr("By Category")+'</h3>'+(cats.length?cats.map(([c,v])=>'<button type="button" class="hb" style="--cc:'+(c===NOCAT?"var(--mute)":catColor(c))+'" data-cat="'+esc(c)+'" data-tt="'+esc(catName(c)+": "+f(v)+", "+pct(v))+'"><span class="nm2"><i></i>'+esc(catName(c))+'</span><span class="track"><i style="width:'+Math.max(2,v/maxC*100)+'%"></i></span><span class="v num">'+esc(f(v))+'<small>'+pct(v)+'</small></span></button>').join("")+'<p class="note">'+tr("Click a category to see its tasks.")+'</p>':'<p class="note">'+tr("No payments in this period.")+'</p>')+'</div>'+
      '<div class="card"><h3>'+tr("Coming Up, Next 30 Days")+'</h3>'+(soon.length?'<ol class="an-soon">'+(()=>{let run=0;return soon.slice(0,12).map(x=>{run+=x.v;const dd=days(parse(x.d),today());
          return '<li data-id="'+esc(x.id)+'" tabindex="0"><span class="d num"><b>'+parse(x.d).getDate()+'</b><small>'+MSHORT[parse(x.d).getMonth()]+'</small></span><span class="n"><b>'+esc(x.n)+'</b><small>'+(dd<=0?tr("Today or overdue"):dd===1?tr("Tomorrow"):tr("In {n} Day|In {n} Days",{n:dd}))+(x.cat?" · "+esc(x.cat):"")+'</small></span><span class="v num"><b>'+esc(f(x.v))+'</b><small>'+esc(tr("{sum} so far",{sum:f(run)}))+'</small></span></li>'}).join("")})()+'</ol>'+(soon.length>12?'<p class="note">'+tr("And {n} more.",{n:soon.length-12})+'</p>':''):'<p class="note">'+tr("Nothing with a price is due in the next 30 days.")+'</p>')+'</div>'+
    '</div>'+
    '<div class="card"><div class="an-h"><h3>'+tr("Repeating Costs")+'</h3><span class="count" style="margin:0">'+esc(tr("{sum} a month",{sum:f(repY/12)})+" · "+aYear)+'</span></div>'+
      (reps.length?'<div class="an-tbl" role="table"><div class="r h" role="row"><span role="columnheader">'+tr("Task")+'</span><span role="columnheader">'+tr("Repeats")+'</span><span role="columnheader">'+tr("Price")+'</span><span role="columnheader">'+tr("Per Month")+'</span><span role="columnheader">'+tr("Per Year")+'</span><span role="columnheader">'+tr("Share")+'</span></div>'+
        reps.map(x=>'<div class="r" role="row" data-id="'+esc(x.t.id)+'" tabindex="0"><span role="cell" class="nm2"><i style="background:'+(x.t.cat?catColor(x.t.cat):"var(--mute)")+'"></i>'+esc(x.t.name)+'</span><span role="cell">'+esc(repLabel(x.t.repeat))+'</span><span role="cell" class="num">'+esc(money(x.t.price,cur))+'</span><span role="cell" class="num">'+esc(f(x.y/12))+'</span><span role="cell" class="num"><b>'+esc(f(x.y))+'</b></span><span role="cell"><span class="track" data-tt="'+esc(tr("{p}% of repeating costs",{p:Math.round(x.y/repY*100)}))+'"><i style="width:'+Math.max(2,x.y/reps[0].y*100)+'%"></i></span></span></div>').join("")+'</div>'
        :'<p class="note">'+esc(tr("No active repeating tasks with a price in {currency}.",{currency:cur}))+'</p>')+'</div>'+
    '<div class="cards2">'+
      '<div class="card"><h3>'+tr("Online or Offline")+'</h3><div class="split"><i style="width:'+(total?split.online/total*100:0)+'%;background:var(--on)"></i><i style="width:'+(total?split.offline/total*100:0)+'%;background:var(--off)"></i></div>'+
        '<div class="legend"><span><i style="background:var(--on)"></i>'+tr("Online")+' <b class="num">'+esc(f(split.online))+'</b> '+pct(split.online)+'</span><span><i style="background:var(--off)"></i>'+tr("Offline")+' <b class="num">'+esc(f(split.offline))+'</b> '+pct(split.offline)+'</span><span><i style="background:color-mix(in srgb,var(--fg) 20%,transparent)"></i>'+tr("Not Set")+' <b class="num">'+esc(f(split[""]))+'</b></span></div>'+
        '<h3 style="margin-top:20px">'+tr("How Often")+'</h3><div class="split">'+ofEntries.map(([k,v],i)=>'<i style="width:'+(total?v/total*100:0)+'%;background:'+ofCol(i)+'" data-tt="'+esc(k+": "+f(v))+'"></i>').join("")+'</div>'+
        '<div class="legend">'+ofEntries.map(([k,v],i)=>'<span><i style="background:'+ofCol(i)+'"></i>'+esc(k)+' <b class="num">'+esc(f(v))+'</b> '+pct(v)+'</span>').join("")+'</div></div>'+
      '<div class="card"><h3>'+tr("Price Changes")+'</h3>'+(changes.length?'<ul class="top5">'+changes.slice(0,8).map(c=>'<li data-id="'+esc(c.t.id)+'" tabindex="0"><span>'+esc(c.t.name)+' <small>'+esc(f(c.a))+' → '+esc(f(c.b))+'</small></span><b class="num chg '+(c.p>0?"up":"down")+'">'+(c.p>0?"▲ +":"▼ ")+c.p+'%</b></li>').join("")+'</ul>'
        :'<p class="note">'+tr("No price has changed since you last marked a task done. When a renewal costs more than last time, it shows here.")+'</p>')+'</div>'+
    '</div><p class="note">'+(past?tr("Last 12 Months counts what you marked Done, at the price recorded then."):tr("Repeating tasks count every date in the period; overdue tasks count once, as still to pay. Days before today count what you marked Done. Paused tasks are left out."))+'</p>';
  $("ap").onchange=e=>setView("ap",e.target.value);
  $("yrbtn").onclick=openYear;
  const ac=$("acur");if(ac)ac.onclick=e=>{const b=/** @type {any} */ (e.target).closest("[data-c]");if(b)setView("acur",b.dataset.c)};
  box.querySelectorAll("[data-cat]").forEach(b=>b.onclick=()=>{clearFilters();Object.assign(V,{view:"list",cat:b.dataset.cat,cur:cur===SET.currency?"":cur});keepView();drawFilters();render()});
  box.querySelectorAll(".an-tbl .r[data-id],.an-soon li[data-id],.top5 li[data-id]").forEach(r=>{const go=()=>{const t=find(r.dataset.id);if(t)openCard(t)};r.onclick=go;r.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();go()}}});
  box.querySelectorAll(".col[data-month]").forEach(c=>c.onclick=()=>{V.calV="month";V.calM=c.dataset.month;V.calSel="";setView("view","cal")});
}
/* a small tooltip for chart marks (data-tt) */
let ttEl=/** @type {any} */ (null);
function anTip(el,ev){
  if(!ttEl){ttEl=document.createElement("div");ttEl.className="antt";ttEl.setAttribute("role","tooltip");document.body.appendChild(ttEl)}
  ttEl.textContent=el.dataset.tt;ttEl.hidden=false;
  const r=el.getBoundingClientRect(),x=ev&&ev.clientX?ev.clientX:r.left+r.width/2,y=ev&&ev.clientY?ev.clientY:r.top;
  ttEl.style.left=Math.max(8,Math.min(innerWidth-ttEl.offsetWidth-8,x-ttEl.offsetWidth/2))+"px";ttEl.style.top=Math.max(8,y-ttEl.offsetHeight-12)+"px";
}
$("van").addEventListener("mousemove",e=>{const el=e.target.closest&&/** @type {any} */ (e.target).closest("[data-tt]");if(el)anTip(el,e);else if(ttEl)ttEl.hidden=true});
$("van").addEventListener("mouseleave",()=>{if(ttEl)ttEl.hidden=true});
$("van").addEventListener("focusin",e=>{const el=e.target.closest&&/** @type {any} */ (e.target).closest("[data-tt]");if(el)anTip(el);else if(ttEl)ttEl.hidden=true});

/* ---------- Year in Review: a PDF report of one year (what you marked Done), made in this browser ----------
   The PDF itself is in English in every language: its built-in fonts have only Western letters. */
function yearData(y){
  const ent=LOG.filter(e=>e.d.slice(0,4)===String(y));
  const paid=ent.filter(e=>e.k==="paid"&&e.p!=null),cur=e=>e.cur||SET.currency;
  const curs={};paid.forEach(e=>{curs[cur(e)]=(curs[cur(e)]||0)+e.p});
  const main=Object.keys(curs).sort((a,b)=>a===SET.currency?-1:b===SET.currency?1:curs[b]-curs[a])[0]||SET.currency;
  const inMain=paid.filter(e=>cur(e)===main),months=Array(12).fill(0),cats={},modes={online:0,offline:0,"":0};
  inMain.forEach(e=>{months[+e.d.slice(5,7)-1]+=e.p;const c=e.cat||NOCAT;cats[c]=(cats[c]||0)+e.p;modes[e.mode||""]+=e.p});
  const total=inMain.reduce((s,e)=>s+e.p,0);
  // price changes: the same task paid at different prices during the year
  const byTask={};inMain.slice().sort((a,b)=>a.d.localeCompare(b.d)).forEach(e=>{(byTask[e.task||e.name]=byTask[e.task||e.name]||[]).push(e)});
  const changes=Object.values(byTask).map(l=>({n:l[l.length-1].name,a:l[0].p,b:l[l.length-1].p})).filter(x=>x.a!==x.b&&x.a>0).sort((x,y)=>Math.abs(y.b/y.a)-Math.abs(x.b/x.a));
  const nextYear=T.filter(t=>t.status==="active"&&t.repeat.unit!=="none"&&t.price!=null&&curOf(t)===main).map(t=>({n:t.name,r:t.repeat,v:t.price*perYear(t.repeat)})).sort((a,b)=>b.v-a.v);
  return{y,main,curs,total,count:inMain.length,done:ent.filter(e=>e.k==="paid").length,skipped:ent.filter(e=>e.k==="skip").length,months,
    cats:Object.entries(cats).sort((a,b)=>b[1]-a[1]),modes,top:inMain.slice().sort((a,b)=>b.p-a.p).slice(0,12),changes,nextYear};
}
function openYear(){
  const years=[...new Set(LOG.map(e=>e.d.slice(0,4)))].sort().reverse(),y0=todayS().slice(0,4);
  if(!years.includes(y0))years.unshift(y0);
  const draw=y=>{
    const D=yearData(y),other=Object.keys(D.curs).filter(c=>c!==D.main);
    $("ybody").innerHTML='<label class="fl">'+tr("Year")+'<select id="yyear">'+years.map(v=>'<option'+(v===y?" selected":"")+'>'+v+'</option>').join("")+'</select></label>'+
      (D.done+D.skipped?'<div class="tiles"><div class="tile"><small>'+tr("Paid")+'</small><b class="num">'+esc(money(Math.round(D.total),D.main))+'</b><span>'+tr("{n} Payment|{n} Payments",{n:D.count})+'</span></div>'+
        '<div class="tile"><small>'+tr("Completed")+'</small><b class="num">'+D.done+'</b><span>'+tr("{n} Skipped",{n:D.skipped})+'</span></div>'+
        '<div class="tile"><small>'+tr("Biggest Category")+'</small><b>'+esc(!D.cats[0]?tr("None"):D.cats[0][0]===NOCAT?tr("No Category"):D.cats[0][0])+'</b><span class="num">'+(D.cats[0]?esc(money(Math.round(D.cats[0][1]),D.main)):"")+'</span></div></div>'+
        (other.length?'<p class="hint">'+esc(tr("Also paid in {list} (listed in the PDF).",{list:other.map(c=>money(Math.round(D.curs[c]),c)).join(", ")}))+'</p>':'')+
        '<p class="hint">'+tr("A PDF with monthly totals, categories, top payments and next year's costs.")+(GL?' '+tr("The PDF itself is in English."):'')+'</p>'
       :'<div class="empty" style="padding:20px"><h2>'+esc(tr("Nothing in {year} Yet",{year:y}))+'</h2><p>'+esc(tr("The review counts what you mark Done in Tasks. Completed entries from {year} will show up here.",{year:y}))+'</p></div>');
    $("yyear").onchange=e=>draw(e.target.value);
    $("ygo").disabled=!(D.done+D.skipped);$("ygo").onclick=()=>makePdf(y);
  };
  draw(years[0]);$("ydlg").showModal();
}
let pdfLib=/** @type {any} */ (null);
function loadPdf(){
  if(/** @type {any} */ (window).jspdf)return Promise.resolve(/** @type {any} */ (window).jspdf.jsPDF);
  return pdfLib||(pdfLib=new Promise((ok,no)=>{const s=document.createElement("script");s.src="../hub/core/assets/vendor/jspdf.umd.min.js?v=4.2.1";
    s.onload=()=>/** @type {any} */ (window).jspdf?ok(/** @type {any} */ (window).jspdf.jsPDF):no();s.onerror=()=>{pdfLib=null;no()};document.head.appendChild(s)}));
}
async function makePdf(y){
  const b=$("ygo");b.disabled=true;b.lastChild.textContent=tr("Making PDF…");
  try{
    const jsPDF=await loadPdf(),D=yearData(y),doc=new jsPDF({unit:"mm",format:"a4"}),W=210,M=16;
    // PDF's built-in fonts have no ₹ sign, and only Western letters: amounts in rupees read "Rs 1,200"
    const pm=(v,c)=>{c=c||D.main;const n=Math.round(v*100)/100;if(c==="INR")return"Rs "+new Intl.NumberFormat("en-IN",{maximumFractionDigits:n%1?2:0}).format(n);
      try{return new Intl.NumberFormat("en-US",{style:"currency",currency:c,maximumFractionDigits:n%1?2:0}).format(n)}catch(e){return c+" "+n}};
    const tx=s=>String(s??"").normalize("NFKD").replace(/[^\x20-\x7E\u00A0-\u00FF€]/g,"").trim()||"?";
    const acc=getComputedStyle(document.documentElement).getPropertyValue("--ix-accent").trim()||"#ffc21a";
    const hex=h=>{h=h.replace("#","");if(h.length===3)h=h.split("").map(c=>c+c).join("");return[parseInt(h.slice(0,2),16),parseInt(h.slice(2,4),16),parseInt(h.slice(4,6),16)]};
    const A=hex(acc),ink=[24,24,27],mute=[110,110,118],line=[226,226,230];
    let yy=0;
    const head=t=>{doc.setFont("helvetica","bold");doc.setFontSize(13);doc.setTextColor(...ink);doc.text(t,M,yy);yy+=3;doc.setDrawColor(...A);doc.setLineWidth(0.8);doc.line(M,yy,M+18,yy);yy+=7};
    const foot=n=>{doc.setFont("helvetica","normal");doc.setFontSize(8);doc.setTextColor(...mute);doc.text(tx((document.querySelector(".ix-bname")||{}).textContent||"My Site")+" - Year in Review "+y,M,289);doc.text("Page "+n+" of 2",W-M,289,{align:"right"})};
    // page 1: title, totals, months, categories
    doc.setFillColor(...A);doc.rect(0,0,W,38,"F");
    doc.setTextColor(0,0,0);doc.setFont("helvetica","bold");doc.setFontSize(24);doc.text("Year in Review "+y,M,20);
    doc.setFont("helvetica","normal");doc.setFontSize(10);doc.text("1 January to 31 December "+y+"   |   made "+fmtD(todayS(),undefined,"en-IN"),M,29);
    yy=50;
    const tiles=[["Paid",pm(D.total)],["Payments",String(D.count)],["Completed",String(D.done)],["Skipped",String(D.skipped)]],tw=(W-2*M-9)/4;
    tiles.forEach((t,i)=>{const x=M+i*(tw+3);doc.setDrawColor(...line);doc.setLineWidth(0.3);doc.roundedRect(x,yy,tw,22,2,2);
      doc.setFontSize(8.5);doc.setTextColor(...mute);doc.text(t[0].toUpperCase(),x+4,yy+7);doc.setFont("helvetica","bold");doc.setFontSize(t[1].length>12?11:14);doc.setTextColor(...ink);doc.text(t[1],x+4,yy+16);doc.setFont("helvetica","normal")});
    yy+=30;
    const other=Object.keys(D.curs).filter(c=>c!==D.main);
    if(other.length){doc.setFontSize(9);doc.setTextColor(...mute);doc.text("Also paid: "+other.map(c=>pm(D.curs[c],c)).join(", ")+". The report below is in "+D.main+".",M,yy);yy+=8}
    head("Paid by Month");
    const ch=48,cw=(W-2*M)/12,mx=Math.max(1,...D.months),base=yy+ch;
    D.months.forEach((v,i)=>{const h=v/mx*(ch-8),x=M+i*cw+2;doc.setFillColor(...(v?A:line));doc.rect(x,base-Math.max(h,0.6),cw-4,Math.max(h,0.6),"F");
      doc.setFontSize(7.5);doc.setTextColor(...mute);doc.text(new Date(2026,i,1,12).toLocaleDateString("en-US",{month:"short"}),x+(cw-4)/2,base+4.5,{align:"center"});
      if(v){doc.setTextColor(...ink);const s=v>=1e5&&D.main==="INR"?(Math.round(v/1e4)/10)+"L":v>=1e3?(Math.round(v/100)/10)+"K":String(Math.round(v));doc.text(s,x+(cw-4)/2,base-h-1.6,{align:"center"})}});
    yy=base+14;
    head("By Category");
    const cats=D.cats.slice(0,12),cmax=cats.length?cats[0][1]:1;
    cats.forEach(([c,v])=>{doc.setFontSize(9.5);doc.setTextColor(...ink);doc.text(c===NOCAT?"No Category":tx(c).slice(0,28),M,yy+3.2);
      doc.setFillColor(...line);doc.rect(M+52,yy,82,4,"F");doc.setFillColor(...A);doc.rect(M+52,yy,Math.max(0.8,v/cmax*82),4,"F");
      doc.setFont("helvetica","bold");doc.text(pm(v),W-M-16,yy+3.2,{align:"right"});doc.setFont("helvetica","normal");doc.setTextColor(...mute);doc.text(Math.round(v/(D.total||1)*100)+"%",W-M,yy+3.2,{align:"right"});yy+=7.2});
    if(!cats.length){doc.setFontSize(9.5);doc.setTextColor(...mute);doc.text("No payments with a price.",M,yy);yy+=7}
    foot(1);
    // page 2: biggest payments, price changes, online/offline, next year
    doc.addPage();yy=20;
    head("Biggest Payments");
    const row=(cols,bold)=>{doc.setFont("helvetica",bold?"bold":"normal");doc.setFontSize(9);doc.setTextColor(...(bold?mute:ink));
      doc.text(cols[0],M,yy);doc.text(cols[1],M+28,yy);doc.text(cols[2],M+110,yy);doc.text(cols[3],W-M,yy,{align:"right"});yy+=1.8;doc.setDrawColor(...line);doc.setLineWidth(0.2);doc.line(M,yy,W-M,yy);yy+=4.6};
    row(["DATE","TASK","CATEGORY","AMOUNT"],true);
    D.top.forEach(e=>row([fmtD(e.d,{day:"numeric",month:"short"},"en-IN"),tx(e.name).slice(0,42),tx(e.cat||"-").slice(0,24),pm(e.p)]));
    yy+=6;head("Price Changes");
    if(D.changes.length){D.changes.slice(0,8).forEach(c=>{const p=Math.round((c.b-c.a)/c.a*100);doc.setFontSize(9.5);doc.setTextColor(...ink);doc.text(tx(c.n).slice(0,44),M,yy);
      doc.text(pm(c.a)+"  to  "+pm(c.b),M+100,yy);doc.setTextColor(...(p>0?[198,40,40]:[31,122,77]));doc.setFont("helvetica","bold");doc.text((p>0?"+":"")+p+"%",W-M,yy,{align:"right"});doc.setFont("helvetica","normal");yy+=6.5})}
    else{doc.setFontSize(9.5);doc.setTextColor(...mute);doc.text("No task was paid at two different prices this year.",M,yy);yy+=7}
    yy+=6;head("Online or Offline");
    const mt=D.total||1;/** @type {[string, number][]} */ ([["Online",D.modes.online],["Offline",D.modes.offline],["Not Set",D.modes[""]]]).forEach(([n,v])=>{doc.setFontSize(9.5);doc.setTextColor(...ink);doc.text(n,M,yy+3.2);
      doc.setFillColor(...line);doc.rect(M+30,yy,104,4,"F");doc.setFillColor(...A);doc.rect(M+30,yy,Math.max(0.6,v/mt*104),4,"F");doc.text(pm(v)+"  ("+Math.round(v/mt*100)+"%)",W-M,yy+3.2,{align:"right"});yy+=7.5});
    yy+=6;head("Repeating Costs for the Next Year");
    const ny=D.nextYear.slice(0,14);
    if(ny.length){ny.forEach(t=>{doc.setFontSize(9.5);doc.setTextColor(...ink);doc.text(tx(t.n).slice(0,50),M,yy);doc.setTextColor(...mute);doc.text(repEnglish(t.r),M+110,yy);doc.setTextColor(...ink);doc.text(pm(t.v)+" / year",W-M,yy,{align:"right"});yy+=6});
      const s=D.nextYear.reduce((a,t)=>a+t.v,0);doc.setDrawColor(...line);doc.line(M,yy-2,W-M,yy-2);yy+=3;doc.setFont("helvetica","bold");doc.text("Total: "+pm(Math.round(s))+" a year, about "+pm(Math.round(s/12))+" a month",W-M,yy,{align:"right"});doc.setFont("helvetica","normal");yy+=6}
    else{doc.setFontSize(9.5);doc.setTextColor(...mute);doc.text("No active repeating tasks with a price.",M,yy);yy+=7}
    doc.setFontSize(8);doc.setTextColor(...mute);doc.text(doc.splitTextToSize("Counts what you marked Done in Tasks during "+y+", at the price recorded then (by the date each payment was due). Skipped dates are counted but not paid. Names in other alphabets are left out by the PDF's built-in fonts.",W-2*M),M,276);
    foot(2);
    doc.save("year-in-review-"+y+".pdf");
    snack(tr("Year in Review {year} downloaded.",{year:y}));
  }catch(e){snack(e&&e.message?tr("The PDF could not be made: {why}.",{why:e.message}):tr("The PDF could not be made."))}
  finally{b.disabled=false;b.lastChild.textContent=tr("Download PDF")}
}

/* ---------- actions on a task ---------- */
const find=id=>T.find(t=>t.id===id);
let snackT=/** @type {any} */ (null);
function snack(msg,undo){
  document.querySelector(".snack")?.remove();clearTimeout(snackT);
  const s=document.createElement("div");s.className="snack";s.setAttribute("role","status");
  s.innerHTML='<span></span>'+(undo?'<button type="button">'+tr("Undo")+'</button>':"");/** @type {any} */ (s.firstChild).textContent=msg;
  if(undo)/** @type {any} */ (s.querySelector("button")).onclick=()=>{undo();s.remove()};
  document.body.appendChild(s);snackT=setTimeout(()=>s.remove(),7000);
}
function withUndo(msg,fn){const before=JSON.stringify([T,LOG]);fn();touch();snack(msg,()=>{[T,LOG]=JSON.parse(before);touch();snack(tr("Undone."))})}
function touch(){drawFilters();render();save()}
const now=()=>Math.floor(Date.now()/1000);
function logIt(t,kind){
  LOG.push({id:uid(),task:t.id,name:t.name,d:t.due,p:kind==="skip"?null:t.price,cur:t.cur||"",cat:t.cat,mode:t.mode||"",k:kind,t:now()});
  if(LOG.length>LOG_MAX)LOG=LOG.slice(-LOG_MAX);
  t.history=[...(t.history||[]),{d:t.due,p:kind==="skip"?null:t.price,k:kind,t:now()}].slice(-60);
}
function done(t,kind){
  if(t.repeat.unit==="none"){withUndo(tr('"{name}" Is Done.',{name:t.name}),()=>{logIt(t,"paid");t.status="done";t.doneAt=now();t.updated=now()});return}
  const next=nextDate(t.due,t.repeat,t.day);
  withUndo(kind==="skip"?tr("Skipped. Next Date: {date}.",{date:fmtD(next)}):tr("Done. Next Date: {date}.",{date:fmtD(next)}),()=>{logIt(t,kind);t.due=next;t.updated=now()});
}
const act={
  done:t=>done(t,"paid"),skip:t=>done(t,"skip"),edit:t=>openEditor(t),
  dup:t=>openEditor({...JSON.parse(JSON.stringify(t)),id:"",name:tr("{name} (Copy)",{name:t.name}),history:[],status:"active"},true),
  pause:t=>withUndo(tr('"{name}" Is Paused.',{name:t.name}),()=>{t.status="paused";t.updated=now()}),
  resume:t=>withUndo(tr('"{name}" Is Active Again.',{name:t.name}),()=>{t.status="active";t.updated=now()}),
  reopen:t=>withUndo(tr('"{name}" Is Back on the List.',{name:t.name}),()=>{t.status="active";t.doneAt=0;t.updated=now()}),
  open:t=>window.open(t.url,"_blank","noopener"),
  del:t=>withUndo(tr('"{name}" Deleted.',{name:t.name}),()=>{T=T.filter(x=>x.id!==t.id)})
};
/* (1.65.0) On a touch screen a task can be swiped: to the left for Done, to the right for Skip (a repeating task; a one-off task only goes
   left). Past about a third of the row it happens, with the usual Undo; less, the row springs back. Up and down still scrolls the page
   (rows let the browser pan vertically), and a swipe never opens the task. */
let swipe=/** @type {any} */ (null),swiped=0;
$("list").addEventListener("pointerdown",e=>{
  if(e.pointerType!=="touch")return;
  const row=/** @type {any} */ (e.target).closest('.row[data-id]');if(!row||row.classList.contains("s-done"))return;
  const t=T.find(x=>x.id===row.dataset.id);if(!t||t.status!=="active")return;
  swipe={row,t,x:e.clientX,y:e.clientY,dx:0,on:false,id:e.pointerId,bg:null};
},{passive:true});
$("list").addEventListener("pointermove",e=>{
  const w=swipe;if(!w||e.pointerId!==w.id)return;
  const dx=e.clientX-w.x,dy=e.clientY-w.y;
  if(!w.on){
    if(Math.abs(dx)<10&&Math.abs(dy)<10)return;
    if(Math.abs(dy)>=Math.abs(dx)){swipe=null;return}   // a scroll, not a swipe
    w.on=true;const list=$("list"),r=w.row.getBoundingClientRect(),lr=list.getBoundingClientRect();
    if(getComputedStyle(list).position==="static")list.style.position="relative";
    w.bg=document.createElement("div");w.bg.className="swbg";w.bg.setAttribute("aria-hidden","true");
    w.bg.style.cssText="top:"+(r.top-lr.top+list.scrollTop)+"px;left:"+(r.left-lr.left)+"px;width:"+r.width+"px;height:"+r.height+"px";
    w.bg.innerHTML='<span class="d">'+SVG(IC.check,"")+tr("Done")+'</span><span class="s">'+SVG(IC.skip,"")+tr("Skip")+'</span>';
    list.appendChild(w.bg);w.row.classList.add("swiping");
  }
  let d=dx;if(d>0&&w.t.repeat.unit==="none")d=Math.min(d,28);   // nothing to skip on a one-off task
  w.dx=d;w.row.style.transform="translateX("+d+"px)";
  w.bg.dataset.side=d<0?"done":"skip";w.bg.classList.toggle("go",Math.abs(d)>w.row.offsetWidth*.35&&!(d>0&&w.t.repeat.unit==="none"));
});
const swipeEnd=()=>{
  const w=swipe;swipe=null;if(!w||!w.on)return;
  swiped=Date.now();const go=w.bg.classList.contains("go"),left=w.dx<0;
  w.row.style.transition="transform .22s ease";w.row.style.transform=go?"translateX("+(left?-1:1)*w.row.offsetWidth+"px)":"";
  setTimeout(()=>{w.bg.remove();w.row.classList.remove("swiping");w.row.style.transition="";if(!go)w.row.style.transform="";if(go)(left?act.done:act.skip)(w.t)},go?220:230);
};
$("list").addEventListener("pointerup",swipeEnd);$("list").addEventListener("pointercancel",swipeEnd);
$("list").onclick=e=>{
  if(Date.now()-swiped<400)return;   // the end of a swipe is not a tap
  const gh=/** @type {any} */ (e.target).closest(".gh");if(gh){const k=gh.dataset.g;COLL.has(k)?COLL.delete(k):COLL.add(k);render();return}
  const b=/** @type {any} */ (e.target).closest("[data-a]");
  if(b&&b.dataset.a==="new")return openEditor();
  if(b&&b.dataset.a==="clear"){clearFilters();keepView();drawFilters();render();return}
  if(evPress(e))return;
  const row=/** @type {any} */ (e.target).closest(".row"),t=row&&find(row.dataset.id);if(!t)return;
  if(!b)return openCard(t);
  if(b.dataset.a==="more")return moreMenu(b,t);
  act[b.dataset.a]&&act[b.dataset.a](t);
};
$("list").onkeydown=e=>{if((e.key==="Enter"||e.key===" ")&&e.target.classList.contains("gh")){e.preventDefault();e.target.click();return}if((e.key==="Enter"||e.key===" ")&&e.target.classList.contains("row")){e.preventDefault();const t=find(e.target.dataset.id);if(t)openCard(t)}};

/* small menu (⋯) */
let popEl=/** @type {any} */ (null);
function closePop(){if(popEl){popEl.remove();popEl=null;document.removeEventListener("click",outside,true)}}
function outside(e){if(popEl&&!popEl.contains(e.target))closePop()}
function menu(anchor,items,run){
  closePop();items=items.filter(Boolean);
  popEl=document.createElement("div");popEl.className="pop";popEl.setAttribute("role","menu");
  popEl.innerHTML=items.map(i=>i==="-"?"<hr>":'<button type="button" role="menuitem" data-k="'+i[0]+'"'+(i[3]?' class="'+i[3]+'"':"")+'>'+SVG(i[2])+'<span>'+esc(i[1])+'</span></button>').join("");
  (anchor.closest("dialog")||document.body).appendChild(popEl);
  const r=anchor.getBoundingClientRect(),w=popEl.offsetWidth,h=popEl.offsetHeight;
  popEl.style.left=Math.max(8,Math.min(innerWidth-w-8,r.right-w))+"px";
  popEl.style.top=(r.bottom+h+8>innerHeight?Math.max(8,r.top-h-6):r.bottom+6)+"px";
  popEl.querySelector("button").focus();
  setTimeout(()=>document.addEventListener("click",outside,true));
  popEl.onkeydown=e=>{
    const bs=[...popEl.querySelectorAll("button")],i=bs.indexOf(document.activeElement);
    if(e.key==="Escape"){e.stopPropagation();e.preventDefault();closePop();anchor.focus()}
    if(e.key==="ArrowDown"){e.preventDefault();bs[(i+1)%bs.length].focus()}
    if(e.key==="ArrowUp"){e.preventDefault();bs[(i-1+bs.length)%bs.length].focus()}
  };
  popEl.onclick=e=>{
    const b=/** @type {any} */ (e.target).closest("[data-k]");if(!b)return;
    closePop();run(b.dataset.k);
  };
}
function moreMenu(anchor,t){
  const rep=t.repeat.unit!=="none";
  menu(anchor,[["edit",tr("Edit"),IC.edit],["dup",tr("Duplicate"),IC.copy],
    rep&&t.status==="active"?["skip",tr("Skip This Date"),IC.skip]:null,
    t.status==="paused"?["resume",tr("Resume"),IC.play]:t.status==="active"?["pause",tr("Pause"),IC.pause]:null,
    t.url?["open",tr("Open Website"),IC.link]:null,"-",["del",tr("Delete"),IC.trash,"danger"]],k=>{if($("vdlg").open)$("vdlg").close();act[k](t)});
}

/* ---------- the task card (clicking a task) ---------- */
let cardT=null;
function openCard(t){
  cardT=t;hideTip();
  const st=stateOf(t),d=t.due,dlg=$("vdlg");
  dlg.className="s-"+st;
  $("vtags").innerHTML='<span class="tag" style="color:var(--st);background:color-mix(in srgb,var(--st) 14%,transparent);font-weight:700">'+esc(tr(ST_NAME[st]))+'</span>'+tagsHtml({...t,notes:"",time:""});
  $("vname").textContent=t.name;
  $("vprice").textContent=t.price==null?tr("No Price"):money(t.price,curOf(t));
  $("vwhen").textContent=st==="done"&&t.doneAt?tr("Done {date}",{date:fmtD(tsDay(t.doneAt))}):whenText(st,d,t);
  const nexts=[];if(t.repeat.unit!=="none"){let s=nextDate(d,t.repeat,t.day);for(let i=0;i<3;i++){nexts.push(fmtD(s,{day:"numeric",month:"short",year:"numeric"}));s=nextDate(s,t.repeat,t.day)}}
  const mine=LOG.filter(e=>e.task===t.id).sort((a,b)=>b.t-a.t),pm={};mine.forEach(e=>{if(e.k==="paid"&&e.p!=null){const c=e.cur||SET.currency;pm[c]=(pm[c]||0)+e.p}});
  const host=u=>{try{return new URL(u).hostname.replace(/^www\./,"")}catch(e){return u}};
  $("vbody").innerHTML='<dl class="vdl">'+
    '<dt>'+tr("Due")+'</dt><dd>'+esc(fmtLong(d))+(t.time?", "+t12(t.time):"")+'</dd>'+
    '<dt>'+tr("Repeats")+'</dt><dd>'+esc(repLabel(t.repeat))+(nexts.length?'<br><small>'+esc(tr("After That: {dates}",{dates:nexts.join(", ")}))+'</small>':"")+'</dd>'+
    '<dt>'+tr("Remind Me")+'</dt><dd>'+esc(remindText(t.remind>=0?t.remind:SET.soon))+(t.remind<0?' <small>('+tr("Page Default")+')</small>':"")+'</dd>'+
    (t.mode?'<dt>'+tr("Online or Offline")+'</dt><dd>'+modeName(t.mode)+'</dd>':"")+
    (t.url?'<dt>'+tr("Website")+'</dt><dd><a href="'+esc(t.url)+'" target="_blank" rel="noopener noreferrer">'+esc(host(t.url))+'</a></dd>':"")+
    '<dt>'+tr("Added")+'</dt><dd>'+esc(fmtD(tsDay(t.created)))+(t.updated>t.created+60?' <small>('+esc(tr("Changed {date}",{date:fmtD(tsDay(t.updated))}))+')</small>':"")+'</dd></dl>'+
    (t.notes?'<p class="vh3">'+tr("Notes")+'</p><p class="vnotes">'+esc(t.notes)+'</p>':"")+
    (mine.length?'<p class="vh3">'+tr("Completed")+' ('+mine.length+')'+(sums(pm)?", "+esc(tr("{sum} Paid",{sum:sums(pm)})):"")+'</p><table class="hist num">'+mine.slice(0,6).map(e=>'<tr><td>'+esc(fmtD(e.d))+'</td><td>'+(e.k==="skip"?tr("Skipped"):esc(tr("Done {date}",{date:fmtD(tsDay(e.t),{day:"numeric",month:"short"})})))+'</td><td>'+esc(money(e.p,e.cur||SET.currency))+'</td></tr>').join("")+'</table>'+(mine.length>6?'<p class="hint" style="margin:6px 0 12px">'+tr("The rest are in Completed.")+'</p>':""):"");
  const B=(k,label,icon,cls)=>'<button type="button" class="btn '+(cls||"")+'" data-c="'+k+'">'+SVG(icon)+label+'</button>';
  $("vfoot").innerHTML='<button type="button" class="btn left" data-c="more" aria-haspopup="menu">'+SVG(IC.dots)+tr("More")+'</button>'+B("edit",tr("Edit"),IC.edit)+
    (t.status==="active"?B("done",tr("Mark Done"),IC.check,"pri"):t.status==="done"?B("reopen",tr("Put Back on the List"),IC.undo,"pri"):"");
  if(!dlg.open)dlg.showModal();
  $("vfoot").querySelector(".pri,[data-c=edit]").focus();
}
$("vfoot").onclick=e=>{
  const b=/** @type {any} */ (e.target).closest("[data-c]");if(!b)return;const k=b.dataset.c,t=cardT,dlg=$("vdlg");
  if(k==="close")return dlg.close();
  if(k==="evtask"){dlg.close();openEditor({name:evNow.s.slice(0,120),due:evNow.d,time:evNow.t||"",repeat:{n:1,unit:"none"},price:null,cur:"",mode:"",cat:"",remind:-1,url:"",notes:evNow.l||""},"typed");return}
  if(!t)return;
  if(k==="more")return moreMenu(b,t);
  dlg.close();act[k](t);
};
$("vdlg").addEventListener("click",e=>{if(e.target===$("vdlg"))$("vdlg").close()});

/* ---------- add and edit ---------- */
let editing=/** @type {any} */ (null),eMode="";
document.querySelectorAll("#e-wd label").forEach(l=>{/** @type {any} */ (l.lastElementChild).textContent=cap(DSHORT[+(/** @type {any} */ (l.firstElementChild)).value])});
const REP_PRESETS=[.../** @type {NodeListOf<HTMLOptionElement>} */ (document.querySelectorAll("#e-rep option"))].map(o=>o.value);
function nthOf(due){const d=+due.slice(8,10),y=+due.slice(0,4),m=+due.slice(5,7)-1;return{nth:Math.min(4,Math.ceil(d/7)),last:d+7>dim(y,m),dow:parse(due).getDay()}}
function repFromForm(){
  const v=$("e-rep").value,due=$("e-due").value;
  if(v==="none")return{n:1,unit:"none"};
  if(v==="wkday")return{n:1,unit:"week",wd:[1,2,3,4,5]};
  if(v==="mlast")return{n:1,unit:"month",on:"last"};
  if(v==="custom"){
    /** @type {any} */
    const r={n:Math.max(1,Math.min(99,parseInt($("e-n").value,10)||1)),unit:$("e-unit").value};
    if(r.unit==="week"){const wd=[...document.querySelectorAll("#e-wd input:checked")].map(x=>+(/** @type {HTMLInputElement} */ (x)).value).sort((a,b)=>a-b);if(wd.length)r.wd=wd}
    if(r.unit==="month"){const on=$("e-on").value;if(on==="last")r.on="last";else if((on==="nth"||on==="nthl")&&due){const x=nthOf(due);r.on="nth";r.nth=on==="nthl"?-1:x.nth;r.dow=x.dow}}
    return r;
  }
  const[u,n]=v.split(":");return{n:+n,unit:u};
}
function previewNext(){
  const due=$("e-due").value,rep=repFromForm(),cu=$("e-rep").value==="custom",un=$("e-unit").value;
  $("e-custom").hidden=!cu;$("e-wdrow").hidden=!(cu&&un==="week");$("e-onrow").hidden=!(cu&&un==="month");
  if(due){const x=nthOf(due),o=/** @type {HTMLSelectElement} */ ($("e-on"));o.options[2].textContent=tr("The {nth} {day}",{nth:ordinal(x.nth),day:DOW[x.dow]});o.options[3].textContent=tr("The Last {day}",{day:DOW[x.dow]});o.options[3].hidden=!x.last;if(!x.last&&o.value==="nthl")o.value="nth"}
  if(!due||rep.unit==="none"){$("e-next").textContent="";return}
  const day=editing&&editing.due===due&&editing.day||+due.slice(8,10),out=[];let s=due;
  for(let i=0;i<4;i++){out.push(fmtD(s));s=nextDate(s,rep,day)}
  $("e-next").textContent=tr("Dates: {dates}…",{dates:out.join(", ")});
}
["e-due","e-rep","e-n","e-unit","e-on"].forEach(id=>$(id).addEventListener("input",previewNext));$("e-wd").addEventListener("change",previewNext);
$("e-mode").onclick=e=>{const b=/** @type {any} */ (e.target).closest("[data-m]");if(!b)return;eMode=b.dataset.m;document.querySelectorAll("#e-mode button").forEach(x=>x.setAttribute("aria-pressed",String(x===b)))};
function openEditor(t,copy,day){
  editing=t&&!copy?t:null;
  const x=t||{name:"",due:day||(V.view==="cal"&&V.calSel)||V.day||todayS(),time:"",repeat:{n:1,unit:"none"},price:null,cur:"",mode:"",cat:"",remind:-1,url:"",notes:""};
  $("dlgt").textContent=editing?tr("Edit Task"):copy===true?tr("Copy of Task"):tr("Add Task");
  $("e-name").value=x.name;$("e-due").value=x.due;$("e-time").value=x.time||"";
  const xr=/** @type {any} */ (x.repeat),plain=!xr.wd&&!xr.on;
  const key=xr.unit==="none"?"none":xr.unit==="week"&&xr.n===1&&(xr.wd||[]).join()==="1,2,3,4,5"&&!xr.on?"wkday":xr.unit==="month"&&xr.n===1&&xr.on==="last"?"mlast":plain?xr.unit+":"+xr.n:"custom";
  $("e-rep").value=REP_PRESETS.includes(key)?key:"custom";$("e-n").value=xr.n||1;$("e-unit").value=xr.unit==="none"?"month":xr.unit;
  document.querySelectorAll("#e-wd input").forEach(i=>{/** @type {HTMLInputElement} */ (i).checked=Array.isArray(xr.wd)&&xr.wd.includes(+(/** @type {HTMLInputElement} */ (i)).value)});
  $("e-on").value=xr.on==="last"?"last":xr.on==="nth"?(xr.nth===-1?"nthl":"nth"):"day";
  $("e-price").value=x.price??"";
  $("e-cur").innerHTML='<option value="">'+esc(tr("Default ({name})",{name:SET.currency||tr("None")}))+'</option>'+CURS.map(c=>'<option value="'+c[0]+'">'+c[0]+'</option>').join("");
  $("e-cur").value=x.cur&&CURS.some(c=>c[0]===x.cur)?x.cur:"";
  eMode=x.mode||"";document.querySelectorAll("#e-mode button").forEach((/** @type {any} */ b)=>b.setAttribute("aria-pressed",String(b.dataset.m===eMode)));
  $("e-cat").value=x.cat;
  $("e-remind").value=String([-1,0,1,3,7,14,30,60].includes(x.remind)?x.remind:-1);
  $("e-url").value=x.url;$("e-notes").value=x.notes;$("e-err").textContent="";
  $("e-del").hidden=!editing;
  previewNext();$("dlg").showModal();$("e-name").focus();
}
/* Add Task and More Options: words already typed in the add box fill the form (the box is emptied once the task is saved) */
function newTask(){
  const s=$("qadd").value.trim();if(!s)return openEditor();
  openEditor({mode:"",cat:V.cat&&V.cat!==NOCAT?V.cat:"",remind:-1,url:"",notes:"",...parseQuick(s,quickDay())},"typed");
}
$("form").onsubmit=e=>{
  e.preventDefault();
  const name=$("e-name").value.trim(),due=$("e-due").value,url=$("e-url").value.trim();
  if(!name){$("e-err").textContent=tr("Give the task a name.");$("e-name").focus();return}
  if(!/^\d{4}-\d{2}-\d{2}$/.test(due)){$("e-err").textContent=tr("Pick a due date.");$("e-due").focus();return}
  if(url&&!/^https?:\/\/\S+$/i.test(url)){$("e-err").textContent=tr("The website must start with https:// or http://");$("e-url").focus();return}
  const pr=$("e-price").value.trim();
  if(pr!==""&&!(+pr>=0)){$("e-err").textContent=tr("The price must be a number, 0 or more.");$("e-price").focus();return}
  const data={name,due,time:$("e-time").value,repeat:repFromForm(),price:pr===""?null:Math.round(+pr*100)/100,cur:$("e-cur").value,mode:eMode,cat:$("e-cat").value.trim(),
    remind:+$("e-remind").value,url,notes:$("e-notes").value.trim(),updated:now()};
  if(editing){
    if(data.due!==editing.due)data.day=+due.slice(8,10);
    Object.assign(editing,data);if(!T.includes(editing))T.push(editing);$("dlg").close();   // (deleted elsewhere while it was open: saving keeps it)
    snack(tr('"{name}" Saved.',{name}));
  }else{
    const t={id:uid(),...data,day:+due.slice(8,10),pay:"",auto:false,status:"active",created:now(),doneAt:0,history:[]};
    T.push(t);$("dlg").close();$("qadd").value="";
    snack(rowsNow().some(r=>r.t===t)?tr('"{name}" Added.',{name}):tr('"{name}" Added, but Hidden by Your Filters.',{name}));
  }
  touch();
};
$("e-att").onclick=async()=>{try{const f=await HubSite.pickFile();if(f){$("e-url").value=f.link;HUB.toast(tr("Linked to {name}. Save the task to keep it.",{name:f.name}))}}catch(e){HUB.toast(e&&e.message?e.message:"Could not open your files.",true)}};
$("e-del").onclick=()=>{
  const t=editing;$("dlg").close();act.del(t);
};
document.querySelectorAll("#dlg,#sdlg,#ydlg").forEach((/** @type {any} */ d)=>d.addEventListener("click",e=>{if(/** @type {any} */ (e.target).closest("[data-close]")||e.target===d)d.close()}));

/* a link from the site search or Telegram: #task=<id> opens that task */
function fromHash(){
  if(location.hash==="#calendars"&&loaded){history.replaceState(null,"",location.pathname+location.search);if(V.view!=="cal"){V.view="cal";drawFilters();render()}openCals("in");return}
  const m=/#task=([a-z0-9]+)/.exec(location.hash);if(!m||!loaded)return;
  const t=find(m[1]);history.replaceState(null,"",location.pathname+location.search);
  if(!t){snack(tr("That task no longer exists."));return}
  clearFilters();V.view="list";drawFilters();render();
  const row=document.querySelector('.row[data-id="'+t.id+'"]');
  if(row){row.scrollIntoView({block:"center",behavior:"smooth"});row.classList.add("flash");setTimeout(()=>row.classList.remove("flash"),3400)}
  openCard(t);
}
window.addEventListener("hashchange",fromHash);
if(location.hash==="#new")setTimeout(()=>loaded&&openEditor(),400);

/* ---------- page settings ---------- */
$("psets").onclick=()=>{
  $("s-cur").innerHTML=CURS.map(c=>'<option value="'+c[0]+'"'+(SET.currency===c[0]?" selected":"")+'>'+c[1]+'</option>').join("")+'<option value=""'+(SET.currency===""?" selected":"")+'>'+tr("No Currency Sign")+'</option>';
  $("s-soon").value=String([0,1,3,7,14,30].includes(SET.soon)?SET.soon:7);
  ["start","range","sort","cal","week","dates"].forEach(k=>$("s-"+k).value=SET[k]||SET_DEF[k]);
  $("s-stats").checked=SET.stats!==false;
  $("s-title").value=SET.title||"";
  $("sdlg").showModal();
};
$("s-calopen").onclick=()=>{$("sdlg").close();openCals("in")};
$("sform").onsubmit=e=>{e.preventDefault();SET={...SET,currency:$("s-cur").value,soon:+$("s-soon").value,start:$("s-start").value,range:$("s-range").value,sort:$("s-sort").value,cal:$("s-cal").value,
  week:$("s-week").value,dates:$("s-dates").value,stats:$("s-stats").checked,title:$("s-title").value.trim().slice(0,60)};applyLook();render();for(const k in NF)delete NF[k];$("sdlg").close();touch();snack(tr("Settings Saved."))};

/* ---------- exports ---------- */
function download(name,type,text){
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
}
$("xcsv").onclick=()=>{
  const q=v=>{v=String(v??"");return /[",\n;]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};
  const head=["Name","Due Date","Time","Repeats","Price","Currency","Category","Online or Offline","Status","Website","Notes"].map(x=>tr(x));
  const lines=(V.view==="done"?[]:rowsNow()).map(r=>{const t=r.t;return[t.name,r.d,t.time,repLabel(t.repeat),t.price??"",curOf(t),t.cat,modeName(t.mode),tr(ST_NAME[r.st]),t.url,t.notes]});
  if(V.view==="done"){head.splice(0,head.length,...["Completed On","Name","Due Date","Done or Skipped","Price","Currency","Category","Online or Offline"].map(x=>tr(x)));
    LOG.slice().sort((a,b)=>b.t-a.t).forEach(e=>lines.push([tsDay(e.t),e.name,e.d,e.k==="skip"?tr("Skipped"):tr("Done"),e.p??"",e.cur||SET.currency,e.cat,modeName(e.mode)]))}
  download("tasks-"+(V.view==="done"?"completed-":"")+todayS()+".csv","text/csv;charset=utf-8","\uFEFF"+[head,...lines].map(l=>l.map(q).join(",")).join("\r\n"));
  snack(tr("Exported {n} Row.|Exported {n} Rows.",{n:lines.length}));
};
$("xics").onclick=async()=>{   // made by the server, with the same rules as the calendar link
  const n=T.filter(t=>t.status==="active").length;if(!n){snack(tr("No Active Tasks to Export."));return}
  try{const r=await HF("api.php?action=ics",{cache:"no-store"}),x=await r.text();if(!x.startsWith("BEGIN:VCALENDAR"))throw 0;download("tasks-"+todayS()+".ics","text/calendar;charset=utf-8",x)}
  catch{snack(tr("Can't reach the server."));return}
  snack(tr("Calendar File With {n} Task. Open it on your phone or computer to add the reminders.|Calendar File With {n} Tasks. Open it on your phone or computer to add the reminders.",{n}));
};
$("xprint").onclick=()=>{if(V.view==="an")setView("view","list");setTimeout(()=>window.print(),100)};
$("add").onclick=$("addh").onclick=newTask;

/* keyboard: N adds a task, F searches the tasks, C switches between List and Calendar */
document.addEventListener("keydown",e=>{
  const k=e.key.toLowerCase();
  if(!["n","f","c"].includes(k)||e.ctrlKey||e.metaKey||e.altKey||document.querySelector("dialog[open]"))return;
  const t=/** @type {any} */ (e.target);if(t.closest&&t.closest("input,textarea,select,[contenteditable]"))return;
  e.preventDefault();
  if(k==="n")openEditor();
  else if(k==="f"){findBox(true);$("q").focus();$("q").select()}
  else if(V.view==="list"||V.view==="cal")setView("view",V.view==="cal"?"list":"cal");
});
/* minute by minute: when a task's status changes (a time passes, a new day starts), the page redraws */
const stateSig=()=>todayS()+"|"+T.map(t=>stateOf(t)).join("");
let lastSig="";
setInterval(()=>{if(!loaded)return;const s=stateSig();if(s!==lastSig){const first=!lastSig;lastSig=s;if(!first&&!document.querySelector("dialog[open]")&&!popEl)render()}},30000);
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&!document.querySelector("dialog[open]")){render();refresh()}});

load();subsLoad();   // (1.72.0) the events of the other calendars
