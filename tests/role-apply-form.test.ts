import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/app/actions/auth', () => ({ signOut: vi.fn() }));
vi.mock('@/app/actions/applications', () => ({}));
vi.mock('@/app/actions/roleApplications', () => ({ previewRoleIndemnification: vi.fn(), submitRoleApplication: vi.fn() }));

import { RoleApplyForm, getRoleErrors, type RoleFormData } from '@/components/apply/RoleApplyForm';

const props = { userEmail: 'grace@example.com', serverNow: 1_800_000_000_000, deadlinePassed: false, deadlineLabel: 'Due soon' };
const render = (role: 'judge' | 'mentor' | 'volunteer', deadlinePassed = false) =>
  renderToStaticMarkup(createElement(RoleApplyForm, { ...props, role, deadlinePassed }));

const complete: RoleFormData = {
  first_name: 'Grace', last_name: 'Hopper', preferred_name: '', phone: '4165550100', pronouns: '',
  otu_student: 'no', program: '', year_of_study: '', organization: 'Navy', job_title: '',
  expertise: ['web'], linkedin_url: '', github_url: '', note: '',
  resume_path: 'user/mentor-resume-1.pdf',
  tasks: ['food'], prior_experience: 'no', judged_before: 'no', emergency_name: 'Mary', emergency_phone: '4165550111',
  availability: ['sat_morning'], tshirt_size: 'M', dietary: '', accessibility: '',
  consent_coc: true, consent_privacy: true, consent_indemnification: true, consent_esignature: true,
  consent_mlh_coc: true, consent_mlh_share: true, consent_mlh_emails: false,
};

describe('RoleApplyForm', () => {
  it.each([
    ['judge', 'Apply as a Judge', 'rgba(173,128,242,0.28)'],
    ['mentor', 'Apply as a Mentor', 'rgba(98,192,245,0.34)'],
    ['volunteer', 'Apply as a Volunteer', 'rgba(79,143,58,0.26)'],
  ] as const)('renders the %s form in the application shell', (role, title, glow) => {
    const markup = render(role);
    expect(markup).toContain(`>${title}<`);
    expect(markup).toContain('Step 1 of 3');
    expect(markup).toContain('Are you a current Ontario Tech student?');
    expect(markup).toContain('Alumni, staff and faculty choose No.');
    expect(markup).toContain(glow);
    expect(markup).not.toContain('Saved');
    expect(markup).not.toContain('share my resume');
  });

  it('asks mentors for expertise and volunteers for tasks and an emergency contact', () => {
    const mentor = render('mentor');
    expect(mentor).toContain('Pitching &amp; business');
    expect(mentor).not.toContain('Emergency contact');
    const volunteer = render('volunteer');
    expect(volunteer).toContain('Check-in desk');
    expect(volunteer).toContain('Emergency contact');
    expect(volunteer).not.toContain('Pitching &amp; business');
  });

  it('asks judges for expertise, judging experience and a resume, with no volunteer questions', () => {
    const judge = render('judge');
    expect(judge).toContain('Which areas could you judge?');
    expect(judge).toContain('Pitching &amp; business');
    expect(judge).toContain('Have you judged a hackathon before?');
    expect(judge).toContain('well-rounded judging panel');
    expect(judge).not.toContain('Emergency contact');
    expect(judge).not.toContain('Check-in desk');
    expect(judge).toContain('Are you available to judge in person on Sunday, January 31?');
    expect(judge).not.toContain('Pick every block you could make');
    expect(render('mentor')).not.toContain('Have you judged a hackathon before?');
    expect(render('mentor')).toContain('Pick every block you could make');
  });

  it('shows the closed screen past the deadline', () => {
    expect(render('mentor', true)).toContain('Applications are closed');
  });
});

describe('getRoleErrors', () => {
  it('passes complete judge, mentor and volunteer answers', () => {
    const judge = { ...complete, availability: ['sun_judging'] };
    expect(getRoleErrors(judge, 'judge')).toEqual({});
    expect(getRoleErrors({ ...judge, resume_path: null }, 'judge')).toEqual({ resume_path: 'Resume is required' });
    expect(getRoleErrors(complete, 'mentor')).toEqual({});
    expect(getRoleErrors(complete, 'volunteer')).toEqual({});
    expect(getRoleErrors({ ...complete, resume_path: null }, 'mentor')).toEqual({ resume_path: 'Resume is required' });
    expect(getRoleErrors({ ...complete, resume_path: null }, 'volunteer')).toEqual({});
  });

  it('switches the affiliation questions on the student answer', () => {
    expect(Object.keys(getRoleErrors({ ...complete, otu_student: 'yes' }, 'mentor'))).toEqual(['program', 'year_of_study']);
    expect(Object.keys(getRoleErrors({ ...complete, organization: '' }, 'volunteer'))).toEqual(['organization']);
    expect(Object.keys(getRoleErrors({ ...complete, otu_student: '' }, 'volunteer'))).toEqual(['otu_student']);
  });

  it('checks only the fields each role is asked', () => {
    const empty = { ...complete, expertise: [], tasks: [], emergency_name: '', prior_experience: '' as const, judged_before: '' as const };
    expect(Object.keys(getRoleErrors({ ...empty, availability: ['sun_judging'] }, 'judge'))).toEqual(['expertise', 'judged_before']);
    expect(Object.keys(getRoleErrors(empty, 'mentor'))).toEqual(['expertise']);
    expect(Object.keys(getRoleErrors(empty, 'volunteer'))).toEqual(['tasks', 'prior_experience', 'emergency_name']);
  });

  it('uses the hacker link rules', () => {
    expect(Object.keys(getRoleErrors({ ...complete, linkedin_url: 'https://x.com/g', github_url: 'https://github.com/g' }, 'mentor')))
      .toEqual(['linkedin_url']);
    expect(Object.keys(getRoleErrors({ ...complete, availability: ['sun_judging'], linkedin_url: 'https://x.com/g' }, 'judge'))).toEqual(['linkedin_url']);
  });

  it('makes judges confirm they can come in person on Sunday', () => {
    expect(getRoleErrors({ ...complete, availability: [] }, 'judge')).toEqual({
      availability: 'Let us know if you can come in person on Sunday, January 31',
    });
    expect(getRoleErrors({ ...complete, availability: ['no_sunday'] }, 'judge')).toEqual({
      availability: 'Judging happens in person on Sunday, January 31, so you need to be able to come',
    });
    // The other roles' blocks don't count for a judge.
    expect(Object.keys(getRoleErrors({ ...complete, availability: ['sun_morning'] }, 'judge'))).toEqual(['availability']);
  });
});
