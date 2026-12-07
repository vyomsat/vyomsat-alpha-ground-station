/* Station stylesheet bundles (Dec 2026 restructure, the same scheme as vyomsat.com).
   assets/css/src/bundles.json lists each bundle's source files in cascade order. Every file is wrapped in the cascade
   layer named by its folder; the layer order (vendor, tokens, base, components, pages, overrides) is declared at the top
   of every bundle, so a later layer always wins over an earlier one, whatever the selector weight. See assets/css/README.md.
     vendor.min.css     Bootstrap 5.3.3 (trimmed) and Phosphor icons 2.1.1          documentation page
     vyomsat.min.css    vyomsat.com tokens, defaults, header, drawer, footer, buttons   documentation page
     page-docs.min.css  the documentation page itself                                    documentation page
     console.min.css    the console: its tokens, the glass shine and its styles         console
   It then stamps ?v=<content hash> on every stylesheet and script link in the pages listed in bundles.json.
   usage: npm run build:css   (node tools/bundle-css.js) */
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const { transform } = require("lightningcss");
const ROOT = path.join(__dirname, "..");
const SRC = path.join(ROOT, "assets", "css", "src");
const OUT = path.join(ROOT, "assets", "css");
const manifest = JSON.parse(fs.readFileSync(path.join(SRC, "bundles.json"), "utf8"));
// the pages use color-mix(), :has() and cascade layers, so target browsers that support them
const targets = { chrome: 111 << 16, safari: (16 << 16) | (4 << 8), firefox: 113 << 16, edge: 111 << 16 };
const layerOf = (f) => {
  const l = f.split("/")[0];
  if (!manifest.layers.includes(l)) throw new Error(`bundle: ${f} is not in a layer folder (${manifest.layers.join(", ")})`);
  return l;
};
// @charset is only valid as the very first rule of a file, so it is written once at the top of a bundle that needs it
const read = (f) => fs.readFileSync(path.join(SRC, f), "utf8").replace(/\/\*# sourceMappingURL=[^*]*\*\//g, "").replace(/@charset\s+"[^"]*";/gi, "");
const report = [];
for (const [name, b] of Object.entries(manifest.bundles)) {
  // each page loads either vendor first or the console bundle alone, so every bundle declares the layer order
  const css = `@layer ${manifest.layers.join(", ")};\n` + b.files.map((f) => `/* ${f} */\n@layer ${layerOf(f)}{\n${read(f)}\n}`).join("\n");
  const out = transform({ filename: name + ".css", code: Buffer.from(css), minify: true, targets });
  // licence notices (/*! ... */) from the sources survive minification at the top of the bundle
  const notices = b.files.flatMap((f) => read(f).match(/\/\*![\s\S]*?\*\//g) || []).map((c) => c.replace(/\n\s*\*(?!\/)/g, " ").replace(/\s+/g, " "));
  let code = notices.join("\n") + (notices.length ? "\n" : "") + out.code.toString();
  if (/[^\x00-\x7f]/.test(code)) code = '@charset "UTF-8";\n' + code;
  fs.writeFileSync(path.join(OUT, name + ".min.css"), code);
  report.push(`${name} ${Buffer.byteLength(code)}`);
}
// cache busting: ?v= is the first 10 hex digits of the file's MD5, for every local stylesheet and script
const hash = (f) => crypto.createHash("md5").update(fs.readFileSync(f)).digest("hex").slice(0, 10);
for (const page of manifest.pages) {
  const file = path.join(ROOT, page);
  const html = fs.readFileSync(file, "utf8").replace(/((?:href|src)=")((?:\.\.\/)?assets\/(?:css|js)\/[\w.-]+\.(?:css|js))\?v=[\w]+"/g,
    (m, a, url) => `${a}${url}?v=${hash(path.join(path.dirname(file), url))}"`);
  fs.writeFileSync(file, html);
}
console.log("css bundles: " + report.join(", ") + "; links stamped in " + manifest.pages.join(", "));
