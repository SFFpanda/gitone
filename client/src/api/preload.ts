/**
 * Hands a set of parameters from the shared-experiment page to a simulator.
 *
 * sessionStorage, not the URL: the parameter sets are long, and this keeps
 * the simulator routes clean. The value is removed as soon as it is read,
 * so a later visit to the same simulator starts from its own defaults.
 */

const key = (simulatorId: string) => `physiolab.preload.${simulatorId}`;

export type Params = Record<string, number | string | boolean>;

export function stashPreload(simulatorId: string, params: Params) {
  try {
    sessionStorage.setItem(key(simulatorId), JSON.stringify(params));
  } catch {
    // Private browsing can refuse storage; the link still opens the simulator.
  }
}

export function takePreload(simulatorId: string): Params | null {
  try {
    const raw = sessionStorage.getItem(key(simulatorId));
    if (!raw) return null;
    sessionStorage.removeItem(key(simulatorId));
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return parsed as Params;
  } catch {
    return null;
  }
}

/** `aorticValve` -> `Aortic valve`, for showing a saved setup as a table. */
export function labelFor(k: string): string {
  const spaced = k.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/_/g, ' ');
  return spaced.charAt(0).toUpperCase() + spaced.slice(1).toLowerCase();
}
