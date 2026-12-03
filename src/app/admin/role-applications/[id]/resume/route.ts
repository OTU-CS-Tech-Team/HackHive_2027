import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin/require-admin';
import { createServiceClient } from '@/lib/supabase/server';

// A judge's, mentor's or volunteer's resume, signed with the service role after the admin
// check, like their signed form.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireAdmin('/admin/mentors');
  const { id } = await params;

  const { data: application } = await session.from('role_applications').select('resume_path').eq('id', id).maybeSingle();
  if (!application?.resume_path) {
    return new NextResponse('No resume on file.', { status: 404 });
  }

  const { data, error } = await createServiceClient()
    .storage.from('resumes')
    .createSignedUrl(application.resume_path, 300);
  if (error || !data) {
    console.error('Role resume link error:', error);
    return new NextResponse("Couldn't open that resume. Try again.", { status: 502 });
  }

  return NextResponse.redirect(data.signedUrl);
}
