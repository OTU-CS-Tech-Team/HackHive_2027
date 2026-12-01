'use server';

import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import { z } from 'zod';
import { sendApplicationReceivedEmail } from '@/lib/email';
import { createServiceClient } from '@/lib/supabase/server';
import { getVerifiedUser } from '@/lib/auth/helpers';
import { previewFilledForm, type IndemnificationApplicant } from '@/lib/indemnification';
import { mirrorIndemnificationInBackground } from '@/lib/indemnification/drive-mirror';
import type { GetResumeUploadUrlResult, PreviewIndemnificationResult, SubmitApplicationResult } from '@/lib/application/schema';
import {
  isApplicationRole,
  roleApplicationSchema,
  roleIndemnificationDetails,
  roleIndemnificationPreviewSchema,
  roleResumePrefix,
  type ApplicationRole,
  type RoleApplication,
} from '@/lib/application/role-schema';
import {
  MIN_SUBMIT_TIME_MS,
  REQUIRED_SUBMIT_ENV,
  checkDeadlineAndOpen,
  checkRateLimits,
  getClientIp,
  hashKey,
  issuesToFieldErrors,
  verifyTurnstile,
} from '@/lib/application/submit-guards';

const ALREADY_SUBMITTED = {
  ok: false,
  code: 'already_submitted',
  error: 'You have already applied for this role',
} as const;

// cacheComponents keeps visited pages alive, so without this the back button
// (or the form's own redirect) reopens the form for an application that's in.
function revalidateRolePages(role: ApplicationRole) {
  for (const path of [`/apply/${role}`, `/apply/${role}/confirmation`]) {
    revalidatePath(path);
  }
}

function alreadySubmitted(role: ApplicationRole) {
  revalidateRolePages(role);
  return ALREADY_SUBMITTED;
}

function toIndemnificationApplicant(fields: {
  role: ApplicationRole;
  first_name: string;
  last_name: string;
  preferred_name?: string | null;
  otu_student: boolean | null;
  organization?: string | null;
  job_title?: string | null;
  linkedin_url?: string | null;
  github_url?: string | null;
}): IndemnificationApplicant {
  return {
    firstName: fields.first_name,
    lastName: fields.last_name,
    preferredName: fields.preferred_name ?? '',
    ...roleIndemnificationDetails(fields),
    linkedinUrl: fields.linkedin_url ?? '',
    githubUrl: fields.github_url ?? '',
    portfolioUrl: '',
  };
}

// Only the fields that apply to their answers are stored, so a volunteer row
// never carries a hidden judge or mentor answer and vice versa.
function toRow(data: RoleApplication) {
  const student = data.otu_student;
  // Judges and mentors share the professional questions (see isProfessionalRole).
  const professional = data.role === 'judge' || data.role === 'mentor' ? data : null;
  const judge = data.role === 'judge' ? data : null;
  const volunteer = data.role === 'volunteer' ? data : null;
  return {
    role: data.role,
    first_name: data.first_name,
    last_name: data.last_name,
    preferred_name: data.preferred_name || null,
    phone: data.phone,
    pronouns: data.pronouns || null,
    otu_student: student,
    program: student ? data.program ?? null : null,
    year_of_study: student ? data.year_of_study ?? null : null,
    organization: student ? null : data.organization ?? null,
    job_title: !student && professional ? professional.job_title ?? null : null,
    expertise: professional ? professional.expertise : null,
    tasks: volunteer ? volunteer.tasks : null,
    availability: data.role === 'judge' ? null : data.availability,
    sunday_available: judge ? judge.sunday_available : null,
    linkedin_url: professional?.linkedin_url ?? null,
    github_url: professional?.github_url ?? null,
    note: data.note || null,
    resume_path: data.resume_path || null,
    prior_experience: volunteer ? volunteer.prior_experience : null,
    judged_before: judge ? judge.judged_before : null,
    tshirt_size: data.tshirt_size,
    dietary: data.dietary || null,
    accessibility: data.accessibility || null,
    emergency_name: volunteer?.emergency_name ?? null,
    emergency_phone: volunteer?.emergency_phone ?? null,
    consent_coc: data.consent_coc,
    consent_privacy: data.consent_privacy,
    consent_indemnification: data.consent_indemnification,
    consent_esignature: data.consent_esignature,
    consent_mlh_coc: data.consent_mlh_coc,
    consent_mlh_share: data.consent_mlh_share,
    consent_mlh_emails: data.consent_mlh_emails ?? false,
  };
}

export async function previewRoleIndemnification(
  role: ApplicationRole,
  fields: {
    first_name: string;
    last_name: string;
    preferred_name: string;
    otu_student: boolean | null;
    organization: string;
    job_title: string;
    linkedin_url: string;
    github_url: string;
  },
): Promise<PreviewIndemnificationResult> {
  try {
    const user = await getVerifiedUser();

    if (!user) {
      return { ok: false, code: 'not_verified', error: 'Email not verified' };
    }

    const result = roleIndemnificationPreviewSchema.safeParse({ ...fields, role });
    if (!result.success) {
      return { ok: false, code: 'validation', error: 'Validation failed' };
    }

    const pdf = await previewFilledForm(toIndemnificationApplicant(result.data), new Date());

    return { ok: true, pdfBase64: Buffer.from(pdf).toString('base64') };
  } catch (error) {
    console.error('previewRoleIndemnification error:', error);
    return { ok: false, code: 'server', error: 'An unexpected error occurred' };
  }
}

// Same protections as submitApplication, in the same order.
const RESUME_MAX_BYTES = 5 * 1024 * 1024;

/**
 * A one-time upload link for a judge's, mentor's or volunteer's resume. Signed with the
 * service role: the resumes bucket stops people uploading once their hacker
 * application is in (so reviewers see the resume that was submitted), and that
 * lock shouldn't stop a hacker also applying to mentor or judge. The path is ours, in
 * their own folder, and never replaces their hacker resume.
 */
export async function getRoleResumeUploadUrl(role: ApplicationRole): Promise<GetResumeUploadUrlResult> {
  try {
    const user = await getVerifiedUser();
    if (!user) return { ok: false, code: 'not_verified', error: 'Email not verified' };
    if (!isApplicationRole(role)) return { ok: false, code: 'validation', error: 'Invalid role' };

    const path = `${roleResumePrefix(user.id, role)}${crypto.randomUUID()}.pdf`;
    const { data, error } = await createServiceClient().storage.from('resumes').createSignedUploadUrl(path);
    if (error || !data) {
      console.error('Role resume upload URL error:', error);
      return { ok: false, code: 'server', error: 'Failed to create upload URL' };
    }
    return { ok: true, path, signedUrl: data.signedUrl, token: data.token };
  } catch (error) {
    console.error('getRoleResumeUploadUrl error:', error);
    return { ok: false, code: 'server', error: 'An unexpected error occurred' };
  }
}

// The uploaded file has to be theirs, for this role, a PDF and at most 5 MB.
async function checkRoleResume(
  serviceClient: ReturnType<typeof createServiceClient>,
  userId: string,
  role: ApplicationRole,
  path: string,
): Promise<string | null> {
  const prefix = roleResumePrefix(userId, role);
  if (!path.startsWith(prefix) || path.includes('..') || !path.endsWith('.pdf')) return 'Invalid resume. Please upload it again.';
  const fileName = path.slice(userId.length + 1);
  const { data, error } = await serviceClient.storage.from('resumes').list(userId, { search: fileName });
  if (error) {
    console.error('Role resume check error:', error);
    return "Couldn't check your resume. Please try again.";
  }
  const file = data?.find((f) => f.name === fileName);
  if (!file) return 'Resume not found. Please upload it again.';
  if (file.metadata?.mimetype && file.metadata.mimetype !== 'application/pdf') return 'Resume must be a PDF file';
  if (file.metadata?.size && Number(file.metadata.size) > RESUME_MAX_BYTES) return 'Resume must be 5MB or less';
  return null;
}

export async function submitRoleApplication(input: {
  role: ApplicationRole;
  fields: Record<string, unknown>;
  turnstileToken: string;
  startedAt: number;
  website?: string;
  submissionId: string;
}): Promise<SubmitApplicationResult> {
  try {
    const user = await getVerifiedUser();

    if (!user) {
      return { ok: false, code: 'not_verified', error: 'Email not verified' };
    }

    if (!isApplicationRole(input.role)) {
      return { ok: false, code: 'validation', error: 'Invalid submission' };
    }
    const role = input.role;

    const missingEnv = REQUIRED_SUBMIT_ENV.filter((name) => !process.env[name]);
    if (missingEnv.length > 0) {
      console.error('submitRoleApplication missing env:', missingEnv.join(', '));
      return { ok: false, code: 'server', error: `Server is missing ${missingEnv.join(', ')}` };
    }

    const serviceClient = createServiceClient();

    // A retry of a submit that already went through (e.g. the response was lost).
    const { data: repeat } = await serviceClient
      .from('role_applications')
      .select('id, submitted_at')
      .eq('submission_id', input.submissionId)
      .eq('user_id', user.id)
      .maybeSingle();

    if (repeat?.submitted_at) {
      return { ok: true, applicationId: repeat.id, submittedAt: repeat.submitted_at };
    }

    const { data: existing } = await serviceClient
      .from('role_applications')
      .select('id, submitted_at')
      .eq('user_id', user.id)
      .eq('role', role)
      .maybeSingle();

    if (existing?.submitted_at) {
      return alreadySubmitted(role);
    }

    if (input.website && input.website.trim() !== '') {
      return { ok: false, code: 'validation', error: 'Invalid submission' };
    }

    // No drafts here, so the page load is the only start time there is.
    if (Date.now() - input.startedAt < MIN_SUBMIT_TIME_MS) {
      return { ok: false, code: 'too_fast', error: 'Please wait a few seconds, then try again.' };
    }

    if (!z.uuid().safeParse(input.submissionId).success) {
      return { ok: false, code: 'validation', error: 'Invalid submission' };
    }

    const result = roleApplicationSchema.safeParse({ ...input.fields, role });

    if (!result.success) {
      return { ok: false, code: 'validation', error: 'Validation failed', fieldErrors: issuesToFieldErrors(result.error.issues) };
    }

    const clientIp = await getClientIp();
    const ipHash = hashKey(clientIp);
    const emailHash = hashKey(user.email.toLowerCase());

    const turnstileValid = await verifyTurnstile(input.turnstileToken, clientIp);
    if (!turnstileValid) {
      return { ok: false, code: 'turnstile', error: 'Captcha verification failed. Please try again.' };
    }

    const canSubmit = await checkDeadlineAndOpen();
    if (!canSubmit) {
      return { ok: false, code: 'locked', error: 'Applications are closed or past deadline' };
    }

    // Before the rate limit, like hackers: fixing a resume shouldn't use up attempts.
    const resumePath = result.data.resume_path;
    if (resumePath) {
      const resumeError = await checkRoleResume(serviceClient, user.id, role, resumePath);
      if (resumeError) {
        return { ok: false, code: 'validation', error: resumeError, fieldErrors: { resume_path: [resumeError] } };
      }
    }

    const rateLimitResult = await checkRateLimits(ipHash, emailHash, `${role}:`);
    if (rateLimitResult.limitType === 'error') {
      return { ok: false, code: 'server', error: "Couldn't check your submission right now. Please try again in a minute." };
    }
    if (!rateLimitResult.allowed) {
      return { ok: false, code: 'rate_limited', error: 'Too many submission attempts. Please try again later.' };
    }

    const data = result.data;
    const row = toRow(data);
    const stampedAt = new Date();
    const indemnificationPath = `${user.id}/${role}-${input.submissionId}.pdf`;
    const indemnificationPdf = await previewFilledForm(toIndemnificationApplicant(row), stampedAt);
    const { error: uploadError } = await serviceClient.storage
      .from('indemnifications')
      .upload(indemnificationPath, indemnificationPdf, { contentType: 'application/pdf', upsert: true });

    if (uploadError) {
      console.error('Role indemnification upload error:', uploadError);
      return { ok: false, code: 'server', error: 'Failed to store the indemnification form' };
    }

    const { data: inserted, error: insertError } = await serviceClient
      .from('role_applications')
      .insert({
        ...row,
        user_id: user.id,
        email: user.email.toLowerCase(),
        submission_id: input.submissionId,
        submitted_at: stampedAt.toISOString(),
        indemnification_path: indemnificationPath,
      })
      .select('id, submitted_at')
      .single();

    if (insertError || !inserted) {
      // Two tabs submitting at once: the database's unique (user_id, role) wins.
      if (insertError?.code === '23505') return alreadySubmitted(role);
      console.error('Role application insert error:', insertError);
      return { ok: false, code: 'server', error: 'Failed to submit application' };
    }

    revalidateRolePages(role);

    const to = user.email;
    after(() => sendApplicationReceivedEmail(to, { firstName: data.first_name, pdf: indemnificationPdf, role }));
    // Best-effort copy into Google Drive; Supabase storage keeps the real one.
    const userId = user.id;
    after(() =>
      mirrorIndemnificationInBackground({
        table: 'role_applications',
        rowId: inserted.id,
        role,
        userId,
        firstName: data.first_name,
        lastName: data.last_name,
        pdf: indemnificationPdf,
      }),
    );

    return { ok: true, applicationId: inserted.id, submittedAt: inserted.submitted_at };
  } catch (error) {
    console.error('submitRoleApplication error:', error);
    return { ok: false, code: 'server', error: 'An unexpected error occurred' };
  }
}
