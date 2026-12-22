(() => {
  const root = new URL("../", document.currentScript.src);
  const covers = () => window.craneGameCovers ?? {};
  function resolve(game, english) {
    const info = covers()[english] ?? covers()[game];
    const appid = info?.url?.match(/store\.steampowered\.com\/app\/(\d+)/)?.[1] ?? "";
    const query = new URLSearchParams({ game: english || game });
    if(appid) query.set("appid",appid);
    if(info?.url) query.set("store",info.url);
    if(info?.src) query.set("cover",new URL(info.src,root).pathname);
    return new URL("feedback/review-library.html?"+query,root).href;
  }
  function update() {
    const main=document.querySelector('main[data-archive="rankings"]');
    if(!main)return;
    const section=main.querySelector("#game-log"), data=window.indiePixelData?.gameLog;
    if(!section||!data)return;
    if(!section.querySelector(".archive-link-note")) {
      const note=document.createElement("p");note.className="archive-link-note";
      note.textContent="点击左侧游戏名称跳转测评，右侧封面跳转商店页面";
      note.dataset.en="Click a game name on the left to read its review; click a cover on the right to visit its store page.";
      section.querySelector(".section-head")?.after(note);
    }
    const blocks=section.querySelectorAll("[data-game-rankings] > .game-log-block");
    blocks.forEach((block,index)=>{
      const ranking=data.rankings.filter(x=>x.games.length)[index];
      if(!ranking||block.dataset.reviewLinked)return;
      block.dataset.reviewLinked="true";block.classList.add("archive-detail");
      const heading=block.querySelector("h3"),cardLink=heading?.querySelector(".game-log-link");
      if(cardLink){if(cardLink.dataset.en)heading.dataset.en=cardLink.dataset.en;heading.replaceChildren(...cardLink.childNodes);}
      const list=block.querySelector("ol");
      for(const [i,li] of [...list.children].entries()) {
        const game=ranking.games[i], english=data.englishTitles?.[game]??game;
        const link=document.createElement("a");link.className="archive-review-link";
        link.href=resolve(game,english);
        while(li.firstChild)link.append(li.firstChild);
        li.append(link);
      }
      // A separate wall for each year, preserving the existing store destinations.
      if(!block.querySelector(".cover-wall")) {
        const wall=document.createElement("div");wall.className="cover-wall";
        for(const game of ranking.games) {
          const english=data.englishTitles?.[game]??game, info=covers()[english]??covers()[game];
          const figure=document.createElement("figure"),caption=document.createElement("figcaption");
          caption.textContent=game;caption.dataset.en=english;
          if(info) {const link=document.createElement("a");link.href=info.url;link.target="_blank";link.rel="noopener noreferrer";
            const img=new Image();img.src=new URL(info.src,root);img.alt=english;img.loading="lazy";link.append(img);figure.append(link);}
          figure.append(caption);wall.append(figure);
        }
        block.append(wall);
      }
    });
  }
  update();document.addEventListener("site:page",update);
})();
