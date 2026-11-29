import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { headers } from "next/headers";
import { getVerifiedUser } from "@/lib/auth/helpers";
import { createClient } from "@/lib/supabase/server";
import { RoleApplyForm } from "@/components/apply/RoleApplyForm";
import { APPLICATION_DEADLINE } from "@/lib/constants";
import { ROLE_LABELS, type ApplicationRole } from "@/lib/application/role-schema";

// Shared by /apply/mentor and /apply/volunteer, which differ only in role.

async function getServerTime(): Promise<number> {
  await headers();
  return Date.now();
}

function LoadingSpinner() {
  return (
    <main className="flex min-h-screen items-center justify-center pt-16">
      <div className="text-center">
        <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-neutral-300 border-t-neutral-900" />
        <p className="mt-4 text-neutral-600">Loading...</p>
      </div>
    </main>
  );
}

function AlreadyApplied({ role }: { role: ApplicationRole }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4 pt-16">
      <div className="w-full max-w-md space-y-6 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
          <svg
            className="h-8 w-8 text-green-600"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <h1 className="text-2xl font-bold">Application Already Submitted</h1>
        <p className="text-neutral-600">
          You have already applied to {ROLE_LABELS[role].noun} at HackHive 2027. We&apos;ll email you once
          a decision has been made.
        </p>
        <Link
          href="/"
          className="inline-flex items-center justify-center rounded-lg bg-neutral-900 px-6 py-3 font-semibold text-white transition-colors hover:bg-neutral-800 focus:outline-none focus:ring-2 focus:ring-neutral-900 focus:ring-offset-2"
        >
          Return Home
        </Link>
      </div>
    </main>
  );
}

async function RoleApplyPageContent({ role }: { role: ApplicationRole }) {
  const user = await getVerifiedUser();

  if (!user) {
    redirect(`/auth/login?next=/apply/${role}`);
  }

  const supabase = await createClient();
  const [{ data: existing }, { data: settings }] = await Promise.all([
    supabase.from("role_applications").select("id").eq("user_id", user.id).eq("role", role).maybeSingle(),
    supabase.from("reg_settings").select("applications_open, deadline").eq("id", 1).maybeSingle(),
  ]);

  if (existing) {
    return <AlreadyApplied role={role} />;
  }

  const serverNow = await getServerTime();
  // The same window the hacker form uses: the fixed deadline, plus the admin
  // switch and deadline in reg_settings that the submit action checks too.
  const deadlinePassed =
    new Date(serverNow) > APPLICATION_DEADLINE ||
    settings?.applications_open === false ||
    (settings?.deadline != null && new Date(settings.deadline).getTime() <= serverNow);

  // Formatted here so server and browser show the same text.
  const deadlineLabel = `Due ${APPLICATION_DEADLINE.toLocaleString("en-US", {
    timeZone: "America/Toronto",
    dateStyle: "long",
    timeStyle: "short",
  })} ET`;

  return (
    <RoleApplyForm
      role={role}
      userEmail={user.email}
      serverNow={serverNow}
      deadlinePassed={deadlinePassed}
      deadlineLabel={deadlineLabel}
    />
  );
}

export function RoleApplyPage({ role }: { role: ApplicationRole }) {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <RoleApplyPageContent role={role} />
    </Suspense>
  );
}

export function RoleConfirmationPage({ role }: { role: ApplicationRole }) {
  const { noun } = ROLE_LABELS[role];
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4 pt-16">
      <div className="w-full max-w-md space-y-6 text-center">
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-green-100">
          <svg
            className="h-10 w-10 text-green-600"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
        </div>

        <h1 className="text-2xl font-bold">Application Submitted!</h1>

        <p className="text-neutral-600">
          Thank you for applying to {noun} at HackHive 2027. We&apos;ve received your application and
          will review it soon.
        </p>

        <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-4 text-left">
          <h2 className="font-semibold text-neutral-900">What&apos;s next?</h2>
          <ul className="mt-2 space-y-2 text-sm text-neutral-600">
            <li className="flex gap-2">
              <span className="text-neutral-400">1.</span>
              We&apos;ll review your application and match it to what the weekend needs
            </li>
            <li className="flex gap-2">
              <span className="text-neutral-400">2.</span>
              You&apos;ll receive an email with our decision
            </li>
            <li className="flex gap-2">
              <span className="text-neutral-400">3.</span>
              If accepted, we&apos;ll send your schedule and event details
            </li>
          </ul>
        </div>

        <div className="flex flex-col gap-3 pt-4">
          <Link
            href="/"
            className="inline-flex items-center justify-center rounded-lg bg-neutral-900 px-6 py-3 font-semibold text-white transition-colors hover:bg-neutral-800 focus:outline-none focus:ring-2 focus:ring-neutral-900 focus:ring-offset-2"
          >
            Return Home
          </Link>
        </div>
      </div>
    </main>
  );
}
