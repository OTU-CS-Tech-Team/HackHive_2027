import type { Metadata } from "next";
import { Suspense } from "react";
import { loadAllByKeyset } from "@/lib/admin/applicants";
import { requireAdmin } from "@/lib/admin/require-admin";
import { AttendanceList, type Attendee } from "./AttendanceList";

export const metadata: Metadata = { title: "Attendance | HackHive 2027" };

export default function AttendancePage() {
  return (
    <main className="mx-auto max-w-5xl mt-6">
      <header className="mb-4">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Attendance</h1>
        <p className="mt-1 text-sm text-neutral-600">Check in hackers who confirmed their spot: scan their pass, search, or tick the box.</p>
      </header>
      <Suspense fallback={<p role="status" className="rounded-lg border border-neutral-200 p-5">Loading attendance…</p>}>
        <Attendance />
      </Suspense>
    </main>
  );
}

type Row = { id: string; first_name: string | null; last_name: string | null; preferred_name: string | null; email: string; university: string | null };

const PAGE_SIZE = 1000;

async function Attendance() {
  const session = await requireAdmin("/admin/attendance");
  const [apps, present] = await Promise.all([
    loadAllByKeyset<Row>((after) => {
      const query = session
        .from("applications")
        .select("id, first_name, last_name, preferred_name, email, university")
        .eq("decision", "accepted")
        .eq("rsvp", "confirmed")
        .order("id")
        .limit(PAGE_SIZE);
      return after ? query.gt("id", after) : query;
    }),
    loadAllByKeyset<{ application_id: string; checked_in_at: string }>(
      (after) => {
        const query = session.from("attendance").select("application_id, checked_in_at").order("application_id").limit(PAGE_SIZE);
        return after ? query.gt("application_id", after) : query;
      },
      { key: "application_id" },
    ),
  ]);

  if (!apps.data || !present.data) {
    return (
      <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-5">
        <h2 className="font-semibold">Attendance couldn&apos;t be loaded</h2>
        <p className="mt-1 text-sm">Refresh to try again. If it keeps failing, check the attendance migration has been applied.</p>
      </div>
    );
  }

  const checkedIn = new Map(present.data.map((row) => [row.application_id, row.checked_in_at]));
  const attendees: Attendee[] = apps.data
    .map((app) => ({
      id: app.id,
      name: [app.preferred_name || app.first_name, app.last_name].filter(Boolean).join(" ") || app.email,
      legalName: app.preferred_name ? [app.first_name, app.last_name].filter(Boolean).join(" ") : null,
      email: app.email,
      school: app.university,
      checkedInAt: checkedIn.get(app.id) ?? null,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return <AttendanceList attendees={attendees} />;
}
