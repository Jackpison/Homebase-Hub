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

