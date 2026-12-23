import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

test("the Agents page gets one panel with the MCP setup steps", () => {
  assert.deepEqual(pkg.magpie.panels, [
    {
      slot: "agents",
      file: "ui/posit-setup.html",
      title: "Posit Assistant · MCP",
      titles: { zh: "Posit Assistant · MCP 设置" },
    },
  ]);
  const html = read("../" + pkg.magpie.panels[0].file);
  assert.match(html, /<script src="_magpie\/bridge\.js"><\/script>/);
  assert.match(html, /<script type="module" src="posit-setup\.js"><\/script>/);
  // the sandbox takes scripts from files only
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/);
  assert.match(html, /<section data-lang="zh" hidden>/);
});

for (const [lang, file] of [["en", "README.md"], ["zh", "README.zh-CN.md"]]) {
  test(`${lang} panel and ${file} point to the same GitHub marketplace`, () => {
    const marketplace = "niheaven/magpie-agent-posit-assistant";
    const step = read("../" + file).split("\n").find(line => line.includes("Marketplaces"));
    assert.ok(step?.includes(`\`${marketplace}\``));
    const html = read("../" + pkg.magpie.panels[0].file);
    const section = html.match(new RegExp(`<section data-lang="${lang}"[^>]*>(.*?)</section>`, "s"))[1];
    const instruction = section.match(/<li>.*?Marketplaces.*?<\/li>/s)[0];
    assert.ok(instruction.includes(`<code>${marketplace}</code>`));
    for (const url of [`https://github.com/${marketplace}`, "https://assistant.posit.co/docs/features/plugins/"]) {
      const link = section.match(/<a\b[^>]*>/g).find(tag => tag.includes(`href="${url}"`));
      assert.match(link, /target="_blank"/);
    }
  });
}

test("the visible panel and document language follow ready and theme changes", async (t) => {
  const sections = ["en", "zh"].map(lang => ({ dataset: { lang }, hidden: lang === "zh" }));
  const documentElement = { lang: "en" };
  let changeTheme;
  globalThis.document = { documentElement, querySelectorAll: () => sections };
  globalThis.magpie = {
    ready: Promise.resolve({ lang: "zh-CN" }),
    onTheme(callback) { changeTheme = callback; },
  };
  t.after(() => {
    delete globalThis.document;
    delete globalThis.magpie;
  });
  await import("../ui/posit-setup.js");

  function checkLanguage(expected) {
    assert.equal(documentElement.lang, expected);
    assert.deepEqual(sections.filter(s => !s.hidden).map(s => s.dataset.lang), [expected]);
  }
  checkLanguage("zh");
  changeTheme({ lang: "en-US" });
  checkLanguage("en");
  changeTheme({ lang: "ZH" });
  checkLanguage("zh");
  documentElement.lang = "fr";
  changeTheme({ lang: "fr" });
  checkLanguage("en");
  changeTheme({});
  checkLanguage("en");
});
