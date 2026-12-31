// Draws every Depesche icon from one SVG: `node scripts/generate-brand-icons.mjs` (needs Playwright's Chromium).
import * as NodeFSP from "node:fs/promises";
import * as NodeModule from "node:module";
import * as NodePath from "node:path";
import * as NodeURL from "node:url";

const root = NodePath.dirname(NodePath.dirname(NodeURL.fileURLToPath(import.meta.url)));
const require = NodeModule.createRequire(NodePath.join(root, "apps/web/package.json"));
const { chromium } = require("playwright");

// A message slip whose text is the Morse letter D: dash, dot, dot.
const MARK =
  "M7 3h10a5 5 0 0 1 5 5v6a5 5 0 0 1-5 5h-6.2l-4.5 3.1A.8.8 0 0 1 5 21.4V18.6A5 5 0 0 1 2 14V8a5 5 0 0 1 5-5Zm-.2 6.6a1.4 1.4 0 0 0 0 2.8h3.6a1.4 1.4 0 0 0 0-2.8H6.8Zm7.4 0a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 0 0 0-2.8Zm4 0a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 0 0 0-2.8Z";
const CHANNELS = {
  prod: { from: "#12b8a6", to: "#1f5fd6", prefix: "black", web: "t3-black" },
  nightly: { from: "#7a5cf0", to: "#1b1f5e", prefix: "nightly", web: "nightly" },
  dev: { from: "#f0a13a", to: "#c9433f", prefix: "blueprint", web: "blueprint" },
};

/** `inset` leaves the margin macOS icons have; `radius` is a share of the tile's side. */
function svg({ from, to }, { size, inset = 0, radius = 0 }) {
  const side = 1024 - inset * 2;
  const mark = side * 0.62;
  const offset = 512 - mark / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>
<rect x="${inset}" y="${inset}" width="${side}" height="${side}" rx="${side * radius}" fill="url(#g)"/>
<path transform="translate(${offset} ${offset - side * 0.01}) scale(${mark / 24})" fill="#fff" fill-rule="evenodd" d="${MARK}"/></svg>`;
}

/** An ICO that embeds PNG images, which Windows reads since Vista. */
function ico(images) {
  const header = Buffer.alloc(6 + images.length * 16);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, png }, index) => {
    const at = 6 + index * 16;
    header.writeUInt8(size % 256, at);
    header.writeUInt8(size % 256, at + 1);
    header.writeUInt16LE(1, at + 4);
    header.writeUInt16LE(32, at + 6);
    header.writeUInt32LE(png.length, at + 8);
    header.writeUInt32LE(offset, at + 12);
    offset += png.length;
  });
  return Buffer.concat([header, ...images.map(({ png }) => png)]);
}

const browser = await chromium.launch();
const page = await browser.newPage();
async function png(channel, options) {
  await page.setViewportSize({ width: options.size, height: options.size });
  await page.setContent(
    `<style>*{margin:0}svg{display:block}</style>${svg(CHANNELS[channel], options)}`,
  );
  return page.screenshot({ omitBackground: true });
}
const TILE = { radius: 0.225 };
for (const [channel, { from, to, prefix, web }] of Object.entries(CHANNELS)) {
  const out = (name, data) => NodeFSP.writeFile(NodePath.join(root, "assets", channel, name), data);
  await out(`${prefix}-ios-1024.png`, await png(channel, { size: 1024 }));
  await out(`${prefix}-macos-1024.png`, await png(channel, { size: 1024, inset: 100, ...TILE }));
  await out(`${prefix}-universal-1024.png`, await png(channel, { size: 1024, ...TILE }));
  await out(`${web}-web-apple-touch-180.png`, await png(channel, { size: 180 }));
  const sized = {};
  for (const size of [16, 24, 32, 48, 64, 128, 192, 256, 512]) {
    sized[size] = await png(channel, { size, ...TILE });
  }
  const pack = (sizes) => ico(sizes.map((size) => ({ size, png: sized[size] })));
  await out(`${web}-web-favicon-16x16.png`, sized[16]);
  await out(`${web}-web-favicon-32x32.png`, sized[32]);
  await out(`${web}-web-icon-192x192.png`, sized[192]);
  await out(`${web}-web-icon-512x512.png`, sized[512]);
  await out(`${web}-web-favicon.ico`, pack([16, 32, 48]));
  await out(`${web}-windows.ico`, pack([16, 24, 32, 48, 64, 128, 256]));

  // Icon Composer project for macOS 26 and later.
  const project = NodePath.join(root, "assets", channel, "app-icon.icon");
  await NodeFSP.rm(project, { recursive: true, force: true });
  await NodeFSP.mkdir(NodePath.join(project, "Assets"), { recursive: true });
  await NodeFSP.writeFile(
    NodePath.join(project, "Assets/mark.svg"),
    `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="0 0 24 24"><path fill="#fff" fill-rule="evenodd" d="${MARK}"/></svg>\n`,
  );
  const color = (hex) =>
    `srgb:${[1, 3, 5].map((at) => (Number.parseInt(hex.slice(at, at + 2), 16) / 255).toFixed(5)).join(",")},1.00000`;
  await NodeFSP.writeFile(
    NodePath.join(project, "icon.json"),
    `${JSON.stringify(
      {
        fill: { "linear-gradient": [color(from), color(to)] },
        groups: [
          {
            layers: [{ "image-name": "mark.svg", name: "Mark" }],
            shadow: { kind: "neutral", opacity: 0.4 },
            translucency: { enabled: false, value: 0.5 },
          },
        ],
        "supported-platforms": { circles: ["watchOS"], squares: "shared" },
      },
      null,
      2,
    )}\n`,
  );
}
await NodeFSP.writeFile(
  NodePath.join(root, "assets/prod/logo.svg"),
  `${svg(CHANNELS.prod, { size: 1024, ...TILE })}\n`,
);
await browser.close();
