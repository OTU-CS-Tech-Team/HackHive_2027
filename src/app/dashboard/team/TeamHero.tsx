import styles from './team.module.css';

export function TeamHero() {
  return (
    <header className={styles.pageHead}>
      <h1 className={styles.pageTitle}>Hacker hub</h1>
      <p className={styles.pageSubtitle}>Find teammates or a team to join.</p>
    </header>
  );
}
