"use client";

import { useEffect, useRef } from "react";

/**
 * Native `<input type="search">` clears the field when the browser X is clicked,
 * but does not submit the form. The applicants list is filtered from the `q`
 * URL param, so without a submit the list stays on the previous query.
 */
export function submitClearedApplicantSearch(input: Pick<HTMLInputElement, "value" | "form">) {
  if (input.value.trim() !== "") return false;
  input.form?.requestSubmit();
  return true;
}

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600";

type ApplicantSearchProps = {
  defaultQuery: string;
};

export function ApplicantSearch({ defaultQuery }: ApplicantSearchProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    const onSearch = () => {
      submitClearedApplicantSearch(input);
    };
    // React's DOM types omit the search event; wire it directly.
    input.addEventListener("search", onSearch);
    return () => input.removeEventListener("search", onSearch);
  }, []);

  return (
    <input
      ref={inputRef}
      id="applicant-search"
      type="search"
      name="q"
      defaultValue={defaultQuery}
      placeholder="Name, email or school"
      className={`min-h-11 w-full min-w-0 rounded-md border border-neutral-300 px-3 py-2 text-base lg:w-64 lg:text-sm ${focusRing}`}
    />
  );
}
