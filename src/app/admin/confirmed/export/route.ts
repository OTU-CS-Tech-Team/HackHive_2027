import { NextResponse, type NextRequest } from "next/server";
import { csvRows, isRsvpState, loadAcceptedHackers, rsvpState, sortHackers } from "@/lib/admin/confirmed";
import { rowsToCsv } from "@/lib/admin/csv";
import { requireAdmin } from "@/lib/admin/require-admin";

// Accepted hackers and their RSVP, all of them or one state (?rsvp=confirmed).
export async function GET(request: NextRequest) {
  const session = await requireAdmin("/admin/confirmed");
  const { data } = await loadAcceptedHackers(session);
  if (!data) return new NextResponse("Could not load RSVPs.", { status: 500 });

  const filter = request.nextUrl.searchParams.get("rsvp");
  const now = Date.now();
  const hackers = sortHackers(isRsvpState(filter) ? data.filter((hacker) => rsvpState(hacker, now) === filter) : data, now);

  const date = new Date(now).toISOString().slice(0, 10);
  const name = isRsvpState(filter) ? `${filter}-hackers` : "accepted-hackers";
  // An empty list still gets its header row.
  const csv = hackers.length ? rowsToCsv(csvRows(hackers, now)) : "name,email,school,rsvp,answered_at,deadline";
  return new NextResponse("﻿" + csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}-${date}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
