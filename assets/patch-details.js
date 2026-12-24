(() => {
  const local = location.protocol === "http:" && location.hostname === "127.0.0.1";
  const api = local ? "" : document.querySelector('meta[name="feedback-api"]')?.content;
  if (api === undefined || (!local && !/^https:\/\/[\w.-]+\.workers\.dev$/.test(api))) return;
  const admin = local ? "/feedback/studio.html" : api + "/admin/";
  let clicks = 0, previous = 0;
  document.addEventListener("click", event => {
    const now = Date.now();
    if (!event.target.closest(".footer-signoff")) { clicks = 0; return; }
    clicks = now - previous > 1600 ? 1 : clicks + 1;
    previous = now;
    if (clicks === 5) {
      clicks = 0;
      const id=document.querySelector("main[data-content-id]")?.dataset.contentId;
      const target=id?api+"/admin/studio?id="+encodeURIComponent(id):admin;
      window.open(target, "_blank", "noopener,noreferrer");
    }
  });
  let visitor = crypto.randomUUID();
  try {
    const saved = localStorage.getItem("crane-reaction-id");
    if (saved && /^[a-f0-9-]{36}$/.test(saved)) visitor = saved;
    else localStorage.setItem("crane-reaction-id", visitor);
  } catch { /* Storage may be unavailable in private browsers. */ }
  let releases, releasesAt = 0;
  let renderCurrent;
  async function fetchJson(path, options = {}) {
    const response = await fetch(api + path, { ...options, signal: AbortSignal.timeout(6500) });
    if (!response.ok) throw new Error(String(response.status));
    return response.json();
  }
  // A page view means an actual public-page visit (including reload or
  // completed site:page navigation), not an individual anchor/search/filter.
  // The currently installed website shell remains mounted across navigation.
  let previousPage, viewQueue = Promise.resolve(), viewRow, viewValues = null;
  function renderViews() {
    if (!viewRow) return;
    const english = document.documentElement.lang === "en";
    const format = value => Number.isSafeInteger(value) && value >= 0 ? value.toLocaleString(english ? "en-US" : "zh-CN") : "—";
    viewRow.textContent = english
      ? `Today’s views ${format(viewValues?.today)} · Total views ${format(viewValues?.total)}`
      : `今日浏览 ${format(viewValues?.today)} · 累计浏览 ${format(viewValues?.total)}`;
    viewRow.title = english ? "Page views, not unique visitors. Daily count uses UTC+8." : "浏览次数（非独立访客数），每日按北京时间统计。";
  }
  function pageKey() {
    const url = new URL(location.href);
    const path = url.pathname === "/index.html" ? "/" : url.pathname;
    const review = path.endsWith("/feedback/review-library.html");
    const detail = review ? ["id","appid","game"].map(k => url.searchParams.get(k) || "").join("|") : "";
    return path + (detail === "||" ? "" : detail);
  }
  function mountViews() {
    const footer = document.querySelector("footer");
    if (!footer) return;
    if (!viewRow) {
      viewRow = document.createElement("div");
      viewRow.className = "site-dates";
      const previous = footer.querySelector(".site-dates") || footer.firstElementChild;
      if (previous) previous.after(viewRow); else footer.append(viewRow);
      renderViews();
    }
    if (local || document.hidden) return;
    const key = pageKey();
    if (previousPage === key) return;
    previousPage = key;
    // Serialize page-count requests so rapid navigation cannot replace a
    // newer total with an older response. Never retry a write.
    viewQueue = viewQueue.then(async () => {
      try {
        viewValues = await fetchJson("/api/views", {
          method: "POST", headers: {"Content-Type": "application/json"}, body: "{}"
        });
      } catch {
        try { viewValues = await fetchJson("/api/views"); }
        catch { /* Keep the last known count or —; never pretend it is zero. */ }
      }
      renderViews();
    });
  }
  function mountDownloads(main, download) {
    if (!download) return null;
    const label = document.createElement("dt");
    label.dataset.en = "Patch downloads (all versions)";
    label.textContent = "累计补丁下载";
    label.title = "GitHub Releases 各正式版本仍存在的补丁 ZIP 下载次数合计";
    const count = document.createElement("dd");
    count.textContent = "—";
    download.after(label, count);
    return count;
  }
  function mount() {
    const main = document.querySelector("main[data-project]");
    if (!main || main.dataset.patchBound) return;
    main.dataset.patchBound = "true";
    const download = main.querySelector("[data-release=url]");
    const page = main.dataset.project;
    const downloadCount = mountDownloads(main, download);
    if (!releases || Date.now() - releasesAt >= 10 * 60 * 1000) {
      releasesAt = Date.now();
      releases = fetchJson("/api/releases").catch(() => { releases = undefined; return {}; });
    }
    releases.then(data => {
      if (!main.isConnected || !data[page]) return;
      const attached = reaction.isConnected;
      setRelease(main, data[page]);
      if (downloadCount && Number.isSafeInteger(data[page].download_total) && data[page].download_total >= 0)
        downloadCount.textContent = data[page].download_total.toLocaleString("zh-CN");
      setLanguage(document.documentElement.lang);
      if (attached) download.append(reaction, status);
    });
    const reaction = document.createElement("button");
    reaction.type = "button";
    reaction.className = "patch-reaction";
    const status = document.createElement("small");
    status.setAttribute("role", "status");
    const target = main.dataset.reactionTarget;
    if (!target || !download) { setLanguage(document.documentElement.lang); return; }
    setLanguage(document.documentElement.lang);
    let liked = false;
    let total = 0;
    function render() {
      const english = document.documentElement.lang === "en";
      reaction.textContent = (liked ? "♥ " : "♡ ") + total;
      reaction.setAttribute("aria-pressed", String(liked));
      reaction.disabled = liked;
      reaction.setAttribute("aria-label", (english ? (liked ? "Liked" : "Like") : (liked ? "已点赞" : "点赞")) +
        (english ? `, ${total} likes` : `，共 ${total} 个点赞`));
    }
    function state(value) { liked = Boolean(value.liked); total = value.total; render(); }
    const query = new URLSearchParams({ target, visitor });
    fetchJson("/api/reactions?" + query).then(value => {
      if (!main.isConnected) return;
      state(value);
      download.append(reaction, status);
    }).catch(() => {});
    reaction.addEventListener("click", async () => {
      reaction.disabled = true;
      status.textContent = "";
      try {
        state(await fetchJson("/api/reactions", { method: "POST", headers: {"Content-Type":"application/json"},
          body: JSON.stringify({target, visitor, liked: true}) }));
      } catch {
        status.textContent = document.documentElement.lang === "en" ? "Please try again later." : "请稍后再试。";
      } finally { reaction.disabled = liked; }
    });
    renderCurrent = render;
  }
  mount();
  mountViews();
  document.addEventListener("site:page", () => { mount(); mountViews(); });
  document.addEventListener("visibilitychange", mountViews);
  addEventListener("pageshow", event => { if (event.persisted) { previousPage = undefined; mountViews(); } });
  document.addEventListener("site:language", () => { renderCurrent?.(); renderViews(); });
})();
