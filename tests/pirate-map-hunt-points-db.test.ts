import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const db = new PGlite();
const PLAYER = '11111111-1111-1111-1111-111111111111';
const ADMIN = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

beforeAll(async () => {
  await db.exec(`
    create role anon nologin; create role authenticated nologin;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('test.uid', true), '')::uuid;
    $$;
    create function public.is_admin() returns boolean language sql stable as $$
      select coalesce(current_setting('test.admin', true), 'false')::boolean;
    $$;
    create table public.point_transactions (
      id bigint generated always as identity primary key,
      user_id uuid not null,
      amount int not null,
      reason text not null,
      created_by uuid default auth.uid(),
      created_at timestamptz not null default now()
    );
    alter table public.point_transactions enable row level security;
    create policy points_admin_insert on public.point_transactions
      for insert to authenticated with check (public.is_admin());
    grant usage on schema public, auth to anon, authenticated;
    grant select, insert on public.point_transactions to authenticated;
  `);
  await db.exec(await readFile('supabase/migrations/20261201000000_pirate_map_hunt_points.sql', 'utf8'));
}, 30000);

beforeEach(async () => { await db.exec('begin;'); });
afterEach(async () => { await db.exec('rollback;'); });
afterAll(async () => { await db.close(); });

const claimAsAdmin = async (userId: string) => {
  await db.exec(`set local role authenticated;
    select set_config('test.uid', '${userId}', true), set_config('test.admin', 'true', true);`);
  return db.query<{ awarded: number }>('select public.award_hunt_points() as awarded');
};

describe('award_hunt_points', () => {
  it('awards 100 points once per user', async () => {
    expect((await claimAsAdmin(PLAYER)).rows[0].awarded).toBe(100);
    expect((await claimAsAdmin(PLAYER)).rows[0].awarded).toBe(0);
    expect((await claimAsAdmin(ADMIN)).rows[0].awarded).toBe(100);

    await db.exec('reset role');
    const { rows } = await db.query<{ user_id: string; total: number }>(
      `select user_id, sum(amount)::int as total
       from public.point_transactions where reason = 'Pirate map hunt' group by user_id order by user_id`,
    );
    expect(rows).toEqual([
      { user_id: PLAYER, total: 100 },
      { user_id: ADMIN, total: 100 },
    ]);
  });

  it('does not expose the award function to anonymous users', async () => {
    await db.exec('set local role anon');
    await expect(db.query('select public.award_hunt_points()')).rejects.toThrow(/permission denied/);
  });
});
