import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

// Keep the existing script-src 'self' policy, including on SSO's static console.
// Next's generated bootstrap remains byte-for-byte identical, served as self-hosted JS.
export async function externalizeBootstrap(html, output) {
  const pattern = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  const matches = [...html.matchAll(pattern)];
  for (const match of matches) {
    const [, attributes, source] = match;
    if (
      /\bsrc\s*=/.test(attributes) ||
      !source.trim() ||
      /\btype\s*=\s*["'](?:application\/(?:ld\+)?json)["']/.test(attributes)
    )
      continue;
    const digest = createHash("sha256")
      .update(source)
      .digest("hex")
      .slice(0, 24);
    const directory = join(output, "_next/static/trust-bootstrap");
    await mkdir(directory, { recursive: true });
    await writeFile(join(directory, digest + ".js"), source);
    html = html.replace(
      match[0],
      `<script${attributes} src="./_next/static/trust-bootstrap/${digest}.js"></script>`,
    );
  }
  return html;
}
