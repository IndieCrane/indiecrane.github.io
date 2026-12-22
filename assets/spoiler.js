(() => {
  const hover = matchMedia("(hover: hover) and (pointer: fine)");
  const states = new WeakMap();
  function state(element) {
    if (!states.has(element)) states.set(element, { locked: false, hovered: false, suppress: false });
    return states.get(element);
  }
  function render(element) {
    const value = state(element);
    const visible = value.locked || (value.hovered && !value.suppress);
    element.dataset.visible = String(visible);
    element.dataset.locked = String(value.locked);
    element.setAttribute("aria-expanded", String(visible));
    const english = document.documentElement.lang === "en";
    element.setAttribute("aria-label", english ? (value.locked ? "Hide spoiler" : "Reveal spoiler") : (value.locked ? "隐藏剧透" : "显示剧透"));
    element.querySelector(".spoiler-content")?.setAttribute("aria-hidden", String(!visible));
    for (const link of element.querySelectorAll("a[data-spoiler-href]")) {
      if (value.locked) link.href = link.dataset.spoilerHref;
      else link.removeAttribute("href");
    }
  }
  document.addEventListener("pointerover", event => {
    const element = event.target.closest(".steam-spoiler");
    if (!element || !hover.matches || element.contains(event.relatedTarget)) return;
    state(element).hovered = true;
    render(element);
  });
  document.addEventListener("pointerout", event => {
    const element = event.target.closest(".steam-spoiler");
    if (!element || element.contains(event.relatedTarget)) return;
    state(element).hovered = false;
    state(element).suppress = false;
    render(element);
  });
  function toggle(element) {
    const value = state(element);
    value.locked = !value.locked;
    value.suppress = !value.locked;
    render(element);
  }
  document.addEventListener("click", event => {
    const element = event.target.closest(".steam-spoiler");
    if (!element) return;
    if (state(element).locked && event.target.closest("a[href]")) return;
    event.preventDefault();
    toggle(element);
  });
  document.addEventListener("keydown", event => {
    if (!event.target.matches(".steam-spoiler") || !["Enter", " "].includes(event.key)) return;
    event.preventDefault();
    toggle(event.target);
  });
})();
