import 'server-only';
import type { Application } from '@/lib/application/schema';
import { emailButton, emailDivider, emailHeading, emailHighlight, emailLogos, emailParagraph, emailShell, escapeHtml } from '@/lib/email';

export type Decision = NonNullable<Application['decision']>;

// `mark` emphasises a phrase: honey bold in HTML, plain in the text version.
// The copy is fixed (no user input), so it goes into the HTML as is.
type Mark = (text: string) => string;

const CONTENT: Record<Decision, { subject: string; paragraphs: (mark: Mark) => string[] }> = {
  accepted: {
    subject: "You're in! Welcome to HackHive 2027 🎉",
    paragraphs: (mark) => [
      'The results are in. 👀',
      `After reviewing this year's applications, we're excited to share that ${mark("you've been accepted to HackHive 2027")}. Congratulations! 🥳`,
    ],
  },
  waitlisted: {
    subject: "You're on the HackHive 2027 waitlist",
    paragraphs: (mark) => [
      `Thanks for applying to HackHive 2027. ${mark("You're on our waitlist for now.")}`,
      "We'll email you if a spot opens up.",
    ],
  },
  rejected: {
    subject: 'Your HackHive 2027 application',
    paragraphs: (mark) => [
      `Thanks for applying to HackHive 2027. Unfortunately, ${mark("we couldn't offer you a spot this year")}.`,
      'We hope to see you next time.',
    ],
  },
};

// Accepted hackers RSVP on their dashboard (see 20261209000000_rsvp.sql).
const DASHBOARD_HEADING = 'Confirm your spot within 7 days 🎟️';
const DASHBOARD_BODY =
  "Open your dashboard and let us know you're coming. Confirming unlocks your hacker dashboard: the schedule, your passport, teammates, hardware and points.";
const DECLINE_BODY = "Can't make it? Tell us there too, so we can offer your spot to someone on the waitlist.";

// Returns the body only; sendDecisionEmail wraps it in the branded shell.
export function decisionEmail(decision: Decision, firstName: string | null, siteUrl: string) {
  const { subject, paragraphs } = CONTENT[decision];
  const name = firstName?.trim() || 'there';
  const dashboardUrl = decision === 'accepted' ? `${siteUrl}/dashboard` : null;

  const text = [
    `Hi ${name},`,
    ...paragraphs((t) => t),
    ...(dashboardUrl ? [DASHBOARD_HEADING, DASHBOARD_BODY, `Confirm your spot here: ${dashboardUrl}`, DECLINE_BODY] : []),
    'The HackHive team',
  ].join('\n\n');

  const html = [
    emailParagraph(`<strong style="color:#ffffff;">Hi ${escapeHtml(name)}! 👋</strong>`),
    ...paragraphs(emailHighlight).map(emailParagraph),
    ...(dashboardUrl
      ? [
          emailDivider,
          emailHeading(DASHBOARD_HEADING),
          emailParagraph(DASHBOARD_BODY),
          emailButton(dashboardUrl, 'Confirm your spot'),
          emailParagraph(DECLINE_BODY),
        ]
      : []),
    emailParagraph('The HackHive team'),
  ].join('\n');

  return { subject, text, html };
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
