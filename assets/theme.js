
(() => {
  const page = document.documentElement;
  const storageKey = "indiepixel-theme";

  const colors = {
    dark: "#263e59",
    light: "#D8E5F0",
    christmas: "#142C26"
  };

  const previewTheme = page.dataset.previewTheme;

  function isChristmasPeriod() {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Shanghai",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(new Date());

    const date = parts
      .filter(p => ["year", "month", "day"].includes(p.type))
      .map(p => p.value)
      .join("");

    return date >= "20261226" && date < "20270103";
  }

  let saved;
  try {
    saved = localStorage.getItem(storageKey);
  } catch {}

  const validThemes = ["dark", "light", "christmas"];

  let initialTheme =
    validThemes.includes(previewTheme) ? previewTheme :
    saved === "christmas" && !isChristmasPeriod() ? "dark" :
    validThemes.includes(saved) ? saved :
    isChristmasPeriod() ? "christmas" : "dark";

  function applyTheme(theme) {
    if (!validThemes.includes(theme)) return;

    page.dataset.theme = theme;

    const meta = document.querySelector(
      'meta[name="theme-color"]'
    );

    if (meta) meta.content = colors[theme];
  }

  applyTheme(initialTheme);

  document.addEventListener("DOMContentLoaded", () => {
    const oldButton = document.querySelector(".theme-toggle");
    if (!oldButton) return;

    const english = page.lang === "en";

    const group = document.createElement("div");
    group.className = "theme-switch";
    group.setAttribute("role", "group");
    group.setAttribute(
      "aria-label",
      english ? "Color theme" : "主题切换"
    );

    const options = [
      { theme: "light", icon: "☀", zh: "浅色模式", en: "Light mode" },
      { theme: "dark", icon: "☾", zh: "深色模式", en: "Dark mode" },
      { theme: "christmas", icon: "❄", zh: "圣诞主题", en: "Christmas theme" }
    ];

    options.forEach(option => {
      const button = document.createElement("button");

      button.type = "button";
      button.className = "theme-option";
      button.dataset.themeChoice = option.theme;
      button.textContent = option.icon;

      button.addEventListener("click", () => {
        page.classList.add("theme-transition");
        applyTheme(option.theme);
        labelButtons();

        try {
          localStorage.setItem(storageKey, option.theme);
        } catch {}
      });

      group.appendChild(button);
    });

    oldButton.replaceWith(group);

    function labelButtons() {
      group.querySelectorAll("[data-theme-choice]").forEach(button => {
        const theme = button.dataset.themeChoice;
        const option = options.find(item => item.theme === theme);
        const selected = page.dataset.theme === theme;

        button.setAttribute("aria-pressed", String(selected));
        button.setAttribute(
          "aria-label",
          english ? option.en : option.zh
        );
        button.title = english ? option.en : option.zh;
      });
    }

    document.addEventListener("site:language", labelButtons);
    labelButtons();
  });
})();
