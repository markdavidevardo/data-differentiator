import React, { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AlignCenter, AlignLeft, AlignRight, Baseline, ChevronDown, FileSpreadsheet, FileText, Minus, PaintBucket, Plus, Redo2, Ruler, Search, SquarePlus, Table2, Trash2, Undo2 } from 'lucide-react';
import { Button } from './ui/Button';
import { ArchivedSheets, FindBar, SheetTabs } from './RegistryParts';
import { ColourPalette, ContextMenu, DEFAULT_FILL, DEFAULT_FONT, ItemList, type MenuAction, type MenuItem, type MenuKind } from './RegistryMenus';
import {
  LIMITS, archiveSheet, blankSheet, cellKey, duplicateSheet, clampHeight, clampWidth, deleteColumns, deleteRows, findCells, insertColumn, insertRows, moveSheet,
  parseTsv, pasteBlock, readableOn, renameColumn, resetSheet, restoreSheet, resizeColumns, resizeRows, setAligns, setCells, setFills, setFonts, toTsv,
  type Align, type CellEdit, type RegistryData, type RegistrySheet,
} from '../utils/registry';
import { emptyHistory, recordSnapshot, redoSnapshot, undoSnapshot, type SnapshotHistory } from '../utils/snapshotHistory';
import { exportRegistryCsv, exportRegistryPdf } from '../utils/registryExport';

/* ------------------------------------------------------------- selection */

interface Selection {
  /** Where the selection started (the active cell) and where it ends. */
  ar: number;
  ac: number;
  fr: number;
  fc: number;
  mode: 'cell' | 'row' | 'column';
}

const cellSelection = (r: number, c: number): Selection => ({ ar: r, ac: c, fr: r, fc: c, mode: 'cell' });
type Move = 'down' | 'up' | 'right' | 'left' | 'none';
type Resize = { kind: 'column' | 'row'; ids: string[]; size: number };

const ROW_HEADER_WIDTH = 44;
const HEADER_HEIGHT = 28;
const ZOOMS = [0.5, 0.67, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];
const RECENT_KEY = 'hopia_registry_recent_fills';
const RECENT_FONTS_KEY = 'hopia_registry_recent_fonts';
const ZOOM_KEY = 'hopia_registry_zoom';

const readStored = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
};
const writeStored = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* A full or blocked store only means the choice is not remembered. */
  }
};

let measureContext: CanvasRenderingContext2D | null | undefined;
/** The width the text needs, for Excel's "fit the column to its contents". */
const textWidth = (value: string, bold = false) => {
  if (measureContext === undefined) measureContext = document.createElement('canvas').getContext('2d');
  if (!measureContext) return value.length * 7;
  measureContext.font = `${bold ? 600 : 400} 13px ${getComputedStyle(document.body).fontFamily}`;
  return Math.max(...value.split('\n').map(line => measureContext!.measureText(line).width));
};

/* ------------------------------------------------------------------ cell */

interface CellProps {
  r: number;
  c: number;
  text: string;
  height: number;
  bg?: string;
  ink?: string;
  align?: Align;
  inRange: boolean;
  focus: boolean;
  match: 0 | 1 | 2;
  editing: boolean;
  seed?: string;
  onFinish: (value: string, move: Move, cancel: boolean) => void;
}

const Editor = ({ initial, align, onFinish }: { initial: string; align?: Align; onFinish: CellProps['onFinish'] }) => {
  const area = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = area.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, []);
  return (
    <textarea
      ref={area}
      className="reg-editor"
      defaultValue={initial}
      aria-label="Cell text"
      style={align ? { textAlign: align } : undefined}
      onBlur={e => onFinish(e.currentTarget.value, 'none', false)}
      onKeyDown={e => {
        e.stopPropagation();
        const value = e.currentTarget.value;
        if (e.key === 'Enter' && e.altKey) {
          e.preventDefault();
          e.currentTarget.setRangeText('\n', e.currentTarget.selectionStart, e.currentTarget.selectionEnd, 'end');
        } else if (e.key === 'Enter') {
          e.preventDefault();
          onFinish(value, e.shiftKey ? 'up' : 'down', false);
        } else if (e.key === 'Tab') {
          e.preventDefault();
          onFinish(value, e.shiftKey ? 'left' : 'right', false);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          onFinish(value, 'none', true);
        }
      }}
    />
  );
};

const Cell = memo(function Cell({ r, c, text, height, bg, ink, align, inRange, focus, match, editing, seed, onFinish }: CellProps) {
  const classes = ['reg-cell'];
  if (c === 0) classes.push('reg-name');
  if (inRange) classes.push('in-range');
  if (focus) classes.push('focus');
  if (match) classes.push(match === 2 ? 'match-current' : 'match');
  if (editing) classes.push('editing');
  const inner = align ? `reg-cell-inner al-${align}` : 'reg-cell-inner';
  return (
    <td data-r={r} data-c={c} className={classes.join(' ')} style={bg || ink ? { background: bg, color: ink ?? (bg ? readableOn(bg) : undefined) } : undefined}>
      <div className={inner} style={{ height }}>
        {editing ? <Editor initial={seed ?? text} align={align} onFinish={onFinish} /> : text}
      </div>
    </td>
  );
});

/* ------------------------------------------------------------------ view */

interface RegistryViewProps {
  /** True while the Registry is showing, so its shortcuts only work here. */
  active: boolean;
  data: RegistryData;
  onChange: (data: RegistryData) => void;
}

export function RegistryView({ active, data, onChange }: RegistryViewProps) {
  const latest = useRef(data);
  useEffect(() => {
    latest.current = data;
  }, [data]);

  const [history, setHistory] = useState<SnapshotHistory<RegistryData>>(emptyHistory);
  const [sel, setSel] = useState<Selection | null>(cellSelection(0, 0));
  const [editing, setEditing] = useState<{ r: number; c: number; seed?: string } | null>(null);
  const [headerEdit, setHeaderEdit] = useState<string | null>(null);
  const [resize, setResize] = useState<Resize | null>(null);
  const [openMenu, setOpenMenu] = useState<'fill' | 'font' | 'insert' | 'delete' | 'size' | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [menu, setMenu] = useState<{ x: number; y: number; kind: MenuKind } | null>(null);
  const [lastFill, setLastFill] = useState<string>(() => readStored(RECENT_KEY, [DEFAULT_FILL])[0] ?? DEFAULT_FILL);
  const [recent, setRecent] = useState<string[]>(() => readStored<string[]>(RECENT_KEY, []));
  const [lastFont, setLastFont] = useState<string>(() => readStored(RECENT_FONTS_KEY, [DEFAULT_FONT])[0] ?? DEFAULT_FONT);
  const [recentFonts, setRecentFonts] = useState<string[]>(() => readStored<string[]>(RECENT_FONTS_KEY, []));
  const [zoom, setZoom] = useState<number>(() => {
    const stored = readStored<number>(ZOOM_KEY, 1);
    return ZOOMS.includes(stored) ? stored : 1;
  });
  const [exporting, setExporting] = useState(false);
  const [status, setStatus] = useState('');
  const [findOpen, setFindOpen] = useState(false);
  const [findText, setFindText] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [allSheets, setAllSheets] = useState(false);
  const [current, setCurrent] = useState(0);
  const grid = useRef<HTMLDivElement>(null);
  const findInput = useRef<HTMLInputElement>(null);
  const editingRef = useRef(editing);
  const selecting = useRef<'cell' | 'row' | 'column' | null>(null);
  const statusTimer = useRef<number>(undefined);

  const sheet = data.sheets.find(item => item.id === data.activeSheetId) ?? data.sheets[0];
  const colors = sheet.fills;
  const lastRow = sheet.rows.length - 1;
  const lastColumn = sheet.columns.length - 1;

  const range = useMemo(() => {
    if (!sel) return null;
    // Clamped to the sheet: for one render after an undo the selection can still point at rows that are gone.
    const row = (n: number) => Math.max(0, Math.min(n, lastRow));
    const column = (n: number) => Math.max(0, Math.min(n, lastColumn));
    return {
      r1: row(Math.min(sel.ar, sel.fr)), r2: row(Math.max(sel.ar, sel.fr)),
      c1: column(Math.min(sel.ac, sel.fc)), c2: column(Math.max(sel.ac, sel.fc)),
    };
  }, [sel, lastRow, lastColumn]);
  const rowsInSelection = range ? range.r2 - range.r1 + 1 : 0;
  const columnsInSelection = range ? range.c2 - range.c1 + 1 : 0;

  const flash = useCallback((text: string) => {
    setStatus(text);
    window.clearTimeout(statusTimer.current);
    statusTimer.current = window.setTimeout(() => setStatus(''), 3500);
  }, []);

  /* ----------------------------------------------------- changing the data */

  const commit = useCallback((next: RegistryData, label: string, key?: string) => {
    const before = latest.current;
    if (next === before) return;
    setHistory(prev => recordSnapshot(prev, before, label, Date.now(), key));
    latest.current = next;
    onChange(next);
  }, [onChange]);

  const commitSheet = useCallback((update: (sheet: RegistrySheet) => RegistrySheet, label: string, key?: string) => {
    const now = latest.current;
    const target = now.sheets.find(item => item.id === now.activeSheetId) ?? now.sheets[0];
    const updated = update(target);
    if (updated === target) return false;
    commit({ ...now, sheets: now.sheets.map(item => (item.id === target.id ? updated : item)) }, label, key);
    return true;
  }, [commit]);

  const switchSheet = useCallback((id: string) => {
    const now = latest.current;
    if (id === now.activeSheetId) return;
    const next = { ...now, activeSheetId: id };
    latest.current = next;
    onChange(next);
    setSel(cellSelection(0, 0));
    setEditing(null);
  }, [onChange]);

  const undo = useCallback(() => {
    const step = undoSnapshot(history, latest.current);
    if (!step) return flash('Nothing to undo');
    setHistory(step.history);
    latest.current = step.restore;
    onChange(step.restore);
    setEditing(null);
    flash(`Undone: ${step.label}`);
  }, [history, onChange, flash]);

  const redo = useCallback(() => {
    const step = redoSnapshot(history, latest.current);
    if (!step) return flash('Nothing to redo');
    setHistory(step.history);
    latest.current = step.restore;
    onChange(step.restore);
    setEditing(null);
    flash(`Redone: ${step.label}`);
  }, [history, onChange, flash]);

  // Keep the selection inside the sheet after rows or columns disappear, or when undo swaps the data.
  useEffect(() => {
    setSel(current => {
      if (!current) return current;
      const keep = (n: number, max: number) => Math.min(n, max);
      const next = { ...current, ar: keep(current.ar, lastRow), fr: keep(current.fr, lastRow), ac: keep(current.ac, lastColumn), fc: keep(current.fc, lastColumn) };
      return next.ar === current.ar && next.fr === current.fr && next.ac === current.ac && next.fc === current.fc ? current : next;
    });
  }, [lastRow, lastColumn]);

  /* ------------------------------------------------------------- editing */

  useEffect(() => {
    editingRef.current = editing;
  }, [editing]);

  const focusGrid = () => grid.current?.focus({ preventScroll: true });

  const moveBy = useCallback((from: Selection, dr: number, dc: number): Selection =>
    cellSelection(Math.max(0, Math.min(lastRow, from.ar + dr)), Math.max(0, Math.min(lastColumn, from.ac + dc))), [lastRow, lastColumn]);

  const startEdit = (r: number, c: number, seed?: string) => {
    setSel(cellSelection(r, c));
    editingRef.current = { r, c, seed };
    setEditing({ r, c, seed });
  };

  const finishEdit = useCallback((value: string, move: Move, cancel: boolean) => {
    const e = editingRef.current;
    if (!e) return;
    editingRef.current = null;
    setEditing(null);
    if (!cancel) commitSheet(s => setCells(s, [{ row: e.r, column: e.c, text: value }]), 'Edited a cell', `cell:${e.r}:${e.c}`);
    if (move !== 'none') {
      const delta = { down: [1, 0], up: [-1, 0], right: [0, 1], left: [0, -1] }[move];
      setSel(moveBy(cellSelection(e.r, e.c), delta[0], delta[1]));
    }
    if (move !== 'none' || cancel) focusGrid();
  }, [commitSheet, moveBy]);

  const clearSelection = () => {
    if (!range) return;
    const edits: CellEdit[] = [];
    for (let r = range.r1; r <= range.r2; r++) for (let c = range.c1; c <= range.c2; c++) edits.push({ row: r, column: c, text: '' });
    if (commitSheet(s => setCells(s, edits), 'Cleared cells')) flash(`Cleared ${edits.length} ${edits.length === 1 ? 'cell' : 'cells'}`);
  };

  /** Like Excel's Fill Colour: colours every selected cell, so a selected row or column is coloured end to end. */
  /** Like Excel's alignment buttons: sets the alignment of every selected cell. Pressing the active one goes back to the default. */
  const applyAlign = (align: Align | null) => {
    if (!range) return;
    setOpenMenu(null);
    const label = align ? `Aligned text ${align}` : 'Reset text alignment';
    if (commitSheet(s => setAligns(s, [range.r1, range.r2], [range.c1, range.c2], align), label)) flash(label);
    focusGrid();
  };

  const applyFill = (color: string | null) => {
    if (!range) return;
    setOpenMenu(null);
    if (color) {
      setLastFill(color);
      setRecent(list => {
        const next = [color, ...list.filter(item => item !== color)].slice(0, 8);
        writeStored(RECENT_KEY, next);
        return next;
      });
    }
    const label = color ? 'Changed the fill colour' : 'Removed the fill colour';
    if (commitSheet(s => setFills(s, [range.r1, range.r2], [range.c1, range.c2], color), label)) flash(label);
    focusGrid();
  };

  const applyFont = (color: string | null) => {
    if (!range) return;
    setOpenMenu(null);
    if (color) {
      setLastFont(color);
      setRecentFonts(list => {
        const next = [color, ...list.filter(item => item !== color)].slice(0, 8);
        writeStored(RECENT_FONTS_KEY, next);
        return next;
      });
    }
    const label = color ? 'Changed the font colour' : 'Reset the font colour';
    if (commitSheet(s => setFonts(s, [range.r1, range.r2], [range.c1, range.c2], color), label)) flash(label);
    focusGrid();
  };

  /** Inserts as many rows as are selected, above or below them, like Excel. */
  const insertRowsAt = (where: 'above' | 'below') => {
    if (!range) return;
    const count = rowsInSelection;
    const at = where === 'above' ? range.r1 : range.r2 + 1;
    commitSheet(s => insertRows(s, at, count, true), count === 1 ? 'Inserted a row' : `Inserted ${count} rows`);
    setSel({ ar: at, ac: 0, fr: at + count - 1, fc: lastColumn, mode: 'row' });
  };

  const insertColumnsAt = (where: 'left' | 'right') => {
    if (!range) return;
    const count = columnsInSelection;
    const at = where === 'left' ? range.c1 : range.c2 + 1;
    commitSheet(s => {
      let next = s;
      for (let i = 0; i < count; i++) next = insertColumn(next, at, 'New column', true);
      return next;
    }, count === 1 ? 'Inserted a column' : `Inserted ${count} columns`);
    setSel({ ar: 0, ac: at, fr: lastRow, fc: at + count - 1, mode: 'column' });
  };

  const appendRow = () => {
    commitSheet(s => insertRows(s, s.rows.length, 1, true), 'Added a row');
    setSel({ ar: lastRow + 1, ac: 0, fr: lastRow + 1, fc: lastColumn, mode: 'row' });
  };

  const appendColumn = () => {
    commitSheet(s => insertColumn(s, s.columns.length, 'New column', true), 'Added a column');
    setSel({ ar: 0, ac: lastColumn + 1, fr: lastRow, fc: lastColumn + 1, mode: 'column' });
    window.setTimeout(() => {
      const now = latest.current;
      setHeaderEdit((now.sheets.find(item => item.id === now.activeSheetId) ?? now.sheets[0]).columns.at(-1)?.id ?? null);
    }, 0);
  };

  const resetEverything = () => {
    setConfirmReset(false);
    commitSheet(resetSheet, 'Deleted all cells');
    setSel(cellSelection(0, 0));
    flash('Deleted all cells. Ctrl+Z brings them back.');
    focusGrid();
  };

  const removeRows = () => {
    if (!range) return;
    const count = rowsInSelection;
    if (commitSheet(s => deleteRows(s, range.r1, range.r2), count === 1 ? 'Deleted a row' : `Deleted ${count} rows`)) {
      flash(`Deleted ${count} ${count === 1 ? 'row' : 'rows'}. Ctrl+Z brings ${count === 1 ? 'it' : 'them'} back.`);
      setSel({ ar: Math.min(range.r1, lastRow - count), ac: 0, fr: Math.min(range.r1, lastRow - count), fc: lastColumn, mode: 'row' });
    } else flash('A sheet needs at least one row.');
  };

  const removeColumns = () => {
    if (!range) return;
    const count = columnsInSelection;
    if (commitSheet(s => deleteColumns(s, range.c1, range.c2), count === 1 ? 'Deleted a column' : `Deleted ${count} columns`)) {
      flash(`Deleted ${count} ${count === 1 ? 'column' : 'columns'}. Ctrl+Z brings ${count === 1 ? 'it' : 'them'} back.`);
      const c = Math.min(range.c1, lastColumn - count);
      setSel({ ar: 0, ac: c, fr: lastRow, fc: c, mode: 'column' });
    } else flash('A sheet needs at least one column.');
  };

  const runMenu = (action: MenuAction) => {
    setMenu(null);
    setOpenMenu(null);
    if (action.type === 'fill') applyFill(action.color);
    else if (action.type === 'font') applyFont(action.color);
    else if (action.type === 'align') applyAlign(action.align);
    else if (action.type === 'size') applySize(action.what);
    else if (action.type === 'clear') clearSelection();
    else if (action.type === 'delete') {
      if (action.what === 'all') setConfirmReset(true);
      else (action.what === 'rows' ? removeRows : removeColumns)();
    } else if (action.where === 'above' || action.where === 'below') insertRowsAt(action.where);
    else insertColumnsAt(action.where);
    if (action.type !== 'fill') focusGrid();
  };

  /* ---------------------------------------------------------------- sheets */

  const addSheet = () => {
    const now = latest.current;
    let n = now.sheets.length + 1;
    while (now.sheets.some(item => item.name === `Sheet ${n}`)) n++;
    const created = blankSheet(`Sheet ${n}`);
    commit({ ...now, sheets: [...now.sheets, created], activeSheetId: created.id }, `Added “${created.name}”`);
    setSel(cellSelection(0, 0));
  };

  const renameSheet = (id: string, name: string) => {
    const now = latest.current;
    commit({ ...now, sheets: now.sheets.map(item => (item.id === id ? { ...item, name } : item)) }, 'Renamed a sheet');
  };

  const deleteSheet = (id: string) => {
    const now = latest.current;
    const target = now.sheets.find(item => item.id === id);
    const visible = now.sheets.filter(item => !item.archived);
    if (!target || (!target.archived && visible.length < 2)) return;
    const sheets = now.sheets.filter(item => item.id !== id);
    let activeSheetId = now.activeSheetId;
    if (id === activeSheetId) {
      const index = visible.findIndex(item => item.id === id);
      activeSheetId = visible[index === 0 ? 1 : index - 1].id;
    }
    commit({ ...now, sheets, activeSheetId }, `Deleted “${target.name}”`);
    setSel(cellSelection(0, 0));
    flash('Sheet deleted. Ctrl+Z brings it back.');
  };

  const moveSheetTo = (id: string, beforeId: string | null) => {
    const now = latest.current;
    const next = moveSheet(now, id, beforeId);
    if (next !== now) commit(next, 'Moved a sheet');
  };

  const duplicateSheetById = (id: string) => {
    const now = latest.current;
    const next = duplicateSheet(now, id);
    if (next === now) return;
    commit(next, 'Duplicated a sheet');
    setSel(cellSelection(0, 0));
    flash('Sheet duplicated.');
  };

  const archiveSheetById = (id: string) => {
    const now = latest.current;
    const next = archiveSheet(now, id);
    if (next === now) return;
    commit(next, 'Archived a sheet');
    if (next.activeSheetId !== now.activeSheetId) setSel(cellSelection(0, 0));
    flash('Sheet archived. Find it under Archived.');
  };

  const restoreSheetById = (id: string) => {
    const now = latest.current;
    const next = restoreSheet(now, id);
    if (next === now) return;
    commit(next, 'Restored a sheet');
    setSel(cellSelection(0, 0));
  };

  /* ---------------------------------------------------------------- find */

  const found = useMemo(
    () => (findOpen ? findCells(data, findText, matchCase, allSheets) : []),
    [findOpen, data, findText, matchCase, allSheets],
  );
  const foundIndex = found.length ? Math.min(current, found.length - 1) : 0;
  const matchKeys = useMemo(() => {
    const keys = new Map<string, 1 | 2>();
    found.forEach((item, i) => {
      if (item.sheetId === sheet.id) keys.set(cellKey(item.rowId, item.columnId), i === foundIndex ? 2 : 1);
    });
    return keys;
  }, [found, foundIndex, sheet.id]);

  const goTo = useCallback((list: ReturnType<typeof findCells>, index: number) => {
    const hit = list[index];
    if (!hit) return;
    const now = latest.current;
    if (hit.sheetId !== now.activeSheetId) {
      const next = { ...now, activeSheetId: hit.sheetId };
      latest.current = next;
      onChange(next);
    }
    const target = latest.current.sheets.find(item => item.id === hit.sheetId);
    if (!target) return;
    setSel(cellSelection(target.rows.findIndex(row => row.id === hit.rowId), target.columns.findIndex(column => column.id === hit.columnId)));
  }, [onChange]);

  const changeFind = (text: string, options: { matchCase?: boolean; allSheets?: boolean } = {}) => {
    const mc = options.matchCase ?? matchCase;
    const all = options.allSheets ?? allSheets;
    setFindText(text);
    setMatchCase(mc);
    setAllSheets(all);
    setCurrent(0);
    goTo(findCells(latest.current, text, mc, all), 0);
  };

  const step = (direction: 1 | -1) => {
    if (!found.length) return;
    const next = (foundIndex + direction + found.length) % found.length;
    setCurrent(next);
    goTo(found, next);
  };

  const openFind = useCallback(() => {
    setFindOpen(true);
    requestAnimationFrame(() => findInput.current?.select());
  }, []);

  const closeFind = () => {
    setFindOpen(false);
    focusGrid();
  };

  /* ------------------------------------------------------------- shortcuts */

  useEffect(() => {
    if (!active) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const key = e.key.toLowerCase();
      const target = e.target as HTMLElement | null;
      const typing = !!target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (key === 'f' && !e.shiftKey) {
        e.preventDefault();
        openFind();
      } else if (key === 's' && !e.shiftKey) {
        e.preventDefault();
        flash('Everything is saved automatically.');
      } else if (!typing && key === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (!typing && (key === 'y' || (key === 'z' && e.shiftKey))) {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, undo, redo, openFind, flash]);

  // Delete should also work when focus is somewhere else in the Registry (a toolbar button, after a menu closes).
  useEffect(() => {
    if (!active) return;
    const onDelete = (e: KeyboardEvent) => {
      if (e.key !== 'Delete' || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || !sel) return;
      const target = e.target as HTMLElement | null;
      if (!target || grid.current?.contains(target)) return;
      if (target.closest('input, textarea, [contenteditable="true"], [role="dialog"][aria-modal="true"]')) return;
      if (target !== document.body && !target.closest('.reg-layout')) return;
      e.preventDefault();
      if (sel.mode === 'row') removeRows();
      else if (sel.mode === 'column') removeColumns();
      else clearSelection();
    };
    window.addEventListener('keydown', onDelete);
    return () => window.removeEventListener('keydown', onDelete);
  });

  const onGridKeyDown = (e: React.KeyboardEvent) => {
    if (e.target !== e.currentTarget || !sel) return;
    const mod = e.ctrlKey || e.metaKey;
    const arrow: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };

    if (arrow[e.key] && !mod) {
      e.preventDefault();
      const [dr, dc] = arrow[e.key];
      if (e.shiftKey) {
        setSel({ ...sel, mode: 'cell', fr: Math.max(0, Math.min(lastRow, sel.fr + dr)), fc: Math.max(0, Math.min(lastColumn, sel.fc + dc)) });
      } else setSel(moveBy(sel, dr, dc));
    } else if (e.key === 'Tab') {
      e.preventDefault();
      setSel(moveBy(sel, 0, e.shiftKey ? -1 : 1));
    } else if (e.key === 'Enter' || e.key === 'F2') {
      e.preventDefault();
      if (e.key === 'Enter' && range && (range.r1 !== range.r2 || range.c1 !== range.c2) && !e.shiftKey) setSel(moveBy(sel, 1, 0));
      else startEdit(sel.ar, sel.ac);
    } else if (mod && !e.shiftKey && !e.altKey && ['l', 'e', 'r'].includes(e.key.toLowerCase())) {
      e.preventDefault();
      toggleAlign(({ l: 'left', e: 'center', r: 'right' } as const)[e.key.toLowerCase() as 'l' | 'e' | 'r']);
    } else if ((e.key === 'Delete' || (mod && (e.key === '-' || e.key === '_'))) && sel.mode === 'row') {
      e.preventDefault();
      removeRows();
    } else if ((e.key === 'Delete' || (mod && (e.key === '-' || e.key === '_'))) && sel.mode === 'column') {
      e.preventDefault();
      removeColumns();
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      clearSelection();
    } else if (e.key === 'Escape') {
      setSel(cellSelection(sel.ar, sel.ac));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setSel(cellSelection(mod ? 0 : sel.ar, 0));
    } else if (e.key === 'End') {
      e.preventDefault();
      setSel(cellSelection(mod ? lastRow : sel.ar, lastColumn));
    } else if (mod && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      setSel({ ar: 0, ac: 0, fr: lastRow, fc: lastColumn, mode: 'cell' });
    } else if (e.key.length === 1 && !mod && !e.altKey) {
      e.preventDefault();
      startEdit(sel.ar, sel.ac, e.key);
    }
  };

  const copySelection = (e: React.ClipboardEvent, cut: boolean) => {
    if (e.target !== e.currentTarget || !range) return;
    e.preventDefault();
    e.clipboardData.setData('text/plain', toTsv(sheet, [range.r1, range.r2], [range.c1, range.c2]));
    if (cut) clearSelection();
    else flash(`Copied ${(range.r2 - range.r1 + 1) * (range.c2 - range.c1 + 1)} cells`);
  };

  const pasteIntoSelection = (e: React.ClipboardEvent) => {
    if (e.target !== e.currentTarget || !range) return;
    e.preventDefault();
    const block = parseTsv(e.clipboardData.getData('text/plain'));
    if (block.length === 0) return;
    let pasted = 0;
    const done = commitSheet(s => {
      const result = pasteBlock(s, { row: range.r1, column: range.c1 }, block, { rows: [range.r1, range.r2], columns: [range.c1, range.c2] });
      pasted = result.cells;
      return result.sheet;
    }, 'Pasted cells');
    if (done) flash(`Pasted ${pasted} ${pasted === 1 ? 'cell' : 'cells'}`);
  };

  /* ---------------------------------------------------------------- mouse */

  const cellAt = (target: EventTarget | null) => {
    const el = (target as HTMLElement | null)?.closest<HTMLElement>('[data-r][data-c], [data-rowh], [data-colh], [data-corner]');
    if (!el) return null;
    if (el.dataset.corner !== undefined) return { kind: 'corner' as const };
    if (el.dataset.rowh !== undefined) return { kind: 'row' as const, r: Number(el.dataset.rowh) };
    if (el.dataset.colh !== undefined) return { kind: 'column' as const, c: Number(el.dataset.colh) };
    return { kind: 'cell' as const, r: Number(el.dataset.r), c: Number(el.dataset.c) };
  };

  const onGridMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('textarea, input, button, [data-resizer]')) return;
    const hit = cellAt(target);
    if (!hit) return;
    e.preventDefault();
    focusGrid();
    setOpenMenu(null);
    if (hit.kind === 'corner') {
      setSel({ ar: 0, ac: 0, fr: lastRow, fc: lastColumn, mode: 'cell' });
      return;
    }
    selecting.current = hit.kind;
    if (hit.kind === 'cell') {
      setSel(e.shiftKey && sel ? { ...sel, fr: hit.r, fc: hit.c, mode: 'cell' } : cellSelection(hit.r, hit.c));
    } else if (hit.kind === 'row') {
      setSel(e.shiftKey && sel && sel.mode === 'row' ? { ...sel, fr: hit.r } : { ar: hit.r, ac: 0, fr: hit.r, fc: lastColumn, mode: 'row' });
    } else {
      setSel(e.shiftKey && sel && sel.mode === 'column' ? { ...sel, fc: hit.c } : { ar: 0, ac: hit.c, fr: lastRow, fc: hit.c, mode: 'column' });
    }
  };

  const onGridMouseOver = (e: React.MouseEvent) => {
    const mode = selecting.current;
    if (!mode || e.buttons !== 1) return;
    const hit = cellAt(e.target);
    if (!hit || hit.kind !== mode) return;
    setSel(current => {
      if (!current) return current;
      if (hit.kind === 'cell') return current.fr === hit.r && current.fc === hit.c ? current : { ...current, fr: hit.r, fc: hit.c };
      if (hit.kind === 'row') return current.fr === hit.r ? current : { ...current, fr: hit.r };
      return current.fc === hit.c ? current : { ...current, fc: hit.c };
    });
  };

  useEffect(() => {
    const stop = () => {
      selecting.current = null;
    };
    window.addEventListener('mouseup', stop);
    return () => window.removeEventListener('mouseup', stop);
  }, []);

  /** Right-click like Excel: the menu acts on the selection, or on what was clicked if it was outside it. */
  const onGridContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    const hit = cellAt(e.target);
    if (!hit || (e.target as HTMLElement).closest('textarea, input')) return;
    focusGrid();
    let kind: MenuKind = 'cell';
    const inside = (r: number, c: number) => !!range && r >= range.r1 && r <= range.r2 && c >= range.c1 && c <= range.c2;
    if (hit.kind === 'corner') {
      setSel({ ar: 0, ac: 0, fr: lastRow, fc: lastColumn, mode: 'cell' });
    } else if (hit.kind === 'cell') {
      if (!inside(hit.r, hit.c)) setSel(cellSelection(hit.r, hit.c));
      else if (sel) kind = sel.mode;
    } else if (hit.kind === 'row') {
      kind = 'row';
      if (!(sel?.mode === 'row' && inside(hit.r, 0))) setSel({ ar: hit.r, ac: 0, fr: hit.r, fc: lastColumn, mode: 'row' });
    } else {
      kind = 'column';
      if (!(sel?.mode === 'column' && inside(0, hit.c))) setSel({ ar: 0, ac: hit.c, fr: lastRow, fc: hit.c, mode: 'column' });
    }
    setOpenMenu(null);
    setMenu({ x: e.clientX, y: e.clientY, kind });
  };

  const onGridDoubleClick = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('textarea, input, button, [data-resizer]')) return;
    const hit = cellAt(target);
    if (hit?.kind === 'cell') startEdit(hit.r, hit.c);
    else if (hit?.kind === 'column') setHeaderEdit(sheet.columns[hit.c].id);
  };

  /** Resizing one of several selected rows or columns resizes them all, like Excel. */
  const startResize = (e: React.PointerEvent<HTMLElement>, kind: Resize['kind'], index: number) => {
    e.preventDefault();
    e.stopPropagation();
    const own = kind === 'column' ? sheet.columns[index] : sheet.rows[index];
    const start = kind === 'column' ? sheet.columns[index].width : sheet.rows[index].height;
    let ids = [own.id];
    if (range && sel?.mode === kind) {
      const [from, to] = kind === 'column' ? [range.c1, range.c2] : [range.r1, range.r2];
      if (index >= from && index <= to) ids = (kind === 'column' ? sheet.columns : sheet.rows).slice(from, to + 1).map(item => item.id);
    }
    const handle = e.currentTarget;
    handle.setPointerCapture(e.pointerId);
    const origin = kind === 'column' ? e.clientX : e.clientY;
    const fit = kind === 'column' ? clampWidth : clampHeight;
    let size = start;
    const move = (ev: PointerEvent) => {
      size = fit(start + ((kind === 'column' ? ev.clientX : ev.clientY) - origin) / zoom);
      setResize({ kind, ids, size });
    };
    const up = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', up);
      handle.removeEventListener('pointercancel', up);
      setResize(null);
      if (size !== start) commitSheet(s => (kind === 'column' ? resizeColumns(s, ids, size) : resizeRows(s, ids, size)), kind === 'column' ? 'Resized a column' : 'Resized a row');
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
    handle.addEventListener('pointercancel', up);
  };

  /** Double-click a column edge to fit it to its contents; a row edge goes back to the standard height. */
  const fitSize = (kind: Resize['kind'], index: number) => {
    if (kind === 'row') {
      commitSheet(s => resizeRows(s, [s.rows[index].id], LIMITS.defaultHeight), 'Reset a row height');
      return;
    }
    const column = sheet.columns[index];
    let widest = textWidth(column.title, true);
    for (const row of sheet.rows) widest = Math.max(widest, textWidth(sheet.cells[cellKey(row.id, column.id)] ?? ''));
    commitSheet(s => resizeColumns(s, [column.id], widest + 28), 'Fitted a column to its contents');
  };

  /** Evens out sizes in one step, instead of dragging row after row: all rows or columns match the active one, or go back to standard. */
  const applySize = (what: 'rows' | 'columns' | 'fit' | 'default') => {
    if (!range) return;
    setOpenMenu(null);
    const rowIds = sheet.rows.slice(range.r1, range.r2 + 1).map(row => row.id);
    const columnIds = sheet.columns.slice(range.c1, range.c2 + 1);
    let label = '';
    const changed = commitSheet(s => {
      if (what === 'rows') {
        label = 'Made all rows the same height';
        return resizeRows(s, s.rows.map(row => row.id), s.rows[range.r1].height);
      }
      if (what === 'columns') {
        label = 'Made all columns the same width';
        return resizeColumns(s, s.columns.map(column => column.id), s.columns[range.c1].width);
      }
      if (what === 'fit') {
        label = 'Fitted columns to their contents';
        return columnIds.reduce((acc, column) => {
          let widest = textWidth(column.title, true);
          for (const row of s.rows) widest = Math.max(widest, textWidth(s.cells[cellKey(row.id, column.id)] ?? ''));
          return resizeColumns(acc, [column.id], widest + 28);
        }, s);
      }
      label = 'Reset to standard size';
      const rowsReset = sel?.mode === 'column' ? s : resizeRows(s, rowIds, LIMITS.defaultHeight);
      return sel?.mode === 'row' ? rowsReset : columnIds.reduce((acc, column) => resizeColumns(acc, [column.id], s.columns[0].id === column.id ? LIMITS.nameWidth : LIMITS.defaultWidth), rowsReset);
    }, 'Changed sizes');
    flash(changed ? label : 'Already the same size');
    focusGrid();
  };

  const changeZoom = useCallback((direction: 1 | -1 | 0) => {
    setZoom(current => {
      const at = ZOOMS.indexOf(current);
      const next = direction === 0 ? 1 : ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, at + direction))];
      writeStored(ZOOM_KEY, next);
      return next;
    });
  }, []);

  // Clicking anywhere else closes the open pop-ups.
  useEffect(() => {
    if (!openMenu) return;
    const away = (e: MouseEvent) => {
      if ((e.target as HTMLElement).closest('.reg-popover, .reg-pop-group')) return;
      setOpenMenu(null);
    };
    window.addEventListener('mousedown', away);
    return () => window.removeEventListener('mousedown', away);
  }, [openMenu]);

  // Ctrl + mouse wheel zooms, as in Excel.
  useEffect(() => {
    const el = grid.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      changeZoom(e.deltaY < 0 ? 1 : -1);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [changeZoom]);

  // Bring the active cell into view, keeping it clear of the frozen name column.
  useLayoutEffect(() => {
    if (!active || !sel || sel.mode !== 'cell' || editing) return;
    grid.current?.querySelector<HTMLElement>(`td[data-r="${sel.fr}"][data-c="${sel.fc}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [active, sel?.fr, sel?.fc, sel?.mode, sheet.id, editing]);

  /* --------------------------------------------------------------- export */

  const runExport = async (kind: 'csv' | 'pdf') => {
    setExporting(true);
    try {
      if (kind === 'csv') exportRegistryCsv(sheet);
      else await exportRegistryPdf(sheet);
      flash(kind === 'csv' ? 'Exported as CSV (opens in Excel).' : 'Exported as PDF.');
    } catch (error) {
      console.error('Registry export failed', error);
      flash('Export failed.');
    } finally {
      setExporting(false);
    }
  };

  /* --------------------------------------------------------------- render */

  const widthOf = (column: RegistrySheet['columns'][number]) => (resize?.kind === 'column' && resize.ids.includes(column.id) ? resize.size : column.width);
  const heightOf = (row: RegistrySheet['rows'][number]) => (resize?.kind === 'row' && resize.ids.includes(row.id) ? resize.size : row.height);
  const tableWidth = ROW_HEADER_WIDTH + sheet.columns.reduce((sum, column) => sum + widthOf(column), 0) + 44;
  const nameWidth = widthOf(sheet.columns[0]);

  const currentAlign = range ? sheet.aligns[cellKey(sheet.rows[range.r1].id, sheet.columns[range.c1].id)] : undefined;
  const toggleAlign = (align: Align) => applyAlign(currentAlign === align ? null : align);

  const currentFont = range && range.r1 === range.r2 && range.c1 === range.c2
    ? sheet.fonts[cellKey(sheet.rows[range.r1].id, sheet.columns[range.c1].id)]
    : undefined;
  const currentFill = range && range.r1 === range.r2 && range.c1 === range.c2
    ? colors[cellKey(sheet.rows[range.r1].id, sheet.columns[range.c1].id)]
    : undefined;

  // The count only shows for the kind of line that is selected (a selected row has no column count).
  const rowText = rowsInSelection > 1 && sel?.mode !== 'column' ? `${rowsInSelection} rows` : 'row';
  const columnText = columnsInSelection > 1 && sel?.mode !== 'row' ? `${columnsInSelection} columns` : 'column';
  const insertItems: MenuItem[] = [
    { label: `Insert ${rowText} above`, action: { type: 'insert', where: 'above' }, disabled: sel?.mode === 'column' },
    { label: `Insert ${rowText} below`, action: { type: 'insert', where: 'below' }, disabled: sel?.mode === 'column' },
    { label: `Insert ${columnText} to the left`, action: { type: 'insert', where: 'left' }, disabled: sel?.mode === 'row', separated: true },
    { label: `Insert ${columnText} to the right`, action: { type: 'insert', where: 'right' }, disabled: sel?.mode === 'row' },
  ];
  const deleteItems: MenuItem[] = [
    { label: `Delete ${rowText}`, action: { type: 'delete', what: 'rows' }, disabled: sel?.mode === 'column' },
    { label: `Delete ${columnText}`, action: { type: 'delete', what: 'columns' }, disabled: sel?.mode === 'row' },
    { label: 'Delete all cells', action: { type: 'delete', what: 'all' }, danger: true, separated: true },
  ];
  const sizeItems: MenuItem[] = [
    { label: 'Make all rows this height', action: { type: 'size', what: 'rows' } },
    { label: 'Make all columns this width', action: { type: 'size', what: 'columns' } },
    { label: 'AutoFit column width', action: { type: 'size', what: 'fit' }, separated: true },
    { label: 'Reset to standard size', action: { type: 'size', what: 'default' } },
  ];
  /** What the right-click menu offers depends on whether a cell, a row or a column was clicked. */
  const menuItems = (kind: MenuKind): MenuItem[] => [
    ...insertItems.filter(item => (kind === 'cell' ? true : kind === 'row' ? !item.label.includes('column') : !item.label.includes('row'))).map(item => ({ ...item, separated: false })),
    ...deleteItems.filter(item => item.action.type === 'delete' && item.action.what !== 'all' && (kind === 'cell' || (kind === 'row') === (item.action.what === 'rows'))).map((item, i) => ({ ...item, separated: i === 0 })),
    { label: 'Align left', action: { type: 'align', align: 'left' }, separated: true },
    { label: 'Align center', action: { type: 'align', align: 'center' } },
    { label: 'Align right', action: { type: 'align', align: 'right' } },
    ...sizeItems.map((item, i) => ({ ...item, separated: i === 0 })),
    { label: 'Clear contents', action: { type: 'clear' }, separated: true },
    deleteItems[2],
  ];

  return (
    <div className="reg-layout">
      <div className="reg-toolbar" role="toolbar" aria-label="Registry tools">
        <div className="reg-group">
          <Button className="icon-button" onClick={undo} disabled={history.past.length === 0} title={history.past.length ? `Undo: ${history.past[history.past.length - 1].label} (Ctrl+Z)` : 'Nothing to undo'} aria-label="Undo"><Undo2 size={18} /></Button>
          <Button className="icon-button" onClick={redo} disabled={history.future.length === 0} title={history.future.length ? `Redo: ${history.future[0].label} (Ctrl+Y)` : 'Nothing to redo'} aria-label="Redo"><Redo2 size={18} /></Button>
        </div>
        <div className="reg-group reg-pop-group">
          <Button
            className="text-action reg-small reg-fill-main"
            disabled={!range}
            onMouseDown={e => e.preventDefault()}
            onClick={() => applyFill(lastFill)}
            title="Fill the selected cells, row or column with this colour"
          >
            <span className="reg-fill-icon"><PaintBucket size={16} /><i style={{ background: lastFill }} /></span>Fill
          </Button>
          <Button className="text-action reg-small reg-fill-caret" disabled={!range} onMouseDown={e => e.preventDefault()} onClick={() => setOpenMenu(open => (open === 'fill' ? null : 'fill'))} aria-label="More fill colours" aria-expanded={openMenu === 'fill'} title="More fill colours"><ChevronDown size={14} /></Button>
          {openMenu === 'fill' && (
            <div className="reg-popover">
              <ColourPalette recent={recent} current={currentFill} onPick={applyFill} />
            </div>
          )}
        </div>
        <div className="reg-group reg-pop-group">
          <Button
            className="text-action reg-small reg-fill-main"
            disabled={!range}
            onMouseDown={e => e.preventDefault()}
            onClick={() => applyFont(lastFont)}
            title="Change the font colour of the selected cells, row or column"
          >
            <span className="reg-fill-icon"><Baseline size={16} /><i style={{ background: lastFont }} /></span>Font
          </Button>
          <Button className="text-action reg-small reg-fill-caret" disabled={!range} onMouseDown={e => e.preventDefault()} onClick={() => setOpenMenu(open => (open === 'font' ? null : 'font'))} aria-label="More font colours" aria-expanded={openMenu === 'font'} title="More font colours"><ChevronDown size={14} /></Button>
          {openMenu === 'font' && (
            <div className="reg-popover">
              <ColourPalette recent={recentFonts} current={currentFont} noneLabel="Automatic" onPick={applyFont} />
            </div>
          )}
        </div>
        <div className="reg-group">
          {([['left', AlignLeft, 'L'], ['center', AlignCenter, 'E'], ['right', AlignRight, 'R']] as const).map(([value, Icon, key]) => (
            <Button
              key={value}
              className={`text-action reg-small reg-align${currentAlign === value ? ' on' : ''}`}
              disabled={!range}
              aria-pressed={currentAlign === value}
              onMouseDown={e => e.preventDefault()}
              onClick={() => toggleAlign(value)}
              title={`Align ${value} (Ctrl+${key})`}
              aria-label={`Align ${value}`}
            ><Icon size={16} /></Button>
          ))}
        </div>
        <div className="reg-group reg-pop-group">
          <Button className={`text-action reg-small${openMenu === 'insert' ? ' on' : ''}`} disabled={!range} aria-expanded={openMenu === 'insert'} onMouseDown={e => e.preventDefault()} onClick={() => setOpenMenu(open => (open === 'insert' ? null : 'insert'))} title="Insert rows or columns">
            <SquarePlus size={16} />Insert<ChevronDown size={13} />
          </Button>
          {openMenu === 'insert' && <div className="reg-popover reg-list"><ItemList items={insertItems} onAction={runMenu} /></div>}
        </div>
        <div className="reg-group reg-pop-group">
          <Button className={`text-action reg-small${openMenu === 'size' ? ' on' : ''}`} disabled={!range} aria-expanded={openMenu === 'size'} onMouseDown={e => e.preventDefault()} onClick={() => setOpenMenu(open => (open === 'size' ? null : 'size'))} title="Make rows and columns the same size">
            <Ruler size={16} />Size<ChevronDown size={13} />
          </Button>
          {openMenu === 'size' && <div className="reg-popover reg-list"><ItemList items={sizeItems} onAction={runMenu} /></div>}
        </div>
        <div className="reg-group reg-pop-group">
          <Button className={`text-action reg-small${openMenu === 'delete' ? ' on' : ''}`} disabled={!range} aria-expanded={openMenu === 'delete'} onMouseDown={e => e.preventDefault()} onClick={() => setOpenMenu(open => (open === 'delete' ? null : 'delete'))} title="Delete rows, columns or everything (Delete key on a selected row or column)">
            <Trash2 size={15} />Delete<ChevronDown size={13} />
          </Button>
          {openMenu === 'delete' && <div className="reg-popover reg-list"><ItemList items={deleteItems} onAction={runMenu} /></div>}
        </div>
        <div className="reg-group reg-right">
          <ArchivedSheets archived={data.sheets.filter(item => item.archived)} onRestore={restoreSheetById} onDelete={deleteSheet} />
        </div>
        <div className="reg-group">
          <Button className={`text-action reg-small${findOpen ? ' on' : ''}`} onClick={() => (findOpen ? closeFind() : openFind())} title="Find (Ctrl+F)"><Search size={15} />Find</Button>
          <Button className="text-action reg-small" disabled={exporting} onClick={() => runExport('csv')} title="Download this sheet for Excel"><FileSpreadsheet size={15} />CSV</Button>
          <Button className="text-action reg-small" disabled={exporting} onClick={() => runExport('pdf')} title="Download this sheet as a PDF"><FileText size={15} />PDF</Button>
        </div>
      </div>

      {confirmReset && (
        <div className="reg-confirm" role="alertdialog" aria-label="Delete all cells">
          <span>Delete every row, column and colour on “{sheet.name}”? Ctrl+Z brings them back.</span>
          <Button className="secondary-action reg-small" onClick={() => setConfirmReset(false)}>Cancel</Button>
          <Button className="danger-action reg-small" onClick={resetEverything}>Delete all cells</Button>
        </div>
      )}

      {findOpen && (
        <FindBar
          text={findText}
          count={found.length}
          index={foundIndex}
          matchCase={matchCase}
          allSheets={allSheets}
          inputRef={findInput}
          onText={text => changeFind(text)}
          onStep={step}
          onMatchCase={() => changeFind(findText, { matchCase: !matchCase })}
          onAllSheets={() => changeFind(findText, { allSheets: !allSheets })}
          onClose={closeFind}
        />
      )}

      <div
        ref={grid}
        className="reg-grid"
        tabIndex={0}
        role="grid"
        aria-label={`${sheet.name} registry`}
        style={{ scrollPaddingLeft: (ROW_HEADER_WIDTH + nameWidth) * zoom, scrollPaddingTop: HEADER_HEIGHT * zoom }}
        onKeyDown={onGridKeyDown}
        onCopy={e => copySelection(e, false)}
        onCut={e => copySelection(e, true)}
        onPaste={pasteIntoSelection}
        onMouseDown={onGridMouseDown}
        onMouseOver={onGridMouseOver}
        onDoubleClick={onGridDoubleClick}
        onContextMenu={onGridContextMenu}
      >
        <table className="reg-table" style={{ width: tableWidth, zoom }}>
          <colgroup>
            <col style={{ width: ROW_HEADER_WIDTH }} />
            {sheet.columns.map(column => <col key={column.id} style={{ width: widthOf(column) }} />)}
            <col style={{ width: 44 }} />
          </colgroup>
          <thead>
            <tr style={{ height: HEADER_HEIGHT }}>
              <th className="reg-corner" data-corner title="Select everything"><Table2 size={14} aria-hidden /></th>
              {sheet.columns.map((column, c) => {
                const selected = !!range && c >= range.c1 && c <= range.c2 && sel?.mode === 'column';
                return (
                  <th key={column.id} data-colh={c} className={`reg-colh${c === 0 ? ' reg-name' : ''}${selected ? ' selected' : ''}${range && c >= range.c1 && c <= range.c2 ? ' in' : ''}`} title="Click to select the column. Right-click for more. Double-click to rename.">
                    {headerEdit === column.id ? (
                      <input
                        className="reg-header-input"
                        autoFocus
                        defaultValue={column.title}
                        aria-label="Column name"
                        onFocus={e => e.currentTarget.select()}
                        onBlur={e => {
                          setHeaderEdit(null);
                          const title = e.target.value.trim();
                          if (title !== column.title) commitSheet(s => renameColumn(s, column.id, title), 'Renamed a column');
                        }}
                        onKeyDown={e => {
                          e.stopPropagation();
                          if (e.key === 'Enter') e.currentTarget.blur();
                          else if (e.key === 'Escape') {
                            setHeaderEdit(null);
                            focusGrid();
                          }
                        }}
                      />
                    ) : (
                      <span className="reg-colh-title">{column.title || <i>Untitled</i>}</span>
                    )}
                    <span
                      className="reg-resizer reg-resizer-x"
                      data-resizer
                      title="Drag to resize. Double-click to fit the contents."
                      onPointerDown={e => startResize(e, 'column', c)}
                      onDoubleClick={() => fitSize('column', c)}
                    />
                  </th>
                );
              })}
              <th className="reg-addh">
                <button type="button" title="Add a column at the end" aria-label="Add a column" onClick={appendColumn}><Plus size={15} /></button>
              </th>
            </tr>
          </thead>
          <tbody>
            {sheet.rows.map((row, r) => {
              const inRow = !!range && r >= range.r1 && r <= range.r2;
              const height = heightOf(row);
              return (
                <tr key={row.id}>
                  <th data-rowh={r} className={`reg-rowh${inRow && sel?.mode === 'row' ? ' selected' : ''}${inRow ? ' in' : ''}`} title="Click to select the row. Right-click for more.">
                    <div className="reg-cell-inner" style={{ height }}>{r + 1}</div>
                    <span
                      className="reg-resizer reg-resizer-y"
                      data-resizer
                      title="Drag to resize. Double-click to reset."
                      onPointerDown={e => startResize(e, 'row', r)}
                      onDoubleClick={() => fitSize('row', r)}
                    />
                  </th>
                  {sheet.columns.map((column, c) => {
                    const key = cellKey(row.id, column.id);
                    const isEditing = editing?.r === r && editing.c === c;
                    return (
                      <Cell
                        key={column.id}
                        r={r}
                        c={c}
                        text={sheet.cells[key] ?? ''}
                        height={height}
                        bg={colors[key]}
                        ink={sheet.fonts[key]}
                        align={sheet.aligns[key]}
                        inRange={inRow && !!range && c >= range.c1 && c <= range.c2}
                        focus={!!sel && sel.ar === r && sel.ac === c}
                        match={matchKeys.get(key) ?? 0}
                        editing={isEditing}
                        seed={isEditing ? editing?.seed : undefined}
                        onFinish={finishEdit}
                      />
                    );
                  })}
                  <td className="reg-filler" />
                </tr>
              );
            })}
            <tr>
              <th className="reg-addrow" colSpan={sheet.columns.length + 2}>
                <button type="button" onClick={appendRow}><Plus size={14} />Add row</button>
              </th>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="reg-bottom">
        <SheetTabs
          sheets={data.sheets.filter(item => !item.archived)}
          activeId={sheet.id}
          onSelect={switchSheet}
          onAdd={addSheet}
          onRename={renameSheet}
          onDelete={deleteSheet}
          onMove={moveSheetTo}
          onDuplicate={duplicateSheetById}
          onArchive={archiveSheetById}
        />
        <div className="reg-bottom-info" aria-live="polite">
          <span>{status}</span>
          <span className="reg-bottom-dim">{sheet.rows.length} rows · {sheet.columns.length} columns</span>
        </div>
        <div className="reg-zoom" role="group" aria-label="Zoom">
          <button type="button" aria-label="Zoom out" title="Zoom out (Ctrl + mouse wheel)" disabled={zoom <= ZOOMS[0]} onClick={() => changeZoom(-1)}><Minus size={14} /></button>
          <button type="button" className="reg-zoom-value" title="Back to 100%" onClick={() => changeZoom(0)}>{Math.round(zoom * 100)}%</button>
          <button type="button" aria-label="Zoom in" title="Zoom in (Ctrl + mouse wheel)" disabled={zoom >= ZOOMS[ZOOMS.length - 1]} onClick={() => changeZoom(1)}><Plus size={14} /></button>
        </div>
      </div>

      {menu && <ContextMenu x={menu.x} y={menu.y} recent={recent} recentFonts={recentFonts} items={menuItems(menu.kind)} onAction={runMenu} onClose={() => setMenu(null)} />}
    </div>
  );
}
