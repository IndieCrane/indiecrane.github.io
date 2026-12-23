/** Server-only GitHub adapter. Fixed destinations, injected HTTP for offline tests. */
const OWNER="IndieCrane";
export class GitHubError extends Error{
 constructor(status,message){super(message);this.status=status;}
}
export class Repository{
 constructor({token,privateContent=true,production=false,fetchImpl=fetch}){
  if(!token)throw new GitHubError(503,"尚未配置 GitHub 服务端授权");
  this.token=String(token).trim();this.http=(...args)=>fetchImpl(...args);
  this.repo=privateContent?"cranes-save-file-content":"indiecrane.github.io";
  this.branch=privateContent?"main":production?"main":"cms-preview";
  this.file=privateContent?"content/state.json":"assets/public-reviews.json";
 }
 async api(method,path,data){
  const response=await this.http("https://api.github.com/repos/"+OWNER+"/"+this.repo+path,{
   method,headers:{Authorization:"Bearer "+this.token,Accept:"application/vnd.github+json","Content-Type":"application/json","User-Agent":"CraneSaveFile-CMS"},
   ...(data===undefined?{}:{body:JSON.stringify(data)}),signal:AbortSignal.timeout(20000)});
  if(!response.ok){
   if(response.status===404)throw new GitHubError(404,"仓库、分支或文件不存在，或授权未覆盖此仓库");
   if([409,422].includes(response.status))throw new GitHubError(409,"远程版本已改变，请重新加载后合并修改");
   if([401,403].includes(response.status))throw new GitHubError(response.status,"GitHub 授权失效、权限不足或请求受限");
   throw new GitHubError(502,"GitHub 请求失败；保留草稿后重试");
  }
  return response.status===204?{}:response.json();
 }
 async head(){
  const ref=await this.api("GET","/git/ref/heads/"+this.branch);
  if(!ref?.object?.sha)throw new GitHubError(404,"仓库分支尚未初始化");
  const commit=await this.api("GET","/git/commits/"+ref.object.sha);
  return {revision:ref.object.sha,tree:commit.tree.sha};
 }
 async readAt(revision){
  if(!/^[a-f0-9]{40}$/.test(revision))throw new GitHubError(400,"版本标识不正确");
  let entry=await this.api("GET","/contents/"+this.file+"?ref="+revision);
  if(entry.encoding!=="base64"&&entry.sha)entry=await this.api("GET","/git/blobs/"+entry.sha);
  if(entry.encoding!=="base64"||typeof entry.content!=="string")throw new GitHubError(502,"内容文件超出当前读取方式范围");
  const raw=Uint8Array.from(atob(entry.content.replace(/\s/g,"")),c=>c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(raw));
 }
 async read(){const head=await this.head();return {...head,state:await this.readAt(head.revision)};}
 async write(expected,content,message="CMS content update",publication=null){
  if(!/^[a-f0-9]{40}$/.test(expected))throw new GitHubError(400,"缺少有效的基准版本");
  const current=await this.head();
  if(current.revision!==expected)throw new GitHubError(409,"内容已在其他窗口更新，未覆盖远程版本");
  const blob=await this.api("POST","/git/blobs",{content:JSON.stringify(content),encoding:"utf-8"});
  const entries=[{path:this.file,mode:"100644",type:"blob",sha:blob.sha}];
  if(publication&&this.repo==="indiecrane.github.io"&&this.branch==="main"){
   const marker=await this.api("POST","/git/blobs",{content:JSON.stringify(publication),encoding:"utf-8"});
   entries.push({path:"assets/publication.json",mode:"100644",type:"blob",sha:marker.sha});
  }
  const tree=await this.api("POST","/git/trees",{base_tree:current.tree,tree:entries});
  const commit=await this.api("POST","/git/commits",{message,tree:tree.sha,parents:[expected]});
  await this.api("PATCH","/git/refs/heads/"+this.branch,{sha:commit.sha,force:false});
  return {revision:commit.sha};
 }
 async history(){
  const rows=await this.api("GET","/commits?sha="+this.branch+"&path="+encodeURIComponent(this.file)+"&per_page=30");
  return rows.map(x=>({revision:x.sha,message:x.commit.message,saved:x.commit.committer.date}));
 }
 async restore(expected,revision){
  const state=await this.readAt(revision);
  return this.write(expected,state,"CMS restore "+revision.slice(0,12));
 }
 async initializePrivate(state){
  if(this.repo!=="cranes-save-file-content")throw new GitHubError(400,"不可初始化公开网站仓库");
  const metadata=await this.api("GET","");
  if(metadata.default_branch!=="main")throw new GitHubError(409,"私有仓库默认分支不是 main，需要先核对");
  const bytes=new TextEncoder().encode(JSON.stringify(state));
  let binary="";for(const byte of bytes)binary+=String.fromCharCode(byte);
  // No sha: GitHub rejects replacing an existing file; initialization cannot overwrite it.
  await this.api("PUT","/contents/"+this.file,{message:"Initialize private CMS content",content:btoa(binary)});
  return this.read();
 }
 async ensurePreviewBranch(){
  if(this.repo!=="indiecrane.github.io")throw new GitHubError(400,"仅可初始化公开预览分支");
  try{return await this.head();}catch(e){if(e.status!==404)throw e;}
  const main=await this.api("GET","/git/ref/heads/main");
  await this.api("POST","/git/refs",{ref:"refs/heads/cms-preview",sha:main.object.sha});
  return this.head();
 }
}
