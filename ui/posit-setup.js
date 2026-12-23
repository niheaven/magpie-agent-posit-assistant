// The panel's text is static: it answers the window so the panel is shown,
// and shows the section for the window's language.
const show = (lang) => {
  const want = String(lang || "").toLowerCase().startsWith("zh") ? "zh" : "en";
  document.documentElement.lang = want;
  for (const section of document.querySelectorAll("[data-lang]")) {
    section.hidden = section.dataset.lang !== want;
  }
};

show((await magpie.ready).lang);
if (typeof magpie.onTheme === "function") {
  magpie.onTheme((theme) => show(theme.lang));
}
