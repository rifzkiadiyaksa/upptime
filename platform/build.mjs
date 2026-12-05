import { spawnSync } from "node:child_process";
import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
const build = spawnSync(
  process.platform === "win32" ? "npm.cmd" : "npm",
  ["--prefix", "web", "run", "build"],
  { stdio: "inherit", shell: process.platform === "win32" },
);
if (build.status !== 0) process.exit(build.status || 1);
await mkdir("dist", { recursive: true });
await cp("web/dist", "dist", { recursive: true });
await cp("frontend/public/logo.svg", "dist/logo.svg");
await cp("frontend/public/favicon.svg", "dist/favicon.svg");
let html = await readFile("dist/index.html", "utf8");
html = html.replace(
  "</head>",
  "<link rel=\"icon\" href=\"./favicon.svg\"><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' https://sso.rifzki.my.id https://rifzki-status-intelligence.re-open.workers.dev; img-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self' https://sso.rifzki.my.id\"></head>",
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
  '<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Rifzki Trust Admin</title><p><a href="https://sso.rifzki.my.id/status-admin">Continue with Rifzki ID</a></p></html>',
);
console.log(
  "Built static status UI. No website probes, Radar calls or database writes were performed.",
);
