"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Expand, Shrink } from "lucide-react";
import type { EventCategory, HackEvent } from "@/lib/content";
import { defaultEventDayKey, EVENT_DAY_KEYS, formatEventDayTab, isEventDayKey } from "@/lib/event-dates";
import { colorOf, hackathonScheduleDays, layoutLanes } from "@/lib/schedule";
import { formatDay, formatTime } from "@/lib/time";
import { createClient } from "@/lib/supabase/client";

const HOUR = 3_600_000;
// 72px per hour, so a 30-minute event still fits its title and time.
const HOUR_PX = 72;
const px = (ms: number) => (ms / HOUR) * HOUR_PX;
// Spreadsheet-style row lines: solid on the hour, faint on the half hour.
const GRID_LINES = {
  backgroundImage:
    "linear-gradient(to bottom, rgb(212 212 212) 1px, transparent 1px), linear-gradient(to bottom, rgb(240 240 240) 1px, transparent 1px)",
  backgroundSize: `100% ${HOUR_PX}px, 100% ${HOUR_PX / 2}px`,
};

type DayKey = (typeof EVENT_DAY_KEYS)[number];

export function Schedule({ initialEvents, initialCategories }: { initialEvents: HackEvent[]; initialCategories: EventCategory[] }) {
  const [events, setEvents] = useState(initialEvents);
  const [categories, setCategories] = useState(initialCategories);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [day, setDay] = useState<DayKey | null>(null);
  const [selected, setSelected] = useState<HackEvent | null>(null);
  const [expanded, setExpanded] = useState(false);
  const detailDialog = useRef<HTMLDialogElement>(null);
  const expandDialog = useRef<HTMLDialogElement>(null);
  const expandTrigger = useRef<HTMLButtonElement>(null);
  // Set after mount: reading the clock during render would differ server vs browser.
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const interval = setInterval(tick, 60_000);
    return () => clearInterval(interval);
  }, []);

  // Any insert/update/delete on events or categories refetches both, so room,
  // time, and colour changes reach everyone with the page open. The server copy can be a few
  // minutes stale, so fetch once on mount too.
  useEffect(() => {
    const supabase = createClient();
    const refetch = async () => {
      const [{ data: eventRows }, { data: categoryRows }] = await Promise.all([
        supabase.from("events").select("*").order("starts_at"),
        supabase.from("event_categories").select("*").order("sort_order"),
      ]);
      if (eventRows) setEvents(eventRows as HackEvent[]);
      if (categoryRows) setCategories(categoryRows as EventCategory[]);
    };
    void refetch();

    // Clean up any lingering channel with this name first
    const existingChannel = supabase.getChannels().find((c) => c.topic === "realtime:schedule");
    if (existingChannel) {
      void supabase.removeChannel(existingChannel);
    }

    const channel = supabase
      .channel("schedule")
      .on("postgres_changes", { event: "*", schema: "public", table: "events" }, refetch)
      .on("postgres_changes", { event: "*", schema: "public", table: "event_categories" }, refetch)
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, []);

  useEffect(() => {
    if (selected) detailDialog.current?.showModal();
  }, [selected]);

  useEffect(() => {
    const dialog = expandDialog.current;
    if (!expanded || !dialog) return;
    const trigger = expandTrigger.current;
    dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
      if (trigger?.isConnected) trigger.focus();
    };
  }, [expanded]);

  const toggle = (id: string) =>
    setHidden((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const days = hackathonScheduleDays(events);
  const active: DayKey = day && isEventDayKey(day) ? day : defaultEventDayKey(now);
  const { events: dayEvents, start: dayStart, end: dayEnd } = days.get(active)!;
  // Only categories with something on this day, in the order admins set.
  const dayCategories = categories.filter((c) => dayEvents.some((e) => e.category_id === c.id));
  const columns = dayCategories.filter((c) => !hidden.has(c.id));
  // Full local day so overnight hacking stays on the grid even when a day is sparse.
  const start = dayStart;
  const end = dayEnd;
  const hours = Array.from({ length: Math.max((end - start) / HOUR, 0) }, (_, i) => start + i * HOUR);
  const selectedCategory = selected && categories.find((c) => c.id === selected.category_id);
  const nowTop = now !== null && now >= start && now < end ? px(now - start) : null;
  const nowLine =
    nowTop !== null ? (
      <div
        className="pointer-events-none absolute inset-x-0 z-20 h-0.5 bg-red-500 motion-reduce:transition-none"
        style={{ top: nowTop }}
        aria-hidden
      >
        <span className="absolute -top-1.5 -left-0.5 size-2 rounded-full bg-red-500" />
      </div>
    ) : null;

  const body = (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2" role="tablist" aria-label="Hackathon day">
          {EVENT_DAY_KEYS.map((key) => {
            const { weekday, date } = formatEventDayTab(key);
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={key === active}
                onClick={() => setDay(key)}
                className={`min-h-11 shrink-0 rounded-lg border px-3.5 py-2 text-left leading-tight sm:px-4 ${
                  key === active ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300 bg-white hover:bg-neutral-100"
                }`}
              >
                <span className="block text-sm font-semibold sm:text-base">{weekday}</span>
                <span className="block text-xs opacity-75">{date}</span>
              </button>
            );
          })}
        </div>
        {!expanded && (
          <button
            ref={expandTrigger}
            type="button"
            onClick={() => setExpanded(true)}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm font-medium text-neutral-800 hover:bg-neutral-100"
          >
            <Expand className="size-4" aria-hidden />
            Expand schedule
          </button>
        )}
      </div>

      {dayCategories.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filter by category">
          {dayCategories.map((category) => (
            <button
              key={category.id}
              type="button"
              aria-pressed={!hidden.has(category.id)}
              onClick={() => toggle(category.id)}
              className={`rounded-full border px-3 py-1 text-sm ${
                hidden.has(category.id) ? "border-neutral-300 text-neutral-400 line-through" : colorOf(category.color).chip
              }`}
            >
              {category.name}
            </button>
          ))}
        </div>
      )}

      <ScheduleGrid
        columns={columns}
        dayEvents={dayEvents}
        dayStart={dayStart}
        dayEnd={dayEnd}
        start={start}
        hours={hours}
        now={now}
        nowLine={nowLine}
        onSelect={setSelected}
        empty={dayEvents.length === 0}
        scrollClassName={expanded ? "max-h-none min-h-0 flex-1" : "max-h-[min(75dvh,40rem)]"}
      />
    </>
  );

  return (
    <>
      {!expanded && body}

      <dialog
        ref={expandDialog}
        aria-labelledby="schedule-expand-title"
        onClose={() => setExpanded(false)}
        onClick={(e) => {
          if (e.target === e.currentTarget) setExpanded(false);
        }}
        className="m-0 h-dvh w-dvw max-h-none max-w-none bg-transparent p-0 backdrop:bg-black/45 open:flex open:items-stretch open:justify-center md:items-center md:p-4"
      >
        <div className="flex h-full w-full flex-col bg-white md:h-[min(92dvh,56rem)] md:max-w-[min(96vw,80rem)] md:rounded-2xl md:border md:border-neutral-300 md:shadow-xl motion-safe:md:transition-transform motion-safe:md:duration-200">
          <div className="flex items-start justify-between gap-3 border-b border-neutral-200 px-4 py-3 sm:px-5">
            <div>
              <h3 id="schedule-expand-title" className="text-lg font-semibold text-neutral-900">
                Schedule
              </h3>
              <p className="text-sm text-neutral-600">Times are Eastern. Room changes show up here live.</p>
            </div>
            <button
              type="button"
              onClick={() => setExpanded(false)}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-neutral-300 px-3 py-2 text-sm font-medium hover:bg-neutral-100"
            >
              <Shrink className="size-4" aria-hidden />
              Close
            </button>
          </div>
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-4 sm:p-5">{expanded && body}</div>
        </div>
      </dialog>

      {/* Bottom sheet on phones, centered card on bigger screens. Tap outside to close. */}
      <dialog
        ref={detailDialog}
        onClose={() => setSelected(null)}
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
        className="mx-auto mt-auto mb-0 w-full max-w-none rounded-t-xl p-0 backdrop:bg-black/40 sm:m-auto sm:max-w-lg sm:rounded-xl"
      >
        {selected && (
          <div className="p-5">
            <div className="flex items-start gap-3">
              <span className={`mt-1.5 size-3 shrink-0 rounded-full ${colorOf(selectedCategory?.color).bar}`} aria-hidden />
              <h3 className="flex-1 text-lg font-semibold">{selected.title}</h3>
              <form method="dialog">
                <button type="submit" aria-label="Close" className="-mt-1 rounded px-2 text-2xl leading-none hover:bg-neutral-100">
                  ×
                </button>
              </form>
            </div>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
              <dt className="text-neutral-500">When</dt>
              <dd>
                {formatDay(selected.starts_at)}, {formatTime(selected.starts_at)} –{" "}
                {formatDay(selected.starts_at) !== formatDay(selected.ends_at) && `${formatDay(selected.ends_at)}, `}
                {formatTime(selected.ends_at)}
              </dd>
              {selected.location && (
                <>
                  <dt className="text-neutral-500">Where</dt>
                  <dd>{selected.location}</dd>
                </>
              )}
              {selected.host && (
                <>
                  <dt className="text-neutral-500">Host</dt>
                  <dd>{selected.host}</dd>
                </>
              )}
              <dt className="text-neutral-500">Type</dt>
              <dd>{selectedCategory?.name}</dd>
              {selected.points > 0 && (
                <>
                  <dt className="text-neutral-500">Points</dt>
                  <dd>{selected.points}</dd>
                </>
              )}
            </dl>
            {selected.description && (
              <p className="mt-4 border-t border-neutral-200 pt-4 text-sm whitespace-pre-line">{selected.description}</p>
            )}
          </div>
        )}
      </dialog>
    </>
  );
}

function ScheduleGrid({
  columns,
  dayEvents,
  dayStart,
  dayEnd,
  start,
  hours,
  now,
  nowLine,
  onSelect,
  empty,
  scrollClassName,
}: {
  columns: EventCategory[];
  dayEvents: HackEvent[];
  dayStart: number;
  dayEnd: number;
  start: number;
  hours: number[];
  now: number | null;
  nowLine: ReactNode;
  onSelect: (event: HackEvent) => void;
  empty: boolean;
  scrollClassName: string;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const didScroll = useRef(false);

  // Reset when the active day changes so we can jump to "now" or the first event.
  useEffect(() => {
    didScroll.current = false;
  }, [start]);

  useEffect(() => {
    if (didScroll.current || hours.length === 0) return;
    const node = scrollRef.current;
    if (!node) return;
    didScroll.current = true;
    if (now !== null && now >= start && now < start + hours.length * HOUR) {
      node.scrollTop = Math.max(0, px(now - start) - node.clientHeight * 0.3);
      return;
    }
    if (dayEvents.length === 0) return;
    const first = Math.min(...dayEvents.map((event) => Math.max(Date.parse(event.starts_at), dayStart)));
    node.scrollTop = Math.max(0, px(first - start) - 12);
  }, [now, start, hours.length, dayEvents, dayStart]);

  if (empty) {
    return (
      <p className="rounded-lg border border-dashed border-neutral-300 bg-neutral-50 px-4 py-8 text-center text-neutral-600">
        Nothing scheduled for this day yet. Check back soon.
      </p>
    );
  }

  if (columns.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-neutral-300 bg-neutral-50 px-4 py-8 text-center text-neutral-600">
        Turn a category back on to see events.
      </p>
    );
  }

  return (
    <div ref={scrollRef} className={`overflow-auto overscroll-contain rounded-lg border border-neutral-300 ${scrollClassName}`}>
      <div
        className="grid"
        style={{
          gridTemplateColumns: `3.5rem repeat(${columns.length}, minmax(8.5rem, 1fr))`,
          minWidth: `${3.5 + columns.length * 8.5}rem`,
        }}
      >
        <div className="sticky top-0 left-0 z-40 border-r border-b border-neutral-300 bg-neutral-50" />
        {columns.map((category) => (
          <div
            key={category.id}
            className="sticky top-0 z-30 flex items-center gap-1.5 border-b border-l border-neutral-300 bg-neutral-50 px-2 py-2 text-xs font-semibold"
          >
            <span className={`size-2.5 shrink-0 rounded-full ${colorOf(category.color).bar}`} aria-hidden />
            {category.name}
          </div>
        ))}

        <div className="sticky left-0 z-30 border-r border-neutral-300 bg-neutral-50" style={GRID_LINES}>
          <div className="relative" style={{ height: hours.length * HOUR_PX }}>
            {hours.map((hour, i) => (
              <span key={hour} className="absolute right-1.5 text-[11px] text-neutral-500" style={{ top: i * HOUR_PX + 2 }}>
                {formatTime(new Date(hour).toISOString()).replace(":00", "")}
              </span>
            ))}
            {nowLine}
          </div>
        </div>

        {columns.map((category) => (
          <div key={category.id} className="relative border-l border-neutral-200" style={{ ...GRID_LINES, height: hours.length * HOUR_PX }}>
            {layoutLanes(dayEvents.filter((e) => e.category_id === category.id)).map(({ event, lane, lanes }) => {
              const s = Date.parse(event.starts_at);
              const e = Date.parse(event.ends_at);
              const live = now !== null && s <= now && now < e;
              const over = now !== null && e <= now;
              const visibleStart = Math.max(s, dayStart);
              const visibleEnd = Math.min(e, dayEnd);
              const continued = s < dayStart;
              const continues = e > dayEnd;
              const allDay = visibleStart === dayStart && visibleEnd === dayEnd;
              const timeLabel = allDay
                ? "All day"
                : `${formatTime(new Date(visibleStart).toISOString())} – ${formatTime(new Date(visibleEnd).toISOString())}`;
              return (
                <button
                  key={event.id}
                  type="button"
                  onClick={() => onSelect(event)}
                  className={`absolute flex flex-col items-stretch justify-start rounded border text-left text-xs leading-tight shadow-sm hover:z-10 hover:shadow-md ${
                    colorOf(category.color).chip
                  } ${live ? "z-10 ring-2 ring-neutral-900" : ""} ${over ? "opacity-50" : ""}`}
                  style={{
                    top: px(visibleStart - start) + 1,
                    height: Math.max(px(visibleEnd - visibleStart) - 2, 20),
                    left: `calc(${(lane / lanes) * 100}% + 2px)`,
                    width: `calc(${100 / lanes}% - 4px)`,
                  }}
                >
                  {/*
                    Buttons can vertically center their contents in some browsers; flex +
                    justify-start keeps the title at the top of tall overnight blocks.
                    Sticky (no overflow:hidden on the button) keeps the label in view while scrolling.
                  */}
                  <span className="sticky top-0 z-[1] max-h-full space-y-0.5 overflow-hidden bg-inherit px-1.5 py-0.5">
                    <span className="block font-semibold">{event.title}</span>
                    <span className="block opacity-80">
                      {timeLabel}
                      {(continued || continues) && " · overnight"}
                    </span>
                    {continued && <span className="block">Continued from overnight</span>}
                    {continues && <span className="block">Continues overnight</span>}
                    {event.location && <span className="block truncate opacity-80">{event.location}</span>}
                  </span>
                </button>
              );
            })}
            {nowLine}
          </div>
        ))}
      </div>
    </div>
  );
}
