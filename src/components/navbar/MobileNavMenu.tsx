import Link from "next/link";
import { ChapterLink } from "@/components/navbar/ChapterParts";
import styles from "./MobileNavMenu.module.css";

type NavLink = {
  href: string;
  label: string;
};

export default function MobileNavMenu({
  links,
  accountLinks = [],
}: {
  links: readonly NavLink[];
  accountLinks?: readonly NavLink[];
}) {
  return (
    // Signed in, the bar's link row is wider, so the menu stays to a wider screen (the CSS).
    <details data-mobile-menu data-signed-in={accountLinks.length > 0 || undefined} className={styles.menu}>
      <summary
        aria-label="Toggle navigation menu"
        aria-controls="mobile-page-navigation"
        className={styles.toggle}
      >
        <span className={styles.bar} />
        <span className={styles.bar} />
        <span className={styles.bar} />
      </summary>
      <button
        type="button"
        aria-label="Close navigation menu"
        data-mobile-nav-close
        className={styles.backdrop}
      />
      <nav
        id="mobile-page-navigation"
        aria-label="Navigation menu"
        data-mobile-page-navigation
        className={styles.drawer}
      >
        <div data-section-links className={styles.sectionLinks}>
          {links.map((link) => (
            <ChapterLink
              key={link.href}
              href={link.href}
              className={styles.link}
            >
              {link.label}
            </ChapterLink>
          ))}
        </div>
        {accountLinks.length > 0 && (
          <div className={styles.accountLinks} role="group" aria-label="Account">
            {accountLinks.map((link) => (
              <Link key={link.href} href={link.href} className={styles.link}>
                {link.label}
              </Link>
            ))}
          </div>
        )}
      </nav>
    </details>
  );
}
