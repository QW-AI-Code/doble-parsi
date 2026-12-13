/**
 * 1.4.0: the subtitle must go UNDER the YouTube quick panel, never over it.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const read = (rel) => readFile(new URL(`../${rel}`, import.meta.url), "utf8");

/** The pure cut-out helper, lifted out of the classic stage script. */
async function loadCutout() {
  const stage = await read("src/overlay/stage.js");
  const start = stage.indexOf("function panelCutout(");
  const end = stage.indexOf("\n  }\n", start);
  assert.ok(start > 0 && end > start, "panelCutout exists in stage.js");
  const source = stage.slice(start, end + 4);
  const context = { PANEL_GAP_PX: 6, Math };
  vm.runInNewContext(`${source}\nthis.panelCutout = panelCutout;`, context);
  return context.panelCutout;
}

test("the quick panel sits on the top-most layer", async () => {
  const panel = await read("src/overlay/yt-controls.js");
  assert.match(panel, /zIndex: "2147483647"/);
  const stage = await read("src/overlay/stage.js");
  assert.match(stage, /zIndex: "2147483000"/, "the subtitle stays one level lower");
});

test("opening and closing the panel is announced to the subtitle stage", async () => {
  const panel = await read("src/overlay/yt-controls.js");
  const body = panel.slice(panel.indexOf("function openPanel("), panel.indexOf("function openPanel(") + 600);
  assert.match(body, /host\.dataset\.open = "1"/);
  assert.match(body, /delete host\.dataset\.open/);
});

test("the stage cuts the panel's rectangle out of itself while it is open", async () => {
  const stage = await read("src/overlay/stage.js");
  assert.match(stage, /data-doble-parsi="mini"/);
  assert.match(stage, /avoidQuickPanel\(now\);/);
  assert.match(stage, /setProperty\("clip-path", next\)/);
  assert.match(stage, /removeProperty\("clip-path"\)/);
});

test("the cut-out is the panel's box plus a small gap, as an evenodd hole", async () => {
  const cutout = await loadCutout();
  const path = cutout({ left: 600, top: 210, right: 870, bottom: 470, width: 270, height: 260 });
  assert.ok(path.startsWith("polygon(evenodd, 0px 0px, 100% 0px, 100% 100%, 0px 100%, 0px 0px, "), path);
  assert.ok(path.includes("594px 204px, 876px 204px, 876px 476px, 594px 476px, 594px 204px"), path);
  assert.equal(cutout(null), "");
  assert.equal(cutout({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }), "", "a hidden panel cuts nothing");
});
