const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export function renderContent(item){
 const source=String(item.body??"");if(source.length>200000)throw Error("正文过长");let input=source;
 if(item.format==="markdown")input=input.replace(/^---+\s*$/gm,"[hr]").replace(/^(#{1,3})\s+(.+)$/gm,(_,h,t)=>"[h"+h.length+"]"+t+"[/h"+h.length+"]").replace(/^>\s?(.*)$/gm,"[quote]$1[/quote]").replace(/(?:^[-*] .*(?:\n|$))+/gm,m=>"[list]"+m.trim().split("\n").map(x=>"[*]"+x.slice(2)).join("")+"[/list]").replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,"[url=$2]$1[/url]").replace(/\*\*([^*]+)\*\*/g,"[b]$1[/b]").replace(/~~([^~]+)~~/g,"[strike]$1[/strike]").replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g,"[i]$1[/i]");
 const root={tag:"root",children:[]},stack=[root],warnings=[];let cursor=0,damaged=false;
 const warn=(pos,message)=>warnings.push({line:input.slice(0,pos).split("\n").length,message});
 const tokens=/\[(\/?)(b|i|u|strike|spoiler|url|quote|h1|h2|h3|list|\*|hr)(?:=([^\]\n]*))?\]/gi;
 for(const m of input.matchAll(tokens)){
  stack.at(-1).children.push(input.slice(cursor,m.index));cursor=m.index+m[0].length;const tag=m[2].toLowerCase();
  if(m[1]){const i=stack.findLastIndex(x=>x.tag===tag);if(i<1){warn(m.index,"无对应开始标签："+tag);if(tag==="spoiler")damaged=true;stack.at(-1).children.push(m[0]);}else{if(i!==stack.length-1&&tag!=="list")warn(m.index,"交叉标签需要校对");stack.length=i;}}
  else{if(tag==="*"&&stack.at(-1).tag==="*")stack.pop();if(stack.length>100)throw Error("标签嵌套过深");const n={tag,arg:m[3],children:[],pos:m.index};stack.at(-1).children.push(n);if(tag!=="hr")stack.push(n);}
 }
 stack.at(-1).children.push(input.slice(cursor));
 for(const n of stack.slice(1))if(n.tag!=="*"){warn(n.pos,"未闭合标签："+n.tag);if(n.tag==="spoiler")damaged=true;}
 if(/\[\s*\/?\s*spoiler\b/i.test(input.replace(tokens,"")))damaged=true;
 if(damaged){root.children=[{tag:"spoiler",children:[source]}];warn(0,"剧透标签异常，全文暂以黑幕保护");}
 function plain(n,hide=true){if(typeof n==="string")return n;if(hide&&n.tag==="spoiler")return " ";return n.children.map(x=>plain(x,hide)).join("")+(["quote","list","*","hr","h1","h2","h3"].includes(n.tag)?"\n":"");}
 function html(n,inline=false,inside=false){
  if(typeof n==="string")return esc(n).replace(/\n/g,"<br>\n");
  const tag=n.tag,spoiler=tag==="spoiler",inner=n.children.map(x=>html(x,inline||spoiler,inside||spoiler)).join("");
  if(tag==="root")return inner;
  if(spoiler)return inside?inner:'<span class="steam-spoiler" role="button" tabindex="0" aria-expanded="false" aria-label="显示剧透" data-locked="false"><span class="spoiler-content" aria-hidden="true">'+inner+"</span></span>";
  const mapped={b:"strong",i:"em",u:"u",strike:"del"};if(mapped[tag])return "<"+mapped[tag]+">"+inner+"</"+mapped[tag]+">";
  if(tag==="url"){const address=(n.arg||plain(n,false)).trim().replace(/^"|"$/g,"");try{const u=new URL(address);if(!["http:","https:"].includes(u.protocol)||/[\u0000-\u0020]/.test(address))return inner;}catch{return inner;}return '<a '+(inside?"data-spoiler-href":"href")+'="'+esc(address)+'" target="_blank" rel="noopener noreferrer">'+inner+"</a>";}
  if(tag==="hr")return inline?'<span class="bb-rule"> — </span>':"<hr>";
  const element=tag==="quote"?(inline?"span":"blockquote"):tag==="list"?(inline?"span":n.arg?"ol":"ul"):tag==="*"?(inline?"span":"li"):/^h[123]$/.test(tag)?(inline?"span":"h"+(Number(tag[1])+1)):"span";
  return "<"+element+' class="'+(tag==="quote"?"bb-quote":/^h/.test(tag)?"bb-heading":"bb-list-item")+'">'+(tag==="quote"&&n.arg?'<span class="bb-author">'+esc(n.arg)+"：</span>":"")+inner+"</"+element+">";
 }
 const indexText=damaged?"":plain(root).replace(/\s+/g," ").trim();return {html:html(root),summary:indexText.slice(0,150)+(indexText.length>150?"…":""),indexText,warnings};
}
export function publicEntry(item){
 const meta={};for(const k of ["id","title","type","category","date","cover","updated"])if(typeof item[k]==="string")meta[k]=item[k];
 meta.tags=(item.tags||[]).filter(x=>typeof x==="string");meta.status="published";meta.game={};
 for(const k of ["name","appid","steam","reviewUrl","vndb","hours","verdict","written","edited","portrait","landscape"])if(typeof item.game?.[k]==="string")meta.game[k]=item.game[k];
 if(Array.isArray(item.game?.vndbLinks))meta.game.vndbLinks=item.game.vndbLinks.filter(x=>typeof x.url==="string"&&typeof x.title==="string").map(x=>({url:x.url,title:x.title}));
 const result=renderContent(item);return {item:meta,result};
}
