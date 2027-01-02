'use client';
import type { ListingField } from '@/lib/team/profiles';
import { DiscoverabilitySwitch } from '../DiscoverabilitySwitch';
import styles from './editor.module.css';

const CELLS: { field: ListingField; label: string }[] = [
  { field: 'name', label: 'Name' }, { field: 'idea', label: 'Idea' }, { field: 'skills', label: 'Skills' },
  { field: 'goal', label: 'Goal' }, { field: 'contact', label: 'Contact' },
];

export function DiscoverabilityCard({ visible, live, hasTeam, missing, onToggle, onJump }: {
  visible: boolean; live: boolean; hasTeam: boolean; missing: ListingField[]; onToggle: () => void; onJump: (field: ListingField) => void;
}) {
  return (
    <section className={styles.discover} aria-labelledby="discoverability-heading">
      <div className={styles.discoverHead}>
        <h2 id="discoverability-heading">Discoverability</h2>
        <DiscoverabilitySwitch checked={visible} unavailable={hasTeam} describedBy="discoverability-summary" onToggle={onToggle} />
      </div>
      <ul className={styles.cells}>{CELLS.map(({ field, label }) => {
        const done = !missing.includes(field);
        return (
          <li key={field}>
            <button type="button" className={styles.cell} data-done={done || undefined} aria-label={`${label}, ${done ? 'done' : 'missing'}`} onClick={() => onJump(field)}>
              <svg width="30" height="34" viewBox="0 0 30 34" aria-hidden="true">
                <path className={styles.hex} d="M15 1.5 28 9v16l-13 7.5L2 25V9Z" strokeWidth="2" strokeLinejoin="round" />
                {done && <path d="m9.5 17.5 4 4 7.5-8.5" fill="none" stroke="#29251c" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />}
              </svg>
              <span aria-hidden="true">{label}</span>
            </button>
          </li>
        );
      })}</ul>
      <p id="discoverability-summary" className={styles.summary}>
        {hasTeam ? "You're on a team, so your profile stays hidden." : live ? 'Visible to other hackers' : readiness(missing)}
      </p>
    </section>
  );
}

export function readiness(missing: ListingField[]) {
  return missing.length ? `${missing.length} left before you can go visible` : 'Ready to go visible';
}
