/*! Homebase Hub - https://github.com/Jackpison/Homebase-Hub
 * Copyright (C) 2026 Jackpison
 * SPDX-License-Identifier: GPL-3.0-only
 * This program is free software: you can redistribute it and/or modify it under the terms of the GNU General Public License
 * as published by the Free Software Foundation, version 3 of the License. It is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.
 * See the GNU General Public License (the LICENSE file) for more details.
 */
// @ts-check
const tr=HUB.tr,trm=HUB.trm;HUB.trDom(document);   // (1.90.0) the site's language
const SEED=[]; // no built-in cards: data only comes from the server after login

let sort=/** @type {{k: string | null, d: number}} */ ({k:null,d:1}),B={},D=[],P=[],NOTES="",active="All",editing=/** @type {any} */ (null),server=false,pt,pending=null;
/** @type {(id: string) => any} */   // (any: the page knows which element each id is)
const $=id=>document.getElementById(id);
const dlg=$("dlg"),hdlg=$("hdlg"),idlg=$("idlg");
/* (1.89.16) one currency for the page (Cards Settings). Cards saved before this choice are in rupees; an empty page starts with the currency of
   this browser's country. One number formatter, not a new one for every amount (1.64.11). */
let CUR="INR",NF=/** @type {Intl.NumberFormat | null} */ (null),SYM="₹";
const homeCur=()=>{const r=(/-([A-Z]{2})\b/.exec(navigator.language||"")||[])[1]||"";
  return/^(AT|BE|CY|DE|EE|ES|FI|FR|GR|HR|IE|IT|LT|LU|LV|MT|NL|PT|SI|SK)$/.test(r)?"EUR":r&&(HUB.currencies().find(c=>c[0].startsWith(r))||[])[0]||"USD"};   // a currency's code starts with its country's
function setCur(c){
  CUR=/^[A-Z]{3}$/.test(c||"")?c:"USD";
  try{NF=new Intl.NumberFormat(CUR==="INR"?"en-IN":"en-US",{style:"currency",currency:CUR,maximumFractionDigits:0})}catch(e){CUR="USD";NF=new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:0})}
  SYM=(NF.formatToParts(1).find(p=>p.type==="currency")||{value:CUR}).value;
  document.querySelectorAll(".cur").forEach(e=>{e.textContent="("+SYM+")"});
}
const money=n=>{if(!NF)setCur(CUR);return /** @type {Intl.NumberFormat} */ (NF).format(Number(n))};
const esc=HUB.esc;   // the shell's HTML escaper (shell.js, loaded first)
const normExp=v=>{v=String(v||"").trim();if(!v)return"";const m=/^(\d{1,2})\s*[\/\-.]\s*(\d{4})$/.exec(v)||/^(\d{2})(\d{4})$/.exec(v);if(!m||+m[1]<1||+m[1]>12)return null;return String(+m[1]).padStart(2,"0")+"/"+m[2]};
const expKey=e=>{const m=/^(\d{2})\/(\d{4})$/.exec(e||"");return m?+m[2]*100+ +m[1]:null};
const feeTxt=c=>c.fee===0?tr("Free"):c.fee?tr("{sum}/yr",{sum:money(c.fee)}):"—";
const num=v=>{const n=parseInt(String(v).replace(/[^0-9]/g,""),10);return isNaN(n)?null:n};
const snap=()=>({cards:D,people:P,notes:NOTES,banks:B,settings:{...ST,currency:CUR}});
const setStatus=t=>HUB.savedLine($("sync"),t);

function apply(s){
  D=s.cards.map((c,i)=>({remark:"",kind:"Credit",expiry:"",id:i,...c,type:c.type==="FD-Backed"?"FD":c.type}));
  P=Array.isArray(s.people)?[...s.people]:[...new Set(D.map(c=>c.owner))];
  NOTES=typeof s.notes==="string"?s.notes:"";
  B=s.banks&&typeof s.banks==="object"&&!Array.isArray(s.banks)?{...s.banks}:{};
  ST=s.settings&&typeof s.settings==="object"&&!Array.isArray(s.settings)?{...s.settings}:{};
  setCur(ST.currency||(D.length?"INR":homeCur()));
  applySettings();
  $("oldnote").hidden=!NOTES.trim();
}
const HF=HUB.fetch;   // the site's fetch: longer timeout and a quiet retry on slow hosts
/* (1.90.0) One save after the other, each saying which version of the cards it started from (REV): changed elsewhere meanwhile, the server refuses it (409). */
let REV="",line=Promise.resolve();
function api(body){
  const p=line.then(async()=>{
    const r=await HF("api.php",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...body,rev:REV})});
    if(r.ok){const j=await r.clone().json().catch(()=>({}));if(typeof j.rev==="string")REV=j.rev}
    return r;
  });
  line=p.then(()=>{},()=>{});return p;
}
function changedElsewhere(){
  dropPlain();if(HUB.snap)HUB.snap.put("cards",null);
  HUB.toast("Cards were changed in another window. Showing the latest version; make your change again.",true);return load();
}
// (1.86.20) a save the server refused says why (the shell's one message for every page)
const failErr=async r=>{const j=await r.json().catch(()=>({}));return{why:window.HUB&&HUB.failWhy?HUB.failWhy(r.status,j.error):"The server answered "+r.status+"."}};
const whyOr=(e,tail)=>trm(e&&e.why||"Couldn't reach the server.")+" "+trm(tail);
const savedMsg=()=>"Saved to your server";
/* 1.61.0: when encryption is on, the cards are locked in this browser with the site key (HubSite, shell.js) before they are sent, and no plain copy
   is kept in this browser. ENC says whether Cards is locked; the server then holds only {enc, kid, title}. */
let ENC=false,lastN=0;
const dropPlain=()=>{try{localStorage.removeItem("family4");localStorage.removeItem("cards3");localStorage.removeItem("notes4")}catch(e){}};
async function sendLocked(extra){
  const enc=await HubSite.sealJson(snap());
  const fewer=D.length<lastN;lastN=D.length;
  return api({enc,kid:HubSite.kid(),title:ST.title||"",fewer,...extra});
}
function persist(){
  if(ENC){
    dropPlain();
    setStatus("Saving…");clearTimeout(pt);
    pt=setTimeout(async()=>{
      try{
        const r=await sendLocked();
        if(r.status===403){setStatus("You were logged out. Log in again to save your change.");if(window.HUB)HUB.login("You were logged out. Log in to save your change.").then(()=>persist(),()=>{});return}
        if(r.status===409){await changedElsewhere();return}
        if(!r.ok)throw await failErr(r);
        setStatus("Saved to your server, locked");
      }catch(e){setStatus(e&&e.code==="cancel"?"Not saved: unlock Cards to save your change.":whyOr(e,"Your change is not saved yet."))}
    },300);
    return;
  }
  try{localStorage.setItem("family4",JSON.stringify(snap()))}catch(e){}
  if(!server){setStatus("Saved in this browser only");return}
  setStatus("Saving…");clearTimeout(pt);
  pt=setTimeout(async()=>{
    try{
      const r=await api(snap());
      if(r.status===403){setStatus("You were logged out. Log in again; this change is kept on this device.");if(window.HUB)HUB.login("You were logged out. Log in to save your change.").then(()=>persist(),()=>{});return}
      if(r.status===409){await changedElsewhere();return}
      if(!r.ok)throw await failErr(r);
      setStatus(savedMsg());
    }catch(e){setStatus(whyOr(e,"Kept in this browser."))}
  },300);
}
document.addEventListener("hub:retry",()=>persist());   // (1.89.15) a save the host's firewall blocked, sent again when you come back (00-head.js)
// Visitors (and logged-out browsers) see only this. The server sends no card data until you log in.
function privateScreen(j){
  try{localStorage.removeItem("family4");localStorage.removeItem("cards3");localStorage.removeItem("notes4")}catch(e){}
  const t=(j&&j.settings&&j.settings.title)||document.title||"Cards";
  HUB.privateScreen(t,"Log in to see your cards.");
}
async function load(){
  let local={cards:SEED,people:[...new Set(SEED.map(c=>c.owner))],notes:""};
  try{
    const s=JSON.parse(localStorage.getItem("family4")||"null");
    if(s&&Array.isArray(s.cards))local=s;
    else{const o=JSON.parse(localStorage.getItem("cards3")||"null");
      if(Array.isArray(o)&&o.length)local={cards:o,people:[...new Set(o.map(c=>c.owner))],notes:""}}
    if(!local.notes){local.notes=localStorage.getItem("notes4")||""}
  }catch(e){}
  // (1.72.0) instant: this tab's last copy (only cards that are not locked; locked cards always open from the server)
  const HB=window.HUB,sn=HB&&HB.snap?HB.snap.get("cards"):null;
  if(sn&&Array.isArray(sn.cards)&&Array.isArray(sn.people)){apply(sn);HB.snap.stale(true);render()}
  try{
    const ctl=new AbortController(),to=setTimeout(()=>ctl.abort(),15000);
    const r=await HF("api.php",{cache:"no-store",signal:ctl.signal});clearTimeout(to);
    if(!r.ok)throw 0;
    const j=await r.json();
    if(!j||typeof j!=="object")throw 0;
    REV=typeof j.rev==="string"?j.rev:"";
    server=true;if(HB&&HB.snap){HB.snap.put("cards",j.auth&&Array.isArray(j.cards)&&typeof j.enc!=="string"?j:null);HB.snap.stale(false)}
    if(j.private&&!j.auth){privateScreen(j);return}     // visitors: no card data is ever sent
    if(typeof j.enc==="string"){   // locked in the browser: open it here (the passphrase is asked for once)
      ENC=true;
      try{const data=await HubSite.openJson(j.enc);apply(data);lastN=D.length;dropPlain();setStatus("Saved to your server, locked");
        // (1.72.0) the site search finds locked cards by name once opened here: bank, card, network and holder only (never numbers), in this tab only
        try{sessionStorage.setItem("hub-find-cards",JSON.stringify(D.map(c=>({bank:c.bank||"",name:c.name||"",owner:c.owner||"",net:c.network||""}))))}catch(x){}}
      catch(e){lockedScreen(e);return}
    }
    else if(ENC=false,Array.isArray(j.cards)&&Array.isArray(j.people)){apply(j);setStatus(savedMsg());offerLock()}
    else{apply({cards:[],people:[],notes:""});setStatus(savedMsg());offerLock()}
  }catch(e){
    // offline: only this device's own copy, which exists only while you're logged in here
    server=false;if(HB&&HB.snap)HB.snap.stale(false);
    if(local.cards.length){apply(local);setStatus("Offline: showing this device's copy")}else{privateScreen({});return}
  }
  render();if(server)takeImport();
}
/* (1.72.0) the Import Center hands over cards from a spreadsheet: a card already here (same bank, name and holder) is left out; saved the
   usual way (so locked Cards stay locked), with Undo */
function takeImport(){
  const p=window.HUB&&HUB.importTake?HUB.importTake("cards"):null;if(!p||!Array.isArray(p.items))return;
  const have=new Set(D.map(c=>[c.bank,c.name,c.owner].join("|").toLowerCase())),ids=[],newP=[];let dup=0,next=Math.max(-1,...D.map(c=>c.id))+1;
  const num=v=>v==null||v===""||!isFinite(+v)?null:+v;
  for(const x of p.items){
    const owner=String(x.owner||"").trim().slice(0,40)||P[0]||"Me",k=[x.bank,x.name,owner].join("|").toLowerCase();
    if(have.has(k)){dup++;continue}have.add(k);
    if(!P.includes(owner)){P.push(owner);newP.push(owner)}
    D.push({id:next,owner,bank:String(x.bank||"").slice(0,60),name:String(x.name||"").slice(0,60),network:String(x.network||"").slice(0,40),variant:String(x.variant||"").slice(0,40),
      type:x.type==="Paid"?"Paid":"LTF",kind:x.kind==="Debit"?"Debit":"Credit",expiry:normExp(String(x.expiry||""))||"",limit:num(x.limit),fee:num(x.fee)||0,remark:String(x.remark||"").slice(0,200),url:""});
    ids.push(next++);
  }
  if(ids.length){persist();render()}
  const msg=ids.length?"Added "+ids.length+(ids.length===1?" card from ":" cards from ")+(p.src||"a file")+"."+(dup?" Already here: "+dup+".":""):dup?"Nothing new to add. Already here: "+dup+".":"Nothing new to add.";
  if(ids.length&&window.HUB&&HUB.undo)HUB.undo(msg,()=>{D=D.filter(c=>!ids.includes(c.id));P=P.filter(x=>!newP.includes(x)||D.some(c=>c.owner===x));persist();render()});else if(window.HUB)HUB.toast(msg);
}

/* Cards that are locked but not opened yet (the passphrase was not given), or locked with a passphrase that is not set up here */
function lockedScreen(e){
  const code=e&&e.code,msg=code==="nopass"?"Cards are locked with your encryption passphrase, which is not set on this site now. Set it in Settings, Security, Encryption.":
    code==="wrongkey"?"Your key does not open these cards. If you restored a backup from another site, use the passphrase of that site.":
    code==="insecure"?"Locked cards need a secure (https) connection to open.":"Type your encryption passphrase to open your cards. They are locked in this browser, so the server only holds scrambled data.";
  $("list").innerHTML='<div class="lockedbox"><h2>'+esc(tr("Your cards are locked"))+'</h2><p></p><button type="button" class="pri" id="unlockBtn">'+esc(tr("Unlock"))+'</button></div>';
  $("list").querySelector("p").textContent=tr(msg);
  setStatus("Locked");
  $("unlockBtn").onclick=()=>{if(code==="nopass"&&window.HUB)HUB.settings("security/encryption");else location.reload()};
}
/* Encryption is on but these cards are still plain: say so, and lock them with one press (earlier readable copies are deleted) */
async function offerLock(){
  try{
    const st=await HubSite.status();
    if(!st.pp)return;
    if(!D.length&&!P.length&&!NOTES.trim()){ENC=true;lastN=0;return}   // a new, empty Cards is locked from its first save
    $("lockbar").hidden=false;
  }catch(e){}
}
async function lockNow(){
  const b=$("lockBtn");b.disabled=true;
  try{
    await HubSite.key();
    ENC=true;lastN=D.length;dropPlain();
    const r=await sendLocked({purgePlain:true});
    if(!r.ok)throw 0;
    $("lockbar").hidden=true;setStatus("Saved to your server, locked");
    if(window.HUB)HUB.toast("Cards are locked. Readable earlier copies were deleted.");
  }catch(e){ENC=false;if(!e||e.code!=="cancel"){if(window.HUB)HUB.toast("Could not lock Cards. Nothing was changed.",true)}}
  b.disabled=false;
}

/* official links: bank website and the card's own page on the bank site */
const nk=t=>String(t||"").toLowerCase().replace(/[^a-z0-9]/g,"");
const BANK_URL={
  icici:"https://www.icici.bank.in/",idfcfirst:"https://www.idfcfirst.bank.in/",kotak:"https://www.kotak.bank.in/",
  sbm:"https://www.sbm.bank.in/",supermoney:"https://super.money/",axis:"https://www.axis.bank.in/",
  hdfc:"https://www.hdfc.bank.in/",bob:"https://www.bankofbaroda.in/",bankofbaroda:"https://www.bankofbaroda.in/",
  hsbc:"https://www.hsbc.co.in/",indusind:"https://www.indusind.bank.in/"
};
const CARD_URL={
  "icici|platinum":"https://www.icici.bank.in/personal-banking/cards/credit-card/credit-card-against-fixed-deposit",
  "icici|amazonpay":"https://www.icici.bank.in/personal-banking/cards/amazon-pay",
  "icici|sapphiro":"https://www.icici.bank.in/personal-banking/cards/credit-card/sapphiro-card",
  "icici|rubyx":"https://www.icici.bank.in/personal-banking/cards/credit-card/rubyx-card",
  "idfcfirst|earn":"https://www.idfcfirst.bank.in/credit-card/secured-rupay-credit-card",
  "idfcfirst|wealth":"https://www.idfcfirst.bank.in/credit-card/wealth",
  "kotak|dreamdifferent":"https://www.kotak.bank.in/en/personal-banking/cards/credit-cards/811-dream-different-credit-card.html",
  "sbm|zet":"https://www.sbm.bank.in/personal-banking/cards/secured-credit-card",
  "supermoney|supermoney":"https://super.money/",
  "axis|myzone":"https://www.axis.bank.in/cards/credit-card/axis-bank-my-zone-credit-card",
  "axis|neo":"https://www.axis.bank.in/cards/credit-card/axis-bank-neo-credit-card",
  "axis|flipkart":"https://www.axis.bank.in/cards/credit-card/flipkart-axisbank-credit-card",
  "axis|select":"https://www.axis.bank.in/cards/credit-card/axis-bank-select-credit-card",
  "hdfc|dinersclubprivilege":"https://www.hdfc.bank.in/credit-cards/diners-privilege-credit-card",
  "bob|eterna":"https://www.bankofbaroda.in/personal-banking/digital-products/cards/eterna",
  "hsbc|platinum":"https://www.hsbc.co.in/credit-cards/products/visa-platinum",
  "hsbc|live":"https://www.hsbc.co.in/credit-cards/products/live-plus",
  "indusind|tiger":"https://www.indusind.bank.in/in/en/personal/cards/credit-card/tiger-credit-card.html"
};
const safeUrl=u=>{try{const x=new URL(String(u).trim());return(x.protocol==="https:"||x.protocol==="http:")?x.href:""}catch(e){return""}};
const bankUrl=c=>safeUrl(B[nk(c.bank)]||"")||BANK_URL[nk(c.bank)]||"";
const cardUrl=c=>safeUrl(c.url||"")||CARD_URL[nk(c.bank)+"|"+nk(c.name)]||"";
const linkTo=(u,t)=>u?`<a class="lk" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(t)}</a>`:esc(t);
let F={q:"",bank:"",net:"",kind:""};
const hasF=()=>!!(F.q.trim()||F.bank||F.net||F.kind||active!=="All");
function fillSel(id,key,any,vals){
  if(F[key]&&!vals.includes(F[key]))F[key]="";
  const el=$(id);
  el.innerHTML=`<option value="">${esc(tr(any))}</option>`+vals.map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join("");
  el.value=F[key];
}
function view(){
  const q=F.q.trim().toLowerCase();
  const l=(active==="All"?D:D.filter(c=>c.owner===active)).filter(c=>
    (!F.bank||c.bank===F.bank)&&(!F.net||c.network===F.net)&&(!F.kind||(c.kind||"Credit")===F.kind)&&
    (!q||[c.bank,c.name,c.owner,c.network,c.variant,c.type,c.kind,tr(c.kind),c.remark].join(" ").toLowerCase().includes(q)));
  return sorted(l);
}
const COLDEF=[
 {k:"bank",l:"Bank",w:"1fr"},{k:"name",l:"Card",w:"1.3fr"},{k:"network",l:"Network",w:".8fr"},{k:"variant",l:"Variant",w:".8fr"},
 {k:"limit",l:"Limit",w:".8fr"},{k:"owner",l:"Holder",w:".8fr"},{k:"kind",l:"Type",w:".7fr"},{k:"type",l:"Base",w:".7fr"},
 {k:"fee",l:"Charges",w:".8fr"},{k:"expiry",l:"Expiry",w:".8fr"},{k:"remark",l:"Remark",w:"1fr",ns:true}];
COLDEF.forEach(c=>{c.l=tr(c.l)});
const COLS=COLDEF.filter(c=>!c.ns).map(c=>[c.k,c.l]);
const DEFAULT_ORDER=COLDEF.map(c=>c.k);
let ST={};
const colOrder=()=>{const o=(Array.isArray(ST.order)?ST.order:[]).filter(k=>DEFAULT_ORDER.includes(k));DEFAULT_ORDER.forEach(k=>{if(!o.includes(k))o.push(k)});return[...new Set(o)]};
const defOf=k=>/** @type {any} */ (COLDEF.find(c=>c.k===k));   // k comes from colOrder(), which keeps only columns there are
const NETH={visa:215,rupay:28,mastercard:2,amex:165,dinersclub:270};
const PALH=[45,150,195,85,265,30];
const HOLDERH={eti:330};
const hh=t=>{let h=0;for(const ch of String(t))h=(h*31+ch.charCodeAt(0))>>>0;return PALH[h%PALH.length]};
const hsl=h=>`hsl(${h} 82% var(--tl))`;
const netColor=n=>hsl(NETH[nk(n)]??hh(n||""));
const holderColor=o=>hsl(HOLDERH[nk(o)]??hh(o));
const favEl=$("fav"),touchEl=$("touch"),DEF_FAV=favEl.href,DEF_TOUCH=touchEl.href,DEF_TITLE=tr("Cards");
const pageTitle=()=>ST.title||DEF_TITLE;
function applySettings(){const t=pageTitle();document.title=t;$("ptitle").textContent=t;favEl.href=DEF_FAV;touchEl.href=DEF_TOUCH}
const SORTER=new Intl.Collator(undefined,{sensitivity:"base",numeric:true});   // (1.64.11) made once: localeCompare with options built a new one for every comparison
function sorted(list){
  if(!sort.k)return list;
  const k=sort.k,d=sort.d;
  return [...list].sort((a,b)=>{
    const gv=c=>k==="expiry"?expKey(c.expiry):c[k];const x=gv(a),y=gv(b),nx=x==null||x==="",ny=y==null||y==="";
    if(nx&&ny)return 0;if(nx)return 1;if(ny)return -1;
    const r=typeof x==="number"&&typeof y==="number"?x-y:SORTER.compare(String(x),String(y));
    return r*d;
  });
}
try{const t=JSON.parse(localStorage.getItem("sort4")||"null");if(t&&COLS.some(c=>c[0]===t.k)&&(t.d===1||t.d===-1))sort={k:t.k,d:t.d}}catch(e){}
const saveSort=()=>{try{localStorage.setItem("sort4",JSON.stringify(sort))}catch(e){}};
(function(){
  let o=`<option value="">${esc(tr("Your Order"))}</option>`;
  COLS.forEach(([k,l])=>{o+=`<option value="${k}:1">${esc(tr("{name}, A to Z / low to high",{name:l}))}</option><option value="${k}:-1">${esc(tr("{name}, Z to A / high to low",{name:l}))}</option>`});
  $("sortSel").innerHTML=o;
  $("sortSel").onchange=e=>{const v=e.target.value;if(!v)sort={k:null,d:1};else{const[a,b]=v.split(":");sort={k:a,d:+b}}saveSort();render()};
})();
/* expiry: "soon" is within SOON_MONTHS months (this month included); before this month it has expired */
const SOON_MONTHS=3;
const expState=c=>{const k=expKey(c.expiry);if(k==null)return"";const d=new Date(),left=(Math.floor(k/100)*12+k%100)-(d.getFullYear()*12+d.getMonth()+1);return left<0?"past":left<SOON_MONTHS?"soon":""};
/* Table (the default), By Holder (one section per person) or Wallet (each card drawn like a real one); which sections are folded. Both are this browser's choice. */
let VIEW="list",FOLD=[];
try{const v=localStorage.getItem("cards-view");VIEW=v==="holder"||v==="wallet"?v:"list";const f=JSON.parse(localStorage.getItem("cards-fold")||"[]");if(Array.isArray(f))FOLD=f.filter(x=>typeof x==="string")}catch(e){}
const grouped=()=>VIEW==="holder"&&P.length>1&&active==="All";
const totals=l=>({n:l.length,debit:l.filter(c=>c.kind==="Debit").length,limit:l.reduce((s,c)=>s+(c.limit||0),0),fee:l.reduce((s,c)=>s+(c.fee||0),0),
  soon:l.filter(c=>expState(c)==="soon").length,past:l.filter(c=>expState(c)==="past").length});
const dot=o=>`<i class="dot" style="background:${holderColor(o)}" aria-hidden="true"></i>`;
const feeCell=c=>c.fee?`<span class="warn">${esc(feeTxt(c))}</span>`:feeTxt(c);
const expCell=c=>{const st=expState(c);return !c.expiry?"—":st==="past"?`<span class="bad" title="${esc(tr("Expired"))}">${esc(tr("{date}, expired",{date:c.expiry}))}</span>`:st==="soon"?`<span class="warn" title="${esc(tr("Expires Soon"))}">${esc(c.expiry)}</span>`:esc(c.expiry)};
const pills=c=>{const net=[c.network,c.variant].filter(Boolean).join(" ");
  return (net?`<span class="net"${c.network?` style="color:${netColor(c.network)}"`:""}>${esc(net)}</span>`:"")+(c.type&&c.type!=="NA"?`<span class="pill">${esc(tr(c.type))}</span>`:"")+((c.kind||"Credit")==="Debit"?`<span class="pill">${esc(tr("Debit"))}</span>`:"")};
/* each bank has its own colour, on the small card in a row and on the Wallet cards (dark enough for white words) */
const FACES=["#2563eb","#0b7d5e","#7c3aed","#c2410c","#0e7490","#a21caf","#4f46e5","#be123c","#4d7c0f","#334155"];
let FACE=new Map();
const face=c=>FACE.get(nk(c.bank))||FACES[0];
const HEADS=[["name","Card"],["owner","Holder"],["limit","Limit","num"],["fee","Charges","num"],["expiry","Expiry"],["","Network"]].map(h=>[h[0],tr(h[1]),h[2]]);
const noLimit=c=>(c.kind||"Credit")==="Debit"?esc(tr("Debit")):"—";
function rowHtml(c){
  const rem=c.remark?`<span class="rm"> · ${esc(c.remark)}</span>`:"",fee=feeCell(c),exp=expCell(c);
  return `<div class="row item" data-id="${esc(c.id)}">
    <span class="pic" style="--b:${face(c)}" aria-hidden="true"></span>
    <div class="cn"><b>${linkTo(cardUrl(c),c.name)}</b><small>${linkTo(bankUrl(c),c.bank)}<span class="ho"> · ${dot(c.owner)}${esc(c.owner)}</span>${rem}</small></div>
    <div class="co">${dot(c.owner)}${esc(c.owner)}</div>
    <div class="num cl">${c.limit?money(c.limit):`<span class="wide">—</span><span class="slim">${noLimit(c)}</span>`}</div>
    <div class="num cf">${fee}</div>
    <div class="ce">${exp}</div>
    <div class="cd">${pills(c)}</div>
    <div class="ph2">${fee} · ${exp}</div>
    <div class="ced"><button type="button" class="rowedit" data-id="${esc(c.id)}" aria-label="${esc(tr("Open {name}",{name:c.bank+" "+c.name}))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button></div>
  </div>`;
}
function walletHtml(c){
  const st=expState(c),part=(l,v)=>`<span><small>${esc(tr(l))}</small>${v}</span>`;
  return `<button type="button" class="wcard item" data-id="${esc(c.id)}" style="--b:${face(c)}">
    <span class="wt"><span>${esc(c.bank)}</span><span>${esc([c.network,c.variant].filter(Boolean).join(" "))}</span></span>
    <span class="wc"><i aria-hidden="true"></i>${c.type&&c.type!=="NA"?`<em>${esc(tr(c.type))}</em>`:""}${(c.kind||"Credit")==="Debit"?`<em>${esc(tr("Debit"))}</em>`:""}</span>
    <span class="wn">${esc(c.name)}</span>
    <span class="wf">${part("Limit",c.limit?money(c.limit):"—")}${part("Charges",esc(feeTxt(c)))}${part(st==="past"?"Expired":st==="soon"?"Expires Soon":"Expires",esc(c.expiry)||"—")}${part("Holder",esc(c.owner))}</span>
  </button>`;
}
/* the four facts above the cards */
const FACTS={cards:["#8b5cf6","M3 6h18v12H3zM3 10h18M7 15h3"],limit:["#0ea5e9","M3 7h16a2 2 0 0 1 2 2v10H5a2 2 0 0 1-2-2zM3 7l12-4v4M16 13h2"],
  fee:["#22b573","M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9 8h6M9 11h6M9 8c4 0 4 6 0 6l5 4"],exp:["#f59e0b","M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2"]};
function factsHtml(list){
  const t=totals(list),withFee=list.filter(c=>c.fee).length,near=list.filter(c=>expState(c)===(t.past?"past":"soon")).sort((a,b)=>Number(expKey(a.expiry))-Number(expKey(b.expiry)));
  const one=(k,big,small)=>`<div class="stat s-${k}"><span class="ix-rt" style="--c:${k==="exp"&&t.past?"#dc2626":FACTS[k][0]}" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="${FACTS[k][1]}"/></svg></span><span class="st"><b>${big}</b><small>${small}</small></span></div>`;
  const who=near.length?esc(near.length>1?tr("{name}, {date} and {n} more",{name:near[0].name,date:near[0].expiry,n:near.length-1}):near[0].name+", "+near[0].expiry):tr("Next {n} month|Next {n} months",{n:SOON_MONTHS});
  return one("cards",tr("{n} Card|{n} Cards",{n:t.n}),tr("{a} credit, {b} debit",{a:t.n-t.debit,b:t.debit}))+one("limit",money(t.limit),tr("Total limit"))+
    one("fee",esc(tr("{sum} a Year",{sum:money(t.fee)})),withFee?tr("{a} with a fee, {b} free",{a:withFee,b:t.n-withFee}):tr("Every card is free"))+
    one("exp",t.past?tr("{n} Expired|{n} Expired",{n:t.past}):t.soon?(PHONE?tr("{n} Expiring|{n} Expiring",{n:t.soon}):tr("{n} Expiring Soon|{n} Expiring Soon",{n:t.soon})):tr("None Expiring"),who);
}
const PHONE=matchMedia("(max-width:760px)").matches;   // shorter words there
const ROW_BATCH=60;let cardJob=0,statsRolled=false;   // rows drawn per frame; a newer drawing stops an older one that is still adding rows
function render(){
  cardJob++;
  if(active!=="All"&&!P.includes(active))active="All";
  const list=view();
  const uniq=a=>[...new Set(a.filter(Boolean))].sort((x,y)=>x.localeCompare(y));
  fillSel("fbank","bank","Any Bank",uniq(D.map(c=>c.bank)));
  fillSel("fnet","net","Any Network",uniq(D.map(c=>c.network)));
  $("fkind").value=F.kind;
  if(F.bank||F.net||F.kind)$("fx").hidden=false;
  $("fmore").setAttribute("aria-expanded",String(!$("fx").hidden));
  const vw=VIEW==="holder"&&P.length<2?"list":VIEW,per=o=>D.filter(c=>c.owner===o).length;
  $("fchips").innerHTML=P.length>1?["All",...P].map(p=>`<button type="button" class="chip" data-h="${esc(p)}" aria-pressed="${active===p}">${p==="All"?esc(tr("All")):dot(p)+esc(p)}<small>${p==="All"?D.length:per(p)}</small></button>`).join(""):"";
  $("fview").querySelectorAll("[data-v]").forEach(b=>{b.setAttribute("aria-pressed",String(b.dataset.v===vw));b.hidden=b.dataset.v==="holder"&&P.length<2});
  $("fclear").hidden=!hasF();
  const nf=[F.bank,F.net,F.kind].filter(Boolean).length;
  $("fdot").textContent=nf?String(nf):"";$("fmore").setAttribute("aria-label",nf?tr("Filters, {n} on",{n:nf}):tr("Filters"));
  $("sortSel").value=sort.k?sort.k+":"+sort.d:"";
  FACE=new Map([...new Set(D.map(c=>nk(c.bank)))].map((b,k)=>[b,FACES[k%FACES.length]]));
  $("stats").innerHTML=D.length?factsHtml(list):"";
  if(!statsRolled&&D.length&&window.HUB&&HUB.countUp){statsRolled=true;HUB.countUp($("stats").querySelectorAll(".stat b"))}   // (1.65.0) the numbers roll up once, when the page opens
  const g=grouped();
  $("list").classList.toggle("grouped",g);$("list").classList.toggle("wallet",vw==="wallet"&&list.length>0);
  const head=vw==="wallet"?"":`<div class="row head"><span></span>`+HEADS.map(([k,l,c])=>`<span class="h-${k||"d"}${c?" "+c:""}">${k?`<button class="sh" data-k="${k}" data-on="${sort.k===k?1:0}" aria-label="${esc(tr("Sort by {name}",{name:l}))}">${l}${sort.k===k?(sort.d===1?" ▲":" ▼"):""}</button>`:l}</span>`).join("")+`<span></span></div>`;
  if(!list.length){$("list").innerHTML=`<div class="empty">${D.length&&hasF()?esc(tr("No cards match these filters. Press Clear to show them all.")):`<b>${esc(tr("No cards yet"))}</b><span>${esc(tr("Add the cards you carry, with their fees and dates. Never the card number, CVV or PIN."))}</span><button type="button" class="btn pri" id="firstcard">${esc(tr("Add Your First Card"))}</button>`}</div>`;{const b=$("firstcard");if(b)b.onclick=()=>guard(()=>{P.length?openCard(null):openHolders()})}return}
  if(!g){   // (1.64.11) a long list shows its first rows at once and adds the rest over the next frames
    const el=$("list"),rows=list.map(vw==="wallet"?walletHtml:rowHtml),job=cardJob;
    el.innerHTML=head+rows.slice(0,ROW_BATCH).join("");
    let i=ROW_BATCH;const step=()=>{if(job!==cardJob||i>=rows.length)return;el.insertAdjacentHTML("beforeend",rows.slice(i,i+ROW_BATCH).join(""));i+=ROW_BATCH;requestAnimationFrame(step)};
    if(i<rows.length)requestAnimationFrame(step);
    return}
  const owners=[...P,...uniq(list.map(c=>c.owner)).filter(o=>!P.includes(o))];
  $("list").innerHTML=head+owners.map(o=>{
    const l=list.filter(c=>c.owner===o);if(!l.length)return"";
    const s=totals(l),open=!FOLD.includes(o);
    return `<section class="grp"><button type="button" class="gh" data-fold="${esc(o)}" aria-expanded="${open}"><span class="gn">${dot(o)}${esc(o)}</span>`+
      `<span>${esc(tr("{n} card|{n} cards",{n:s.n}))}</span><span>${esc(tr("{sum} limit",{sum:money(s.limit)}))}</span><span>${esc(tr("{sum} a year",{sum:money(s.fee)}))}</span>`+
      (s.soon?`<span class="warn">${esc(tr("{n} expiring soon|{n} expiring soon",{n:s.soon}))}</span>`:"")+(s.past?`<span class="bad">${esc(tr("{n} expired|{n} expired",{n:s.past}))}</span>`:"")+`<i class="chev2" aria-hidden="true"></i></button>`+
      (open?l.map(rowHtml).join(""):"")+`</section>`;
  }).join("");
}

function openCard(c){
  editing=c;
  $("owner").innerHTML=P.map(p=>`<option>${esc(p)}</option>`).join("");
  const d=c||{bank:"",name:"",network:"",variant:"",kind:"Credit",type:"LTF",limit:null,fee:0,expiry:"",remark:"",owner:active!=="All"?active:P[0]};
  $("dt").textContent=c?tr("Edit {name}",{name:c.bank+" "+c.name}):tr("Add Card");
  $("saveBtn").textContent=tr(c?"Save Changes":"Add Card");
  $("bank").value=d.bank;$("name").value=d.name;$("network").value=d.network;$("variant").value=d.variant;
  $("kind").value=d.kind||"Credit";$("expiry").value=d.expiry||"";$("expiry").setCustomValidity("");$("type").value=d.type;$("limit").value=d.limit??"";$("fee").value=d.fee??"";
  $("owner").value=d.owner;$("remark").value=d.remark||"";$("url").value=d.url||"";
  $("del").hidden=!c;
  dlg.showModal();
}
/* Holders (1.53.6: adding and editing in one window). Changes are made on a copy and kept only with Save. */
let HD=[];   // [{was: old name or null for a new one, name}]
const cardsOf=n=>D.filter(c=>c.owner===n).length;
function drawHolders(){
  $("hlist").innerHTML=HD.length?HD.map((h,i)=>{const n=h.was===null?0:cardsOf(h.was);
    return `<div class="hrow"><input data-hi="${i}" value="${esc(h.name)}" maxlength="60" aria-label="${esc(tr("Holder Name"))}"><span class="hn">${esc(tr("{n} card|{n} cards",{n}))}</span>`+
      `<button type="button" class="hdel btn" data-hd="${i}"${n?` disabled title="${esc(tr("Move or delete this holder's cards first"))}"`:""} aria-label="${esc(tr("Delete {name}",{name:h.name}))}">${esc(tr("Delete"))}</button></div>`}).join("")
    :`<p class="hnone">${esc(tr("No holders yet. Add the first one below."))}</p>`;
}
function openHolders(){
  HD=P.map(p=>({was:p,name:p}));drawHolders();
  $("hname").value="";$("hmsg").textContent="";
  hdlg.showModal();
  if(!P.length)$("hname").focus();
}
function addHolderRow(){
  const n=$("hname").value.trim();if(!n)return;
  if(HD.some(h=>h.name.trim().toLowerCase()===n.toLowerCase())){$("hmsg").textContent=tr("{name} is already a holder.",{name:n});return}
  HD.push({was:null,name:n});$("hname").value="";$("hmsg").textContent="";drawHolders();$("hname").focus();
}

/* menu */
const pop=$("pop"),mb=$("menuBtn"),pop2=$("pop2"),mb2=$("menuBtn2");
const closeMenu=()=>{[[pop,mb],[pop2,mb2]].forEach(([p,b])=>{p.hidden=true;b.setAttribute("aria-expanded","false")})};
const toggleMenu=(p,b)=>{const was=p.hidden;closeMenu();p.hidden=!was;b.setAttribute("aria-expanded",String(was))};
mb.onclick=e=>{e.stopPropagation();$("mLock").hidden=!server;toggleMenu(pop,mb)};
mb2.onclick=e=>{e.stopPropagation();toggleMenu(pop2,mb2)};
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeMenu()});
const onPop=e=>{
  const a=e.target.closest("button");if(!a)return;
  closeMenu();
  const k=a.dataset.a;
  if(k==="card")guard(()=>{P.length?openCard(null):openHolders()});
  else if(k==="holders")guard(openHolders);
  else if(k==="editbank")guard(()=>openBank());
  else if(k==="reorder")guard(openOrder);
  else if(k==="title")guard(openTitle);
  else if(k==="import")$("file").click();
  else if(k==="password")HUB.settings("security");
  else if(k==="lock"){if(window.HUB)HUB.logout()}
  else if(k==="xlsx")guard(exportXlsx);
  else if(k==="pdf")guard(exportPdf);
  else if(k==="export")guard(()=>{
    const blob=new Blob([JSON.stringify({version:1,exported:new Date().toISOString(),...snap()},null,2)],{type:"application/json"});
    const l=document.createElement("a");l.href=URL.createObjectURL(blob);
    l.download="cards-backup-"+new Date().toISOString().slice(0,10)+".json";
    document.body.appendChild(l);l.click();l.remove();setTimeout(()=>URL.revokeObjectURL(l.href),1000);
  });
};
pop.addEventListener("click",onPop);pop2.addEventListener("click",onPop);

document.addEventListener("click",e=>{
  const tg=/** @type {Element} */ (e.target);
  if(!tg.closest(".menu"))closeMenu();
  const h=/** @type {HTMLElement | null} */ (tg.closest(".sh"));
  if(h){
    const k=h.dataset.k;
    if(sort.k!==k)sort={k:k||null,d:1};else if(sort.d===1)sort.d=-1;else sort={k:null,d:1};
    saveSort();render();return;
  }
  const fo=/** @type {HTMLElement | null} */ (tg.closest(".gh"));
  if(fo){const o=fo.dataset.fold;FOLD=FOLD.includes(o)?FOLD.filter(x=>x!==o):[...FOLD,o];try{localStorage.setItem("cards-fold",JSON.stringify(FOLD))}catch(x){}
    render();const nb=[.../** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll(".gh"))].find(x=>x.dataset.fold===o);if(nb)nb.focus();return}
  // a click anywhere on a card (not on its links) opens it
  const r=/** @type {HTMLElement | null} */ (tg.closest(".rowedit,.wcard")||(!tg.closest("a,button,input,select")&&tg.closest(".row.item")));
  if(r){const id=r.dataset.id,c=D.find(x=>x.id===+(id||NaN));if(c)guard(()=>openCard(c))}
});
$("cancel").onclick=()=>dlg.close();
$("attach").onclick=async()=>{try{const f=await HubSite.pickFile();if(f){$("url").value=f.link;HUB.toast("Linked to "+f.name+". Save the card to keep it.")}}catch(e){HUB.toast(e&&e.message?e.message:"Could not open your files.",true)}};
$("hcancel").onclick=()=>hdlg.close();
$("icancel").onclick=()=>idlg.close();

$("form").addEventListener("submit",()=>{
  const v={owner:$("owner").value,bank:$("bank").value.trim(),name:$("name").value.trim(),
    network:$("network").value.trim(),variant:$("variant").value.trim(),type:$("type").value,kind:$("kind").value,expiry:normExp($("expiry").value)||"",
    limit:num($("limit").value),fee:num($("fee").value),remark:$("remark").value.trim(),url:safeUrl($("url").value)};
  const was=!!editing,nm=[v.bank,v.name].filter(Boolean).join(" ")||"Card";
  if(editing)Object.assign(editing,v);
  else D.push({id:Math.max(-1,...D.map(c=>c.id))+1,...v});
  persist();render();
  if(window.HUB)HUB.toast((was?"Card saved: ":"Card added: ")+nm+".");   // (1.80.1) says which card
});
$("expiry").addEventListener("input",()=>{const v=$("expiry").value;$("expiry").setCustomValidity(v.trim()===""||normExp(v)!==null?"":tr("Use MM/YYYY, for example 03/2033"))});
$("del").onclick=()=>{
  const gone=editing;if(!gone)return;
  const at=D.indexOf(gone);D=D.filter(c=>c!==gone);persist();dlg.close();render();
  // (1.61.9) a deleted card can come back for 7 seconds: Undo puts it where it was and saves again
  if(window.HUB)HUB.undo("Card deleted: "+([gone.bank,gone.name].filter(Boolean).join(" ")||"Card")+".",()=>{if(!D.includes(gone))D.splice(Math.max(0,Math.min(at,D.length)),0,gone);persist();render()});
};

$("hlist").addEventListener("input",e=>{const x=e.target.closest("[data-hi]");if(x){HD[+x.dataset.hi].name=x.value;$("hmsg").textContent=""}});
$("hlist").addEventListener("click",e=>{const x=e.target.closest("[data-hd]");if(!x||x.disabled)return;HD.splice(+x.dataset.hd,1);drawHolders()});
$("hadd").onclick=addHolderRow;
$("hname").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();addHolderRow()}});
$("hform").addEventListener("submit",e=>{
  if($("hname").value.trim())addHolderRow();   // a name typed but not added yet is added too
  const names=HD.map(h=>h.name.trim()),low=names.map(n=>n.toLowerCase());
  const bad=names.findIndex(n=>!n),dup=low.findIndex((n,i)=>low.indexOf(n)!==i);
  if(bad>=0||dup>=0){e.preventDefault();$("hmsg").textContent=bad>=0?tr("A holder needs a name."):tr("{name} is there twice.",{name:names[dup]});return}
  const keep=new Set(HD.filter(h=>h.was!==null).map(h=>h.was));
  if(P.some(p=>!keep.has(p)&&cardsOf(p))){e.preventDefault();$("hmsg").textContent=tr("A holder with cards cannot be deleted.");return}
  HD.forEach((h,i)=>{if(h.was!==null&&h.was!==names[i]){D.forEach(c=>{if(c.owner===h.was)c.owner=names[i]});if(active===h.was)active=names[i]}});
  if(active!=="All"&&!names.includes(active))active="All";
  const added=HD.length>P.length||HD.some(h=>h.was===null);
  P=names;if(added&&P.length===1)active=P[0];
  persist();render();
});

/* readable exports */
const curList=()=>view();
const stamp=()=>new Date().toISOString().slice(0,10);
const slug=()=>(active==="All"?"all":active).toLowerCase().replace(/[^a-z0-9]+/g,"-");
const EXV={bank:c=>c.bank,name:c=>c.name,network:c=>c.network,variant:c=>c.variant,limit:c=>c.limit??"",owner:c=>c.owner,kind:c=>tr(c.kind||"Credit"),type:c=>tr(c.type),fee:c=>c.fee===0?tr("Free"):(c.fee??""),expiry:c=>c.expiry||"",remark:c=>c.remark};
const PV={bank:c=>esc(c.bank),name:c=>esc(c.name),network:c=>esc(c.network),variant:c=>esc(c.variant),limit:c=>c.limit?money(c.limit):"—",owner:c=>esc(c.owner),kind:c=>esc(tr(c.kind||"Credit")),type:c=>esc(tr(c.type)),fee:c=>feeTxt(c),expiry:c=>esc(c.expiry)||"—",remark:c=>esc(c.remark)};
const XW={bank:14,name:24,network:13,variant:12,limit:12,owner:12,kind:9,type:9,fee:11,expiry:10,remark:32};
function saveBlob(blob,name){
  const l=document.createElement("a");l.href=URL.createObjectURL(blob);l.download=name;
  document.body.appendChild(l);l.click();l.remove();setTimeout(()=>URL.revokeObjectURL(l.href),1000);
}
/* Excel export, written here (no library): a real .xlsx file is a zip of a few small XML files.
   The zip is stored without compression (tiny files), and every text is written as an inline string. */
const XL=(()=>{
  const enc=new TextEncoder(),CRC=new Uint32Array(256);
  for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;CRC[n]=c>>>0}
  const crc=b=>{let c=0xFFFFFFFF;for(let i=0;i<b.length;i++)c=CRC[(c^b[i])&255]^(c>>>8);return(c^0xFFFFFFFF)>>>0};
  const zip=files=>{   // files: [[name, text]] -> Uint8Array (zip, stored)
    const parts=[],cd=[];let off=0;
    for(const[name,text]of files){
      const n=enc.encode(name),d=enc.encode(text),c=crc(d),h=new DataView(new ArrayBuffer(30));
      h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x0800,true);h.setUint16(8,0,true);h.setUint16(10,0,true);h.setUint16(12,0x21,true);
      h.setUint32(14,c,true);h.setUint32(18,d.length,true);h.setUint32(22,d.length,true);h.setUint16(26,n.length,true);h.setUint16(28,0,true);
      parts.push(new Uint8Array(h.buffer),n,d);
      const e=new DataView(new ArrayBuffer(46));
      e.setUint32(0,0x02014b50,true);e.setUint16(4,20,true);e.setUint16(6,20,true);e.setUint16(8,0x0800,true);e.setUint16(10,0,true);e.setUint16(12,0,true);e.setUint16(14,0x21,true);
      e.setUint32(16,c,true);e.setUint32(20,d.length,true);e.setUint32(24,d.length,true);e.setUint16(28,n.length,true);e.setUint32(42,off,true);
      cd.push(new Uint8Array(e.buffer),n);off+=30+n.length+d.length;
    }
    const cdLen=cd.reduce((s,x)=>s+x.length,0),end=new DataView(new ArrayBuffer(22));
    end.setUint32(0,0x06054b50,true);end.setUint16(8,files.length,true);end.setUint16(10,files.length,true);end.setUint32(12,cdLen,true);end.setUint32(16,off,true);
    return new Blob([...parts,...cd,new Uint8Array(end.buffer)],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
  };
  const esc=v=>String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  const col=i=>{let s="";for(i++;i;i=Math.floor((i-1)/26))s=String.fromCharCode(65+(i-1)%26)+s;return s};
  /* sheet: {name, rows:[[...]], widths:[chars], money:Set of column indexes, header:true} ; styles: 1 = money, 2 = bold header */
  const sheetXml=s=>{
    const cols=s.widths?.length?`<cols>${s.widths.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${(w||10)+1}" customWidth="1"/>`).join("")}</cols>`:"";
    const rows=s.rows.map((r,ri)=>`<row r="${ri+1}">${r.map((v,ci)=>{
      if(v===""||v==null)return"";const ref=col(ci)+(ri+1);
      if(typeof v==="number"&&isFinite(v))return`<c r="${ref}"${s.money?.has(ci)&&ri>0?' s="1"':""}><v>${v}</v></c>`;
      return`<c r="${ref}" t="inlineStr"${s.header&&ri===0?' s="2"':""}><is><t xml:space="preserve">${esc(v)}</t></is></c>`}).join("")}</row>`).join("");
    return`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${cols}<sheetData>${rows}</sheetData></worksheet>`;
  };
  const book=sheets=>zip([
    ["[Content_Types].xml",`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((s,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`],
    ["_rels/.rels",`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml",`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s,i)=>`<sheet name="${esc(s.name).slice(0,31)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join("")}</sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels",`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((s,i)=>`<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ["xl/styles.xml",`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;${esc(SYM)}&quot;#,##0"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ...sheets.map((s,i)=>[`xl/worksheets/sheet${i+1}.xml`,sheetXml(s)])]);
  return{book};
})();
function exportXlsx(){
  const l=curList(),order=colOrder(),total=l.reduce((s,c)=>s+(c.limit||0),0),yearly=l.reduce((s,c)=>s+(c.fee||0),0);
  const tot=order.map((k,i)=>k==="limit"?(total||""):k==="fee"?(yearly||""):(i===0?tr("Totals"):""));
  const rows=[order.map(k=>defOf(k).l),...l.map(c=>order.map(k=>EXV[k](c))),[],tot];
  const money=new Set(order.map((k,i)=>k==="limit"||k==="fee"?i:-1).filter(i=>i>=0));
  /** @type {any[]} */
  const sheets=[{name:tr("Cards"),rows,widths:order.map(k=>XW[k]),money,header:true}];
  saveBlob(XL.book(sheets),`cards-${slug()}-${stamp()}.xlsx`);
}
function exportPdf(){
  const l=curList(),order=colOrder(),total=l.reduce((s,c)=>s+(c.limit||0),0),yearly=l.reduce((s,c)=>s+(c.fee||0),0);
  const who=active==="All"?tr("All Holders"):active;
  const lines=l.map(c=>`<tr>${order.map(k=>`<td>${PV[k](c)}</td>`).join("")}</tr>`).join("");
  const tot=order.map((k,i)=>`<td>${k==="limit"?(total?money(total):"—"):k==="fee"?money(yearly):(i===0?tr("Totals"):"")}</td>`).join("");
  $("printArea").innerHTML=`<h1>${esc(pageTitle())}</h1><p>${esc(who)}, ${esc(tr("{n} card|{n} cards",{n:l.length}))}, ${stamp()}</p>
    <table><thead><tr>${order.map(k=>`<th>${defOf(k).l}</th>`).join("")}</tr></thead><tbody>${lines}<tr class="tot">${tot}</tr></tbody></table>`;
  window.print();
}

/* Banks (1.53.8: one window, like Holders). Banks come from the cards; changes are made on a copy and kept only with Save. */
const bdlg=$("bdlg");let BD=[];   // [{was, name, url}]
function drawBanks(){
  $("blist").innerHTML=BD.map((b,i)=>{const n=D.filter(c=>c.bank===b.was).length,hue=[...b.was].reduce((s,ch)=>(s*31+ch.charCodeAt(0))%360,7);
    return `<div class="brow"><span class="bi" aria-hidden="true" style="--h:${hue}">${esc([...b.name.trim()][0]||"?")}</span>`+
      `<div class="bf"><input data-bi="${i}" data-bf="name" value="${esc(b.name)}" maxlength="60" aria-label="${esc(tr("Bank Name"))}">`+
      `<input data-bi="${i}" data-bf="url" value="${esc(b.url)}" inputmode="url" placeholder="${esc(BANK_URL[nk(b.was)]||"https://…")}" aria-label="${esc(tr("Website link for {name}",{name:b.name}))}"></div>`+
      `<span class="hn">${esc(tr("{n} card|{n} cards",{n}))}</span></div>`}).join("");
}
function openBank(){
  const banks=[...new Set(D.map(c=>c.bank).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
  if(!banks.length){(window.HUB?HUB.toast:setStatus)("Banks come from your cards. Add a card first.");return}
  BD=banks.map(b=>({was:b,name:b,url:B[nk(b)]||""}));drawBanks();$("bmsg").textContent="";bdlg.showModal();$("blist").querySelector("input").focus();
}
$("blist").addEventListener("input",e=>{const x=e.target.closest("[data-bi]");if(x){BD[+x.dataset.bi][x.dataset.bf]=x.value;$("bmsg").textContent=""}});
$("bcancel").onclick=()=>bdlg.close();
$("bform").addEventListener("submit",e=>{
  const names=BD.map(b=>b.name.trim()),low=names.map(n=>n.toLowerCase());
  const bad=names.findIndex(n=>!n),dup=low.findIndex((n,i)=>low.indexOf(n)!==i);
  if(bad>=0||dup>=0){e.preventDefault();$("bmsg").textContent=bad>=0?tr("A bank needs a name."):tr("{name} is there twice.",{name:names[dup]});return}
  const urls=BD.map(b=>b.url.trim()),wrong=urls.findIndex(u=>u&&!safeUrl(u));
  if(wrong>=0){e.preventDefault();$("bmsg").textContent=tr("{name}: enter a full link starting with https://",{name:names[wrong]});return}
  BD.forEach((b,i)=>{
    if(names[i]!==b.was)D.forEach(c=>{if(c.bank===b.was)c.bank=names[i]});
    delete B[nk(b.was)];
    if(urls[i])B[nk(names[i])]=safeUrl(urls[i]);
  });
  persist();render();
});

/* reorder columns */
const odlg=$("odlg");let wo=[];
function drawOrder(){
  $("olist").innerHTML=wo.map((k,i)=>`<div class="orow"><span>${i+1}. ${defOf(k).l}</span><span><button type="button" data-m="${i}:-1" aria-label="${esc(tr("Move Up"))}"${i===0?" disabled":""}>▲</button><button type="button" data-m="${i}:1" aria-label="${esc(tr("Move Down"))}"${i===wo.length-1?" disabled":""}>▼</button></span></div>`).join("");
}
function openOrder(){wo=colOrder();drawOrder();odlg.showModal()}
$("olist").addEventListener("click",e=>{
  const b=e.target.closest("button[data-m]");if(!b)return;
  const[i,d]=b.dataset.m.split(":").map(Number),j=i+d;
  if(j<0||j>=wo.length)return;
  [wo[i],wo[j]]=[wo[j],wo[i]];drawOrder();
});
$("oreset").onclick=()=>{wo=[...DEFAULT_ORDER];drawOrder()};
$("ocancel").onclick=()=>odlg.close();
$("osave").onclick=()=>{ST.order=[...wo];persist();render();odlg.close()};

/* Cards Settings (1.86.5): drawn by the shell from these parts and rows, the same way as every page's settings window */
HUB.settingsWindow("tdlg",{title:"Cards Settings",foot:{cancel:"tcancel",save:"tsave"},parts:[
  {name:"General",rows:[{std:"title",id:"ttl"},{title:"Currency",desc:"For limits and yearly charges. The amounts stay as they are.",id:"tcur",opts:HUB.currencies()},{std:"tour",id:"sTour",page:"Cards",desc:"A short look at your cards, filters, holders and Lock."}]},
  {name:"Privacy",rows:[{std:"always",id:"tonlyme",page:"Cards"}]},
  {name:"Look",rows:[
    {title:"Column Order",desc:"Which columns the Excel and PDF exports have, and in what order.",ctl:'<button type="button" id="tcols">Change</button>'},
    {std:"sizes",id:"tsizes",desc:"Make the card titles, boxes and text bigger or smaller."},
    {std:"editbar",id:"teditbar"}]}]});
const tdlg=$("tdlg");
function openTitle(){$("ttl").value=pageTitle();$("tcur").value=CUR;tdlg.showModal()}
$("tcancel").onclick=()=>tdlg.close();
$("tsizes").onclick=()=>tdlg.close();   // the shell then opens Text Sizes (data-hub-action="sizes")
$("tcols").onclick=()=>{tdlg.close();guard(openOrder)};
$("tsave").onclick=()=>{
  const t=$("ttl").value.trim();
  ST.title=(t&&t!==DEF_TITLE)?t:"";
  delete ST.icon;   // page icons are gone: one logo for the whole site
  const c=$("tcur").value,redraw=c!==CUR;if(redraw)setCur(c);
  persist();applySettings();if(redraw)render();tdlg.close();   // (1.64.9) only the title changed: no need to redraw every card
};

/* login: the site's one login box */
function guard(fn){
  if(!server||HUB.isAdmin()){fn();return}
  HUB.login("Log in to make changes.").then(fn,()=>{});
}
/* import */
$("file").onchange=async e=>{
  const f=e.target.files[0];e.target.value="";if(!f)return;
  try{
    const j=JSON.parse(await f.text());
    if(!Array.isArray(j.cards)||!Array.isArray(j.people))throw 0;
    pending=j;$("iok").hidden=false;
    $("imsg").textContent=tr("Cards in this backup: {n}. Holders: {m}. It replaces everything on this page.",{n:j.cards.length,m:j.people.length});
  }catch(err){pending=null;$("iok").hidden=true;$("imsg").textContent=tr("That file isn't a valid backup.")}
  idlg.showModal();
};
$("iform").addEventListener("submit",()=>{
  if(!pending)return;
  const j=pending;pending=null;
  guard(()=>{apply(j);active="All";persist();render()});
});

/* (1.89.2) Cards had an Information box for loose text. It is gone; text saved in it stays in the data until its owner copies or deletes it. */
$("oncopy").onclick=async()=>{const ok=await HUB.copy(NOTES);HUB.toast(ok?"Text copied. Paste it where you want to keep it.":"The browser did not allow copying.",!ok)};
$("ondel").onclick=()=>guard(()=>{
  const was=NOTES,set=t=>{NOTES=t;persist();$("oldnote").hidden=!t};
  set("");HUB.undo("Old Information text deleted.",()=>set(was));
});

if(PHONE)/** @type {HTMLInputElement} */ ($("fq")).placeholder=tr(innerWidth<350?"Find":"Find a Card");   // the full hint does not fit there
$("lockBtn").onclick=lockNow;
$("fq").addEventListener("input",e=>{F.q=e.target.value;render()});
{const hq=/^#q=(.+)$/.exec(location.hash);if(hq){try{F.q=decodeURIComponent(hq[1])}catch(e){F.q=""}$("fq").value=F.q;history.replaceState(null,"",location.pathname+location.search)}}   // (1.72.0) a search result
[["fbank","bank"],["fnet","net"],["fkind","kind"]].forEach(([id,k])=>$(id).addEventListener("change",e=>{F[k]=e.target.value;render()}));
$("fchips").addEventListener("click",e=>{const b=e.target.closest("[data-h]");if(!b)return;active=b.dataset.h;render();const nb=$("fchips").querySelector(`[data-h="${CSS.escape(active)}"]`);if(nb)nb.focus()});
$("fview").addEventListener("click",e=>{const b=e.target.closest("[data-v]");if(!b)return;VIEW=b.dataset.v;try{localStorage.setItem("cards-view",VIEW)}catch(x){}render()});
$("fmore").onclick=()=>{$("fx").hidden=!$("fx").hidden;$("fmore").setAttribute("aria-expanded",String(!$("fx").hidden))};
$("fclear").onclick=()=>{F={q:"",bank:"",net:"",kind:""};active="All";$("fq").value="";$("fx").hidden=true;render();$("fq").focus()};

const SUN='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
const MOON='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
const isLight=()=>document.documentElement.getAttribute("data-theme")==="light";
function syncTheme(){
  const t=tr(isLight()?"Switch to Dark Mode":"Switch to Light Mode");
  $("themeBtn").innerHTML=isLight()?MOON:SUN;$("themeBtn").title=t;$("themeBtn").setAttribute("aria-label",t);
}
$("themeBtn").onclick=()=>{
  const wasLight=isLight();
  if(wasLight)document.documentElement.removeAttribute("data-theme");else document.documentElement.setAttribute("data-theme","light");
  try{localStorage.setItem("theme4",wasLight?"dark":"light")}catch(e){}
  syncTheme();
};
syncTheme();

load();
