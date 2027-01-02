"use client";

import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ScanLine } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatTime } from "@/lib/time";
import { Camera } from "../scan/Scanner";
import { checkInByPass, setCheckedIn, type CheckInResult } from "./actions";
import { createLiveRefresh } from "./live-refresh";

export type Attendee = {
  id: string;
  name: string;
  legalName: string | null; // shown when they go by a preferred name, for ID checks
  email: string;
  school: string | null;
  checkedInAt: string | null;
};

const FILTERS = { all: "All", waiting: "Not checked in", present: "Checked in" } as const;
type Filter = keyof typeof FILTERS;

let channelCount = 0;

const ring = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600";
const button = `inline-flex min-h-11 items-center gap-2 rounded-md border border-neutral-300 px-4 py-2 text-sm font-medium hover:bg-neutral-100 ${ring}`;

const matches = (a: Attendee, query: string) =>
  [a.name, a.legalName, a.email, a.school].some((value) => value?.toLowerCase().includes(query));

export function AttendanceList({ attendees }: { attendees: Attendee[] }) {
  // Props are the truth (each action revalidates the page, and other desks' changes
  // refresh it below); this just shows a tick straight away.
  const [shown, setShown] = useOptimistic(attendees, (list, { id, at }: { id: string; at: string | null }) =>
    list.map((a) => (a.id === id ? { ...a, checkedInAt: at } : a)),
  );
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [scanning, setScanning] = useState(false);
  const [locked, setLocked] = useState(false);
  const [notice, setNotice] = useState<CheckInResult | null>(null);
  const [, startTransition] = useTransition();
  const [live, setLive] = useState(false);
  const router = useRouter();
  const [liveRefresh] = useState(() => createLiveRefresh(() => router.refresh()));
  const scanSession = useRef(0); // bumped on start/stop, so a late result can tell its scan is over

  // Live sync between desks: any check-in or undo anywhere re-renders the list from the server.
  useEffect(() => {
    const supabase = createClient();
    let joined = false;
    let active = true;

    // Leaving a channel waits on the server, so a fast remount using the same name would
    // be handed the old one. A new name each time keeps them apart.
    const channel = supabase
      .channel(`attendance-${++channelCount}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "attendance" }, (payload) => {
        const row = (payload.eventType === "DELETE" ? payload.old : payload.new) as { application_id?: string };
        liveRefresh.changed(`${payload.eventType}:${row.application_id}`);
      })
      .subscribe((status) => {
        if (!active) return;
        const ok = status === "SUBSCRIBED";
        if (ok && joined) liveRefresh.changed("rejoined"); // back after a dropout: catch up on what was missed
        if (ok) joined = true;
        setLive(ok);
      });

    return () => {
      active = false;
      liveRefresh.cancel();
      void supabase.removeChannel(channel);
    };
  }, [liveRefresh]);

  const query = search.trim().toLowerCase();
  const found = query ? shown.filter((a) => matches(a, query)) : shown;
  const present = (list: Attendee[]) => list.filter((a) => a.checkedInAt).length;
  const count: Record<Filter, number> = { all: found.length, present: present(found), waiting: found.length - present(found) };
  const visible = found.filter((a) => filter === "all" || (filter === "present") === !!a.checkedInAt);

  function toggle(a: Attendee, on: boolean) {
    startTransition(async () => {
      setShown({ id: a.id, at: on ? new Date().toISOString() : null });
      const result = await setCheckedIn(a.id, on).catch((): CheckInResult => ({ ok: false, message: "Network error, try again." }));
      if (result.change) liveRefresh.mine(result.change);
      setNotice(result);
    });
  }

  async function onScan(token: string) {
    const scan = scanSession.current;
    setLocked(true);
    setNotice({ ok: true, message: "Reading pass…" });
    const result = await checkInByPass(token).catch((): CheckInResult => ({ ok: false, message: "Network error, scan again." }));
    if (result.change) liveRefresh.mine(result.change);
    if (scan === scanSession.current) setNotice(result);
  }

  const noticeTone = !notice
    ? ""
    : !notice.ok
      ? "border-red-300 bg-red-50 text-red-900"
      : notice.already
        ? "border-amber-300 bg-amber-50 text-amber-950"
        : "border-emerald-300 bg-emerald-50 text-emerald-900";

  return (
    <>
      <section aria-label="Totals" className="mb-4 flex flex-wrap items-baseline gap-x-6 gap-y-1 rounded-lg border border-neutral-200 p-5">
        <p>
          <span className="text-3xl font-bold tabular-nums">{present(shown)}</span>
          <span className="text-neutral-600"> of {shown.length} checked in</span>
        </p>
        <p className="order-last flex items-center gap-2 text-xs text-neutral-600 sm:order-none">
          <span className={`size-2 rounded-full ${live ? "bg-emerald-500" : "bg-neutral-300"}`} aria-hidden />
          {live ? "Live: other desks show up here" : "Not live: refresh to see other desks"}
        </p>
        {shown.length > 0 && (
          <div className="h-2 min-w-40 flex-1 overflow-hidden rounded-full bg-neutral-100" aria-hidden>
            <div className="h-full rounded-full bg-hive-honey transition-[width]" style={{ width: `${(present(shown) / shown.length) * 100}%` }} />
          </div>
        )}
      </section>

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <nav aria-label="Filter attendance" className="flex gap-1 overflow-x-auto">
          {(Object.keys(FILTERS) as Filter[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              aria-pressed={key === filter}
              className={`inline-flex min-h-11 items-center gap-2 rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap ${ring} ${key === filter ? "bg-neutral-900 text-white" : "hover:bg-neutral-100"}`}
            >
              {FILTERS[key]}
              <span className="tabular-nums opacity-70">{count[key]}</span>
            </button>
          ))}
        </nav>
        <div className="flex gap-2">
          <form
            className="flex-1"
            onSubmit={(e) => {
              // Enter checks someone in only when they're the one person listed, for type-and-go at the desk.
              e.preventDefault();
              if (!query) return;
              const [only] = visible;
              if (visible.length !== 1) {
                setNotice({ ok: false, message: visible.length ? `${visible.length} people match. Keep typing or tick their box.` : `Nobody in ${FILTERS[filter]} matches that.` });
              } else if (only.checkedInAt) {
                setNotice({ ok: true, already: true, message: `${only.name} is already checked in.` });
              } else {
                toggle(only, true);
                setSearch("");
              }
            }}
          >
            <label className="sr-only" htmlFor="attendance-search">Search by name, email or school</label>
            <input
              id="attendance-search"
              type="search"
              autoFocus
              autoComplete="off"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Name, email or school, then Enter"
              className={`min-h-11 w-full min-w-0 rounded-md border border-neutral-300 px-3 py-2 text-base lg:w-72 lg:text-sm ${ring}`}
            />
          </form>
          <button
            type="button"
            aria-pressed={scanning}
            onClick={() => {
              scanSession.current++;
              setScanning((on) => !on);
              setLocked(false);
              setNotice(null);
            }}
            className={`${button} ${scanning ? "border-neutral-900 bg-neutral-900 text-white hover:bg-neutral-800" : ""}`}
          >
            <ScanLine className="size-4" aria-hidden />
            {scanning ? "Stop scanning" : "Scan pass"}
          </button>
        </div>
      </div>

      {scanning && (
        <div className="mx-auto mb-4 max-w-md">
          <Camera locked={locked} hidden={false} onLock={onScan} onError={(message) => setNotice({ ok: false, message })} />
        </div>
      )}

      <div aria-live="polite">
        {notice && (
          <div className={`mb-4 flex flex-wrap items-center justify-between gap-3 rounded-md border px-4 py-2 text-sm ${noticeTone}`}>
            <p role="status">{notice.message}</p>
            {scanning && locked && notice.message !== "Reading pass…" && (
              <button
                type="button"
                autoFocus
                onClick={() => {
                  setNotice(null);
                  setLocked(false);
                }}
                className={`rounded-md bg-neutral-900 px-3 py-1.5 font-medium text-white ${ring}`}
              >
                Scan next
              </button>
            )}
          </div>
        )}
      </div>

      {visible.length ? (
        <ul className="divide-y divide-neutral-200 border-y border-neutral-200">
          {visible.map((a) => (
            <li key={a.id}>
              <label className={`flex cursor-pointer items-center gap-4 px-2 py-3 hover:bg-neutral-50 has-checked:bg-emerald-50/60`}>
                <input
                  type="checkbox"
                  checked={!!a.checkedInAt}
                  onChange={(e) => toggle(a, e.target.checked)}
                  className={`size-5 shrink-0 cursor-pointer accent-emerald-600 ${ring}`}
                />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold break-words">
                    {a.name}
                    {a.legalName && a.legalName !== a.name && <span className="font-normal text-neutral-500"> ({a.legalName})</span>}
                  </span>
                  <span className="block text-sm break-words text-neutral-600">{[a.email, a.school].filter(Boolean).join(" · ")}</span>
                </span>
                <span className="shrink-0 text-right text-sm tabular-nums text-neutral-600">
                  {a.checkedInAt ? <>Checked in {formatTime(a.checkedInAt)}</> : <span className="text-neutral-400">Not yet</span>}
                </span>
              </label>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-lg border border-neutral-200 p-5 text-neutral-600">
          {!shown.length
            ? "Nobody has confirmed their spot yet."
            : query
              ? `Nobody in ${FILTERS[filter]} matches “${search.trim()}”.`
              : filter === "present"
                ? "Nobody is checked in yet."
                : "Everyone is checked in."}
          {query && !found.length && (
            <>
              {" "}Only hackers who confirmed their RSVP are listed.{" "}
              <Link href={`/admin/confirmed?q=${encodeURIComponent(search.trim())}`} className={`underline ${ring}`}>
                Look them up in Confirmed Hackers
              </Link>
            </>
          )}
        </p>
      )}
    </>
  );
}
