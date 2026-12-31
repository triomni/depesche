// Draws every Depesche icon from one SVG: `node scripts/generate-brand-icons.mjs` (needs Playwright's Chromium).
import * as NodeFSP from "node:fs/promises";
import * as NodeModule from "node:module";
import * as NodePath from "node:path";
import * as NodeURL from "node:url";

const root = NodePath.dirname(NodePath.dirname(NodeURL.fileURLToPath(import.meta.url)));
const require = NodeModule.createRequire(NodePath.join(root, "apps/web/package.json"));
const { chromium } = require("playwright");

// Two brackets around a square, drawn on a 256 tile.
const MARK =
  "M56 91 106 63V91L80 106V150L106 165V193L56 165ZM200 91 150 63V91L176 106V150L150 165V193L200 165ZM116 116H140V140H116Z";
const CHANNELS = {
  prod: { tile: "#278BCD", mark: "#FFFFFF", prefix: "black", web: "t3-black" },
  nightly: { tile: "#18191C", mark: "#FFFFFF", prefix: "nightly", web: "nightly" },
  dev: { tile: "#F1F2F4", mark: "#18191C", prefix: "blueprint", web: "blueprint" },
};

/**
 * `inset` leaves the margin macOS icons have; `radius` is a share of the tile's side. `zoom`
 * enlarges the mark, so its gaps survive at taskbar sizes.
 */
function svg({ tile, mark }, { size, inset = 0, radius = 0, zoom = 1 }) {
  const side = 1024 - inset * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024">
<rect x="${inset}" y="${inset}" width="${side}" height="${side}" rx="${side * radius}" fill="${tile}"/>
<path transform="translate(512 512) scale(${(side / 256) * zoom}) translate(-128 -128)" fill="${mark}" d="${MARK}"/></svg>`;
}

/** The uncompressed form of an icon: the Windows shell expects it for every size below 256. */
function bitmap(size, rgba) {
  const maskStride = Math.ceil(size / 32) * 4;
  const data = Buffer.alloc(40 + size * size * 4 + maskStride * size);
  data.writeUInt32LE(40, 0);
  data.writeInt32LE(size, 4);
  data.writeInt32LE(size * 2, 8);
  data.writeUInt16LE(1, 12);
  data.writeUInt16LE(32, 14);
  data.writeUInt32LE(size * size * 4 + maskStride * size, 20);
  for (let y = 0; y < size; y++) {
    const row = size - 1 - y;
    for (let x = 0; x < size; x++) {
      const from = (y * size + x) * 4;
      const to = 40 + (row * size + x) * 4;
      data[to] = rgba[from + 2];
      data[to + 1] = rgba[from + 1];
      data[to + 2] = rgba[from];
      data[to + 3] = rgba[from + 3];
      if (rgba[from + 3] === 0) {
        data[40 + size * size * 4 + row * maskStride + (x >> 3)] |= 0x80 >> (x & 7);
      }
    }
  }
  return data;
}

/** Each image is a PNG or a `bitmap`. */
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
async function pixels(image) {
  return page.evaluate(
    async (source) => {
      const picture = new Image();
      picture.src = source;
      await picture.decode();
      const canvas = new OffscreenCanvas(picture.width, picture.height);
      const context = canvas.getContext("2d");
      context.drawImage(picture, 0, 0);
      return [...context.getImageData(0, 0, picture.width, picture.height).data];
    },
    `data:image/png;base64,${image.toString("base64")}`,
  );
}
const TILE = { radius: 57 / 256 };
for (const [channel, { tile, mark, prefix, web }] of Object.entries(CHANNELS)) {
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
  // One image per taskbar and title bar size from 100 % to 400 % scaling, so Windows never resizes.
  const windows = [];
  for (const size of [16, 20, 24, 28, 30, 32, 36, 40, 48, 56, 60, 64, 72, 80, 96, 128]) {
    const image = await png(channel, { size, ...TILE, zoom: size <= 48 ? 1.3 : 1.15 });
    windows.push({ size, png: bitmap(size, await pixels(image)) });
  }
  windows.push({ size: 256, png: await png(channel, { size: 256, ...TILE, zoom: 1.15 }) });
  await out(`${web}-windows.ico`, ico(windows));

  // Icon Composer project for macOS 26 and later.
  const project = NodePath.join(root, "assets", channel, "app-icon.icon");
  await NodeFSP.rm(project, { recursive: true, force: true });
  await NodeFSP.mkdir(NodePath.join(project, "Assets"), { recursive: true });
  await NodeFSP.writeFile(
    NodePath.join(project, "Assets/mark.svg"),
    `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="48 48 160 160"><path fill="${mark}" d="${MARK}"/></svg>\n`,
  );
  const color = (hex) =>
    `srgb:${[1, 3, 5].map((at) => (Number.parseInt(hex.slice(at, at + 2), 16) / 255).toFixed(5)).join(",")},1.00000`;
  await NodeFSP.writeFile(
    NodePath.join(project, "icon.json"),
    `${JSON.stringify(
      {
        fill: { solid: color(tile) },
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
