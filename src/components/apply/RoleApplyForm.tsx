"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useRouter } from "next/navigation";
import { FormSection } from "./FormSection";
import { FormField } from "./FormField";
import { TextareaField } from "./TextareaField";
import { SelectField } from "./SelectField";
import { CheckboxField } from "./CheckboxField";
import { CheckboxGroupField } from "./CheckboxGroupField";
import { RadioGroupField } from "./RadioGroupField";
import { ResumeUpload } from "./ResumeUpload";
import { TurnstileWidget, type TurnstileWidgetHandle } from "./TurnstileWidget";
import { ApplyShell, ApplicationsClosed, SubmitError, applySectionId } from "./ApplyShell";
import { CODE_OF_CONDUCT_URL, MlhConsents, TSHIRT_SIZES, openPdfFromBase64 } from "./agreements";
import { linkClass } from "./styles";
import { getRoleResumeUploadUrl, previewRoleIndemnification, submitRoleApplication } from "@/app/actions/roleApplications";
import { ERROR_MESSAGES } from "@/lib/application/api";
import type { ErrorCode } from "@/lib/application/schema";
import { generateSubmissionId } from "@/lib/application/form-utils";
import { FIELD_LIMITS } from "@/lib/constants";
import {
  AVAILABILITY_OPTIONS,
  JUDGE_AVAILABILITY_MESSAGE,
  JUDGE_AVAILABILITY_OPTIONS,
  EXPERTISE_OPTIONS,
  ONTARIO_TECH,
  ROLE_FIELD_LIMITS,
  ROLE_LABELS,
  ROLE_YEAR_OF_STUDY_OPTIONS,
  TASK_OPTIONS,
  isProfessionalRole,
  type ApplicationRole,
} from "@/lib/application/role-schema";

type YesNo = "" | "yes" | "no";

export type RoleFormData = {
  first_name: string;
  last_name: string;
  preferred_name: string;
  phone: string;
  pronouns: string;
  otu_student: YesNo;
  program: string;
  year_of_study: string;
  organization: string;
  job_title: string;
  expertise: string[];
  linkedin_url: string;
  github_url: string;
  note: string;
  resume_path: string | null;
  tasks: string[];
  prior_experience: YesNo;
  judged_before: YesNo;
  emergency_name: string;
  emergency_phone: string;
  availability: string[];
  tshirt_size: string;
  dietary: string;
  accessibility: string;
  consent_coc: boolean;
  consent_privacy: boolean;
  consent_indemnification: boolean;
  consent_esignature: boolean;
  consent_mlh_coc: boolean;
  consent_mlh_share: boolean;
  consent_mlh_emails: boolean;
};

const initialRoleFormData: RoleFormData = {
  first_name: "",
  last_name: "",
  preferred_name: "",
  phone: "",
  pronouns: "",
  otu_student: "",
  program: "",
  year_of_study: "",
  organization: "",
  job_title: "",
  expertise: [],
  linkedin_url: "",
  github_url: "",
  note: "",
  resume_path: null,
  tasks: [],
  prior_experience: "",
  judged_before: "",
  emergency_name: "",
  emergency_phone: "",
  availability: [],
  tshirt_size: "",
  dietary: "",
  accessibility: "",
  consent_coc: false,
  consent_privacy: false,
  consent_indemnification: false,
  consent_esignature: false,
  consent_mlh_coc: false,
  consent_mlh_share: false,
  consent_mlh_emails: false,
};

// Same as the hacker form's "Agree to all", minus resume sharing with sponsors.
const CONSENT_FIELDS = [
  "consent_coc",
  "consent_privacy",
  "consent_indemnification",
  "consent_esignature",
  "consent_mlh_coc",
  "consent_mlh_share",
] as const;

// A judge's "No" to Sunday. Never a stored value: getRoleErrors stops it submitting.
const NO_SUNDAY = "no_sunday";

const YES_NO = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
];

type Step = {
  id: string;
  title: string;
  blurb: string;
  sections: { id: string; title: string }[];
  fields: (keyof RoleFormData)[];
};

function stepsFor(role: ApplicationRole): Step[] {
  const judge = role === "judge";
  const professional = isProfessionalRole(role);
  return [
    {
      id: "about",
      title: "About you",
      blurb: professional
        ? "The basics, and where you're coming from."
        : "The basics, and where you study or work.",
      sections: [
        { id: "basics", title: "The basics" },
        { id: "affiliation", title: "Ontario Tech" },
      ],
      fields: [
        "first_name",
        "last_name",
        "preferred_name",
        "phone",
        "pronouns",
        "otu_student",
        "program",
        "year_of_study",
        "organization",
        "job_title",
      ],
    },
    {
      id: "help",
      title: judge ? "How you'd judge" : "How you'd help",
      blurb: judge
        ? "What you know, whether you've judged before, and when you can be there."
        : professional
          ? "What you know, and when you can be around to share it."
          : "What you'd like to do, and when you can be there.",
      sections: professional
        ? [
            { id: "expertise", title: "Your expertise" },
            { id: "resume", title: "Resume" },
            { id: "availability", title: "Availability" },
            { id: "logistics", title: "At the event" },
          ]
        : [
            { id: "tasks", title: "How you'd like to help" },
            { id: "emergency", title: "Emergency contact" },
            { id: "resume", title: "Resume" },
            { id: "availability", title: "Availability" },
            { id: "logistics", title: "At the event" },
          ],
      fields: professional
        ? [
            "expertise",
            ...(judge ? (["judged_before"] as const) : []),
            "linkedin_url",
            "github_url",
            "note",
            "resume_path",
            "availability",
            "tshirt_size",
            "dietary",
            "accessibility",
          ]
        : [
            "tasks",
            "prior_experience",
            "note",
            "emergency_name",
            "emergency_phone",
            "resume_path",
            "availability",
            "tshirt_size",
            "dietary",
            "accessibility",
          ],
    },
    {
      id: "agreements",
      title: "Agreements",
      blurb: "Check your answers, agree to the policies, and send it in.",
      sections: [
        { id: "review", title: "Your answers" },
        { id: "agreements", title: "Agreements" },
      ],
      fields: [...CONSENT_FIELDS, "consent_mlh_emails"],
    },
  ];
}

const LINKEDIN_PREFIXES = ["https://linkedin.com/", "https://www.linkedin.com/"];

// Mirrors roleApplicationSchema, so most mistakes are caught before the server sees them.
export function getRoleErrors(data: RoleFormData, role: ApplicationRole): Record<string, string> {
  const errors: Record<string, string> = {};
  const professional = isProfessionalRole(role);

  if (!data.first_name.trim()) errors.first_name = "First name is required";
  if (!data.last_name.trim()) errors.last_name = "Last name is required";
  if (!data.phone.trim()) errors.phone = "Phone number is required";
  if (!data.otu_student) errors.otu_student = "Let us know if you are a current Ontario Tech student";
  else if (data.otu_student === "yes") {
    if (!data.program.trim()) errors.program = "Program is required";
    if (!ROLE_YEAR_OF_STUDY_OPTIONS.some((o) => o.value === data.year_of_study))
      errors.year_of_study = "Year of study is required";
  } else if (!data.organization.trim()) {
    errors.organization = professional ? "Organization is required" : "School or organization is required";
  }

  if (professional) {
    if (data.expertise.length === 0)
      errors.expertise = role === "judge" ? "Pick at least one area you can judge" : "Pick at least one area you can help with";
    if (role === "judge" && !data.judged_before)
      errors.judged_before = "Let us know if you have judged a hackathon before";
    if (!data.resume_path) errors.resume_path = "Resume is required";
    const linkedin = data.linkedin_url.trim();
    if (linkedin && !LINKEDIN_PREFIXES.some((p) => linkedin.startsWith(p)))
      errors.linkedin_url = "Must start with https://linkedin.com/ or https://www.linkedin.com/";
    const github = data.github_url.trim();
    if (github && !github.startsWith("https://github.com/"))
      errors.github_url = "Must start with https://github.com/";
  } else {
    if (data.tasks.length === 0) errors.tasks = "Pick at least one way you would like to help";
    if (!data.prior_experience) errors.prior_experience = "Let us know if you have volunteered at an event before";
    if (!data.emergency_name.trim()) errors.emergency_name = "Emergency contact name is required";
    if (!data.emergency_phone.trim()) errors.emergency_phone = "Emergency contact phone is required";
  }

  if (role === "judge") {
    // "No" is kept in the form only, as NO_SUNDAY, so the radio stays ticked; it never submits.
    if (data.availability.includes(NO_SUNDAY)) errors.availability = JUDGE_AVAILABILITY_MESSAGE;
    else if (!data.availability.includes("sun_judging"))
      errors.availability = "Let us know if you can come in person on Sunday, January 31";
  } else if (data.availability.length === 0) errors.availability = "Pick at least one time you can be there";
  if (!data.tshirt_size) errors.tshirt_size = "T-shirt size is required";

  if (!data.consent_coc || !data.consent_privacy)
    errors.consent_coc = "You must agree to the Code of Conduct and Privacy Policy";
  if (!data.consent_indemnification) errors.consent_indemnification = "You must accept the indemnification form";
  if (!data.consent_esignature)
    errors.consent_esignature = "You must agree that electronic signatures are legally binding";
  if (!data.consent_mlh_coc) errors.consent_mlh_coc = "You must agree to the MLH Code of Conduct";
  if (!data.consent_mlh_share)
    errors.consent_mlh_share = "You must agree to share your information with MLH and to its terms";

  return errors;
}

// Server keys are paths like "expertise.0"; each input shows one message.
function firstErrors(fieldErrors: Record<string, string[]>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(fieldErrors).map(([path, messages]) => [path.split(".")[0], messages[0]]),
  );
}

function focusField(name: string) {
  const element = document.querySelector(`[name="${name}"]`);
  if (element instanceof HTMLElement) {
    element.focus();
    element.scrollIntoView({ behavior: "smooth", block: "center" });
  }
}

const labelsFor = (options: readonly { value: string; label: string }[], values: string[]) =>
  values.map((v) => options.find((o) => o.value === v)?.label ?? v).join(", ");

function ReviewList({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="divide-y divide-hive-line">
      {rows
        .filter(([, value]) => value)
        .map(([label, value]) => (
          <div key={label} className="grid gap-1 py-2.5 first:pt-0 last:pb-0 sm:grid-cols-[10rem_1fr] sm:gap-4">
            <dt className="text-[13px] font-semibold text-hive-muted">{label}</dt>
            <dd className="text-sm font-medium break-words text-hive-ink">{value}</dd>
          </div>
        ))}
    </dl>
  );
}

interface RoleApplyFormProps {
  role: ApplicationRole;
  userEmail: string;
  serverNow: number;
  deadlinePassed: boolean;
  deadlineLabel: string;
}

export function RoleApplyForm({ role, userEmail, serverNow, deadlinePassed, deadlineLabel }: RoleApplyFormProps) {
  const router = useRouter();
  const judge = role === "judge";
  const professional = isProfessionalRole(role);
  const labels = ROLE_LABELS[role];
  const steps = stepsFor(role);
  const lastStep = steps.length - 1;

  const formStartedAt = useRef<number>(serverNow);
  // One id per visit, so a retry after a lost response replays instead of duplicating.
  const submissionIdRef = useRef<string>("");
  const turnstileRef = useRef<TurnstileWidgetHandle>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const [formData, setFormData] = useState<RoleFormData>(initialRoleFormData);
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [isLoadingIndemnification, setIsLoadingIndemnification] = useState(false);
  const [indemnificationError, setIndemnificationError] = useState<string | null>(null);

  useEffect(() => {
    submissionIdRef.current ||= generateSubmissionId();
  }, []);

  const updateFields = (patch: Partial<RoleFormData>) => {
    setFormData((prev) => ({ ...prev, ...patch }));
    const changed = Object.keys(patch);
    if (changed.some((field) => errors[field])) {
      setErrors((prev) => {
        const next = { ...prev };
        for (const field of changed) delete next[field];
        return next;
      });
    }
  };

  const updateField = <K extends keyof RoleFormData>(field: K, value: RoleFormData[K]) => {
    updateFields({ [field]: value } as Partial<RoleFormData>);
  };

  const allConsentsChecked = CONSENT_FIELDS.every((field) => formData[field]);
  const setAllConsents = (checked: boolean) => {
    updateFields(Object.fromEntries(CONSENT_FIELDS.map((field) => [field, checked])) as Partial<RoleFormData>);
  };

  // The security check only lives on the last step, so its token goes when they leave.
  const changeStep = (index: number) => {
    if (index !== lastStep) setTurnstileToken(null);
    setStep(index);
  };

  const goToStep = (index: number) => {
    changeStep(index);
    window.scrollTo({ top: 0, behavior: "instant" });
    headingRef.current?.focus({ preventScroll: true });
  };

  const stepOf = (field: string) => steps.findIndex((s) => (s.fields as string[]).includes(field));

  // Opens the step that holds a field, then focuses it.
  const showField = (name: string) => {
    const index = stepOf(name);
    if (index >= 0) flushSync(() => changeStep(index));
    focusField(name);
  };

  const liveErrors = getRoleErrors(formData, role);
  const stepDone = (i: number) => steps[i].fields.every((f) => !liveErrors[f]);

  const viewIndemnification = async () => {
    setIsLoadingIndemnification(true);
    setIndemnificationError(null);
    try {
      const result = await previewRoleIndemnification(role, {
        first_name: formData.first_name,
        last_name: formData.last_name,
        preferred_name: formData.preferred_name,
        otu_student: formData.otu_student ? formData.otu_student === "yes" : null,
        organization: formData.organization,
        job_title: formData.job_title,
        linkedin_url: professional ? formData.linkedin_url : "",
        github_url: professional ? formData.github_url : "",
      });
      if (!result.ok) {
        setIndemnificationError("Couldn't open the form. Please try again.");
        return;
      }
      if (!openPdfFromBase64(result.pdfBase64)) {
        setIndemnificationError("Allow pop-ups to view the form.");
      }
    } catch {
      setIndemnificationError("Couldn't open the form. Please try again.");
    } finally {
      setIsLoadingIndemnification(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    // Read now: currentTarget is gone once this handler awaits.
    const website = String(new FormData(e.currentTarget).get("website") ?? "");

    if (isSubmitting) return;

    if (deadlinePassed) {
      setSubmitError(ERROR_MESSAGES.locked);
      return;
    }

    const newErrors = getRoleErrors(formData, role);
    setErrors(newErrors);
    if (Object.keys(newErrors).length > 0) {
      showField(Object.keys(newErrors)[0]);
      return;
    }

    if (!turnstileToken) {
      setSubmitError("Please complete the security check");
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);

    const student = formData.otu_student === "yes";
    try {
      const result = await submitRoleApplication({
        role,
        fields: {
          first_name: formData.first_name,
          last_name: formData.last_name,
          preferred_name: formData.preferred_name || null,
          phone: formData.phone,
          pronouns: formData.pronouns || null,
          otu_student: student,
          program: student ? formData.program : null,
          year_of_study: student ? formData.year_of_study : null,
          organization: student ? null : formData.organization,
          ...(professional
            ? {
                job_title: student ? null : formData.job_title || null,
                expertise: formData.expertise,
                linkedin_url: formData.linkedin_url || null,
                github_url: formData.github_url || null,
                ...(judge && { judged_before: formData.judged_before === "yes" }),
              }
            : {
                tasks: formData.tasks,
                prior_experience: formData.prior_experience === "yes",
                emergency_name: formData.emergency_name,
                emergency_phone: formData.emergency_phone,
              }),
          // The volunteer note only shows after "Yes", so a hidden one isn't sent.
          note: (professional || formData.prior_experience === "yes" ? formData.note : "") || null,
          resume_path: formData.resume_path,
          availability: formData.availability,
          tshirt_size: formData.tshirt_size,
          dietary: formData.dietary || null,
          accessibility: formData.accessibility || null,
          consent_coc: formData.consent_coc,
          consent_privacy: formData.consent_privacy,
          consent_indemnification: formData.consent_indemnification,
          consent_esignature: formData.consent_esignature,
          consent_mlh_coc: formData.consent_mlh_coc,
          consent_mlh_share: formData.consent_mlh_share,
          consent_mlh_emails: formData.consent_mlh_emails,
        },
        turnstileToken,
        startedAt: formStartedAt.current || Date.now(),
        website,
        submissionId: submissionIdRef.current,
      });

      if (result.ok) {
        router.push(`/apply/${role}/confirmation`);
        return;
      }

      const errorCode = result.code as ErrorCode;
      const fieldErrors = result.fieldErrors ? firstErrors(result.fieldErrors) : null;
      const [firstField, firstMessage] = Object.entries(fieldErrors ?? {})[0] ?? [];
      // "server" covers several failures, so keep the reason visible in reports.
      const summary =
        errorCode === "server"
          ? `${ERROR_MESSAGES.server} (${result.error})`
          : errorCode === "already_submitted"
            ? result.error
            : ERROR_MESSAGES[errorCode] || result.error;
      setSubmitError([summary, firstMessage].filter(Boolean).join(" "));

      if (fieldErrors) {
        setErrors(fieldErrors);
        showField(firstField);
      }

      setTurnstileToken(null);
      turnstileRef.current?.reset();

      if (errorCode === "not_verified") {
        router.push(`/auth/login?next=/apply/${role}`);
      } else if (errorCode === "already_submitted") {
        // The action revalidated this page, so it now shows "already applied".
        router.push(`/apply/${role}`);
      }
    } catch (error) {
      console.error("submitRoleApplication failed:", error);
      setSubmitError("We couldn't reach the server. Check your connection and try again.");
      setTurnstileToken(null);
      turnstileRef.current?.reset();
    } finally {
      setIsSubmitting(false);
    }
  };

  if (deadlinePassed) return <ApplicationsClosed />;

  const current = steps[step];
  const sectionId = applySectionId;
  const student = formData.otu_student === "yes";
  const notStudent = formData.otu_student === "no";

  const panel = (index: number, children: React.ReactNode) => (
    <div hidden={step !== index} className="space-y-6">
      {children}
    </div>
  );

  const editButton = (index: number) => (
    <button type="button" onClick={() => goToStep(index)} className={`text-[13px] ${linkClass}`}>
      Edit
    </button>
  );

  const affiliationSummary = student
    ? [ONTARIO_TECH, formData.program, ROLE_YEAR_OF_STUDY_OPTIONS.find((o) => o.value === formData.year_of_study)?.label]
        .filter(Boolean)
        .join(" · ")
    : notStudent
      ? [professional ? formData.job_title : "", formData.organization].filter((v) => v.trim()).join(", ")
      : "";

  return (
    <ApplyShell
      title={labels.title}
      tint={role}
      steps={steps}
      step={step}
      stepDone={stepDone}
      onStepChange={goToStep}
      sections={current.sections}
      userEmail={userEmail}
      serverNow={serverNow}
      deadlineLabel={deadlineLabel}
      headingRef={headingRef}
      onSubmit={handleSubmit}
      submitArea={
        <>
          <TurnstileWidget
            ref={turnstileRef}
            onVerify={(token) => setTurnstileToken(token)}
            onError={() => setTurnstileToken(null)}
            onExpire={() => setTurnstileToken(null)}
          />
          <SubmitError message={submitError} />
        </>
      }
      submitLabel={labels.title}
      isSubmitting={isSubmitting}
      canSubmit={Boolean(turnstileToken)}
    >
      {panel(
        0,
        <>
          <FormSection id={sectionId("basics")} title="The basics">
            <div className="grid gap-5 sm:grid-cols-2">
              <FormField
                label="First name"
                name="first_name"
                value={formData.first_name}
                onChange={(v) => updateField("first_name", v)}
                required
                maxLength={FIELD_LIMITS.first_name}
                autoComplete="given-name"
                error={errors.first_name}
              />
              <FormField
                label="Last name"
                name="last_name"
                value={formData.last_name}
                onChange={(v) => updateField("last_name", v)}
                required
                maxLength={FIELD_LIMITS.last_name}
                autoComplete="family-name"
                error={errors.last_name}
              />
            </div>
            <FormField
              label="Preferred name"
              name="preferred_name"
              value={formData.preferred_name}
              onChange={(v) => updateField("preferred_name", v)}
              maxLength={FIELD_LIMITS.preferred_name}
              autoComplete="nickname"
              placeholder="A nickname, if you go by one"
              error={errors.preferred_name}
            />
            <FormField
              label="Email"
              name="email"
              type="email"
              value={userEmail}
              onChange={() => {}}
              disabled
              autoComplete="email"
            />
            <div className="grid gap-5 sm:grid-cols-2">
              <FormField
                label="Phone number"
                name="phone"
                type="tel"
                value={formData.phone}
                onChange={(v) => updateField("phone", v)}
                required
                maxLength={FIELD_LIMITS.phone}
                autoComplete="tel"
                error={errors.phone}
              />
              <FormField
                label="Pronouns"
                name="pronouns"
                value={formData.pronouns}
                onChange={(v) => updateField("pronouns", v)}
                maxLength={FIELD_LIMITS.pronouns}
                placeholder="e.g. she/her, he/him, they/them"
              />
            </div>
          </FormSection>

          <FormSection id={sectionId("affiliation")} title="Ontario Tech">
            <RadioGroupField
              label="Are you a current Ontario Tech student?"
              name="otu_student"
              value={formData.otu_student}
              onChange={(v) => updateField("otu_student", v as YesNo)}
              options={YES_NO}
              required
              description="Alumni, staff and faculty choose No."
              error={errors.otu_student}
            />
            {student && (
              <div className="grid gap-5 sm:grid-cols-2">
                <FormField
                  label="Program"
                  name="program"
                  value={formData.program}
                  onChange={(v) => updateField("program", v)}
                  required
                  maxLength={ROLE_FIELD_LIMITS.program}
                  placeholder="e.g. Computer Science"
                  error={errors.program}
                />
                <SelectField
                  label="Year of study"
                  name="year_of_study"
                  value={formData.year_of_study}
                  onChange={(v) => updateField("year_of_study", v)}
                  options={ROLE_YEAR_OF_STUDY_OPTIONS}
                  required
                  placeholder="Select your year"
                  error={errors.year_of_study}
                />
              </div>
            )}
            {notStudent &&
              (professional ? (
                <div className="grid gap-5 sm:grid-cols-2">
                  <FormField
                    label="Organization"
                    name="organization"
                    value={formData.organization}
                    onChange={(v) => updateField("organization", v)}
                    required
                    maxLength={ROLE_FIELD_LIMITS.organization}
                    autoComplete="organization"
                    placeholder="Where you work or study"
                    error={errors.organization}
                  />
                  <FormField
                    label="Job title"
                    name="job_title"
                    value={formData.job_title}
                    onChange={(v) => updateField("job_title", v)}
                    maxLength={ROLE_FIELD_LIMITS.job_title}
                    autoComplete="organization-title"
                    placeholder="e.g. Software Engineer"
                    error={errors.job_title}
                  />
                </div>
              ) : (
                <FormField
                  label="School or organization"
                  name="organization"
                  value={formData.organization}
                  onChange={(v) => updateField("organization", v)}
                  required
                  maxLength={ROLE_FIELD_LIMITS.organization}
                  autoComplete="organization"
                  error={errors.organization}
                />
              ))}
          </FormSection>
        </>,
      )}

      {panel(
        1,
        <>
          {professional ? (
            <FormSection id={sectionId("expertise")} title="Your expertise">
              <CheckboxGroupField
                label={judge ? "Which areas could you judge?" : "What can you help teams with?"}
                name="expertise"
                value={formData.expertise}
                onChange={(v) => updateField("expertise", v)}
                options={EXPERTISE_OPTIONS}
                required
                description={
                  judge
                    ? "Pick everything you'd be comfortable scoring a project on."
                    : "Pick everything you'd be comfortable answering questions about."
                }
                error={errors.expertise}
              />
              {judge && (
                <RadioGroupField
                  label="Have you judged a hackathon before?"
                  name="judged_before"
                  value={formData.judged_before}
                  onChange={(v) => updateField("judged_before", v as YesNo)}
                  options={YES_NO}
                  required
                  error={errors.judged_before}
                />
              )}
              <div className="grid gap-5 sm:grid-cols-2">
                <FormField
                  label="LinkedIn"
                  name="linkedin_url"
                  type="url"
                  value={formData.linkedin_url}
                  onChange={(v) => updateField("linkedin_url", v)}
                  maxLength={FIELD_LIMITS.linkedin_url}
                  placeholder="https://linkedin.com/in/you"
                  error={errors.linkedin_url}
                />
                <FormField
                  label="GitHub"
                  name="github_url"
                  type="url"
                  value={formData.github_url}
                  onChange={(v) => updateField("github_url", v)}
                  maxLength={FIELD_LIMITS.github_url}
                  placeholder="https://github.com/you"
                  error={errors.github_url}
                />
              </div>
              <TextareaField
                label={judge ? "Anything else we should know?" : "What would you love to help a team with?"}
                name="note"
                value={formData.note}
                onChange={(v) => updateField("note", v)}
                maxLength={ROLE_FIELD_LIMITS.note}
                rows={3}
                error={errors.note}
              />
            </FormSection>
          ) : (
            <>
              <FormSection id={sectionId("tasks")} title="How you'd like to help">
                <CheckboxGroupField
                  label="What would you like to do?"
                  name="tasks"
                  value={formData.tasks}
                  onChange={(v) => updateField("tasks", v)}
                  options={TASK_OPTIONS}
                  required
                  description="We'll do our best to match you, but shifts depend on what the weekend needs."
                  error={errors.tasks}
                />
                <RadioGroupField
                  label="Have you volunteered at an event before?"
                  name="prior_experience"
                  value={formData.prior_experience}
                  onChange={(v) => updateField("prior_experience", v as YesNo)}
                  options={YES_NO}
                  required
                  error={errors.prior_experience}
                />
                {formData.prior_experience === "yes" && (
                  <FormField
                    label="Where, or what did you do?"
                    name="note"
                    value={formData.note}
                    onChange={(v) => updateField("note", v)}
                    maxLength={ROLE_FIELD_LIMITS.experience_note}
                    placeholder="One line is plenty"
                    error={errors.note}
                  />
                )}
              </FormSection>

              <FormSection
                id={sectionId("emergency")}
                title="Emergency contact"
                description="Someone we can call if something happens to you during your shift."
              >
                <div className="grid gap-5 sm:grid-cols-2">
                  <FormField
                    label="Name"
                    name="emergency_name"
                    value={formData.emergency_name}
                    onChange={(v) => updateField("emergency_name", v)}
                    required
                    maxLength={ROLE_FIELD_LIMITS.emergency_name}
                    error={errors.emergency_name}
                  />
                  <FormField
                    label="Phone number"
                    name="emergency_phone"
                    type="tel"
                    value={formData.emergency_phone}
                    onChange={(v) => updateField("emergency_phone", v)}
                    required
                    maxLength={ROLE_FIELD_LIMITS.emergency_phone}
                    error={errors.emergency_phone}
                  />
                </div>
              </FormSection>
            </>
          )}

          <FormSection id={sectionId("resume")} title="Resume">
            <ResumeUpload
              value={formData.resume_path}
              onChange={(v) => updateField("resume_path", v)}
              getUploadUrl={() => getRoleResumeUploadUrl(role)}
              optional={!professional}
              description={
                judge
                  ? "PDF only, max 5 MB. Helps us put together a well-rounded judging panel."
                  : professional
                    ? "PDF only, max 5 MB. Helps us match you with teams working in your area."
                    : "PDF only, max 5 MB. Not required, but it helps us place you."
              }
              error={errors.resume_path}
            />
          </FormSection>

          <FormSection id={sectionId("availability")} title="Availability">
            {judge ? (
              <RadioGroupField
                label="Are you available to judge in person on Sunday, January 31?"
                name="availability"
                value={
                  formData.availability.includes("sun_judging")
                    ? "yes"
                    : formData.availability.includes(NO_SUNDAY)
                      ? "no"
                      : ""
                }
                onChange={(v) => updateField("availability", [v === "yes" ? "sun_judging" : NO_SUNDAY])}
                options={YES_NO}
                required
                description="Judging takes place in person on the last day of HackHive."
                error={errors.availability}
              />
            ) : (
              <CheckboxGroupField
                label="When can you be there?"
                name="availability"
                value={formData.availability}
                onChange={(v) => updateField("availability", v)}
                options={AVAILABILITY_OPTIONS}
                required
                description="Pick every block you could make. You won't be asked to cover them all."
                error={errors.availability}
              />
            )}
          </FormSection>

          <FormSection id={sectionId("logistics")} title="At the event">
            <SelectField
              label="T-shirt size"
              name="tshirt_size"
              value={formData.tshirt_size}
              onChange={(v) => updateField("tshirt_size", v)}
              options={TSHIRT_SIZES.map((s) => ({ value: s, label: s }))}
              required
              placeholder="Select your size"
              error={errors.tshirt_size}
            />
            <TextareaField
              label="Dietary restrictions or allergies"
              name="dietary"
              value={formData.dietary}
              onChange={(v) => updateField("dietary", v)}
              maxLength={FIELD_LIMITS.dietary}
              rows={2}
              placeholder="e.g. vegetarian, nut allergy, halal"
            />
            <TextareaField
              label="Accessibility needs"
              name="accessibility"
              value={formData.accessibility}
              onChange={(v) => updateField("accessibility", v)}
              maxLength={FIELD_LIMITS.accessibility}
              rows={2}
              placeholder="Let us know how we can accommodate you"
            />
          </FormSection>
        </>,
      )}

      {panel(
        lastStep,
        <>
          <FormSection id={sectionId("review")} title="Your answers">
            <div className="space-y-6">
              <div>
                <div className="mb-3 flex items-center justify-between gap-4">
                  <h3 className="text-sm font-semibold text-hive-ink">{steps[0].title}</h3>
                  {editButton(0)}
                </div>
                <ReviewList
                  rows={[
                    ["Name", `${formData.first_name} ${formData.last_name}`.trim()],
                    ["Preferred name", formData.preferred_name],
                    ["Email", userEmail],
                    ["Phone", formData.phone],
                    ["Pronouns", formData.pronouns],
                    ["Ontario Tech student", student ? "Yes" : notStudent ? "No" : ""],
                    [student ? "Studying" : professional ? "Works at" : "From", affiliationSummary],
                  ]}
                />
              </div>
              <div className="border-t border-hive-line pt-6">
                <div className="mb-3 flex items-center justify-between gap-4">
                  <h3 className="text-sm font-semibold text-hive-ink">{steps[1].title}</h3>
                  {editButton(1)}
                </div>
                <ReviewList
                  rows={
                    professional
                      ? [
                          ["Expertise", labelsFor(EXPERTISE_OPTIONS, formData.expertise)],
                          [
                            "Judged a hackathon before",
                            formData.judged_before === "yes" ? "Yes" : formData.judged_before === "no" ? "No" : "",
                          ],
                          ["LinkedIn", formData.linkedin_url],
                          ["GitHub", formData.github_url],
                          [judge ? "Anything else" : "Would love to help with", formData.note],
                          ["Resume", formData.resume_path ? "Uploaded" : ""],
                          ["Availability", labelsFor(judge ? JUDGE_AVAILABILITY_OPTIONS : AVAILABILITY_OPTIONS, formData.availability)],
                          ["T-shirt", formData.tshirt_size],
                          ["Dietary", formData.dietary],
                          ["Accessibility", formData.accessibility],
                        ]
                      : [
                          ["Would like to", labelsFor(TASK_OPTIONS, formData.tasks)],
                          [
                            "Volunteered before",
                            formData.prior_experience === "yes"
                              ? ["Yes", formData.note].filter(Boolean).join(": ")
                              : formData.prior_experience === "no"
                                ? "No"
                                : "",
                          ],
                          [
                            "Emergency contact",
                            [formData.emergency_name, formData.emergency_phone].filter(Boolean).join(", "),
                          ],
                          ["Resume", formData.resume_path ? "Uploaded" : ""],
                          ["Availability", labelsFor(AVAILABILITY_OPTIONS, formData.availability)],
                          ["T-shirt", formData.tshirt_size],
                          ["Dietary", formData.dietary],
                          ["Accessibility", formData.accessibility],
                        ]
                  }
                />
              </div>
            </div>
          </FormSection>

          <FormSection id={sectionId("agreements")} title="Agreements">
            <div className="border-b border-hive-line pb-5">
              <CheckboxField
                label="Agree to all"
                name="consent_all"
                checked={allConsentsChecked}
                onChange={setAllConsents}
              />
            </div>
            <div className="space-y-2">
              <CheckboxField
                label="I agree to the HackHive Code of Conduct and Privacy Policy"
                name="consent_coc"
                checked={formData.consent_coc && formData.consent_privacy}
                onChange={(v) => updateFields({ consent_coc: v, consent_privacy: v })}
                required
                error={errors.consent_coc || errors.consent_privacy}
              />
              {formData.consent_coc && formData.consent_privacy && (
                <div className="pl-11 text-sm">
                  <a href={CODE_OF_CONDUCT_URL} target="_blank" rel="noopener noreferrer" className={linkClass}>
                    View Code of Conduct and Privacy Policy
                  </a>
                </div>
              )}
            </div>
            <div className="space-y-2">
              <CheckboxField
                label="I accept the external guest indemnification form"
                name="consent_indemnification"
                checked={formData.consent_indemnification}
                onChange={(v) => updateField("consent_indemnification", v)}
                required
                error={errors.consent_indemnification}
              />
              {formData.consent_indemnification && (
                <div className="pl-11 text-sm">
                  <button
                    type="button"
                    onClick={() => void viewIndemnification()}
                    disabled={isLoadingIndemnification}
                    className={linkClass}
                  >
                    {isLoadingIndemnification ? "Opening form..." : "View form"}
                  </button>
                  {indemnificationError && (
                    <p className="mt-1 text-red-600" role="alert">
                      {indemnificationError}
                    </p>
                  )}
                </div>
              )}
            </div>
            <CheckboxField
              label="The parties agree that electronic signatures are legally binding"
              name="consent_esignature"
              checked={formData.consent_esignature}
              onChange={(v) => updateField("consent_esignature", v)}
              required
              error={errors.consent_esignature}
            />
            <MlhConsents
              intro={`HackHive is an MLH Member Event. MLH asks every ${labels.noun} to agree to the first two.`}
              values={formData}
              errors={errors}
              onChange={(field, v) => updateField(field, v)}
            />
          </FormSection>
        </>,
      )}
    </ApplyShell>
  );
}
