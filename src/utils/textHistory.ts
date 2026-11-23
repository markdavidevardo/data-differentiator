/** Undo and redo for one piece of text. Quick typing collapses into a single step. */
export interface TextHistory<T> {
  past: T[];
  future: T[];
  lastEditAt: number;
}

const MERGE_WINDOW_MS = 800;
const MAX_STEPS = 200;

export const emptyTextHistory = <T>(): TextHistory<T> => ({ past: [], future: [], lastEditAt: 0 });

/** Call with the value from before the edit. */
export function recordEdit<T>(history: TextHistory<T>, before: T, now: number): TextHistory<T> {
  const merge = history.past.length > 0 && now - history.lastEditAt < MERGE_WINDOW_MS;
  return {
    past: merge ? history.past : [...history.past, before].slice(-MAX_STEPS),
    future: [],
    lastEditAt: now,
  };
}

export function undoEdit<T>(history: TextHistory<T>, current: T): { history: TextHistory<T>; value: T } | null {
  if (history.past.length === 0) return null;
  const value = history.past[history.past.length - 1];
  return { value, history: { past: history.past.slice(0, -1), future: [current, ...history.future], lastEditAt: 0 } };
}

export function redoEdit<T>(history: TextHistory<T>, current: T): { history: TextHistory<T>; value: T } | null {
  if (history.future.length === 0) return null;
  const [value, ...future] = history.future;
  return { value, history: { past: [...history.past, current], future, lastEditAt: 0 } };
}
