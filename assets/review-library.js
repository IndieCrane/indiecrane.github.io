const reviewAssetRoot=new URL('../',document.currentScript.src);
window.mountCraneReviews=async()=>{
  const pageMain=document.querySelector('main[data-page="reviews"]');if(!pageMain||pageMain.dataset.mounted)return;pageMain.dataset.mounted='true';
  const $=s=>pageMain.querySelector(s),el=(t,text)=>{const n=document.createElement(t);if(text!==undefined)n.textContent=text;return n;};
  const params=new URLSearchParams(location.search);let saved=[],samples=[],rendered=[],contentIndex=null,page=Math.max(1,Number(params.get("page"))||1),pageCount=1;
  const localMode=false;
  const siteRoot=reviewAssetRoot;
  let staticData;
  async function api(path,data){
    if(!localMode){
      staticData??=fetch(new URL("assets/public-reviews.json",siteRoot)).then(r=>{if(!r.ok)throw Error("测评内容加载失败，请稍后刷新。");return r.json();});
      const entries=await staticData;
      if(path==="admin/cms")return {state:{articles:entries.map(x=>x.item)}};
      if(path==="admin/review-import")return {records:[]};
      if(path==="admin/content-index")return entries;
      if(path==="admin/render-content"){
        const found=entries.find(x=>x.item.id===data.id);
        if(found)return found.result;
        if(data.placeholder)return {html:"<p>测评待补充</p>",summary:"",indexText:"",warnings:[]};
      }
      throw Error("此功能需要站主管理后台。");
    }
    const r=await fetch("/api/"+path,{method:data===undefined?"GET":"POST",headers:data===undefined?{}:{"Content-Type":"application/json"},body:data===undefined?undefined:JSON.stringify(data)});
    if(!r.ok)throw Error(r.status===401?"请先到站主后台登录，再打开前台预览。":"内容读取失败，请返回后台重试。");
    return r.json();
  }
  function safe(value,image=false){if(typeof value!=="string")return "";if(image&&/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value))return value;if(image&&value.startsWith("/assets/")&&!value.includes(".."))return value;try{const u=new URL(value);return ["http:","https:"].includes(u.protocol)?u.href:"";}catch{return "";}}
  function cover(value,title){const src=safe(value,true);if(!src){const fallback=el("div",title+" · 封面待补充");fallback.className="cover-missing";return fallback;}const img=el("img");img.src=src;img.alt=title;img.loading="lazy";img.addEventListener("load",()=>{if(img.naturalWidth>img.naturalHeight)img.classList.add("cover-landscape-source");});img.addEventListener("error",()=>img.replaceWith(cover("",title)),{once:true});return img;}
  function card(record){const x=record.item,r=record.result,a=el("a");a.className="review-card";a.href=new URL("feedback/review-library.html",siteRoot).href+"?id="+encodeURIComponent(x.id)+(record.sample?"&sample=1":"")+"&source="+$("#library-source").value+"&returnPage="+page+"&returnQuery="+encodeURIComponent($("#review-search").value);a.append(cover(x.game?.portrait||x.cover,x.game?.name||x.title),el("h2",x.title));const meta=el("p",(x.game?.verdict||x.category||"随笔")+(localMode?(" · "+(record.sample?"样例":x.status==="published"?"本地已展示":"草稿")):""));meta.className="review-meta";const excerpt=el("p",r.summary.replace(/https?:\/\/\S+/g,"").replace(/\s+/g," ").trim().slice(0,72)||"这篇内容含有剧透，请进入详情阅读。");excerpt.className="review-excerpt";a.append(meta,excerpt);return a;}
  // The initial import/review metadata maintenance happened before 2026-12-24.
  // Preserve its established order; later published/edited reviews move to the front.
  const importCutoff=Date.parse("2026-12-24T00:00:00+08:00");
  function recentReviewUpdate(record){
    const updated=Date.parse(record.item.updated||"");
    return Number.isFinite(updated)&&updated>=importCutoff?updated:0;
  }
  function filter(reset=false){
    if(reset)page=1;
    const query=$("#review-search").value.toLowerCase(),grid=$("#review-grid");
    const verdict=$("#review-verdict").value;
    const matching=rendered.filter(record=>(!verdict||record.item.game?.verdict===verdict)&&(record.item.title+" "+record.result.indexText).toLowerCase().includes(query)).sort((a,b)=>recentReviewUpdate(b)-recentReviewUpdate(a));
    pageCount=Math.max(1,Math.ceil(matching.length/15));page=Math.min(pageCount,Math.max(1,Math.trunc(page)||1));
    grid.replaceChildren(...matching.slice((page-1)*15,page*15).map(card));
    if(!matching.length)grid.textContent="暂无匹配的内容。";
    $("#page-information").textContent=matching.length?("第 "+page+" / "+pageCount+" 页 · 共 "+matching.length+" 款"):"共 0 款";
    $("#page-prev").disabled=page===1;$("#page-next").disabled=page===pageCount;
    $("#page-input").max=String(pageCount);$("#page-input").value=String(page);$("#page-input").setCustomValidity("");
    const numbers=$("#page-numbers");numbers.replaceChildren();
    const choices=new Set([1,pageCount,page-1,page,page+1]);if(page===1)choices.add(3);if(page===pageCount)choices.add(pageCount-2);
    let previous=0;
    for(const n of [...choices].filter(x=>x>=1&&x<=pageCount).sort((a,b)=>a-b)){
      if(previous&&n>previous+1)numbers.append(el("span","…"));
      const button=el("button",String(n));button.type="button";button.setAttribute("aria-label","第 "+n+" 页");
      if(n===page)button.setAttribute("aria-current","page");
      button.onclick=()=>goPage(n);numbers.append(button);previous=n;
    }
    const url=new URL(location.href);url.searchParams.set("page",String(page));url.searchParams.set("source",$("#library-source").value);
    if(query)url.searchParams.set("q",$("#review-search").value);else url.searchParams.delete("q");
    history.replaceState(null,"",url);
  }
  function goPage(n){page=n;filter();$("#review-grid").scrollIntoView?.({block:"start",behavior:"auto"});}

  async function catalogue(){const source=$("#library-source").value;const list=source==="samples"?samples:saved.filter(x=>source==="published"?x.status==="published":!["deleted","archived"].includes(x.status));const key=source;$("#reader-status").textContent="正在整理存档…";if(source==="samples"){rendered=await Promise.all(list.map(async item=>({item,result:await api("admin/render-content",item),sample:true})));}else{contentIndex??=await api("admin/content-index");const ids=new Set(list.map(x=>x.id));rendered=contentIndex.filter(x=>ids.has(x.item.id)).map(x=>({...x,sample:false}));}if($("#library-source").value!==key)return;$("#reader-status").textContent="";filter();}
  async function detail(x,sample){$("#detail").hidden=false;$("#catalogue").hidden=true;$("#reader-status").textContent="";pageMain.dataset.contentId=x.placeholder?"":x.id;document.title=x.title+" — Crane's Save File";$("#detail-title").textContent=x.title;$("#detail-state").textContent=x.placeholder?"测评待补充":sample?"样例 · 未导入":x.status==="published"?(localMode?"本地已展示":"游戏测评"):"草稿预览";const image=x.cover||x.game?.landscape;$("#landscape-wrap").append(cover(image,x.game?.name||x.title));const info=x.game||{};for(const [label,value]of [["游戏",info.name],["撰写时间",info.written||x.date],["原测评编辑时间",info.edited],["网站编辑时间",x.updated?new Date(x.updated).toLocaleString():null],["游玩时长",info.hours],["评价",info.verdict]]){if(value)$("#game-information").append(el("dt",label),el("dd",value));}for(const [label,url]of [["Steam 商店",info.steam],...(info.vndbLinks?.length?info.vndbLinks.map(x=>[info.vndbLinks.length>1?"VNDB · "+x.title:"VNDB",x.url]):[["VNDB",info.vndb]]),["Steam 原测评",info.reviewUrl||x.imported?.url]]){const href=safe(url);if(!href)continue;const a=el("a",label+" ↗");a.href=href;a.target="_blank";a.rel="noopener noreferrer";$("#game-links").append(a);}$("#review-tags").textContent=(x.tags||[]).map(t=>"#"+t).join("  ");const result=await api("admin/render-content",x);$("#review-body").innerHTML=result.html.replace(/<br>\n<br>\n/g,'<br><span class="content-paragraph-gap" aria-hidden="true"></span>');for(const a of $("#review-body").querySelectorAll("a[href]")){a.target="_blank";a.rel="noopener noreferrer";}$("#back-library").href=new URL("feedback/review-library.html",siteRoot).href+"?"+new URLSearchParams({source:params.get("source")||(sample?"samples":"saved"),page:params.get("returnPage")||"1",q:params.get("returnQuery")||""});}
  $("#review-search").value=params.get("q")||"";
  
  try{const [state,imports]=await Promise.all([api("admin/cms"),api("admin/review-import")]);if(!pageMain.isConnected)return;saved=state.state.articles;samples=imports.records;const id=params.get("id"),appid=params.get("appid"),game=params.get("game");
if(id){const sample=params.get("sample")==="1";const x=(sample?samples:saved).find(x=>x.id===id);if(!x||x.status==="deleted")throw Error("这篇内容不存在或已移入回收站。");await detail(x,sample);}
else if(appid||game){
 const normalize=s=>String(s||"").normalize("NFKC").toLowerCase().replace(/[\s.,:!！。，：’'_-]/g,"");
 const matches=saved.filter(x=>!["deleted","archived"].includes(x.status)&&x.type==="review");
 const x=(appid?matches.find(x=>String(x.game?.appid)===appid):null)??matches.find(x=>normalize(x.game?.name)===normalize(game)||normalize(x.title)===normalize(game));
 if(x)await detail(x,false);
 else{
  const store=safe(params.get("store")),portrait=safe(params.get("cover"),true);
  const placeholder={id:"pending",title:game||"游戏测评",placeholder:true,type:"review",status:"draft",format:"markdown",body:"测评待补充",game:{name:game||"",portrait,landscape:portrait,steam:store.includes("steampowered.com/")?store:"",vndb:store.includes("vndb.org/")?store:""}};
  await detail(placeholder,false);
 }
}else{$("#catalogue").hidden=false;$("#library-source").value=["saved","published"].includes(params.get("source"))?params.get("source"):"saved";await catalogue();}}catch(e){$("#reader-status").textContent=e.message;const a=el("a","打开站主后台 →");a.href="https://crane-feedback.crane-save-file.workers.dev/admin/studio";$("#reader-status").append(el("br"),a);}
  $("#review-verdict").onchange=()=>filter(true);
  $("#review-search").oninput=()=>filter(true);
  $("#library-source").onchange=()=>{page=1;catalogue().catch(e=>$("#reader-status").textContent=e.message);};
  $("#page-prev").onclick=()=>goPage(page-1);$("#page-next").onclick=()=>goPage(page+1);
  $("#page-input").oninput=()=>$("#page-input").setCustomValidity("");
  $("#page-jump").onsubmit=e=>{e.preventDefault();const n=Number($("#page-input").value);if(!Number.isInteger(n)||n<1||n>pageCount){$("#page-input").setCustomValidity("请输入 1 到 "+pageCount+" 的整数页码。");$("#page-input").reportValidity();return;}goPage(n);};
};
document.addEventListener('site:page',()=>window.mountCraneReviews());window.mountCraneReviews();
