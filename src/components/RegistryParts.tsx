import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Plus, X } from 'lucide-react';
import type { RegistrySheet } from '../utils/registry';

/* ------------------------------------------------------------ sheet tabs */

interface SheetTabsProps {
  sheets: readonly RegistrySheet[];
  activeId: string;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
}

export function SheetTabs({ sheets, activeId, onSelect, onAdd, onRename, onDelete }: SheetTabsProps) {
  const [renaming, setRenaming] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (renaming) input.current?.select();
  }, [renaming]);
  useEffect(() => setConfirming(null), [activeId]);

  const finish = (id: string, value: string) => {
    setRenaming(null);
    const name = value.trim();
    if (name) onRename(id, name);
  };

  return (
    <div className="reg-sheets" role="tablist" aria-label="Sheets">
      {sheets.map(sheet => {
        const active = sheet.id === activeId;
        return (
          <div key={sheet.id} className={`reg-sheet-tab${active ? ' active' : ''}`}>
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
                title={active ? 'Double-click to rename' : sheet.name}
                onClick={() => onSelect(sheet.id)}
                onDoubleClick={() => setRenaming(sheet.id)}
              >
                {sheet.name}
              </button>
            )}
            {active && sheets.length > 1 && renaming !== sheet.id && (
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
      <button type="button" className="reg-sheet-add" title="New sheet" aria-label="New sheet" onClick={onAdd}><Plus size={16} /></button>
    </div>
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
