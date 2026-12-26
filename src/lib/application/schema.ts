import { z } from 'zod';
import { LEVEL_OF_STUDY_VALUES, asksGradDate, isUndergradLevel } from './level-of-study';

const MAX_WORDS_Q1_Q2 = 200;
const RECOMMENDED_WORDS_Q1_Q2 = 150;
const MAX_CHARS_Q1_Q2 = 2000;
const MAX_CHARS_Q3 = 2000;

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export function normalizeUnicode(val: string): string {
  return val.trim().normalize('NFC');
}

// Phones type a curly apostrophe (O’Brien); store it as a straight one.
export function normalizeName(val: string): string {
  return normalizeUnicode(val).replace(/[‘’]/g, "'");
}

// Letters, accents, apostrophes (straight or curly), hyphens, periods ("Jr.") and
// spaces, with at least one letter, so "." or "-" alone isn't a name.
const unicodeNameRegex = /^(?=.*\p{L})[\p{L}\p{M}'‘’.\- ]+$/u;

const urlSchemaForDraft = z.preprocess(
  (val) => (val === null || val === '' || (typeof val === 'string' && val.trim() === '') ? null : val),
  z.string().max(500).url().optional().nullable()
);

const urlSchemaForSubmit = z.preprocess(
  (val) => (val === null || val === '' ? undefined : val),
  z.string().max(500).url().optional()
);

const linkedinUrlSchemaForDraft = z.preprocess(
  (val) => (val === null || val === '' || (typeof val === 'string' && val.trim() === '') ? null : val),
  z.string()
    .max(500)
    .refine(
      (val) => !val || val.startsWith('https://linkedin.com/') || val.startsWith('https://www.linkedin.com/'),
      { message: 'Must start with https://linkedin.com/ or https://www.linkedin.com/' }
    )
    .optional()
    .nullable()
);

export const linkedinUrlSchemaForSubmit = z.preprocess(
  (val) => (val === null || val === '' ? undefined : val),
  z.string()
    .max(500)
    .refine(
      (val) => !val || val.startsWith('https://linkedin.com/') || val.startsWith('https://www.linkedin.com/'),
      { message: 'Must start with https://linkedin.com/ or https://www.linkedin.com/' }
    )
    .optional()
);

const githubUrlSchemaForDraft = z.preprocess(
  (val) => (val === null || val === '' || (typeof val === 'string' && val.trim() === '') ? null : val),
  z.string()
    .max(500)
    .refine(
      (val) => !val || val.startsWith('https://github.com/'),
      { message: 'Must start with https://github.com/' }
    )
    .optional()
    .nullable()
);

export const githubUrlSchemaForSubmit = z.preprocess(
  (val) => (val === null || val === '' ? undefined : val),
  z.string()
    .max(500)
    .refine(
      (val) => !val || val.startsWith('https://github.com/'),
      { message: 'Must start with https://github.com/' }
    )
    .optional()
);

// Extra profile links. Blank boxes and repeats are dropped, and only http(s)
// links are allowed because reviewers open them.
const otherLinksSchema = z.preprocess(
  (val) => (Array.isArray(val) ? [...new Set(val.map((v) => (typeof v === 'string' ? v.trim() : v)).filter((v) => v !== ''))] : val),
  z
    .array(
      z
        .string()
        .max(500, 'Maximum 500 characters')
        .refine((val) => /^https?:\/\//i.test(val) && URL.canParse(val), {
          message: 'Each link must be a full URL starting with https://',
        })
    )
    .max(3, 'Maximum 3 extra links')
    .optional()
);

const teammateEmailsSchema = z
  .array(z.string().email())
  .max(3, 'Maximum 3 teammate emails allowed')
  .optional();

const questionSchema = (maxWords: number, maxChars: number) =>
  z
    .string()
    .max(maxChars, `Maximum ${maxChars} characters`)
    .refine(
      (val) => !val || countWords(val) <= maxWords,
      { message: `Maximum ${maxWords} words allowed (recommended: ${RECOMMENDED_WORDS_Q1_Q2})` }
    )
    .transform(normalizeUnicode)
    .optional()
    .or(z.literal(''));

const nameFieldSchema = z
  .string()
  .max(100)
  .refine(
    (val) => !val || unicodeNameRegex.test(val),
    { message: 'Name contains invalid characters' }
  )
  .transform(normalizeName)
  .optional()
  .or(z.literal(''));

const emptyToNull = <T,>(schema: z.ZodType<T>) =>
  z.preprocess((val) => (val === '' ? null : val), schema.optional().nullable());

const optionalStringForDraft = (maxLength: number, transform?: (val: string) => string) =>
  z.preprocess(
    (val) => (val === null || val === undefined || (typeof val === 'string' && val.trim() === '') ? null : val),
    transform
      ? z.string().max(maxLength).transform(transform).optional().nullable()
      : z.string().max(maxLength).optional().nullable()
  );

export const optionalStringForSubmit = (maxLength: number, transform?: (val: string) => string) =>
  z.preprocess(
    (val) => (val === null || val === undefined || (typeof val === 'string' && val.trim() === '') ? undefined : val),
    transform
      ? z.string().max(maxLength).transform(transform).optional()
      : z.string().max(maxLength).optional()
  );

const gradDateSchema = z.preprocess(
  (val) => {
    if (val === '' || val === null || val === undefined) return null;
    return val;
  },
  z.coerce.date().optional().nullable()
);

const levelOfStudyForDraft = z.preprocess(
  (val) => (val === '' ? null : val),
  z.enum(LEVEL_OF_STUDY_VALUES).optional().nullable()
);

const teamStatusSchema = z.preprocess(
  (val) => (val === '' ? null : val),
  z.enum(['solo', 'has_team', 'looking']).optional().nullable()
);

export const applicationDraftSchema = z.object({
  first_name: nameFieldSchema,
  last_name: nameFieldSchema,
  preferred_name: optionalStringForDraft(100, normalizeName),
  phone: optionalStringForDraft(30),
  age: emptyToNull(z.coerce.number().int().min(13).max(100)),
  pronouns: optionalStringForDraft(50),
  city: optionalStringForDraft(100, normalizeUnicode),
  country: optionalStringForDraft(100, normalizeUnicode),
  
  university: optionalStringForDraft(200, normalizeUnicode),
  program: optionalStringForDraft(200, normalizeUnicode),
  level_of_study: levelOfStudyForDraft,
  year_of_study: optionalStringForDraft(50),
  grad_date: gradDateSchema,
  hackathons_count: emptyToNull(z.coerce.number().int().min(0)),
  
  linkedin_url: linkedinUrlSchemaForDraft,
  github_url: githubUrlSchemaForDraft,
  portfolio_url: urlSchemaForDraft,
  other_links: otherLinksSchema,
  resume_path: z.string().max(500).optional().nullable().or(z.literal('')),
  
  q_proud: questionSchema(MAX_WORDS_Q1_Q2, MAX_CHARS_Q1_Q2),
  q_hack: questionSchema(MAX_WORDS_Q1_Q2, MAX_CHARS_Q1_Q2),
  q_anything_else: optionalStringForDraft(MAX_CHARS_Q3, normalizeUnicode),
  
  team_status: teamStatusSchema,
  teammate_emails: teammateEmailsSchema,
  
  dietary: optionalStringForDraft(500),
  accessibility: optionalStringForDraft(1000),
  tshirt_size: optionalStringForDraft(20),
  needs_travel_help: z.boolean().optional().nullable(),
  
  gender: optionalStringForDraft(50),
  ethnicity: optionalStringForDraft(100),
  
  guardian_name: optionalStringForDraft(200, normalizeUnicode),
  guardian_phone: optionalStringForDraft(30),
  guardian_relationship: optionalStringForDraft(100, normalizeUnicode),
  
  consent_coc: z.boolean().optional().nullable(),
  consent_privacy: z.boolean().optional().nullable(),
  consent_indemnification: z.boolean().optional().nullable(),
  consent_esignature: z.boolean().optional().nullable(),
  consent_photo: z.boolean().optional().nullable(),
  share_resume_with_sponsors: z.boolean().optional().nullable(),
  consent_mlh_coc: z.boolean().optional().nullable(),
  consent_mlh_share: z.boolean().optional().nullable(),
  consent_mlh_emails: z.boolean().optional().nullable(),
});

export type ApplicationDraft = z.infer<typeof applicationDraftSchema>;

// Required text is trimmed before the length check, so whitespace alone is "Required".
export const requiredText = (max: number) => z.string().trim().min(1, 'Required').max(max);

export const requiredName = requiredText(100)
  .refine(
    (val) => unicodeNameRegex.test(val),
    { message: 'Name contains invalid characters' }
  )
  .transform(normalizeName);

const requiredQuestion = (maxWords: number, maxChars: number) =>
  z
    .string()
    .trim()
    .min(1, 'Required')
    .max(maxChars, `Maximum ${maxChars} characters`)
    .refine(
      (val) => countWords(val) <= maxWords,
      { message: `Maximum ${maxWords} words allowed (recommended: ${RECOMMENDED_WORDS_Q1_Q2})` }
    )
    .transform(normalizeUnicode);

export const applicationSubmitSchema = z
  .object({
    first_name: requiredName,
    last_name: requiredName,
    preferred_name: optionalStringForSubmit(100, normalizeName),
    phone: requiredText(30),
    age: z.coerce.number().int().min(13, 'Must be at least 13').max(100, 'Must be at most 100'),
    pronouns: optionalStringForSubmit(50),
    city: requiredText(100).transform(normalizeUnicode),
    country: requiredText(100).transform(normalizeUnicode),

    university: requiredText(200).transform(normalizeUnicode),
    program: requiredText(200).transform(normalizeUnicode),
    level_of_study: z.enum(LEVEL_OF_STUDY_VALUES, { error: 'Please select your level of study' }),
    // Required for the undergraduate levels only (see superRefine); dropped for the rest.
    year_of_study: optionalStringForSubmit(50),
    grad_date: z.coerce.date().optional().nullable(),
    hackathons_count: z.coerce.number().int().min(0).optional().nullable(),

    linkedin_url: linkedinUrlSchemaForSubmit,
    github_url: githubUrlSchemaForSubmit,
    portfolio_url: urlSchemaForSubmit,
    other_links: otherLinksSchema,
    resume_path: z.string().min(1, 'Resume is required').max(500),

    q_proud: requiredQuestion(MAX_WORDS_Q1_Q2, MAX_CHARS_Q1_Q2),
    q_hack: requiredQuestion(MAX_WORDS_Q1_Q2, MAX_CHARS_Q1_Q2),
    q_anything_else: optionalStringForSubmit(MAX_CHARS_Q3, normalizeUnicode),

    team_status: z.enum(['solo', 'has_team', 'looking'], {
      error: 'Please select your team status',
    }),
    teammate_emails: z
      .array(z.string().email('Invalid email'))
      .max(3, 'Maximum 3 teammate emails allowed')
      .optional(),

    dietary: optionalStringForSubmit(500),
    accessibility: optionalStringForSubmit(1000),
    tshirt_size: requiredText(20),
    needs_travel_help: z.boolean().optional().nullable(),

    // Required, but "prefer-not-to-say" is always an option.
    gender: requiredText(50),
    ethnicity: requiredText(100),

    guardian_name: optionalStringForSubmit(200, normalizeUnicode),
    guardian_phone: optionalStringForSubmit(30),
    guardian_relationship: optionalStringForSubmit(100, normalizeUnicode),

    consent_coc: z.literal(true, {
      error: 'You must agree to the Code of Conduct',
    }),
    consent_privacy: z.literal(true, {
      error: 'You must agree to the Privacy Policy',
    }),
    consent_indemnification: z.literal(true, {
      error: 'You must accept the indemnification form',
    }),
    consent_esignature: z.literal(true, {
      error: 'You must agree that electronic signatures are legally binding',
    }),
    consent_photo: z.boolean().optional().nullable(),
    share_resume_with_sponsors: z.boolean().optional().nullable(),
    // MLH requires the first two on member events; the email one is the hacker's choice.
    consent_mlh_coc: z.literal(true, {
      error: 'You must agree to the MLH Code of Conduct',
    }),
    consent_mlh_share: z.literal(true, {
      error: 'You must agree to share your information with MLH and to its terms',
    }),
    consent_mlh_emails: z.boolean().optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (isUndergradLevel(data.level_of_study) && !data.year_of_study?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Year of study is required',
        path: ['year_of_study'],
      });
    }

    if (data.age < 18) {
      if (!data.guardian_name || data.guardian_name.trim() === '') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Guardian name is required for applicants under 18',
          path: ['guardian_name'],
        });
      }
      if (!data.guardian_phone || data.guardian_phone.trim() === '') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Guardian phone is required for applicants under 18',
          path: ['guardian_phone'],
        });
      }
      if (!data.guardian_relationship || data.guardian_relationship.trim() === '') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Guardian relationship is required for applicants under 18',
          path: ['guardian_relationship'],
        });
      }
    }

    if (data.resume_path) {
      const parts = data.resume_path.split('/');
      if (parts.length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Invalid resume path format',
          path: ['resume_path'],
        });
      }
    }
  })
  // Year of study is only asked for undergraduate levels, and expected graduation
  // isn't asked of people who aren't students; never save either otherwise.
  .transform((data) => ({
    ...data,
    year_of_study: isUndergradLevel(data.level_of_study) ? data.year_of_study : undefined,
    grad_date: asksGradDate(data.level_of_study) ? data.grad_date : undefined,
  }));

export const indemnificationPreviewSchema = z.object({
  first_name: z.string().max(100),
  last_name: z.string().max(100),
  preferred_name: z.string().max(100),
  university: z.string().max(200),
  linkedin_url: z.string().max(500),
  github_url: z.string().max(500),
  portfolio_url: z.string().max(500),
});

export const ERROR_CODES = [
  'validation',
  'rate_limited',
  'turnstile',
  'too_fast',
  'locked',
  'already_submitted',
  'not_verified',
  'server',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export type SaveDraftResult =
  // fieldErrors here: those fields were invalid and skipped; the rest were saved.
  | { ok: true; savedAt: string; fieldErrors?: Record<string, string[]> }
  | { ok: false; code: ErrorCode; error: string; fieldErrors?: Record<string, string[]> };

export type GetResumeUploadUrlResult =
  | { ok: true; path: string; signedUrl: string; token: string }
  | { ok: false; code: ErrorCode; error: string };

export type SubmitApplicationResult =
  | { ok: true; applicationId: string; submittedAt: string }
  | { ok: false; code: ErrorCode; error: string; fieldErrors?: Record<string, string[]> };

export type PreviewIndemnificationResult =
  | { ok: true; pdfBase64: string }
  | { ok: false; code: ErrorCode; error: string };

export type Rsvp = 'confirmed' | 'declined';

export type Application = {
  id: string;
  user_id: string;
  email: string;
  status: 'draft' | 'submitted';
  decision: 'accepted' | 'waitlisted' | 'rejected' | null; // null = applied, no decision yet
  /** Accepted hackers only: null = not answered yet. Set through rsvp_application(). */
  rsvp: Rsvp | null;
  rsvp_at: string | null;
  /** 7 days from when they were accepted. Nothing happens on its own when it passes. */
  rsvp_deadline: string | null;
  submitted_at: string | null;
  created_at: string;
  updated_at: string;
  first_name: string | null;
  last_name: string | null;
  preferred_name: string | null;
  phone: string | null;
  age: number | null;
  pronouns: string | null;
  city: string | null;
  country: string | null;
  university: string | null;
  program: string | null;
  /** A LEVEL_OF_STUDY_OPTIONS value; null on applications from before it was asked. */
  level_of_study: string | null;
  year_of_study: string | null;
  grad_date: string | null;
  hackathons_count: number | null;
  linkedin_url: string | null;
  github_url: string | null;
  portfolio_url: string | null;
  other_links: string[] | null;
  resume_path: string | null;
  q_proud: string | null;
  q_hack: string | null;
  q_anything_else: string | null;
  team_status: 'solo' | 'has_team' | 'looking' | null;
  teammate_emails: string[] | null;
  dietary: string | null;
  accessibility: string | null;
  tshirt_size: string | null;
  needs_travel_help: boolean | null;
  gender: string | null;
  ethnicity: string | null;
  guardian_name: string | null;
  guardian_phone: string | null;
  guardian_relationship: string | null;
  consent_coc: boolean | null;
  consent_privacy: boolean | null;
  consent_indemnification: boolean | null;
  indemnification_path: string | null;
  consent_esignature: boolean | null;
  consent_photo: boolean | null;
  share_resume_with_sponsors: boolean | null;
  consent_mlh_coc: boolean | null;
  consent_mlh_share: boolean | null;
  consent_mlh_emails: boolean | null;
};

export type GetMyApplicationResult =
  | { ok: true; application: Application }
  | { ok: true; application: null }
  | { ok: false; code: ErrorCode; error: string };
