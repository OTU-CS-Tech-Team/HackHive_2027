import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const APPLY = 'https://hackhive.test/apply';

describe('draftReminderEmail', () => {
  it('greets the hacker and links back to their application', async () => {
    const { draftReminderEmail } = await import('../src/lib/email');

    const email = draftReminderEmail('Sam', APPLY);

    expect(email.text).toContain('Hi Sam,');
    expect(email.subject).toBe('Your HackHive application is almost done 🐝');
    expect(email.text).toContain("You started your HackHive 2027 application, and it's still waiting for you.");
    expect(email.text).toContain(`Finish my application: ${APPLY}`);
    expect(email.html).toContain(`href="${APPLY}"`);
    expect(email.text).toContain('See you soon,\nThe HackHive team');
  });

  it('keeps tags and escaped characters out of the plain-text version', async () => {
    const { draftReminderEmail } = await import('../src/lib/email');

    const { text } = draftReminderEmail('Sam', APPLY);

    expect(text).not.toMatch(/<[^>]+>|&#39;|&amp;/);
  });

  it('mentions the deadline only when there is one', async () => {
    const { draftReminderEmail } = await import('../src/lib/email');

    expect(draftReminderEmail('Sam', APPLY, '2027-01-31T04:59:00Z').text).toContain('Applications close January 30, 2027 at 11:59 PM ET.');
    expect(draftReminderEmail('Sam', APPLY, null).text).not.toContain('Applications close');
  });

  it('keeps the deadline on one line in the HTML version', async () => {
    const { draftReminderEmail } = await import('../src/lib/email');

    const { html } = draftReminderEmail('Sam', APPLY, '2027-01-31T04:59:00Z');

    expect(html).toContain('<span style="white-space:nowrap;">January&nbsp;30,&nbsp;2027&nbsp;at&nbsp;11:59&nbsp;PM&nbsp;ET</span>');
  });

  it('escapes the name in the HTML version', async () => {
    const { draftReminderEmail } = await import('../src/lib/email');

    const { html } = draftReminderEmail('<img src=x onerror=alert(1)>', APPLY);

    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;img');
  });

  it('still greets someone with no first name', async () => {
    const { draftReminderEmail } = await import('../src/lib/email');

    const email = draftReminderEmail(null, APPLY);

    expect(email.text).toContain('Hi there,');
    expect(email.text).not.toMatch(/null|undefined/);
  });
});

describe('firstNameOf', () => {
  it('takes the first word of a full name', async () => {
    const { firstNameOf } = await import('../src/lib/email');

    expect(firstNameOf('  Ada  Lovelace ')).toBe('Ada');
    expect(firstNameOf('')).toBeNull();
    expect(firstNameOf(null)).toBeNull();
  });
});

describe('reminder cooldown', () => {
  it('opens the next reminder one cooldown after the last one started', async () => {
    const { nextReminderAt, REMINDER_COOLDOWN_MS } = await import('../src/lib/admin/draft-reminders');

    expect(nextReminderAt('2026-11-19T15:00:00Z')).toBe(Date.parse('2026-11-19T15:00:00Z') + REMINDER_COOLDOWN_MS);
    expect(nextReminderAt(null)).toBeNull();
    expect(nextReminderAt(undefined)).toBeNull();
  });
});

describe('draft reminder daily cap helpers', () => {
  it('reports how many later days the overflow needs', async () => {
    const { remainingReminderDays, DRAFT_REMINDER_DAILY_LIMIT } = await import('../src/lib/admin/draft-reminders');
    expect(DRAFT_REMINDER_DAILY_LIMIT).toBe(90);
    expect(remainingReminderDays(141)).toBe(2);
  });
});

describe('entityRefIdForEmail', () => {
  it('derives a stable X-Entity-Ref-ID from an idempotency key', async () => {
    const { entityRefIdForEmail } = await import('../src/lib/email');
    const first = entityRefIdForEmail('draft-reminder/abc');
    const second = entityRefIdForEmail('draft-reminder/abc');
    expect(first).toBe(second);
    expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(entityRefIdForEmail('draft-reminder/other')).not.toBe(first);
  });

  it('uses a fresh id when no idempotency key is given', async () => {
    const { entityRefIdForEmail } = await import('../src/lib/email');
    expect(entityRefIdForEmail()).not.toBe(entityRefIdForEmail());
  });
});
