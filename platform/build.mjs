import { spawnSync } from "node:child_process";
import { cp, mkdir, readFile, writeFile, readdir, rm } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { externalizeBootstrap } from "./static-html.mjs";
function buildNext(consoleBuild = false) {
  const build = spawnSync(
    process.platform === "win32" ? "npm.cmd" : "npm",
    ["--prefix", "web", "run", "build"],
    {
      stdio: "inherit",
      shell: process.platform === "win32",
      env: {
        ...process.env,
        NEXT_TELEMETRY_DISABLED: "1",
        TRUST_CONSOLE_BUILD: consoleBuild ? "1" : "0",
      },
    },
  );
  if (build.status !== 0) process.exit(build.status || 1);
}
buildNext();
async function prepareHtml(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = directory + "/" + entry.name;
    if (entry.isDirectory()) await prepareHtml(path);
    else if (entry.name.endsWith(".html"))
      await writeFile(
        path,
        await externalizeBootstrap(await readFile(path, "utf8"), "web/out"),
      );
  }
}
await prepareHtml("web/out");
const buildOutput = resolve("dist");
if (dirname(buildOutput) !== process.cwd())
  throw Error("Unexpected build output path");
await rm(buildOutput, { recursive: true, force: true });
await mkdir("dist", { recursive: true });
await cp("web/out", "dist", { recursive: true });
await cp("frontend/public/logo.svg", "dist/logo.svg");
await cp("frontend/public/favicon.svg", "dist/favicon.svg");
let html = await readFile("dist/index.html", "utf8");
html = html.replace(
  "</head>",
  "<link rel=\"icon\" href=\"./brand-96.png\"><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' https://sso.rifzki.my.id https://rifzki-status-intelligence.re-open.workers.dev; img-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self' https://sso.rifzki.my.id\"></head>",
);
await writeFile("dist/index.html", html);
await writeFile("dist/CNAME", "status.rifzki.my.id\n");
await writeFile("dist/.nojekyll", "");
await writeFile(
  "dist/robots.txt",
  "User-agent: *\nAllow: /\nDisallow: /admin.html\n",
);
// The admin shell is hosted alongside SSO; static Pages never receives an admin credential.
await writeFile(
  "dist/admin.html",
  '<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Trust Admin</title><p><a href="https://sso.rifzki.my.id/status-admin">Continue with Rifzki ID</a></p></html>',
);
console.log(
  "Built static status UI. No website probes, Radar calls or database writes were performed.",
);
// A distinct, supported Next basePath keeps SSO assets isolated from its own app bundle.
// Only this console export is used when publishing SSO's /status-console/ files.
buildNext(true);
await prepareHtml("web/out");
const consoleHtml = await readFile("web/out/admin.html", "utf8");
if (!consoleHtml.includes('src="/status-console/_next/static/')) {
  throw Error("Next console export does not match the SSO mount path");
}
console.log("Built Next static admin console for the existing SSO host.");
