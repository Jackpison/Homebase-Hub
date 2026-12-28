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

