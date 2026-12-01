import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseBackup } from './backup.ts';

describe('parseBackup', () => {
  it('reads a backup exported by the app', () => {
    const data = parseBackup(JSON.stringify({
      version: '1',
      row1: [{ id: 'a1', name: 'Juan Cruz', contribution: 500 }],
      row2: [{ name: 'Maria', contribution: '250.5' }],
      historyList: [{ id: 'h1', timestamp: 1, title: 'x', row1Records: [], row2Records: [] }],
      rejectedPairs: ['a:::b'],
      markedIds: ['a1', 7],
      manualPairs: { a1: 'b1', a2: 5 },
      settings: { hideZeroEntries: true },
      theme: 'dark',
    }));
    assert.equal(data.row1.length, 1);
    assert.equal(data.row2[0].contribution, 250.5);
    assert.ok(data.row2[0].id);
    assert.equal(data.historyList.length, 1);
    assert.deepEqual(data.rejectedPairs, ['a:::b']);
    assert.equal(data.theme, 'dark');
    assert.deepEqual(data.markedIds, ['a1']);
    assert.deepEqual(data.manualPairs, { a1: 'b1' });
    assert.deepEqual(data.settings, { hideZeroEntries: true, thousandsSeparator: true });
  });

  it('leaves marks and settings empty for older backups', () => {
    const data = parseBackup('{"row1":[]}');
    assert.deepEqual(data.markedIds, []);
    assert.equal(data.settings, undefined);
    assert.equal(data.notes, undefined);
  });

  it('reads notes and drops broken ones', () => {
    const data = parseBackup(JSON.stringify({ row1: [], notes: [{ id: 'n1', title: 'T', body: 'B', updatedAt: 1 }, { id: 2 }] }));
    assert.deepEqual(data.notes, [{ id: 'n1', title: 'T', body: 'B', updatedAt: 1 }]);
  });

  it('reads the registry and repairs it', () => {
    const data = parseBackup(JSON.stringify({ row1: [], registry: { sheets: [{ id: 's1', name: 'A', columns: [{ id: 'c1', title: 'Name', width: 200 }], rows: [{ id: 'r1', height: 30 }], cells: { 'r1|c1': 'Ana' } }] } }));
    assert.equal(data.registry?.sheets[0].cells['r1|c1'], 'Ana');
    assert.equal(parseBackup('{"row1":[]}').registry, undefined);
  });

  it('accepts files saved with a byte-order mark', () => {
    assert.deepEqual(parseBackup('\uFEFF{"row1":[]}').row1, []);
  });

  it('rejects files that are not backups', () => {
    assert.throws(() => parseBackup('not json'), /not valid JSON/);
    assert.throws(() => parseBackup('{"foo":1}'), /not a Hopia backup/);
  });
});
