import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const send = vi.hoisted(() => vi.fn(async () => ({ error: null })));
vi.mock('resend', () => ({
  Resend: class {
    emails = { send };
  },
}));

import { sendApplicationReceivedEmail } from '@/lib/email';

type Sent = { subject: string; text: string; html: string; attachments: { filename: string }[] };
const lastSent = () => (send.mock.calls.at(-1) as unknown as [Sent])[0];

describe('sendApplicationReceivedEmail', () => {
  beforeEach(() => {
    send.mockClear();
    process.env.RESEND_API_KEY = 'test-key';
  });

  it('keeps the hacker copy as it was', async () => {
    await sendApplicationReceivedEmail('ada@example.com', { firstName: 'Ada', pdf: new Uint8Array([1]) });
    const email = lastSent();
    expect(email.subject).toBe('We got your HackHive application');
    expect(email.text).toContain("Thanks for applying to HackHive 2027! Your application is in, and we'll email you once a decision has been made.");
    expect(email.attachments.map((a) => a.filename)).toContain('HackHive-2027-Indemnification-Form.pdf');
  });

  it.each(['judge', 'mentor', 'volunteer'] as const)('names the role for %s applications', async (role) => {
    await sendApplicationReceivedEmail('grace@example.com', { firstName: 'Grace', pdf: new Uint8Array([1]), role });
    const email = lastSent();
    expect(email.subject).toBe(`We got your HackHive ${role} application`);
    expect(email.text).toContain(`Thanks for applying to ${role} at HackHive 2027! Your application is in. If we feel there's a fit, we'll be in touch.`);
    expect(email.text).not.toContain('decision');
    expect(email.html).toContain(`Thanks for applying to ${role} at HackHive 2027!`);
    expect(email.attachments.map((a) => a.filename)).toContain('HackHive-2027-Indemnification-Form.pdf');
  });
});
