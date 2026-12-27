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

/* ---------- Calendar: a month, a week or the whole year; the chosen day on the right ---------- */
const calBase=()=>/^\d{4}-\d{2}$/.test(V.calM)?V.calM:todayS().slice(0,7);
