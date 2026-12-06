import { useSyncExternalStore } from "react";

// The homepage chapter under the site bar, shared between NavbarChapters (which measures it)
// and the bar's links and honey tag. Those stream in under the layout's Suspense, so they read
// it through React rather than having their DOM patched, which could race their hydration.
let current: string | null = null;
const listeners = new Set<() => void>();

export function setChapter(next: string | null) {
  if (next === current) return;
  current = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** null off the homepage, and on the server and during hydration. */
export function useChapter() {
  return useSyncExternalStore(subscribe, () => current, () => null);
}
