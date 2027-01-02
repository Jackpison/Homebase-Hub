/* editor */
/* Fits the box to its text. Measuring means setting the height to "auto" and reading it back, which lays out the whole page twice; doing that on
   every key made typing in a big box lag. So while typing (soft) nothing is measured as long as the text still fits and has not got shorter; the
   rest waits for the next frame, once.
   Newer browsers fit the box themselves (field-sizing in info.css) and keep the cursor in sight, so there nothing is measured. In the others the form
   keeps its height while the box is measured: a page that gets shorter for a moment moves up, and then slides back down. */
const FITS=CSS.supports("field-sizing","content");
function grow(ta,soft){
  if(FITS)return;
  const full=()=>{
    const f=ta.parentElement;ta._raf=0;f.style.minHeight=f.offsetHeight+"px";
    ta.style.height="auto";ta.style.height=ta.scrollHeight+2+"px";ta._len=ta.value.length;f.style.minHeight="";
  };
  if(!soft){cancelAnimationFrame(ta._raf||0);full();return}
  if(ta.value.length>=(ta._len||0)&&ta.scrollHeight<=ta.clientHeight){ta._len=ta.value.length;return}
  if(!ta._raf)ta._raf=requestAnimationFrame(full);
}
function saveDraft(b){clearTimeout(b.dt);if(b.editing)dSet(b,JSON.stringify({text:b.el.ta.value,title:b.el.tin.value,rev:b.rev}))}
function saveDraftSoon(b){clearTimeout(b.dt);b.dt=setTimeout(()=>saveDraft(b),400)} // typing doesn't write to storage on every key
function openEditor(b,text,title){
  const e=b.el,y=window.scrollY;
  b.editing=true;b.theirs=null;e.conflict.hidden=true;e.msg.textContent="";syncBoxEdit();
  // always open in writing mode (not preview), with the help closed
  e.prev.hidden=true;e.prev.innerHTML="";e.ta.hidden=false;e.help.hidden=true;
  e.tools.querySelectorAll("[data-f]").forEach(x=>{x.disabled=false;x.classList.remove("on")});
  e.ta.value=text??b.notes;e.tin.value=title||b.title;
  e.form.hidden=false;e.info.hidden=true;e.copy.hidden=true;e.edit.hidden=true;e.cfg.hidden=true;
  // Grow the box to fit the text and put the cursor at the start, so the page doesn't jump to the end.
  grow(e.ta);e.ta.focus({preventScroll:true});e.ta.setSelectionRange(0,0);e.ta.scrollTop=0;window.scrollTo({top:y,behavior:"instant"});
}
// The floating editing bar steps aside while a box is open, so it never covers Cancel and save.
const syncBoxEdit=()=>document.body.classList.toggle("boxedit",TABS.some(t=>t.boxes.some(x=>x.editing)));
function hideEditor(b){const e=b.el,had=e.form.contains(document.activeElement)||document.activeElement===document.body;b.editing=false;setTimeout(syncBoxEdit,0);e.form.hidden=true;e.info.hidden=false;e.copy.hidden=false;e.edit.hidden=false;e.cfg.hidden=false;
  if(had&&e.edit.isConnected)e.edit.focus({preventScroll:true})}   // (1.86.20) after Save or Cancel you are back on the box's Edit button, not at the top of the page
function closeEditor(b){clearTimeout(b.dt);hideEditor(b);dSet(b,null)}
window.addEventListener("beforeunload",ev=>{
  if(busy.size||TABS.some(t=>t.boxes.some(b=>b.editing&&(b.el.ta.value!==b.notes||b.el.tin.value.trim()!==b.title)))){ev.preventDefault();ev.returnValue=""}
});

const busy=new Set(); // boxes with a save on its way to the server
async function save(b,force){
  const e=b.el,text=e.ta.value,title=e.tin.value.trim().slice(0,80)||b.title;
  if(busy.has(b.key))return; // a second Ctrl+S while saving would look like a conflict
  if(!server){Object.assign(b,{notes:text,title,saved:Math.floor(Date.now()/1000)});keepLocal();renderBox(b);closeEditor(b);setStatus("Saved in this browser only.");HUB.toast("Box saved in this browser: "+(title||"Untitled"));return}
  // Show the new text straight away; the server catches up in the background.
  // The draft stays in this browser until the server confirms, so nothing is lost if it fails.
  const prev={title:b.title,notes:b.notes};
  busy.add(b.key);
  Object.assign(b,{notes:text,title});hideEditor(b);renderBox(b);setStatus("Saving…");
  const back=msg=>{busy.delete(b.key);Object.assign(b,prev);renderBox(b);openEditor(b,text,title);e.msg.textContent=trm(msg)};
  try{
    const enc=tabOfBox(b).enc;
    if(enc&&!KEY){back("This tab is locked. Unlock it, then save again.");setStatus("Not saved to the server.");return}
    const r=await api({action:"save",tab:b.tabId,box:b.id,title:enc?await seal(title):title,notes:enc?await seal(text):text,rev:b.rev,force});
    if(r.status===403){dropAuth();back("");setStatus(savedMsg());guard(()=>save(b,force));return}
    if(r.status===429){back("Too many wrong password tries. Wait a few minutes, then try again.");setStatus(savedMsg());return}
    if(r.status===409){const j=await r.json();back("");b.theirs=await openTheirs(b,j.box);e.conflict.hidden=false;setStatus("Not saved yet. Choose which version to keep.");return}
    if(r.status===404){back("This tab was removed on another device, so this text can't be saved here. Copy it before you leave the page.");setStatus("Not saved to the server.");return}
    if(!r.ok)throw await failErr(r);
    const j=await r.json();
    busy.delete(b.key);
    intake(b,j.box,tabOfBox(b).enc);
    dSet(b,null);keepLocal();renderBox(b);setStatus(savedMsg());HUB.toast("Box saved"+(tabOfBox(b).enc?"":": "+(b.title||"Untitled")));   // (1.89.19) never the title from an encrypted tab: messages are kept on the server, in Logs
  }catch(err){
    back(whyOr(err,"Your text is kept in this browser; try Save again."));
    setStatus("Not saved to the server.");
  }finally{busy.delete(b.key)}
}
// The other device's version of a box, decrypted if needed, for "Load the newer version".
async function openTheirs(b,box){
  const enc=tabOfBox(b).enc;
  if(enc&&KEY){try{await unseal(box.title);await unseal(box.notes)}catch(e){}}
  return box;
}
function loadTheirs(b){
  const e=b.el,t=b.theirs;if(!t)return;
  intake(b,t,tabOfBox(b).enc);b.theirs=null;
  keepLocal();renderBox(b);e.ta.value=b.notes;e.tin.value=b.title;grow(e.ta);dSet(b,null);e.conflict.hidden=true;setStatus(savedMsg());
}

/* copy: copies the box text without formatting marks (code stays exactly as typed) */
const copyText=t=>HUB.copy(t);
async function copyBox(b,btn){
  const t=plain(b.notes);
  const tell=m=>{if(window.HUB&&HUB.toast)HUB.toast(m,true)};
  if(!t.trim()){tell("There is nothing to copy in this box yet.");return}
  if(!await copyText(t)){tell("Your browser didn't let the page copy. Select the text and copy it yourself.");return}
  // (1.89.3) the icon turns into a check for a moment, and a screen reader hears "Copied"
  btn.classList.add("ok");btn.title=tr("Copied");btn.setAttribute("aria-label",btn.title);clearTimeout(btn._t);
  btn._t=setTimeout(()=>{btn.classList.remove("ok");btn.title=tr("Copy");btn.setAttribute("aria-label",tr("Copy {name}",{name:b.title||tr("Untitled")}))},1600);
}

