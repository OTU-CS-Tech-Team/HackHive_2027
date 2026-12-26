import { beforeEach, describe, expect, it, vi } from 'vitest';

const { state, revalidatePath } = vi.hoisted(() => ({
  state: {
    user: { id: 'user-1' } as { id: string } | null,
    result: 'confirmed' as string | null,
    error: null as { message: string } | null,
    calls: [] as { name: string; args: unknown }[],
  },
  revalidatePath: vi.fn(),
}));

vi.mock('next/cache', () => ({ revalidatePath }));
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: state.user } }) },
    rpc: async (name: string, args: unknown) => {
      state.calls.push({ name, args });
      return { data: state.error ? null : state.result, error: state.error };
    },
  }),
}));

const { respondToInvite } = await import('../src/app/actions/rsvp');

describe('respondToInvite', () => {
  beforeEach(() => {
    state.user = { id: 'user-1' };
    state.result = 'confirmed';
    state.error = null;
    state.calls = [];
    revalidatePath.mockClear();
  });

  it('confirms through rsvp_application and refreshes the dashboard shell', async () => {
    const result = await respondToInvite('confirmed');
    expect(state.calls).toEqual([{ name: 'rsvp_application', args: { p_answer: 'confirmed' } }]);
    expect(result).toMatchObject({ ok: true, rsvp: 'confirmed' });
    expect(revalidatePath).toHaveBeenCalledWith('/dashboard', 'layout');
  });

  it('declines', async () => {
    state.result = 'declined';
    expect(await respondToInvite('declined')).toMatchObject({ ok: true, rsvp: 'declined' });
  });

  it('keeps a decline final', async () => {
    state.result = 'already_declined';
    expect(await respondToInvite('confirmed')).toMatchObject({ ok: false, rsvp: 'declined' });
  });

  it('reports an answer they already gave as saved', async () => {
    state.result = 'unchanged';
    expect(await respondToInvite('confirmed')).toMatchObject({ ok: true, rsvp: 'confirmed' });
  });

  it('has nothing to answer without an acceptance', async () => {
    state.result = 'not_accepted';
    expect(await respondToInvite('confirmed')).toMatchObject({ ok: false, rsvp: null });
  });

  it('refuses anything but confirmed or declined, without calling the database', async () => {
    expect((await respondToInvite('maybe' as never)).ok).toBe(false);
    expect(state.calls).toEqual([]);
  });

  it('needs a signed-in user', async () => {
    state.user = null;
    expect((await respondToInvite('confirmed')).ok).toBe(false);
    expect(state.calls).toEqual([]);
  });

  it("says so when the answer wasn't saved", async () => {
    state.error = { message: 'boom' };
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await respondToInvite('confirmed')).toMatchObject({ ok: false, rsvp: null });
  });
});
