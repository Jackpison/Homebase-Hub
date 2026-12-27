/* (1.86.6) Tasks Settings, drawn by the shared builder from this description. It comes before the parts that use its fields. */
HUB.settingsWindow("sdlg",{title:"Tasks Settings",form:{id:"sform",method:"dialog"},foot:{cancel:"s-cancel",save:"s-save",btn:"btn"},parts:[
  {name:"General",rows:[{std:"title",id:"s-title",ph:"Tasks"},{std:"tour",id:"sTour",page:"Tasks",desc:"A short look at the list, the views, Add and filters."},
    {title:"Default Currency",desc:"For tasks without their own.",id:"s-cur",opts:[]},
    {title:"Due Soon",desc:"A task's own Remind Me comes first.",id:"s-soon",opts:[["0","Only on the Day"],["1","1 Day Before"],["3","3 Days Before"],["7","1 Week Before"],["14","2 Weeks Before"],["30","1 Month Before"]]}]},
  {name:"Privacy",rows:[{std:"always",id:"s-onlyme",page:"Tasks"}]},
  {name:"Look",rows:[{title:"Show Amounts",desc:"Totals above the list, and a year's spending beside Analytics.",id:"s-stats",sw:1},
    {title:"Week Starts On",desc:"For the calendar and This Week.",id:"s-week",seg:1,opts:[["sun","Sunday"],["mon","Monday"]]},
    {title:"Dates",desc:"How a date is written.",id:"s-dates",seg:1,opts:[["in","16 Oct 2026"],["us","Oct 16, 2026"]]},
    {std:"editbar",id:"s-editbar"}]},
  {name:"When the Page Opens",rows:[
    {title:"Open On",desc:"Where I Left Off keeps what this browser used last.",id:"s-start",opts:[["","Where I Left Off"],["list","Tasks"],["cal","Calendar"],["an","Analytics"],["done","Completed"]]},
    {title:"Show",desc:"Which tasks the list starts with.",id:"s-range",opts:[["","Where I Left Off"],["all","Tasks"],["week","This Week"],["month","This Month"],["year","This Year"]]},
    {title:"Sort By",desc:"The order of the list.",id:"s-sort",opts:[["","Where I Left Off"],["due","Due Date"],["due-","Latest First"],["price-","Price, High to Low"],["price","Price, Low to High"],["name","Name, A to Z"],["cat","Category"]]},
    {title:"Week Strip",desc:"The row of days above the list.",id:"s-cal",seg:1,opts:[["","Where I Left Off"],["on","Shown"],["off","Hidden"]]}]},
  {name:"Calendars",rows:[{title:"Calendar Link",desc:"A secret link for Google, Apple or Outlook.",id:"s-calon",sw:1},
    '<div id="s-calbox" hidden><label class="fl">Your Link<input id="s-calurl" readonly aria-label="Calendar Link" autocomplete="off" spellcheck="false"></label>'
    +'<div class="fl">Add It To<div class="df2"><a class="btn" id="s-calgoogle" target="_blank" rel="noopener noreferrer">Google Calendar</a><a class="btn" id="s-calapple">Apple or Outlook</a></div></div>'
    +'<div class="df2"><button type="button" class="btn" id="s-calcopy">Copy Link</button><button type="button" class="btn" id="s-calnew">Make a New Link</button></div>'
    +'<p class="hint">Anyone with the link sees your task names. A new link ends the old one.</p></div>',
    {title:"Calendars You Follow",rt:"calendar",desc:"Another calendar's events, read-only: Google (its secret address in iCal format), Apple (a public link), Outlook, a school or a team. Fetched now and every 6 hours."},
    '<div id="s-subs" class="subs"></div><div class="subadd"><input id="s-suburl" type="url" maxlength="2000" placeholder="https:// or webcal:// address" aria-label="Calendar Address" autocomplete="off" spellcheck="false">'
    +'<input id="s-subname" maxlength="40" placeholder="Name, like Family" aria-label="Calendar Name" autocomplete="off"><input type="color" id="s-subcol" value="#4cc9f0" aria-label="Colour of Its Events">'
    +'<button type="button" class="btn" id="s-subadd">Follow</button></div>']}]});
HUB.trDom($("s-calbox"));HUB.trDom($("s-suburl").parentElement);   // the parts above that are plain markup
if(GL)$("s-dates").closest(".ix-rcw").hidden=true;   // the language says how a date is written
