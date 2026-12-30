import 'server-only';
import type { Application } from '@/lib/application/schema';
import { emailButton, emailLogos, emailParagraph, emailShell, escapeHtml } from '@/lib/email';

export type Decision = NonNullable<Application['decision']>;

const SUBJECT = 'Your HackHive 2027 decision is waiting';

const INTRO =
  'We hope your winter break is going well, and thanks for being patient while we went through applications.';
const REVIEW =
  'Our team spent the past few weeks reading every single application, and we loved getting a peek at the projects, ideas and passions you shared.';
const CTA_LABEL = 'Reveal my decision';
const NEXT_STEPS =
  'Just log in with the same account you used to apply. Your decision and next steps will be waiting for you there.';

// Same neutral copy for every decision so the inbox never spoils the dashboard reveal.
// `decision` is unused here but kept so callers (wave send, admin retry) stay unchanged.
export function decisionEmail(_decision: Decision, firstName: string | null, siteUrl: string) {
  const name = firstName?.trim() || 'there';
  const dashboardUrl = `${siteUrl}/dashboard`;

  const text = [
    `Hi ${name}! 👋`,
    INTRO,
    REVIEW,
    `${CTA_LABEL}: ${dashboardUrl}`,
    NEXT_STEPS,
    'Warm regards,\nThe HackHive team',
  ].join('\n\n');

  const html = [
    emailParagraph(`<strong style="color:#ffffff;">Hi ${escapeHtml(name)}! 👋</strong>`),
    emailParagraph(INTRO),
    emailParagraph(REVIEW),
    emailButton(dashboardUrl, CTA_LABEL),
    emailParagraph(NEXT_STEPS),
    emailParagraph('Warm regards,<br>The HackHive team'),
  ].join('\n');

  return { subject: SUBJECT, text, html };
}

export type SendDecisionEmailResult = {
  sent: boolean;
  error?: string;
  errorName?: string;
  statusCode?: number | null;
  /** True when the request may have reached Resend (timeout/network) so auto-retry is unsafe. */
  ambiguous?: boolean;
};

export async function sendDecisionEmail({ to, firstName, decision, idempotencyKey }: {
  to: string;
  firstName: string | null;
  decision: Decision;
  /** Resend drops a repeat send with the same key for 24 hours. Leave it out for a deliberate resend. */
  idempotencyKey?: string;
}): Promise<SendDecisionEmailResult> {
  const apiKey = process.env.RESEND_API_KEY;
  // Hosts keep quotes pasted from an env file, and Resend rejects them.
  const from = process.env.RESEND_FROM_EMAIL?.trim().replace(/^["']|["']$/g, '');
  // Fixed rather than read from the request, so a spoofed Host can't change the link.
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, '');
  if (!apiKey || !from || !siteUrl) {
    const missing = !apiKey ? 'RESEND_API_KEY' : !from ? 'RESEND_FROM_EMAIL' : 'NEXT_PUBLIC_SITE_URL';
    console.error(`${missing} is not set`);
    return { sent: false, error: `${missing} is not set` };
  }

  const { subject, text, html } = decisionEmail(decision, firstName, siteUrl);
  // The REST API takes attachment bytes as base64 and the inline id as content_id.
  const attachments = (await emailLogos()).map((logo) => ({
    filename: logo.filename,
    content: logo.content.toString('base64'),
    content_id: logo.contentId,
  }));
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        ...(idempotencyKey && { 'Idempotency-Key': idempotencyKey }),
      },
      body: JSON.stringify({ from, to: [to], subject, text, html: emailShell(html), attachments }),
      signal: AbortSignal.timeout(10_000),
    });
    if (response.ok) return { sent: true };
    const body = await response.text();
    console.error('Decision email rejected:', response.status, body);
    const parsed = resendError(body);
    return {
      sent: false,
      error: parsed.message ?? `Resend returned status ${response.status}`,
      errorName: parsed.name,
      statusCode: parsed.statusCode ?? response.status,
    };
  } catch (error) {
    console.error('Decision email failed:', error);
    // Fetch/timeout/abort: the request may already have been accepted by Resend.
    return {
      sent: false,
      error: error instanceof Error ? error.message : 'The request failed',
      ambiguous: true,
    };
  }
}

function resendError(body: string): { message: string | null; name?: string; statusCode?: number | null } {
  try {
    const json = JSON.parse(body) as { message?: unknown; name?: unknown; statusCode?: unknown };
    return {
      message: typeof json.message === 'string' ? json.message : null,
      name: typeof json.name === 'string' ? json.name : undefined,
      statusCode: typeof json.statusCode === 'number' ? json.statusCode : null,
    };
  } catch {
    return { message: null };
  }
}
