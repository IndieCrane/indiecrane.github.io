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
  let releases;
  let renderCurrent;
  async function fetchJson(path, options = {}) {
    const response = await fetch(api + path, { ...options, signal: AbortSignal.timeout(6500) });
    if (!response.ok) throw new Error(String(response.status));
    return response.json();
  }
  function mount() {
    const main = document.querySelector("main[data-project]");
    if (!main || main.dataset.patchBound) return;
    main.dataset.patchBound = "true";
    const download = main.querySelector("[data-release=url]");
    const page = main.dataset.project;
    releases ??= fetchJson("/api/releases").catch(() => ({}));
    releases.then(data => {
      if (!main.isConnected || !data[page]) return;
      const attached = reaction.isConnected;
      setRelease(main, data[page]);
      setLanguage(document.documentElement.lang);
      if (attached) download.append(reaction, status);
    });
    const reaction = document.createElement("button");
    reaction.type = "button";
    reaction.className = "patch-reaction";
    const status = document.createElement("small");
    status.setAttribute("role", "status");
    const target = main.dataset.reactionTarget;
    if (!target || !download) return;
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
  document.addEventListener("site:page", mount);
  document.addEventListener("site:language", () => renderCurrent?.());
})();
