import { CalendarDays, ClipboardList, Cpu, IdCard, MapPin, Shirt, ShoppingBag, Users, type LucideIcon } from "lucide-react";
import type { Tab } from "@/lib/dashboard-tabs";

export {
  TABS,
  type Tab,
  PROFILE_VIEWS,
  type ProfileView,
  DEFAULT_PROFILE_VIEW,
  isTab,
  hubTabs,
  isProfileView,
  parseProfileView,
  profileHref,
  PASSPORT_HREF,
} from "@/lib/dashboard-tabs";

export const ICONS: Record<Tab, LucideIcon> = {
  schedule: CalendarDays,
  application: ClipboardList,
  team: Users,
  checkout: Cpu,
  hunt: MapPin,
  shop: ShoppingBag,
  bee: Shirt,
  profile: IdCard,
};

export const idle = "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-white/5 dark:hover:text-white";
export const idleIcon = "text-neutral-400 dark:text-neutral-500";
