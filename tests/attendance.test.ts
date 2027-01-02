import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Reply = { data: unknown; error: { message: string; code?: string } | null };
const replies = vi.hoisted(() => ({ current: {} as Record<string, Reply> }));

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/admin/require-admin', () => ({
  requireAdmin: async () => ({
    from: (table: string) => {
      const query = {
        select: () => query,
        eq: () => query,
        maybeSingle: async () => replies.current[table],
        insert: async () => ({ error: null }),
      };
      return query;
    },
  }),
}));

import { checkInByPass } from '@/app/admin/attendance/actions';
import { createLiveRefresh } from '@/app/admin/attendance/live-refresh';

const TOKEN = '33333333-3333-4333-8333-333333333333';
const pass = { data: { user_id: 'u', expires_at: '2999-01-01' }, error: null };

describe('checkInByPass', () => {
  it('reports a failed pass lookup instead of calling the code expired', async () => {
    replies.current = { checkin_tokens: { data: null, error: { message: 'db down' } } };
    expect(await checkInByPass(TOKEN)).toEqual({ ok: false, message: 'db down' });
  });

  it('reports a failed application lookup instead of saying there is none', async () => {
    replies.current = { checkin_tokens: pass, applications: { data: null, error: { message: 'db down' } } };
    expect(await checkInByPass(TOKEN)).toEqual({ ok: false, message: 'db down' });
  });

  const app = { id: 'a1', first_name: 'Sam', last_name: 'Lee', preferred_name: null, email: 's@x.ca', decision: 'accepted', rsvp: 'confirmed' };

  it.each([
    ['declined', /declined their spot/],
    [null, /hasn't RSVP'd/],
  ])('refuses an RSVP of %s and says why', async (rsvp, message) => {
    replies.current = { checkin_tokens: pass, applications: { data: { ...app, rsvp }, error: null } };
    expect(await checkInByPass(TOKEN)).toEqual({ ok: false, message: expect.stringMatching(message) });
  });

  it('checks in a confirmed hacker and names the change', async () => {
    replies.current = { checkin_tokens: pass, applications: { data: app, error: null } };
    expect(await checkInByPass(TOKEN)).toEqual({ ok: true, message: 'Checked in Sam Lee.', change: 'INSERT:a1' });
  });
});

describe('createLiveRefresh', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  const run = (steps: (live: ReturnType<typeof createLiveRefresh>) => void) => {
    const refresh = vi.fn();
    steps(createLiveRefresh(refresh));
    vi.advanceTimersByTime(1000);
    return refresh.mock.calls.length;
  };

  it("skips this desk's own change, whichever side arrives first", () => {
    expect(run((live) => { live.mine('INSERT:a'); live.changed('INSERT:a'); })).toBe(0);
    expect(run((live) => { live.changed('INSERT:a'); live.mine('INSERT:a'); })).toBe(0);
  });

  it("refreshes once for a burst of other desks' changes, even mixed with its own", () => {
    expect(run((live) => { live.changed('INSERT:a'); live.changed('INSERT:b'); live.mine('INSERT:a'); })).toBe(1);
    expect(run((live) => { live.mine('INSERT:a'); live.changed('INSERT:a'); live.changed('DELETE:a'); })).toBe(1);
  });

  it('stops expecting an echo that never came', () => {
    expect(run((live) => { live.mine('INSERT:a'); vi.advanceTimersByTime(6000); live.changed('INSERT:a'); })).toBe(1);
  });
});
