import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { ArrowRightLeft, ClipboardPaste, Download, Eraser, FileDiff, FilePen, Sheet, History, LayoutDashboard, Moon, Settings, Sun, Table2 } from 'lucide-react';
import { WindowsTitleBar } from './components/WindowsTitleBar';
import { SummaryCards } from './components/SummaryCards';
import { DiffTable } from './components/DiffTable';
import { RowDataEditor } from './components/RowDataEditor';
import { BulkImportModal } from './components/BulkImportModal';
import { ClearWorkspaceDialog } from './components/ClearWorkspaceDialog';
import { EditPairModal, type PairUpdates } from './components/EditPairModal';
import { PrintReportView } from './components/PrintReportView';
import { ManualMatchModal } from './components/ManualMatchModal';
import { ActionToast, type ToastMessage } from './components/ActionToast';
import { Button } from './components/ui/Button';
const HistoryModal = lazy(() => import('./components/HistoryModal').then(m => ({ default: m.HistoryModal })));
const SettingsModal = lazy(() => import('./components/SettingsModal').then(m => ({ default: m.SettingsModal })));
const NotesView = lazy(() => import('./components/NotesView').then(m => ({ default: m.NotesView })));
const RegistryView = lazy(() => import('./components/RegistryView').then(m => ({ default: m.RegistryView })));

import { changeThemeSmoothly } from './utils/themeTransition';
import { copyScreenText } from './utils/copyText';
import { DataEntry, MatchedPair, differentiateGroups, normalizeName } from './utils/matcher';
import { getHistory, saveHistorySession, HistorySession } from './utils/history';
import { AppBackupData, AppTheme, clearStoredAppData } from './utils/backup';
import { pairEntryIds, pruneMarks, toggleMarks } from './utils/pairFilters';
import { DEFAULT_SETTINGS } from './utils/settings';
import { useNotes } from './utils/useNotes';
import { useRegistry } from './utils/useRegistry';
import { defaultRegistry } from './utils/registry';
import { SettingsContext, useSettingsState } from './utils/useSettings';
import {
  WorkspaceSnapshot,
  describeListChange,
  emptyUndoState,
  recordChange,
  redoStep,
  undoStep,
} from './utils/undoHistory';

type Tab = 'diff' | 'editor' | 'report' | 'notes' | 'registry';
type Module = 'differentiator' | 'notes' | 'registry';

const KEYS = {
  row1: 'hopia_row1',
  row2: 'hopia_row2',
  rejected: 'hopia_rejected_pairs',
  manual: 'hopia_manual_pairs',
  marked: 'hopia_marked',
  theme: 'hopia_theme',
  history: 'hopia_history_v2',
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

const loadWorkspace = (): WorkspaceSnapshot => ({
  row1: readJson<DataEntry[]>(KEYS.row1, []),
  row2: readJson<DataEntry[]>(KEYS.row2, []),
  rejectedPairs: readJson<string[]>(KEYS.rejected, []),
  manualPairs: readJson<Record<string, string>>(KEYS.manual, {}),
  markedIds: readJson<string[]>(KEYS.marked, []),
});

const emptyWorkspace = (): WorkspaceSnapshot => ({ row1: [], row2: [], rejectedPairs: [], manualPairs: {}, markedIds: [] });
const NO_MANUAL_PAIRS: Record<string, string> = {};
const NO_MARKS: string[] = [];

const quote = (name?: string) => `“${(name || '').trim() || 'Untitled'}”`;

type Change = Partial<WorkspaceSnapshot> | ((current: WorkspaceSnapshot) => Partial<WorkspaceSnapshot>);

// The three main tools of the app. Data Differentiator has its own pages inside it.
const MODULES = [
  { key: 'differentiator', label: 'Data Differentiator', Icon: FileDiff, home: 'diff' },
  { key: 'registry', label: 'Registry', Icon: Sheet, home: 'registry' },
  { key: 'notes', label: 'Notes', Icon: FilePen, home: 'notes' },
] as const;

const DIFFERENTIATOR_PAGES = [
  { key: 'diff', label: 'Dashboard', Icon: LayoutDashboard },
  { key: 'editor', label: 'Data Editor', Icon: Table2 },
  { key: 'report', label: 'Export', Icon: Download },
] as const;

const moduleOf = (tab: Tab): Module => (tab === 'notes' || tab === 'registry' ? tab : 'differentiator');

const datasetName = (target: 'row1' | 'row2') => (target === 'row1' ? 'Dataset A' : 'Dataset B');

function useSeen(flag: boolean) {
  const [seen, setSeen] = useState(flag);
  useEffect(() => { if (flag) setSeen(true); }, [flag]);
  return seen;
}

export default function App() {
  const settingsValue = useSettingsState();
  const { updateSettings } = settingsValue;

  const [workspace, setWorkspaceState] = useState<WorkspaceSnapshot>(loadWorkspace);
  // Always the newest workspace, so back-to-back edits never build on stale data.
  const latest = useRef(workspace);
  const setWorkspace = useCallback((next: WorkspaceSnapshot) => {
    latest.current = next;
    setWorkspaceState(next);
  }, []);
  const { row1, row2, rejectedPairs, manualPairs = NO_MANUAL_PAIRS, markedIds = NO_MARKS } = workspace;
  const marked = useMemo(() => new Set(markedIds), [markedIds]);

  const [notes, setNotes] = useNotes();
  const [registry, setRegistry] = useRegistry();
  const [undo, setUndo] = useState(emptyUndoState);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [entryLabel, setEntryLabel] = useState('');
  const [activeTab, setActiveTab] = useState<Tab>('diff');
  const [visitedTabs, setVisitedTabs] = useState(() => new Set<Tab>(['diff']));
  // The page of Data Differentiator last open, so coming back lands where you left.
  const lastDiffPage = useRef<Tab>('diff');
  const [activeFilter, setActiveFilter] = useState('ALL');
  const tabScroll = useRef<Record<string, number>>({});
  const activeModule = moduleOf(activeTab);
  const isDifferentiator = activeModule === 'differentiator';

  const [historyList, setHistoryList] = useState<HistorySession[]>(() => getHistory());
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  // Once opened, a dialog stays mounted so it can play its closing animation.
  const settingsSeen = useSeen(isSettingsOpen);
  const historySeen = useSeen(isHistoryOpen);
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);
  const [editingPair, setEditingPair] = useState<MatchedPair | null>(null);
  const [matchingPair, setMatchingPair] = useState<MatchedPair | null>(null);
  const [bulkImportTarget, setBulkImportTarget] = useState<'row1' | 'row2' | null>(null);
  const [theme, setTheme] = useState<AppTheme>(() => (localStorage.getItem(KEYS.theme) as AppTheme) || 'system');

  const switchTab = (tab: Tab) => {
    const scroll = document.getElementById('app-scroll');
    if (scroll) tabScroll.current[activeTab] = scroll.scrollTop;
    setVisitedTabs(prev => new Set([...prev, tab]));
    if (moduleOf(tab) === 'differentiator') lastDiffPage.current = tab;
    setActiveTab(tab);
    requestAnimationFrame(() => {
      if (scroll) scroll.scrollTop = tabScroll.current[tab] || 0;
    });
  };

  const dismissToast = useCallback(() => setToast(null), []);
  const showToast = useCallback((message: Omit<ToastMessage, 'id'>) => setToast({ ...message, id: Date.now() }), []);

  // Every change to the workspace goes through here so it can be undone. Pass a function
  // to build the change from the newest data instead of a captured copy.
  const commit = useCallback((change: Change, label: string, announce = false, mergeKey?: string) => {
    const before = latest.current;
    const merged = { ...before, ...(typeof change === 'function' ? change(before) : change) };
    const alive = merged.markedIds ? pruneMarks(merged.markedIds, merged.row1, merged.row2) : [];
    const next = alive.length === (merged.markedIds?.length ?? 0) ? merged : { ...merged, markedIds: alive };
    setUndo(prev => recordChange(prev, before, label, Date.now(), mergeKey));
    setWorkspace(next);
    if (announce) showToast({ kind: 'action', text: label });
  }, [setWorkspace, showToast]);

  const commitList = useCallback((target: 'row1' | 'row2', update: (list: DataEntry[]) => DataEntry[]) => {
    const before = latest.current[target];
    const after = update(before);
    commit({ [target]: after }, describeListChange(datasetName(target), before, after));
  }, [commit]);

  // Each cell gets its own undo step, so one undo never wipes out other edited entries.
  const handleEditField = useCallback((target: 'row1' | 'row2', id: string, field: 'name' | 'contribution', value: string | number) => {
    const entry = latest.current[target].find(item => item.id === id);
    commit(
      current => ({ [target]: current[target].map(item => (item.id === id ? { ...item, [field]: value } : item)) }),
      `Edited ${quote(entry?.name)} in ${datasetName(target)}`,
      false,
      `edit:${target}:${id}:${field}`
    );
  }, [commit]);

  const toggleMark = useCallback((ids: string[], name?: string) => {
    const unmark = ids.some(id => latest.current.markedIds?.includes(id));
    commit(current => ({ markedIds: toggleMarks(current.markedIds ?? [], ids) }), `${unmark ? 'Unmarked' : 'Marked'} ${quote(name)}`);
  }, [commit]);

  const handleToggleMarkPair = useCallback(
    (pair: MatchedPair) => toggleMark(pairEntryIds(pair), pair.row1Record?.name || pair.row2Record?.name),
    [toggleMark]
  );

  const handleToggleMarkEntries = useCallback((ids: string[]) => {
    const { row1, row2 } = latest.current;
    toggleMark(ids, [...row1, ...row2].find(entry => entry.id === ids[0])?.name);
  }, [toggleMark]);

  const handleClearMarks = useCallback(() => commit({ markedIds: [] }, 'Removed all marks', true), [commit]);

  const handleUndo = useCallback(() => {
    const step = undoStep(undo, latest.current);
    if (!step) {
      showToast({ kind: 'info', text: 'Nothing to undo' });
      return;
    }
    setUndo(step.state);
    setWorkspace(step.restore);
    showToast({ kind: 'undo', text: step.label, remaining: step.state.past.length });
  }, [undo, setWorkspace, showToast]);

  const handleRedo = useCallback(() => {
    const step = redoStep(undo, latest.current);
    if (!step) {
      showToast({ kind: 'info', text: 'Nothing to redo' });
      return;
    }
    setUndo(step.state);
    setWorkspace(step.restore);
    showToast({ kind: 'redo', text: step.label, remaining: step.state.future.length });
  }, [undo, setWorkspace, showToast]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      if (!isDifferentiator || !(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isDifferentiator, handleUndo, handleRedo]);

  const copyScreen = useCallback(async () => {
    const lines = await copyScreenText();
    showToast({ kind: 'info', text: lines ? `Copied ${lines} lines of text` : 'Nothing to copy on this screen' });
  }, [showToast]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        copyScreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    const stopListening = window.electronAPI?.onCopyScreen?.(copyScreen);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      stopListening?.();
    };
  }, [copyScreen]);

  const changeTheme = (next: AppTheme) => {
    const root = document.documentElement;
    const willBeDark = next === 'dark' || (next === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    changeThemeSmoothly(
      () => {
        root.classList.toggle('dark', willBeDark);
        setTheme(next);
      },
      root.classList.contains('dark') !== willBeDark,
      flushSync
    );
  };

  useEffect(() => {
    localStorage.setItem(KEYS.theme, theme);
    const root = document.documentElement;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => root.classList.toggle('dark', theme === 'dark' || (theme === 'system' && media.matches));
    apply();
    if (theme !== 'system') return;
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme]);

  // Saved shortly after editing stops, and right away when the window closes.
  useEffect(() => {
    const persist = () => {
      try {
        localStorage.setItem(KEYS.row1, JSON.stringify(row1));
        localStorage.setItem(KEYS.row2, JSON.stringify(row2));
        localStorage.setItem(KEYS.rejected, JSON.stringify(rejectedPairs));
        localStorage.setItem(KEYS.manual, JSON.stringify(manualPairs));
        localStorage.setItem(KEYS.marked, JSON.stringify(markedIds));
      } catch (error) {
        console.error('Workspace save failed', error);
      }
    };
    const timer = window.setTimeout(persist, 250);
    window.addEventListener('pagehide', persist);
    window.addEventListener('beforeunload', persist);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pagehide', persist);
      window.removeEventListener('beforeunload', persist);
    };
  }, [row1, row2, rejectedPairs, manualPairs, markedIds]);

  const { pairs, summary } = useMemo(
    () => differentiateGroups(row1, row2, { minDistinctTokens: 2, minScoreThreshold: 65, rejectedPairs, manualPairs }),
    [row1, row2, rejectedPairs, manualPairs]
  );

  const refreshHistory = () => setHistoryList(getHistory());

  const handleBulkImport = (records: DataEntry[], target: 'row1' | 'row2', mode: 'append' | 'replace') => {
    const count = `${records.length} ${records.length === 1 ? 'entry' : 'entries'}`;
    const label = mode === 'append' ? `Pasted ${count} into ${datasetName(target)}` : `Replaced ${datasetName(target)} with ${count}`;
    commit(current => ({ [target]: mode === 'append' ? [...current[target], ...records] : records }), label, true);
  };

  const handleUnmatchPair = useCallback((pair: MatchedPair) => {
    const { row1Record: a, row2Record: b } = pair;
    if (!a || !b) return;
    commit(
      current => {
        const manual = { ...current.manualPairs };
        if (manual[a.id] === b.id) delete manual[a.id];
        const rejected = new Set([...current.rejectedPairs, `${a.id}:::${b.id}`, `${normalizeName(a.name)}:::${normalizeName(b.name)}`]);
        return { rejectedPairs: [...rejected], manualPairs: manual };
      },
      `Marked ${quote(a.name)} and ${quote(b.name)} as not a match`,
      true
    );
  }, [commit]);

  const handleManualMatch = (source: MatchedPair, target: DataEntry) => {
    const a = source.row1Record ?? target;
    const b = source.row2Record ?? target;
    const idKey = `${a.id}:::${b.id}`;
    const nameKey = `${normalizeName(a.name)}:::${normalizeName(b.name)}`;
    commit(
      current => {
        const manual = Object.fromEntries(Object.entries(current.manualPairs ?? {}).filter(([r1, r2]) => r1 !== a.id && r2 !== b.id));
        manual[a.id] = b.id;
        return { manualPairs: manual, rejectedPairs: current.rejectedPairs.filter(k => k !== idKey && k !== nameKey) };
      },
      `Matched ${quote(a.name)} with ${quote(b.name)}`,
      true
    );
  };

  // Unmatched entries from the dataset opposite the one being matched.
  const matchCandidates = useMemo(() => {
    if (!matchingPair) return [];
    const wantA = !matchingPair.row1Record;
    return pairs
      .filter(p => p.status === (wantA ? 'DATASET_A_ONLY' : 'DATASET_B_ONLY'))
      .map(p => (wantA ? p.row1Record : p.row2Record))
      .filter((entry): entry is DataEntry => !!entry);
  }, [matchingPair, pairs]);

  const handleSaveEditedPair = ({ row1Update, row2Update }: PairUpdates) => {
    const apply = (list: DataEntry[], update?: PairUpdates['row1Update']) =>
      update ? list.map(item => (item.id === update.id ? { ...item, name: update.name, contribution: update.contribution } : item)) : list;
    commit(
      current => ({ row1: apply(current.row1, row1Update), row2: apply(current.row2, row2Update) }),
      `Edited ${quote(row1Update?.name || row2Update?.name)}`,
      true
    );
  };

  const handleDeletePair = useCallback((pair: MatchedPair) => {
    commit(
      current => ({
        row1: pair.row1Record ? current.row1.filter(item => item.id !== pair.row1Record?.id) : current.row1,
        row2: pair.row2Record ? current.row2.filter(item => item.id !== pair.row2Record?.id) : current.row2,
      }),
      `Deleted ${quote(pair.row1Record?.name || pair.row2Record?.name)}`,
      true
    );
  }, [commit]);

  const handleConfirmClearWorkspace = () => {
    commit({ row1: [], row2: [], rejectedPairs: [], manualPairs: {} }, 'Cleared the workspace', true);
    setEntryLabel('');
    setActiveFilter('ALL');
    setIsClearConfirmOpen(false);
  };

  const handleRestoreBackup = (backup: AppBackupData) => {
    commit(
      { row1: backup.row1, row2: backup.row2, rejectedPairs: backup.rejectedPairs, manualPairs: backup.manualPairs, markedIds: backup.markedIds },
      'Restored a backup file'
    );
    setEntryLabel(backup.entryLabel);
    setActiveFilter('ALL');
    localStorage.setItem(KEYS.history, JSON.stringify(backup.historyList));
    setHistoryList(backup.historyList);
    if (backup.theme) setTheme(backup.theme);
    if (backup.settings) updateSettings(backup.settings);
    if (backup.notes) setNotes(backup.notes);
    if (backup.registry) setRegistry(backup.registry);
  };

  const handleClearAppData = () => {
    clearStoredAppData();
    setWorkspace(emptyWorkspace());
    setUndo(emptyUndoState());
    setNotes([]);
    setRegistry(defaultRegistry());
    setHistoryList([]);
    setEntryLabel('');
    setActiveFilter('ALL');
    setTheme('system');
    updateSettings(DEFAULT_SETTINGS);
    showToast({ kind: 'info', text: 'All app data was cleared' });
  };

  const handleSaveToHistory = () => {
    if (row1.length === 0 && row2.length === 0) return;
    saveHistorySession({
      category: 'General',
      title: entryLabel.trim() || 'Comparison',
      notes: `Differentiated ${row1.length} Dataset A vs ${row2.length} Dataset B entries`,
      row1Count: row1.length,
      row1TotalAmount: summary.row1TotalAmount,
      row2Count: row2.length,
      row2TotalAmount: summary.row2TotalAmount,
      netVariance: summary.netAmountDifference,
      identicalCount: summary.identicalCount,
      changedCount: summary.changedContributionCount,
      row1OnlyCount: summary.row1OnlyCount,
      row2OnlyCount: summary.row2OnlyCount,
      row1Records: [...row1],
      row2Records: [...row2],
    });
    refreshHistory();
    setSaveSuccessMsg('Saved to History!');
    setTimeout(() => setSaveSuccessMsg(null), 2500);
  };

  const handleRestoreSession = (session: HistorySession) => {
    commit(
      { row1: session.row1Records || [], row2: session.row2Records || [], manualPairs: {} },
      `Opened ${quote(session.title)} from History`,
      true
    );
    if (session.title) setEntryLabel(session.title);
    switchTab('diff');
  };

  // The pages of Data Differentiator, with the tools that belong to it.
  const differentiatorNav = (
    <div className="module-subnav">
      <div className="segmented" role="tablist" aria-label="Data Differentiator pages">
        {DIFFERENTIATOR_PAGES.map(({ key, label, Icon }) => (
          <Button key={key} role="tab" aria-selected={activeTab === key} className={`segment ${activeTab === key ? 'active' : ''}`} onClick={() => switchTab(key)}>
            <Icon size={16} />{label}
          </Button>
        ))}
      </div>
      <div className="module-actions">
        <Button className="text-action" title="History" onClick={() => setIsHistoryOpen(true)}>
          <History size={16} />History
        </Button>
        <Button className="text-action" title="Clear workspace" onClick={() => setIsClearConfirmOpen(true)}>
          <Eraser size={16} />Clear
        </Button>
      </div>
    </div>
  );

  return (
    <SettingsContext.Provider value={settingsValue}>
      <div className="app-shell">
        <WindowsTitleBar
          entryLabel={entryLabel}
          onChangeLabel={setEntryLabel}
          onSave={handleSaveToHistory}
          canSave={row1.length > 0 || row2.length > 0}
          saveSuccess={saveSuccessMsg}
          onUndo={handleUndo}
          onRedo={handleRedo}
          undoLabel={undo.past[undo.past.length - 1]?.label}
          redoLabel={undo.future[0]?.label}
          hideTools={!isDifferentiator}
        />

        <div className="desktop-workspace">
          <nav className="navigation-rail" aria-label="Main navigation">
            {MODULES.map(({ key, label, Icon, home }) => (
              <Button
                key={key}
                aria-label={label}
                className={`rail-item ${activeModule === key ? 'active' : ''}`}
                aria-current={activeModule === key ? 'page' : undefined}
                onClick={() => switchTab(key === 'differentiator' ? lastDiffPage.current : home)}
              >
                <span className="rail-icon">
                  <Icon size={22} />
                  {key === 'differentiator' && pairs.length > 0 && <span className="count-badge">{pairs.length}</span>}
                </span>
                <span className="rail-label">{label}</span>
              </Button>
            ))}
            <Button className="rail-item rail-settings" aria-label="Settings" title="Settings" onClick={() => setIsSettingsOpen(true)}>
              <span className="rail-icon"><Settings size={22} /></span><span className="rail-label">Settings</span>
            </Button>
            <Button
              className="icon-button theme-toggle"
              title={theme === 'dark' ? 'Switch to light' : 'Switch to dark'}
              aria-label="Toggle theme"
              onClick={() => changeTheme(document.documentElement.classList.contains('dark') ? 'light' : 'dark')}
            >
              {theme === 'dark' ? <Moon size={21} /> : <Sun size={21} />}
            </Button>
          </nav>

          <main id="app-scroll" className="workspace-content">
            {visitedTabs.has('diff') && (
              <div hidden={activeTab !== 'diff'} className="tab-panel" data-tab="diff">
                {differentiatorNav}
                <div className="page-heading">
                  <h1>Dashboard</h1>
                  <p>
                    {pairs.length
                      ? 'What matches, what changed and what is missing between your two datasets.'
                      : 'Your comparison results will show up here.'}
                  </p>
                </div>
                {pairs.length ? (
                  <>
                    <SummaryCards summary={summary} activeFilter={activeFilter} onFilterChange={setActiveFilter} />
                    <DiffTable
                      pairs={pairs}
                      markedIds={marked}
                      activeFilter={activeFilter}
                      onFilterChange={setActiveFilter}
                      onEditPair={setEditingPair}
                      onDeletePair={handleDeletePair}
                      onUnmatchPair={handleUnmatchPair}
                      onManualMatch={setMatchingPair}
                      onToggleMark={handleToggleMarkPair}
                      onClearMarks={handleClearMarks}
                    />
                  </>
                ) : (
                  <section className="empty-workspace">
                    <div className="comparison-illustration" aria-hidden="true">
                      <div className="illustrated-list"><i /><i /><i /><i /></div>
                      <div className="illustrated-list"><i /><i /><i /><i /></div>
                      <span><ArrowRightLeft size={28} /></span>
                    </div>
                    <h2>Compare two lists in seconds</h2>
                    <div className="empty-actions">
                      <Button className="primary-action" onClick={() => setBulkImportTarget('row1')}>
                        <ClipboardPaste size={18} />Paste Dataset A
                      </Button>
                      <Button className="secondary-action" onClick={() => setBulkImportTarget('row2')}>
                        <ClipboardPaste size={18} />Paste Dataset B
                      </Button>
                      <Button className="text-action" onClick={() => switchTab('editor')}>
                        <Table2 size={18} />Type entries manually
                      </Button>
                    </div>
                  </section>
                )}
              </div>
            )}

            {visitedTabs.has('editor') && (
              <div hidden={activeTab !== 'editor'} className="tab-panel" data-tab="editor">
                {differentiatorNav}
                <div className="page-heading heading-with-action">
                  <div>
                    <h1>Data Editor</h1>
                    <p>Dataset A and Dataset B</p>
                  </div>
                  <Button className="primary-action" onClick={() => switchTab('diff')}>
                    <ArrowRightLeft size={17} />View differences
                  </Button>
                </div>
                <RowDataEditor
                  row1={row1}
                  row2={row2}
                  markedIds={marked}
                  onUpdate={commitList}
                  onEditField={handleEditField}
                  onToggleMark={handleToggleMarkEntries}
                  onOpenBulkImport={setBulkImportTarget}
                />
              </div>
            )}

            {visitedTabs.has('report') && (
              <div hidden={activeTab !== 'report'} className="tab-panel" data-tab="report">
                {differentiatorNav}
                <div className="page-heading">
                  <h1>Export</h1>
                  <p>{pairs.length} comparison entries</p>
                </div>
                <PrintReportView pairs={pairs} summary={summary} sheetTitle={entryLabel} onChangeSheetTitle={setEntryLabel} />
              </div>
            )}

            {visitedTabs.has('notes') && (
              <div hidden={activeTab !== 'notes'} className="tab-panel fill" data-tab="notes">
                <Suspense fallback={null}>
                <NotesView
                  active={activeTab === 'notes'}
                  notes={notes}
                  onSave={note => setNotes(current => [note, ...current.filter(item => item.id !== note.id)])}
                  onDelete={ids => setNotes(current => current.filter(item => !ids.includes(item.id)))}
                />
                </Suspense>
              </div>
            )}

            {visitedTabs.has('registry') && (
              <div hidden={activeTab !== 'registry'} className="tab-panel fill" data-tab="registry">
                <Suspense fallback={null}>
                  <RegistryView active={activeTab === 'registry'} data={registry} onChange={setRegistry} />
                </Suspense>
              </div>
            )}
          </main>
        </div>

        <ManualMatchModal
          key={matchingPair?.id}
          pair={matchingPair}
          candidates={matchCandidates}
          onClose={() => setMatchingPair(null)}
          onMatch={handleManualMatch}
        />

        {isClearConfirmOpen && (
          <ClearWorkspaceDialog onCancel={() => setIsClearConfirmOpen(false)} onConfirm={handleConfirmClearWorkspace} />
        )}

        <EditPairModal isOpen={!!editingPair} pair={editingPair} onClose={() => setEditingPair(null)} onSave={handleSaveEditedPair} />

        <Suspense fallback={null}>
        {(isSettingsOpen || settingsSeen) && <SettingsModal
          isOpen={isSettingsOpen}
          onClose={() => setIsSettingsOpen(false)}
          row1={row1}
          row2={row2}
          rejectedPairs={rejectedPairs}
          manualPairs={manualPairs}
          markedIds={markedIds}
          notes={notes}
          registry={registry}
          entryLabel={entryLabel}
          historyList={historyList}
          currentTheme={theme}
          onChangeTheme={changeTheme}
          onRestoreBackup={handleRestoreBackup}
          onClearAppData={handleClearAppData}
        />}

        {(isHistoryOpen || historySeen) && <HistoryModal
          isOpen={isHistoryOpen}
          onClose={() => setIsHistoryOpen(false)}
          historyList={historyList}
          onRefreshHistory={refreshHistory}
          onRestoreSession={handleRestoreSession}
        />}
        </Suspense>

        {bulkImportTarget && (
          <BulkImportModal
            isOpen
            onClose={() => setBulkImportTarget(null)}
            targetGroup={bulkImportTarget}
            onImport={handleBulkImport}
          />
        )}

        <ActionToast
          message={toast}
          onDismiss={dismissToast}
          onUndo={undo.past.length ? handleUndo : undefined}
          onRedo={undo.future.length ? handleRedo : undefined}
        />
      </div>
    </SettingsContext.Provider>
  );
}
