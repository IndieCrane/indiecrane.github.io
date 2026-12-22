(() => {
  document.documentElement.dataset.typePreview = "editorial";
  function refreshNavigation() {
    const current = location.hash || "#home";
    const nav = [...document.querySelectorAll("header nav a")];
    for (const link of nav) {
      const url = new URL(link.href);
      const samePage = url.pathname === location.pathname || [url.pathname, location.pathname].every(path => ["/", "/index.html"].includes(path));
      const active = samePage && (!url.hash || url.hash === current);
      const project = document.querySelector("main[data-project]") && url.hash === "#projects";
      if (active || project) link.setAttribute("aria-current", active ? "location" : "page");
      else link.removeAttribute("aria-current");
    }
  }
  refreshNavigation();
  window.addEventListener("hashchange", refreshNavigation);
  document.addEventListener("site:page", refreshNavigation);
})();
