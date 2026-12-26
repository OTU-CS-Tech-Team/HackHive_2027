"use client";

import { useState, type SyntheticEvent } from "react";
import { ApplicationView } from "@/components/ApplicationView";
import type { Application } from "@/lib/application/schema";
import { loadAdminApplication } from "./actions";

const fileButton =
  "inline-flex min-h-11 items-center rounded-md border border-neutral-300 px-4 py-2 text-sm font-medium hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600";

// The list query omits essay fields. Load the full row only when an admin opens
// it, so painting dozens of cards does not hydrate every ApplicationView.
export function ExpandableApplication({
  id,
  resumePath,
  indemnificationPath,
}: {
  id: string;
  resumePath: string | null;
  indemnificationPath: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [application, setApplication] = useState<Application | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const onToggle = (event: SyntheticEvent<HTMLDetailsElement>) => {
    const next = event.currentTarget.open;
    setOpen(next);
    if (!next || application || loading) return;
    setLoading(true);
    setError(null);
    void loadAdminApplication(id).then((result) => {
      setLoading(false);
      if (result.ok) setApplication(result.application);
      else setError(result.message);
    });
  };

  return (
    <details className="group mt-2" onToggle={onToggle}>
      <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-medium underline underline-offset-2">
        <span className="group-open:hidden">View application</span>
        <span className="hidden group-open:inline">Close application</span>
      </summary>
      {open ? (
        <div className="mt-3">
          {(resumePath || indemnificationPath) && (
            <div className="mb-4 flex flex-wrap gap-2">
              {resumePath && (
                <a href={`/admin/applicants/${id}/resume`} target="_blank" rel="noreferrer" className={fileButton}>
                  Open resume
                </a>
              )}
              {indemnificationPath && (
                <a href={`/admin/applicants/${id}/indemnification`} target="_blank" rel="noreferrer" className={fileButton}>
                  View indemnification form
                </a>
              )}
            </div>
          )}
          {loading && !application && <p role="status" className="text-sm text-neutral-600">Loading application…</p>}
          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}
          {application && <ApplicationView application={application} />}
        </div>
      ) : null}
    </details>
  );
}
