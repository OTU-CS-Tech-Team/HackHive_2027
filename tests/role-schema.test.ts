import { describe, expect, it } from 'vitest';
import {
  roleApplicationSchema,
  roleIndemnificationDetails,
} from '@/lib/application/role-schema';

const consents = {
  consent_coc: true,
  consent_privacy: true,
  consent_indemnification: true,
  consent_esignature: true,
  consent_mlh_coc: true,
  consent_mlh_share: true,
};

const mentor = {
  role: 'mentor',
  first_name: 'Grace',
  last_name: 'Hopper',
  phone: '4165550100',
  otu_student: false,
  organization: 'Navy',
  job_title: 'Rear Admiral',
  expertise: ['web', 'data'],
  resume_path: 'user/mentor-resume-1.pdf',
  availability: ['sat_morning'],
  tshirt_size: 'M',
  ...consents,
};

const judge = {
  role: 'judge',
  first_name: 'Margaret',
  last_name: 'Hamilton',
  phone: '4165550100',
  otu_student: false,
  organization: 'MIT',
  job_title: 'Director',
  expertise: ['ai_ml'],
  linkedin_url: 'https://linkedin.com/in/margaret',
  judged_before: true,
  resume_path: 'user/judge-resume-1.pdf',
  sunday_available: true,
  tshirt_size: 'L',
  ...consents,
};

const volunteer = {
  role: 'volunteer',
  first_name: 'Ada',
  last_name: 'Lovelace',
  phone: '4165550100',
  otu_student: true,
  program: 'Computer Science',
  year_of_study: '2',
  tasks: ['check_in'],
  prior_experience: false,
  emergency_name: 'Charles Babbage',
  emergency_phone: '4165550111',
  availability: ['fri_evening', 'sun_morning'],
  tshirt_size: 'S',
  ...consents,
};

const errorPaths = (input: unknown) => {
  const result = roleApplicationSchema.safeParse(input);
  return result.success ? [] : result.error.issues.map((i) => i.path.join('.'));
};

describe('roleApplicationSchema', () => {
  it('requires a resume from mentors and judges only', () => {
    expect(errorPaths({ ...mentor, resume_path: null })).toEqual(['resume_path']);
    expect(errorPaths({ ...mentor, resume_path: '' })).toEqual(['resume_path']);
    expect(errorPaths({ ...judge, resume_path: null })).toEqual(['resume_path']);
    expect(errorPaths({ ...judge, resume_path: '' })).toEqual(['resume_path']);
    expect(roleApplicationSchema.safeParse({ ...volunteer, resume_path: null }).success).toBe(true);
    expect(roleApplicationSchema.safeParse({ ...volunteer, resume_path: 'user/volunteer-resume-1.pdf' }).success).toBe(true);
  });

  it('accepts a complete judge, mentor and volunteer', () => {
    expect(roleApplicationSchema.safeParse(judge).success).toBe(true);
    expect(roleApplicationSchema.safeParse(mentor).success).toBe(true);
    expect(roleApplicationSchema.safeParse(volunteer).success).toBe(true);
  });

  it('rejects an unknown role', () => {
    expect(roleApplicationSchema.safeParse({ ...mentor, role: 'hacker' }).success).toBe(false);
  });

  it('asks Ontario Tech students for program and year', () => {
    const paths = errorPaths({ ...volunteer, program: '', year_of_study: '' });
    expect(paths).toEqual(expect.arrayContaining(['program', 'year_of_study']));
    expect(paths).not.toContain('organization');
  });

  it('asks everyone else for an organization', () => {
    expect(errorPaths({ ...mentor, organization: '  ' })).toContain('organization');
    expect(errorPaths({ ...volunteer, otu_student: false, organization: '' })).toContain('organization');
    expect(errorPaths({ ...volunteer, otu_student: false, organization: 'Durham College' })).toEqual([]);
  });

  it('requires the student question to be answered', () => {
    expect(errorPaths({ ...mentor, otu_student: null })).toContain('otu_student');
  });

  it('requires at least one expertise, task and availability block', () => {
    expect(errorPaths({ ...mentor, expertise: [] })).toContain('expertise');
    expect(errorPaths({ ...volunteer, tasks: [] })).toContain('tasks');
    expect(errorPaths({ ...mentor, availability: [] })).toContain('availability');
  });

  it('refuses options that are not on the list', () => {
    expect(errorPaths({ ...mentor, expertise: ['basket weaving'] })).toEqual(['expertise.0']);
    expect(errorPaths({ ...volunteer, availability: ['monday'] })).toEqual(['availability.0']);
  });

  it('dedupes repeated picks', () => {
    const result = roleApplicationSchema.parse({ ...mentor, expertise: ['web', 'web'] });
    expect(result.role === 'mentor' && result.expertise).toEqual(['web']);
  });

  it('reuses the hacker link rules for mentors', () => {
    expect(errorPaths({ ...mentor, linkedin_url: 'https://example.com/me' })).toEqual(['linkedin_url']);
    expect(errorPaths({ ...mentor, github_url: 'https://gitlab.com/me' })).toEqual(['github_url']);
    expect(errorPaths({ ...mentor, linkedin_url: 'https://www.linkedin.com/in/grace', github_url: '' })).toEqual([]);
  });

  it('asks judges for expertise, an organization and whether they have judged before', () => {
    expect(errorPaths({ ...judge, expertise: [] })).toEqual(['expertise']);
    expect(errorPaths({ ...judge, organization: '' })).toEqual(['organization']);
    expect(errorPaths({ ...judge, judged_before: undefined })).toEqual(['judged_before']);
    expect(errorPaths({ ...judge, judged_before: false })).toEqual([]);
    expect(errorPaths({ ...judge, linkedin_url: 'https://example.com/me' })).toEqual(['linkedin_url']);
  });

  it('asks judges yes or no about Sunday instead of availability blocks, and accepts No', () => {
    expect(errorPaths({ ...judge, sunday_available: undefined })).toEqual(['sunday_available']);
    expect(errorPaths({ ...judge, sunday_available: false })).toEqual([]);
    const parsed = roleApplicationSchema.parse({ ...judge, availability: ['sat_morning'] });
    expect(parsed).not.toHaveProperty('availability');
    expect(roleApplicationSchema.parse({ ...mentor, sunday_available: true })).not.toHaveProperty('sunday_available');
  });

  it('keeps the judged-before answer for judges only', () => {
    const parsed = roleApplicationSchema.parse({ ...judge, judged_before: false });
    expect(parsed.role === 'judge' && parsed.judged_before).toBe(false);
    expect(roleApplicationSchema.parse({ ...mentor, judged_before: true })).not.toHaveProperty('judged_before');
  });

  it('requires a volunteer emergency contact and the prior-experience answer', () => {
    expect(errorPaths({ ...volunteer, emergency_name: ' ', emergency_phone: '' }))
      .toEqual(expect.arrayContaining(['emergency_name', 'emergency_phone']));
    expect(errorPaths({ ...volunteer, prior_experience: undefined })).toContain('prior_experience');
  });

  it('requires the same consents as hackers, minus resume sharing', () => {
    const paths = errorPaths({ ...mentor, consent_indemnification: false, consent_mlh_share: false });
    expect(paths).toEqual(expect.arrayContaining(['consent_indemnification', 'consent_mlh_share']));
    expect(errorPaths({ ...mentor, consent_mlh_emails: false })).toEqual([]);
  });

  it('rejects names with invalid characters', () => {
    expect(errorPaths({ ...mentor, first_name: '<script>' })).toEqual(['first_name']);
  });
});

describe('roleIndemnificationDetails', () => {
  it('treats only current Ontario Tech students as internal', () => {
    expect(roleIndemnificationDetails({ role: 'volunteer', otu_student: true, organization: 'ignored' }))
      .toEqual({ professionalRole: 'Volunteer', internal: true, affiliation: 'Ontario Tech University' });
    expect(roleIndemnificationDetails({ role: 'mentor', otu_student: false, organization: 'Ontario Tech University', job_title: 'Professor' }))
      .toEqual({ professionalRole: 'Mentor', internal: false, affiliation: 'Professor, Ontario Tech University' });
  });

  it('names judges and puts their job title in front of their organization', () => {
    expect(roleIndemnificationDetails({ role: 'judge', otu_student: false, organization: 'MIT', job_title: 'Director' }))
      .toEqual({ professionalRole: 'Judge', internal: false, affiliation: 'Director, MIT' });
    expect(roleIndemnificationDetails({ role: 'judge', otu_student: true, organization: 'MIT', job_title: 'Director' }))
      .toEqual({ professionalRole: 'Judge', internal: true, affiliation: 'Ontario Tech University' });
  });

  it('leaves job titles off volunteer affiliations', () => {
    expect(roleIndemnificationDetails({ role: 'volunteer', otu_student: false, organization: 'Durham College', job_title: 'x' }).affiliation)
      .toBe('Durham College');
  });
});
