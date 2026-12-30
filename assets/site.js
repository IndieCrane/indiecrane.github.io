const languageKey = "indiepixel-language";
let chineseTitle = document.title;
let englishTitle = document.querySelector("title").dataset.enTitle;
const languageSwitch = document.querySelector(".language-switch");
const languageButtons = languageSwitch.querySelectorAll("button");
const translations = new WeakMap();
const siteData = window.indiePixelData;
const siteRoot = new URL("../", document.currentScript.src);
let currentLanguage;

function translate(root) {
  const useEnglish = currentLanguage === "en";
  for (const [selector, attribute, datasetKey] of [
    ["[data-en]", null, "en"],
    ["[data-en-label]", "aria-label", "enLabel"],
    ["[data-en-alt]", "alt", "enAlt"]
  ]) {
    for (const element of root.querySelectorAll(selector)) {
      const originals = translations.get(element) ?? {};
      originals[datasetKey] ??= attribute ? element.getAttribute(attribute) : element.textContent;
      translations.set(element, originals);
      const value = useEnglish ? element.dataset[datasetKey] : originals[datasetKey];
      if (attribute) {
        element.setAttribute(attribute, value);
      } else {
        element.textContent = value;
      }
    }
  }
}

function setLanguage(language) {
  currentLanguage = language;
  const useEnglish = language === "en";
  document.documentElement.lang = language;
  document.title = useEnglish ? (englishTitle || chineseTitle) : chineseTitle;
  translate(document);

  for (const button of languageButtons) {
    button.setAttribute("aria-pressed", String(button.dataset.language === language));
  }
  document.dispatchEvent(new Event("site:language"));
}

function setRelease(main, update) {
  const fallback = siteData?.releases?.[main.dataset.project];
  const release = update ? { ...fallback, ...update } : fallback;
  if (!release) return;

  for (const field of ["version", "updated", "compatibility", "url"]) {
    if (!release[field]) continue;
    const value = main.querySelector(`[data-release="${field}"]`);
    value.removeAttribute("data-en");

    if (field === "url") {
      const download = document.createElement("a");
      download.href = release.url;
      download.target = "_blank";
      download.rel = "noopener noreferrer";
      download.className = "download-link";
      download.dataset.en = "Download ZIP";
      download.textContent = "下载 ZIP";
      value.replaceChildren(download);
      const projectLink = main.querySelector("[data-release-page]");
      if (projectLink) {
        const assetURL = new URL(release.url);
        const releasePath = assetURL.pathname.split("/releases/download/");
        projectLink.href = assetURL.origin + releasePath[0] + "/releases/tag/" + releasePath[1].split("/")[0];
      }
    } else if (field === "updated") {
      const date = document.createElement("time");
      date.dateTime = release.updated;
      date.textContent = release.updated;
      value.replaceChildren(date);
    } else {
      value.textContent = release[field];
      if (field === "compatibility") value.dataset.en = release.compatibilityEn ?? release[field];
    }
  }
}

function appendGames(list, games, englishTitles) {
  for (const game of games) {
    const item = document.createElement("li");
    item.textContent = game;
    const isDetail = /\/(top-games|otome|waiting)\.html$/.test(location.pathname);
    const name = englishTitles[game] ?? game;
    const cover = window.craneGameCovers?.[name] ?? window.craneGameCovers?.[game];
    if (Object.hasOwn(englishTitles, game)) {
      const title = document.createElement("span");
      title.textContent = game;
      title.dataset.en = englishTitles[game];
      const text = [...item.childNodes].find(node => node.nodeType === Node.TEXT_NODE);
      text?.replaceWith(title);
    }
    list.append(item);
  }
}

function renderGameLog(main) {
  const section = main.querySelector("#game-log");
  const data = siteData?.gameLog;
  if (!section || !data) return;
  const englishTitles = data.englishTitles ?? {};
  const rankings = section.querySelector("[data-game-rankings]");
  for (const { year, games } of data.rankings) {
    if (!games.length) continue;
    const block = document.createElement("article");
    const heading = document.createElement("h3");
    const list = document.createElement("ol");
    block.className = "game-log-block";
    heading.textContent = `${year} 通关 TOP ${games.length}`;
    heading.dataset.en = `Top ${games.length} Games Finished in ${year}`;
    appendGames(list, games, englishTitles);
    block.append(heading);
    block.append(list);
    rankings.append(block);
  }
  rankings.hidden = rankings.children.length === 0;

  const favorites = section.querySelector("[data-game-favorites]");
  appendGames(favorites.querySelector("ul"), data.favorites, englishTitles);
  favorites.hidden = data.favorites.length === 0;

  const waiting = section.querySelector("[data-game-waiting]");
  const upcoming = waiting.querySelector("p");
  upcoming.textContent = data.waiting.map(game => game.title).join("、") + "……";
  upcoming.dataset.en = data.waiting.map(game => game.en ?? englishTitles[game.title] ?? game.title).join(" · ");
  waiting.hidden = data.waiting.length === 0;
  if (location.pathname.endsWith("/waiting.html")) {
    const list = document.createElement("ul");
    appendGames(list, data.waiting.map(game => game.title === "Lesson 官英" ? "Lesson" : game.title), englishTitles);
    upcoming.replaceWith(list);
  }

  const otome = section.querySelector("[data-game-otome]");
  const otomeOrder = otome.querySelector("p");
  otomeOrder.textContent = data.otome.join(" ＞ ");
  otomeOrder.dataset.en = data.otome.map(game => englishTitles[game] ?? game).join(" > ");
  otome.hidden = data.otome.length === 0;
  if (location.pathname.endsWith("/otome.html")) {
    const list = document.createElement("ul");
    appendGames(list, data.otome, englishTitles);
    otomeOrder.replaceWith(list);
  }
  section.hidden = rankings.hidden && favorites.hidden && waiting.hidden && otome.hidden;
  const detail = /\/(top-games|otome|waiting)\.html$/.test(location.pathname);
  if (detail) {
    const selected = location.pathname.endsWith("top-games.html") ? rankings.firstElementChild :
      location.pathname.endsWith("otome.html") ? otome : waiting;
    if (selected) {
      selected.classList.add("archive-detail");
      const wall = document.createElement("div");
      wall.className = "cover-wall";
      const games = selected === otome ? data.otome : selected === waiting ? data.waiting.map(game=>game.title==="Lesson 官英"?"Lesson":game.title) : data.rankings[0].games;
      for (const game of games) {
        const name = englishTitles[game] ?? game;
        const cover = window.craneGameCovers?.[name] ?? window.craneGameCovers?.[game];
        const figure = document.createElement("figure");
        const caption = document.createElement("figcaption");
        caption.textContent = game; caption.dataset.en = name;
        if (cover) {
          const link=document.createElement("a"); link.href=cover.url; link.target="_blank";link.rel="noopener noreferrer";
          const img=new Image();img.src=new URL(cover.src,siteRoot);img.alt=name;img.loading="lazy";link.append(img);figure.append(link);
        }
        figure.append(caption);wall.append(figure);
      }
      selected.append(wall);
    }
  }

  for (const [block, file] of [
    ...[...rankings.children].map(block => [block, "top-games.html"]),
    [waiting, "waiting.html"], [otome, "otome.html"]
  ]) {
    if (!block || block.hidden || detail) continue;
    block.classList.add("game-log-linked");
    const heading = block.querySelector("h3");
    if (!heading) continue;
    const link = document.createElement("a");
    link.className = "game-log-link";
    link.href = new URL(file, siteRoot);
    link.textContent = heading.textContent;
    if (heading.dataset.en) link.dataset.en = heading.dataset.en;
    heading.replaceChildren(link);
    delete heading.dataset.en;
  }

}

function renderFriends(main) {
  const list = main.querySelector("[data-friends]");
  if (!list) return;

  for (const friend of siteData?.friends ?? []) {
    if (!friend.name || !URL.canParse(friend.url)) continue;
    const url = new URL(friend.url);
    if (url.protocol !== "https:" && url.protocol !== "http:") continue;

    const card = document.createElement("article");
    card.className = "card";
    if (friend.avatar && URL.canParse(friend.avatar, siteRoot)) {
      const avatarUrl = new URL(friend.avatar, siteRoot);
      if (["https:", "http:", "file:"].includes(avatarUrl.protocol)) {
        const avatar = document.createElement("img");
        avatar.className = "friend-avatar";
        avatar.src = avatarUrl;
        avatar.alt = "";
        avatar.loading = "lazy";
        avatar.referrerPolicy = "no-referrer";
        card.append(avatar);
      }
    }

    const heading = document.createElement("h2");
    const link = document.createElement("a");
    link.className = "card-link";
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = friend.name;
    link.dataset.en = friend.nameEn ?? friend.name;
    heading.append(link);
    card.append(heading);

    if (friend.description) {
      const description = document.createElement("p");
      description.textContent = friend.description;
      description.dataset.en = friend.descriptionEn ?? friend.description;
      card.append(description);
    }
    const address = document.createElement("span");
    address.className = "friend-url";
    address.textContent = url.href;
    card.append(address);
    list.append(card);
  }

  list.hidden = list.children.length === 0;
  main.querySelector(".friends-empty").hidden = !list.hidden;
}

let savedLanguage;
try {
  savedLanguage = localStorage.getItem(languageKey);
} catch {
  // The switch also works when storage is unavailable.
}

const browserLanguage = navigator.languages?.[0] || navigator.language || "";
const defaultLanguage = /^en(?:-|$)/i.test(browserLanguage) ? "en" : "zh-CN";
const initialMain = document.querySelector("main");
setRelease(initialMain);
renderGameLog(initialMain);
renderFriends(initialMain);
setLanguage(savedLanguage === "en" || savedLanguage === "zh-CN" ? savedLanguage : defaultLanguage);

for (const button of languageButtons) {
  button.addEventListener("click", () => {
    const language = button.dataset.language;
    setLanguage(language);
    try {
      localStorage.setItem(languageKey, language);
    } catch {
      // The current page still displays the selected language.
    }
  });
}

languageSwitch.hidden = false;
const today = new Date();
document.getElementById("year").textContent = today.getFullYear();

if (siteData?.started && siteData?.updated) {
  const calendarDay = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const startDay = Date.parse(siteData.started);
  document.getElementById("site-days").textContent = Math.max(0, Math.floor((calendarDay - startDay) / 86400000));
  const updated = document.getElementById("site-updated");
  updated.dateTime = siteData.updated;
  updated.textContent = siteData.updated;
  document.querySelector(".site-dates").hidden = false;
}

document.addEventListener("click", event => {
  const link = event.target.closest(".collection-photo[href]");
  if (!link || event.defaultPrevented || event.button || event.ctrlKey || event.metaKey ||
      event.shiftKey || event.altKey || typeof HTMLDialogElement === "undefined") return;

  const preview = link.querySelector("img");
  const dialog = document.createElement("dialog");
  if (!preview || typeof dialog.showModal !== "function") return;
  event.preventDefault();

  const close = document.createElement("button");
  const photo = document.createElement("img");
  dialog.className = "photo-viewer";
  close.className = "photo-viewer-close";
  close.type = "button";
  close.autofocus = true;
  close.textContent = currentLanguage === "en" ? "Close" : "关闭";
  photo.src = link.href;
  photo.alt = preview.alt;
  dialog.setAttribute("aria-label", photo.alt);
  close.addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    dialog.remove();
    link.focus();
  }, { once: true });
  dialog.append(close, photo);
  document.body.append(dialog);
  dialog.showModal();
});

// Keep the mounted player during regular site navigation over HTTP(S).
// Local file previews and failed requests use the original HTML links.
if (/^https?:$/.test(location.protocol)) {
  let displayedPath = location.pathname + location.search;
  let navigation;

  async function openPage(url, push) {
    navigation?.abort();
    const request = new AbortController();
    navigation = request;

    try {
      const response = await fetch(url, { signal: AbortSignal.any([request.signal, AbortSignal.timeout(6000)]) });
      if (!response.ok) throw new Error("Page unavailable");
      url=new URL(response.url||url);const next = new DOMParser().parseFromString(await response.text(), "text/html");
      const main = next.querySelector("main");
      const header = next.querySelector("header");
      const title = next.querySelector("title");
      if (!main || !header || !title || request.signal.aborted) return;
      for(const element of main.querySelectorAll("[href],[src],[action],[poster]")){
        for(const attribute of ["href","src","action","poster"]){
          const value=element.getAttribute(attribute);if(value)element.setAttribute(attribute,new URL(value,url).href);
        }
      }
      if (push) history.pushState(null, "", url);
      displayedPath = url.pathname + url.search;
      document.querySelector(".project-cover")?.remove();
      const nextCover = next.querySelector(".project-cover");
      if (nextCover) {
        for (const image of nextCover.querySelectorAll("img[src]")) image.src = new URL(image.getAttribute("src"), url);
        document.querySelector("main").before(nextCover);
      }
      document.querySelector("main").replaceWith(main);
      document.body.classList.toggle("review-page",main.dataset.page==="reviews");
      chineseTitle = title.textContent;
      englishTitle = title.dataset.enTitle;
      setRelease(main);
      renderGameLog(main);
      renderFriends(main);
      setLanguage(currentLanguage);
      document.dispatchEvent(new Event("site:page"));
      main.tabIndex = -1;
      main.focus({ preventScroll: true });
      const section = url.hash && document.getElementById(decodeURIComponent(url.hash.slice(1)));
      if (section) section.scrollIntoView({ behavior: "instant" });
      else window.scrollTo({ top: 0, behavior: "instant" });
    } catch {
      if (!request.signal.aborted) {
        let notice=document.querySelector("#navigation-error");
        if(!notice){notice=document.createElement("p");notice.id="navigation-error";notice.setAttribute("role","alert");document.querySelector("main").prepend(notice);}
        notice.replaceChildren(document.createTextNode("页面暂时未能加载，音乐仍在播放。"));
        const retry=document.createElement("a");retry.href=url.href;retry.textContent="重试";notice.append(" ",retry);
      }
    }
  }

  document.addEventListener("click", event => {
    const anchor = event.target.closest("a[href]");
    if (!anchor || event.defaultPrevented || event.button || event.ctrlKey || event.metaKey ||
        event.shiftKey || event.altKey || anchor.target || anchor.hasAttribute("download") ||
        !document.querySelector(".music-player audio")) return;

    const url = new URL(anchor.href);
    if (url.origin !== location.origin || (url.pathname === location.pathname && url.search === location.search) ||
        !(url.pathname.endsWith(".html") || url.pathname.endsWith("/"))) return;
    if(/\/(?:admin|studio)(?:\.html|\/|$)/.test(url.pathname))return;
    if(url.pathname.endsWith("/reviews.html")){url.pathname=new URL("feedback/review-library.html",siteRoot).pathname;}
    event.preventDefault();
    openPage(url, true);
  });

  addEventListener("popstate", () => {
    if (location.pathname + location.search !== displayedPath) openPage(new URL(location.href), false);
    else navigation?.abort();
  });
}

async function showToolProject(){
  const card=document.querySelector("[data-cog]");
  if(!card)return;
  try{
    const response=await fetch(new URL("assets/tools.json",siteRoot),{cache:"no-cache"});
    if(!response.ok)return;
    const project=await response.json();
    if(!card.isConnected || !/^v\d+\.\d+\.\d+$/.test(project.tag)||/^v0[.][012][.]/.test(project.tag))return;
    card.querySelector(".tag").textContent="CoG Plus · "+project.version;
    card.querySelector("h1,h3").textContent=project.title==="CoG Plus"?"Choice of Games Plus":project.title;
    const description=card.querySelector(".tool-summary");
    if(!description)return;
    description.dataset.en=project.en;
    description.textContent=currentLanguage==="en"?project.en:project.zh;
    const versionLabel=card.querySelector("[data-tool-version]");
    if(versionLabel)versionLabel.textContent=project.version;
    const release="https://github.com/IndieCrane/ChoiceOfGames-Plus/releases/";
    if(/^[a-zA-Z0-9._-]+$/.test(project.tag)&&/^[-a-zA-Z0-9._]+[.]zip$/.test(project.zip)){
      const zip=card.querySelector('a[href*="/releases/download/"]');
      const notes=card.querySelector('a[href*="/releases/tag/"]');
      if(zip)zip.href=release+"download/"+project.tag+"/"+project.zip;
      if(notes)notes.href=release+"tag/"+project.tag;
      for(const file of card.querySelectorAll("[data-tool-file]"))file.href=release+"download/"+project.tag+"/"+file.dataset.toolFile;
    }
  }catch{ /* Static project details remain available offline. */ }
}
document.addEventListener("site:language",showToolProject);
showToolProject();
