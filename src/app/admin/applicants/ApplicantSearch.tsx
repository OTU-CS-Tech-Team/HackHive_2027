"use client";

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

type ApplicantSearchProps = {
  status: string;
  defaultQuery: string;
};

export function ApplicantSearch({ status, defaultQuery }: ApplicantSearchProps) {
  return (
    <form action="/admin/applicants" className="flex gap-2" role="search">
      <input type="hidden" name="status" value={status} />
      <label className="sr-only" htmlFor="applicant-search">
        Search by name, email or school
      </label>
      <input
        id="applicant-search"
        type="search"
        name="q"
        defaultValue={defaultQuery}
        placeholder="Name, email or school"
        onSearch={(event) => submitClearedApplicantSearch(event.currentTarget)}
        className="min-h-11 w-full min-w-0 rounded-md border border-neutral-300 px-3 py-2 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 lg:w-64 lg:text-sm"
      />
      <button
        type="submit"
        className="inline-flex min-h-11 items-center rounded-md border border-neutral-300 px-4 py-2 text-sm font-medium hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600"
      >
        Search
      </button>
    </form>
  );
}
