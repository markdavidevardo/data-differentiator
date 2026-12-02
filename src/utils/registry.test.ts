import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  cellKey, createSheet, defaultRegistry, deleteColumns, deleteRows, findCells, insertColumn,
  insertRows, parseRegistry, parseTsv, pasteBlock, readableOn, archiveSheet, blankSheet, columnLetters, moveSheet, resetSheet, restoreSheet, resizeColumns, resizeRows, setAligns, setCells, setFills, sheetToCsv, toTsv,
} from './registry.ts';
import { emptyHistory, recordSnapshot, redoSnapshot, undoSnapshot } from './snapshotHistory.ts';

const sheet = () => setCells(createSheet('S', 3), [
  { row: 0, column: 0, text: 'Juan Cruz' }, { row: 0, column: 1, text: 'Paid' }, { row: 0, column: 2, text: 'unpaid' },
  { row: 1, column: 0, text: 'Ana' }, { row: 1, column: 3, text: 'PAID 5/12' },
]);

describe('colour', () => {
  it('picks readable text', () => {
    assert.equal(readableOn('#ffffff'), '#111111');
    assert.equal(readableOn('#000000'), '#ffffff');
    assert.equal(readableOn('#ef4444'), '#ffffff');
    assert.equal(readableOn('#fbbf24'), '#111111');
  });
});

describe('editing', () => {
  it('sets, clears and ignores no-op edits', () => {
    const s = sheet();
    assert.equal(setCells(s, [{ row: 0, column: 1, text: 'Paid' }]), s);
    const cleared = setCells(s, [{ row: 0, column: 1, text: '' }]);
    assert.equal(cleared.cells[cellKey(s.rows[0].id, s.columns[1].id)], undefined);
  });

  it('delete rows and columns together with their cells, keeping names and one of each', () => {
    const s = sheet();
    const noRow = deleteRows(s, 0, 0);
    assert.equal(noRow.rows.length, 2);
    assert.ok(Object.keys(noRow.cells).every(key => !key.startsWith(s.rows[0].id)));
    assert.equal(deleteRows(createSheet('S', 1), 0, 0).rows.length, 1);
    const noCol = deleteColumns(s, 0, 1);
    assert.equal(noCol.columns[0].title, 'Feb');
    assert.equal(noCol.columns.length, s.columns.length - 2);
    assert.equal(deleteColumns(s, 0, s.columns.length - 1), s);
    assert.equal(insertColumn(s, 0).columns[0].title, 'New column');
  });

  it('a new sheet is empty, with lettered columns like Excel', () => {
    const sheet = blankSheet('Sheet 2');
    assert.deepEqual(sheet.columns.map(column => column.title).slice(0, 3), ['A', 'B', 'C']);
    assert.equal(sheet.columns.length, 10);
    assert.equal(sheet.rows.length, 30);
    assert.equal(Object.keys(sheet.cells).length, 0);
    assert.equal(sheet.columns.some(column => column.title === 'Jan'), false);
    assert.deepEqual([0, 25, 26, 27, 51, 52].map(columnLetters), ['A', 'Z', 'AA', 'AB', 'AZ', 'BA']);
  });

  it('moves, archives and restores sheets', () => {
    const [a, b, c] = ['A', 'B', 'C'].map(name => createSheet(name));
    const data = { sheets: [a, b, c], activeSheetId: a.id };
    const names = (d: typeof data) => d.sheets.map(sheet => sheet.name).join('');
    assert.equal(names(moveSheet(data, c.id, a.id)), 'CAB');
    assert.equal(names(moveSheet(data, a.id, null)), 'BCA');
    assert.equal(names(moveSheet(data, a.id, c.id)), 'BAC');
    assert.equal(moveSheet(data, b.id, c.id), data);
    assert.equal(moveSheet(data, b.id, b.id), data);

    const archived = archiveSheet(data, a.id);
    assert.equal(archived.sheets[0].archived, true);
    assert.equal(archived.activeSheetId, b.id);
    assert.equal(names(archived), 'ABC');
    assert.equal(archiveSheet(archiveSheet(archived, b.id), c.id).sheets.filter(sheet => !sheet.archived).length, 1);
    const restored = restoreSheet(archived, a.id);
    assert.equal(restored.sheets[0].archived, undefined);
    assert.equal(restored.activeSheetId, a.id);
    assert.equal(restoreSheet(restored, a.id), restored);

    const saved = parseRegistry(JSON.parse(JSON.stringify(archived)));
    assert.equal(saved.sheets[0].archived, true);
    const broken = parseRegistry({ sheets: archived.sheets.map(sheet => ({ ...sheet, archived: true })), activeSheetId: a.id });
    assert.equal(broken.sheets.filter(sheet => !sheet.archived).length, 1);
    assert.equal(parseRegistry({ ...JSON.parse(JSON.stringify(archived)), activeSheetId: a.id }).activeSheetId, b.id);
  });

  it('pasted rows and columns take the size of the last ones, and equal sizes change nothing', () => {
    let s = createSheet('S', 2);
    s = resizeRows(s, s.rows.map(row => row.id), 20);
    s = resizeColumns(s, s.columns.slice(1).map(column => column.id), 60);
    const pasted = pasteBlock(s, { row: 0, column: 0 }, [['a', 'b', 'c'], ['d'], ['e']]).sheet;
    assert.equal(pasted.rows.length, 3);
    assert.equal(pasted.rows[2].height, 20);
    const wide = pasteBlock(s, { row: 0, column: 10 }, [['x', 'y', 'z', 'w']]).sheet;
    assert.deepEqual(wide.columns.slice(-3).map(column => column.width), [60, 60, 60]);
    assert.equal(resizeRows(s, s.rows.map(row => row.id), 20), s);
    assert.equal(resizeColumns(s, s.columns.slice(1).map(column => column.id), 60), s);
  });

  it('aligns text per cell, resets it, and drops it with rows and columns', () => {
    const s = setAligns(createSheet('S', 3), [0, 1], [1, 2], 'right');
    assert.equal(Object.keys(s.aligns).length, 4);
    assert.equal(setAligns(s, [0, 1], [1, 2], 'right'), s);
    assert.equal(Object.keys(setAligns(s, [0, 0], [1, 2], null).aligns).length, 2);
    assert.equal(Object.keys(deleteRows(s, 0, 0).aligns).length, 2);
    assert.equal(Object.keys(deleteColumns(s, 1, 1).aligns).length, 2);
    assert.equal(Object.keys(resetSheet(s).aligns).length, 0);
    const copy = parseRegistry(JSON.parse(JSON.stringify({ sheets: [{ ...s, aligns: { ...s.aligns, bad: 'right', [Object.keys(s.aligns)[0]]: 'justify' } }], activeSheetId: s.id })));
    assert.equal(Object.keys(copy.sheets[0].aligns).length, 3);
  });

  it('fill whole rows, columns and cells, and drop fills with them', () => {
    const s = setFills(createSheet('S', 3), [1, 1], [0, 12], '#00FF00');
    assert.equal(Object.keys(s.fills).length, 13);
    assert.equal(s.fills[cellKey(s.rows[1].id, s.columns[5].id)], '#00ff00');
    const col = setFills(s, [0, 2], [2, 2], '#ff0000');
    assert.equal(col.fills[cellKey(s.rows[1].id, s.columns[2].id)], '#ff0000');
    assert.equal(setFills(col, [0, 2], [2, 2], '#ff0000'), col);
    assert.equal(Object.keys(setFills(col, [0, 2], [0, 12], null).fills).length, 0);
    assert.equal(Object.keys(deleteRows(s, 1, 1).fills).length, 0);
    assert.equal(Object.keys(deleteColumns(s, 0, 0).fills).length, 12);
  });

  it('new rows and columns inherit the fill next to them when asked', () => {
    const s = setFills(createSheet('S', 2), [0, 0], [0, 12], '#00ff00');
    const below = insertRows(s, 1, 2, true);
    assert.equal(Object.keys(below.fills).length, 39);
    assert.equal(Object.keys(insertRows(s, 1, 2).fills).length, 13);
    const filled = setFills(createSheet('S', 2), [0, 1], [1, 1], '#0000ff');
    assert.equal(Object.keys(insertColumn(filled, 2, 'x', true).fills).length, 4);
  });

  it('reset a sheet to one blank cell', () => {
    const s = resetSheet(setFills(sheet(), [0, 0], [0, 1], '#00ff00'));
    assert.equal(s.rows.length, 1);
    assert.equal(s.columns.length, 1);
    assert.deepEqual(s.cells, {});
    assert.deepEqual(s.fills, {});
  });
});

describe('copy and paste', () => {
  it('round-trips tabs, quotes and line breaks', () => {
    const s = setCells(createSheet('S', 2), [{ row: 0, column: 0, text: 'a\tb' }, { row: 0, column: 1, text: 'say "hi"\nnow' }, { row: 1, column: 1, text: 'x' }]);
    const tsv = toTsv(s, [0, 1], [0, 1]);
    assert.deepEqual(parseTsv(tsv), [['a\tb', 'say "hi"\nnow'], ['', 'x']]);
  });

  it('reads Excel text with Windows line endings and a trailing newline', () => {
    assert.deepEqual(parseTsv('a\tb\r\nc\td\r\n'), [['a', 'b'], ['c', 'd']]);
  });

  it('grows the sheet to fit a pasted block', () => {
    const s = createSheet('S', 1);
    const { sheet: next, cells } = pasteBlock(s, { row: 0, column: 12 }, [['a', 'b'], ['c', 'd']]);
    assert.equal(cells, 4);
    assert.equal(next.rows.length, 2);
    assert.equal(next.columns.length, s.columns.length + 1);
  });

  it('fills the whole selection with one pasted value', () => {
    const s = createSheet('S', 3);
    const { sheet: next, cells } = pasteBlock(s, { row: 0, column: 1 }, [['Paid']], { rows: [0, 2], columns: [1, 2] });
    assert.equal(cells, 6);
    assert.equal(Object.keys(next.cells).length, 6);
  });
});

describe('search, export and loading', () => {
  it('finds cells in reading order, with options', () => {
    const data = defaultRegistry();
    data.sheets[0] = sheet();
    data.activeSheetId = data.sheets[0].id;
    assert.equal(findCells(data, 'paid', false, false).length, 3);
    assert.equal(findCells(data, 'paid', true, false).length, 1);
    assert.equal(findCells(data, 'PAID', true, false).length, 1);
    assert.equal(findCells(data, '', false, false).length, 0);
  });

  it('writes CSV with quoting', () => {
    const s = setCells(createSheet('S', 1), [{ row: 0, column: 0, text: 'Cruz, Juan' }]);
    assert.equal(sheetToCsv(s).split('\r\n')[1].startsWith('"Cruz, Juan",'), true);
  });

  it('repairs broken stored data', () => {
    assert.equal(parseRegistry(null).sheets.length, 1);
    const data = parseRegistry({ sheets: [{ id: 's1', name: 'A', columns: [], rows: [{ id: 'r1', height: 9999 }], cells: { 'r1|zzz': 'x' } }], activeSheetId: 'missing' });
    assert.equal(data.activeSheetId, 's1');
    assert.equal(data.sheets[0].columns.length, 1);
    assert.equal(data.sheets[0].rows[0].height, 260);
    assert.deepEqual(data.sheets[0].cells, {});
    assert.deepEqual(data.sheets[0].fills, {});
  });
});

describe('snapshot history', () => {
  it('undoes, redoes and merges quick repeats', () => {
    let h = recordSnapshot(emptyHistory<number>(), 1, 'resize', 1000, 'k');
    h = recordSnapshot(h, 2, 'resize', 1500, 'k');
    assert.equal(h.past.length, 1);
    const undone = undoSnapshot(h, 3)!;
    assert.equal(undone.restore, 1);
    const redone = redoSnapshot(undone.history, 1)!;
    assert.equal(redone.restore, 3);
    assert.equal(undoSnapshot(emptyHistory<number>(), 0), null);
    // Separate actions with the same label stay separate.
    const two = recordSnapshot(recordSnapshot(emptyHistory<number>(), 1, 'paste', 1000), 2, 'paste', 1100);
    assert.equal(two.past.length, 2);
  });
});
