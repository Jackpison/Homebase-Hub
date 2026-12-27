/* ---------- a task typed in plain words: "Netflix 649 monthly 5 Nov 9.30pm" -> name, price, repeat, date and time ----------
   The server reads the same words the same way (nt_parse_add in notify.php: Telegram and Home). Both are checked with one list,
   tests/fixtures/quick_add.json: a new way to write something goes there first. */
const QMON="january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec";
const QDAY="monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tues|tue|wed|thurs|thur|thu|fri|sat|sun";
const QCUR=/** @type {[string,RegExp][]} */ ([["INR",/₹|rs|inr|rupee/],["USD",/\$|usd|dollar/],["EUR",/€|eur/],["GBP",/£|gbp|pound/],["JPY",/¥|jpy|yen/]]);
/* the page's own language, next to English: today and tomorrow, the days, the months, and the word before a time */
const QAT={de:"um|am|bis|ab",fr:"à|le|avant",es:"a las|a la|el",it:"alle|il|entro",pt:"às|as|em|no",nl:"om|op",sv:"klockan|kl|på|den",da:"klokken|kl|på|den",nb:"klokken|kl|på|den",fi:"klo",pl:"o",cs:"v",ro:"la|pe",el:"στις",uk:"о",ru:"в",tr:"saat",id:"pukul|jam",vi:"lúc"};
const rxEsc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
let QL=/** @type {any} */ (null);
function quickWords(){
  if(QL)return QL;
  QL={day:{},wd:{},mon:{},at:""};
  if(!GL)return QL;
  try{
    const rel=new Intl.RelativeTimeFormat(GL,{numeric:"auto"});
    [0,1,2].forEach(n=>{const w=rel.format(n,"day").toLowerCase();if(!/\d/.test(w))QL.day[w]=n});
    for(let i=0;i<7;i++)QL.wd[new Intl.DateTimeFormat(GL,{weekday:"long"}).format(new Date(2026,1,1+i,12)).toLowerCase()]=i;
    for(let i=0;i<12;i++)["long","short"].forEach(l=>{const o=/** @type {any} */ ({day:"numeric",month:l}),p=new Intl.DateTimeFormat(GL,o).formatToParts(new Date(2026,i,5,12)).find(x=>x.type==="month");if(p&&/\p{L}/u.test(p.value))QL.mon[p.value.toLowerCase().replace(/\.$/,"")]=i});
    QL.at=QAT[GL.slice(0,2)]||"";
  }catch(e){}
  return QL;
}
/** @param {string} src  @param {string} [base] the date when none is written  @param {{d:string,t:string}} [at] now */
function parseQuick(src,base,at){
  const nowT=at||nowTz(),t0=nowT.d,L=quickWords(),any=o=>Object.keys(o).sort((a,b)=>b.length-a.length).map(rxEsc).join("|");
  let s=" "+String(src).replace(/\s+/g," ").trim().replace(/\b([ap])\.\s?m\b\.?/gi,"$1m")+" ";
  const t={repeat:/** @type {any} */ ({n:1,unit:"none"}),cur:"",price:/** @type {number|null} */ (null),time:"",due:"",name:""};
  // a word is taken out with the small word before it ("by Friday", "due on 5 Nov", "at 9pm") and the comma after it
  const pre="\\s(?:due\\s+)?(?:(?:at|by|on|before|until|till|around"+(L.at?"|"+L.at:"")+")\\s+|@\\s*)?",end="[,;.]?(?=\\s)";
  const take=(re,p)=>{const m=s.match(new RegExp((p??pre)+re+end,"iu"));if(m)s=s.replace(m[0]," ");return m};
  const hm=(h,mi)=>pad(h)+":"+pad(mi),wday=x=>["su","mo","tu","we","th","fr","sa"].indexOf(x.slice(0,2).toLowerCase()),dow=d=>parse(d).getDay();
  const real=(y,m,d)=>{const x=y+"-"+pad(m)+"-"+pad(d);return m>0&&m<13&&ymd(parse(x))===x?x:""};
  const soon=(m,d)=>{const y=+t0.slice(0,4),a=real(y,m,d);return a&&a>=t0?a:real(y+1,m,d)};   // no year written: the next such date
  const next=(w,from)=>addDays(t0,((w-dow(t0)+7)%7)||(from?7:0));
  const nth=d=>{for(let i=0;i<3;i++){const b=parse(t0.slice(0,8)+"01");b.setMonth(b.getMonth()+i);const x=real(b.getFullYear(),b.getMonth()+1,d);if(x&&x>=t0)return x}return""};
  let m,due="",said=false,part="",late=false;
  // in 45 minutes, in 2 hours
  if(m=take("in\\s+(an?|\\d{1,3})\\s+(min|mins|minutes?|h|hrs?|hours?)")){
    const n=/^a/i.test(m[1])?1:+m[1],k=parse(t0).getTime()+(+nowT.t.slice(0,2)*60+ +nowT.t.slice(3)+n*(/^m/i.test(m[2])?1:60)-720)*60000,d=new Date(k);
    due=ymd(d);t.time=hm(d.getHours(),d.getMinutes());said=true;
  }
  // repeats
  if(m=take("(?:every\\s+)?weekdays?"))t.repeat={n:1,unit:"week",wd:[1,2,3,4,5]};
  else if(m=take("(?:every\\s+weekend|weekends)"))t.repeat={n:1,unit:"week",wd:[0,6]};
  else if(m=take("(?:every|each)\\s+((?:"+QDAY+")s?(?:(?:\\s*,\\s*|\\s+and\\s+|\\s*&\\s*|\\s+)(?:and\\s+)?(?:"+QDAY+")s?)*)"))
    t.repeat={n:1,unit:"week",wd:[...new Set(m[1].toLowerCase().match(/[a-z]+/g).filter(x=>x!=="and").map(wday))].sort((a,b)=>a-b)};
  else if(m=take("(?:every|each)\\s+(\\d{1,2})(?:st|nd|rd|th)")){t.repeat={n:1,unit:"month"};due=nth(+m[1]);said=!!due}
  else if(m=take("(?:every|each)\\s+(morning|afternoon|evening|night)")){t.repeat={n:1,unit:"day"};part=m[1]}
  else if(m=take("every\\s+(other|\\d{1,2}|two|three|six)\\s+(day|week|month|year)s?"))t.repeat={n:Math.max(1,{other:2,two:2,three:3,six:6}[m[1].toLowerCase()]||+m[1]),unit:m[2].toLowerCase()};
  else if(m=take("(fortnightly|bi-?weekly|every\\s+fortnight|half[- ]yearly|quarterly|every\\s+quarter)"))t.repeat=/^h/i.test(m[1])?{n:6,unit:"month"}:/quarter/i.test(m[1])?{n:3,unit:"month"}:{n:2,unit:"week"};
  else if(m=take("(?:(daily|weekly|monthly|yearly|annually|annual)|(?:every|each|per)\\s+(day|week|month|year))"))
    t.repeat={n:1,unit:m[2]?m[2].toLowerCase():{d:"day",w:"week",m:"month"}[m[1][0].toLowerCase()]||"year"};
  // times
  if(!t.time){
    if(m=take("(\\d{1,2})(?:\\s?[:.h]\\s?([0-5]\\d)|\\s([0-5]\\d)|([0-5]\\d))?\\s*(am|pm)")){
      const h=+m[1];if(h<24)t.time=hm(h>12?h:h%12+(/p/i.test(m[5])?12:0),+(m[2]||m[3]||m[4]||0));
    }
    else if(m=take("([01]?\\d|2[0-3])[:h]([0-5]\\d)(?:\\s*(?:uhr|h))?"))t.time=hm(+m[1],+m[2]);
    else if(m=take("([01]?\\d|2[0-3])\\.([0-5]\\d)(?:\\s*(?:uhr|h))?","\\s(?:due\\s+)?(?:(?:at|by|before|until|till|around"+(L.at?"|"+L.at:"")+")\\s+|@\\s*)")){t.time=hm(+m[1],+m[2]);late=!GL&&+m[1]<12&&m[1].length<2}
    else if(m=take("(noon|midday|midnight)"))t.time=/^m.*t$/i.test(m[1])?"23:59":"12:00";
  }
  // parts of the day: they name the day's usual hour, or say which 9 is meant
  if(m=take("(?:(tonight)|this\\s+(morning|afternoon|evening))")){due=t0;said=true;part=m[1]?"tonight":m[2]}
  else if(!part&&(m=s.match(new RegExp("\\s((?:today|tomorrow|tmrw?|"+QDAY+")\\s+)(morning|afternoon|evening|night)"+end,"iu")))){part=m[2];s=s.replace(m[0]," "+m[1].trim())}
  // dates
  const word=any(L.day),wds=any(L.wd),mons=QMON+(GL?"|"+any(L.mon):""),mi=x=>{x=x.toLowerCase();const i="jan feb mar apr may jun jul aug sep oct nov dec".split(" ").indexOf(x.slice(0,3));return(x in L.mon?L.mon[x]:i)+1};
  if(said){}
  else if(m=take("(?:the\\s+)?day\\s+after\\s+tomorrow"))due=addDays(t0,2);
  else if(m=take("(today|tomorrow|tmrw?|tomorow"+(word?"|"+word:"")+")")){const w=m[1].toLowerCase();due=addDays(t0,w==="today"?0:w in L.day?L.day[w]:1);said=true}
  else if(m=take("in\\s+(an?|\\d{1,3})\\s+(day|week|month|year)s?")){const n=/^a/i.test(m[1])?1:+m[1],u=m[2].toLowerCase();due=nextDate(t0,{n,unit:u},+t0.slice(8))}
  else if(m=take("(?:next|the\\s+next)\\s+(week|month|year)"))due=nextDate(t0,{n:1,unit:m[1].toLowerCase()},+t0.slice(8));
  else if(m=take("(?:(?:this|the)\\s+)weekend"))due=dow(t0)===0?t0:next(6);
  else if(m=take("(?:the\\s+)?end\\s+of\\s+(?:the\\s+|this\\s+)?month"))due=monthEnd(t0);
  else if(m=take("(\\d{4})-(\\d{1,2})-(\\d{1,2})"))due=real(+m[1],+m[2],+m[3]);
  else if(m=take("(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th|\\.)?\\s+(?:of\\s+|de\\s+)?("+mons+")\\.?(?:,?\\s+(?:de\\s+)?(\\d{4}))?"))due=m[3]?real(+m[3],mi(m[2]),+m[1]):soon(mi(m[2]),+m[1]);
  else if(m=take("("+mons+")\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?"))due=m[3]?real(+m[3],mi(m[1]),+m[2]):soon(mi(m[1]),+m[2]);
  else if(m=take("(\\d{1,2})([/.-])(\\d{1,2})\\2(\\d{4}|\\d{2})")||take("(\\d{1,2})(/)(\\d{1,2})")){   // 5/12 is 5 December; month first when Tasks Settings writes dates that way, or when the other order is no date
    let a=+m[1],b=+m[3];if(b>12||(SET.dates==="us"&&!GL&&m[2]==="/"&&a<13))[a,b]=[b,a];
    due=m[4]?real(+(m[4].length===2?"20"+m[4]:m[4]),b,a):soon(b,a);
  }
  else if(m=take("the\\s+(\\d{1,2})(?:st|nd|rd|th)"))due=nth(+m[1]);
  else if(m=take("(?:(?:next|this|coming)\\s+)?(monday|tuesday|wednesday|thursday|friday|saturday|sunday)"))due=next(wday(m[1]),true);
  else if(m=take("("+QDAY+")","\\s(?:due\\s+)?(?:on|by|before|next|this|until)\\s+"))due=next(wday(m[1]),true);
  else if(wds&&(m=take("("+wds+")")))due=next(L.wd[m[1].toLowerCase()],true);
  // "at 9" once the date is out: only as the last words, so "at 9 Elm Street" stays a name
  if(!t.time&&(m=s.match(new RegExp("\\s(?:at"+(L.at?"|"+L.at:"")+"|by|@)\\s*([01]?\\d|2[0-3])(?:\\s*(?:o'?\\s?clock|uhr|h))?[,;.]?\\s*$","iu")))){s=s.slice(0,m.index)+" ";t.time=hm(+m[1],0);late=!GL&&+m[1]>0&&+m[1]<12&&m[1].length<2}
  // no am or pm: the evening after "tonight"; 1 to 6 is the afternoon; today it is the next one to come
  if(late){const h=+t.time.slice(0,2);if(/night|evening|afternoon/i.test(part)||h<7||(!part&&(due||base||t0)===t0&&t.time<=nowT.t))t.time=hm(h+12,+t.time.slice(3))}
  if(part&&!t.time)t.time={morning:"09:00",afternoon:"15:00",evening:"19:00",tonight:"20:00",night:"21:00"}[part.toLowerCase()];
  // the price: a number with a currency anywhere, or the last thing written ("Buy 2 eggs" has none)
  const num="(\\d[\\d.,]*)",sign="(₹|rs\\.?|inr|\\$|usd|€|eur|£|gbp|¥|jpy)",unit="(₹|rs|inr|rupees?|\\$|usd|dollars?|€|eur|euros?|£|gbp|pounds?|¥|jpy|yen)";
  if(m=take(sign+"\\s?"+num,"\\s"))m=[m[0],m[2],m[1]];else if(!(m=take(num+"\\s?"+unit,"\\s")))m=s.match(new RegExp("\\s"+num+"\\s*$"));
  if(m){
    const last=m[1].replace(/[.,]+$/,"").match(/^(.*?)(?:[.,](\d{1,2}))?$/),v=last?+(last[1].replace(/[.,]/g,"")+"."+(last[2]||0)):NaN;
    if(v>=0&&v<1e10){t.price=Math.round(v*100)/100;if(!m[2])s=s.slice(0,m[0].length*-1);const c=(m[2]||"").toLowerCase();if(c)t.cur=(QCUR.find(x=>x[1].test(c))||[""])[0]}
  }
  let name=s.replace(/\s+/g," ").replace(/\s+([,;.])/g,"$1").replace(/^[\s,;.–-]+|[\s,;–-]+$/g,"");
  if(due||t.time||t.repeat.unit!=="none")name=name.replace(/\s+(?:at|by|on|due|before|every|until)$/i,"");
  t.name=name?name.charAt(0).toUpperCase()+name.slice(1):"";
  t.due=due||base||V.day||t0;
  if(t.repeat.wd&&!t.repeat.wd.includes(dow(t.due))||!due&&t.repeat.wd&&t.time&&t.due===t0&&t.time<=nowT.t){let d=t.due;do d=addDays(d,1);while(!t.repeat.wd.includes(dow(d)));t.due=d}
  else if(!due&&t.time&&t.due===t0&&t.time<=nowT.t)t.due=addDays(t0,1);   // 9am typed in the afternoon: tomorrow
  return t;
}
