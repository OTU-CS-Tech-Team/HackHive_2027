'use client';
import { Check } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { CONTACTS, contactText, contactUrl, type ContactId } from '@/lib/team/contacts';
import { TEAM_ROLES } from '@/lib/team/profiles';
import styles from './editor.module.css';

export function Required() {
  return <span className={styles.required}>Required to go visible</span>;
}

export function Section({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  const id = useId();
  return (
    <section className={styles.section} aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {note && <p className={styles.help}>{note}</p>}
      <div className={styles.fields}>{children}</div>
    </section>
  );
}

export function TextField({ label, value, onChange, maxLength, autoComplete, error }: {
  label: ReactNode; value: string; onChange: (value: string) => void; maxLength: number; autoComplete: string; error?: string;
}) {
  const id = useId();
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>{label}</label>
      <input id={id} type="text" className={styles.input} value={value} maxLength={maxLength} autoComplete={autoComplete}
        aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} onChange={event => onChange(event.target.value)} />
      {error && <p id={`${id}-error`} className={styles.error}>{error}</p>}
    </div>
  );
}

export function RoleChips({ legend, selected, onChange }: { legend: string; selected: string[]; onChange: (roles: string[]) => void }) {
  return (
    <fieldset className={styles.field}>
      <legend className={styles.label}>{legend}</legend>
      <div className={styles.chips}>{TEAM_ROLES.map(role => (
        <label key={role} className={styles.chip}>
          <input type="checkbox" checked={selected.includes(role)}
            onChange={event => onChange(TEAM_ROLES.filter(item => item === role ? event.target.checked : selected.includes(item)))} />
          <Check size={14} strokeWidth={3} aria-hidden="true" />{role}
        </label>
      ))}</div>
    </fieldset>
  );
}

export function Segments<T extends string>({ legend, name, options, value, onChange }: {
  legend: ReactNode; name: string; options: { value: T; label: string }[]; value: T | null; onChange: (value: T) => void;
}) {
  return (
    <fieldset className={styles.field}>
      <legend className={styles.label}>{legend}</legend>
      <div className={styles.segments}>{options.map(option => (
        <label key={option.value} className={styles.segment}>
          <input type="radio" name={name} value={option.value} checked={value === option.value} onChange={() => onChange(option.value)} />{option.label}
        </label>
      ))}</div>
    </fieldset>
  );
}

export function ContactField({ id: contact, value, showError, onChange }: { id: ContactId; value: string; showError: boolean; onChange: (value: string) => void }) {
  const id = useId();
  const { label, prefix } = CONTACTS.find(item => item.id === contact)!;
  const invalid = showError && contactUrl(contact, value) === undefined;
  return (
    <div className={styles.field} data-link={contact}>
      <label htmlFor={id} className={styles.label}>{label}</label>
      <div className={styles.affixed} data-invalid={invalid || undefined}>
        {!/[/:]/.test(value) && <span className={styles.prefix} id={`${id}-prefix`}>{prefix}</span>}
        <input id={id} type="text" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" maxLength={500} value={value}
          aria-invalid={invalid || undefined} aria-describedby={invalid ? `${id}-error` : undefined} placeholder="username"
          onChange={event => onChange(event.target.value)}
          onBlur={() => { const url = contactUrl(contact, value); if (url !== undefined) { const text = contactText(contact, url); if (text !== value) onChange(text); } }} />
      </div>
      {invalid && <p id={`${id}-error`} className={styles.error}>Enter a username or a full link.</p>}
    </div>
  );
}
