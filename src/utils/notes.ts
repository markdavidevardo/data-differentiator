export const NOTES_KEY = 'data_differentiator_notes';

export interface Note {
  id: string;
  title: string;
  body: string;
  updatedAt: number;
}

/** Keeps the usable notes from stored data or a backup file. */
export function parseNotes(value: unknown): Note[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is Note => !!item && typeof item.id === 'string' && typeof item.title === 'string' && typeof item.body === 'string')
    .map(({ id, title, body, updatedAt }) => ({ id, title, body, updatedAt: Number.isFinite(updatedAt) ? updatedAt : 0 }));
}

export function loadNotes(): Note[] {
  try {
    return parseNotes(JSON.parse(localStorage.getItem(NOTES_KEY) ?? '[]'));
  } catch {
    return [];
  }
}

/** The title, or the first line of the note when it has none. */
export function noteTitle(note: Pick<Note, 'title' | 'body'>): string {
  return note.title.trim() || note.body.trim().split('\n')[0].slice(0, 60) || 'Untitled note';
}

/** Matching notes, newest first. */
export function searchNotes(notes: readonly Note[], query: string): Note[] {
  const q = query.trim().toLowerCase();
  return notes
    .filter(note => !q || `${note.title}\n${note.body}`.toLowerCase().includes(q))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}
