import { z } from 'zod';
import {
  githubUrlSchemaForSubmit,
  linkedinUrlSchemaForSubmit,
  normalizeName,
  normalizeUnicode,
  optionalStringForSubmit,
  requiredName,
  requiredText,
} from './schema';
import { YEAR_OF_STUDY_OPTIONS } from './level-of-study';

// Judge, mentor and volunteer applications. Shared by the form (options, labels)
// and the submit action (validation), so both always agree on what's allowed.

// In the order the homepage offers them.
export const APPLICATION_ROLES = ['judge', 'mentor', 'volunteer'] as const;
export type ApplicationRole = (typeof APPLICATION_ROLES)[number];

export const ROLE_LABELS: Record<
  ApplicationRole,
  { title: string; noun: string; professionalRole: 'Judge' | 'Mentor' | 'Volunteer' }
> = {
  judge: { title: 'Apply as a Judge', noun: 'judge', professionalRole: 'Judge' },
  mentor: { title: 'Apply as a Mentor', noun: 'mentor', professionalRole: 'Mentor' },
  volunteer: { title: 'Apply as a Volunteer', noun: 'volunteer', professionalRole: 'Volunteer' },
};

/** Each role's applicant list in the admin. */
export const ROLE_ADMIN_PATHS: Record<ApplicationRole, string> = {
  judge: '/admin/judges',
  mentor: '/admin/mentors',
  volunteer: '/admin/volunteers',
};

export function isApplicationRole(value: unknown): value is ApplicationRole {
  return typeof value === 'string' && (APPLICATION_ROLES as readonly string[]).includes(value);
}

/**
 * Judges and mentors are asked the same professional questions: where they work
 * and their job title, their expertise, LinkedIn and GitHub, and a resume
 * (required). Volunteers get tasks and an emergency contact instead.
 */
export const isProfessionalRole = (role: ApplicationRole): role is 'judge' | 'mentor' =>
  role === 'judge' || role === 'mentor';

export const EXPERTISE_OPTIONS = [
  { value: 'web', label: 'Web' },
  { value: 'mobile', label: 'Mobile' },
  { value: 'ai_ml', label: 'AI/ML' },
  { value: 'hardware_iot', label: 'Hardware/IoT' },
  { value: 'ui_ux', label: 'UI/UX design' },
  { value: 'cloud_devops', label: 'Cloud/DevOps' },
  { value: 'cybersecurity', label: 'Cybersecurity' },
  { value: 'data', label: 'Data' },
  { value: 'game_dev', label: 'Game dev' },
  { value: 'pitching_business', label: 'Pitching & business' },
  { value: 'other', label: 'Other' },
] as const;

export const TASK_OPTIONS = [
  { value: 'check_in', label: 'Check-in desk' },
  { value: 'food', label: 'Food & drinks' },
  { value: 'setup_teardown', label: 'Setup & teardown' },
  { value: 'workshops', label: 'Workshops' },
  { value: 'photo_social', label: 'Photo & social media' },
  { value: 'anywhere', label: "Wherever I'm needed" },
] as const;

// HackHive 2027 runs Friday January 29 to Sunday January 31 (the hero's
// EVENT_DATE). Blocks rather than hours: organizers schedule shifts from these.
export const AVAILABILITY_OPTIONS = [
  { value: 'fri_evening', label: 'Friday evening (Jan 29)' },
  { value: 'sat_morning', label: 'Saturday morning (Jan 30)' },
  { value: 'sat_afternoon', label: 'Saturday afternoon (Jan 30)' },
  { value: 'sat_evening', label: 'Saturday evening (Jan 30)' },
  { value: 'sun_morning', label: 'Sunday morning (Jan 31)' },
] as const;

// Judges are only needed for judging on the last day, in person, so they confirm
// that one block instead of picking from the list above. Stored in the same
// availability column, so admins see it like any other block.
export const JUDGE_AVAILABILITY_OPTIONS = [
  { value: 'sun_judging', label: 'Sunday, January 31, in person for judging' },
] as const;

export const JUDGE_AVAILABILITY_MESSAGE =
  'Judging happens in person on Sunday, January 31, so you need to be able to come';

// Ontario Tech students can be in grad school too, so "Graduate" is offered here.
export const ROLE_YEAR_OF_STUDY_OPTIONS = [...YEAR_OF_STUDY_OPTIONS, { value: '6', label: 'Graduate' }] as const;

const values = <T extends readonly { value: string }[]>(options: T) =>
  options.map((o) => o.value) as [T[number]['value'], ...T[number]['value'][]];

// Dedupes so a double-tick can't push a list past its limit.
const pickList = <T extends readonly { value: string }[]>(options: T, message: string) =>
  z.preprocess(
    (val) => (Array.isArray(val) ? [...new Set(val)] : val),
    z.array(z.enum(values(options))).min(1, message).max(options.length),
  );

export const ROLE_FIELD_LIMITS = {
  organization: 200,
  job_title: 200,
  program: 200,
  note: 1000,
  experience_note: 200,
  emergency_name: 200,
  emergency_phone: 30,
} as const;

const yesNo = (message: string) => z.boolean({ error: message });

const commonFields = {
  first_name: requiredName,
  last_name: requiredName,
  preferred_name: optionalStringForSubmit(100, normalizeName),
  phone: requiredText(30),
  pronouns: optionalStringForSubmit(50),

  otu_student: yesNo('Let us know if you are a current Ontario Tech student'),
  program: optionalStringForSubmit(ROLE_FIELD_LIMITS.program, normalizeUnicode),
  year_of_study: optionalStringForSubmit(50),
  organization: optionalStringForSubmit(ROLE_FIELD_LIMITS.organization, normalizeUnicode),

  availability: pickList(AVAILABILITY_OPTIONS, 'Pick at least one time you can be there'),

  tshirt_size: requiredText(20),
  dietary: optionalStringForSubmit(500),
  accessibility: optionalStringForSubmit(1000),

  consent_coc: z.literal(true, { error: 'You must agree to the Code of Conduct' }),
  consent_privacy: z.literal(true, { error: 'You must agree to the Privacy Policy' }),
  consent_indemnification: z.literal(true, { error: 'You must accept the indemnification form' }),
  consent_esignature: z.literal(true, {
    error: 'You must agree that electronic signatures are legally binding',
  }),
  consent_mlh_coc: z.literal(true, { error: 'You must agree to the MLH Code of Conduct' }),
  consent_mlh_share: z.literal(true, {
    error: 'You must agree to share your information with MLH and to its terms',
  }),
  consent_mlh_emails: z.boolean().optional().nullable(),
};

type CommonData = {
  otu_student: boolean;
  program?: string;
  year_of_study?: string;
  organization?: string;
};

// Ontario Tech students tell us their program and year; everyone else where they're from.
function requireAffiliation(data: CommonData, ctx: z.RefinementCtx, organizationMessage: string) {
  if (data.otu_student) {
    if (!data.program) ctx.addIssue({ code: 'custom', message: 'Program is required', path: ['program'] });
    if (!ROLE_YEAR_OF_STUDY_OPTIONS.some((o) => o.value === data.year_of_study)) {
      ctx.addIssue({ code: 'custom', message: 'Year of study is required', path: ['year_of_study'] });
    }
  } else if (!data.organization) {
    ctx.addIssue({ code: 'custom', message: organizationMessage, path: ['organization'] });
  }
}

// What judges and mentors share (see isProfessionalRole); each adds its own expertise wording.
const professionalFields = {
  job_title: optionalStringForSubmit(ROLE_FIELD_LIMITS.job_title, normalizeUnicode),
  linkedin_url: linkedinUrlSchemaForSubmit,
  github_url: githubUrlSchemaForSubmit,
  note: optionalStringForSubmit(ROLE_FIELD_LIMITS.note, normalizeUnicode),
  resume_path: z.string({ error: 'Resume is required' }).min(1, 'Resume is required').max(500),
};

export const mentorApplicationSchema = z
  .object({
    role: z.literal('mentor'),
    ...commonFields,
    ...professionalFields,
    expertise: pickList(EXPERTISE_OPTIONS, 'Pick at least one area you can help with'),
  })
  .superRefine((data, ctx) => requireAffiliation(data, ctx, 'Organization is required'));

export const judgeApplicationSchema = z
  .object({
    role: z.literal('judge'),
    ...commonFields,
    ...professionalFields,
    expertise: pickList(EXPERTISE_OPTIONS, 'Pick at least one area you can judge'),
    availability: pickList(JUDGE_AVAILABILITY_OPTIONS, JUDGE_AVAILABILITY_MESSAGE),
    judged_before: yesNo('Let us know if you have judged a hackathon before'),
  })
  .superRefine((data, ctx) => requireAffiliation(data, ctx, 'Organization is required'));

export const volunteerApplicationSchema = z
  .object({
    role: z.literal('volunteer'),
    ...commonFields,
    tasks: pickList(TASK_OPTIONS, 'Pick at least one way you would like to help'),
    prior_experience: yesNo('Let us know if you have volunteered at an event before'),
    note: optionalStringForSubmit(ROLE_FIELD_LIMITS.experience_note, normalizeUnicode),
    emergency_name: requiredText(ROLE_FIELD_LIMITS.emergency_name).transform(normalizeUnicode),
    emergency_phone: requiredText(ROLE_FIELD_LIMITS.emergency_phone),
    resume_path: optionalStringForSubmit(500),
  })
  .superRefine((data, ctx) => requireAffiliation(data, ctx, 'School or organization is required'));

export const roleApplicationSchema = z.discriminatedUnion('role', [
  judgeApplicationSchema,
  mentorApplicationSchema,
  volunteerApplicationSchema,
]);

export type JudgeApplication = z.infer<typeof judgeApplicationSchema>;
export type MentorApplication = z.infer<typeof mentorApplicationSchema>;
export type VolunteerApplication = z.infer<typeof volunteerApplicationSchema>;
export type RoleApplication = z.infer<typeof roleApplicationSchema>;

export const roleIndemnificationPreviewSchema = z.object({
  role: z.enum(APPLICATION_ROLES),
  first_name: z.string().max(100),
  last_name: z.string().max(100),
  preferred_name: z.string().max(100),
  otu_student: z.boolean().nullable(),
  organization: z.string().max(ROLE_FIELD_LIMITS.organization),
  job_title: z.string().max(ROLE_FIELD_LIMITS.job_title),
  linkedin_url: z.string().max(500),
  github_url: z.string().max(500),
});

export type RoleIndemnificationPreview = z.infer<typeof roleIndemnificationPreviewSchema>;

export const ONTARIO_TECH = 'Ontario Tech University';

/**
 * What the indemnification form says about a judge, mentor or volunteer. Only
 * current Ontario Tech students sign as internal; alumni, staff and faculty
 * answer "No" to the student question and sign as external guests. Judges and
 * mentors put their job title in front of their organization; volunteers aren't
 * asked for one.
 */
export function roleIndemnificationDetails(fields: {
  role: ApplicationRole;
  otu_student: boolean | null;
  organization?: string | null;
  job_title?: string | null;
}) {
  const internal = fields.otu_student === true;
  const organization = fields.organization?.trim() ?? '';
  const jobTitle = isProfessionalRole(fields.role) ? fields.job_title?.trim() ?? '' : '';
  const affiliation = internal
    ? ONTARIO_TECH
    : [jobTitle, organization].filter(Boolean).join(', ');
  return { professionalRole: ROLE_LABELS[fields.role].professionalRole, internal, affiliation };
}

export function availabilityLabel(value: string): string {
  return [...AVAILABILITY_OPTIONS, ...JUDGE_AVAILABILITY_OPTIONS].find((o) => o.value === value)?.label ?? value;
}

const labelFrom = (options: readonly { value: string; label: string }[]) => (value: string) =>
  options.find((o) => o.value === value)?.label ?? value;

export const expertiseLabel = labelFrom(EXPERTISE_OPTIONS);
export const taskLabel = labelFrom(TASK_OPTIONS);

/** A saved row of public.role_applications. Rows exist only once submitted. */
export type RoleApplicationRow = {
  id: string;
  user_id: string;
  email: string;
  role: ApplicationRole;
  submitted_at: string;
  first_name: string;
  last_name: string;
  preferred_name: string | null;
  phone: string;
  pronouns: string | null;
  otu_student: boolean;
  organization: string | null;
  job_title: string | null;
  program: string | null;
  year_of_study: string | null;
  expertise: string[] | null;
  tasks: string[] | null;
  availability: string[];
  linkedin_url: string | null;
  github_url: string | null;
  note: string | null;
  prior_experience: boolean | null;
  judged_before: boolean | null;
  tshirt_size: string;
  dietary: string | null;
  accessibility: string | null;
  emergency_name: string | null;
  emergency_phone: string | null;
  indemnification_path: string;
  resume_path: string | null;
  decision: 'accepted' | 'waitlisted' | 'rejected' | null;
};

/** Where a role's resume upload goes. Checked on submit, so nobody can point at someone else's file. */
export const roleResumePrefix = (userId: string, role: ApplicationRole) => `${userId}/${role}-resume-`;
