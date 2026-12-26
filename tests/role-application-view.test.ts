import { describe, expect, it, vi } from 'vitest';

// ApplicationView pulls in the RSVP server action (and with it the server-only Supabase client).
vi.mock('server-only', () => ({}));

import { roleAffiliation } from '@/components/RoleApplicationView';
import { expertiseLabel, taskLabel } from '@/lib/application/role-schema';

describe('roleAffiliation', () => {
  it('shows Ontario Tech students with their program', () => {
    expect(roleAffiliation({ otu_student: true, program: 'Computer Science', organization: null, job_title: null })).toBe(
      'Ontario Tech student · Computer Science',
    );
  });

  it('shows external people by job title and organization', () => {
    expect(roleAffiliation({ otu_student: false, program: null, organization: 'Shopify', job_title: 'Engineer' })).toBe('Engineer, Shopify');
    expect(roleAffiliation({ otu_student: false, program: null, organization: 'Durham College', job_title: null })).toBe('Durham College');
  });
});

describe('option labels', () => {
  it('labels saved values and keeps unknown ones as stored', () => {
    expect(expertiseLabel('ai_ml')).toBe('AI/ML');
    expect(taskLabel('check_in')).toBe('Check-in desk');
    expect(taskLabel('retired_option')).toBe('retired_option');
  });
});
