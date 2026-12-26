
(() => {
  const page = document.documentElement;
  const themeScriptUrl = document.currentScript.src;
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
  const snowScript = document.createElement("script");
  snowScript.src = new URL("snow.js", themeScriptUrl).href;
  snowScript.defer = true;
  document.head.appendChild(snowScript);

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
  {
    theme: "light",
    zh: "浅色模式",
    en: "Light mode",
    svg: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/>'
  },
  {
    theme: "dark",
    zh: "深色模式",
    en: "Dark mode",
    svg: '<path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z"/>'
  },
  {
    theme: "christmas",
    zh: "圣诞主题",
    en: "Christmas theme",
    svg: '<path d="M12 2v20M4.93 4.93l14.14 14.14M19.07 4.93 4.93 19.07M2 12h20M9 4l3 3 3-3M9 20l3-3 3 3M4 9l3 3-3 3m16-6-3 3 3 3"/>'
  }
];


    options.forEach(option => {
      const button = document.createElement("button");

      button.type = "button";
      button.className = "theme-option";
      button.dataset.themeChoice = option.theme;
      button.innerHTML = `
  <svg viewBox="0 0 24 24"
       width="18" height="18"
       fill="none"
       stroke="currentColor"
       stroke-width="1.8"
       stroke-linecap="round"
       stroke-linejoin="round"
       aria-hidden="true">
    ${option.svg}
  </svg>
`;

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
