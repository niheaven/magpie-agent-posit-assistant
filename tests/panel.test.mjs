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
  for (const lang of ["en", "zh"]) {
    assert.match(html, new RegExp(`data-lang="${lang}"`));
  }
  // the panel shows the section for the window's language
  assert.match(html, /<section data-lang="zh" hidden>/);
  assert.match(read("../ui/posit-setup.js"), /await magpie\.ready/);
  assert.match(read("../ui/posit-setup.js"), /magpie\.onTheme/);
});