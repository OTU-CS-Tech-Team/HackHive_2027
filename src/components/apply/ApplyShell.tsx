"use client";

import type { ReactNode, RefObject } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, LogOut } from "lucide-react";
import { Countdown } from "./Countdown";
import { signOut } from "@/app/actions/auth";
import { HideSiteNavbar } from "@/components/PageStyle";
import { APPLICATION_DEADLINE } from "@/lib/constants";

// The page around every application form (hacker, judge, mentor, volunteer): sidebar
// steps, header glow, step heading and the Back/Next/Submit footer. The form's
// own state and fields stay with the form that renders this.

export const HEX = "[clip-path:polygon(50%_0,100%_25%,100%_75%,50%_100%,0_75%,0_25%)]";

const HONEYCOMB =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='56' height='100'%3E%3Cpath d='M28 66L0 50V16L28 0l28 16v34L28 66zm0 34V66' fill='none' stroke='%23e0a52c' stroke-opacity='.4'/%3E%3C/svg%3E\")";

export type ApplyTint = "hacker" | "judge" | "mentor" | "volunteer";

// Hackers keep honey on the left and sky on the right. Judges lead with the
// lavender of their homepage button (#ad80f2), mentors with the hero's sky
// blue, volunteers with the meadow's near grass (#4f8f3a).
const GLOWS: Record<ApplyTint, string> = {
  hacker:
    "radial-gradient(55% 90% at 10% 0%, rgba(245,184,61,0.32), transparent 70%), radial-gradient(45% 80% at 92% 0%, rgba(98,192,245,0.22), transparent 70%)",
  judge:
    "radial-gradient(55% 90% at 10% 0%, rgba(173,128,242,0.28), transparent 70%), radial-gradient(45% 80% at 92% 0%, rgba(245,184,61,0.18), transparent 70%)",
  mentor:
    "radial-gradient(55% 90% at 10% 0%, rgba(98,192,245,0.34), transparent 70%), radial-gradient(45% 80% at 92% 0%, rgba(245,184,61,0.18), transparent 70%)",
  volunteer:
    "radial-gradient(55% 90% at 10% 0%, rgba(79,143,58,0.26), transparent 70%), radial-gradient(45% 80% at 92% 0%, rgba(245,184,61,0.18), transparent 70%)",
};

export function StepMarker({
  n,
  state,
}: {
  n: number;
  state: "current" | "done" | "todo";
}) {
  const tone =
    state === "current"
      ? "bg-hive-honey text-hive-ink"
      : state === "done"
        ? "bg-hive-ink text-white"
        : "bg-hive-line text-hive-muted";
  return (
    <span
      className={`flex h-[30px] w-[27px] shrink-0 items-center justify-center text-xs font-bold ${HEX} ${tone}`}
    >
      {state === "done" ? (
        <Check className="size-3.5" strokeWidth={3} aria-label="done" />
      ) : (
        n
      )}
    </span>
  );
}

export function ApplicationsClosed() {
  return (
    <main className="mx-auto max-w-xl px-4 pt-32 pb-16">
      <div className="rounded-2xl border border-hive-line bg-hive-panel p-8 text-center">
        <h1 className="font-display text-2xl font-bold text-hive-ink">
          Applications are closed
        </h1>
        <p className="mt-2 text-hive-muted">
          The application deadline has passed. Thank you for your interest in
          HackHive 2027!
        </p>
      </div>
    </main>
  );
}

export const applySectionId = (id: string) => `apply-${id}`;

export interface ApplyShellStep {
  id: string;
  title: string;
  blurb: string;
}

interface ApplyShellProps {
  /** Sidebar heading, e.g. "Application" or "Apply as a Mentor". */
  title: string;
  tint: ApplyTint;
  steps: ApplyShellStep[];
  step: number;
  stepDone: (index: number) => boolean;
  onStepChange: (index: number) => void;
  /** The current step's visible sections, listed under it in the sidebar. */
  sections: { id: string; title: string }[];
  /** Present only for forms that autosave; null until the first save. */
  autosave?: { status: ReactNode };
  userEmail: string;
  serverNow: number;
  deadlineLabel: string;
  headingRef: RefObject<HTMLHeadingElement | null>;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
  /** Turnstile and the error box, shown above the buttons on the last step. */
  submitArea: ReactNode;
  submitLabel: string;
  isSubmitting: boolean;
  canSubmit: boolean;
  children: ReactNode;
}

export function ApplyShell({
  title,
  tint,
  steps,
  step,
  stepDone,
  onStepChange,
  sections,
  autosave,
  userEmail,
  serverNow,
  deadlineLabel,
  headingRef,
  onSubmit,
  submitArea,
  submitLabel,
  isSubmitting,
  canSubmit,
  children,
}: ApplyShellProps) {
  const lastStep = steps.length - 1;
  const current = steps[step];
  const saveStatus = autosave?.status;

  return (
    <div className="flex min-h-dvh bg-white">
      <HideSiteNavbar />
      <aside className="sticky top-0 hidden h-dvh w-[300px] shrink-0 flex-col border-r border-hive-line bg-hive-panel md:flex">
        <div className="border-b border-hive-line px-7 pt-8 pb-6">
          <Link
            href="/"
            className="-ml-2 inline-flex items-center gap-2 rounded-lg outline-offset-4"
          >
            <Image
              src="/Images/HackhiveLogo.png"
              alt=""
              width={56}
              height={56}
              loading="eager"
            />
            <span className="text-xs font-semibold text-hive-muted">
              HackHive 2027
            </span>
          </Link>
          <p className="mt-2 font-display text-xl font-bold text-hive-ink">
            {title}
          </p>
        </div>

        <nav
          aria-label="Application steps"
          className="flex-1 overflow-y-auto px-7 py-6"
        >
          <ol className="relative">
            <span
              aria-hidden="true"
              className="absolute top-5 bottom-5 left-[13px] w-px bg-hive-line"
            />
            {steps.map((s, i) => (
              <li key={s.id} className="relative">
                <button
                  type="button"
                  onClick={() => onStepChange(i)}
                  aria-current={i === step ? "step" : undefined}
                  className="group flex w-full items-center gap-4 rounded-lg py-2.5 text-left outline-offset-2"
                >
                  <StepMarker
                    n={i + 1}
                    state={
                      i === step
                        ? "current"
                        : stepDone(i)
                          ? "done"
                          : "todo"
                    }
                  />
                  <span
                    className={`font-display text-[15px] font-semibold transition-colors ${
                      i === step
                        ? "text-hive-ink"
                        : "text-hive-ink/60 group-hover:text-hive-ink"
                    }`}
                  >
                    {s.title}
                  </span>
                </button>
                {i === step && sections.length > 1 && (
                  <ul className="mb-2">
                    {sections.map((section) => (
                      <li key={section.id}>
                        <a
                          href={`#${applySectionId(section.id)}`}
                          className="group flex items-center gap-4 rounded-md py-1.5 text-sm text-hive-muted outline-offset-2 hover:text-hive-ink"
                        >
                          <span className="flex w-[27px] shrink-0 justify-center">
                            <span className="size-1.5 rounded-full bg-[#d9cfb8] ring-4 ring-hive-panel transition-colors group-hover:bg-hive-honey" />
                          </span>
                          {section.title}
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ol>
        </nav>

        <div className="space-y-3 border-t border-hive-line px-7 py-5">
          {autosave && (
            <p className="min-h-4 text-xs text-hive-muted" aria-live="polite">
              {saveStatus}
            </p>
          )}
          <div className="flex items-center gap-3">
            <span
              className={`flex h-[30px] w-[27px] shrink-0 items-center justify-center bg-hive-honey-soft text-xs font-bold text-hive-ink uppercase ${HEX}`}
            >
              {userEmail.charAt(0)}
            </span>
            <span
              className="min-w-0 flex-1 truncate text-[13px] font-medium text-hive-ink"
              title={userEmail}
            >
              {userEmail}
            </span>
            <form action={signOut}>
              <button
                type="submit"
                aria-label="Log out"
                title="Log out"
                className="flex size-8 items-center justify-center rounded-lg text-hive-muted transition-colors hover:bg-hive-line hover:text-hive-ink"
              >
                <LogOut className="size-4" aria-hidden="true" />
              </button>
            </form>
          </div>
        </div>
      </aside>

      <main className="relative min-w-0 flex-1 pt-16 md:pt-0">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[420px] overflow-hidden"
        >
          <div className="absolute inset-0" style={{ background: GLOWS[tint] }} />
          <div
            className="absolute inset-0 [mask-image:linear-gradient(to_bottom,black,transparent_85%)]"
            style={{ backgroundImage: HONEYCOMB, backgroundSize: "42px 75px" }}
          />
        </div>

        <form
          onSubmit={onSubmit}
          noValidate
          className="relative mx-auto max-w-[640px] px-4 pt-8 pb-24 sm:px-6 md:pt-14"
        >
          <div
            aria-hidden="true"
            style={{
              position: "absolute",
              left: "-9999px",
              top: "-9999px",
              width: "1px",
              height: "1px",
              overflow: "hidden",
            }}
          >
            <label htmlFor="website">Leave this empty</label>
            <input
              type="text"
              id="website"
              name="website"
              tabIndex={-1}
              autoComplete="off"
            />
          </div>

          <Countdown
            deadline={APPLICATION_DEADLINE.getTime()}
            serverNow={serverNow}
            deadlineLabel={deadlineLabel}
          />

          <div className="mt-10 mb-8">
            <div className="mb-5 flex gap-1.5 md:hidden" aria-hidden="true">
              {steps.map((s, i) => (
                <span
                  key={s.id}
                  className={`h-1.5 flex-1 rounded-full ${
                    i === step
                      ? "bg-hive-honey"
                      : stepDone(i)
                        ? "bg-hive-ink"
                        : "bg-hive-line"
                  }`}
                />
              ))}
            </div>
            <p className="text-sm font-semibold text-hive-muted">
              Step {step + 1} of {steps.length}
              {saveStatus && <span className="md:hidden"> · {saveStatus}</span>}
            </p>
            <h1
              ref={headingRef}
              tabIndex={-1}
              className="mt-1 font-display text-4xl font-bold tracking-tight text-hive-ink outline-none"
            >
              {current.title}
            </h1>
            <p className="mt-2 text-[15px] text-hive-muted">{current.blurb}</p>
          </div>

          {children}

          <div className="mt-10 border-t border-hive-line pt-6">
            {step === lastStep && <div className="mb-6 space-y-4">{submitArea}</div>}

            <div className="flex items-center justify-between gap-3">
              {step > 0 ? (
                <button
                  type="button"
                  onClick={() => onStepChange(step - 1)}
                  className="inline-flex h-11 items-center gap-2 rounded-[10px] px-3 text-sm font-semibold text-hive-muted transition-colors hover:text-hive-ink"
                >
                  <ArrowLeft className="size-4" aria-hidden="true" />
                  Back
                </button>
              ) : (
                <span />
              )}

              {step < lastStep ? (
                <button
                  type="button"
                  onClick={() => onStepChange(step + 1)}
                  className="inline-flex h-11 items-center gap-2 rounded-[10px] bg-hive-honey px-5 text-sm font-semibold text-hive-ink transition-[filter,transform] hover:brightness-95 active:scale-[0.98]"
                >
                  Next: {steps[step + 1].title}
                  <ArrowRight className="size-4" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={isSubmitting || !canSubmit}
                  className="inline-flex h-12 items-center gap-2 rounded-[10px] bg-hive-honey px-6 font-display text-base font-bold text-hive-ink transition-[filter,transform] hover:brightness-95 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isSubmitting ? "Submitting..." : submitLabel}
                </button>
              )}
            </div>

            {step === lastStep && (
              <p className="mt-4 text-right text-[13px] text-hive-muted">
                You can&apos;t edit your application after submitting.
              </p>
            )}
          </div>
        </form>
      </main>
    </div>
  );
}

/** The error box under Turnstile, shared so every form's failures look alike. */
export function SubmitError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div
      className="rounded-xl border border-red-200 bg-red-50 p-4 text-center text-sm text-red-700"
      role="alert"
    >
      {message}
    </div>
  );
}
