import 'server-only';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { Resend } from 'resend';
import type { ApplicationRole } from '@/lib/application/role-schema';

// Sends HackHive's own emails (application and item request updates) through Resend, the same way
// the CS Club website does. Supabase only sends its fixed sign-in emails, not these.
// Needs RESEND_API_KEY and RESEND_FROM_EMAIL in the environment; without a key,
// emails are skipped and logged so nothing else breaks.

function resolveFrom() {
  const raw = process.env.RESEND_FROM_EMAIL ?? 'HackHive <onboarding@resend.dev>';
  const address = raw.match(/<([^>]+)>/)?.[1]?.trim() || raw.trim();
  // Resend wants a normal display name; bare "domain <email>" is easy to misparse.
  return `HackHive <${address}>`;
}

const FONT = '-apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif';
const HONEY = '#f5b83d';
const INK = '#14110b';
const CREAM = '#fff6e0';
const MUTED = '#9c8b6c';

const HTML_ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

// Names, notes and item names come from users, so escape them before putting them in HTML.
export function escapeHtml(text: string) {
  return text.replace(/[&<>"']/g, (char) => HTML_ENTITIES[char]);
}

// Building blocks for email bodies. Email clients drop stylesheets, so every style is inline.
export const emailDivider = `<div style="height:3px;line-height:3px;font-size:0;margin:28px 0;background:${HONEY};background-image:linear-gradient(90deg,${HONEY},#b0aee3);border-radius:2px;">&nbsp;</div>`;

export const emailParagraph = (html: string) => `<p style="margin:0 0 14px;">${html}</p>`;

export const emailHeading = (html: string) =>
  `<h2 style="margin:0 0 12px;font-size:19px;line-height:1.3;font-weight:700;color:#ffffff;">${html}</h2>`;

export const emailHighlight = (html: string) => `<strong style="color:${HONEY};">${html}</strong>`;

export function emailButton(href: string, label: string) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:24px auto;border-collapse:separate;">
  <tr><td style="background:${HONEY};border-radius:8px;"><a href="${escapeHtml(href)}" style="display:inline-block;padding:13px 28px;font-size:15px;font-weight:700;color:${INK};text-decoration:none;">${label}</a></td></tr>
</table>`;
}

// The logos travel inside each email as inline attachments, which the shell shows with
// cid: links, so they appear without the site being deployed. next.config.ts bundles
// public/email/ into the server build so readFile finds them.
const LOGOS = [
  { filename: 'hackhive.png', contentId: 'hackhive-logo' },
  { filename: 'cs-club.png', contentId: 'cs-club-logo' },
];

let logos: Promise<{ filename: string; contentId: string; content: Buffer }[]> | null = null;

// A missing logo should never stop an email going out, so on failure send without them (alt text shows).
export function emailLogos() {
  logos ??= Promise.all(
    LOGOS.map(async (logo) => ({ ...logo, content: await readFile(path.join(process.cwd(), 'public/email', logo.filename)) })),
  ).catch((error) => {
    console.error('Email logos could not be read, sending without them:', error);
    return [];
  });
  return logos;
}

// The one place the branded shell lives, so every HackHive email looks the same.
export function emailShell(bodyHtml: string) {
  const url = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, '') ?? '';
  // A local dev address means nothing to the person reading the email, so the footer
  // leaves it out and only ever shows the real site.
  const site = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(url) ? '' : url;
  return `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${INK}" style="background:${INK};font-family:${FONT};">
  <tr><td style="padding:32px 12px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;margin:0 auto;">
      <tr><td bgcolor="${CREAM}" style="padding:28px 24px 24px;background:${CREAM};border-radius:12px;text-align:center;">
        <img src="cid:hackhive-logo" width="56" height="64" alt="HackHive" style="display:inline-block;vertical-align:middle;margin:0 10px;border:0;">
        <img src="cid:cs-club-logo" width="80" height="64" alt="OTU Computer Science Club" style="display:inline-block;vertical-align:middle;margin:0 10px;border:0;">
        <p style="margin:16px 0 0;font-size:26px;line-height:1.2;font-weight:800;color:${INK};">HackHive 2027</p>
        <p style="margin:6px 0 0;font-size:13px;font-weight:600;color:#7a6040;">Hosted by the OTU Computer Science Club</p>
      </td></tr>
      <tr><td style="padding:32px 28px 0;color:${CREAM};font-size:15px;line-height:1.65;">
        ${bodyHtml}
        ${emailDivider}
        <p style="margin:0;font-size:12px;line-height:1.6;color:${MUTED};">HackHive 2027 · OTU Computer Science Club${
          site ? `<br><a href="${site}" style="color:${MUTED};">${site.replace(/^https?:\/\//, '')}</a>` : ''
        }</p>
      </td></tr>
    </table>
  </td></tr>
</table>`;
}

type Item = { name: string; quantity: number };

// Where accepted requests are picked up. Shown in the "accepted" email.
// TODO: fill in before the event.
const PICKUP = {
  person: 'PERSON',
  location: 'LOCATION',
  slackContact: 'PERSON',
};

// Every email has the same shape as the decision emails: "Hi {name}! 👋", a few short
// paragraphs with one phrase in honey, an optional button, then "The HackHive team".
// Each part is either text (in both versions), a block (HTML and its plain-text
// twin, e.g. the item list), or a button (shown as a link in the text version).
type Part = string | { html: string; text: string } | { button: string; href: string };

const TEXT_ENTITIES = Object.fromEntries(Object.entries(HTML_ENTITIES).map(([char, entity]) => [entity, char]));

// A paragraph's HTML as plain text: drops the honey <strong>, undoes escapeHtml, and
// turns &nbsp; back into plain spaces.
const htmlToText = (html: string) =>
  html
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&(amp|lt|gt|quot|#39);/g, (entity) => TEXT_ENTITIES[entity]);

// `closing` is an optional line above "The HackHive team", e.g. "See you soon,".
function composeEmail(firstName: string | null | undefined, parts: Part[], closing?: string) {
  const name = firstName?.trim() || 'there';
  const html = [
    emailParagraph(`<strong style="color:#ffffff;">Hi ${escapeHtml(name)}! 👋</strong>`),
    ...parts.map((part) =>
      typeof part === 'string' ? emailParagraph(part) : 'button' in part ? emailButton(part.href, part.button) : part.html,
    ),
    emailParagraph(closing ? `${escapeHtml(closing)}<br>The HackHive team` : 'The HackHive team'),
  ].join('\n');
  const text = [
    `Hi ${name},`,
    ...parts.map((part) =>
      typeof part === 'string' ? htmlToText(part) : 'button' in part ? `${part.button}: ${part.href}` : part.text,
    ),
    closing ? `${closing}\nThe HackHive team` : 'The HackHive team',
  ].join('\n\n');
  return { html, text };
}

// The first word of a profile's full name, for the greeting.
export const firstNameOf = (fullName: string | null | undefined) => fullName?.trim().split(/\s+/)[0] || null;

const siteUrl = () => process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, '') || null;

// One item per line:
//   2 × Arduino Uno
//   1 × Breadboard
function itemList(items: Item[]): Part {
  const lines = items.map((item) => `${item.quantity} × ${item.name}`);
  return {
    html: `<p style="margin:0 0 14px;padding-left:12px;border-left:3px solid ${HONEY};color:#ffffff;">${lines.map(escapeHtml).join('<br>')}</p>`,
    text: lines.join('\n'),
  };
}

export type SendEmailResult = {
  sent: boolean;
  error?: string;
  errorName?: string;
  statusCode?: number | null;
};

// When an Idempotency-Key is set, Resend requires the body/headers to match on retry.
// Derive a stable X-Entity-Ref-ID from that key so retries don't look like a new payload.
export function entityRefIdForEmail(idempotencyKey?: string) {
  if (!idempotencyKey) return randomUUID();
  const hash = createHash('sha256').update(idempotencyKey).digest('hex');
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

async function sendEmail(
  to: string,
  subject: string,
  html: string,
  text: string,
  attachments?: { filename: string; content: Uint8Array }[],
  idempotencyKey?: string,
): Promise<SendEmailResult> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.error('RESEND_API_KEY not set — skipping email:', subject);
    return { sent: false, error: 'RESEND_API_KEY is not set.' };
  }

  try {
    const resend = new Resend(apiKey);
    const { error } = await resend.emails.send(
      {
        from: resolveFrom(),
        to,
        subject,
        html: emailShell(html),
        text,
        attachments: [...(await emailLogos()), ...(attachments ?? [])],
        // Gmail groups emails with the same subject into one thread and hides the parts that
        // match an earlier one behind "•••". A different X-Entity-Ref-ID on every email keeps
        // each one in its own thread, so the whole email always shows. With an idempotency key
        // the value is stable so Retries match the original payload.
        headers: { 'X-Entity-Ref-ID': entityRefIdForEmail(idempotencyKey) },
      },
      idempotencyKey ? { idempotencyKey } : undefined,
    );
    if (error) {
      console.error('Resend error:', error);
      return {
        sent: false,
        error: error.message || 'Resend rejected the email.',
        errorName: error.name,
        statusCode: error.statusCode,
      };
    }
    return { sent: true };
  } catch (error) {
    console.error('Failed to send email:', error);
    return { sent: false, error: error instanceof Error ? error.message : 'Failed to send email.' };
  }
}

// Sent when a hacker submits their application, with the indemnification form they signed attached.
// role is set for judge, mentor and volunteer applications; hackers leave it out.
export function sendApplicationReceivedEmail(
  to: string,
  { firstName, pdf, role }: { firstName: string; pdf: Uint8Array; role?: ApplicationRole },
) {
  const thanks = role ? `Thanks for applying to ${role} at HackHive 2027!` : 'Thanks for applying to HackHive 2027!';
  // Hackers get a decision email when their wave goes out; judges, mentors and volunteers don't (yet).
  const next = role ? ". If we feel there's a fit, we'll be in touch." : ", and we'll email you once a decision has been made.";
  const body = `${thanks} Your application is in${next}`;
  const attached = 'A copy of the indemnification form you signed is attached for your records.';
  return sendEmail(
    to,
    role ? `We got your HackHive ${role} application` : 'We got your HackHive application',
    `${emailParagraph(`<strong style="color:#ffffff;">Hi ${escapeHtml(firstName)}! 👋</strong>`)}
${emailParagraph(`${thanks} ${emailHighlight('Your application is in')}${escapeHtml(next)}`)}
${emailDivider}
${emailHeading('Your indemnification form 📎')}
${emailParagraph(attached)}`,
    `Hi ${firstName},\n\n${body}\n\n${attached}`,
    [{ filename: 'HackHive-2027-Indemnification-Form.pdf', content: pdf }],
  );
}

// The hacker's own requests on the dashboard, when the site URL is known.
function requestsButton(): Part[] {
  const site = siteUrl();
  return site ? [{ button: 'View your requests', href: `${site}/dashboard?tab=checkout` }] : [];
}

// Sent when a hacker submits an item request.
export function sendItemRequestReceivedEmail(to: string, { firstName, items }: { firstName?: string | null; items: Item[] }) {
  const { html, text } = composeEmail(firstName, [
    `Thanks! ${emailHighlight('We got your item request')} for:`,
    itemList(items),
    "An organizer will review it soon, and we'll email you once it's been accepted or rejected.",
    ...requestsButton(),
  ]);
  return sendEmail(to, 'We got your HackHive item request', html, text);
}

// Sent when an organizer accepts or rejects an item request.
export function sendItemRequestReviewedEmail(
  to: string,
  { firstName, items, decision, note }: { firstName?: string | null; items: Item[]; decision: 'accepted' | 'rejected'; note?: string | null },
) {
  const accepted = decision === 'accepted';
  // The note is typed by an admin, so it's escaped like any other user text.
  const notePart: Part[] = note ? [{ html: emailParagraph(`Note from the organizers: ${escapeHtml(note)}`), text: `Note from the organizers: ${note}` }] : [];
  const { html, text } = composeEmail(
    firstName,
    accepted
      ? [
          `Good news! ${emailHighlight('Your item request was accepted')}:`,
          itemList(items),
          ...notePart,
          escapeHtml(`To pick it up, see ${PICKUP.person} at ${PICKUP.location}, or message ${PICKUP.slackContact} on Slack.`),
        ]
      : [
          `Sorry, ${emailHighlight("we couldn't fill your item request")}:`,
          itemList(items),
          ...notePart,
          'You can send another request from your dashboard any time.',
          ...requestsButton(),
        ],
  );
  return sendEmail(to, accepted ? 'Your HackHive item request was accepted ✅' : 'Your HackHive item request', html, text);
}

// The deadline the way the apply page shows it: "January 17, 2027 at 11:59 PM ET".
// nowrap (with non-breaking spaces as a backup, since Gmail turns those into plain
// spaces) keeps it on one line, so "ET" never ends up alone on the next one.
const formatDeadline = (deadline: string) =>
  `<span style="white-space:nowrap;">${escapeHtml(
    `${new Date(deadline).toLocaleString('en-US', { timeZone: 'America/Toronto', dateStyle: 'long', timeStyle: 'short' })} ET`,
  ).replace(/\s/g, '&nbsp;')}</span>`;

// Sent from the admin Drafts page to everyone who started an application but never
// submitted it. `deadline` (ISO) is when applications close.
export function draftReminderEmail(firstName: string | null | undefined, applyUrl: string, deadline?: string | null) {
  return {
    subject: 'Your HackHive application is almost done 🐝',
    ...composeEmail(
      firstName,
      [
        `You started your HackHive 2027 application, and ${emailHighlight("it's still waiting for you")}. Your progress is saved, so it should only take a few minutes to wrap up.`,
        deadline
          ? `Applications close ${emailHighlight(formatDeadline(deadline))}. We'd love to see you there building with us.`
          : "We'd love to see you there building with us.",
        { button: 'Finish my application', href: applyUrl },
      ],
      'See you soon,',
    ),
  };
}

export function sendDraftReminderEmail(
  to: string,
  {
    firstName,
    deadline,
    idempotencyKey,
  }: { firstName?: string | null; deadline?: string | null; idempotencyKey?: string },
): Promise<SendEmailResult> {
  const site = siteUrl();
  // The button is the whole point of this email, so don't send one without it.
  if (!site) return Promise.resolve({ sent: false, error: 'NEXT_PUBLIC_SITE_URL is not set.' });
  const { subject, html, text } = draftReminderEmail(firstName, `${site}/apply`, deadline);
  return sendEmail(to, subject, html, text, undefined, idempotencyKey);
}
