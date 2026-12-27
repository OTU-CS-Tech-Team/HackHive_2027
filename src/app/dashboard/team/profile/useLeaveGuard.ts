'use client';
import { useEffect, useState } from 'react';

/** Holds in-app link clicks and warns before a reload or tab close while there are unsaved changes. */
export function useLeaveGuard(dirty: boolean) {
  const [held, setHeld] = useState<HTMLAnchorElement | null>(null);
  useEffect(() => {
    if (!dirty) return;
    const onUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest?.('a[href]');
      if (!(anchor instanceof HTMLAnchorElement) || (anchor.target && anchor.target !== '_self') || anchor.hasAttribute('download')) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin || (url.hash && url.pathname + url.search === window.location.pathname + window.location.search)) return;
      event.preventDefault();
      event.stopPropagation();
      setHeld(anchor);
    };
    window.addEventListener('beforeunload', onUnload);
    // DashboardFrame switches panels from a capture listener on document. Window runs before it.
    window.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', onUnload);
      window.removeEventListener('click', onClick, true);
    };
  }, [dirty]);
  return { held, release: () => setHeld(null) };
}
