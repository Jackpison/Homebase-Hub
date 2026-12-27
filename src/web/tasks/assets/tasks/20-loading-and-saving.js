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
  if(opened)return;opened=true;
  if(SET.start)V.view=SET.start;
  if(SET.range){V.range=SET.range;V.st="";V.day=""}
  if(SET.sort)V.sort=SET.sort;
  if(SET.cal)V.cal=SET.cal==="on";
  applyLook();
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

