import 'server-only';
import { NextResponse } from 'next/server';
import { getVerifiedUser } from '@/lib/auth/helpers';
import type { ApplicationRole } from '@/lib/application/role-schema';
import { createClient, createServiceClient } from '@/lib/supabase/server';

type FileSpec = { bucket: string; column: string; next: string; table: 'applications' | 'role_applications'; role?: ApplicationRole };

const FILES = {
  resume: { bucket: 'resumes', column: 'resume_path', next: '/dashboard/application/resume', table: 'applications' },
  indemnification: { bucket: 'indemnifications', column: 'indemnification_path', next: '/dashboard/application/indemnification', table: 'applications' },
  judge_resume: {
    bucket: 'resumes', column: 'resume_path', next: '/dashboard/application/judge/resume', table: 'role_applications', role: 'judge',
  },
  judge_indemnification: {
    bucket: 'indemnifications', column: 'indemnification_path', next: '/dashboard/application/judge/indemnification', table: 'role_applications', role: 'judge',
  },
  mentor_indemnification: {
    bucket: 'indemnifications', column: 'indemnification_path', next: '/dashboard/application/mentor/indemnification', table: 'role_applications', role: 'mentor',
  },
  mentor_resume: {
    bucket: 'resumes', column: 'resume_path', next: '/dashboard/application/mentor/resume', table: 'role_applications', role: 'mentor',
  },
  volunteer_resume: {
    bucket: 'resumes', column: 'resume_path', next: '/dashboard/application/volunteer/resume', table: 'role_applications', role: 'volunteer',
  },
  volunteer_indemnification: {
    bucket: 'indemnifications', column: 'indemnification_path', next: '/dashboard/application/volunteer/indemnification', table: 'role_applications', role: 'volunteer',
  },
} as const satisfies Record<string, FileSpec>;

// Sends a hacker to a short-lived link for one of their own application files.
// The path comes from their own row (read with their session), and must sit in
// their own folder, so the service role only ever signs their files. It's needed
// because the indemnifications bucket only lets admins read.
export async function redirectToOwnFile(kind: keyof typeof FILES, request: Request) {
  const { bucket, column, next, table, role }: FileSpec = FILES[kind];

  const user = await getVerifiedUser();
  if (!user) {
    return NextResponse.redirect(new URL(`/auth/login?next=${encodeURIComponent(next)}`, request.url));
  }

  const supabase = await createClient();
  let query = supabase.from(table).select(column).eq('user_id', user.id);
  if (role) query = query.eq('role', role);
  const { data: application } = await query.maybeSingle();
  const path = (application as Record<string, string | null> | null)?.[column];
  if (!path || !path.startsWith(`${user.id}/`)) {
    return new NextResponse('No file on record.', { status: 404 });
  }

  const { data, error } = await createServiceClient().storage.from(bucket).createSignedUrl(path, 300);
  if (error || !data) {
    console.error(`Own ${kind} link error:`, error);
    return new NextResponse("Couldn't open that file. Try again.", { status: 502 });
  }

  return NextResponse.redirect(data.signedUrl);
}
