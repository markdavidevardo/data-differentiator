import React, { memo, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown, ArrowRightLeft, ArrowUp, ArrowUpDown, Bookmark, CheckCircle2, EyeOff, Filter, Info,
  Link2, Pencil, Search, Trash2, Unlink, UserMinus, UserPlus, X, type LucideIcon,
} from 'lucide-react';
import { Button } from './ui/Button';
import { PageControls, PAGE_SIZE } from './PageControls';
import { DiffStatus, MatchedPair, compareNames, normalizeName, pairDifference } from '../utils/matcher';
import { isPairMarked, isZeroValuePair } from '../utils/pairFilters';
import { useNumberFormat, useSettings } from '../utils/useSettings';

type SortOption = 'default' | 'asc' | 'desc';

const STATUS_STYLE: Record<DiffStatus, { label: string; Icon: LucideIcon; row: string; badge: string; amount: string }> = {
  IDENTICAL: {
    label: 'Unchanged',
    Icon: CheckCircle2,
    row: '',
    badge: 'bg-emerald-100/70 dark:bg-emerald-900/70 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800',
    amount: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50',
  },
  VALUES_CHANGED: {
    label: 'Values Changed',
    Icon: ArrowRightLeft,
    row: 'bg-blue-50/25 dark:bg-blue-950/25',
    badge: 'bg-blue-100/70 dark:bg-blue-900/70 text-blue-800 dark:text-blue-200 border-blue-200 dark:border-blue-800',
    amount: 'text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50',
  },
  DATASET_A_ONLY: {
    label: 'Dataset A Only',
    Icon: UserMinus,
    row: 'bg-amber-50/20 dark:bg-amber-950/15',
    badge: 'bg-amber-100/70 dark:bg-amber-900/70 text-amber-800 dark:text-amber-200 border-amber-200 dark:border-amber-800',
    amount: 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50',
  },
  DATASET_B_ONLY: {
    label: 'Dataset B Only',
    Icon: UserPlus,
    row: 'bg-purple-50/15 dark:bg-purple-950/15',
    badge: 'bg-purple-100/70 dark:bg-purple-900/70 text-purple-800 dark:text-purple-200 border-purple-200 dark:border-purple-800',
    amount: 'text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/50',
  },
};

const controlClass =
  'py-1.5 px-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer';
const iconButtonClass =
  'p-1.5 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 rounded-md transition-colors active:scale-95';

interface RowActions {
  onEditPair: (pair: MatchedPair) => void;
  onDeletePair: (pair: MatchedPair) => void;
  onUnmatchPair: (pair: MatchedPair) => void;
  onManualMatch: (pair: MatchedPair) => void;
  onToggleMark: (pair: MatchedPair) => void;
}

interface DiffRowProps extends RowActions {
  pair: MatchedPair;
  number: number;
  marked: boolean;
}

const EntryCell = memo(function EntryCell({ record, empty }: { record: MatchedPair['row1Record']; empty: string }) {
  const { value } = useNumberFormat();
  if (!record) return <div className="text-slate-400 italic text-[11px]">{empty}</div>;
  return (
    <div>
      <div className="font-semibold text-slate-900 dark:text-slate-100 text-xs">{record.name}</div>
      <div className="mt-1">
        <span className="inline-block px-2 py-0.5 rounded text-xs font-mono font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
          {value(record.contribution)}
        </span>
      </div>
    </div>
  );
});

const DiffRow = memo(function DiffRow({ pair, number, marked, onEditPair, onDeletePair, onUnmatchPair, onManualMatch, onToggleMark }: DiffRowProps) {
  const { value } = useNumberFormat();
  const { row1Record: a, row2Record: b } = pair;
  const style = STATUS_STYLE[pair.status];
  const difference = pairDifference(pair);
  const differenceText = difference === 0 ? value(0) : `${difference > 0 ? '+' : ''}${value(difference)}`;

  return (
    <tr
      data-marked={marked || undefined}
      className={`diff-row hover:bg-slate-50/90 dark:hover:bg-slate-800/90 transition-colors duration-150 ${style.row}`}
    >
      <td className="row-number">
        <Button
          className="row-mark"
          aria-pressed={marked}
          aria-label={`${marked ? 'Unmark' : 'Mark'} row ${number}`}
          title={marked ? 'Marked: click to unmark' : 'Click to mark this row'}
          onClick={() => onToggleMark(pair)}
        >
          <Bookmark size={14} fill={marked ? 'currentColor' : 'none'} />
          <span>{number}</span>
        </Button>
      </td>

      <td className="py-3 px-3"><EntryCell record={a} empty="— No Dataset A record —" /></td>
      <td className="py-3 px-3"><EntryCell record={b} empty="— Missing in Dataset B —" /></td>

      <td className="py-3 px-3">
        {a && b ? (
          <div>
            <div className="flex items-center gap-1.5">
              <span className={`font-semibold font-mono tabular-nums ${pair.nameSimilarityScore === 0 ? 'name-match-zero' : 'name-match-positive'}`}>
                {pair.nameSimilarityScore}%
              </span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400">
                ({pair.distinctSimilaritiesCount} common {pair.distinctSimilaritiesCount === 1 ? 'part' : 'parts'})
              </span>
            </div>
            {pair.matchedTokens.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-1">
                {pair.matchedTokens.map(token => (
                  <span key={token} className="text-[10px] px-1.5 py-0.2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded border border-slate-200 dark:border-slate-700 capitalize font-medium">
                    {token}
                  </span>
                ))}
              </div>
            )}
          </div>
        ) : (
          <span className="text-slate-400 text-[11px]">N/A (Single entry)</span>
        )}
      </td>

      <td className="py-3 px-3 text-right">
        <div className="flex flex-col items-end">
          <span className={`inline-block px-2 py-0.5 rounded text-xs font-mono font-semibold ${style.amount}`}>{differenceText}</span>
          {pair.status === 'VALUES_CHANGED' && !!a?.contribution && (
            <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono mt-0.5">
              {pair.percentChange > 0 ? '+' : ''}{pair.percentChange.toFixed(1)}% change
            </div>
          )}
        </div>
      </td>

      <td className="py-3 px-3 text-center">
        <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border ${style.badge}`}>
          <style.Icon className="w-3 h-3" />
          {style.label}
        </span>
      </td>

      <td className="py-3 px-3 text-center">
        <div className="flex items-center justify-center gap-1.5">
          {a && b ? (
            <Button
              onClick={() => onUnmatchPair(pair)}
              className="not-match-button inline-flex items-center justify-center p-1.5 bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/80 rounded-md transition-all active:scale-95 shadow-2xs"
              title="Not a match: split into separate Dataset A and Dataset B entries"
              aria-label="Not a match"
            >
              <Unlink className="w-3.5 h-3.5 shrink-0" />
            </Button>
          ) : (
            <Button
              onClick={() => onManualMatch(pair)}
              className={`match-with-button inline-flex items-center justify-center ${iconButtonClass}`}
              title={`Match this entry with an entry from ${a ? 'Dataset B' : 'Dataset A'}`}
              aria-label="Match with another entry"
            >
              <Link2 className="w-4 h-4 shrink-0" />
            </Button>
          )}
          <Button onClick={() => onEditPair(pair)} className={iconButtonClass} title="Edit record" aria-label="Edit record">
            <Pencil className="w-3.5 h-3.5" />
          </Button>
          <Button
            onClick={() => onDeletePair(pair)}
            className="p-1.5 hover:bg-red-50 dark:hover:bg-red-950/50 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-md transition-colors active:scale-95"
            title="Delete record"
            aria-label="Delete record"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </Button>
        </div>
      </td>
    </tr>
  );
});

interface DiffTableProps extends RowActions {
  pairs: MatchedPair[];
  markedIds: ReadonlySet<string>;
  activeFilter: string;
  onFilterChange: (filter: string) => void;
  onClearMarks: () => void;
}

export function DiffTable({ pairs, markedIds, activeFilter, onFilterChange, onClearMarks, ...actions }: DiffTableProps) {
  const { settings, updateSettings } = useSettings();
  const hideZero = settings.hideZeroEntries;
  const [searchTerm, setSearchTerm] = useState('');
  const [sortOption, setSortOption] = useState<SortOption>('default');
  const [page, setPage] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const search = normalizeName(useDeferredValue(searchTerm));

  useEffect(() => setPage(0), [activeFilter, search, sortOption, hideZero]);

  const counts = useMemo(() => {
    let marked = 0;
    let zero = 0;
    let shown = 0;
    for (const pair of pairs) {
      const isZero = isZeroValuePair(pair);
      if (isPairMarked(pair, markedIds)) marked++;
      if (isZero) zero++;
      if (!(hideZero && isZero)) shown++;
    }
    return { marked, zero, shown };
  }, [pairs, markedIds, hideZero]);

  const { rows, hiddenZero } = useMemo(() => {
    const rows: MatchedPair[] = [];
    let hiddenZero = 0;
    for (const pair of pairs) {
      if (activeFilter === 'MARKED' ? !isPairMarked(pair, markedIds)
        : activeFilter === 'ZERO' ? !isZeroValuePair(pair)
        : activeFilter !== 'ALL' && pair.status !== activeFilter) continue;
      if (search) {
        const haystack = `${normalizeName(pair.row1Record?.name ?? '')} ${normalizeName(pair.row2Record?.name ?? '')} ${normalizeName(pair.matchedTokens.join(' '))}`;
        if (!haystack.includes(search)) continue;
      }
      if (activeFilter === 'ALL' && hideZero && isZeroValuePair(pair)) {
        hiddenZero++;
        continue;
      }
      rows.push(pair);
    }
    if (sortOption !== 'default') {
      const direction = sortOption === 'asc' ? 1 : -1;
      const nameOf = (pair: MatchedPair) => (pair.row1Record?.name || pair.row2Record?.name || '').trim();
      // Empty names always go last, whichever way the list is sorted.
      rows.sort((x, y) => {
        const a = nameOf(x), b = nameOf(y);
        return !a || !b ? (a ? -1 : b ? 1 : 0) : direction * compareNames(a, b);
      });
    }
    return { rows, hiddenZero };
  }, [pairs, markedIds, activeFilter, search, sortOption, hideZero]);

  // Editing or deleting can shrink the list; stay on the same page when possible.
  const currentPage = Math.min(page, Math.max(0, Math.ceil(rows.length / PAGE_SIZE) - 1));
  const visibleRows = rows.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);

  const scrollTo = (position: 'top' | 'bottom') => {
    for (const el of [scrollRef.current, document.getElementById('app-scroll')]) {
      el?.scrollTo({ top: position === 'top' ? 0 : el.scrollHeight, behavior: 'smooth' });
    }
  };

  const emptyMessage = (() => {
    if (activeFilter === 'MARKED' && counts.marked === 0) {
      return { title: 'No marked rows yet', hint: 'Click the bookmark next to a row number to mark it.' };
    }
    if (activeFilter === 'ZERO' && counts.zero === 0) {
      return { title: 'No zero-value entries', hint: 'Every entry has a value.' };
    }
    if (hiddenZero > 0 && !search) {
      return { title: 'Only zero-value entries here', hint: 'They are hidden because “Hide zero-value entries” is on.' };
    }
    return { title: 'No records found', hint: 'Try a different search or filter.' };
  })();

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 shadow-xs overflow-hidden diff-table relative">
      <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[280px]">
          <div className="relative flex-1 min-w-[180px] max-w-sm">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              onKeyDown={e => e.key === 'Escape' && setSearchTerm('')}
              placeholder="Search names"
              aria-label="Search names"
              className="w-full pl-9 pr-8 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-slate-800 dark:text-slate-200 transition-all"
            />
            {searchTerm && (
              <Button
                onClick={() => setSearchTerm('')}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                title="Clear search"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <Filter className="w-3.5 h-3.5" />
            <select value={activeFilter} onChange={e => onFilterChange(e.target.value)} aria-label="Filter entries by status" className={controlClass}>
              <option value="ALL">All Entries ({counts.shown})</option>
              <option value="MARKED">Marked ({counts.marked})</option>
              <option value="ZERO">Zero Values ({counts.zero})</option>
              <option value="IDENTICAL">Identical Records</option>
              <option value="VALUES_CHANGED">Values Changed</option>
              <option value="DATASET_A_ONLY">Dataset A Only</option>
              <option value="DATASET_B_ONLY">Dataset B Only</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <ArrowUpDown className="w-3.5 h-3.5" />
            <select value={sortOption} onChange={e => setSortOption(e.target.value as SortOption)} aria-label="Sort entries" className={controlClass}>
              <option value="default">Original order</option>
              <option value="asc">0–9, then A → Z</option>
              <option value="desc">Z → A, then 9–0</option>
            </select>
          </div>

          <Button
            className="chip-toggle"
            aria-pressed={hideZero}
            onClick={() => updateSettings({ hideZeroEntries: !hideZero })}
            title="Hide entries with zero or empty values from All Entries"
          >
            <EyeOff size={14} />Hide zero values
          </Button>
        </div>

        <div className="flex items-center border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden bg-slate-50 dark:bg-slate-800 shadow-2xs">
          <Button onClick={() => scrollTo('top')} className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-600 dark:text-slate-300 transition-colors" title="Jump to top" aria-label="Jump to top">
            <ArrowUp className="w-3.5 h-3.5" />
          </Button>
          <div className="w-px h-4 bg-slate-200 dark:bg-slate-700" />
          <Button onClick={() => scrollTo('bottom')} className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-600 dark:text-slate-300 transition-colors" title="Jump to bottom" aria-label="Jump to bottom">
            <ArrowDown className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      <div ref={scrollRef} className="overflow-x-auto max-h-[600px] overflow-y-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 shadow-2xs">
            <tr className="text-slate-600 dark:text-slate-300 font-semibold uppercase tracking-wider text-[11px]">
              <th className="py-2.5 px-3 w-16 text-center" title="Row number. Click the bookmark on a row to mark it.">#</th>
              <th className="py-2.5 px-3 min-w-[210px]">Dataset A</th>
              <th className="py-2.5 px-3 min-w-[210px]">Dataset B</th>
              <th className="py-2.5 px-3 min-w-[140px]">Name match</th>
              <th className="py-2.5 px-3 min-w-[150px] text-right">Difference</th>
              <th className="py-2.5 px-3 min-w-[140px] text-center">Status</th>
              <th className="py-2.5 px-3 min-w-[120px] text-center">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-12 text-center text-slate-400">
                  <div className="max-w-xs mx-auto">
                    <Info className="w-8 h-8 mx-auto mb-2" />
                    <p className="font-medium text-slate-600 dark:text-slate-300">{emptyMessage.title}</p>
                    <p className="text-[11px] text-slate-400 mt-1">{emptyMessage.hint}</p>
                  </div>
                </td>
              </tr>
            ) : (
              visibleRows.map((pair, index) => (
                <DiffRow
                  key={pair.id}
                  pair={pair}
                  number={currentPage * PAGE_SIZE + index + 1}
                  marked={isPairMarked(pair, markedIds)}
                  {...actions}
                />
              ))
            )}
          </tbody>
        </table>
      </div>

      <PageControls page={currentPage} count={rows.length} onChange={next => { setPage(next); scrollRef.current?.scrollTo({ top: 0 }); }} />
      <div className="p-3 bg-slate-50/90 dark:bg-slate-800/90 border-t border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <div>
          Showing <span className="font-semibold text-slate-700 dark:text-slate-300">{rows.length}</span> of{' '}
          <span className="font-semibold text-slate-700 dark:text-slate-300">{pairs.length}</span> total entries
          {hiddenZero > 0 && (
            <>
              {' · '}{hiddenZero} zero-value {hiddenZero === 1 ? 'entry' : 'entries'} hidden{' '}
              <Button className="footer-link" onClick={() => updateSettings({ hideZeroEntries: false })}>Show</Button>
            </>
          )}
        </div>
        <div className="flex items-center gap-3">
          {activeFilter === 'MARKED' && counts.marked > 0 && (
            <Button className="footer-link" onClick={onClearMarks}>Unmark all</Button>
          )}
          <Button className="footer-link" onClick={() => scrollTo('top')}>
            <ArrowUp className="w-3 h-3" /> Back to top
          </Button>
        </div>
      </div>
    </div>
  );
}
