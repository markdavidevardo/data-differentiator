import { useEffect, useState } from 'react';
import { NOTES_KEY, loadNotes } from './notes';

/** The saved notes, written to storage whenever they change. */
export function useNotes() {
  const [notes, setNotes] = useState(loadNotes);

  useEffect(() => {
    try {
      localStorage.setItem(NOTES_KEY, JSON.stringify(notes));
    } catch (error) {
      console.error('Notes save failed', error);
    }
  }, [notes]);

  return [notes, setNotes] as const;
}
