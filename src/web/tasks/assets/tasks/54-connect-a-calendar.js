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
