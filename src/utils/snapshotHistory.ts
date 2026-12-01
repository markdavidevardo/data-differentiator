/** Undo and redo for any value kept as whole snapshots. Quick repeats of one action become one step. */
export interface HistoryEntry<T> {
  label: string;
  snapshot: T;
  at: number;
  key?: string;
}

export interface SnapshotHistory<T> {
  past: HistoryEntry<T>[];
  future: HistoryEntry<T>[];
}

export const HISTORY_LIMIT = 100;
const MERGE_WINDOW_MS = 1200;

export const emptyHistory = <T>(): SnapshotHistory<T> => ({ past: [], future: [] });

/** Call with the value from before the change. */
export function recordSnapshot<T>(
  history: SnapshotHistory<T>,
  before: T,
  label: string,
  now = Date.now(),
  key?: string,
): SnapshotHistory<T> {
  const last = history.past[history.past.length - 1];
  // Only changes given the same key merge; two separate actions never do, even with the same label.
  if (last && key !== undefined && last.key === key && now - last.at < MERGE_WINDOW_MS) {
    const past = [...history.past];
    past[past.length - 1] = { ...last, at: now };
    return { past, future: [] };
  }
  return { past: [...history.past, { label, snapshot: before, at: now, key }].slice(-HISTORY_LIMIT), future: [] };
}

export interface HistoryStep<T> {
  history: SnapshotHistory<T>;
  restore: T;
  label: string;
}

export function undoSnapshot<T>(history: SnapshotHistory<T>, current: T, now = Date.now()): HistoryStep<T> | null {
  const entry = history.past[history.past.length - 1];
  if (!entry) return null;
  return {
    history: {
      past: history.past.slice(0, -1),
      future: [{ label: entry.label, snapshot: current, at: now }, ...history.future].slice(0, HISTORY_LIMIT),
    },
    restore: entry.snapshot,
    label: entry.label,
  };
}

export function redoSnapshot<T>(history: SnapshotHistory<T>, current: T): HistoryStep<T> | null {
  const entry = history.future[0];
  if (!entry) return null;
  return {
    history: {
      // at: 0 stops a redone step from merging with the next change.
      past: [...history.past, { label: entry.label, snapshot: current, at: 0 }].slice(-HISTORY_LIMIT),
      future: history.future.slice(1),
    },
    restore: entry.snapshot,
    label: entry.label,
  };
}
