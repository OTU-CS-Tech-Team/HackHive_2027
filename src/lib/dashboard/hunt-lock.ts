/**
 * Client + server shared rule for the scavenger-hunt time gate.
 * Admins always bypass. Everyone else waits until `opensAtMs`.
 */
export function huntIsLocked(opensAtMs: number, nowMs: number, effectiveAdmin: boolean): boolean {
  if (effectiveAdmin) return false;
  return nowMs < opensAtMs;
}
