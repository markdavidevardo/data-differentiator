import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Archive, ArchiveRestore, ChevronDown, ChevronUp, Copy, Pencil, Plus, Trash2, X } from 'lucide-react';
import { cellKey, readableOn, type RegistrySheet } from '../utils/registry';
import { useEscapeKey } from '../utils/useEscapeKey';

/* ------------------------------------------------------------ sheet tabs */

interface SheetTabsProps {
  /** Sheets that are not archived, in tab order. */
  sheets: readonly RegistrySheet[];
  activeId: string;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
  onMove: (id: string, beforeId: string | null) => void;
  onDuplicate: (id: string) => void;
  onArchive: (id: string) => void;
}

interface TabMenu {
  id: string;
  x: number;
  y: number;
}

export function SheetTabs({ sheets, activeId, onSelect, onAdd, onRename, onDelete, onMove, onDuplicate, onArchive }: SheetTabsProps) {
  const [renaming, setRenaming] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [drop, setDrop] = useState<{ id: string; after: boolean } | null>(null);
  const [menu, setMenu] = useState<TabMenu | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const menuBox = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (renaming) input.current?.select();
  }, [renaming]);
  useEffect(() => setConfirming(null), [activeId]);

  // With many sheets the strip scrolls, so keep the open one in view.
  useEffect(() => {
    strip.current?.querySelector('.reg-sheet-tab.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [activeId, sheets.length]);

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const away = (e: Event) => {
      if (!menuBox.current?.contains(e.target as Node)) close();
    };
    const escape = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('mousedown', away, true);
    window.addEventListener('keydown', escape, true);
    window.addEventListener('blur', close);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('mousedown', away, true);
      window.removeEventListener('keydown', escape, true);
      window.removeEventListener('blur', close);
      window.removeEventListener('resize', close);
    };
  }, [menu]);

  // Keep the menu on screen (it opens above the bar when there is no room below).
  useLayoutEffect(() => {
    const rect = menuBox.current?.getBoundingClientRect();
    if (!menu || !rect) return;
    const x = Math.max(8, Math.min(menu.x, window.innerWidth - rect.width - 8));
    const y = Math.max(8, Math.min(menu.y, window.innerHeight - rect.height - 8));
    if (x !== menu.x || y !== menu.y) setMenu({ ...menu, x, y });
  }, [menu]);

  const finish = (id: string, value: string) => {
    setRenaming(null);
    const name = value.trim();
    if (name) onRename(id, name);
  };

  const endDrag = () => {
    setDragging(null);
    setDrop(null);
  };

  const dropOn = () => {
    if (dragging && drop) {
      const index = sheets.findIndex(sheet => sheet.id === drop.id);
      const next = sheets[index + (drop.after ? 1 : 0)];
      onMove(dragging, next ? next.id : null);
    }
    endDrag();
  };

  const menuSheet = menu ? sheets.find(sheet => sheet.id === menu.id) : undefined;
  const single = sheets.length < 2;

  return (
    <>
      <div
        ref={strip}
        className="reg-sheets"
        role="tablist"
        aria-label="Sheets"
        onDragOver={e => dragging && e.preventDefault()}
        onDrop={dropOn}
        onWheel={e => {
          if (e.deltaX === 0 && strip.current) strip.current.scrollLeft += e.deltaY;
        }}
      >
        {sheets.map(sheet => {
          const active = sheet.id === activeId;
          const mark = drop?.id === sheet.id && dragging !== sheet.id ? (drop.after ? ' drop-after' : ' drop-before') : '';
          return (
            <div
              key={sheet.id}
              className={`reg-sheet-tab${active ? ' active' : ''}${dragging === sheet.id ? ' dragging' : ''}${mark}`}
              draggable={renaming !== sheet.id && !single}
              onDragStart={e => {
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', sheet.name);
                setDragging(sheet.id);
              }}
              onDragOver={e => {
                if (!dragging) return;
                e.preventDefault();
                const box = e.currentTarget.getBoundingClientRect();
                const after = e.clientX > box.left + box.width / 2;
                setDrop(current => (current?.id === sheet.id && current.after === after ? current : { id: sheet.id, after }));
              }}
              onDragEnd={endDrag}
              onContextMenu={e => {
                e.preventDefault();
                onSelect(sheet.id);
                setMenu({ id: sheet.id, x: e.clientX, y: e.clientY });
              }}
            >
              {renaming === sheet.id ? (
                <input
                  ref={input}
                  className="reg-sheet-name"
                  defaultValue={sheet.name}
                  aria-label="Sheet name"
                  maxLength={40}
                  onBlur={e => finish(sheet.id, e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') e.currentTarget.blur();
                    else if (e.key === 'Escape') setRenaming(null);
                  }}
                />
              ) : (
                <button
                  type="button"
                  role="tab"
                  aria-selected={active}
                  title={`${sheet.name}. Drag to move, right-click to rename, duplicate or archive.`}
                  onClick={() => onSelect(sheet.id)}
                  onDoubleClick={() => setRenaming(sheet.id)}
                >
                  {sheet.name}
                </button>
              )}
              {active && !single && renaming !== sheet.id && (
                confirming === sheet.id ? (
                  <span className="reg-sheet-confirm">
                    Delete?
                    <button type="button" className="danger" onClick={() => onDelete(sheet.id)}>Yes</button>
                    <button type="button" onClick={() => setConfirming(null)}>No</button>
                  </span>
                ) : (
                  <button type="button" className="reg-sheet-x" title="Delete sheet" aria-label={`Delete sheet ${sheet.name}`} onClick={() => setConfirming(sheet.id)}>
                    <X size={13} />
                  </button>
                )
              )}
            </div>
          );
        })}
      </div>
      <button type="button" className="reg-sheet-add" title="New sheet" aria-label="New sheet" onClick={onAdd}><Plus size={16} /></button>

      {menu && menuSheet && (
        <div ref={menuBox} className="reg-menu reg-tab-menu" style={{ left: menu.x, top: menu.y }} role="menu" onContextMenu={e => e.preventDefault()}>
          <button type="button" role="menuitem" className="reg-menu-item" onClick={() => { setMenu(null); setRenaming(menu.id); }}><Pencil size={14} />Rename</button>
          <button type="button" role="menuitem" className="reg-menu-item" onClick={() => { setMenu(null); onDuplicate(menu.id); }}><Copy size={14} />Duplicate sheet</button>
          <button type="button" role="menuitem" className="reg-menu-item" disabled={single} onClick={() => { setMenu(null); onArchive(menu.id); }}><Archive size={14} />Archive sheet</button>
        </div>
      )}
    </>
  );
}

/* ------------------------------------------------------- archived sheets */

interface ArchivedSheetsProps {
  archived: readonly RegistrySheet[];
  onRestore: (id: string) => void;
  onDelete: (id: string) => void;
}

/** Toolbar button that opens the archive: a list of archived sheets with a preview of each. */
export function ArchivedSheets({ archived, onRestore, onDelete }: ArchivedSheetsProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={`text-action reg-small${open ? ' on' : ''}`} aria-haspopup="dialog" title="Sheets you have archived" onMouseDown={e => e.preventDefault()} onClick={() => setOpen(true)}>
        <Archive size={15} />Archived
      </button>
      {open && <ArchiveDialog archived={archived} onClose={() => setOpen(false)} onRestore={onRestore} onDelete={onDelete} />}
    </>
  );
}

const PREVIEW_ROWS = 200;
const PREVIEW_COLUMNS = 40;

function ArchiveDialog({ archived, onClose, onRestore, onDelete }: ArchivedSheetsProps & { onClose: () => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const selected = archived.find(sheet => sheet.id === picked) ?? archived[0];
  useEscapeKey(onClose);
  useEffect(() => setConfirming(false), [selected?.id]);

  const columns = selected?.columns.slice(0, PREVIEW_COLUMNS) ?? [];
  const rows = selected?.rows.slice(0, PREVIEW_ROWS) ?? [];

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Archived sheets"
      className="reg-dialog-overlay fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
      onMouseDown={e => e.target === e.currentTarget && onClose()}
    >
      <div className="reg-archive-dialog bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full overflow-hidden flex flex-col">
        <div className="p-4 bg-slate-900 dark:bg-slate-950 text-white flex items-center justify-between shrink-0 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-slate-700/60 border border-slate-500/40 flex items-center justify-center text-slate-200">
              <Archive className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm tracking-tight text-white">Archived sheets</h3>
              <p className="text-xs text-slate-300">Look through sheets you put away, then restore or delete them</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer" aria-label="Close archived sheets">
            <X className="w-4 h-4" />
          </button>
        </div>

        {!selected ? (
          <div className="reg-archive-none">
            <Archive size={28} />
            <p>No archived sheets yet.</p>
            <span>Right-click a sheet tab and choose Archive sheet to put it away here.</span>
          </div>
        ) : (
          <div className="reg-archive-body">
            <ul className="reg-archive-list" aria-label="Archived sheets">
              {archived.map(sheet => (
                <li key={sheet.id}>
                  <button type="button" className={sheet.id === selected.id ? 'on' : undefined} aria-current={sheet.id === selected.id} onClick={() => setPicked(sheet.id)}>
                    <strong title={sheet.name}>{sheet.name}</strong>
                    <span>{sheet.rows.length} rows · {sheet.columns.length} columns</span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="reg-archive-pane">
              <div className="reg-archive-head">
                <div className="reg-archive-title">
                  <strong title={selected.name}>{selected.name}</strong>
                  <span>Preview only. Restore the sheet to edit it.</span>
                </div>
                {confirming ? (
                  <div className="reg-archive-actions">
                    <span>Delete for good?</span>
                    <button type="button" className="danger" onClick={() => { setConfirming(false); onDelete(selected.id); }}>Delete</button>
                    <button type="button" onClick={() => setConfirming(false)}>Cancel</button>
                  </div>
                ) : (
                  <div className="reg-archive-actions">
                    <button type="button" className="primary" onClick={() => { onClose(); onRestore(selected.id); }}><ArchiveRestore size={14} />Restore</button>
                    <button type="button" onClick={() => setConfirming(true)}><Trash2 size={14} />Delete</button>
                  </div>
                )}
              </div>
              <div className="reg-preview" tabIndex={0} aria-label={`Preview of ${selected.name}`}>
                <table className="reg-preview-table">
                  <colgroup>
                    <col style={{ width: 40 }} />
                    {columns.map(column => <col key={column.id} style={{ width: Math.min(column.width, 240) }} />)}
                  </colgroup>
                  <thead>
                    <tr>
                      <th />
                      {columns.map(column => <th key={column.id}>{column.title}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row, index) => (
                      <tr key={row.id}>
                        <th>{index + 1}</th>
                        {columns.map(column => {
                          const key = cellKey(row.id, column.id);
                          const fill = selected.fills[key];
                          return (
                            <td key={column.id} className={selected.aligns[key] ? `al-${selected.aligns[key]}` : undefined} style={fill || selected.fonts[key] ? { background: fill, color: selected.fonts[key] ?? (fill ? readableOn(fill) : undefined) } : undefined}>
                              {selected.cells[key]}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {(selected.rows.length > PREVIEW_ROWS || selected.columns.length > PREVIEW_COLUMNS) && (
                <p className="reg-preview-note">Showing the first {Math.min(selected.rows.length, PREVIEW_ROWS)} rows and {Math.min(selected.columns.length, PREVIEW_COLUMNS)} columns.</p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

/* -------------------------------------------------------------- find bar */

interface FindBarProps {
  text: string;
  count: number;
  index: number;
  matchCase: boolean;
  allSheets: boolean;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onText: (text: string) => void;
  onStep: (direction: 1 | -1) => void;
  onMatchCase: () => void;
  onAllSheets: () => void;
  onClose: () => void;
}

export function FindBar({ text, count, index, matchCase, allSheets, inputRef, onText, onStep, onMatchCase, onAllSheets, onClose }: FindBarProps) {
  return (
    <div className="note-find reg-find" role="search">
      <input
        ref={inputRef}
        autoFocus
        value={text}
        placeholder="Find in the registry"
        aria-label="Find in the registry"
        onChange={e => onText(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter') {
            e.preventDefault();
            onStep(e.shiftKey ? -1 : 1);
          } else if (e.key === 'Escape') {
            e.stopPropagation();
            onClose();
          }
        }}
      />
      <span className={`note-find-count${text && !count ? ' none' : ''}`} aria-live="polite">
        {text ? (count ? `${index + 1} of ${count}` : 'No results') : ''}
      </span>
      <button type="button" className={matchCase ? 'on' : undefined} aria-pressed={matchCase} title="Match case" onClick={onMatchCase}>Aa</button>
      <button type="button" className={allSheets ? 'on' : undefined} aria-pressed={allSheets} title="Search every sheet" onClick={onAllSheets}>All sheets</button>
      <button type="button" title="Previous (Shift+Enter)" aria-label="Previous match" onClick={() => onStep(-1)}><ChevronUp size={16} /></button>
      <button type="button" title="Next (Enter)" aria-label="Next match" onClick={() => onStep(1)}><ChevronDown size={16} /></button>
      <button type="button" title="Close (Esc)" aria-label="Close find" onClick={onClose}><X size={16} /></button>
    </div>
  );
}
