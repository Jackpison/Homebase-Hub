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
