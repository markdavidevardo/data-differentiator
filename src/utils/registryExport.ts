import { downloadBlob, fileSafe } from './download.ts';
import { cellKey, readableOn, sheetToCsv, type RegistrySheet } from './registry.ts';

const stamp = () => new Date().toISOString().slice(0, 10);
const baseName = (sheet: RegistrySheet) => `${fileSafe(sheet.name, 'Registry')}_${stamp()}`;

export function exportRegistryCsv(sheet: RegistrySheet) {
  // The leading mark lets Excel read accented names correctly.
  downloadBlob(`${baseName(sheet)}.csv`, new Blob(['﻿', sheetToCsv(sheet)], { type: 'text/csv;charset=utf-8' }));
}

const rgb = (hex: string): [number, number, number] => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];

/** A landscape PDF of the sheet with every cell in its tag colour, ready to print. */
export async function exportRegistryPdf(sheet: RegistrySheet) {
  const [{ default: JsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new JsPDF({ unit: 'pt', format: 'a4', orientation: 'landscape' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 28;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(20, 20, 20);
  doc.text(sheet.name, margin, 36);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(110, 110, 110);
  doc.text(`Hopia Registry  |  ${new Date().toLocaleDateString([], { dateStyle: 'long' })}`, margin, 50);

  const total = sheet.columns.reduce((sum, column) => sum + column.width, 0);
  const available = pageWidth - margin * 2;
  // Never shrink below 60%: a very wide sheet continues on further pages, with the first column repeated.
  const scale = Math.max(0.6, Math.min(1, available / total));
  autoTable(doc, {
    startY: 62,
    margin: { left: margin, right: margin, bottom: 28 },
    head: [sheet.columns.map(column => column.title)],
    body: sheet.rows.map(row => sheet.columns.map(column => sheet.cells[cellKey(row.id, column.id)] ?? '')),
    theme: 'grid',
    tableWidth: Math.min(total * scale, available),
    horizontalPageBreak: total * scale > available,
    horizontalPageBreakRepeat: 0,
    columnStyles: Object.fromEntries(sheet.columns.map((column, index) => [index, { cellWidth: column.width * scale }])),
    styles: { fontSize: 8, cellPadding: 4, lineColor: [215, 215, 215], lineWidth: 0.4, textColor: [30, 30, 30], overflow: 'linebreak' },
    headStyles: { fillColor: [10, 10, 10], textColor: [255, 255, 255], fontStyle: 'bold' },
    didParseCell: data => {
      if (data.section !== 'body') return;
      const key = cellKey(sheet.rows[data.row.index].id, sheet.columns[data.column.index].id);
      data.cell.styles.halign = sheet.aligns[key] ?? (data.column.index === 0 ? 'left' : 'center');
      const color = sheet.fills[key];
      const font = sheet.fonts[key];
      if (color) {
        data.cell.styles.fillColor = rgb(color);
        data.cell.styles.textColor = readableOn(color) === '#ffffff' ? [255, 255, 255] : [17, 17, 17];
      }
      if (font) data.cell.styles.textColor = rgb(font);
    },
    didDrawPage: data => {
      doc.setFontSize(8);
      doc.setTextColor(150, 150, 150);
      doc.text(`Page ${data.pageNumber}`, pageWidth / 2, doc.internal.pageSize.getHeight() - 14, { align: 'center' });
    },
  });
  doc.save(`${baseName(sheet)}.pdf`);
}
