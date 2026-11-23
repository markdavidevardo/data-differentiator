import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { noteTitle, parseNotes, searchNotes, type Note } from './notes.ts';
import { emptyTextHistory, recordEdit, redoEdit, undoEdit } from './textHistory.ts';

const note = (id: string, title: string, body: string, updatedAt: number): Note => ({ id, title, body, updatedAt });

describe('notes', () => {
  it('ignores broken entries when loading', () => {
    assert.deepEqual(parseNotes([{ id: 'a', title: 't', body: 'b', updatedAt: 5 }, { id: 3 }, null]), [note('a', 't', 'b', 5)]);
    assert.deepEqual(parseNotes('nope'), []);
  });

  it('falls back to the first line when there is no title', () => {
    assert.equal(noteTitle(note('a', ' ', 'Buy rice\nand eggs', 0)), 'Buy rice');
    assert.equal(noteTitle(note('a', '', '', 0)), 'Untitled note');
  });

  it('searches title and body, newest first', () => {
    const notes = [note('a', 'Groceries', 'rice', 1), note('b', 'Work', 'send RICE report', 3), note('c', 'Ideas', 'app', 2)];
    assert.deepEqual(searchNotes(notes, 'rice').map(n => n.id), ['b', 'a']);
    assert.deepEqual(searchNotes(notes, '').map(n => n.id), ['b', 'c', 'a']);
  });
});

describe('text history', () => {
  it('undoes and redoes', () => {
    let h = recordEdit(emptyTextHistory<string>(), 'a', 1000);
    h = recordEdit(h, 'ab', 5000);
    const undone = undoEdit(h, 'abc')!;
    assert.equal(undone.value, 'ab');
    const redone = redoEdit(undone.history, 'ab')!;
    assert.equal(redone.value, 'abc');
    assert.equal(undoEdit(emptyTextHistory<string>(), 'x'), null);
  });

  it('merges quick typing into one step', () => {
    let h = recordEdit(emptyTextHistory<string>(), '', 1000);
    h = recordEdit(h, 'a', 1200);
    h = recordEdit(h, 'ab', 1400);
    assert.deepEqual(h.past, ['']);
  });

  it('clears redo after a new edit', () => {
    const undone = undoEdit(recordEdit(emptyTextHistory<string>(), 'a', 1), 'b')!;
    assert.equal(recordEdit(undone.history, 'a', 9999).future.length, 0);
  });
});

import { notesToText } from './notesExport.ts';

describe('notes export', () => {
  it('writes each note with its name and a separator', () => {
    const text = notesToText([note('a', 'One', 'first', 1), note('b', '', 'second line\nmore', 2)]);
    assert.ok(text.startsWith('One\n'));
    assert.ok(text.includes('first'));
    assert.ok(text.includes('----------------------------------------'));
    assert.ok(text.includes('second line\n'));
  });
});
