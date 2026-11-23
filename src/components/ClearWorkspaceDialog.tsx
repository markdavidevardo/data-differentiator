import { AlertTriangle, X } from 'lucide-react';
import { useEscapeKey } from '../utils/useEscapeKey';
import { Button } from './ui/Button';

interface ClearWorkspaceDialogProps {
  onCancel: () => void;
  onConfirm: () => void;
}

export function ClearWorkspaceDialog({ onCancel, onConfirm }: ClearWorkspaceDialogProps) {
  useEscapeKey(onCancel);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
      <div role="dialog" aria-modal="true" aria-label="Clear workspace" className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl w-full max-w-md overflow-hidden">
        <div className="p-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-red-600/40 border border-red-400/40 flex items-center justify-center text-red-300">
              <AlertTriangle className="w-3.5 h-3.5" />
            </div>
            <h3 className="font-bold text-sm">Clear Workspace Data?</h3>
          </div>
          <Button onClick={onCancel} className="p-1 text-slate-400 hover:text-white rounded-lg transition-colors" aria-label="Cancel">
            <X className="w-4 h-4" />
          </Button>
        </div>
        <div className="p-5 space-y-4 text-xs text-slate-700 dark:text-slate-300">
          <p className="leading-relaxed">
            Clear all entries in <strong>Dataset A</strong> and <strong>Dataset B</strong>?
          </p>
          <p className="text-slate-500 dark:text-slate-400 text-[11px] bg-slate-50 dark:bg-slate-800 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700">
            Saved sessions in <strong>History</strong> are kept, and you can bring the entries back with Undo.
          </p>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <Button
              onClick={onCancel}
              className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
            >
              Cancel
            </Button>
            <Button onClick={onConfirm} className="danger-action px-4 py-2 rounded-lg text-xs font-semibold">
              Yes, Clear Data
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
