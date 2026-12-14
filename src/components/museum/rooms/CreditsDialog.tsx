"use client";

import { MUSEUM_MODEL_CREDITS } from "./modelCredits";
import styles from "./ThreeRoomsScreen.module.css";

export default function CreditsDialog({ id }: { id: string }) {
  return (
    <div id={id} className={styles.creditsDialog} role="region" aria-label="Model credits">
      <h2>Model credits</h2>
      <ul className={styles.creditsList}>
        {MUSEUM_MODEL_CREDITS.map((credit) => (
          <li key={`${credit.name}-${credit.author}`}>
            <strong>{credit.name}</strong>
            {" — "}
            {credit.author}
            {credit.sourceUrl ? (
              <>
                {" · "}
                <a href={credit.sourceUrl} target="_blank" rel="noopener noreferrer">
                  source
                </a>
              </>
            ) : null}
            <span className={styles.creditsMeta}>
              {credit.licence}
              {" · "}
              {credit.status === "shipped" ? "shipped GLB" : "coded stand-in"}
              {credit.licence.toLowerCase().includes("cc-by") ? " · attribution required" : ""}
              {credit.notes ? ` · ${credit.notes}` : ""}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
