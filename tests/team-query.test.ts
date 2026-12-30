import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('team hub query sync', () => {
  const originalWindow = globalThis.window;
  let search = '';
  let pathname = '/dashboard/team';
  let historyState: unknown = null;
  const popListeners = new Set<() => void>();

  function installWindow(initialSearch: string) {
    search = initialSearch;
    pathname = '/dashboard/team';
    historyState = null;
    popListeners.clear();

    const history = {
      get state() {
        return historyState;
      },
      pushState(state: unknown, _title: string, url?: string | URL | null) {
        historyState = state;
        applyUrl(url);
      },
      replaceState(state: unknown, _title: string, url?: string | URL | null) {
        historyState = state;
        applyUrl(url);
      },
    };

    function applyUrl(url?: string | URL | null) {
      if (url == null) return;
      const next = String(url);
      if (next.startsWith('?')) {
        search = next;
        return;
      }
      const parsed = new URL(next, 'http://dashboard.local');
      pathname = parsed.pathname;
      search = parsed.search;
    }

    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        location: {
          get pathname() {
            return pathname;
          },
          get search() {
            return search;
          },
        },
        history,
        addEventListener(type: string, listener: () => void) {
          if (type === 'popstate') popListeners.add(listener);
        },
        removeEventListener(type: string, listener: () => void) {
          if (type === 'popstate') popListeners.delete(listener);
        },
      },
    });
  }

  beforeEach(() => {
    vi.resetModules();
    installWindow('?tab=schedule&view=people');
  });

  afterEach(() => {
    if (originalWindow === undefined) Reflect.deleteProperty(globalThis, 'window');
    else Object.defineProperty(globalThis, 'window', { configurable: true, value: originalWindow });
  });

  it('resolveTeamHubView only enables teams/saved when upgraded', async () => {
    const { resolveTeamHubView } = await import('../src/app/dashboard/team/team-query');
    expect(resolveTeamHubView('teams', true)).toBe('teams');
    expect(resolveTeamHubView('saved', true)).toBe('saved');
    expect(resolveTeamHubView('teams', false)).toBe('people');
    expect(resolveTeamHubView(null, true)).toBe('people');
  });

  it('teamHubHref builds absolute hub links and strips leftover tab=', async () => {
    const { teamHubHref } = await import('../src/app/dashboard/team/team-query');
    expect(teamHubHref({ view: 'teams' }, 'tab=schedule&view=people')).toBe('/dashboard/team?view=teams');
    expect(teamHubHref({ view: null }, 'tab=schedule&view=teams')).toBe('/dashboard/team');
    expect(teamHubHref({ view: 'saved' }, 'view=people&shown=24')).toBe('/dashboard/team?view=saved');
  });

  it('catches soft-nav tab switches that leave Next useSearchParams on tab=schedule', async () => {
    const { resolveTeamHubView, updateTeamQuery, teamHubParams } = await import('../src/app/dashboard/team/team-query');

    // What the bug looked like: browser URL can say view=teams while Next still has schedule.
    const staleNextParams = new URLSearchParams('tab=schedule&view=people');
    expect(resolveTeamHubView(staleNextParams.get('view'), true)).toBe('people');

    // Tab click / updateTeamQuery must follow window.location and drop tab=.
    updateTeamQuery({ view: 'teams' });
    expect(window.location.pathname + window.location.search).toBe('/dashboard/team?view=teams');
    expect(teamHubParams(window.location.search).get('tab')).toBeNull();
    expect(resolveTeamHubView(teamHubParams(window.location.search).get('view'), true)).toBe('teams');

    // DashboardFrame soft-nav uses pushState({ __NA: true }) — same source of truth.
    window.history.pushState({ __NA: true }, '', '/dashboard/team?view=saved');
    expect(resolveTeamHubView(teamHubParams(window.location.search).get('view'), true)).toBe('saved');
    expect(historyState).toEqual({ __NA: true });

    updateTeamQuery({ view: null });
    expect(window.location.pathname + window.location.search).toBe('/dashboard/team');
    expect(resolveTeamHubView(teamHubParams(window.location.search).get('view'), true)).toBe('people');
  });

  it('notifies subscribers when history changes so the hub re-renders without Next', async () => {
    const { subscribeTeamLocation, updateTeamQuery } = await import('../src/app/dashboard/team/team-query');
    const ticks: string[] = [];
    const stop = subscribeTeamLocation(() => ticks.push(window.location.search));

    updateTeamQuery({ view: 'teams' });
    window.history.pushState({ __NA: true }, '', '/dashboard/team?view=saved');
    updateTeamQuery({ view: null });

    expect(ticks).toEqual(['?view=teams', '?view=saved', '']);
    stop();
  });

  it('filters and show-more write through the live location', async () => {
    installWindow('');
    vi.resetModules();
    const { updateTeamQuery } = await import('../src/app/dashboard/team/team-query');
    updateTeamQuery({ q: 'figma', role: 'Design' });
    expect(window.location.search).toBe('?q=figma&role=Design');
    updateTeamQuery({ shown: '24' }, false);
    expect(window.location.search).toBe('?q=figma&role=Design&shown=24');
    updateTeamQuery({ q: null, role: null });
    expect(window.location.search).toBe('');
  });

  it('server/hydration snapshot keeps direct ?view=teams|saved (and filters) on first paint', async () => {
    const { nextSearchSnapshot, resolveTeamHubView } = await import('../src/app/dashboard/team/team-query');

    // Fresh load / SSR: Next still has the real request query. That snapshot must
    // drive the first paint so we do not flash the Hackers tab.
    expect(nextSearchSnapshot('view=teams')).toBe('?view=teams');
    expect(nextSearchSnapshot('?view=saved&shown=24')).toBe('?view=saved&shown=24');
    expect(nextSearchSnapshot('q=figma&role=Design')).toBe('?q=figma&role=Design');
    expect(nextSearchSnapshot('')).toBe('');

    expect(resolveTeamHubView(new URLSearchParams(nextSearchSnapshot('view=teams').slice(1)).get('view'), true)).toBe('teams');
    expect(resolveTeamHubView(new URLSearchParams(nextSearchSnapshot('view=saved').slice(1)).get('view'), true)).toBe('saved');
  });

  it('stripping leftover tab= keeps Show more pagination and other hub state', async () => {
    installWindow('?tab=schedule&shown=24&q=figma');
    vi.resetModules();
    const { updateTeamQuery } = await import('../src/app/dashboard/team/team-query');

    // TeamHub cleanup must pass resetCount=false; default reset would drop shown=24 → 12.
    updateTeamQuery({}, false);
    expect(window.location.search).toBe('?shown=24&q=figma');
    expect(window.location.search).not.toContain('tab=');

    // Default resetCount still clears shown when intentionally changing filters/tabs.
    updateTeamQuery({ view: 'teams' });
    expect(window.location.search).toBe('?q=figma&view=teams');
  });
});
