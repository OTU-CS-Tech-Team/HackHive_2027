import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const db = new PGlite();
const migration = (name: string) => readFile(`supabase/migrations/${name}.sql`, 'utf8');
const USER = '11111111-1111-4111-8111-111111111111';

async function asUser<T>(uid: string, run: () => Promise<T>): Promise<T> {
  await db.exec(`begin; set local role authenticated; select set_config('test.uid', '${uid}', true);`);
  try {
    return await run();
  } finally {
    await db.exec('rollback;');
  }
}

const driveId = async (table: string) =>
  (await db.query<{ drive_file_id: string | null }>(`select drive_file_id from public.${table} where user_id = $1`, [USER])).rows[0]?.drive_file_id;

beforeAll(async () => {
  await db.exec(`
    create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema auth; create schema storage;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    create function auth.jwt() returns jsonb language sql stable as $$ select jsonb_build_object('email', current_setting('test.email', true)) $$;
    create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text);
    create function storage.foldername(name text) returns text[] language sql as $$ select string_to_array(name, '/') $$;
    create table public.admin_users(user_id uuid primary key);
    create function public.is_admin() returns boolean language sql stable security definer as $$
      select exists (select 1 from public.admin_users where user_id = auth.uid()) $$;
  `);
  await db.exec((await migration('20250101000001_initial_schema')).replace(/create extension[^;]*;/i, ''));
  await db.exec(`alter default privileges in schema public grant all on tables to anon, authenticated, service_role;`);
  await db.exec(await migration('20261031000000_indemnification_form'));
  await db.exec(await migration('20261128000000_role_applications'));
  // Stand-in for the decision column from 20261020000000_application_decisions.sql.
  await db.exec(`alter table public.applications add column if not exists decision text;`);
  await db.exec(await migration('20261204000000_drive_sync'));
  await db.exec(`
    insert into auth.users values ('${USER}');
    grant usage on schema auth to authenticated, service_role;
    grant all on all tables in schema public to service_role;
    grant select, update on public.applications to authenticated;
    grant select on public.reg_settings to authenticated;
    insert into public.reg_settings (id, applications_open) values (1, true) on conflict (id) do update set applications_open = true;
  `);
}, 30000);

beforeEach(async () => {
  await db.exec(`
    delete from public.applications; delete from public.role_applications;
    -- As the service role, like the server: reg_protect_columns checks inserts by anyone else.
    set role service_role;
    insert into public.applications (user_id, email, status) values ('${USER}', 'ada@example.com', 'draft');
    insert into public.role_applications (user_id, email, role, submission_id, first_name, last_name, phone, otu_student,
      availability, tshirt_size, consent_coc, consent_privacy, consent_indemnification, consent_esignature,
      consent_mlh_coc, consent_mlh_share, indemnification_path)
    values ('${USER}', 'ada@example.com', 'mentor', 'sub-1', 'Ada', 'Lovelace', '4165550100', false,
      array['Saturday morning'], 'M', true, true, true, true, true, true, '${USER}/mentor-sub-1.pdf');
    reset role;
  `);
});

afterAll(async () => {
  await db.close();
});

describe('drive_sync migration', () => {
  it('adds the Drive columns to both application tables', async () => {
    for (const table of ['applications', 'role_applications']) {
      const { rows } = await db.query<{ column_name: string }>(
        `select column_name from information_schema.columns where table_schema = 'public' and table_name = $1 and column_name like 'drive_%' order by 1`,
        [table],
      );
      expect(rows.map((r) => r.column_name)).toEqual(['drive_file_id', 'drive_synced_at']);
    }
  });

  it("stops a hacker pointing their draft at someone else's Drive file", async () => {
    await expect(
      asUser(USER, () => db.query(`update public.applications set drive_file_id = 'someone-elses-file' where user_id = $1`, [USER])),
    ).rejects.toThrow('Only the server can set the Drive copy');
    await expect(
      asUser(USER, () => db.query(`update public.applications set drive_synced_at = now() where user_id = $1`, [USER])),
    ).rejects.toThrow('Only the server can set the Drive copy');
  });

  it('still lets a hacker edit the rest of their draft', async () => {
    await asUser(USER, async () => {
      await db.query(`update public.applications set first_name = 'Ada' where user_id = $1`, [USER]);
      expect((await db.query<{ first_name: string }>(`select first_name from public.applications where user_id = $1`, [USER])).rows[0].first_name).toBe('Ada');
    });
  });

  it('lets the service role (no signed-in user) record the Drive file', async () => {
    await db.exec('set role service_role;');
    await db.query(`update public.applications set drive_file_id = 'file-1', drive_synced_at = now() where user_id = $1`, [USER]);
    await db.query(`update public.role_applications set drive_file_id = 'file-2', drive_synced_at = now() where user_id = $1`, [USER]);
    await db.exec('reset role;');
    expect(await driveId('applications')).toBe('file-1');
    expect(await driveId('role_applications')).toBe('file-2');
  });

  it('lets the service role clear the Drive file after trashing it', async () => {
    await db.exec('set role service_role;');
    await db.query(`update public.applications set drive_file_id = 'file-1', drive_synced_at = now() where user_id = $1`, [USER]);
    await db.query(`update public.applications set drive_file_id = null, drive_synced_at = null where user_id = $1`, [USER]);
    await db.exec('reset role;');
    expect(await driveId('applications')).toBeNull();
  });

  it("stops a hacker clearing the server's Drive file id", async () => {
    await db.query(`update public.applications set drive_file_id = 'file-1' where user_id = $1`, [USER]);
    await expect(
      asUser(USER, () => db.query(`update public.applications set drive_file_id = null where user_id = $1`, [USER])),
    ).rejects.toThrow('Only the server can set the Drive copy');
  });

  it('indexes accepted applicants with no Drive copy', async () => {
    const { rows } = await db.query<{ indexname: string; indexdef: string }>(
      `select indexname, indexdef from pg_indexes where indexname like '%drive_unsynced_idx' order by 1`,
    );
    expect(rows.map((r) => r.indexname)).toEqual(['applications_drive_unsynced_idx', 'role_applications_drive_unsynced_idx']);
    for (const { indexdef } of rows) {
      expect(indexdef).toContain("decision = 'accepted'");
      expect(indexdef).toContain('drive_file_id IS NULL');
    }
  });

  it('keeps role applications read-only for applicants', async () => {
    await expect(
      asUser(USER, () => db.query(`update public.role_applications set drive_file_id = 'x' where user_id = $1`, [USER])),
    ).rejects.toThrow(/permission denied/);
  });
});
