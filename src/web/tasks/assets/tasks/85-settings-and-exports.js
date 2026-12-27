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
