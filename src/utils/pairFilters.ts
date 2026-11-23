import type { DataEntry, MatchedPair } from './matcher';

/** True when every value in the row is zero or missing. */
export function isZeroValuePair(pair: MatchedPair): boolean {
  return [pair.row1Record, pair.row2Record].every(record => !record || !record.contribution);
}

/** Marks belong to entries, so they survive when two entries are matched or split apart. */
export function pairEntryIds(pair: MatchedPair): string[] {
  return [pair.row1Record?.id, pair.row2Record?.id].filter((id): id is string => !!id);
}

export function isPairMarked(pair: MatchedPair, marked: ReadonlySet<string>): boolean {
  return pairEntryIds(pair).some(id => marked.has(id));
}

/** Marks the given entries, or unmarks all of them if any is already marked. */
export function toggleMarks(markedIds: readonly string[], ids: readonly string[]): string[] {
  const marked = new Set(markedIds);
  const unmark = ids.some(id => marked.has(id));
  for (const id of ids) {
    if (unmark) marked.delete(id);
    else marked.add(id);
  }
  return [...marked];
}

/** Drops marks of entries that no longer exist. */
export function pruneMarks(markedIds: readonly string[], ...lists: DataEntry[][]): string[] {
  const alive = new Set(lists.flatMap(list => list.map(entry => entry.id)));
  return markedIds.filter(id => alive.has(id));
}
