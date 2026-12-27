'use client';
import { X } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { addTags, MAX_TAG_LENGTH, MAX_TAGS, tagProblem } from '@/lib/team/tag-input';
import styles from './editor.module.css';

export function TagInput({ label, noun, placeholder, tags, text, onChange, announce }: {
  label: string; noun: string; placeholder: string; tags: string[]; text: string;
  onChange: (tags: string[], text: string) => void; announce: (message: string) => void;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const full = tags.length >= MAX_TAGS;

  const commit = (value: string) => {
    if (!value.trim()) { if (value) onChange(tags, ''); return; }
    const result = addTags(tags, value);
    const issue = tagProblem(result, noun);
    const added = result.tags.slice(tags.length);
    setProblem(issue);
    announce([added.length ? `Added ${added.join(', ')}.` : '', issue ?? ''].filter(Boolean).join(' '));
    onChange(result.tags, '');
  };
  const buttons = () => [...(list.current?.querySelectorAll('button') ?? [])];
  const remove = (tag: string) => {
    const index = tags.indexOf(tag);
    const next = buttons()[index + 1];
    setProblem(null);
    announce(`Removed ${tag}.`);
    onChange(tags.filter(item => item !== tag), text);
    // Each tag is keyed by its text, so the next button survives this removal.
    (next ?? input.current)?.focus();
  };

  return (
    <div className={styles.field}>
      <div className={styles.labelRow}><label htmlFor={id} className={styles.label}>{label}</label><span className={styles.counter}>{tags.length}/{MAX_TAGS}</span></div>
      <div className={styles.tagBox} onClick={event => { if (event.target === event.currentTarget) input.current?.focus(); }}>
        {!!tags.length && <ul ref={list} className={styles.tagList}>{tags.map(tag => (
          <li key={tag} className={styles.tag}><span>{tag}</span>
            <button type="button" aria-label={`Remove ${tag}`} onClick={() => remove(tag)}
              onKeyDown={event => { if (event.key === 'Backspace' || event.key === 'Delete') { event.preventDefault(); remove(tag); } }}><X size={14} aria-hidden="true" /></button>
          </li>
        ))}</ul>}
        <input id={id} ref={input} type="text" value={text} maxLength={MAX_TAG_LENGTH} readOnly={full} autoComplete="off" enterKeyHint="done"
          placeholder={tags.length ? undefined : placeholder} aria-describedby={`${id}-help`}
          onChange={event => {
            // Phone keyboards often report no key, so commas are caught here too.
            if (event.target.value.includes(',')) commit(event.target.value);
            else { setProblem(null); onChange(tags, event.target.value); }
          }}
          onKeyDown={event => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === 'Enter' || event.key === ',') { event.preventDefault(); commit(text); }
            else if (event.key === 'Backspace' && !text && tags.length) { event.preventDefault(); buttons().at(-1)?.focus(); }
          }}
          onPaste={event => {
            const pasted = event.clipboardData.getData('text');
            if (full || (!/[,\r\n]/.test(pasted) && text.length + pasted.length <= MAX_TAG_LENGTH)) return;
            event.preventDefault();
            const { selectionStart, selectionEnd } = event.currentTarget;
            commit(text.slice(0, selectionStart ?? text.length) + pasted + text.slice(selectionEnd ?? text.length));
          }}
          onBlur={() => commit(text)} />
      </div>
      <p id={`${id}-help`} className={styles.help}>{problem ?? (full ? `${MAX_TAGS} of ${MAX_TAGS}. Remove one to add another.` : 'Press Enter or comma after each one.')}</p>
    </div>
  );
}
