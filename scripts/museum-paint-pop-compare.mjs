/**
 * Capture painting-pop mockups (current / a / b / c) for each year room and
 * build one labelled comparison strip per year.
 */
import { mkdirSync, readFileSync, writeFileSync } from "fs";
import { chromium } from "playwright-core";
import sharp from "sharp";

const OUT = "/opt/cursor/artifacts";
mkdirSync(OUT, { recursive: true });

const CHROME = "/usr/local/bin/google-chrome";
const BASE = "http://localhost:3000";
const VARIANTS = [
  { id: "current", label: "Current" },
  { id: "a", label: "A · Halo + lights" },
  { id: "b", label: "B · Bright + mats" },
  { id: "c", label: "C · Full pop" },
];
const YEARS = [2024, 2025, 2026];
const VIEW = { width: 1440, height: 900 };

async function waitForRoom(page) {
  await page.waitForSelector("canvas", { timeout: 45000 });
  await page.waitForTimeout(6000);
  const url = page.url();
  if (!/\/hackhive\/archive\/\d{4}/.test(url)) {
    throw new Error(`left year room unexpectedly: ${url}`);
  }
}

async function captureVariant(page, year, variant) {
  const qs = variant.id === "current" ? "" : `?pop=${variant.id}`;
  await page.goto(`${BASE}/hackhive/archive/${year}${qs}`, {
    waitUntil: "networkidle",
    timeout: 90000,
  });
  await waitForRoom(page);
  const path = `${OUT}/paint-pop-${year}-${variant.id}.png`;
  await page.screenshot({ path, fullPage: false });
  console.log("saved", path);
  return path;
}

async function labelPanel(path, label, width, height) {
  const bar = 48;
  const svg = Buffer.from(`
    <svg width="${width}" height="${bar}" xmlns="http://www.w3.org/2000/svg">
      <rect width="100%" height="100%" fill="#0a0a0c"/>
      <text x="24" y="${Math.round(bar * 0.68)}" fill="#fff6e0"
        font-family="ui-monospace, SFMono-Regular, Menlo, monospace"
        font-size="22">${label.replace(/&/g, "&amp;")}</text>
    </svg>
  `);
  const labelled = `${path.replace(/\.png$/, "")}-labelled.png`;
  await sharp(path)
    .resize(width, height, { fit: "cover", position: "centre" })
    .extend({ top: bar, background: "#0a0a0c" })
    .composite([{ input: svg, top: 0, left: 0 }])
    .png()
    .toFile(labelled);
  return labelled;
}

async function buildComparison(year, panelPaths) {
  const panelW = 720;
  const panelH = 450;
  const labelled = [];
  for (let i = 0; i < panelPaths.length; i++) {
    labelled.push(await labelPanel(panelPaths[i], VARIANTS[i].label, panelW, panelH));
  }
  const row1 = await sharp({
    create: {
      width: panelW * 2,
      height: panelH + 48,
      channels: 3,
      background: "#050505",
    },
  })
    .composite([
      { input: labelled[0], top: 0, left: 0 },
      { input: labelled[1], top: 0, left: panelW },
    ])
    .png()
    .toBuffer();

  const row2 = await sharp({
    create: {
      width: panelW * 2,
      height: panelH + 48,
      channels: 3,
      background: "#050505",
    },
  })
    .composite([
      { input: labelled[2], top: 0, left: 0 },
      { input: labelled[3], top: 0, left: panelW },
    ])
    .png()
    .toBuffer();

  const titleH = 56;
  const title = Buffer.from(`
    <svg width="${panelW * 2}" height="${titleH}" xmlns="http://www.w3.org/2000/svg">
      <rect width="100%" height="100%" fill="#050505"/>
      <text x="28" y="38" fill="#ffe9c0"
        font-family="ui-monospace, SFMono-Regular, Menlo, monospace"
        font-size="26">${year} painting pop — Current → A → B → C</text>
    </svg>
  `);

  const out = `${OUT}/paint-pop-${year}-comparison.png`;
  await sharp({
    create: {
      width: panelW * 2,
      height: titleH + (panelH + 48) * 2,
      channels: 3,
      background: "#050505",
    },
  })
    .composite([
      { input: title, top: 0, left: 0 },
      { input: row1, top: titleH, left: 0 },
      { input: row2, top: titleH + panelH + 48, left: 0 },
    ])
    .png()
    .toFile(out);
  console.log("comparison", out);
  return out;
}

async function main() {
  const browser = await chromium.launch({
    executablePath: CHROME,
    headless: true,
    args: [
      "--use-gl=angle",
      "--use-angle=swiftshader-webgl",
      "--ignore-gpu-blocklist",
      "--enable-webgl",
      "--no-sandbox",
    ],
  });

  const context = await browser.newContext({
    viewport: VIEW,
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();

  for (const year of YEARS) {
    const paths = [];
    for (const variant of VARIANTS) {
      paths.push(await captureVariant(page, year, variant));
    }
    await buildComparison(year, paths);
  }

  await browser.close();
  console.log("done");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
