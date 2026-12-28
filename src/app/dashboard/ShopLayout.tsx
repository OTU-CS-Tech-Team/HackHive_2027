"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { showShopEntries, showShopPoints, watchShopGeometry, type ShopBox, type ShopGeometry } from "@/lib/prize-wall-background";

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

const INK = "hsl(150, 45%, 18%)";
const dialogButton = "rounded-lg border px-4 py-2 font-bold disabled:opacity-50";

type Box = { x: number; y: number; w: number; h: number };
type Geometry = { win: Box; panes: Box[] };

function subscribePanels(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-hide-panel"] });
  return () => observer.disconnect();
}

const panelsHiddenNow = (): boolean => document.documentElement.hasAttribute("data-hide-panel");

/** Window and shelf positions from the canvas, relative to `anchor`. */
function useShopWindow(anchor: React.RefObject<HTMLElement | null>): Geometry | null {
  const [geometry, setGeometry] = useState<Geometry | null>(null);

  useEffect(() => {
    let shelves: ShopGeometry | null = null;
    const measure = () => {
      const canvas = document.querySelector<HTMLCanvasElement>('canvas[data-dashboard-background="prize"]');
      const el = anchor.current;
      if (!shelves || !canvas || !el) return setGeometry(null);
      const c = canvas.getBoundingClientRect();
      const a = el.getBoundingClientRect();
      const move = (b: ShopBox): Box => ({
        x: c.left - a.left + b.left * c.width,
        y: c.top - a.top + b.top * c.height,
        w: b.width * c.width,
        h: b.height * c.height,
      });
      setGeometry({ win: move(shelves.win), panes: shelves.slots.map(move) });
    };

    const unwatch = watchShopGeometry((next) => {
      shelves = next;
      measure();
    });
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      unwatch();
      observer.disconnect();
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [anchor]);

  return geometry;
}

const placeHitTarget = (b: Box): CSSProperties => {
  const scale = 1.18;
  const width = b.w * scale;
  const height = b.h * scale;
  return {
    position: "absolute",
    left: b.x - (width - b.w) / 2,
    top: b.y - (height - b.h) / 2,
    width,
    height,
  };
};

const label = (item: ShopItem) => (item.stock === null ? item.name : `${item.name} (Quant: ${item.stock})`);

export function ShopLayout({
  points,
  shop,
  lead,
  onPurchase,
}: {
  points: number;
  shop: ShopItem[];
  lead?: ReactNode;
  /** Buys one item. Return { error } to show a message in the popup. */
  onPurchase?: (itemId: string) => Promise<{ error?: string } | void>;
}) {
  const router = useRouter();
  const ref = useRef<HTMLElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const geometry = useShopWindow(ref);
  const panelsHidden = useSyncExternalStore(subscribePanels, panelsHiddenNow, () => false);
  const [page, setPage] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const perPage = 6; // one per shelf
  const pages = Math.max(1, Math.ceil(shop.length / perPage));
  const current = Math.min(page, pages - 1);
  const visible = shop.slice(current * perPage, (current + 1) * perPage);
  const selected = shop.find((item) => item.id === selectedId);

  // keep the packages and price tags on the shelves in step with the page
  const entries = JSON.stringify(visible.map((item) => ({ cost: item.cost, image: item.image_url ?? undefined })));
  useEffect(() => {
    showShopEntries(JSON.parse(entries));
  }, [entries]);
  useEffect(() => () => showShopEntries([]), []);

  useEffect(() => {
    showShopPoints(points);
    return () => showShopPoints(null);
  }, [points]);

  useEffect(() => {
    const el = dialog.current;
    if (selected && el && !el.open) el.showModal();
  }, [selected]);

  useEffect(() => {
    if (!panelsHidden) {
      dialog.current?.close();
      const timeout = window.setTimeout(() => setSelectedId(null), 0);
      return () => window.clearTimeout(timeout);
    }
  }, [panelsHidden]);

  const confirm = async () => {
    if (!panelsHidden || !selected || !onPurchase || pending) return;
    setPending(true);
    setError("");
    try {
      const result = await onPurchase(selected.id);
      if (result?.error) return setError(result.error);
      setSelectedId(null);
      router.refresh(); // reload points and stock
    } catch {
      setError("Purchase failed. Please try again.");
    } finally {
      setPending(false);
    }
  };

  const blocked = !selected
    ? ""
    : selected.stock === 0
      ? "Sold out"
      : points < selected.cost
        ? "Not enough points"
        : "";

  const arrow = (direction: -1 | 1, win: Box) => (
    <button
      type="button"
      aria-label={direction < 0 ? "Previous prizes" : "Next prizes"}
      disabled={!panelsHidden || (direction < 0 ? current === 0 : current === pages - 1)}
      onClick={() => setPage(current + direction)}
      className="z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white text-2xl shadow-lg disabled:opacity-40"
      style={{
        position: "absolute",
        margin: 0,
        // beside the window when there's room, under its corners on narrow screens
        ...(win.w >= 480
          ? { left: direction < 0 ? win.x - 48 : win.x + win.w + 8, top: win.y + win.h / 2 - 20 }
          : { left: direction < 0 ? win.x : win.x + win.w - 40, top: win.y + win.h + 22 }),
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
        style={{
          position: "relative",
          zIndex: 30,
          ...(geometry ? { marginLeft: geometry.win.x, width: geometry.win.w } : {}),
        }}
      >
        {lead}
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
          <h2 className="text-2xl font-bold">Points shop</h2>
          <p className={muted}>Redeem at the help desk. They scan your passport.</p>
          <p className="w-full font-semibold text-red-900">
            Click &quot;Hide panels&quot; in the bottom-right to enable the shop.
          </p>
          <p className="sr-only">You have {points} pts.</p>
        </div>
      </div>

      {shop.length ? (
        geometry && (
          <>
            {visible.map((item, i) => (
              <button
                key={item.id}
                type="button"
                aria-label={`${label(item)}, ${item.cost} points`}
                disabled={!panelsHidden}
                onClick={() => {
                  setError("");
                  setSelectedId(item.id);
                }}
                className="!m-0 cursor-pointer bg-transparent p-0 disabled:cursor-not-allowed"
                style={{
                  ...placeHitTarget(geometry.panes[i]),
                  zIndex: 2,
                  background: "transparent",
                }}
              >
                <span
                  className="absolute bottom-full left-1/2 mb-1 w-max max-w-[130%] -translate-x-1/2 rounded-md bg-white/90 px-2 py-0.5 text-xs font-bold break-words sm:text-sm"
                  style={{ color: INK }}
                >
                  {label(item)}
                </span>
              </button>
            ))}
            {pages > 1 && (
              <>
                {arrow(-1, geometry.win)}
                {arrow(1, geometry.win)}
              </>
            )}
          </>
        )
      ) : (
        <p
          data-panel
          className={`${panel} px-5 py-3 ${muted}`}
          style={{
          position: "relative",
          zIndex: 20,
          ...(geometry ? { marginLeft: geometry.win.x, width: geometry.win.w } : {}),
        }}
        >
          The shop opens closer to the event.
        </p>
      )}

      {selected && (
        <dialog
          ref={dialog}
          onClose={() => setSelectedId(null)}
          onCancel={(e) => pending && e.preventDefault()}
          aria-labelledby="prize-dialog-title"
          className="m-auto w-[min(360px,calc(100vw-32px))] rounded-xl border-2 bg-white p-5"
          style={{ color: INK, borderColor: INK }}
        >
          <h3 id="prize-dialog-title" className="text-xl font-bold">
            {label(selected)}
          </h3>
          {selected.description && <p className="mt-3 whitespace-pre-line">{selected.description}</p>}
          <p className="mt-3 font-bold">{selected.cost} pts</p>
          {error && (
            <p role="alert" className="mt-3 text-red-700">
              {error}
            </p>
          )}
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" className={dialogButton} disabled={pending} onClick={() => dialog.current?.close()}>
              Cancel
            </button>
            <button
              type="button"
              className={`${dialogButton} text-white`}
              style={{ background: INK }}
              disabled={pending || !onPurchase || blocked !== ""}
              onClick={confirm}
            >
              {blocked || (pending ? "Purchasing..." : "Confirm purchase")}
            </button>
          </div>
        </dialog>
      )}
    </section>
  );
}
