import type { ReactNode } from "react";
import { StatusBadge } from "@/components/application-status-parts";
import { EVENT_DATE_LABEL } from "@/lib/event-dates";

// What each decision says. The letter in the opening animation and the
// decision card both render LetterContent, so one can turn into the other
// without a word moving, and an edit here shows up in both.

export type Decision = "accepted" | "waitlisted" | "rejected";

export const LETTERS: Record<Decision, { headline: (name: string | null) => string; paragraphs: ReactNode[] }> = {
  accepted: {
    headline: (name) => (name ? `You're in, ${name}! 🎉` : "You're in! 🎉"),
    paragraphs: [
      "Thank you for applying to HackHive 2027. We read every application this year, and yours in particular stood out.",
      <>
        We&apos;re thrilled to invite you to join us as a hacker on{" "}
        <strong className="font-semibold text-neutral-900">
          {EVENT_DATE_LABEL} at Ontario Tech University
        </strong>
        , and we can&apos;t wait to see what you build.
      </>,
      "Once you confirm your spot, you'll get access to your personalized hacker dashboard.",
    ],
  },
  waitlisted: {
    headline: () => "You're on the waitlist",
    paragraphs: [
      "Thank you for applying to HackHive 2027. We had far more great applications than seats this year, and we'd love to make room for you.",
      "You're on our waitlist. Spots open up as people confirm, so keep an eye on your inbox: we'll email you the moment one is yours.",
    ],
  },
  rejected: {
    headline: () => "Thank you for applying",
    paragraphs: [
      "Thank you for applying to HackHive 2027 and for the time you put into your application. We had far more great applications than seats this year, and we couldn't offer you a spot.",
      "We hope you'll keep building and apply again. We'd love to see you at a future HackHive.",
    ],
  },
};

const reveal = "motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-500";

export function LetterContent({
  decision,
  firstName,
  headingId,
  animate = false,
}: {
  decision: Decision;
  firstName: string | null;
  headingId?: string;
  /** Slide in on mount: how the card opens when the animation doesn't play. */
  animate?: boolean;
}) {
  const letter = LETTERS[decision];
  return (
    <>
      <div className={`flex flex-wrap items-start justify-between gap-3 ${animate ? reveal : ""}`}>
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-wide text-neutral-500 uppercase">HackHive 2027 application</p>
          <h3 id={headingId} className="mt-1 text-xl font-bold [overflow-wrap:anywhere] text-neutral-900">
            {letter.headline(firstName)}
          </h3>
        </div>
        <StatusBadge status={decision} />
      </div>

      <div className={`mt-4 max-w-prose space-y-3 text-neutral-700 ${animate ? `${reveal} motion-safe:delay-150 motion-safe:fill-mode-backwards` : ""}`}>
        <p className="[overflow-wrap:anywhere]">Hi {firstName ?? "there"},</p>
        {letter.paragraphs.map((paragraph, index) => (
          <p key={index}>{paragraph}</p>
        ))}
        <p>
          {decision === "accepted" && (
            <>
              Looking forward to seeing you!
              <br />
            </>
          )}
          <span className="text-neutral-500">The HackHive team</span>
        </p>
      </div>
    </>
  );
}
