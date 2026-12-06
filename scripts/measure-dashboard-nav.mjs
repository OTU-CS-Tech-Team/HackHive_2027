#!/usr/bin/env node
/**
 * Measures dashboard tab-switch latency against a local mock Supabase.
 * Usage: node scripts/measure-dashboard-nav.mjs [--label baseline|after] [--port 3000]
 *
 * Expects mock supabase already listening on MOCK_SUPABASE_PORT (default 54321)
 * and a production `next start` already running on --port, OR starts next start itself
 * when --start-app is passed.
 */
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const LABEL = process.argv.includes("--label")
  ? process.argv[process.argv.indexOf("--label") + 1]
  : "run";
const APP_PORT = Number(
  process.argv.includes("--port") ? process.argv[process.argv.indexOf("--port") + 1] : 3000,
);
const START_APP = process.argv.includes("--start-app");
const OUT_DIR = path.join(ROOT, "tmp", "latency");
const TABS = ["application", "checkout", "hunt", "shop", "profile", "schedule"];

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

function start(command, args, env = {}) {
  const child = spawn(command, args, {
    cwd: ROOT,
    env: { ...process.env, ...env },
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (chunk) => process.stdout.write(`[app] ${chunk}`));
  child.stderr.on("data", (chunk) => process.stderr.write(`[app] ${chunk}`));
  return child;
}

async function waitForUrl(url, timeoutMs = 120_000) {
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

const LINK_NAME = {
  application: "Application",
  checkout: "Hardware checkout",
  hunt: "Scavenger hunt",
  shop: "Points shop",
  profile: "Profile",
  schedule: "Schedule",
};

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  let app = null;
  if (START_APP) {
    app = start("npx", ["next", "start", "-p", String(APP_PORT), "-H", "127.0.0.1"], {
      PORT: String(APP_PORT),
    });
  }

  const stop = () => {
    app?.kill("SIGTERM");
  };
  process.on("exit", stop);
  process.on("SIGINT", () => {
    stop();
    process.exit(130);
  });

  await waitForUrl(`http://127.0.0.1:${APP_PORT}/dashboard?tab=schedule`);

  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || "/usr/local/bin/google-chrome",
    headless: true,
  });
  const page = await browser.newPage();
  await page.context().addCookies([sessionCookie()]);

  await page.addInitScript(() => {
    window.__navTimings = [];
    const originalLog = console.log.bind(console);
    console.log = (...args) => {
      if (typeof args[0] === "string" && args[0].includes("[dashboard] client navigation")) {
        window.__navTimings.push(args[1]);
      }
      originalLog(...args);
    };
  });

  await page.goto(`http://127.0.0.1:${APP_PORT}/dashboard?tab=schedule`, {
    waitUntil: "networkidle",
  });
  // Warm the session shell / private cache before measuring switches.
  await page.getByRole("link", { name: "Application", exact: true }).first().click();
  await page.waitForURL(/tab=application/);
  await page.waitForTimeout(500);
  await page.getByRole("link", { name: "Schedule", exact: true }).first().click();
  await page.waitForURL(/tab=schedule/);
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    window.__navTimings = [];
  });

  async function switchTo(tab, { hoverMs = 400 } = {}) {
    const linkName = LINK_NAME[tab];
    const link = page.getByRole("navigation", { name: "Dashboard" }).getByRole("link", { name: linkName, exact: true });
    await link.hover();
    await page.waitForTimeout(hoverMs);

    const started = performance.now();
    let sawFullPageLoading = false;
    const loadingProbe = page
      .waitForFunction(
        () => {
          const main = document.querySelector("main");
          return Boolean(main && main.childElementCount <= 1 && /Loading…/.test(main.textContent || ""));
        },
        null,
        { timeout: 600 },
      )
      .then(() => {
        sawFullPageLoading = true;
      })
      .catch(() => {});

    await page.evaluate(() => {
      window.__navTimings = [];
    });
    await link.click();
    await page.waitForURL((url) => {
      const current = url.searchParams.get("tab");
      return current === tab || (tab === "schedule" && (current === "schedule" || current === null));
    });
    await page.getByRole("navigation", { name: "Dashboard" }).waitFor({ state: "visible" });
    await page.waitForFunction(() => {
      const mains = [...document.querySelectorAll("main")];
      return !mains.some((main) => main.childElementCount <= 1 && /Loading…/.test(main.textContent || ""));
    });
    // Prefer tab-specific heading when present; schedule uses "Schedule".
    await page.getByRole("heading", { level: 2 }).first().waitFor({ state: "visible", timeout: 15_000 }).catch(() => {});
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const durationMs = Number((performance.now() - started).toFixed(1));
    // Don't await the loading probe for duration — it times out when Loading never appears.
    await Promise.race([loadingProbe, sleep(0)]);
    const clientTimings = await page.evaluate(() => window.__navTimings || []);
    const sidebarVisible = await page.getByRole("navigation", { name: "Dashboard" }).isVisible();
    return {
      tab,
      durationMs,
      sawFullPageLoading,
      sidebarVisible,
      clientDurationMs: clientTimings.at(-1)?.durationMs ?? null,
    };
  }

  // Cold: first visit to each tab. Warm: second visit after private caches / prefetch fill.
  const cold = [];
  for (const tab of TABS) cold.push(await switchTo(tab));
  const warm = [];
  for (const tab of TABS) warm.push(await switchTo(tab, { hoverMs: 200 }));
  const results = [...cold.map((row) => ({ ...row, phase: "cold" })), ...warm.map((row) => ({ ...row, phase: "warm" }))];

  await browser.close();
  stop();

  const avg = (rows, key) =>
    rows.length ? Math.round(rows.reduce((sum, row) => sum + (row[key] ?? 0), 0) / rows.length) : null;
  const coldRows = results.filter((row) => row.phase === "cold");
  const warmRows = results.filter((row) => row.phase === "warm");
  const summary = {
    label: LABEL,
    measuredAt: new Date().toISOString(),
    mockDelayMs: Number(process.env.MOCK_SUPABASE_DELAY_MS || 120),
    results,
    coldAvgMs: avg(coldRows, "durationMs"),
    warmAvgMs: avg(warmRows, "durationMs"),
    coldAvgClientMs: avg(
      coldRows.filter((row) => row.clientDurationMs != null),
      "clientDurationMs",
    ),
    warmAvgClientMs: avg(
      warmRows.filter((row) => row.clientDurationMs != null),
      "clientDurationMs",
    ),
    fullPageLoadingCount: results.filter((row) => row.sawFullPageLoading).length,
    sidebarAlwaysVisible: results.every((row) => row.sidebarVisible),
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
