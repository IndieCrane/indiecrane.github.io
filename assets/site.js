const languageKey = "indiepixel-language";
const chineseTitle = document.title;
const englishTitle = document.querySelector("title").dataset.enTitle;
const languageSwitch = document.querySelector(".language-switch");
const languageButtons = languageSwitch.querySelectorAll("button");
const translations = [];

for (const [selector, attribute, datasetKey] of [
  ["[data-en]", null, "en"],
  ["[data-en-label]", "aria-label", "enLabel"],
  ["[data-en-alt]", "alt", "enAlt"]
]) {
  for (const element of document.querySelectorAll(selector)) {
    const chinese = attribute ? element.getAttribute(attribute) : element.textContent;
    translations.push({ element, attribute, chinese, english: element.dataset[datasetKey] });
  }
}

function setLanguage(language) {
  const useEnglish = language === "en";
  document.documentElement.lang = language;
  document.title = useEnglish ? englishTitle : chineseTitle;

  for (const { element, attribute, chinese, english } of translations) {
    const value = useEnglish ? english : chinese;
    if (attribute) {
      element.setAttribute(attribute, value);
    } else {
      element.textContent = value;
    }
  }

  for (const button of languageButtons) {
    button.setAttribute("aria-pressed", String(button.dataset.language === language));
  }
}

let savedLanguage;
try {
  savedLanguage = localStorage.getItem(languageKey);
} catch {
  // The switch also works when storage is unavailable.
}

const browserLanguage = navigator.languages?.[0] || navigator.language || "";
const defaultLanguage = /^en(?:-|$)/i.test(browserLanguage) ? "en" : "zh-CN";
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
document.getElementById("year").textContent = new Date().getFullYear();
