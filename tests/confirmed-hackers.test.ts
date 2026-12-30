import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const { applicantSearchHref, countStates, csvRows, matchesSearch, rsvpState, sortHackers } = await import('../src/lib/admin/confirmed');
type Hacker = Parameters<typeof rsvpState>[0] & Parameters<typeof countStates>[0][number];

const NOW = Date.parse('2027-01-10T12:00:00Z');
let n = 0;
const hacker = (overrides: Partial<Hacker> = {}): Hacker => ({
  id: `id-${++n}`,
  email: `h${n}@test.com`,
  first_name: `First${n}`,
  last_name: 'Last',
  preferred_name: null,
  university: 'McMaster University',
  rsvp: null,
  rsvp_at: null,
  rsvp_deadline: '2027-01-15T12:00:00Z',
  ...overrides,
});

describe('rsvpState', () => {
  it('splits unanswered hackers by their deadline', () => {
    expect(rsvpState(hacker(), NOW)).toBe('pending');
    expect(rsvpState(hacker({ rsvp_deadline: '2027-01-09T12:00:00Z' }), NOW)).toBe('overdue');
    expect(rsvpState(hacker({ rsvp: 'confirmed', rsvp_deadline: '2027-01-09T12:00:00Z' }), NOW)).toBe('confirmed');
    expect(rsvpState(hacker({ rsvp: 'declined' }), NOW)).toBe('declined');
  });
});

describe('the list', () => {
  const list = [
    hacker({ rsvp: 'declined' }),
    hacker(),
    hacker({ rsvp: 'confirmed', first_name: 'Zed' }),
    hacker({ rsvp_deadline: '2027-01-01T00:00:00Z' }),
    hacker({ rsvp: 'confirmed', first_name: 'Ada', university: 'Ontario Tech University' }),
  ];

  it('counts every state', () => {
    expect(countStates(list, NOW)).toEqual({ confirmed: 2, pending: 1, overdue: 1, declined: 1 });
  });

  it('puts confirmed first, then who owes an answer, then declined', () => {
    expect(sortHackers(list, NOW).map((h) => rsvpState(h, NOW))).toEqual(['confirmed', 'confirmed', 'overdue', 'pending', 'declined']);
    expect(sortHackers(list, NOW)[0].first_name).toBe('Ada');
  });

  it('searches name, email and school', () => {
    expect(list.filter((h) => matchesSearch(h, 'ontario tech'))).toHaveLength(1);
    expect(list.filter((h) => matchesSearch(h, 'ZED last'))).toHaveLength(1);
    expect(list.filter((h) => matchesSearch(h, ''))).toHaveLength(list.length);
  });

  it('exports readable rows', () => {
    expect(csvRows([list[2]], NOW)).toEqual([
      { name: 'Zed Last', email: list[2].email, school: 'McMaster University', rsvp: 'Confirmed', answered_at: null, deadline: '2027-01-15T12:00:00Z' },
    ]);
  });
});

describe('applicantSearchHref', () => {
  it('filters Applicants by email, then name, and skips empty queries', () => {
    expect(applicantSearchHref(hacker({ email: 'ada@example.com', first_name: 'Ada' }))).toBe(
      '/admin/applicants?q=ada%40example.com',
    );
    expect(applicantSearchHref(hacker({ email: '  ', first_name: 'Ada', last_name: 'Lovelace' }))).toBe(
      '/admin/applicants?q=Ada%20Lovelace',
    );
    expect(applicantSearchHref(hacker({ email: '', first_name: null, last_name: null, preferred_name: null }))).toBeNull();
  });
});
