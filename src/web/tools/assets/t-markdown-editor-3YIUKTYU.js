import{g as o,k as l,l as h,o as P,u as E,v as M,y as C}from"./t-chunk-F3KME7KM.js";import"./t-chunk-F4VHQMHZ.js";var j="tools.markdown.v1",R=`# My Notes

Write **bold**, *italic*, ~~struck~~ and \`code\`.

## A List

- Milk
- Bread
  - Brown
- [x] Pay rent
- [ ] Call the bank

1. First
2. Second

> A quote.

| Item | Price |
|---|---:|
| Tea | 40 |
| Cake | 120 |

[A link](https://example.com)

\`\`\`
some code
\`\`\`
`,B=a=>/^(https?:|mailto:)/i.test(a)||/^#[\w-]*$/.test(a)?a:null,A=/(`+)([\s\S]*?[^`])\1(?!`)|!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)|\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)|<((?:https?:\/\/|mailto:)[^>\s]+)>|\*\*(?=\S)([\s\S]*?\S)\*\*|__(?=\S)([\s\S]*?\S)__|~~(?=\S)([\s\S]*?\S)~~|\*(?=[^\s*])([\s\S]*?[^\s*])\*|(?<![\w])_(?=[^\s_])([\s\S]*?[^\s_])_(?![\w])|\\([\\`*_{}[\]()#+\-.!>~|])|(https?:\/\/[^\s<]*[^\s<.,;:!?)\]'"])|(?: {2,}|\\)\n/g;function L(a,e){let s=B(a);return s?l("a",{href:s,rel:"noopener noreferrer",target:s.startsWith("#")?null:"_blank"},e):l("span",{},e)}function x(a){let e=[],s=new RegExp(A.source,"g"),t=0,n;for(;n=s.exec(a);)n.index>t&&e.push(a.slice(t,n.index)),n[1]?e.push(l("code",{text:n[2].replace(/^ (.*) $/,"$1")})):n[4]!==void 0?e.push(L(n[4],["\u{1F5BC} "+(n[3]||"picture")])):n[6]!==void 0?e.push(L(n[6],x(n[5]))):n[7]?e.push(L(n[7],[n[7].replace(/^mailto:/i,"")])):n[8]!==void 0||n[9]!==void 0?e.push(l("strong",{},x(n[8]??n[9]))):n[10]!==void 0?e.push(l("del",{},x(n[10]))):n[11]!==void 0||n[12]!==void 0?e.push(l("em",{},x(n[11]??n[12]))):n[13]?e.push(n[13]):n[14]?e.push(L(n[14],[n[14]])):e.push(l("br")),t=s.lastIndex;return t<a.length&&e.push(a.slice(t)),e}var y=/^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/,W=/^ {0,3}([-*_])(\s*\1){2,}\s*$/,q=/^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/,$=a=>a.trim().replace(/^\||\|$/g,"").split(/(?<!\\)\|/).map(e=>e.trim().replace(/\\\|/g,"|")),T=(a,e)=>/^\s*(#{1,6}\s|```|~~~|>)/.test(a)||W.test(a)||y.test(a)||a.includes("|")&&e!==void 0&&q.test(e)&&e.includes("-");function _(a){let e=a.replace(/\r\n?/g,`
`).replace(/\t/g,"    ").split(`
`),s=[];for(let t=0;t<e.length;){let n=e[t];if(!n.trim()){t++;continue}let r;if(r=/^\s*(```|~~~)\s*([\w+-]*)/.exec(n)){let c=[];for(t++;t<e.length&&!e[t].trim().startsWith(r[1]);)c.push(e[t++]);t++,s.push(l("pre",{},l("code",{class:r[2]?"lang-"+r[2]:null,text:c.join(`
`)})));continue}if(r=/^\s*(#{1,6})\s+(.*?)\s*#*\s*$/.exec(n)){s.push(l("h"+r[1].length,{},x(r[2]))),t++;continue}if(W.test(n)){s.push(l("hr")),t++;continue}if(/^\s*>/.test(n)){let c=[];for(;t<e.length&&e[t].trim()&&/^\s*>/.test(e[t]);)c.push(e[t++].replace(/^\s*> ?/,""));s.push(l("blockquote",{},_(c.join(`
`))));continue}if(n.includes("|")&&t+1<e.length&&q.test(e[t+1])&&e[t+1].includes("-")){let c=$(n),m=$(e[t+1]).map(g=>g.endsWith(":")?g.startsWith(":")?"center":"right":null);t+=2;let f=[];for(;t<e.length&&e[t].includes("|")&&e[t].trim();)f.push($(e[t++]));s.push(l("table",{},l("thead",{},l("tr",{},c.map((g,p)=>l("th",{style:m[p]?"text-align:"+m[p]:null},x(g))))),l("tbody",{},f.map(g=>l("tr",{},c.map((p,d)=>l("td",{style:m[d]?"text-align:"+m[d]:null},x(g[d]||""))))))));continue}if(r=y.exec(n)){let c=r[1].length,m=/\d/.test(r[2]),f=[];for(;t<e.length;){let p=y.exec(e[t]);if(p&&p[1].length<=c+1){if(/\d/.test(p[2])!==m)break;f.push([p[3]]),t++;continue}if(!e[t].trim()){let d=e[t+1]===void 0?null:y.exec(e[t+1]);if(t+1<e.length&&(d&&(d[1].length>c+1||d[1].length<=c+1&&/\d/.test(d[2])===m)||!d&&/^\s{2,}\S/.test(e[t+1]))){f[f.length-1].push(""),t++;continue}break}if(/^\s/.test(e[t])||!T(e[t],e[t+1])){f[f.length-1].push(e[t].replace(new RegExp("^\\s{0,"+(c+4)+"}"),"")),t++;continue}break}let g=l(m?"ol":"ul",{start:m&&parseInt(r[2],10)!==1?parseInt(r[2],10):null});for(let p of f){let d=p[0],v=null,i=/^\[([ xX])\]\s+(.*)$/.exec(d);i&&(d=i[2],v=l("input",{type:"checkbox",disabled:!0,checked:i[1]!==" ","aria-label":i[1]!==" "?o("Done"):o("Not done")}));let u=p.slice(1),I=u.every(b=>!b.trim()||!T(b.trim(),void 0))&&!u.some(b=>!b.trim()),w=l("li",{class:v?"task":null},v,v?" ":null),S=u.length&&!u.some(b=>!b.trim())&&y.test(u[0]);I?w.append(...x([d,...u].join(`
`))):S?w.append(...x(d),..._(u.join(`
`))):w.append(..._([d,...u].join(`
`))),g.append(w)}s.push(g);continue}let k=[];for(;t<e.length&&e[t].trim()&&!(k.length&&T(e[t],e[t+1]));)k.push(e[t++].replace(/^\s+/,""));s.push(l("p",{},x(k.join(`
`))))}return s}function O(a){let e="";try{e=localStorage.getItem(j)??R}catch{e=R}let s=P({value:e,"aria-label":o("Markdown text"),placeholder:o("Write Markdown here")}),t=l("article",{class:"md","aria-label":o("Preview")}),n=0,r=()=>{t.replaceChildren(..._(s.value));try{localStorage.setItem(j,s.value)}catch{}};s.addEventListener("input",()=>{clearTimeout(n),n=setTimeout(r,120)});let k=(i,u=i,I="text")=>()=>{let w=s.selectionStart,S=s.selectionEnd,b=s.value.slice(w,S)||I;s.setRangeText(i+b+u,w,S,"select"),s.setSelectionRange(w+i.length,w+i.length+b.length),s.focus(),r()},c=i=>()=>{let u=s.value.lastIndexOf(`
`,s.selectionStart-1)+1;s.setRangeText(i,u,u,"end"),s.focus(),r()},m=()=>((/^#\s+(.+)$/m.exec(s.value)||[])[1]||"document").trim(),f=i=>m().replace(/[^\w\- ]+/g,"").trim().replace(/\s+/g,"-").toLowerCase().slice(0,60)+"."+i||"document."+i,g=()=>`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>`+m().replace(/[<&>"]/g,i=>({"<":"&lt;","&":"&amp;",">":"&gt;",'"':"&quot;"})[i])+`</title>
<style>body{font:16px/1.6 system-ui,sans-serif;max-width:760px;margin:40px auto;padding:0 20px;color:#1a1917}code{font:.9em ui-monospace,monospace;background:#f3f1ec;padding:1px 5px;border-radius:5px}pre{background:#f3f1ec;padding:12px;border-radius:8px;overflow:auto}pre code{padding:0}blockquote{margin:0;padding:2px 14px;border-left:3px solid #ccc;color:#555}table{border-collapse:collapse}th,td{border:1px solid #ccc;padding:6px 10px}li.task{list-style:none}</style></head><body>
`+t.innerHTML+`
</body></html>
`,p=l("input",{type:"file",accept:".md,.markdown,.txt,text/markdown,text/plain",class:"sr","aria-label":o("Open a Markdown file"),onChange:async()=>{let i=p.files[0];i&&(s.value=await i.text(),r(),M(o("Opened {name}",{name:i.name}))),p.value=""}}),d=l("div",{class:"row noprint"},h(o("Bold"),{small:!0,onClick:k("**")}),h(o("Italic"),{small:!0,onClick:k("*")}),h(o("Heading"),{small:!0,onClick:c("## ")}),h(o("List"),{small:!0,onClick:c("- ")}),h(o("Link"),{small:!0,onClick:k("[","](https://)",o("link text"))}),h(o("Code"),{small:!0,onClick:k("`")}),h(o("Quote"),{small:!0,onClick:c("> ")})),v=l("div",{class:"row noprint"},p,h(o("Open File"),{icon:"upload",onClick:()=>p.click()}),h(o("Save .md"),{icon:"download",onClick:()=>E(new Blob([s.value],{type:"text/markdown"}),f("md"))}),h(o("Save .html"),{icon:"download",onClick:()=>E(new Blob([g()],{type:"text/html"}),f("html"))}),h(o("Print or PDF"),{icon:"filepdf",primary:!0,onClick:()=>{document.body.classList.add("md-print");let i=()=>{document.body.classList.remove("md-print"),window.removeEventListener("afterprint",i)};window.addEventListener("afterprint",i),window.print(),setTimeout(i,1e3)}}),h(o("Clear"),{ghost:!0,onClick:()=>{confirm(o("Clear the text? This cannot be undone."))&&(s.value="",r())}}));return a.append(C(v,l("p",{class:"hint noprint",text:o("Your text is kept in this browser until you clear it. Pictures show as links, so nothing is loaded from other websites.")})),l("div",{class:"mdgrid"},C(d,s),C(t))),r(),()=>clearTimeout(n)}export{_ as blocks,O as default,x as inline};
