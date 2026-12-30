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
  let releases, releasesAt = 0, releaseLifetime = 10 * 60 * 1000;
  async function fetchJson(path, options = {}) {
    const response = await fetch(api + path, { ...options, signal: AbortSignal.timeout(6500) });
    if (!response.ok) throw new Error(String(response.status));
    return response.json();
  }
  const projects = {
    "no-thank-you": ["nty-v", "NTY-Steam-CHS.zip"],
    "patient-s-remedy": ["patient-s-v", "Patient-S-Steam-CHS.zip"],
    "catalyst-wake": ["catalyst-wake-v", "Catalyst-Wake-Steam-CHS.zip"],
    "club-suicide": ["club-suicide-v", "ClubSuicide-Steam-CHS.zip"]
  };
  const repo = "IndieCrane/Chinese-Patches";

  function selectReleases(list) {
    const output = {};
    for (const [page, [prefix, filename]] of Object.entries(projects)) {
      const candidates = list.filter(r => !r.draft && !r.prerelease && r.tag_name?.startsWith(prefix))
        .map(release => ({ release, version: release.tag_name.slice(prefix.length) }))
        .filter(({version}) => /^\d{1,6}(\.\d{1,6}){1,2}$/.test(version));
      candidates.sort((a,b) => {
        const left = a.version.split(".").map(Number), right = b.version.split(".").map(Number);
        return (right[0]-left[0]) || (right[1]-left[1]) || ((right[2]??0)-(left[2]??0));
      });
      let latest, total = 0, complete = true;
      for (const {release, version} of candidates) {
        const root = `https://github.com/${repo}/releases/download/${release.tag_name}/`;
        const available = (release.assets ?? []).filter(a => a.state === "uploaded" &&
          /^[\w.-]+\.zip$/i.test(a.name) && a.browser_download_url === root + a.name);
        const asset = available.find(a => a.name === filename) ?? (available.length === 1 ? available[0] : null);
        const updated = asset?.updated_at?.slice(0,10);
        if (!asset) {
          if (available.length > 1) complete = false; // Ambiguous package; don't publish a partial count.
          continue;
        }
        if (Number.isSafeInteger(asset.download_count) && asset.download_count >= 0) total += asset.download_count;
        else complete = false;
        if (!latest && /^\d{4}-\d{2}-\d{2}$/.test(updated ?? "")) latest = {version, updated, url: asset.browser_download_url};
      }
      if (latest) output[page] = {...latest, ...(complete && Number.isSafeInteger(total) ? {download_total: total} : {})};
    }
    return output;
  }

  // Use the Worker whenever available; its shared cache avoids redundant
  // GitHub requests. A public, credential-free browser fallback covers
  // temporary Worker upstream failures, egress limits, or absent counts.
  async function readPublicReleases() {
    const all = [];
    let complete = false;
    for (let page = 1; page <= 10; page++) {
      const response = await fetch("https://api.github.com/repos/" + repo + "/releases?per_page=100&page=" + page, {
        headers: { Accept: "application/vnd.github+json" }, credentials: "omit",
        referrerPolicy: "no-referrer", signal: AbortSignal.timeout(6500)
      });
      if (!response.ok) break;
      const batch = await response.json();
      if (!Array.isArray(batch)) break;
      all.push(...batch);
      if (!/rel="next"/.test(response.headers.get("Link") ?? "")) { complete = true; break; }
    }
    const data = selectReleases(all);
    if (!complete) for (const release of Object.values(data)) delete release.download_total;
    return data;
  }
  const storageKey = "crane-patch-totals-v1";
  function remembered(page) {
    try {
      const entry = JSON.parse(localStorage.getItem(storageKey + page));
      if (hasCount(entry) && Number.isSafeInteger(entry.checked) && entry.checked > 0 && entry.checked <= Date.now()) return entry;
    } catch {}
  }
  function displayTotal(node, entry, stale) {
    const count = entry.download_total.toLocaleString("zh-CN");
    const time = new Date(entry.checked).toISOString().slice(0,16).replace("T"," ");
    const zh = stale ? count + "（上次核实 " + time + " UTC）" : count;
    const en = stale ? count + " (last checked " + time + " UTC)" : count;
    node.textContent = zh;
    node.dataset.en = en;


  }
  const hasCount = entry => Number.isSafeInteger(entry?.download_total) && entry.download_total >= 0;
  async function loadReleases() {
    let data = {};
    try {
      const workerData = await fetchJson("/api/releases");
      if (workerData && typeof workerData === "object" && !Array.isArray(workerData)) data = workerData;
    } catch { /* Use the public API if the shared Worker cannot reach GitHub. */ }
    if (!local && Object.keys(projects).some(page => !hasCount(data[page]) || data[page]?.stale)) {
      try {
        const fallback = await readPublicReleases();
        for (const [page, info] of Object.entries(fallback)) {
          if (hasCount(info) || !data[page]) data[page] = info;
        }
      } catch { /* Preserve cached Worker data and existing static links. */ }
    }
    return data;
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
  async function mountToolDownloads() {
    const node = document.querySelector("main[data-cog] [data-cog-count]");
    if (!node || node.dataset.bound) return;
    node.dataset.bound = "true";
    const key = "cog-plus";
    const previous = remembered(key);
    const paint = (entry, stale) => {
      const view = node.cloneNode(false);
      displayTotal(view, entry, stale);
      node.dataset.zh = view.textContent;
      node.dataset.en = view.dataset.en;
      node.textContent = document.documentElement.lang === "en" ? view.dataset.en : view.textContent;
    };
    if (previous) paint(previous, true);
    let entry;
    try { entry = await fetchJson("/api/releases?project=cog-plus"); } catch {}
    if (!hasCount(entry) || entry.stale) {
      try {
        const signal = AbortSignal.timeout(6500);
        const root = "https://api.github.com/repos/IndieCrane/ChoiceOfGames-Plus/releases?per_page=100&page=";
        let total = 0;
        const seen = new Set();
        for (let page = 1; page <= 10; page++) {
          const response = await fetch(root + page, {signal, credentials:"omit", referrerPolicy:"no-referrer"});
          if (!response.ok) break;
          const batch = await response.json();
          if (!Array.isArray(batch)) break;
          for (const release of batch) {
            if (release.draft) continue;
            if (!Array.isArray(release.assets) || release.assets.length >= 30) throw Error("Incomplete assets");
            for (const asset of release.assets) {
              if (!Number.isSafeInteger(asset.id) || !Number.isSafeInteger(asset.download_count) || asset.download_count < 0) throw Error("Incomplete count");
              if (!seen.has(asset.id)) total += asset.download_count;
              seen.add(asset.id);
            }
          }
          if (!/rel="next"/.test(response.headers.get("Link") ?? "")) {
            if (seen.size && Number.isSafeInteger(total)) entry = {download_total:total,checked:Date.now()};
            break;
          }
        }
      } catch {}
    }
    if (hasCount(entry) && Number.isSafeInteger(entry.checked) && (!previous || entry.checked >= previous.checked)) {
      try { localStorage.setItem(storageKey + key, JSON.stringify(entry)); } catch {}
      paint(entry, !!entry.stale || Date.now()-entry.checked>900000);
    } else if (!previous) {
      node.dataset.zh = "统计暂不可用";
      node.dataset.en = "Statistics temporarily unavailable";
      node.textContent = document.documentElement.lang === "en" ? node.dataset.en : node.dataset.zh;
    }
  }
  document.addEventListener("site:language", () => {
    const node = document.querySelector("[data-cog-count]");
    if (node?.dataset.zh) node.textContent = document.documentElement.lang === "en" ? node.dataset.en : node.dataset.zh;
  });
  function mount() {
    mountToolDownloads();
    const main = document.querySelector("main[data-project]");
    if (!main || main.dataset.patchBound) return;
    main.dataset.patchBound = "true";
    const download = main.querySelector("[data-release=url]");
    const page = main.dataset.project;
    const downloadCount = mountDownloads(main, download);


    const cachedCount = remembered(page);
    if(downloadCount && cachedCount){
      const initial = downloadCount.cloneNode(false);
      displayTotal(initial,cachedCount,true);
      if(document.documentElement.lang==="en")initial.textContent=initial.dataset.en;
      downloadCount.textContent=initial.textContent;
    }
    if (!releases || Date.now() - releasesAt >= releaseLifetime) {
      releasesAt = Date.now();
      releases = loadReleases().then(data => {
        // Back off after a failure; retry on a future navigation, not in a loop.
        releaseLifetime = Object.keys(projects).every(page => hasCount(data[page]) && !data[page].stale) ? 10 * 60 * 1000 : 60 * 1000;
        return data;
      });
    }
    releases.then(data => {
      if (!main.isConnected) return;
      if (data[page]) setRelease(main, data[page]);
      if (downloadCount) {
        const info = data[page];
        const previous = remembered(page);
        if (hasCount(info)) {
          const entry = { download_total: info.download_total, checked: info.checked || Date.now() };
          if (previous && previous.checked > entry.checked && info.stale) displayTotal(downloadCount, previous, true);
          else {
            try { localStorage.setItem(storageKey + page, JSON.stringify(entry)); } catch {}
            displayTotal(downloadCount, entry, !!info.stale);
          }
        } else if (previous) displayTotal(downloadCount, previous, true);
        else {
          downloadCount.textContent = "统计暂不可用";
          downloadCount.dataset.en = "Statistics temporarily unavailable";
        }
      }
      setLanguage(document.documentElement.lang);
    });
  }
  mount();
  mountViews();
  document.addEventListener("site:page", () => { mount(); mountViews(); });
  document.addEventListener("visibilitychange", mountViews);
  addEventListener("pageshow", event => { if (event.persisted) { previousPage = undefined; mountViews(); } });
  document.addEventListener("site:language", renderViews);
})();
