import Link from "next/link";
import { PROFILE_VIEWS, profileHref, type ProfileView } from "@/components/dashboard/tabs";

export function ProfileNav({ active, previewingHacker = false }: { active: ProfileView; previewingHacker?: boolean }) {
  return (
    <div className="mb-6 flex flex-wrap gap-2" role="tablist" aria-label="Profile section">
      {(Object.keys(PROFILE_VIEWS) as ProfileView[])
        .filter((view) => view !== "passport")
        .map((view) => {
        const selected = view === active;
        return (
          <Link
            key={view}
            href={profileHref(view, { preview: previewingHacker })}
            prefetch={false}
            role="tab"
            aria-selected={selected}
            className={`inline-flex min-h-11 items-center rounded-lg border px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 ${
              selected
                ? "border-neutral-900 bg-neutral-900 text-white"
                : "border-neutral-300 bg-white text-neutral-800 hover:bg-neutral-100"
            }`}
          >
            {PROFILE_VIEWS[view]}
          </Link>
        );
        })}
    </div>
  );
}
