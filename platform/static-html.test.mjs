import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { externalizeBootstrap } from "./static-html.mjs";

test("static Next bootstrap preserves exact script content/order under self-only CSP", async () => {
  const temp = await mkdtemp(join(tmpdir(), "trust-static-test-"));
  try {
    const first = "self.__next_f=self.__next_f||[];\n",
      second = 'self.__next_f.push([1,"Bahasa Indonesia · English"]);';
    const input = `<script>${first}</script><script src="./existing.js" async></script><script>${second}</script><script type="application/ld+json">{"name":"Trust"}</script>`;
    const output = await externalizeBootstrap(input, temp);
    const sources = [...output.matchAll(/src="\.\/(_next[^\"]+)"/g)].map(
      (m) => m[1],
    );
    assert.equal(sources.length, 2);
    assert.equal(await readFile(join(temp, sources[0]), "utf8"), first);
    assert.equal(await readFile(join(temp, sources[1]), "utf8"), second);
    assert(output.indexOf(sources[0]) < output.indexOf("existing.js"));
    assert(output.indexOf("existing.js") < output.indexOf(sources[1]));
    assert.match(output, /<script type="application\/ld\+json">/);
    assert.equal(await externalizeBootstrap(output, temp), output);
  } finally {
    if (
      dirname(resolve(temp)) !== resolve(tmpdir()) ||
      !temp.includes("trust-static-test-")
    )
      throw Error("Unexpected test path");
    await rm(temp, { recursive: true, force: true });
  }
});

test("the public application builds with Next static export and retains independent admin entry", async () => {
  const pkg = JSON.parse(await readFile("web/package.json", "utf8"));
  assert.match(pkg.dependencies.next, /^16\./);
  assert.equal(pkg.scripts.build, "next build");
  assert.equal(pkg.dependencies.vite, undefined);
  const publicPage = await readFile("web/app/public-page.tsx", "utf8");
  const adminPage = await readFile("web/app/admin/admin-page.tsx", "utf8");
  assert.doesNotMatch(publicPage, /AdminApp|admin-app/);
  assert.match(adminPage, /AdminApp/);
});

test("the SSO export uses a dedicated basePath without redirecting the expected output directory", async () => {
  const previous = process.env.TRUST_CONSOLE_BUILD;
  try {
    process.env.TRUST_CONSOLE_BUILD = "1";
    const { default: configure } =
      await import("../web/next.config.mjs?console-contract");
    const config = configure("phase-production-build");
    assert.equal(config.output, "export");
    assert.equal(config.basePath, "/status-console");
    assert.equal(config.distDir, undefined);
  } finally {
    if (previous === undefined) delete process.env.TRUST_CONSOLE_BUILD;
    else process.env.TRUST_CONSOLE_BUILD = previous;
  }
});
