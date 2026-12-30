import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const SITE = 'https://hackhive.test';
const DECISIONS = ['accepted', 'waitlisted', 'rejected'] as const;

// Words that would spoil the dashboard reveal if they appeared in the email.
const OUTCOME_WORDS = /\b(accepted|acceptance|welcome|waitlist(?:ed)?|rejected|rejection|unfortunately|congratulations|you're in|couldn'?t offer)\b/i;

describe('decisionEmail', () => {
  it.each(DECISIONS)('uses the same neutral subject and body for %s', async (decision) => {
    const { decisionEmail } = await import('../src/lib/application/decision-email');

    const email = decisionEmail(decision, 'Sam', SITE);

    expect(email.subject).toBe('Your HackHive 2027 decision is waiting');
    expect(email.subject).not.toMatch(OUTCOME_WORDS);
    expect(email.text).not.toMatch(OUTCOME_WORDS);
    expect(email.html).not.toMatch(OUTCOME_WORDS);
    expect(email.text).toContain('Hi Sam! 👋');
    expect(email.html).toContain('Hi Sam! 👋');
    expect(email.text).toContain('Reveal my decision: https://hackhive.test/dashboard');
    expect(email.html).toContain('href="https://hackhive.test/dashboard"');
    expect(email.html).toContain('Reveal my decision');
    expect(email.text).toContain('Warm regards,\nThe HackHive team');
    expect(email.html).toContain('Warm regards,<br>The HackHive team');
  });

  it('sends identical copy for every decision', async () => {
    const { decisionEmail } = await import('../src/lib/application/decision-email');

    const emails = DECISIONS.map((d) => decisionEmail(d, 'Sam', SITE));

    expect(new Set(emails.map((e) => e.subject)).size).toBe(1);
    expect(new Set(emails.map((e) => e.text)).size).toBe(1);
    expect(new Set(emails.map((e) => e.html)).size).toBe(1);
  });

  it('does not mention RSVP or decline copy', async () => {
    const { decisionEmail } = await import('../src/lib/application/decision-email');

    const email = decisionEmail('accepted', 'Sam', SITE);

    expect(email.text).not.toMatch(/7 days|Confirm your spot|Can'?t make it/i);
    expect(email.html).not.toMatch(/7 days|Confirm your spot|Can'?t make it/i);
  });

  it('escapes the name in the HTML version', async () => {
    const { decisionEmail } = await import('../src/lib/application/decision-email');

    const email = decisionEmail('rejected', '<img src=x onerror=alert(1)>', SITE);

    expect(email.html).not.toContain('<img');
    expect(email.html).toContain('&lt;img');
  });

  it('still greets someone with no first name', async () => {
    const { decisionEmail } = await import('../src/lib/application/decision-email');

    const email = decisionEmail('accepted', null, SITE);

    expect(email.text).toContain('Hi there! 👋');
    expect(email.html).toContain('Hi there! 👋');
    expect(email.text).not.toMatch(/null|undefined/);
    expect(email.html).not.toMatch(/null|undefined/);
  });
});

describe('sendDecisionEmail', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubEnv('RESEND_API_KEY', 'test-key');
    vi.stubEnv('RESEND_FROM_EMAIL', 'HackHive <hello@test.dev>');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', `${SITE}/`);
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('sends to the applicant from the configured sender', async () => {
    fetchMock.mockResolvedValue(new Response('{"id":"1"}', { status: 200 }));
    const { sendDecisionEmail } = await import('../src/lib/application/decision-email');

    const sent = await sendDecisionEmail({ to: 'sam@test.com', firstName: 'Sam', decision: 'accepted' });

    expect(sent).toEqual({ sent: true });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.resend.com/emails');
    expect(init.headers.Authorization).toBe('Bearer test-key');
    const body = JSON.parse(init.body);
    expect(body.to).toEqual(['sam@test.com']);
    expect(body.from).toBe('HackHive <hello@test.dev>');
    expect(body.subject).toBe('Your HackHive 2027 decision is waiting');
    expect(body.subject).not.toMatch(OUTCOME_WORDS);
    expect(body.text).not.toMatch(OUTCOME_WORDS);
    expect(body.html).not.toMatch(OUTCOME_WORDS);
    expect(body.text).toContain('https://hackhive.test/dashboard');
    // Logos ride along as inline attachments that the HTML points at with cid: links.
    expect(body.attachments.map((a: { content_id: string }) => a.content_id)).toEqual(['hackhive-logo', 'cs-club-logo']);
    expect(body.attachments.every((a: { content: string }) => a.content.length > 0)).toBe(true);
    expect(body.html).toContain('src="cid:hackhive-logo"');
    expect(body.html).toContain('src="cid:cs-club-logo"');
  });

  // Hosts keep quotes pasted from an env file, and Resend rejects them.
  it('sends an idempotency key only when given one', async () => {
    fetchMock.mockResolvedValue(new Response('{"id":"1"}', { status: 200 }));
    const { sendDecisionEmail } = await import('../src/lib/application/decision-email');

    await sendDecisionEmail({ to: 'sam@test.com', firstName: 'Sam', decision: 'accepted', idempotencyKey: 'wave-1-abc' });
    await sendDecisionEmail({ to: 'sam@test.com', firstName: 'Sam', decision: 'accepted' });

    expect(fetchMock.mock.calls[0][1].headers['Idempotency-Key']).toBe('wave-1-abc');
    expect(fetchMock.mock.calls[1][1].headers).not.toHaveProperty('Idempotency-Key');
  });

  it('strips quotes pasted around the sender', async () => {
    vi.stubEnv('RESEND_FROM_EMAIL', '"HackHive <hello@test.dev>"');
    fetchMock.mockResolvedValue(new Response('{"id":"1"}', { status: 200 }));
    const { sendDecisionEmail } = await import('../src/lib/application/decision-email');

    await sendDecisionEmail({ to: 'sam@test.com', firstName: 'Sam', decision: 'accepted' });

    expect(JSON.parse(fetchMock.mock.calls[0][1].body).from).toBe('HackHive <hello@test.dev>');
  });

  it('passes on the reason Resend rejected the email', async () => {
    fetchMock.mockResolvedValue(new Response('{"message":"domain not verified"}', { status: 403 }));
    const { sendDecisionEmail } = await import('../src/lib/application/decision-email');

    const sent = await sendDecisionEmail({ to: 'sam@test.com', firstName: 'Sam', decision: 'accepted' });

    expect(sent).toEqual({ sent: false, error: 'domain not verified', statusCode: 403 });
  });

  it('surfaces daily_quota_exceeded name and status for requeue logic', async () => {
    fetchMock.mockResolvedValue(
      new Response('{"name":"daily_quota_exceeded","message":"Too many requests","statusCode":429}', { status: 429 }),
    );
    const { sendDecisionEmail } = await import('../src/lib/application/decision-email');

    const sent = await sendDecisionEmail({ to: 'sam@test.com', firstName: 'Sam', decision: 'accepted' });

    expect(sent).toEqual({
      sent: false,
      error: 'Too many requests',
      errorName: 'daily_quota_exceeded',
      statusCode: 429,
    });
  });

  it('still reports a rejection when Resend sends no readable reason', async () => {
    fetchMock.mockResolvedValue(new Response('<html>bad gateway</html>', { status: 502 }));
    const { sendDecisionEmail } = await import('../src/lib/application/decision-email');

    const sent = await sendDecisionEmail({ to: 'sam@test.com', firstName: 'Sam', decision: 'accepted' });

    expect(sent).toEqual({ sent: false, error: 'Resend returned status 502', statusCode: 502 });
  });

  it('flags transport failures as ambiguous so auto-retry is unsafe', async () => {
    fetchMock.mockRejectedValue(new Error('network down'));
    const { sendDecisionEmail } = await import('../src/lib/application/decision-email');

    const sent = await sendDecisionEmail({ to: 'sam@test.com', firstName: 'Sam', decision: 'accepted' });

    expect(sent).toEqual({ sent: false, error: 'network down', ambiguous: true });
  });

  it.each(['RESEND_API_KEY', 'RESEND_FROM_EMAIL', 'NEXT_PUBLIC_SITE_URL'])('names %s without calling Resend when it is missing', async (name) => {
    vi.stubEnv(name, '');
    const { sendDecisionEmail } = await import('../src/lib/application/decision-email');

    const sent = await sendDecisionEmail({ to: 'sam@test.com', firstName: 'Sam', decision: 'accepted' });

    expect(sent).toEqual({ sent: false, error: `${name} is not set` });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
