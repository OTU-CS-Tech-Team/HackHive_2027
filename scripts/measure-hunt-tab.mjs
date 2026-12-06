#!/usr/bin/env node
/**
 * Measures scavenger-hunt tab switch cost against a local mock Supabase.
 * Usage:
 *   HUNT_OPENS_AT=<iso> node scripts/measure-hunt-tab.mjs --label hunt-baseline --port 3000
 */
import { chromium } from "playwright-core";
import { setTimeout as sleep } from "node:timers/promises";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const LABEL = process.argv.includes("--label")
  ? process.argv[process.argv.indexOf("--label") + 1]
  : "hunt";
const APP_PORT = Number(
  process.argv.includes("--port") ? process.argv[process.argv.indexOf("--port") + 1] : 3000,
);
const OUT_DIR = path.join(ROOT, "tmp", "latency");
const ROUNDS = 6;

const ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";

function base64url(value) {
  return Buffer.from(value)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function sessionCookie() {
  const now = Math.floor(Date.now() / 1000);
  const session = {
    access_token: ANON_KEY,
    token_type: "bearer",
    expires_in: 3600,
    expires_at: now + 3600,
    refresh_token: "mock-refresh-token",
    user: {
      id: "11111111-1111-1111-1111-111111111111",
      email: "accepted@example.test",
      role: "authenticated",
      aud: "authenticated",
      app_metadata: { provider: "email" },
      user_metadata: { full_name: "Accepted Hacker" },
      email_confirmed_at: "2026-01-01T00:00:00.000Z",
    },
  };
  return {
    name: "sb-127-auth-token",
    value: `base64-${base64url(JSON.stringify(session))}`,
    domain: "127.0.0.1",
    path: "/",
    httpOnly: false,
    secure: false,
    sameSite: "Lax",
  };
}

async function waitForUrl(url, timeoutMs = 60_000) {
  const startAt = Date.now();
  while (Date.now() - startAt < timeoutMs) {
    try {
      const res = await fetch(url, { redirect: "manual" });
      if (res.status > 0) return;
    } catch {
      // keep waiting
    }
    await sleep(400);
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  await waitForUrl(`http://127.0.0.1:${APP_PORT}/dashboard?tab=schedule`);

  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || "/usr/local/bin/google-chrome",
    headless: true,
  });
  const page = await browser.newPage();
  page.on("pageerror", (error) => {
    console.error("[pageerror]", error.message);
  });
  page.on("console", (msg) => {
    if (msg.type() === "error") console.error("[console.error]", msg.text());
  });
  await page.context().addCookies([sessionCookie()]);
  await page.goto(`http://127.0.0.1:${APP_PORT}/dashboard?tab=schedule`, { waitUntil: "networkidle" });
  const nav = page.getByRole("navigation", { name: "Dashboard" });
  await nav.waitFor({ state: "visible" });
  await sleep(800);

  const results = [];
  for (let i = 0; i < ROUNDS; i++) {
    await nav.getByRole("link", { name: "Schedule", exact: true }).click();
    await page.waitForURL(/tab=schedule|\/dashboard\/?$/, { timeout: 10_000 });
    await sleep(150);

    const huntLink = nav.getByRole("link", { name: "Scavenger hunt", exact: true });
    try {
      await huntLink.waitFor({ state: "visible", timeout: 10_000 });
    } catch (error) {
      const dump = {
        url: page.url(),
        links: await nav.getByRole("link").allTextContents().catch(() => []),
        body: (await page.locator("body").innerText().catch(() => "")).slice(0, 1500),
      };
      console.error("[hunt-link-missing]", JSON.stringify(dump, null, 2));
      throw error;
    }
    const started = await page.evaluate(() => performance.now());
    await huntLink.click();

    // Wait until hunt UI is interactive. When unlocked, require map chrome so the
    // first-visit cost includes mounting the canvas scene (not just the scavenger list).
    await page.waitForFunction(() => {
      const text = document.body?.innerText || "";
      const locked = /Come back then|hunt opens/i.test(text);
      if (locked) return true;
      const hasHeading = [...document.querySelectorAll("h2")].some((node) =>
        /scavenger hunt/i.test(node.textContent || ""),
      );
      const canvas = document.querySelector("canvas[data-polonsky-backdrop]");
      const canvasVisible = Boolean(canvas && getComputedStyle(canvas).visibility !== "hidden");
      const musicToggle = [...document.querySelectorAll("button")].some((node) =>
        /music on|music off/i.test(node.textContent || ""),
      );
      return hasHeading && (musicToggle || canvasVisible);
    }, null, { timeout: 20_000 });

    // Two frames after paint.
    const durationMs = await page.evaluate(async (start) => {
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      return Number((performance.now() - start).toFixed(1));
    }, started);

    const state = await page.evaluate(() => {
      const text = document.body?.innerText || "";
      const canvas = document.querySelector("canvas[data-polonsky-backdrop]");
      return {
        locked: /Come back then|hunt opens/i.test(text),
        hasCanvas: Boolean(canvas),
        canvasVisible: Boolean(canvas && getComputedStyle(canvas).visibility !== "hidden"),
        hasMusicToggle: [...document.querySelectorAll("button")].some((node) =>
          /music on|music off/i.test(node.textContent || ""),
        ),
        hasScavengerHeading: [...document.querySelectorAll("h2")].some((node) =>
          /scavenger hunt/i.test(node.textContent || ""),
        ),
        url: location.pathname + location.search,
      };
    });

    results.push({ round: i + 1, durationMs, ...state });
    await sleep(200);
  }

  await browser.close();

  const firstMs = results[0]?.durationMs ?? null;
  const warm = results.slice(1);
  const warmAvgMs =
    warm.length > 0 ? Math.round(warm.reduce((sum, row) => sum + row.durationMs, 0) / warm.length) : null;
  const avgMs = Math.round(results.reduce((sum, row) => sum + row.durationMs, 0) / results.length);
  const summary = {
    label: LABEL,
    measuredAt: new Date().toISOString(),
    huntOpensAt: process.env.HUNT_OPENS_AT || null,
    firstMs,
    warmAvgMs,
    avgMs,
    results,
  };
  const outFile = path.join(OUT_DIR, `${LABEL}.json`);
  fs.writeFileSync(outFile, JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary, null, 2));
  console.log(`Wrote ${outFile}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
