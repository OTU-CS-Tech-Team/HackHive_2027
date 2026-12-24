/* eslint-disable @next/next/no-img-element -- shop images come from Storage */
"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

const panel = "rounded-2xl bg-white/75 shadow-lg backdrop-blur-sm";
const muted = "text-sm text-neutral-600";

export type ShopItem = {
  id: string;
  name: string;
  description: string | null;
  image_url: string | null;
  cost: number;
  stock: number | null;
};

type Box = { x: number; y: number; w: number; h: number };
type Geometry = { win: Box; panes: Box[] };

/** Window and pane positions from the canvas, relative to `anchor`. */
function useShopWindow(anchor: React.RefObject<HTMLElement | null>): Geometry | null {
  const [geometry, setGeometry] = useState<Geometry | null>(null);

  useEffect(() => {
    const measure = () => {
      const canvas = document.querySelector<HTMLCanvasElement>('canvas[data-dashboard-background="prize"]');
      const el = anchor.current;
      if (!canvas?.dataset.layout || !el) return setGeometry(null);
      const c = canvas.getBoundingClientRect();
      const a = el.getBoundingClientRect();
      const move = (b: Box): Box => ({ ...b, x: b.x + c.left - a.left, y: b.y + c.top - a.top });
      const raw = JSON.parse(canvas.dataset.layout) as Geometry;
      setGeometry({ win: move(raw.win), panes: raw.panes.map(move) });
    };

    const frame = requestAnimationFrame(measure);
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    window.addEventListener("shop-layout", measure);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("shop-layout", measure);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [anchor]);

  return geometry;
}

const place = (b: Box, pad = 0): CSSProperties => ({
  position: "absolute",
  left: b.x + pad,
  top: b.y + pad,
  width: b.w - pad * 2,
  height: b.h - pad * 2,
});

export function ShopLayout({
  points,
  shop,
  lead,
}: {
  points: number;
  shop: ShopItem[];
  lead?: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const geometry = useShopWindow(ref);
  const [page, setPage] = useState(0);

  // fall back to a plain grid if there's no canvas or the panes are too small
  const first = geometry?.panes[0];
  const aligned = geometry && first && first.w >= 130 && first.h >= 100 ? geometry : null;

  const perPage = aligned ? aligned.panes.length : Math.max(1, shop.length);
  const pages = Math.max(1, Math.ceil(shop.length / perPage));
  const current = Math.min(page, pages - 1);
  const visible = shop.slice(current * perPage, (current + 1) * perPage);

  // keep the price tags on the shelves in step with the page
  const prices = visible.map((item) => item.cost).join(",");
  useEffect(() => {
    const detail = prices ? prices.split(",").map(Number) : [];
    window.dispatchEvent(new CustomEvent("shop-prices", { detail }));
  }, [prices, geometry]);

  const arrow = (direction: -1 | 1, win: Box) => (
    <button
      type="button"
      aria-label={direction < 0 ? "Previous prizes" : "Next prizes"}
      disabled={direction < 0 ? current === 0 : current === pages - 1}
      onClick={() => setPage(current + direction)}
      className="z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white text-2xl shadow-lg disabled:opacity-40"
      style={{
        position: "absolute",
        left: (direction < 0 ? win.x : win.x + win.w) - 20,
        top: win.y + win.h / 2 - 20,
      }}
    >
      {direction < 0 ? "‹" : "›"}
    </button>
  );

  return (
    <section ref={ref} className="relative space-y-4">
      <div
        data-panel
        className={`${panel} px-5 py-3`}
        style={aligned ? { marginLeft: aligned.win.x, width: aligned.win.w } : undefined}
      >
        {lead}
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
          <h2 className="text-2xl font-bold">Points shop</h2>
          <p className={muted}>You have {points} pts. Redeem at the help desk. They scan your passport.</p>
        </div>
      </div>

      {shop.length ? (
        <>
          <ul className={aligned ? "!mt-0" : "grid gap-2 sm:grid-cols-2 lg:grid-cols-3"}>
            {visible.map((item, i) => {
              const unavailable = points < item.cost || item.stock === 0;
              return (
                <li
                  key={item.id}
                  data-shop-cost={item.cost}
                  className={`${panel} overflow-hidden p-3`}
                  style={aligned ? place(aligned.panes[i], 10) : undefined}
                >
                  <div className={`flex h-full flex-col ${unavailable ? "opacity-50" : ""}`}>
                    {item.image_url && (
                      <img
                        src={item.image_url}
                        alt=""
                        className={`mb-2 w-full rounded object-cover ${aligned ? "min-h-0 flex-1" : "h-32"}`}
                      />
                    )}
                    <h3 className="font-semibold">{item.name}</h3>
                    {item.description && <p className={`${muted} line-clamp-2`}>{item.description}</p>}
                    {item.stock !== null && (
                      <p className="mt-1 text-sm font-medium">
                        {item.stock === 0 ? "Sold out" : `${item.stock} left`}
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          {aligned && pages > 1 && (
            <>
              {arrow(-1, aligned.win)}
              {arrow(1, aligned.win)}
            </>
          )}
        </>
      ) : (
        <p data-panel className={`${panel} px-5 py-3 ${muted}`}>
          The shop opens closer to the event.
        </p>
      )}
    </section>
  );
}