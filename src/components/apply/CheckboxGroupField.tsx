"use client";

import { useId } from "react";
import { errorClass, hintClass, labelClass } from "./styles";

interface CheckboxGroupFieldProps {
  label: string;
  name: string;
  value: string[];
  onChange: (value: string[]) => void;
  options: readonly { value: string; label: string }[];
  required?: boolean;
  error?: string;
  description?: string;
  columns?: 2 | 3;
}

// Pick-several version of RadioGroupField, with the same cards. Every box
// shares `name`, so focusing the first error lands on the group's first box.
export function CheckboxGroupField({
  label,
  name,
  value,
  onChange,
  options,
  required = false,
  error,
  description,
  columns = 2,
}: CheckboxGroupFieldProps) {
  const groupId = useId();
  const descriptionId = `${groupId}-description`;
  const errorId = `${groupId}-error`;

  const describedBy = [description ? descriptionId : null, error ? errorId : null]
    .filter(Boolean)
    .join(" ") || undefined;

  const toggle = (option: string, checked: boolean) => {
    const next = checked ? [...value, option] : value.filter((v) => v !== option);
    // Keep the options' order, so the review reads the same as the list.
    onChange(options.map((o) => o.value).filter((v) => next.includes(v)));
  };

  return (
    <fieldset className="space-y-2" aria-describedby={describedBy}>
      <legend className={`${labelClass} mb-2`}>
        {label}
        {required && <span className="sr-only"> (required)</span>}
      </legend>
      {description && (
        <p id={descriptionId} className={hintClass}>
          {description}
        </p>
      )}
      <div className={`grid gap-2.5 ${columns === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
        {options.map((opt) => (
          <div
            key={opt.value}
            className={`relative flex items-center gap-3 rounded-xl border bg-hive-field px-4 py-3.5 transition-colors has-checked:border-hive-honey has-checked:bg-hive-honey-soft has-focus-visible:ring-4 has-focus-visible:ring-hive-honey/25 ${
              error ? "border-red-500" : "border-hive-line hover:border-[#d9cfb8]"
            }`}
          >
            <input
              id={`${groupId}-${opt.value}`}
              name={name}
              type="checkbox"
              value={opt.value}
              checked={value.includes(opt.value)}
              onChange={(e) => toggle(opt.value, e.target.checked)}
              className="size-4 shrink-0 accent-hive-ink outline-none"
            />
            <label
              htmlFor={`${groupId}-${opt.value}`}
              className="text-sm font-medium text-hive-ink after:absolute after:inset-0"
            >
              {opt.label}
            </label>
          </div>
        ))}
      </div>
      {error && (
        <p id={errorId} className={errorClass} role="alert">
          {error}
        </p>
      )}
    </fieldset>
  );
}
