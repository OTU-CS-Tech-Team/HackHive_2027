#!/usr/bin/env node
/**
 * Local-only mock Supabase (Auth + PostgREST-ish) for dashboard latency measurements.
 * Never points at production. Artificial per-query delay makes the old waterfall visible.
 */
import http from "node:http";

const PORT = Number(process.env.MOCK_SUPABASE_PORT || 54321);
const DELAY_MS = Number(process.env.MOCK_SUPABASE_DELAY_MS || 120);

const USER = {
  id: "11111111-1111-1111-1111-111111111111",
  email: "accepted@example.test",
  role: "authenticated",
  aud: "authenticated",
  app_metadata: { provider: "email" },
  user_metadata: { full_name: "Accepted Hacker" },
  email_confirmed_at: "2026-01-01T00:00:00.000Z",
};

const TABLES = {
  profiles: [
    {
      id: USER.id,
      full_name: "Accepted Hacker",
      avatar_url: null,
      school: "Ontario Tech",
      linkedin_url: null,
      github_url: null,
      instagram_url: null,
      slack_url: null,
      looking_for_team: false,
      avatar: null,
    },
  ],
  admin_users: [],
  applications: [{ user_id: USER.id, decision: "accepted", status: "submitted" }],
  role_applications: [],
  hardware_items: [
    { id: "hw-1", name: "Arduino Uno", description: "Mock board", image_url: null, stock: 3, sort_order: 1 },
  ],
  item_requests: [],
  scavenger_items: [{ id: "hunt-1", name: "Golden acorn", clue: "Near the meadow", points: 10, sort_order: 1 }],
  shop_items: [
    {
      id: "shop-1",
      name: "Sticker pack",
      description: "Mock",
      image_url: null,
      cost: 50,
      stock: 10,
      active: true,
      sort_order: 1,
    },
  ],
  point_balances: [{ user_id: USER.id, balance: 120 }],
  point_transactions: [],
  events: [
    {
      id: "evt-1",
      title: "Opening ceremony",
      description: null,
      category_id: "general",
      location: "Main hall",
      host: null,
      starts_at: "2027-01-29T18:00:00-05:00",
      ends_at: "2027-01-29T19:00:00-05:00",
      points: 0,
    },
  ],
  event_categories: [{ id: "general", name: "General", color: "amber", sort_order: 1 }],
  emergency_info: [],
  checkin_tokens: [],
  sponsors: [],
  speakers_judges: [],
  teammate_bookmarks: [],
  recruiting_teams: [],
  team_memberships: [],
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function send(res, status, body, extraHeaders = {}) {
  const payload = body === "" ? "" : JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json",
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "*",
    "access-control-expose-headers": "*",
    ...extraHeaders,
  });
  res.end(payload);
}

function filterRows(table, url) {
  let rows = structuredClone(TABLES[table] ?? []);
  for (const [key, value] of url.searchParams.entries()) {
    if (key === "select" || key === "order" || key === "offset" || key === "limit") continue;
    const match = /^(eq|neq|gt|gte|lt|lte|not|is)\.(.*)$/.exec(value);
    if (!match) continue;
    const [, operator, raw] = match;
    if (operator === "eq") rows = rows.filter((row) => String(row[key]) === raw);
    else if (operator === "neq") rows = rows.filter((row) => String(row[key]) !== raw);
    else if (operator === "gt") rows = rows.filter((row) => Number(row[key]) > Number(raw));
    else if (operator === "gte") rows = rows.filter((row) => Number(row[key]) >= Number(raw));
    else if (operator === "lt") rows = rows.filter((row) => Number(row[key]) < Number(raw));
    else if (operator === "lte") rows = rows.filter((row) => Number(row[key]) <= Number(raw));
    else if (operator === "is" && raw === "null") rows = rows.filter((row) => row[key] == null);
    else if (operator === "not" && raw === "is.null") rows = rows.filter((row) => row[key] != null);
  }
  return rows;
}

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    send(res, 204, "");
    return;
  }

  await sleep(DELAY_MS);
  const url = new URL(req.url || "/", `http://127.0.0.1:${PORT}`);

  if (url.pathname === "/auth/v1/user" && req.method === "GET") {
    const auth = req.headers.authorization || "";
    if (!auth.toLowerCase().includes("bearer")) {
      send(res, 401, { message: "No session" });
      return;
    }
    send(res, 200, USER);
    return;
  }

  if (url.pathname === "/auth/v1/token" && req.method === "POST") {
    send(res, 200, {
      access_token: ANON_LIKE,
      token_type: "bearer",
      expires_in: 3600,
      refresh_token: "mock-refresh-token",
      user: USER,
    });
    return;
  }

  if (url.pathname.startsWith("/rest/v1/rpc/")) {
    const name = url.pathname.slice("/rest/v1/rpc/".length);
    if (name === "my_item_request_positions") {
      send(res, 200, []);
      return;
    }
    if (name === "has_dashboard_access" || name === "has_hub_access") {
      send(res, 200, true);
      return;
    }
    send(res, 200, null);
    return;
  }

  if (url.pathname.startsWith("/rest/v1/")) {
    const table = decodeURIComponent(url.pathname.slice("/rest/v1/".length));
    const rows = filterRows(table, url);
    const prefer = req.headers.prefer || "";
    const headers = prefer.includes("count=")
      ? { "content-range": `0-${Math.max(rows.length - 1, 0)}/${rows.length}` }
      : {};
    send(res, 200, rows, headers);
    return;
  }

  send(res, 404, { error: "not found", path: url.pathname });
});

const ANON_LIKE =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";

server.listen(PORT, "127.0.0.1", () => {
  console.log(`[mock-supabase] http://127.0.0.1:${PORT} delay=${DELAY_MS}ms`);
});
