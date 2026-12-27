'use client';
import { type Ref } from 'react';
import styles from './discoverability.module.css';

export function DiscoverabilitySwitch({ checked, onToggle, busy = false, unavailable = false, state, describedBy, ref }: {
  checked: boolean; onToggle: () => void; busy?: boolean; unavailable?: boolean; state?: string; describedBy?: string; ref?: Ref<HTMLButtonElement>;
}) {
  return (
    <button ref={ref} type="button" role="switch" aria-checked={checked} aria-label="Discoverability" aria-busy={busy || undefined}
      aria-disabled={unavailable || undefined} aria-describedby={describedBy} className={styles.switch}
      onClick={() => { if (!busy && !unavailable) onToggle(); }}>
      <span className={styles.switchState}>{state ?? (checked ? 'Visible' : 'Hidden')}</span>
      <span className={styles.track} aria-hidden="true"><span className={styles.thumb} /></span>
    </button>
  );
}
