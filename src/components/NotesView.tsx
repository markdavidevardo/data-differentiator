import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronUp, FilePlus2, FileText, Redo2, Save, Search, Trash2, Undo2, X } from 'lucide-react';
import { Button } from './ui/Button';
import { Note, noteTitle, searchNotes } from '../utils/notes';
import { findAll } from '../utils/noteFind';
import { exportNotesPdf, exportNotesText } from '../utils/notesExport';
import { TextHistory, emptyTextHistory, recordEdit, redoEdit, undoEdit } from '../utils/textHistory';

interface Draft {
  id: string | null;
  title: string;
  body: string;
}

type Content = Pick<Draft, 'title' | 'body'>;

const BLANK: Draft = { id: null, title: '', body: '' };

const formatDate = (time: number) => new Date(time).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

interface NotesViewProps {
  /** True while the Notes tab is showing, so Ctrl+F only works here. */
  active: boolean;
  notes: Note[];
  onSave: (note: Note) => void;
  onDelete: (ids: string[]) => void;
}

export function NotesView({ active, notes, onSave, onDelete }: NotesViewProps) {
  const [draft, setDraft] = useState<Draft>(BLANK);
  const [history, setHistory] = useState<TextHistory<Content>>(emptyTextHistory);
  const [query, setQuery] = useState('');
  // The note the user asked to open while the current one still has unsaved changes.
  const [pendingOpen, setPendingOpen] = useState<{ id: string | null } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [selection, setSelection] = useState<ReadonlySet<string>>(new Set());
  const [confirmDeleteSelected, setConfirmDeleteSelected] = useState(false);
  const [exporting, setExporting] = useState(false);
  // Deleted notes, so undo can bring them back as pages of their own (never into the open note), and redo can delete them again.
  const [trash, setTrash] = useState<Note[][]>([]);
  const [redoTrash, setRedoTrash] = useState<Note[][]>([]);
  const [message, setMessage] = useState('');
  const messageTimer = useRef<number>(undefined);
  const [findOpen, setFindOpen] = useState(false);
  const [findText, setFindText] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [current, setCurrent] = useState(0);
  const findInput = useRef<HTMLInputElement>(null);
  const textArea = useRef<HTMLTextAreaElement>(null);
  const mirror = useRef<HTMLDivElement>(null);
  const selectAll = useRef<HTMLInputElement>(null);
  const savedTimer = useRef<number>(undefined);

  const saved = notes.find(note => note.id === draft.id);
  const hasText = (draft.title + draft.body).trim() !== '';
  const dirty = saved ? saved.title !== draft.title || saved.body !== draft.body : hasText;
  const visibleNotes = useMemo(() => searchNotes(notes, query), [notes, query]);
  // Ignores notes that were deleted since they were ticked.
  const selected = useMemo(() => notes.filter(note => selection.has(note.id)), [notes, selection]);
  const allVisibleSelected = visibleNotes.length > 0 && visibleNotes.every(note => selection.has(note.id));
  const exportList = selected.length > 0 ? selected : visibleNotes;

  const matches = useMemo(
    () => (findOpen ? findAll(draft.body, findText, matchCase) : []),
    [findOpen, draft.body, findText, matchCase],
  );
  const matchIndex = matches.length ? Math.min(current, matches.length - 1) : 0;

  useEffect(() => {
    if (!active) return;
    const onFind = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'f') return;
      e.preventDefault();
      const area = textArea.current;
      const picked = area && document.activeElement === area ? area.value.slice(area.selectionStart, area.selectionEnd) : '';
      if (picked && picked.length < 80 && !picked.includes('\n')) setFindText(picked);
      setFindOpen(true);
      setCurrent(0);
      requestAnimationFrame(() => findInput.current?.select());
    };
    window.addEventListener('keydown', onFind);
    return () => window.removeEventListener('keydown', onFind);
  }, [active]);

  // Scroll the current match into the middle of the text box.
  useLayoutEffect(() => {
    const area = textArea.current;
    const mark = mirror.current?.querySelector<HTMLElement>('mark.current');
    if (!area || !mark) return;
    const top = mark.offsetTop;
    if (top < area.scrollTop || top > area.scrollTop + area.clientHeight - 48) area.scrollTop = top - area.clientHeight / 2;
    if (mirror.current) mirror.current.scrollTop = area.scrollTop;
  }, [matchIndex, matches, findText, findOpen]);

  const step = (direction: 1 | -1) => {
    if (matches.length) setCurrent((matchIndex + direction + matches.length) % matches.length);
  };

  const closeFind = () => {
    setFindOpen(false);
    textArea.current?.focus();
  };

  const highlighted = useMemo(() => {
    if (!findOpen || matches.length === 0) return null;
    const parts: React.ReactNode[] = [];
    let at = 0;
    matches.forEach((start, i) => {
      parts.push(draft.body.slice(at, start));
      parts.push(<mark key={start} className={i === matchIndex ? 'current' : undefined}>{draft.body.slice(start, start + findText.length)}</mark>);
      at = start + findText.length;
    });
    parts.push(draft.body.slice(at), '\n');
    return parts;
  }, [findOpen, matches, matchIndex, draft.body, findText]);

  useEffect(() => {
    setCurrent(0);
  }, [draft.id]);

  useEffect(() => {
    if (selectAll.current) selectAll.current.indeterminate = selected.length > 0 && !allVisibleSelected;
  }, [selected.length, allVisibleSelected]);

  const toggleSelected = (id: string) => {
    setConfirmDeleteSelected(false);
    setSelection(current => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    setConfirmDeleteSelected(false);
    setSelection(current => {
      const next = new Set(current);
      for (const note of visibleNotes) {
        if (allVisibleSelected) next.delete(note.id);
        else next.add(note.id);
      }
      return next;
    });
  };

  const tell = (text: string) => {
    setMessage(text);
    window.clearTimeout(messageTimer.current);
    messageTimer.current = window.setTimeout(() => setMessage(''), 3500);
  };

  const deleteSelected = () => {
    const ids = selected.map(note => note.id);
    setTrash(stack => [...stack, selected]);
    setRedoTrash([]);
    onDelete(ids);
    if (draft.id && ids.includes(draft.id)) show(null);
    setSelection(new Set());
    setConfirmDeleteSelected(false);
  };

  const exportNotes = async (format: 'pdf' | 'txt') => {
    if (exportList.length === 0) return;
    setExporting(true);
    try {
      if (format === 'pdf') await exportNotesPdf(exportList);
      else exportNotesText(exportList);
    } catch (error) {
      console.error('Notes export failed', error);
    } finally {
      setExporting(false);
    }
  };

  const show = (id: string | null, source: readonly Note[] = notes) => {
    const note = source.find(item => item.id === id);
    setDraft(note ? { id: note.id, title: note.title, body: note.body } : BLANK);
    setHistory(emptyTextHistory());
    setPendingOpen(null);
    setConfirmDelete(false);
  };

  const open = (id: string | null) => {
    if (id === draft.id && id !== null) return;
    if (dirty) setPendingOpen({ id });
    else show(id);
  };

  const edit = (change: Partial<Content>) => {
    setHistory(current => recordEdit(current, { title: draft.title, body: draft.body }, Date.now()));
    setDraft(current => ({ ...current, ...change }));
    setJustSaved(false);
  };

  const undo = () => {
    const step = undoEdit(history, { title: draft.title, body: draft.body });
    if (step) {
      setHistory(step.history);
      setDraft(current => ({ ...current, ...step.value }));
      return;
    }
    // Nothing left to undo in this note: bring back the notes deleted last.
    const restored = trash[trash.length - 1];
    if (!restored) return;
    setTrash(stack => stack.slice(0, -1));
    setRedoTrash(stack => [...stack, restored]);
    restored.forEach(onSave);
    const count = restored.length;
    // Only an empty page is replaced; an open note with text is left exactly as it is.
    if (!hasText && !draft.id) show(restored[0].id, restored);
    tell(`Brought back ${count === 1 ? `“${noteTitle(restored[0])}”` : `${count} notes`}.`);
  };

  const redo = () => {
    const step = redoEdit(history, { title: draft.title, body: draft.body });
    if (step) {
      setHistory(step.history);
      setDraft(current => ({ ...current, ...step.value }));
      return;
    }
    const again = redoTrash[redoTrash.length - 1];
    if (!again) return;
    setRedoTrash(stack => stack.slice(0, -1));
    setTrash(stack => [...stack, again]);
    const ids = again.map(note => note.id);
    onDelete(ids);
    if (draft.id && ids.includes(draft.id)) show(null);
    tell(`Deleted ${again.length === 1 ? `“${noteTitle(again[0])}”` : `${again.length} notes`} again.`);
  };

  const save = () => {
    if (!hasText) return false;
    const id = draft.id ?? `note_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    onSave({ id, title: draft.title.trim(), body: draft.body, updatedAt: Date.now() });
    setDraft(current => ({ ...current, id, title: current.title.trim() }));
    setJustSaved(true);
    window.clearTimeout(savedTimer.current);
    savedTimer.current = window.setTimeout(() => setJustSaved(false), 2000);
    return true;
  };

  const remove = () => {
    if (saved) {
      setTrash(stack => [...stack, [saved]]);
      setRedoTrash([]);
    }
    if (draft.id) onDelete([draft.id]);
    show(null);
  };

  // Undo and redo also work when focus is on the list or the page, for example right after deleting a note.
  const shortcut = useRef({ undo, redo });
  shortcut.current = { undo, redo };
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('.note-editor, input, textarea')) return;
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) shortcut.current.undo();
      else if (key === 'y' || (key === 'z' && e.shiftKey)) shortcut.current.redo();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    const key = e.key.toLowerCase();
    if (key === 's') save();
    else if (key === 'z' && !e.shiftKey) undo();
    else if (key === 'y' || (key === 'z' && e.shiftKey)) redo();
    else return;
    e.preventDefault();
  };

  return (
    <div className="notes-layout">
      <aside className="notes-list" aria-label="Saved notes">
        <div className="notes-list-head">
          <div className="notes-search">
            <Search size={15} />
            <input value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => e.key === 'Escape' && setQuery('')} placeholder="Search notes" aria-label="Search notes" />
            {query && (
              <Button onClick={() => setQuery('')} aria-label="Clear search" title="Clear search"><X size={14} /></Button>
            )}
          </div>
          <Button className="primary-action" onClick={() => open(null)}><FilePlus2 size={16} />New</Button>
        </div>
        <div className="notes-bulk">
          <label>
            <input ref={selectAll} type="checkbox" checked={allVisibleSelected} disabled={visibleNotes.length === 0} onChange={toggleSelectAll} />
            {selected.length > 0 ? `${selected.length} selected` : 'Select all'}
          </label>
          <div>
            <Button
              className="text-action"
              disabled={exportList.length === 0 || exporting}
              onClick={() => exportNotes('pdf')}
              title={`Export ${exportList.length} ${selected.length ? 'selected' : ''} as PDF`}
            >
              <FileText size={14} />PDF
            </Button>
            <Button
              className="text-action"
              disabled={exportList.length === 0 || exporting}
              onClick={() => exportNotes('txt')}
              title={`Export ${exportList.length} ${selected.length ? 'selected' : ''} as a text file`}
            >
              <FileText size={14} />TXT
            </Button>
            <Button className="icon-button" disabled={selected.length === 0} onClick={() => setConfirmDeleteSelected(true)} title="Delete selected notes" aria-label="Delete selected notes">
              <Trash2 size={16} />
            </Button>
          </div>
        </div>
        {confirmDeleteSelected && (
          <div className="notes-confirm" role="alert">
            <span>Delete {selected.length} {selected.length === 1 ? 'note' : 'notes'}?</span>
            <div>
              <Button className="text-action" onClick={() => setConfirmDeleteSelected(false)}>Cancel</Button>
              <Button className="danger-action" onClick={deleteSelected}>Delete</Button>
            </div>
          </div>
        )}
        <div className="notes-items">
          {visibleNotes.length === 0 ? (
            <p className="notes-empty">{notes.length === 0 ? 'No saved notes yet.' : 'No notes match your search.'}</p>
          ) : (
            visibleNotes.map(note => (
              <div key={note.id} className="note-row">
                <input type="checkbox" checked={selection.has(note.id)} onChange={() => toggleSelected(note.id)} aria-label={`Select ${noteTitle(note)}`} />
                <Button className="note-item" aria-current={note.id === draft.id} onClick={() => open(note.id)}>
                  <strong>{noteTitle(note)}</strong>
                  <span>{note.body.replace(/\s+/g, ' ').trim().slice(0, 80) || 'No text'}</span>
                  <small>{formatDate(note.updatedAt)}</small>
                </Button>
              </div>
            ))
          )}
        </div>
        <div className="notes-count">{notes.length} {notes.length === 1 ? 'note' : 'notes'}</div>
      </aside>

      <section className="note-editor" onKeyDown={onKeyDown}>
        <div className="note-toolbar">
          <input
            className="note-title"
            value={draft.title}
            onChange={e => edit({ title: e.target.value })}
            placeholder="Note name"
            aria-label="Note name"
          />
          <div className="note-tools">
            <Button className="icon-button" onClick={undo} disabled={history.past.length === 0 && trash.length === 0} title={history.past.length === 0 && trash.length > 0 ? 'Bring back the deleted note (Ctrl+Z)' : 'Undo (Ctrl+Z)'} aria-label="Undo note edit"><Undo2 size={18} /></Button>
            <Button className="icon-button" onClick={redo} disabled={history.future.length === 0 && redoTrash.length === 0} title="Redo (Ctrl+Y)" aria-label="Redo note edit"><Redo2 size={18} /></Button>
            {saved && (
              confirmDelete ? (
                <>
                  <Button className="text-action" onClick={() => setConfirmDelete(false)}>Cancel</Button>
                  <Button className="danger-action" onClick={remove}>Delete</Button>
                </>
              ) : (
                <Button className="icon-button" onClick={() => setConfirmDelete(true)} title="Delete note" aria-label="Delete note"><Trash2 size={18} /></Button>
              )
            )}
            <Button className="primary-action" onClick={save} disabled={!hasText || (!dirty && !!saved)} title="Save (Ctrl+S)">
              {justSaved ? <Check size={16} /> : <Save size={16} />}{justSaved ? 'Saved' : 'Save'}
            </Button>
          </div>
        </div>

        {pendingOpen && (
          <div className="note-confirm" role="alert">
            <span>This note has unsaved changes.</span>
            <div>
              <Button className="text-action" onClick={() => setPendingOpen(null)}>Keep editing</Button>
              <Button className="text-action" onClick={() => show(pendingOpen.id)}>Discard</Button>
              <Button className="primary-action" onClick={() => save() && show(pendingOpen.id)}>Save and continue</Button>
            </div>
          </div>
        )}

        {findOpen && (
          <div className="note-find" role="search">
            <input
              ref={findInput}
              autoFocus
              value={findText}
              placeholder="Find in this note"
              aria-label="Find in this note"
              onChange={e => {
                setFindText(e.target.value);
                setCurrent(0);
              }}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  step(e.shiftKey ? -1 : 1);
                } else if (e.key === 'Escape') {
                  e.stopPropagation();
                  closeFind();
                }
              }}
            />
            <span className={`note-find-count${findText && !matches.length ? ' none' : ''}`} aria-live="polite">
              {findText ? (matches.length ? `${matchIndex + 1} of ${matches.length}` : 'No results') : ''}
            </span>
            <button type="button" className={matchCase ? 'on' : undefined} aria-pressed={matchCase} title="Match case" onClick={() => setMatchCase(value => !value)}>Aa</button>
            <button type="button" title="Previous (Shift+Enter)" aria-label="Previous match" onClick={() => step(-1)}><ChevronUp size={16} /></button>
            <button type="button" title="Next (Enter)" aria-label="Next match" onClick={() => step(1)}><ChevronDown size={16} /></button>
            <button type="button" title="Close (Esc)" aria-label="Close find" onClick={closeFind}><X size={16} /></button>
          </div>
        )}

        <div className="note-body">
          <div ref={mirror} className="note-mirror" aria-hidden>{highlighted}</div>
          <textarea
            ref={textArea}
            className="note-text"
            value={draft.body}
            onChange={e => edit({ body: e.target.value })}
            onScroll={e => {
              if (mirror.current) mirror.current.scrollTop = e.currentTarget.scrollTop;
            }}
            placeholder="Start typing your note…"
            aria-label="Note text"
            spellCheck
          />
        </div>
        <div className="note-status">
          <span>{message || `${draft.body.length} characters`}</span>
          <span>{dirty ? 'Unsaved changes' : saved ? `Saved ${formatDate(saved.updatedAt)}` : 'Empty note'}</span>
        </div>
      </section>
    </div>
  );
}
