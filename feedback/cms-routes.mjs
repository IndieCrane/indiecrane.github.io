import originalVerdicts from "./steam-original-verdicts.mjs";
import {Repository,GitHubError} from "./github-live.mjs";
import {renderContent,publicEntry} from "./content-renderer.mjs";
const fail=(status,message)=>{throw new GitHubError(status,message);};
const envelope=x=>({...x,version:x.revision});
function validate(state){
 if(!state||!Array.isArray(state.articles)||state.articles.length>500)fail(400,"内容格式不正确");
 const ids=new Set(),keys=new Set();
 for(const x of state.articles){
  if(!x||typeof x.id!=="string"||!/^[a-zA-Z0-9_-]{1,100}$/.test(x.id)||ids.has(x.id)||typeof x.title!=="string"||x.title.length>150||typeof x.body!=="string"||x.body.length>200000||!["draft","modified","published","archived","deleted"].includes(x.status)||!["bbcode","markdown"].includes(x.format))fail(400,"内容字段、状态或标识不正确");
  ids.add(x.id);
  if(x.imported?.key){if(keys.has(x.imported.key))fail(400,"相同测评不能重复导入");keys.add(x.imported.key);}
 }
 return state;
}
function merged(current,proposed){
 validate(proposed);
 const next=structuredClone(proposed);
 if(current.toolProject && !next.toolProject)next.toolProject=current.toolProject;
 next.schemaVersion=1;next.published=current.published||{};next.preview=current.preview||null;next.lastPublication=current.lastPublication||null;
 for(const x of next.articles){
  const old=current.articles.find(y=>y.id===x.id);
  if(old?.imported)x.imported={...old.imported,verdict:old.imported.verdict||originalVerdicts[old.id]||old.game?.verdict||""};
  x.history=[]; // Full snapshots are preserved in Git, not duplicated inside every save.
  if(["deleted","archived"].includes(x.status))continue;
  if(!old||!current.published?.[x.id])x.status="draft";
  else {const comparable=v=>{
    const normalize=value=>Array.isArray(value)?value.map(normalize):value&&typeof value==="object"?Object.fromEntries(Object.keys(value).sort().filter(k=>value[k]!==""&&value[k]!==undefined&&value[k]!==null).map(k=>[k,normalize(value[k])])):value;
    return normalize(Object.fromEntries(["id","title","type","format","category","date","cover","tags","body","game"].filter(k=>v[k]!==undefined&&v[k]!=="").map(k=>[k,v[k]])));
   };const same=JSON.stringify(comparable(x))===JSON.stringify(comparable(old));x.status=same?old.status:"modified";}
 }
 return next;
}
export function buildPreview(state,ids){
 if(!Array.isArray(ids)||!ids.length||ids.length>500||new Set(ids).size!==ids.length)fail(400,"先选择内容");
 const approved={...(state.published||{})},titles=[];
 for(const id of ids){
  const item=state.articles.find(x=>x.id===id);if(!item)fail(400,"所选内容不存在");
  titles.push(item.title);
  if(["deleted","archived"].includes(item.status))delete approved[id];
  else approved[id]=publicEntry(item);
 }
 // Never copy arbitrary state fields or old renderer/source fields to public output.
 const rows=Object.values(approved).map(entry=>{
  const clean=publicEntry({...entry.item,body:"",format:"bbcode"});
  clean.result={html:String(entry.result?.html||""),summary:String(entry.result?.summary||""),indexText:String(entry.result?.indexText||""),warnings:[]};
  return clean;
 });
 return {rows,titles};
}
export async function parseExport(source){
 if(typeof source!=="string"||source.length>2000000)fail(400,"导出文件格式或大小不正确");
 const records=[],warnings=[],seen=new Set(),fence=String.fromCharCode(96).repeat(3);

 // Split by the export's level-two numbered headings, preserving all original body text.
 const chunks=source.replace(/\r\n/g,"\n").split(/^## \d+\. /m).slice(1);
 for(const chunk of chunks){
  const at=chunk.indexOf("\n"),title=chunk.slice(0,at),block=chunk.slice(at+1);
  const body=block.match(new RegExp("^"+fence+"text\\n([\\s\\S]*?)\\n"+fence+"\\s*$","m"));
  if(!body){warnings.push(title+"：未找到原文，已跳过");continue;}
  const appid=block.match(/\/recommended\/(\d+)\//)?.[1]||"";
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(title+"\n"+body[1]))),x=>x.toString(16).padStart(2,"0")).join("");
  const key=appid?"steam:"+appid:"text:"+hash.slice(0,24);
  if(seen.has(key)){warnings.push(title+"：重复，已跳过");continue;}seen.add(key);
  const field=name=>block.match(new RegExp("\\*\\*"+name+"：\\*\\* (.+)"))?.[1]||"";
  const date=field("发布"),dates=date.match(/^(.*?)（最后编辑：(.*?)）$/);
  records.push({id:appid?"steam-"+appid:"review-"+hash.slice(0,24),title,type:"review",format:"bbcode",category:"游戏测评",body:body[1],date:"",cover:"",status:"draft",history:[],tags:[],imported:{key,source:body[1],date,verdict:field("态度")},game:{name:title,appid,steam:appid?"https://store.steampowered.com/app/"+appid+"/":"",reviewUrl:appid?"https://steamcommunity.com/id/IndiePixel/recommended/"+appid+"/":"",written:dates?dates[1]:date,edited:dates?.[2]||"",hours:field("游戏时长"),verdict:field("态度")}});
 }
 if(!chunks.length)warnings.push("未识别到原始 Steam MD 导出格式。");
 return {records,warnings};
}
export async function cmsRoute(request,url,env,readBody){
 const route=url.pathname.slice("/admin/api/cms/".length),methods={"publish-tool":"POST",status:"GET",deployment:"GET",repositories:"GET",content:"GET",history:"GET",initialize:"POST",save:"POST",restore:"POST","preview-status":"GET",render:"POST",import:"POST","publish-preview":"POST","commit-preview":"POST",publish:"POST"};
 const reply=(data,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"}});
 if(!methods[route])return reply({error:"missing"},404);
 if(request.method!==methods[route])return reply({error:"method"},405);
 if(route==="status")return reply({configured:!!env.GITHUB_CONTENT_TOKEN,worker:"crane-feedback",privateRepository:"IndieCrane/cranes-save-file-content",privateBranch:"main",publicRepository:"IndieCrane/indiecrane.github.io",publicBranch:"cms-preview",productionPublishing:"manual-confirmation-only"});
 try{
  const repo=new Repository({token:env.GITHUB_CONTENT_TOKEN}),pub=()=>new Repository({token:env.GITHUB_CONTENT_TOKEN,privateContent:false});
  if(route==="repositories"){const values=await Promise.all([repo.api("GET",""),pub().api("GET","")]);return reply(values.map(x=>({repository:x.full_name,private:x.private,defaultBranch:x.default_branch})));}
  if(route==="content")return reply(envelope(await repo.read()));
  if(route==="deployment"){
   const current=await repo.read(),publication=current.state.lastPublication;
   if(!publication)return reply({stage:"none",message:"尚无可核验的发布记录"});
   try{
    const response=await fetch("https://indiecrane.github.io/assets/publication.json?check="+crypto.randomUUID(),{headers:{"Cache-Control":"no-cache"},signal:AbortSignal.timeout(12000)});
    const marker=response.ok?await response.json():null;
    if(marker?.id===publication.id)return reply({stage:"live",revision:publication.revision,message:"已上线：已从正式网站核验此次发布标记。"});
    return reply({stage:Date.now()-Date.parse(publication.createdAt)>600000?"unconfirmed":"deploying",revision:publication.revision,message:"已提交，尚未从正式网站确认此次更新。"});
   }catch{return reply({stage:"check-failed",revision:publication.revision,message:"部署核验暂时失败；内容已提交，私有草稿仍保留，可稍后重查。"});}
  }
  if(route==="history")return reply((await repo.history()).map(x=>({...x,version:x.revision})));
  if(route==="preview-status")return reply(await pub().head());
  const data=await readBody(request,6000000);
  const allowed={"publish-tool":["version","confirmation"],render:["item"],import:["source"],"publish-preview":["version","ids"],"commit-preview":["version","ids","publicVersion"],publish:["version","ids","productionVersion","confirmation"]}[route]||["version","state","revision"];
  if(Object.keys(data).some(k=>!allowed.includes(k)))fail(400,"不允许指定仓库、分支或文件路径");
  if(route==="render")return reply(renderContent(data.item||{}));
  if(route==="import")return reply(await parseExport(data.source));
  if(route==="initialize")return reply(envelope(await repo.initializePrivate(validate(data.state))));
  const current=await repo.read();if(current.revision!==data.version)fail(409,"其他窗口已更新，请重新加载后合并；当前编辑未覆盖远程内容");
  if(route==="publish-tool"){
   if(data.confirmation!=="确认发布工具")fail(400,"请确认工具版本");
   const tool=current.state.toolProject;
   if(!tool)fail(400,"请先保存工具");
   const clean={};
   for(const key of ["title","module","version","tag","zip","zh","en"]){
    const value=tool[key];
    if(typeof value!=="string"||!value.trim()||value.length>400)fail(400,"工具资料不完整");
    clean[key]=value.trim();
   }
   if(!/^[a-zA-Z0-9._-]+$/.test(clean.tag)||!/^[-a-zA-Z0-9._]+[.]zip$/.test(clean.zip))fail(400,"版本标签或附件名称不正确");
   const release=await fetch("https://api.github.com/repos/IndieCrane/ChoiceOfGames-Plus/releases/tags/"+encodeURIComponent(clean.tag),{headers:{"User-Agent":"CraneSaveFile"}});
   if(!release.ok)fail(502,"无法核验 Release，请保留草稿稍后重试");
   const info=await release.json();
   if(info.draft||!info.assets.some(x=>x.name===clean.zip&&x.state==="uploaded"))fail(400,"未找到对应 ZIP 附件");
   const target=new Repository({token:env.GITHUB_CONTENT_TOKEN,privateContent:false,production:true});
   target.file="assets/tools.json";
   const head=await target.head();
   const written=await target.write(head.revision,clean,"CMS update CoG Plus");
   return reply({revision:written.revision,message:"工具更新已提交，请等待网站部署。"});
  }
  if(route==="restore"){
   const old=await repo.readAt(data.revision),state=merged(current.state,old);
   const saved=await repo.write(data.version,state,"CMS restore "+data.revision.slice(0,12));
   return reply(envelope({...saved,state}));
  }
  if(route==="save"){
   const state=merged(current.state,data.state),saved=await repo.write(data.version,state,"CMS save private content");
   return reply(envelope({...saved,state}));
  }
  const preview=buildPreview(current.state,data.ids),publicRepo=pub();
  if(route==="publish-preview"){
   let publicVersion=null;try{publicVersion=(await publicRepo.head()).revision;}catch(e){if(e.status!==404)throw e;}
   const productionVersion=(await new Repository({token:env.GITHUB_CONTENT_TOKEN,privateContent:false,production:true}).head()).revision;
   return reply({version:current.revision,ids:data.ids,titles:preview.titles,count:preview.rows.length,publicVersion,productionVersion,target:"cms-preview",production:false});
  }
  if(route==="publish"){
   if(data.confirmation!=="确认更新正式网站")fail(400,"正式发布需要明确确认");
   const production=new Repository({token:env.GITHUB_CONTENT_TOKEN,privateContent:false,production:true});
   const existing=await production.read();
   if(existing.revision!==data.productionVersion)fail(409,"正式网站已更新，请重新生成发布预览");
   const liveState={...current.state,published:Object.fromEntries(existing.state.map(x=>[x.item.id,x]))};
   const final=buildPreview(liveState,data.ids);
   const publication={id:crypto.randomUUID(),createdAt:new Date().toISOString()};
   const written=await production.write(data.productionVersion,final.rows,"CMS publish selected content",publication);
   const state=structuredClone(current.state);state.lastPublication={...publication,revision:written.revision};state.published=Object.fromEntries(final.rows.map(x=>[x.item.id,x]));
   for(const x of state.articles)if(data.ids.includes(x.id)&&!["deleted","archived"].includes(x.status))x.status="published";
   try{
    const saved=await repo.write(current.revision,state,"CMS record publication "+written.revision.slice(0,12));
    return reply(envelope({...saved,state,production:true,publicRevision:written.revision,message:"正式内容已提交，GitHub Pages 正在更新。"}));
   }catch{
    return reply({error:"publication_partial",message:"公开文件已提交，但私有发布记录未保存。草稿仍保留；请重新加载核对，不要反复点击发布。",publicRevision:written.revision},502);
   }
  }
  let head;
  try{head=await publicRepo.head();}catch(e){if(e.status!==404)throw e;head=await publicRepo.ensurePreviewBranch();}
  if(data.publicVersion&&data.publicVersion!==head.revision)fail(409,"预览分支已更新，请重新生成发布预览");
  const written=await publicRepo.write(head.revision,preview.rows,"CMS preview selected content");
  return reply({version:current.revision,state:current.state,previewRevision:written.revision,production:false,message:"已提交 cms-preview；正式网站未改变。"});
 }catch(error){
  if(error instanceof GitHubError)return reply({error:!env.GITHUB_CONTENT_TOKEN?"github_not_configured":"github_request_failed",message:error.message},error.status);
  if([400,413,415].includes(error.status))return reply({error:"invalid_input",message:"请求格式不正确或内容过大；尚未保存。"},error.status);
  return reply({error:"github_unavailable",message:"操作未确认成功，请保留当前编辑并重新加载核对。"},502);
 }
}
