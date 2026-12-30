(async () => {
  "use strict";
  const $=s=>document.querySelector(s), el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
  const form=$("#editor"), message=$("#status");
  let state={articles:[],categories:["游戏测评","个人文章","碎碎念","随笔"]},version=0,selected=null,panel="dashboard",kind="review",dirty=false,candidates=[],renderSeq=0,saving=false;
  const selectedEntries=new Set();
  const names={draft:"草稿",published:"已发布",modified:"修改中",archived:"归档",deleted:"回收站"};
  const item=()=>state.articles.find(x=>x.id===selected);
  async function api(path,data){
    const routes={"tools":"cms/publish-tool","admin/cms":data===undefined?"cms/content":"cms/save","admin/render-content":"cms/render","admin/review-import":"cms/import","admin/publish-preview":"cms/publish-preview","admin/mock-publish":"cms/commit-preview","admin/publish-production":"cms/publish","admin/deployment":"cms/deployment","admin/content-history":"cms/history","admin/restore-content":"cms/restore","admin/comments":"comments","admin/logout":"logout","login":"login"};
    if(path==="login")data={key:data.password};
    if(path==="admin/render-content")data={item:data};
    const response=await fetch("/admin/api/"+routes[path],{method:data===undefined?"GET":"POST",headers:data===undefined?{}:{"Content-Type":"application/json"},body:data===undefined?undefined:JSON.stringify(data)});
    const raw=await response.text();let payload;
    try{payload=JSON.parse(raw);}catch{throw Error("服务器返回异常页面（HTTP "+response.status+"），未确认成功。请保留当前编辑后重试。");}
    if(!response.ok)throw Error(response.status===401?"请先使用原有站主密钥登录。":payload.message||"操作失败；请保留当前编辑重试。");
    return payload;
  }
  function safeImage(value){if(typeof value!=="string")return "";if(/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value))return value;if(value.startsWith("/assets/")&&!value.includes(".."))return "https://indiecrane.github.io"+value;try{const u=new URL(value);return ["https:","http:"].includes(u.protocol)?u.href:"";}catch{return "";}}
  function notify(text){message.textContent=text;}
  function leave(){return !dirty||confirm("放弃尚未保存的修改？");}
  function setPanel(next,force=false){if(!force&&!leave())return false;dirty=false;panel=next;for(const n of document.querySelectorAll(".workspace-panel"))n.hidden=true;$("#"+(next==="reviews"||next==="articles"?"listing":next)).hidden=false;for(const n of document.querySelectorAll("[data-panel]"))n.setAttribute("aria-current",n.dataset.panel===next?"page":"false");if(next==="reviews"||next==="articles"){kind=next==="reviews"?"review":"article";$("#list-title").textContent=kind==="review"?"游戏测评":"文章与随笔";renderList();}if(next==="dashboard")dashboard();return true;}
  function dashboard(){const list=state.articles.filter(x=>x.status!=="deleted");$("#stats").replaceChildren();for(const [label,count]of [["测评",list.filter(x=>x.type==="review").length],["文章随笔",list.filter(x=>x.type!=="review").length],["草稿",list.filter(x=>x.status==="draft").length],["待审核留言","…"]]){const a=el("article",label),b=el("strong",String(count));if(label==="待审核留言")b.id="pending-count";a.append(b);$("#stats").append(a);}api("admin/comments").then(x=>{if($("#pending-count"))$("#pending-count").textContent=x.pending;}).catch(()=>{if($("#pending-count"))$("#pending-count").textContent="—";});$("#recent").replaceChildren();for(const x of [...list].sort((a,b)=>(b.updated||"").localeCompare(a.updated||"")).slice(0,5)){const b=el("button",x.title+" · "+names[x.status]);b.onclick=()=>openEditor(x.id);$("#recent").append(b);}if(!list.length)$("#recent").textContent="还没有内容。可以先导入几篇测评，也可以从一篇随笔开始。";}
  function selectionCount(){for(const id of selectedEntries)if(!state.articles.some(x=>x.id===id&&x.status!=="deleted"))selectedEntries.delete(id);$("#selected-count").textContent="已选 "+selectedEntries.size+" 篇";$("#batch-publish").disabled=selectedEntries.size===0;}
  function renderList(){const list=$("#entry-list");list.replaceChildren();const query=$("#search").value.toLowerCase();for(const x of state.articles){if((x.type==="review")!==(kind==="review"))continue;const filter=$("#filter").value;if(filter?x.status!==filter:x.status==="deleted")continue;if(!(x.title+" "+(x.game?.name||"")+" "+(x.tags||[]).join(" ")).toLowerCase().includes(query))continue;const row=el("article");row.className="entry-row";const label=el("label"),check=el("input");check.type="checkbox";check.dataset.entry=x.id;check.checked=selectedEntries.has(x.id);check.disabled=x.status==="deleted";check.onchange=()=>{if(check.checked)selectedEntries.add(x.id);else selectedEntries.delete(x.id);selectionCount();};check.setAttribute("aria-label","选择 "+x.title);label.append(check);row.append(label);const image=safeImage(x.game?.portrait||x.cover);if(image){const img=el("img");img.src=image;img.alt="";row.append(img);}const copy=el("div");copy.className="entry-copy";copy.append(el("h3",x.title),el("p",names[x.status]+" · "+x.category),el("p",(x.game?.hours||"")+" "+(x.game?.written||x.date||"")));const b=el("button","编辑");b.onclick=()=>openEditor(x.id);row.append(copy,b);list.append(row);}if(!list.children.length)list.textContent="暂无符合条件的内容。";selectionCount();}
  function draft(){const x=structuredClone(item());if(!x)return null;Object.assign(x,{title:form.elements.title.value.trim(),date:form.elements.date.value.trim(),category:form.elements.category.value.trim(),tags:form.elements.tags.value.split(/[,，]/).map(s=>s.trim()).filter(Boolean),body:form.elements.body.value,format:form.elements.format.value});x.game={...(x.game||{})};for(const [name,key]of [["gameName","name"],["appid","appid"],["hours","hours"],["verdict","verdict"],["written","written"],["edited","edited"],["steam","steam"],["vndb","vndb"],["reviewUrl","reviewUrl"],["portrait","portrait"],["landscape","landscape"]])x.game[key]=form.elements[name].value.trim();return x;}
  function showView(view){for(const n of document.querySelectorAll("[data-view]"))n.setAttribute("aria-selected",String(n.dataset.view===view));for(const v of ["edit","effect","original"])$("#view-"+v).hidden=v!==view;if(view==="effect")renderEffect();if(view==="original")$("#view-original").textContent=item()?.imported?.source??"这篇内容没有导入原文；正文来自站主创作。";}
  async function renderEffect(){const seq=++renderSeq;try{const result=await api("admin/render-content",draft());if(seq!==renderSeq)return;$("#view-effect").innerHTML=result.html.replace(/<br>\n<br>\n/g,'<br><span class="content-paragraph-gap" aria-hidden="true"></span>');$("#warnings").replaceChildren(...result.warnings.map(x=>el("li","第 "+x.line+" 行 · "+x.message)));for(const a of $("#view-effect").querySelectorAll("a[href]")){a.target="_blank";a.rel="noopener noreferrer";}}catch(e){notify(e.message);}}
  function openEditor(id){if(!leave())return;selected=id;const x=item();setPanel("editor-panel",true);$("#editor-heading").textContent=x.type==="review"?"编辑测评":"编辑文章";$("#game-details").hidden=x.type!=="review";for(const k of ["title","date","category","body","format"])form.elements[k].value=x[k]||({format:"markdown"}[k]||"");form.elements.tags.value=(x.tags||[]).join("，");for(const [name,key]of [["gameName","name"],["appid","appid"],["hours","hours"],["verdict","verdict"],["written","written"],["edited","edited"],["steam","steam"],["vndb","vndb"],["reviewUrl","reviewUrl"],["portrait","portrait"],["landscape","landscape"]])form.elements[name].value=x.game?.[key]||"";$("#reader-link").href="https://indiecrane.github.io/feedback/review-library.html?id="+encodeURIComponent(x.id);$("#reader-link").hidden=!state.published?.[x.id];$("#restore").hidden=!["deleted","archived"].includes(x.status);$("#cover-preview").hidden=!safeImage(x.cover);if(safeImage(x.cover))$("#cover-preview").src=safeImage(x.cover);$("#history").replaceChildren();for(const snapshot of []){const b=el("button",(snapshot.saved||"历史版本")+" · 恢复为草稿");b.onclick=async()=>{if(!confirm("恢复这个历史版本为草稿？"))return;const backup=structuredClone(state);try{const restored=structuredClone(snapshot);delete restored.saved;Object.assign(x,restored,{status:"draft",history:x.history});await persist();openEditor(x.id);}catch(e){state=backup;notify(e.message);}};$("#history").append(b);}showView("edit");dirty=false;}
  async function persist(){const result=await api("admin/cms",{version,state});version=result.version;if(result.state)state=result.state;dirty=false;notify("已保存：私有内容仓库保存成功；正式网站未改变。");}
  async function save(status="draft",preview=false){if(saving||!form.reportValidity())return;const backup=structuredClone(state),edited=draft(),old=item();if(!edited)return;saving=true;for(const b of form.querySelectorAll(".studio-toolbar button"))b.disabled=true;try{const snapshot=structuredClone(old);delete snapshot.history;snapshot.saved=new Date().toLocaleString();edited.history=[snapshot,...(old.history||[])].slice(0,20);edited.status=status;edited.updated=new Date().toISOString();state.articles[state.articles.findIndex(x=>x.id===selected)]=edited;if(!state.categories.includes(edited.category))state.categories.push(edited.category);await persist();openEditor(edited.id);if(preview)showView("effect");}catch(e){state=backup;dirty=true;notify(e.message);}finally{saving=false;for(const b of form.querySelectorAll(".studio-toolbar button"))b.disabled=false;}}
  function newEntry(type){if(!leave())return;dirty=false;kind=type;const id=crypto.randomUUID();state.articles.unshift({id,title:type==="review"?"未命名测评":"未命名文章",type,format:type==="review"?"bbcode":"markdown",category:type==="review"?"游戏测评":"随笔",date:"",body:"",cover:"",status:"draft",game:{},history:[],tags:[]});openEditor(id);dirty=true;}
  function importRows(){const list=$("#import-list");list.replaceChildren();const keys=new Set(state.articles.map(x=>x.imported?.key).filter(Boolean));for(const x of candidates){const row=el("article");row.className="import-row";const label=el("label"),check=el("input");check.type="checkbox";check.dataset.candidate=x.id;check.disabled=keys.has(x.imported.key);check.setAttribute("aria-label","导入 "+x.title);label.append(check);const copy=el("div");copy.className="entry-copy";copy.append(el("h3",x.title),el("p",(check.disabled?"已导入 · ":"")+"原格式保留 · "+(x.game.written||"时间待补充")+" · "+(x.game.verdict||"评价待补充")));row.append(label,copy);list.append(row);}$("#import-message").textContent=candidates.length+" 篇可识别测评。勾选后导入草稿；已导入项自动禁用。";}
  async function loadSamples(){try{const result=await api("admin/review-import");candidates=result.records;importRows();}catch(e){notify(e.message);}}
  const toolDefaults={
  "title": "CoG Plus",
  "module": "CoG AI Translator",
  "version": "v0.2.1 Beta",
  "tag": "v0.2.1-beta",
  "zip": "CoG-AI-Translator-v0.2.1.zip",
  "zh": "为 ChoiceScript 网页游戏实时翻译剧情与选项，保留原文，随时切换和校对。",
  "en": "Translate ChoiceScript stories and choices as you play. Switch back to the original or revise a line at any time."
};
  $("#manage-cog").onclick=()=>{
    const dialog=el("dialog"),fields=el("form"),status=el("p");
    fields.append(el("h2","工具 / CoG Plus"));
    const initial=state.toolProject||toolDefaults;
    for(const [name,label] of Object.entries({title:"名称",module:"模块",version:"展示版本",tag:"Release 标签",zip:"ZIP 附件名",zh:"中文简介",en:"英文简介"})){
      const line=el("label",label),input=el(["zh","en"].includes(name)?"textarea":"input");
      input.name=name;input.value=initial[name];input.required=true;input.maxLength=400;line.append(input);fields.append(line);
    }
    const save=el("button","保存草稿"),publish=el("button","发布已保存版本"),close=el("button","关闭");
    close.type=publish.type="button";close.onclick=()=>dialog.close();
    fields.onsubmit=async event=>{
      event.preventDefault();save.disabled=publish.disabled=true;
      const previous=state.toolProject;
      try{state.toolProject=Object.fromEntries(new FormData(fields));await persist();status.textContent="工具草稿已保存";}
      catch(e){state.toolProject=previous;status.textContent=e.message;}
      finally{save.disabled=publish.disabled=false;}
    };
    publish.onclick=async()=>{
      if(!state.toolProject||JSON.stringify(Object.fromEntries(new FormData(fields)))!==JSON.stringify(state.toolProject)){status.textContent="请先保存当前版本";return;}
      if(!confirm("确认发布工具 "+state.toolProject.version+"？"))return;
      save.disabled=publish.disabled=true;
      try{status.textContent=(await api("tools",{version,confirmation:"确认发布工具"})).message;}
      catch(e){status.textContent=e.message;}
      finally{save.disabled=publish.disabled=false;}
    };
    fields.append(status,save,publish,close);dialog.append(fields);document.body.append(dialog);
    dialog.onclose=()=>dialog.remove();dialog.showModal();
  };
  async function load(){const result=await api("admin/cms");state=result.state;version=result.version;$("#login").hidden=true;$("#workspace").hidden=false;$("#logout").hidden=false;setPanel("dashboard",true);candidates=[];$("#import-list").replaceChildren();$("#import-message").textContent="当前已保存 "+state.articles.filter(x=>x.type==="review"&&x.status!=="deleted").length+" 篇测评。读取新的导出文件后，可选择新增内容。";}
  $("#login").onsubmit=async e=>{e.preventDefault();try{await api("login",{password:e.target.elements.password.value});e.target.reset();await load();notify("");}catch(e){notify(e.message);}};
  for(const b of document.querySelectorAll("[data-panel]"))b.onclick=()=>setPanel(b.dataset.panel);
  for(const b of document.querySelectorAll("[data-view]"))b.onclick=()=>showView(b.dataset.view);
  $("#start-import").onclick=()=>setPanel("importer");$("#start-article").onclick=()=>newEntry("article");$("#new").onclick=()=>newEntry(kind);$("#back").onclick=()=>setPanel(item()?.type==="review"?"reviews":"articles");
  $("#search").oninput=renderList;$("#filter").onchange=renderList;$("#load-samples").onclick=loadSamples;
  $("#select-imports").onclick=()=>{for(const n of document.querySelectorAll("[data-candidate]:not(:disabled)"))n.checked=true;};
  $("#import-file").onchange=async e=>{const file=e.target.files[0];if(!file)return;if(file.size>2_000_000){notify("请使用 2 MB 以内的原始 MD 文件。");return;}try{const result=await api("admin/review-import",{source:await file.text()});candidates=result.records;importRows();if(result.warnings.length)$("#import-message").textContent+= " "+result.warnings.join("；");}catch(error){notify(error.message);}};
  $("#import-selected").onclick=async()=>{const ids=new Set([...document.querySelectorAll("[data-candidate]:checked")].map(n=>n.dataset.candidate));if(!ids.size){notify("先勾选要导入的测评。");return;}const backup=structuredClone(state);try{const keys=new Set(state.articles.map(x=>x.imported?.key));let count=0;for(const x of candidates){if(!ids.has(x.id)||keys.has(x.imported.key))continue;const copy=structuredClone(x);copy.updated=new Date().toISOString();copy.status="draft";state.articles.unshift(copy);keys.add(copy.imported.key);count++;}if(!state.categories.includes("游戏测评"))state.categories.push("游戏测评");await persist();importRows();notify("已导入 "+count+" 篇草稿，可在“游戏测评”中编辑。没有公开发布。");}catch(e){state=backup;notify(e.message);}};
  $("#select-all-entries").onclick=()=>{for(const checkbox of document.querySelectorAll("[data-entry]:not(:disabled)")){checkbox.checked=true;selectedEntries.add(checkbox.dataset.entry);}selectionCount();};
  $("#clear-selected-entries").onclick=()=>{selectedEntries.clear();for(const checkbox of document.querySelectorAll("[data-entry]"))checkbox.checked=false;selectionCount();};
  $("#batch-publish").onclick=()=>publicationPreview([...selectedEntries]);
  let pendingPreview;
  async function publicationPreview(ids){
    try{
      if(!ids){await save(item()?.status||"draft");if(dirty)return;ids=[selected];}
      pendingPreview=await api("admin/publish-preview",{version,ids});
      $("#publish-output").textContent="所选 "+pendingPreview.ids.length+" 篇：\n"+pendingPreview.titles.join("\n")+"\n\n目标：公开仓库 cms-preview 分支。正式网站不会更新。";$("#publish-result").textContent="";
      $("#publish-dialog").showModal();
    }catch(e){notify(e.message);}
  }
  let deploymentTimer;
  async function checkDeployment(){
    const r=await api("admin/deployment");
    const labels={live:"已上线",deploying:"部署中",unconfirmed:"部署尚未确认",none:"暂无发布记录","check-failed":"部署核验失败"};
    notify((labels[r.stage]||r.stage)+"："+r.message);return r.stage;
  }
  function watchDeployment(){
    clearTimeout(deploymentTimer);let remaining=25;
    const poll=async()=>{try{const stage=await checkDeployment();if(stage==="live"||stage==="none"||--remaining<=0)return;}catch(e){notify("部署核验失败："+e.message);}deploymentTimer=setTimeout(poll,12000);};poll();
  }
  $("#check-deployment").onclick=()=>checkDeployment().catch(e=>notify(e.message));
  $("#publish-production").onclick=async()=>{
    if(!pendingPreview||!confirm("将所选内容更新到正式网站？其他草稿不会公开。"))return;
    const b=$("#publish-production");b.disabled=true;$("#commit-mock").disabled=true;
    try{
      const r=await api("admin/publish-production",{version:pendingPreview.version,ids:pendingPreview.ids,productionVersion:pendingPreview.productionVersion,confirmation:"确认更新正式网站"});
      state=r.state;version=r.version;pendingPreview=null;$("#publish-dialog").close();setPanel("dashboard",true);notify("已提交：公开网站文件提交成功。正在核验部署…");watchDeployment();
    }catch(e){$("#publish-result").textContent="发布失败或未确认："+e.message+" 私有草稿已保留。";}
    finally{b.disabled=false;$("#commit-mock").disabled=false;}
  };
  $("#close-publish").onclick=()=>$("#publish-dialog").close();
  async function commitMock(fail){
    if(!pendingPreview)return;
    try{
      const result=await api("admin/mock-publish",{version:pendingPreview.version,ids:pendingPreview.ids,publicVersion:pendingPreview.publicVersion});
      version=result.version;state=result.state;pendingPreview=null;$("#publish-dialog").close();
      notify("已真实提交至 GitHub 的 cms-preview 分支；正式网站未改变。");setPanel("dashboard",true);
    }catch(e){$("#publish-result").textContent="发布失败或未确认："+e.message+" 私有草稿已保留。";}
  }
  $("#commit-mock").onclick=async()=>{const b=$("#commit-mock");b.disabled=true;try{await commitMock(false);}finally{b.disabled=false;}};
  $("#load-content-history").onclick=async()=>{
    try{
      const rows=await api("admin/content-history");$("#content-history").replaceChildren();
      for(const row of rows){const b=el("button",row.saved+" · "+row.message+" · 恢复为草稿");b.onclick=async()=>{
        if(!confirm("恢复这个历史快照到私有工作副本？公开内容不会自动改变。"))return;
        try{const result=await api("admin/restore-content",{version,revision:row.version});version=result.version;state=result.state;setPanel("dashboard",true);notify("已生成新的恢复版本；尚未重新发布。");}catch(e){notify(e.message);}
      };$("#content-history").append(b);}
    }catch(e){notify(e.message);}
  };

  form.onsubmit=e=>{e.preventDefault();save("draft");};$("#save-preview").onclick=()=>save(item()?.status||"draft",true);$("#publish").onclick=()=>publicationPreview();$("#archive").onclick=()=>save("archived");$("#delete").onclick=()=>{if(confirm("移入回收站？内容仍可恢复。"))save("deleted");};$("#restore").onclick=()=>save("draft");
  form.oninput=()=>{dirty=true;renderSeq++;};
  $("#cover-file").onchange=async e=>{const file=e.target.files[0];if(!item()||!file)return;if(!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size>700000){notify("请选择 700 KB 以内的 JPG、PNG 或 WebP。");return;}const reader=new FileReader();reader.onload=()=>{item().cover=reader.result;$("#cover-preview").src=reader.result;$("#cover-preview").hidden=false;dirty=true;};reader.readAsDataURL(file);};
  $("#export-all").onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:"application/json"})),a=el("a");a.href=url;a.download="crane-content-backup.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
  $("#logout").onclick=async()=>{if(!leave())return;try{await api("admin/logout",{});location.reload();}catch(e){notify(e.message);}};
  window.addEventListener("beforeunload",e=>{if(dirty){e.preventDefault();e.returnValue="";}});
  try{await load();const requested=new URL(location.href).searchParams.get("id");if(requested&&state.articles.some(x=>x.id===requested))openEditor(requested);}catch{notify("请使用原有站主密钥登录；登录有效期内无需重复输入。");}
})();

(() => {
  const hover = matchMedia("(hover: hover) and (pointer: fine)");
  const states = new WeakMap();
  function state(element) {
    if (!states.has(element)) states.set(element, { locked: false, hovered: false, suppress: false });
    return states.get(element);
  }
  function render(element) {
    const value = state(element);
    const visible = value.locked || (value.hovered && !value.suppress);
    element.dataset.visible = String(visible);
    element.dataset.locked = String(value.locked);
    element.setAttribute("aria-expanded", String(visible));
    const english = document.documentElement.lang === "en";
    element.setAttribute("aria-label", english ? (value.locked ? "Hide spoiler" : "Reveal spoiler") : (value.locked ? "隐藏剧透" : "显示剧透"));
    element.querySelector(".spoiler-content")?.setAttribute("aria-hidden", String(!visible));
    for (const link of element.querySelectorAll("a[data-spoiler-href]")) {
      if (value.locked) link.href = link.dataset.spoilerHref;
      else link.removeAttribute("href");
    }
  }
  document.addEventListener("pointerover", event => {
    const element = event.target.closest(".steam-spoiler");
    if (!element || !hover.matches || element.contains(event.relatedTarget)) return;
    state(element).hovered = true;
    render(element);
  });
  document.addEventListener("pointerout", event => {
    const element = event.target.closest(".steam-spoiler");
    if (!element || element.contains(event.relatedTarget)) return;
    state(element).hovered = false;
    state(element).suppress = false;
    render(element);
  });
  function toggle(element) {
    const value = state(element);
    value.locked = !value.locked;
    value.suppress = !value.locked;
    render(element);
  }
  document.addEventListener("click", event => {
    const element = event.target.closest(".steam-spoiler");
    if (!element) return;
    if (state(element).locked && event.target.closest("a[href]")) return;
    event.preventDefault();
    toggle(element);
  });
  document.addEventListener("keydown", event => {
    if (!event.target.matches(".steam-spoiler") || !["Enter", " "].includes(event.key)) return;
    event.preventDefault();
    toggle(event.target);
  });
})();
