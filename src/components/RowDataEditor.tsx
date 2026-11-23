import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark, ClipboardPaste, Plus, Trash2 } from 'lucide-react';
import { Button } from './ui/Button';
import { PageControls, PAGE_SIZE } from './PageControls';
import { DataEntry, cleanNumberInput } from '../utils/matcher';
import { useNumberFormat } from '../utils/useSettings';

type Target = 'row1' | 'row2';
type Field = 'name' | 'contribution';

const cellInput =
  'w-full px-2 py-1 bg-transparent hover:bg-slate-100/70 dark:hover:bg-slate-700/70 focus:bg-white dark:focus:bg-slate-900 focus:ring-1 focus:ring-blue-500 rounded text-xs text-slate-800 dark:text-slate-200 transition-colors';
const formInput =
  'px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-800 dark:text-slate-200';

/** Number field that shows commas when idle and the plain number while it is being edited. */
function NumberCell({ value, onCommit }: { value: number; onCommit: (value: number) => void }) {
  const { plain } = useNumberFormat();
  const [draft, setDraft] = useState<string | null>(null);

  const change = (text: string) => {
    if (!/^-?[\d,]*\.?\d*$/.test(text)) return;
    setDraft(text);
    const parsed = parseFloat(text.replace(/,/g, ''));
    if (!Number.isNaN(parsed)) onCommit(parsed);
  };

  return (
    <input
      type="text"
      inputMode="decimal"
      value={draft ?? plain(value)}
      onFocus={e => {
        const input = e.currentTarget;
        setDraft(String(value));
        requestAnimationFrame(() => input.select());
      }}
      onChange={e => change(e.target.value)}
      onBlur={() => {
        if (draft !== null && Number.isNaN(parseFloat(draft.replace(/,/g, '')))) onCommit(0);
        setDraft(null);
      }}
      onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()}
      aria-label="Value"
      className={`${cellInput} font-mono tabular-nums text-right`}
    />
  );
}

interface EntryRowProps {
  entry: DataEntry;
  number: number;
  marked: boolean;
  onEdit: (id: string, field: Field, value: string | number) => void;
  onDelete: (id: string) => void;
  onToggleMark: (id: string) => void;
}

const EntryRow = memo(function EntryRow({ entry, number, marked, onEdit, onDelete, onToggleMark }: EntryRowProps) {
  return (
    <tr data-marked={marked || undefined} className="diff-row hover:bg-slate-50/60 dark:hover:bg-slate-800/60 transition-colors">
      <td className="row-number">
        <Button
          className="row-mark"
          aria-pressed={marked}
          aria-label={`${marked ? 'Unmark' : 'Mark'} entry ${number}`}
          title={marked ? 'Marked: click to unmark' : 'Click to mark this entry'}
          onClick={() => onToggleMark(entry.id)}
        >
          <Bookmark size={14} fill={marked ? 'currentColor' : 'none'} />
          <span>{number}</span>
        </Button>
      </td>
      <td className="py-1 px-3">
        <input
          type="text"
          value={entry.name}
          onChange={e => onEdit(entry.id, 'name', e.target.value.replace(/\s{2,}/g, ' '))}
          aria-label="Name"
          className={`${cellInput} font-medium`}
        />
      </td>
      <td className="py-1 px-3 font-mono">
        <NumberCell value={entry.contribution} onCommit={value => onEdit(entry.id, 'contribution', value)} />
      </td>
      <td className="py-1 px-3 text-center">
        <Button
          onClick={() => onDelete(entry.id)}
          className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-slate-700 rounded transition-colors"
          title="Delete entry"
          aria-label="Delete entry"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </Button>
      </td>
    </tr>
  );
});

interface DatasetPanelProps {
  title: string;
  target: Target;
  entries: DataEntry[];
  markedIds: ReadonlySet<string>;
  onUpdate: (target: Target, update: (list: DataEntry[]) => DataEntry[]) => void;
  onEditField: (target: Target, id: string, field: Field, value: string | number) => void;
  onToggleMark: (ids: string[]) => void;
  onOpenBulkImport: (target: Target) => void;
}

function DatasetPanel({ title, target, entries, markedIds, onUpdate, onEditField, onToggleMark, onOpenBulkImport }: DatasetPanelProps) {
  const { value: formatValue } = useNumberFormat();
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [page, setPage] = useState(0);
  const [confirmClear, setConfirmClear] = useState(false);
  const [markedOnly, setMarkedOnly] = useState(false);
  const nameInput = useRef<HTMLInputElement>(null);
  const previousLength = useRef(entries.length);

  // New entries are added at the end, so jump there to show them.
  useEffect(() => {
    if (entries.length > previousLength.current) setPage(Number.MAX_SAFE_INTEGER);
    previousLength.current = entries.length;
  }, [entries.length]);

  const markedCount = useMemo(() => entries.reduce((n, entry) => n + (markedIds.has(entry.id) ? 1 : 0), 0), [entries, markedIds]);
  const total = useMemo(() => entries.reduce((sum, entry) => sum + (entry.contribution || 0), 0), [entries]);

  // Row numbers always follow the full list, also while only marked entries are shown.
  const rows = useMemo(() => {
    const numbered = entries.map((entry, index) => ({ entry, number: index + 1 }));
    return markedOnly ? numbered.filter(row => markedIds.has(row.entry.id)) : numbered;
  }, [entries, markedIds, markedOnly]);

  const currentPage = Math.min(page, Math.max(0, Math.ceil(rows.length / PAGE_SIZE) - 1));

  const edit = useCallback((id: string, field: Field, value: string | number) => onEditField(target, id, field, value), [onEditField, target]);
  const remove = useCallback((id: string) => onUpdate(target, list => list.filter(item => item.id !== id)), [onUpdate, target]);
  const mark = useCallback((id: string) => onToggleMark([id]), [onToggleMark]);

  const addEntry = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim().replace(/\s+/g, ' ');
    if (!cleanName) return;
    const entry: DataEntry = {
      id: `${target}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      contribution: cleanNumberInput(amount),
    };
    onUpdate(target, list => [...list, entry]);
    setName('');
    setAmount('');
    setMarkedOnly(false);
    nameInput.current?.focus();
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 shadow-xs flex flex-col h-full overflow-hidden">
      <div className="p-4 bg-slate-50/90 dark:bg-slate-800/90 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
        <h3 className="font-bold text-slate-800 dark:text-slate-200 text-sm">{title}</h3>
        <div className="flex items-center gap-2">
          {(markedCount > 0 || markedOnly) && (
            <Button
              className="chip-toggle"
              aria-pressed={markedOnly}
              onClick={() => { setMarkedOnly(on => !on); setPage(0); }}
              title="Show only the marked entries"
            >
              <Bookmark size={13} />Marked ({markedCount})
            </Button>
          )}
          {entries.length > 0 && (confirmClear ? (
            <div className="flex items-center gap-1">
              <Button
                onClick={() => { onUpdate(target, () => []); setConfirmClear(false); }}
                className="px-2 py-0.5 text-xs bg-red-600 hover:bg-red-700 text-white rounded font-semibold transition-colors"
              >
                Clear all?
              </Button>
              <Button onClick={() => setConfirmClear(false)} className="px-1.5 py-0.5 text-xs text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200">
                No
              </Button>
            </div>
          ) : (
            <Button
              onClick={() => setConfirmClear(true)}
              className="px-2 py-1 text-xs text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded transition-colors"
              title={`Clear all entries in ${title}`}
              aria-label={`Clear all entries in ${title}`}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </Button>
          ))}
          <Button
            onClick={() => onOpenBulkImport(target)}
            className="px-2.5 py-1 text-xs bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg font-medium flex items-center gap-1.5 transition-colors shadow-2xs"
          >
            <ClipboardPaste className="w-3.5 h-3.5" />
            <span>Bulk Paste</span>
          </Button>
          <span className="text-xs px-2 py-0.5 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 font-mono font-semibold rounded">
            {entries.length}
          </span>
        </div>
      </div>

      <form onSubmit={addEntry} className="p-3 bg-slate-50/50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-700 flex items-center gap-2">
        <input ref={nameInput} type="text" placeholder="Name" aria-label={`New ${title} name`} value={name} onChange={e => setName(e.target.value)} className={`${formInput} flex-1 min-w-0`} />
        <input type="text" inputMode="decimal" placeholder="Value" aria-label={`New ${title} value`} value={amount} onChange={e => setAmount(e.target.value)} className={`${formInput} w-32 shrink-0 font-mono`} />
        <Button type="submit" className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-900 active:scale-95 text-white rounded-lg text-xs font-semibold flex items-center gap-1 shrink-0 transition-all shadow-xs">
          <Plus className="w-3.5 h-3.5" />
          <span>Add</span>
        </Button>
      </form>

      <div className="flex-1 overflow-y-auto max-h-[500px]">
        {rows.length === 0 ? (
          <div className="p-8 text-center text-slate-400">
            <p className="text-xs font-medium">{markedOnly ? 'No marked entries' : `No records in ${title}`}</p>
            {!markedOnly && (
              <p className="text-[11px] text-slate-400 mt-1">Type an entry above or click Bulk Paste to import from Excel or a table.</p>
            )}
          </div>
        ) : (
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[11px] sticky top-0 z-10 border-b border-slate-200 dark:border-slate-700">
              <tr>
                <th className="py-2 px-3 w-16 text-center" title="Click the bookmark on a row to mark it.">#</th>
                <th className="py-2 px-3">Name</th>
                <th className="py-2 px-3 w-36 text-right">Value</th>
                <th className="py-2 px-3 w-10" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {rows.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE).map(({ entry, number }) => (
                <EntryRow
                  key={entry.id}
                  entry={entry}
                  number={number}
                  marked={markedIds.has(entry.id)}
                  onEdit={edit}
                  onDelete={remove}
                  onToggleMark={mark}
                />
              ))}
            </tbody>
          </table>
        )}
      </div>

      <PageControls page={currentPage} count={rows.length} onChange={setPage} />
      <div className="p-3 bg-slate-50 dark:bg-slate-800 border-t border-slate-200 dark:border-slate-700 flex justify-between items-center text-xs">
        <span className="text-slate-500 dark:text-slate-400 font-medium">{title} subtotal:</span>
        <span className="font-bold text-slate-800 dark:text-slate-200 font-mono tabular-nums">{formatValue(total)}</span>
      </div>
    </div>
  );
}

interface RowDataEditorProps extends Omit<DatasetPanelProps, 'title' | 'target' | 'entries'> {
  row1: DataEntry[];
  row2: DataEntry[];
}

export function RowDataEditor({ row1, row2, ...panel }: RowDataEditorProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <DatasetPanel title="Dataset A" target="row1" entries={row1} {...panel} />
      <DatasetPanel title="Dataset B" target="row2" entries={row2} {...panel} />
    </div>
  );
}
