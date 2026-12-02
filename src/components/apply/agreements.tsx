"use client";

import { CheckboxField } from "./CheckboxField";
import { linkClass } from "./styles";

// Pieces every application form (hacker, judge, mentor, volunteer) shares on its
// agreements step, so the wording only lives in one place.

export const TSHIRT_SIZES = ["XS", "S", "M", "L", "XL", "XXL"] as const;

export const CODE_OF_CONDUCT_URL =
  "https://docs.google.com/document/d/1QBaoQ1ohf4nnto3Gptz6SJzoHe3rNQJM7Rsc2Vbk0S8/edit?usp=sharing";

// The three checkboxes MLH requires on member events' registration forms, in MLH's
// wording (https://guide.mlh.com/general-information/managing-registrations/registrations).
// If MLH updates the wording, change it here and nowhere else.
export const MLH_LINKS = {
  codeOfConduct: "https://github.com/MLH/mlh-policies/blob/main/code-of-conduct.md",
  contestTerms: "https://github.com/MLH/mlh-policies/blob/main/contest-terms.md",
  privacyPolicy: "https://github.com/MLH/mlh-policies/blob/main/privacy-policy.md",
};

// Sits above the card's click area (see CheckboxField), so it opens the policy
// instead of ticking the box.
export function MlhLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={`relative z-10 ${linkClass}`}>
      {children}
    </a>
  );
}

type MlhField = "consent_mlh_coc" | "consent_mlh_share" | "consent_mlh_emails";

export function MlhConsents({
  values,
  errors,
  onChange,
  intro,
}: {
  values: Record<MlhField, boolean>;
  errors: Record<string, string | undefined>;
  onChange: (field: MlhField, value: boolean) => void;
  intro: string;
}) {
  return (
    <div className="space-y-3 border-t border-hive-line pt-5">
      <div>
        <h3 className="text-sm font-semibold text-hive-ink">Major League Hacking (MLH)</h3>
        <p className="mt-0.5 text-[13px] text-hive-muted">{intro}</p>
      </div>
      <CheckboxField
        label={
          <>
            I have read and agree to the{" "}
            <MlhLink href={MLH_LINKS.codeOfConduct}>MLH Code of Conduct</MlhLink>.
          </>
        }
        name="consent_mlh_coc"
        checked={values.consent_mlh_coc}
        onChange={(v) => onChange("consent_mlh_coc", v)}
        required
        error={errors.consent_mlh_coc}
      />
      <CheckboxField
        label={
          <>
            I authorize you to share my application/registration information with Major League Hacking for
            event administration, ranking, and MLH administration in-line with the{" "}
            <MlhLink href={MLH_LINKS.privacyPolicy}>MLH Privacy Policy</MlhLink>. I further agree to the
            terms of both the{" "}
            <MlhLink href={MLH_LINKS.contestTerms}>MLH Contest Terms and Conditions</MlhLink> and the{" "}
            <MlhLink href={MLH_LINKS.privacyPolicy}>MLH Privacy Policy</MlhLink>.
          </>
        }
        name="consent_mlh_share"
        checked={values.consent_mlh_share}
        onChange={(v) => onChange("consent_mlh_share", v)}
        required
        error={errors.consent_mlh_share}
      />
      <CheckboxField
        label="I authorize MLH + DEV to send me occasional emails about relevant events, career opportunities, and community announcements."
        description="Optional."
        name="consent_mlh_emails"
        checked={values.consent_mlh_emails}
        onChange={(v) => onChange("consent_mlh_emails", v)}
      />
    </div>
  );
}

/**
 * Opens a server-filled PDF in a new tab. Returns false when the browser
 * blocked the pop-up, so the form can ask them to allow it.
 */
export function openPdfFromBase64(pdfBase64: string): boolean {
  const bytes = Uint8Array.from(atob(pdfBase64), (c) => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
  // Not the "noopener" feature: with it, window.open always returns null, so
  // every successful open looked blocked. Clearing opener keeps the same
  // protection while still telling a blocked pop-up apart.
  const opened = window.open(url, "_blank");
  if (opened) opened.opener = null;
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return Boolean(opened);
}
