import { downloadBlob, fileSafe } from './download.ts';
import { noteTitle, type Note } from './notes.ts';
import { wrapText } from './wrapText.ts';

const formatDate = (time: number) => new Date(time).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
const stamp = () => new Date().toISOString().slice(0, 10);

/** Plain text with every note under its name, separated by a line. */
export function notesToText(notes: readonly Note[]): string {
  return notes
    .map(note => `${noteTitle(note)}\n${formatDate(note.updatedAt)}\n\n${note.body.trim()}`)
    .join(`\n\n${'-'.repeat(40)}\n\n`) + '\n';
}

const exportName = (notes: readonly Note[]) =>
  notes.length === 1 ? fileSafe(noteTitle(notes[0]), 'Note') : `Notes_${stamp()}`;

export function exportNotesText(notes: readonly Note[]) {
  downloadBlob(`${exportName(notes)}.txt`, new Blob([notesToText(notes)], { type: 'text/plain;charset=utf-8' }));
}

export async function exportNotesPdf(notes: readonly Note[]) {
  const { default: JsPDF } = await import('jspdf');
  const doc = new JsPDF({ unit: 'pt', format: 'a4' });
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  const margin = 48;
  const textWidth = width - margin * 2;
  let y = margin;

  const write = (text: string, size: number, lineHeight: number) => {
    doc.setFontSize(size);
    const lines = wrapText(text, textWidth, line => doc.getTextWidth(line));
    for (const line of lines) {
      if (y > height - margin) {
        doc.addPage();
        y = margin;
      }
      doc.text(line, margin, y);
      y += lineHeight;
    }
  };

  notes.forEach((note, index) => {
    if (index > 0) {
      doc.addPage();
      y = margin;
    }
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(24, 33, 47);
    write(noteTitle(note), 16, 21);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    y += 2;
    write(formatDate(note.updatedAt), 9, 18);
    doc.setTextColor(30, 41, 59);
    write(note.body.trim() || '(No text)', 11, 16);
  });

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(`Page ${page} of ${pages}`, width / 2, height - 24, { align: 'center' });
  }
  doc.save(`${exportName(notes)}.pdf`);
}
