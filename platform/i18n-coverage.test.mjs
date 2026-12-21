import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { runInNewContext } from "node:vm";

test("public/admin labels, visible form messages, and API validation errors have Indonesian copies", async () => {
  const catalog = new Map();
  for (const name of ["catalog.ts", "catalog-platform.ts"]) {
    const source = await readFile(
      new URL("../web/src/" + name, import.meta.url),
      "utf8",
    );
    for (const row of runInNewContext(source.slice(source.indexOf("=") + 1)))
      catalog.set(row[0], row[1]);
  }
  const required = new Set([
    "Slowest first",
    "Newest first",
    "Sort",
    "Default",
    "Close",
    "Original content awaiting translation",
  ]);
  for (const name of (
    await readdir(new URL("../web/src/", import.meta.url))
  ).filter((n) => n.endsWith(".tsx"))) {
    const source = await readFile(
      new URL("../web/src/" + name, import.meta.url),
      "utf8",
    );
    for (const m of source.matchAll(
      /\bt\(\s*"([^"]+)"|\b(?:label|title|description|message)="([^"]+)"/g,
    ))
      required.add(m[1] || m[2]);
  }
  for (const name of ["store.ts", "core.mjs", "content.mjs"]) {
    const source = await readFile(
      new URL("./sso/lib/status/" + name, import.meta.url),
      "utf8",
    );
    for (const m of source.matchAll(/Error\(\s*"([^"]+)"/g))
      if (m[1].includes(" ")) required.add(m[1]);
  }
  required.delete("Trust"); // Brand names remain unchanged.
  assert.deepEqual(
    [...required].filter((key) => !catalog.get(key)),
    [],
  );
});
