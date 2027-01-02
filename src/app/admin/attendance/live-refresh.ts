const DELAY = 300; // groups a burst of changes into one refetch
const ECHO_WINDOW = 5000;

/**
 * Refetches the list when another desk changes it. This desk's own changes come back
 * over realtime too, but their action already re-rendered the page, so those are skipped.
 * The echo can land before or after the action's response; `mine` handles both.
 */
export function createLiveRefresh(refresh: () => void) {
  const pending = new Set<string>();
  const own = new Map<string, number>(); // change -> when to stop expecting its echo
  let timer: ReturnType<typeof setTimeout> | undefined;

  const cancel = () => {
    clearTimeout(timer);
    pending.clear();
  };

  return {
    cancel,
    changed(change: string) {
      const until = own.get(change);
      own.delete(change);
      if (until && Date.now() < until) return;
      pending.add(change);
      clearTimeout(timer);
      timer = setTimeout(() => {
        pending.clear();
        refresh();
      }, DELAY);
    },
    mine(change: string) {
      if (!pending.delete(change)) own.set(change, Date.now() + ECHO_WINDOW);
      else if (!pending.size) clearTimeout(timer);
    },
  };
}
