/* eslint-disable @next/next/no-img-element -- shop images come from Storage */
"use client";

import type { ReactNode } from "react";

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

export function ShopLayout({
  points,
  shop,
  lead,
}: {
  points: number;
  shop: ShopItem[];
  lead?: ReactNode;
}) {
  return (
    <section className="space-y-4">
      <div data-panel className={`${panel} px-5 py-3`}>
        {lead}
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
          <h2 className="text-2xl font-bold">Points shop</h2>
          <p className={muted}>You have {points} pts. Redeem at the help desk. They scan your passport.</p>
        </div>
      </div>

      {shop.length ? (
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {shop.map((item) => {
            const unavailable = points < item.cost || item.stock === 0;
            return (
              <li key={item.id} data-panel data-shop-cost={item.cost} className={`${panel} p-4`}>
                <div className={unavailable ? "opacity-50" : ""}>
                  {item.image_url && <img src={item.image_url} alt="" className="mb-3 h-32 w-full rounded object-cover" />}
                  <h3 className="font-semibold">{item.name}</h3>
                  {item.description && <p className={muted}>{item.description}</p>}
                  {item.stock !== null && (
                    <p className="mt-2 text-sm font-medium">
                      {item.stock === 0 ? "Sold out" : `${item.stock} left`}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p data-panel className={`${panel} px-5 py-3 ${muted}`}>
          The shop opens closer to the event.
        </p>
      )}
    </section>
  );
}
