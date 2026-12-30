(() => {
  const root = new URL("../", document.currentScript.src);
  const items = window.craneNavigation ?? [];
  const desktop = matchMedia("(min-width: 1100px)");
  const panel = document.createElement("dialog");
  panel.id = "site-toc";
  panel.className = "toc-panel";
  panel.setAttribute("aria-labelledby", "toc-title");
  const heading = document.createElement("div");
  heading.className = "toc-heading";
  const title = document.createElement("h2");
  title.id = "toc-title";
  title.lang = "en";
  title.textContent = "Table of Contents";
  const close = document.createElement("button");
  close.type = "button";
  close.className = "toc-close";
  close.textContent = "×";
  heading.append(title, close);
  const navigation = document.createElement("nav");
  navigation.style.cssText = "display:block;margin:0";
  const list = document.createElement("ul");
  navigation.append(list);
  panel.append(heading, navigation);
  const launcher = document.createElement("button");
  launcher.type = "button";
  launcher.className = "toc-launcher";
  launcher.textContent = "☰";
  launcher.setAttribute("aria-controls", panel.id);
  document.body.append(panel, launcher);
  const rows = [];
  const branches = new Map();
  let returnFocus;
  let lastSection;
  let frame;

  function build(entry, parent, destination) {
    const li = document.createElement("li");
    const row = document.createElement("div");
    row.className = "toc-row";
    const link = document.createElement("a");
    link.href = new URL(entry.href, root);
    const label = document.createElement("span");
    link.append(label);
    let note;
    if (entry.note) {
      note = document.createElement("small");
      link.append(note);
    }
    rows.push({ entry, root: parent ?? entry.id, link, label, note });
    row.append(link);
    li.append(row);
    if (entry.children?.length) {
      const children = document.createElement("ul");
      children.className = "toc-children";
      children.id = "toc-group-" + entry.id;
      children.hidden = true;
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "⌄";
      button.setAttribute("aria-expanded", "false");
      button.setAttribute("aria-controls", children.id);
      button.addEventListener("click", () => {
        children.hidden = !children.hidden;
        button.setAttribute("aria-expanded", String(!children.hidden));
      });
      row.append(button);
      li.append(children);
      branches.set(entry.id, { children, button, entry });
      for (const child of entry.children) build(child, entry.id, children);
    }
    destination.append(li);
  }
  for (const entry of items) build(entry, null, list);

  function translate() {
    const english = document.documentElement.lang === "en";
    close.setAttribute("aria-label", english ? "Close table of contents" : "收起目录");
    launcher.setAttribute("aria-label", english ? "Table of Contents" : "打开目录");
    navigation.setAttribute("aria-label", english ? "Complete site navigation" : "完整站点目录");
    for (const row of rows) {
      row.label.textContent = english ? row.entry.en : row.entry.label;
      if (row.note) row.note.textContent = english ? row.entry.noteEn : row.entry.note;
    }
    for (const branch of branches.values()) {
      branch.button.setAttribute("aria-label", (english ? "Expand or collapse " : "展开或收起") + (english ? branch.entry.en : branch.entry.label));
    }
  }

  function saveDesktopState(open) {
    try { localStorage.setItem("crane-toc-desktop", String(open)); } catch {}
  }
  function updateControls() {
    document.body.classList.toggle("toc-visible", desktop.matches && panel.open);
    document.body.classList.toggle("toc-modal-open", !desktop.matches && panel.open);
    launcher.hidden = panel.open;
    launcher.setAttribute("aria-expanded", String(panel.open));
    document.querySelector(".site-menu")?.setAttribute("aria-expanded", String(panel.open));
  }
  function hide(restoreFocus = false) {
    if (panel.open) panel.close();
    if (desktop.matches) saveDesktopState(false);
    updateControls();
    if (restoreFocus) returnFocus?.focus({ preventScroll: true });
  }
  function show(trigger) {
    returnFocus = trigger;
    if (!panel.open) {
      if (desktop.matches) panel.setAttribute("open", "");
      else panel.showModal();
    }
    if (desktop.matches) saveDesktopState(true);
    updateControls();
  }
  function toggle(trigger) {
    if (panel.open) hide(true);
    else show(trigger);
  }
  close.addEventListener("click", () => hide(true));
  launcher.addEventListener("click", () => show(launcher));
  document.addEventListener("click", event => {
    const button = event.target.closest(".site-menu");
    if (button) toggle(button);
  });
  panel.addEventListener("cancel", event => {
    event.preventDefault();
    hide(true);
  });
  panel.addEventListener("click", event => {
    if (!desktop.matches && event.target === panel) {
      const bounds = panel.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) hide(true);
    }
    const anchor = event.target.closest("a");
    if (!anchor) return;
    if (!desktop.matches) hide();
    const targetURL = new URL(anchor.href);
    const currentIndex = location.pathname.endsWith("/") || location.pathname.endsWith("/index.html");
    if (currentIndex && targetURL.hash && targetURL.pathname.endsWith("/index.html")) {
      event.preventDefault();
      const target = document.getElementById(targetURL.hash.slice(1));
      if (target) {
        if (target.tagName === "DETAILS") target.open = true;
        history.pushState(null, "", targetURL.hash);
        target.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
        updateActive();
      }
    }
  });

  function currentLocation() {
    if(document.querySelector('main[data-page="reviews"]'))return {root:"game-log",leaf:"game-reviews"};
    if(location.pathname.endsWith("/game-library.html"))return {root:"game-log",leaf:"game-library"};
    if(document.querySelector("main#cog-plus"))return {root:"tools",leaf:"cog-plus"};
    const standalone=document.querySelector("main[data-section]")?.dataset.section;
    if(standalone)return {root:standalone};
    const project = document.querySelector("main[data-project]");
    if (project) return { root: "projects", leaf: project.dataset.project };
    const archive = document.querySelector("main[data-archive]")?.dataset.archive;
    if (archive) return { root: "game-log", leaf: { rankings: "annual-top", waiting: "waiting", otome: "favorite-games" }[archive] };
    if (location.pathname.endsWith("/friends.html")) return { root: "friends" };
    let current = "home";
    for (const section of document.querySelectorAll("main > section[id]")) {
      if (!section.hidden && section.getBoundingClientRect().top <= 145) current = section.id;
    }
    const hash = location.hash.slice(1);
    const hashRow = rows.find(row => new URL(row.link.href).hash.slice(1) === hash);
    return { root: current, leaf: hashRow?.root === current ? hashRow.entry.id : undefined };
  }

  function updateActive() {
    const active = currentLocation();
    const selected = active.leaf ?? active.root;
    for (const row of rows) {
      if (row.entry.id === selected) row.link.setAttribute("aria-current", "location");
      else row.link.removeAttribute("aria-current");
      row.link.classList.toggle("is-ancestor", row.entry.id === active.root && selected !== active.root);
    }
    for (const link of document.querySelectorAll("header nav a")) {
      if (new URL(link.href).hash === "#" + active.root) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    }
    if (lastSection !== active.root) {
      const branch = branches.get(active.root);
      if (branch) {
        branch.children.hidden = false;
        branch.button.setAttribute("aria-expanded", "true");
      }
      lastSection = active.root;
    }
  }

  function updateMode() {
    if (panel.open) panel.close();
    if (desktop.matches) {
      let remembered = true;
      try { remembered = localStorage.getItem("crane-toc-desktop") !== "false"; } catch {}
      if (remembered) panel.setAttribute("open", "");
    }
    updateControls();
  }
  function revealHashDetails() {
    const target = document.getElementById(location.hash.slice(1));
    if (target?.tagName === "DETAILS") target.open = true;
  }
  panel.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      event.preventDefault();
      hide(true);
    }
  });
  desktop.addEventListener("change", () => { updateMode(); updateActive(); });
  window.addEventListener("hashchange", revealHashDetails);
  document.addEventListener("scroll", () => {
    if (frame) return;
    frame = requestAnimationFrame(() => { frame = null; updateActive(); });
  }, { passive: true });
  for (const name of ["hashchange", "popstate"]) window.addEventListener(name, updateActive);
  document.addEventListener("site:page", () => {
    revealHashDetails();
    if (!desktop.matches) hide();
    lastSection = undefined;
    updateControls();
    updateActive();
  });
  document.addEventListener("site:language", () => { translate(); updateActive(); });
  translate();
  revealHashDetails();
  updateMode();
  updateActive();
})();
