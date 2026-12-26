import { describe, expect, it, vi } from 'vitest';
import { submitClearedApplicantSearch } from '../src/app/admin/applicants/ApplicantSearch';

describe('submitClearedApplicantSearch', () => {
  it('submits the form when the native search clear empties the field', () => {
    const requestSubmit = vi.fn();
    const submitted = submitClearedApplicantSearch({
      value: '',
      form: { requestSubmit } as unknown as HTMLFormElement,
    });

    expect(submitted).toBe(true);
    expect(requestSubmit).toHaveBeenCalledOnce();
  });

  it('also treats whitespace-only as cleared', () => {
    const requestSubmit = vi.fn();
    const submitted = submitClearedApplicantSearch({
      value: '   ',
      form: { requestSubmit } as unknown as HTMLFormElement,
    });

    expect(submitted).toBe(true);
    expect(requestSubmit).toHaveBeenCalledOnce();
  });

  it('does not submit while the field still has a query (e.g. Enter to search)', () => {
    const requestSubmit = vi.fn();
    const submitted = submitClearedApplicantSearch({
      value: 'Ada',
      form: { requestSubmit } as unknown as HTMLFormElement,
    });

    expect(submitted).toBe(false);
    expect(requestSubmit).not.toHaveBeenCalled();
  });

  it('is a no-op when the input is not inside a form', () => {
    expect(submitClearedApplicantSearch({ value: '', form: null })).toBe(true);
  });
});
