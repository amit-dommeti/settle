import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
const read = file => readFileSync(resolve(root, file), "utf8");

test("the film, instrument and mix lab ship with every local asset and module", () => {
  const closed = new Set();
  function visit(path) {
    if (closed.has(path)) return;
    closed.add(path);
    assert.ok(existsSync(path), path);
    if (!/\.(?:html|mjs|css)$/.test(path)) return;
    const source = read(path);
    const refs = /(?:src="|href="|from "|new URL\("|url\()([^"'\s)#?]+)/g;
    for (const [, target] of source.matchAll(refs)) {
      if (!/^(\.\/|assets\/)/.test(target)) continue;
      visit(resolve(dirname(path), target));
    }
  }
  for (const path of ["index.html", "film.html"]) visit(resolve(root, path));
  for (const path of ["src/monitor.mjs", "src/weights.mjs", "assets/Settle.mp4", "assets/film.vtt"])
    assert.ok(closed.has(resolve(root, path)), path);
  assert.match(read("film.html"), /id="lab"/);
});

test("the MP4 metadata precedes its media and includes audio and video", () => {
  const bytes = readFileSync(resolve(root, "assets/Settle.mp4"));
  assert.equal(bytes.toString("ascii", 4, 8), "ftyp");
  assert.ok(bytes.indexOf("moov") > 0 && bytes.indexOf("moov") < bytes.indexOf("mdat"));
  for (const atom of ["soun", "vide", "avc1", "mp4a"]) assert.ok(bytes.includes(atom));
  assert.match(read("assets/film.vtt"), /^WEBVTT/);
});
