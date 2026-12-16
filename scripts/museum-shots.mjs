import { mkdirSync } from "fs";
import { chromium } from "playwright-core";

const OUT = "/opt/cursor/artifacts";
mkdirSync(OUT, { recursive: true });

const CHROME = "/usr/local/bin/google-chrome";
const BASE = "http://localhost:3000";

async function shot(page, name) {
  const path = `${OUT}/${name}`;
  await page.screenshot({ path, fullPage: false });
  console.log("saved", path);
}

async function waitForRoom(page) {
  await page.waitForSelector("canvas", { timeout: 30000 });
  // Do not click, drag, or wheel — those change orbit zoom / open projects.
  await page.waitForTimeout(5500);
  // Guard: still on the year room, not a project detail page.
  const url = page.url();
  if (!/\/hackhive\/archive\/\d{4}\/?$/.test(url)) {
    throw new Error(`left year room unexpectedly: ${url}`);
  }
}

async function captureYears(browser, width, height, suffix) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  for (const year of [2024, 2025, 2026]) {
    await page.goto(`${BASE}/hackhive/archive/${year}`, { waitUntil: "networkidle", timeout: 60000 });
    await waitForRoom(page);
    await shot(page, `year-room-${year}-${suffix}.png`);
  }
  await context.close();
}

async function captureHover(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  await page.goto(`${BASE}/hackhive/archive/2024`, { waitUntil: "networkidle", timeout: 60000 });
  await waitForRoom(page);
  let hovered = false;
  const box = await page.locator("canvas").boundingBox();
  if (box) {
    outer: for (let yi = 0.28; yi <= 0.62; yi += 0.04) {
      for (let xi = 0.28; xi <= 0.72; xi += 0.035) {
        const x = box.x + box.width * xi;
        const y = box.y + box.height * yi;
        await page.mouse.move(x, y);
        await page.waitForTimeout(120);
        const hoverName = await page.evaluate(() => {
          const els = [...document.querySelectorAll("p")];
          const el = els.find((node) => {
            const cls = typeof node.className === "string" ? node.className : "";
            return cls.includes("hoverName") && (node.textContent || "").trim().length > 0;
          });
          return el ? el.textContent.trim() : null;
        });
        if (hoverName) {
          console.log("hover label:", hoverName, "at", x.toFixed(0), y.toFixed(0));
          hovered = true;
          await page.waitForTimeout(500);
          await shot(page, "year-room-2024-hover-desktop.png");
          break outer;
        }
      }
    }
  }
  if (!hovered) {
    console.warn("hover label not found; capturing mid-sweep anyway");
    await page.mouse.move(640, 420);
    await page.waitForTimeout(500);
    await shot(page, "year-room-2024-hover-desktop.png");
  }
  await context.close();
}

async function main() {
  const browser = await chromium.launch({
    executablePath: CHROME,
    headless: true,
    args: ["--use-gl=angle", "--enable-webgl", "--ignore-gpu-blocklist", "--no-sandbox", "--disable-dev-shm-usage"],
  });

  await captureYears(browser, 1440, 900, "desktop-1440");
  await captureHover(browser);
  await captureYears(browser, 1280, 720, "desktop-1280");
  await captureYears(browser, 820, 1180, "tablet-820");
  await captureYears(browser, 390, 844, "phone-390");

  await browser.close();
  console.log("done");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
