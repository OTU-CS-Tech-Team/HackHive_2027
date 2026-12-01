import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ headers: async () => new Headers({ 'x-forwarded-for': '203.0.113.7' }) }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('next/server', () => ({ after: (task: () => unknown) => task() }));
vi.mock('@/lib/email', () => ({ sendApplicationReceivedEmail: vi.fn() }));
vi.mock('@/lib/indemnification/drive-mirror', () => ({ mirrorIndemnificationInBackground: vi.fn() }));
vi.mock('@/lib/auth/helpers', () => ({ getVerifiedUser: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn(), createServiceClient: vi.fn() }));
vi.mock('@/lib/indemnification', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/indemnification')>();
  return { previewFilledForm: vi.fn(actual.previewFilledForm) };
});

import { revalidatePath } from 'next/cache';
import { getVerifiedUser } from '@/lib/auth/helpers';
import { createClient, createServiceClient } from '@/lib/supabase/server';
import { previewFilledForm } from '@/lib/indemnification';
import { sendApplicationReceivedEmail } from '@/lib/email';
import { mirrorIndemnificationInBackground } from '@/lib/indemnification/drive-mirror';
import { getRoleResumeUploadUrl, previewRoleIndemnification, submitRoleApplication } from '@/app/actions/roleApplications';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const SUBMISSION_ID = '22222222-2222-4222-8222-222222222222';
const MENTOR_RESUME = `${USER_ID}/mentor-resume-33333333-3333-4333-8333-333333333333.pdf`;
const JUDGE_RESUME = `${USER_ID}/judge-resume-55555555-5555-4555-8555-555555555555.pdf`;

process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';
process.env.RATE_LIMIT_HASH_SECRET = 'test-secret';
process.env.TURNSTILE_SECRET_KEY = '1x0000000000000000000000000000000AA';

function setup({
  repeatRow = null as object | null,
  existingRow = null as object | null,
  uploadError = null as object | null,
  insertError = null as { code?: string; message: string } | null,
  open = true,
  rateLimitOk = true,
  resumeFiles = [{ name: MENTOR_RESUME.split('/')[1], metadata: { mimetype: 'application/pdf', size: 1000 } }] as object[],
} = {}) {
  const calls: string[] = [];
  const inserts: Record<string, unknown>[] = [];
  const rateKeys: string[] = [];
  const upload = vi.fn(async () => { calls.push('upload'); return { error: uploadError }; });

  // Lookups by submission_id find repeatRow; lookups by role find existingRow.
  const from = vi.fn(() => {
    const filters: Record<string, unknown> = {};
    const q: Record<string, unknown> = {};
    q.select = vi.fn(() => q);
    q.eq = vi.fn((column: string, value: unknown) => { filters[column] = value; return q; });
    q.maybeSingle = vi.fn(async () => ({ data: 'submission_id' in filters ? repeatRow : existingRow, error: null }));
    q.insert = vi.fn((row: Record<string, unknown>) => {
      calls.push('insert');
      inserts.push(row);
      return {
        select: () => ({
          single: async () => (insertError
            ? { data: null, error: insertError }
            : { data: { id: 'role-app-1', submitted_at: row.submitted_at }, error: null }),
        }),
      };
    });
    return q;
  });

  const service = {
    from,
    rpc: vi.fn(async (name: string, args: { p_key_hash: string }) => {
      if (name === 'reg_check_rate_limit') {
        calls.push('rate_limit');
        rateKeys.push(args.p_key_hash);
        return { data: rateLimitOk, error: null };
      }
      return { data: null, error: { message: `unexpected rpc ${name}` } };
    }),
    storage: {
      from: vi.fn(() => ({
        upload,
        list: vi.fn(async () => ({ data: resumeFiles, error: null })),
        createSignedUploadUrl: vi.fn(async (path: string) => ({ data: { signedUrl: `https://upload/${path}`, token: 't' }, error: null })),
      })),
    },
  };
  const settings: Record<string, unknown> = {};
  settings.select = () => settings;
  settings.eq = () => settings;
  settings.single = async () => ({ data: { applications_open: open, deadline: null }, error: null });

  vi.mocked(getVerifiedUser).mockResolvedValue({ id: USER_ID, email: 'Grace@Example.com' } as Awaited<ReturnType<typeof getVerifiedUser>>);
  vi.mocked(createServiceClient).mockReturnValue(service as unknown as ReturnType<typeof createServiceClient>);
  vi.mocked(createClient).mockResolvedValue({ from: () => settings } as unknown as Awaited<ReturnType<typeof createClient>>);
  return { calls, inserts, rateKeys, upload };
}

const consents = {
  consent_coc: true,
  consent_privacy: true,
  consent_indemnification: true,
  consent_esignature: true,
  consent_mlh_coc: true,
  consent_mlh_share: true,
};

const mentorFields = {
  first_name: 'Grace',
  last_name: 'Hopper',
  preferred_name: '',
  phone: '4165550100',
  otu_student: false,
  organization: 'Ontario Tech University',
  job_title: 'Professor',
  // A leftover student answer from before they switched to "No"; never stored.
  program: 'Computer Science',
  expertise: ['web', 'ai_ml'],
  linkedin_url: 'https://linkedin.com/in/grace',
  resume_path: MENTOR_RESUME,
  availability: ['sat_morning', 'sat_afternoon'],
  tshirt_size: 'M',
  ...consents,
};

const judgeFields = {
  first_name: 'Margaret',
  last_name: 'Hamilton',
  phone: '4165550100',
  otu_student: false,
  organization: 'MIT',
  job_title: 'Director',
  expertise: ['ai_ml', 'pitching_business'],
  linkedin_url: 'https://www.linkedin.com/in/margaret',
  judged_before: false,
  note: 'Happy to judge on Sunday',
  resume_path: JUDGE_RESUME,
  sunday_available: true,
  tshirt_size: 'L',
  ...consents,
};

const volunteerFields = {
  first_name: 'Ada',
  last_name: 'Lovelace',
  phone: '4165550100',
  otu_student: true,
  program: 'Computer Science',
  year_of_study: '2',
  organization: 'Leftover',
  tasks: ['check_in', 'food'],
  prior_experience: true,
  note: 'Ran a registration desk',
  emergency_name: 'Charles Babbage',
  emergency_phone: '4165550111',
  availability: ['fri_evening'],
  tshirt_size: 'S',
  ...consents,
};

const FIELDS = { judge: judgeFields, mentor: mentorFields, volunteer: volunteerFields };

const submit = (role: 'judge' | 'mentor' | 'volunteer', overrides: Partial<Parameters<typeof submitRoleApplication>[0]> = {}) =>
  submitRoleApplication({
    role,
    fields: FIELDS[role],
    turnstileToken: 'token',
    startedAt: Date.now() - 60_000,
    submissionId: SUBMISSION_ID,
    ...overrides,
  });

async function pageText(bytes: Uint8Array, pageIndex: number): Promise<string> {
  const task = getDocument({ data: bytes.slice() });
  const page = await (await task.promise).getPage(pageIndex + 1);
  const text = (await page.getTextContent()).items.flatMap((i) => ('str' in i ? [i.str] : [])).join(' ');
  await task.destroy();
  return text;
}

beforeEach(() => vi.clearAllMocks());

describe('submitRoleApplication', () => {
  it('stores a mentor application with only the fields that apply', async () => {
    const { calls, inserts, upload } = setup();

    const result = await submit('mentor');

    expect(result).toMatchObject({ ok: true, applicationId: 'role-app-1' });
    expect(calls).toEqual(['rate_limit', 'rate_limit', 'upload', 'insert']);
    const [path, bytes] = upload.mock.calls[0] as unknown as [string, Uint8Array];
    expect(path).toBe(`${USER_ID}/mentor-${SUBMISSION_ID}.pdf`);
    expect(inserts[0]).toMatchObject({
      role: 'mentor',
      user_id: USER_ID,
      email: 'grace@example.com',
      submission_id: SUBMISSION_ID,
      otu_student: false,
      organization: 'Ontario Tech University',
      job_title: 'Professor',
      program: null,
      year_of_study: null,
      expertise: ['web', 'ai_ml'],
      tasks: null,
      emergency_name: null,
      prior_experience: null,
      judged_before: null,
      linkedin_url: 'https://linkedin.com/in/grace',
      resume_path: MENTOR_RESUME,
      consent_mlh_emails: false,
      indemnification_path: path,
    });
    // Alumni and staff answer "No", so they sign as external guests.
    expect(await pageText(bytes, 1)).toContain('Mentor');
    expect(await pageText(bytes, 4)).toContain('Grace Hopper');
    expect(sendApplicationReceivedEmail).toHaveBeenCalledWith('Grace@Example.com', { firstName: 'Grace', pdf: bytes, role: 'mentor' });
    expect(mirrorIndemnificationInBackground).toHaveBeenCalledWith(
      expect.objectContaining({ table: 'role_applications', role: 'mentor', userId: USER_ID, firstName: 'Grace', lastName: 'Hopper', pdf: bytes }),
    );
    expect(revalidatePath).toHaveBeenCalledWith('/apply/mentor');
  });

  it('stores a judge application with their expertise, judging answer and resume', async () => {
    const { inserts, upload } = setup({
      resumeFiles: [{ name: JUDGE_RESUME.split('/')[1], metadata: { mimetype: 'application/pdf', size: 1000 } }],
    });

    expect(await submit('judge')).toMatchObject({ ok: true, applicationId: 'role-app-1' });
    expect(inserts[0]).toMatchObject({
      role: 'judge',
      otu_student: false,
      organization: 'MIT',
      job_title: 'Director',
      program: null,
      expertise: ['ai_ml', 'pitching_business'],
      judged_before: false,
      sunday_available: true,
      availability: null,
      tasks: null,
      prior_experience: null,
      emergency_name: null,
      linkedin_url: 'https://www.linkedin.com/in/margaret',
      note: 'Happy to judge on Sunday',
      resume_path: JUDGE_RESUME,
    });
    const [path, bytes] = upload.mock.calls[0] as unknown as [string, Uint8Array];
    expect(path).toBe(`${USER_ID}/judge-${SUBMISSION_ID}.pdf`);
    expect(await pageText(bytes, 1)).toContain('Judge');
    expect(await pageText(bytes, 1)).toContain('Director, MIT');
    expect(await pageText(bytes, 4)).toContain('Margaret Hamilton');
    expect(sendApplicationReceivedEmail).toHaveBeenCalledWith('Grace@Example.com', { firstName: 'Margaret', pdf: bytes, role: 'judge' });
    expect(revalidatePath).toHaveBeenCalledWith('/apply/judge');
  });

  it('signs a student judge as internal', async () => {
    const { inserts, upload } = setup({
      resumeFiles: [{ name: JUDGE_RESUME.split('/')[1], metadata: { mimetype: 'application/pdf', size: 1000 } }],
    });
    const fields = { ...judgeFields, otu_student: true, program: 'Computer Science', year_of_study: '6' };

    expect(await submit('judge', { fields })).toMatchObject({ ok: true });
    expect(inserts[0]).toMatchObject({ otu_student: true, organization: null, job_title: null, program: 'Computer Science' });
    const [, bytes] = upload.mock.calls[0] as unknown as [string, Uint8Array];
    expect(await pageText(bytes, 1)).toContain('Ontario Tech University');
    expect(await pageText(bytes, 4)).not.toContain('Margaret Hamilton');
  });

  it('takes a judge who cannot come on Sunday, so admins can flag them', async () => {
    const { inserts } = setup({
      resumeFiles: [{ name: JUDGE_RESUME.split('/')[1], metadata: { mimetype: 'application/pdf', size: 1000 } }],
    });
    expect(await submit('judge', { fields: { ...judgeFields, sunday_available: false } })).toMatchObject({ ok: true });
    expect(inserts[0]).toMatchObject({ sunday_available: false, availability: null });
  });

  it('asks judges whether they have judged before', async () => {
    const { calls } = setup();
    const result = await submit('judge', { fields: { ...judgeFields, judged_before: undefined } });
    expect(result.ok === false && Object.keys(result.fieldErrors ?? {})).toEqual(['judged_before']);
    expect(calls).toEqual([]);
  });

  it('stores a student volunteer as internal with no guest signature', async () => {
    const { inserts, upload } = setup();

    expect(await submit('volunteer')).toMatchObject({ ok: true });
    expect(inserts[0]).toMatchObject({
      role: 'volunteer',
      otu_student: true,
      program: 'Computer Science',
      year_of_study: '2',
      organization: null,
      job_title: null,
      expertise: null,
      tasks: ['check_in', 'food'],
      prior_experience: true,
      note: 'Ran a registration desk',
      emergency_name: 'Charles Babbage',
      emergency_phone: '4165550111',
      linkedin_url: null,
      judged_before: null,
    });
    const [path, bytes] = upload.mock.calls[0] as unknown as [string, Uint8Array];
    expect(path).toBe(`${USER_ID}/volunteer-${SUBMISSION_ID}.pdf`);
    expect(await pageText(bytes, 1)).toContain('Volunteer');
    expect(await pageText(bytes, 4)).not.toContain('Ada Lovelace');
  });

  it('counts attempts separately from the hacker form', async () => {
    const { rateKeys } = setup();
    await submit('volunteer');
    expect(rateKeys).toHaveLength(2);
    expect(rateKeys.every((key) => key.startsWith('volunteer:'))).toBe(true);
  });

  it('replays the original success for a repeat of the same submission', async () => {
    const { calls } = setup({ repeatRow: { id: 'role-app-1', submitted_at: '2027-01-02T03:04:05Z' } });

    expect(await submit('mentor')).toEqual({ ok: true, applicationId: 'role-app-1', submittedAt: '2027-01-02T03:04:05Z' });
    expect(calls).toEqual([]);
    expect(previewFilledForm).not.toHaveBeenCalled();
  });

  it('refuses a second application for the same role', async () => {
    const { calls } = setup({ existingRow: { id: 'role-app-0', submitted_at: '2027-01-01T00:00:00Z' } });

    expect(await submit('mentor')).toMatchObject({ ok: false, code: 'already_submitted' });
    expect(calls).toEqual([]);
  });

  it('maps a unique violation from a racing submit to already_submitted', async () => {
    setup({ insertError: { code: '23505', message: 'duplicate key' } });

    expect(await submit('volunteer')).toMatchObject({ ok: false, code: 'already_submitted' });
    expect(sendApplicationReceivedEmail).not.toHaveBeenCalled();
  });

  it('rejects the honeypot, a too-fast submit and a bad submission id before validating', async () => {
    const { calls } = setup();

    expect(await submit('mentor', { website: 'spam' })).toMatchObject({ ok: false, code: 'validation' });
    expect(await submit('mentor', { startedAt: Date.now() })).toMatchObject({ ok: false, code: 'too_fast' });
    expect(await submit('mentor', { submissionId: 'nope' })).toMatchObject({ ok: false, code: 'validation' });
    expect(calls).toEqual([]);
  });

  it('rejects an unknown role', async () => {
    setup();
    expect(await submit('hacker' as 'mentor')).toMatchObject({ ok: false, code: 'validation' });
  });

  it('returns field errors from the schema', async () => {
    const { calls } = setup();

    const result = await submit('mentor', { fields: { ...mentorFields, expertise: [], organization: '' } });

    expect(result.ok).toBe(false);
    expect(result.ok === false && Object.keys(result.fieldErrors ?? {})).toEqual(
      expect.arrayContaining(['expertise', 'organization']),
    );
    expect(calls).toEqual([]);
  });

  it('refuses once applications close', async () => {
    const { calls } = setup({ open: false });
    expect(await submit('mentor')).toMatchObject({ ok: false, code: 'locked' });
    expect(calls).toEqual([]);
  });

  it('refuses when rate limited', async () => {
    const { calls } = setup({ rateLimitOk: false });
    expect(await submit('mentor')).toMatchObject({ ok: false, code: 'rate_limited' });
    expect(calls).not.toContain('upload');
  });

  it('does not insert when the form cannot be stored', async () => {
    const { calls } = setup({ uploadError: { message: 'storage down' } });
    expect(await submit('mentor')).toMatchObject({ ok: false, code: 'server' });
    expect(calls).not.toContain('insert');
  });

  it('requires a verified user', async () => {
    setup();
    vi.mocked(getVerifiedUser).mockResolvedValue(null);
    expect(await submit('mentor')).toMatchObject({ ok: false, code: 'not_verified' });
  });
});

describe('previewRoleIndemnification', () => {
  const preview = {
    first_name: 'Grace',
    last_name: 'Hopper',
    preferred_name: '',
    otu_student: false,
    organization: 'Navy',
    job_title: 'Rear Admiral',
    linkedin_url: '',
    github_url: '',
  };

  it('fills the form with the role and signs it for external guests', async () => {
    setup();
    const result = await previewRoleIndemnification('mentor', preview);
    expect(result.ok).toBe(true);
    const bytes = Uint8Array.from(Buffer.from(result.ok ? result.pdfBase64 : '', 'base64'));
    expect(await pageText(bytes, 1)).toContain('Rear Admiral, Navy');
    expect(await pageText(bytes, 4)).toContain('Grace Hopper');
  });

  it('rejects an unknown role', async () => {
    setup();
    expect(await previewRoleIndemnification('hacker' as 'mentor', preview)).toMatchObject({ ok: false, code: 'validation' });
  });
});

describe('role resumes', () => {
  it('requires a resume from mentors', async () => {
    const { calls } = setup();
    const result = await submit('mentor', { fields: { ...mentorFields, resume_path: null } });
    expect(result).toMatchObject({ ok: false, code: 'validation', fieldErrors: { resume_path: ['Resume is required'] } });
    expect(calls).toEqual([]);
  });

  it('requires a resume from judges', async () => {
    const { calls } = setup();
    const result = await submit('judge', { fields: { ...judgeFields, resume_path: null } });
    expect(result).toMatchObject({ ok: false, code: 'validation', fieldErrors: { resume_path: ['Resume is required'] } });
    expect(calls).toEqual([]);
  });

  it("refuses a mentor resume on a judge application", async () => {
    const { calls } = setup();
    const result = await submit('judge', { fields: { ...judgeFields, resume_path: MENTOR_RESUME } });
    expect(result).toMatchObject({ ok: false, fieldErrors: { resume_path: ['Invalid resume. Please upload it again.'] } });
    expect(calls).not.toContain('insert');
  });

  it('lets volunteers skip the resume', async () => {
    const { inserts } = setup();
    expect(await submit('volunteer')).toMatchObject({ ok: true });
    expect(inserts[0]).toMatchObject({ resume_path: null });
  });

  it('stores a volunteer resume when they attach one', async () => {
    const path = `${USER_ID}/volunteer-resume-44444444-4444-4444-8444-444444444444.pdf`;
    const { inserts } = setup({ resumeFiles: [{ name: path.split('/')[1], metadata: { mimetype: 'application/pdf', size: 10 } }] });
    expect(await submit('volunteer', { fields: { ...volunteerFields, resume_path: path } })).toMatchObject({ ok: true });
    expect(inserts[0]).toMatchObject({ resume_path: path });
  });

  it.each([
    ["someone else's file", `99999999-9999-4999-8999-999999999999/mentor-resume-x.pdf`],
    ['their hacker resume', `${USER_ID}/resume-x.pdf`],
    ["the other role's resume", `${USER_ID}/volunteer-resume-x.pdf`],
  ])('refuses %s', async (_, path) => {
    const { calls } = setup();
    const result = await submit('mentor', { fields: { ...mentorFields, resume_path: path } });
    expect(result).toMatchObject({ ok: false, code: 'validation', fieldErrors: { resume_path: ['Invalid resume. Please upload it again.'] } });
    expect(calls).not.toContain('insert');
  });

  it('refuses a resume that was never uploaded, without using up an attempt', async () => {
    const { calls } = setup({ resumeFiles: [] });
    const result = await submit('mentor');
    expect(result).toMatchObject({ ok: false, fieldErrors: { resume_path: ['Resume not found. Please upload it again.'] } });
    expect(calls).toEqual([]);
  });

  it.each(['judge', 'volunteer'] as const)("signs %s uploads into the applicant's own folder, named for the role", async (role) => {
    setup();
    const result = await getRoleResumeUploadUrl(role);
    expect(result.ok).toBe(true);
    expect(result.ok && result.path).toMatch(new RegExp(`^${USER_ID}/${role}-resume-[0-9a-f-]{36}[.]pdf$`));
  });
});

