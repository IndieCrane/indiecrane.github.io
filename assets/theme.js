(() => {
  const page = document.documentElement;
  const storageKey = "indiepixel-theme";
  const colors = { dark: "#263e59", light: "#D8E5F0" };
  const previewTheme = page.dataset.previewTheme;
  let saved;
  try {
    saved = localStorage.getItem(storageKey);
  } catch {
    // Default to dark when the browser blocks storage.
  }

  function applyTheme(theme) {
    page.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]').content = colors[theme];
  }

  applyTheme(previewTheme || (saved === "light" ? "light" : "dark"));

  document.addEventListener("DOMContentLoaded", () => {
    const button = document.querySelector(".theme-toggle");
    function labelButton() {
      const light = page.dataset.theme === "light";
      const english = page.lang === "en";
      button.setAttribute("aria-pressed", String(light));
      button.setAttribute("aria-label", english ? "Light mode" : "浅色模式");
      button.title = light
        ? (english ? "Switch to dark mode" : "切换到深色模式")
        : (english ? "Switch to light mode" : "切换到浅色模式");
      button.firstElementChild.textContent = light ? "☾" : "☀";
    }
    button.addEventListener("click", () => {
      const theme = page.dataset.theme === "light" ? "dark" : "light";
      page.classList.add("theme-transition");
      applyTheme(theme);
      labelButton();
      try {
        localStorage.setItem(storageKey, theme);
      } catch {
        // The current page can still switch themes.
      }
    });
    document.addEventListener("site:language", labelButton);
    labelButton();
    button.hidden = false;
  });
})();
