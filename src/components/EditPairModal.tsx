import React, { useState } from 'react';
import { Check, Pencil, X } from 'lucide-react';
import { Button } from './ui/Button';
import { DataEntry, MatchedPair, cleanNumberInput } from '../utils/matcher';
import { useEscapeKey } from '../utils/useEscapeKey';

interface EntryUpdate {
  id: string;
  name: string;
  contribution: number;
}

export interface PairUpdates {
  row1Update?: EntryUpdate;
  row2Update?: EntryUpdate;
}

interface EditPairModalProps {
  isOpen: boolean;
  pair: MatchedPair | null;
  onClose: () => void;
  onSave: (updates: PairUpdates) => void;
}

const fieldClass =
  'w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500';

interface EntryFieldsProps {
  title: string;
  name: string;
  value: string;
  autoFocus?: boolean;
  onName: (name: string) => void;
  onValue: (value: string) => void;
}

function EntryFields({ title, name, value, autoFocus, onName, onValue }: EntryFieldsProps) {
  return (
    <div className="p-3.5 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3">
      <div className="font-bold text-slate-800 dark:text-slate-200 text-xs">{title}</div>
      <label className="block space-y-1.5">
        <span className="text-slate-600 dark:text-slate-300 font-medium">Name</span>
        <input type="text" value={name} onChange={e => onName(e.target.value)} required autoFocus={autoFocus} className={`${fieldClass} font-medium`} />
      </label>
      <label className="block space-y-1.5">
        <span className="text-slate-600 dark:text-slate-300 font-medium">Value</span>
        <input type="number" step="any" inputMode="decimal" value={value} onChange={e => onValue(e.target.value)} required placeholder="0.00" className={`${fieldClass} font-mono font-medium`} />
      </label>
    </div>
  );
}

const toForm = (entry?: DataEntry) => ({ name: entry?.name ?? '', value: String(entry?.contribution ?? '') });

export function EditPairModal({ isOpen, pair, onClose, onSave }: EditPairModalProps) {
  useEscapeKey(onClose, isOpen);
  if (!isOpen || !pair) return null;
  // Keyed by the pair, so the form starts fresh every time a different row is opened.
  return <EditForm key={pair.id} pair={pair} onClose={onClose} onSave={onSave} />;
}

function EditForm({ pair, onClose, onSave }: { pair: MatchedPair; onClose: () => void; onSave: (updates: PairUpdates) => void }) {
  const [a, setA] = useState(() => toForm(pair.row1Record));
  const [b, setB] = useState(() => toForm(pair.row2Record));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const update = (entry: DataEntry | undefined, form: typeof a) =>
      entry && { id: entry.id, name: form.name.trim(), contribution: cleanNumberInput(form.value) };
    onSave({ row1Update: update(pair.row1Record, a), row2Update: update(pair.row2Record, b) });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
      <div role="dialog" aria-modal="true" aria-label="Edit record" className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl w-full max-w-lg overflow-hidden">
        <div className="p-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-blue-600/40 border border-blue-400/40 flex items-center justify-center text-blue-300">
              <Pencil className="w-3.5 h-3.5" />
            </div>
            <h3 className="font-bold text-sm">Edit Record</h3>
          </div>
          <Button onClick={onClose} className="p-1 text-slate-400 hover:text-white rounded-lg transition-colors" aria-label="Close">
            <X className="w-4 h-4" />
          </Button>
        </div>

        <form onSubmit={submit} className="p-5 space-y-4 text-xs">
          {pair.row1Record && <EntryFields title="Dataset A" autoFocus {...a} onName={name => setA({ ...a, name })} onValue={value => setA({ ...a, value })} />}
          {pair.row2Record && <EntryFields title="Dataset B" autoFocus={!pair.row1Record} {...b} onName={name => setB({ ...b, name })} onValue={value => setB({ ...b, value })} />}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <Button type="button" onClick={onClose} className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors">
              Cancel
            </Button>
            <Button type="submit" className="px-4 py-2 bg-blue-600 hover:bg-blue-700 active:scale-95 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all shadow-xs">
              <Check className="w-3.5 h-3.5" />
              <span>Save Changes</span>
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
