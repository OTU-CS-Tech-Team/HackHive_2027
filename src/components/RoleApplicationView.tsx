import { ChevronDown, ExternalLink, FileSignature, FileText } from "lucide-react";
import { ExternalUrl, Field, Group, StatusBadge, applicantStatus, outlineButton } from "@/components/ApplicationView";
import { yearOfStudyLabel } from "@/lib/application/level-of-study";
import {
  ROLE_LABELS,
  availabilityLabel,
  expertiseLabel,
  taskLabel,
  type ApplicationRole,
  type RoleApplicationRow,
} from "@/lib/application/role-schema";
import { formatDay } from "@/lib/time";

// Mentor and volunteer applications, read-only. The same building blocks as the
// hacker ApplicationView, so admins and applicants see one consistent layout.

const ROLE_NAMES: Record<ApplicationRole, string> = { mentor: "Mentor", volunteer: "Volunteer" };

// Role rows only exist once submitted, so they start at "Pending review".
const roleStatus = (app: Pick<RoleApplicationRow, "decision">) => applicantStatus({ status: "submitted", decision: app.decision });

const fullName = (app: Pick<RoleApplicationRow, "first_name" | "last_name">) => [app.first_name, app.last_name].filter(Boolean).join(" ");

const list = (values: string[] | null, label: (value: string) => string) =>
  values?.length ? values.map(label).join(", ") : undefined;

/** "Ontario Tech student" or where they're from, for list rows and the details. */
export function roleAffiliation(app: Pick<RoleApplicationRow, "otu_student" | "program" | "organization" | "job_title">) {
  if (app.otu_student) return ["Ontario Tech student", app.program].filter(Boolean).join(" · ");
  return [app.job_title, app.organization].filter(Boolean).join(", ");
}

export function RoleApplicationDetails({ application: app }: { application: RoleApplicationRow }) {
  const mentor = app.role === "mentor";
  return (
    <div>
      <Group title="Personal">
        <Field label="Name">{fullName(app)}</Field>
        <Field label="Preferred name">{app.preferred_name}</Field>
        <Field label="Email">{app.email}</Field>
        <Field label="Phone">{app.phone}</Field>
        <Field label="Pronouns">{app.pronouns}</Field>
      </Group>

      <Group title="Ontario Tech">
        <Field label="Current Ontario Tech student">{app.otu_student ? "Yes" : "No"}</Field>
        <Field label="Indemnification">{app.otu_student ? "Internal" : "External guest"}</Field>
        {app.otu_student ? (
          <>
            <Field label="Program">{app.program}</Field>
            <Field label="Year of study">{yearOfStudyLabel(app.year_of_study)}</Field>
          </>
        ) : (
          <>
            <Field label={mentor ? "Organization" : "School or organization"}>{app.organization}</Field>
            {mentor && <Field label="Job title">{app.job_title}</Field>}
          </>
        )}
      </Group>

      <Group title={mentor ? "How they'd help" : "What they'd like to do"}>
        {mentor ? (
          <Field label="Expertise" wide>{list(app.expertise, expertiseLabel)}</Field>
        ) : (
          <Field label="Tasks" wide>{list(app.tasks, taskLabel)}</Field>
        )}
        <Field label="Availability" wide>{list(app.availability, availabilityLabel)}</Field>
        <Field label="Resume">{app.resume_path ? "Uploaded" : mentor ? undefined : "Not attached"}</Field>
        {mentor && <Field label="LinkedIn">{app.linkedin_url && <ExternalUrl url={app.linkedin_url} />}</Field>}
        {mentor && <Field label="GitHub">{app.github_url && <ExternalUrl url={app.github_url} />}</Field>}
        {!mentor && <Field label="Volunteered before">{app.prior_experience === null ? undefined : app.prior_experience ? "Yes" : "No"}</Field>}
        <Field label={mentor ? "What they'd love to help a team with" : "Experience"} wide>
          {app.note && <span className="whitespace-pre-wrap">{app.note}</span>}
        </Field>
      </Group>

      <Group title="At the event">
        <Field label="T-shirt size">{app.tshirt_size}</Field>
        <Field label="Dietary restrictions">{app.dietary}</Field>
        <Field label="Accessibility needs">{app.accessibility}</Field>
      </Group>

      {(app.emergency_name || app.emergency_phone) && (
        <Group title="Emergency contact">
          <Field label="Name">{app.emergency_name}</Field>
          <Field label="Phone">{app.emergency_phone}</Field>
        </Group>
      )}
    </div>
  );
}

const HEADLINES = {
  applied: "Application submitted",
  accepted: "You're in!",
  waitlisted: "You're on the waitlist",
  rejected: "Thanks for applying",
} as const;

const NEXT_STEPS = {
  applied: "We've got your application. If we feel there's a fit, we'll be in touch.",
  accepted: "Thanks for helping run HackHive. The full dashboard is unlocked: schedule, your passport and the rest.",
  waitlisted: "We'll be in touch if a spot opens up.",
  rejected: "We couldn't fit you in this year. We hope to see you next time.",
} as const;

// Applicant-facing: status, their signed form, and their answers folded away.
export function RoleApplicationCard({ application: app }: { application: RoleApplicationRow }) {
  const status = roleStatus(app);
  const key = status === "draft" ? "applied" : status;
  return (
    <section className="rounded-xl border border-neutral-200 bg-white shadow-sm">
      <div className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-wide text-neutral-500 uppercase">{ROLE_NAMES[app.role]} application</p>
            <h3 className="mt-1 text-xl font-bold text-neutral-900">{HEADLINES[key]}</h3>
            <p className="mt-1 max-w-prose text-neutral-600">{NEXT_STEPS[key]}</p>
            <p className="mt-2 text-sm text-neutral-500">Submitted {formatDay(app.submitted_at)}</p>
          </div>
          <StatusBadge status={status} />
        </div>
        <div className="mt-6 flex flex-wrap gap-2 border-t border-neutral-100 pt-6">
          {app.resume_path && (
            <a href={`/dashboard/application/${app.role}/resume`} target="_blank" rel="noreferrer" className={outlineButton}>
              <FileText className="size-4" aria-hidden />
              View resume
              <ExternalLink className="size-3.5 text-neutral-400" aria-hidden />
            </a>
          )}
          <a href={`/dashboard/application/${app.role}/indemnification`} target="_blank" rel="noreferrer" className={outlineButton}>
            <FileSignature className="size-4" aria-hidden />
            View indemnification form
            <ExternalLink className="size-3.5 text-neutral-400" aria-hidden />
          </a>
        </div>
      </div>
      <details className="group border-t border-neutral-100">
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-6 py-4 font-semibold text-neutral-900 [&::-webkit-details-marker]:hidden">
          Your {ROLE_LABELS[app.role].noun} application
          <ChevronDown className="size-5 text-neutral-500 transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <div className="border-t border-neutral-100 px-6 py-5">
          <RoleApplicationDetails application={app} />
        </div>
      </details>
    </section>
  );
}

// Admin-facing: status line plus everything they submitted.
export function RoleApplicationView({ application }: { application: RoleApplicationRow }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 rounded-lg border border-neutral-200 bg-white p-4">
        <p className="text-sm text-neutral-600">Submitted {formatDay(application.submitted_at)}</p>
        <StatusBadge status={roleStatus(application)} />
      </div>
      <div className="rounded-lg border border-neutral-200 bg-white p-6">
        <RoleApplicationDetails application={application} />
      </div>
    </div>
  );
}
