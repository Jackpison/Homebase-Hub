/* ---------- Boxes: add, resize, move and delete ---------- */
// Saves the box list of one tab: [{id or null for a new box, w, h}] in the order wanted. done(before) gets the ids that existed before.
/* (1.80.6) what a box change did, said in a message: added, removed, or just moved or resized */
function boxSaid(t,before,list){const now=new Set(list.map(e=>e.id)),added=list.filter(e=>!before.has(e.id)).length,gone=[...before].filter(id=>!now.has(id)).length;HUB.toast(added?"Box added to "+t.name+".":gone===1?"Box deleted from "+t.name+".":"Boxes updated in "+t.name+".")}
async function saveBoxList(t,list,say,done,quiet=false){   // quiet: the caller shows its own message, with Undo
  const before=new Set(t.boxes.map(b=>b.id));
  if(!server){
    const pt=plainTabs(),x=pt.find(y=>y.id===t.id);if(!x){say(tr("The tabs weren't changed."));return}   // removed meanwhile, in another window
    x.boxes=list.map(e=>{const o=x.boxes.find(b=>b.id===e.id);return o?{...o,w:e.w,h:e.h,hc:e.hc!=null?e.hc:o.hc,pin:e.pin!=null?e.pin:o.pin,rem:e.rem!=null?e.rem:o.rem}:{id:e.restore&&e.id?e.id:rid(),title:e.restore?e.restore.title:"",notes:e.restore?e.restore.notes:"",rev:0,saved:0,w:e.w,h:e.h,hc:e.hc||"",pin:!!(e.restore&&e.restore.pin),rem:e.restore?okRem(e.restore.rem):""}});
    mergeTabs({rev:REV+1,tabs:pt});if(!quiet)boxSaid(t,before,list);if(done)done(before);return;
  }
  try{
    const r=await api({action:"save_boxes",tab:t.id,boxes:list,rev:REV});
    if(r.status===403){dropAuth();setStatus(savedMsg());renderTabs();guard(()=>saveBoxList(t,list,say,done,quiet));return}
    if(r.status===409){const j=await r.json();if(j.data)mergeTabs(j.data);say("This tab was changed on another device. The latest version is shown now, so please make your change again.");return}
    if(r.status===422){say("This box can't be put back here any more.");return}
    if(!r.ok)throw await failErr(r);
    const j=await r.json(),keep=new Set(j.data.tabs.flatMap(x=>x.boxes.map(b=>x.id+"-"+b.id)));
    t.boxes.forEach(b=>{if(!keep.has(b.key))dSet(b,null)});   // the text of a removed box is gone, so its unsaved draft goes too
    mergeTabs(j.data);setStatus(savedMsg());if(!quiet)boxSaid(t,before,list);if(done)done(before);
  }catch(e){say(whyOr(e,"Nothing was changed."))}
}
function addBox(t){
  if(!t||t.boxes.length>=MAXBOX)return;
  guard(()=>{
    const list=t.boxes.map(b=>({id:b.id,w:b.w,h:b.h,hc:b.hc||""}));list.push({id:null,w:"",h:"",hc:""});
    saveBoxList(t,list,setStatus,before=>{
      const nb=t.boxes.find(b=>!before.has(b.id));if(!nb)return;
      const n=boxNode(nb);if(n)n.scrollIntoView({behavior:"smooth",block:"center"});
      if(!(t.enc&&!KEY))openEditor(nb);   // a new box opens ready to type in
    });
  });
}
const bxdlg=$("bxdlg");let BX=/** @type {any} */ (null);
function openBoxDlg(b){
  const t=TABS.find(x=>x.id===b.tabId);if(!t)return;
  if(b.editing){setStatus("Save or cancel this box first.");return}
  BX={t,b,w:b.w,h:b.h,hc:b.hc||"",pin:!!b.pin,rem:b.rem||"",pos:t.boxes.indexOf(b),armed:false};
  $("bxname").textContent=b.sealed?tr("Locked Box"):b.title;
  $("bxmsg").textContent="";$("bxdel").hidden=t.boxes.length<2;bxUI();bxdlg.showModal();
}
function bxUI(){
  for(const [id,key] of [["bxw","w"],["bxh","h"]])document.querySelectorAll("#"+id+" .opt").forEach((/** @type {any} */ x)=>{const on=x.dataset.v===BX[key];x.classList.toggle("on",on);x.setAttribute("aria-checked",String(on))});
  const n=BX.t.boxes.length;$("bxpos").textContent=tr("Position {n} of {total}",{n:BX.pos+1,total:n});$("bxleft").disabled=BX.pos<1;$("bxright").disabled=BX.pos>=n-1;
  $("bxhc").value=BX.hc||"#ffffff";$("bxhcdef").disabled=!BX.hc;
  document.querySelectorAll("#bxsw .swc").forEach((/** @type {any} */ x)=>x.setAttribute("aria-pressed",String(!!BX.hc&&x.dataset.c===BX.hc)));
  $("bxpin").checked=BX.pin;$("bxrem").value=BX.rem;$("bxrem").disabled=BX.t.enc;$("bxremclear").disabled=!BX.rem;$("bxremhint").textContent=tr(BX.t.enc?"A locked tab can't have a reminder.":"Shows in Today on Home from that day.");
  $("bxwhint").textContent=BX.w?"":tr(BX.t.layout==="doc"?"Auto means the full width of the page.":"Auto means half the width.");
}
$("bxw").addEventListener("click",e=>{const x=/** @type {any} */ (e.target).closest(".opt");if(x){BX.w=okW(x.dataset.v);bxUI()}});
$("bxh").addEventListener("click",e=>{const x=/** @type {any} */ (e.target).closest(".opt");if(x){BX.h=okH(x.dataset.v);bxUI()}});
// (1.79.3) The headline color of this box: a few usual colors, any color, or the normal text color
$("bxsw").innerHTML=["#e5484d","#f5a524","#d4a72c","#3ecf8e","#2dd4bf","#3b82f6","#8b5cf6","#ec4899"].map(c=>'<button type="button" class="swc" data-c="'+c+'" style="background:'+c+'" aria-label="'+c+'" aria-pressed="false"></button>').join("");
$("bxsw").addEventListener("click",e=>{const x=/** @type {any} */ (e.target).closest(".swc");if(x){BX.hc=x.dataset.c;bxUI()}});
$("bxhc").addEventListener("input",()=>{BX.hc=okColor($("bxhc").value);bxUI()});
$("bxhcdef").onclick=()=>{BX.hc="";bxUI()};
$("bxpin").addEventListener("change",()=>{BX.pin=$("bxpin").checked});
$("bxrem").addEventListener("input",()=>{BX.rem=okRem($("bxrem").value);$("bxremclear").disabled=!BX.rem});
$("bxremclear").onclick=()=>{BX.rem="";bxUI()};
$("bxleft").onclick=()=>{BX.pos=Math.max(0,BX.pos-1);bxUI()};
$("bxright").onclick=()=>{BX.pos=Math.min(BX.t.boxes.length-1,BX.pos+1);bxUI()};
$("bxcancel").onclick=()=>bxdlg.close();
function bxList(remove){
  const list=BX.t.boxes.filter(x=>x!==BX.b).map(x=>({id:x.id,w:x.w,h:x.h,hc:x.hc||""}));
  if(!remove)list.splice(BX.pos,0,{id:BX.b.id,w:BX.w,h:BX.h,hc:BX.hc,pin:BX.pin,rem:BX.t.enc?"":BX.rem});
  return list;
}
$("bxdel").onclick=()=>{
  const t=BX.t,gone=rawBox(BX.b,t.enc),at=t.boxes.indexOf(BX.b),tab=t.name||tr("Tab");
  saveBoxList(t,bxList(true),x=>$("bxmsg").textContent=trm(x),()=>{bxdlg.close();if(window.HUB&&HUB.undo)HUB.undo(t.enc?"Box deleted (in "+tab+").":"Box deleted: "+(BX.b.title||tr("Untitled"))+" (in "+tab+").",()=>undoBox(t.id,gone,at))},!!(window.HUB&&HUB.undo));
};
// (1.62.0) Undo after a delete: what the server sent is kept for 7 seconds (a locked tab's text stays locked) and sent back as "restore"
const rawBox=(b,enc)=>({id:b.id,w:b.w,h:b.h,hc:b.hc||"",pin:!!b.pin,rem:b.rem||"",title:enc?b.ct:b.title,notes:enc?b.cn:b.notes});
function undoBox(tabId,gone,at){
  const t=TABS.find(x=>x.id===tabId);
  if(!t){setStatus("That tab is gone, so the box can't come back.");return}
  if(t.boxes.length>=MAXBOX){setStatus("This tab is full, so the box can't come back.");return}
  const list=t.boxes.map(b=>({id:b.id,w:b.w,h:b.h,hc:b.hc||""}));
  list.splice(Math.min(at,list.length),0,{id:gone.id,w:gone.w,h:gone.h,hc:gone.hc||"",restore:{title:gone.title,notes:gone.notes,hc:gone.hc||"",pin:!!gone.pin,rem:gone.rem||""}});
  guard(()=>saveBoxList(t,list,setStatus,()=>setStatus("Box is back.")));
}
$("bxform").addEventListener("submit",e=>{e.preventDefault();saveBoxList(BX.t,bxList(false),x=>$("bxmsg").textContent=trm(x),()=>bxdlg.close())});

