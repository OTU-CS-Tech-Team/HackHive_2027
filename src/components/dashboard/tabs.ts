import { CalendarDays, ClipboardList, Cpu, Hexagon, IdCard, MapPin, Shirt, ShoppingBag, Users, type LucideIcon } from "lucide-react";

// Sidebar entries; the dashboard picks its panel by ?tab=, schedule by default.
export const TABS = {
  schedule: "Schedule",
  application: "Application",
  team: "Looking for group",
  checkout: "Hardware checkout",
  hunt: "Scavenger hunt",
  shop: "Points shop",
  profile: "Profile",
  bee: "Your bee",
  passport: "Passport",
} as const;
export type Tab = keyof typeof TABS;

export const ICONS: Record<Tab, LucideIcon> = {
  schedule: CalendarDays,
  passport: Hexagon,
  application: ClipboardList,
  team: Users,
  checkout: Cpu,
  hunt: MapPin,
  shop: ShoppingBag,
  profile: IdCard,
  bee: Shirt,
};

export const idle = "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-white/5 dark:hover:text-white";
export const idleIcon = "text-neutral-400 dark:text-neutral-500";
