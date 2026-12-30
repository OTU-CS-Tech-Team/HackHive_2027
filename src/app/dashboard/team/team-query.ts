'use client';

import { useSyncExternalStore } from 'react';
import { useSearchParams } from 'next/navigation';

/**
 * The dashboard shell soft-navigates with history.pushState({ __NA: true }), which
 * tells Next.js to ignore the URL change. Team hub controls also use replaceState.
 * In both cases useSearchParams stays stale after soft-nav, so once the client is
 * live the hub reads window.location instead. Fresh loads still use Next's params
 * for the server/hydration snapshot so ?view=teams|saved (and filters) render
 * correctly on first paint.
 */
const listeners = new Set<() => void>();
let patched = false;

function notify() {
  listeners.forEach((listener) => listener());
}

function ensureHistoryPatch() {
  if (patched || typeof window === 'undefined') return;
  patched = true;
  const { pushState, replaceState } = window.history;
  window.history.pushState = function patchedPushState(...args) {
    const result = pushState.apply(this, args as Parameters<History['pushState']>);
    notify();
    return result;
  };
  window.history.replaceState = function patchedReplaceState(...args) {
    const result = replaceState.apply(this, args as Parameters<History['replaceState']>);
    notify();
    return result;
  };
  window.addEventListener('popstate', notify);
}

function subscribe(listener: () => void) {
  ensureHistoryPatch();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Used by tests to assert soft-nav history changes wake hub subscribers. */
export function subscribeTeamLocation(listener: () => void) {
  return subscribe(listener);
}

function clientSearch() {
  return window.location.search;
}

/** Format Next's search string as a location.search-style snapshot. */
export function nextSearchSnapshot(nextSearch: string): string {
  const trimmed = nextSearch.startsWith('?') ? nextSearch.slice(1) : nextSearch;
  return trimmed ? `?${trimmed}` : '';
}

/** Live search params: Next on SSR/hydration, window.location after soft-nav. */
export function useTeamSearchParams(): URLSearchParams {
  const next = useSearchParams();
  const serverSnapshot = nextSearchSnapshot(next.toString());
  const search = useSyncExternalStore(subscribe, clientSearch, () => serverSnapshot);
  return new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
}

/** Dashboard `tab=` is meaningless on /dashboard/team and can linger after soft-nav. */
export function teamHubParams(from: string | URLSearchParams = typeof window !== 'undefined' ? window.location.search : ''): URLSearchParams {
  const params = new URLSearchParams(typeof from === 'string' ? (from.startsWith('?') ? from.slice(1) : from) : from.toString());
  params.delete('tab');
  return params;
}

export function resolveTeamHubView(selected: string | null, upgraded: boolean): 'people' | 'teams' | 'saved' {
  if (upgraded && (selected === 'teams' || selected === 'saved')) return selected;
  return 'people';
}

export function teamHubHref(values: Record<string, string | null> = {}, baseSearch: string | URLSearchParams = ''): string {
  const params = teamHubParams(baseSearch);
  for (const [key, value] of Object.entries(values)) {
    if (value) params.set(key, value);
    else params.delete(key);
  }
  params.delete('shown');
  const query = params.toString();
  return '/dashboard/team' + (query ? `?${query}` : '');
}

export function updateTeamQuery(values: Record<string, string | null>, resetCount = true) {
  ensureHistoryPatch();
  const params = teamHubParams(window.location.search);
  for (const [key, value] of Object.entries(values)) {
    if (value) params.set(key, value);
    else params.delete(key);
  }
  if (resetCount) params.delete('shown');
  const query = params.toString();
  const next = window.location.pathname + (query ? `?${query}` : '');
  const current = window.location.pathname + window.location.search;
  if (next !== current) window.history.replaceState(window.history.state, '', next);
  else notify();
}
