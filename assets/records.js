(() => {
  if(!matchMedia("(hover:hover) and (pointer:fine)").matches || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const ring=document.createElement("div"); ring.className="cursor-halo"; ring.hidden=true; ring.setAttribute("aria-hidden","true"); document.body.append(ring);
  let frame;
  document.addEventListener("pointermove",event=>{
    if(frame) cancelAnimationFrame(frame);
    frame=requestAnimationFrame(()=>{ring.hidden=false;document.documentElement.classList.add("custom-cursor-ready");ring.style.left=event.clientX+"px";ring.style.top=event.clientY+"px";ring.classList.toggle("active",!!event.target.closest("a,button,summary,select"));});
  });
  document.addEventListener("pointerout",event=>{if(!event.relatedTarget)ring.hidden=true;});
})();
(() => {
  const button=document.createElement("button");
  button.className="back-to-top";button.type="button";button.textContent="↑";button.hidden=true;
  function label(){button.setAttribute("aria-label",document.documentElement.lang==="en"?"Back to top":"回到顶部");}
  label();document.addEventListener("site:language",label);
  document.body.append(button);
  const update=()=>{button.hidden=scrollY<400;};
  document.addEventListener("scroll",update,{passive:true});
  button.addEventListener("click",()=>scrollTo({top:0,behavior:matchMedia("(prefers-reduced-motion:reduce)").matches?"instant":"smooth"}));
})();
