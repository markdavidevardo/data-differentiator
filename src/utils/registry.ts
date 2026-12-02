/** The Registry: simple sheets of rows and columns, like a small Excel. */

export const REGISTRY_KEY = 'hopia_registry';

export interface RegistryColumn {
  id: string;
  title: string;
  width: number;
}

export interface RegistryRow {
  id: string;
  height: number;
}

export type Align = 'left' | 'center' | 'right';

export interface RegistrySheet {
  id: string;
  name: string;
  /** Archived sheets are kept but hidden from the sheet tabs. */
  archived?: boolean;
  columns: RegistryColumn[];
  rows: RegistryRow[];
  /** Cell text by `rowId|columnId`. Empty cells are not stored. */
  cells: Record<string, string>;
  /** Fill colour (hex) by the same keys. */
  fills: Record<string, string>;
  /** Text alignment by the same keys. Cells without an entry use the default. */
  aligns: Record<string, Align>;
}

export interface RegistryData {
  sheets: RegistrySheet[];
  activeSheetId: string;
}

export const LIMITS = {
  minWidth: 36,
  maxWidth: 640,
  minHeight: 18,
  maxHeight: 260,
  defaultWidth: 104,
  nameWidth: 220,
  defaultHeight: 28,
} as const;

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const uid = (prefix: string) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
export const cellKey = (rowId: string, columnId: string) => `${rowId}|${columnId}`;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export const clampWidth = (width: number) => clamp(Math.round(width), LIMITS.minWidth, LIMITS.maxWidth);
export const clampHeight = (height: number) => clamp(Math.round(height), LIMITS.minHeight, LIMITS.maxHeight);

/* ------------------------------------------------------------------ creating */

const newRow = (): RegistryRow => ({ id: uid('r'), height: LIMITS.defaultHeight });
const newColumn = (title: string, width: number = LIMITS.defaultWidth): RegistryColumn => ({ id: uid('c'), title, width });

export function createSheet(name: string, rowCount = 20): RegistrySheet {
  return {
    id: uid('s'),
    name,
    columns: [newColumn('Name', LIMITS.nameWidth), ...MONTHS.map(month => newColumn(month))],
    rows: Array.from({ length: rowCount }, newRow),
    cells: {},
    fills: {},
    aligns: {},
  };
}

/** Column letters like a spreadsheet: A, B ... Z, AA. */
export function columnLetters(index: number): string {
  let label = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) label = String.fromCharCode(65 + ((n - 1) % 26)) + label;
  return label;
}

/** An empty sheet, like a new Excel workbook: lettered columns, no contents. */
export function blankSheet(name: string, rowCount = 30, columnCount = 10): RegistrySheet {
  return {
    id: uid('s'),
    name,
    columns: Array.from({ length: columnCount }, (_, index) => newColumn(columnLetters(index))),
    rows: Array.from({ length: rowCount }, newRow),
    cells: {},
    fills: {},
    aligns: {},
  };
}

export function defaultRegistry(): RegistryData {
  const sheet = createSheet('Sheet 1');
  return { sheets: [sheet], activeSheetId: sheet.id };
}

/* ------------------------------------------------------------------- loading */

const HEX = /^#[0-9a-f]{6}$/i;
const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown, fallback = '') => (typeof value === 'string' ? value : fallback);
const size = (value: unknown, fallback: number, fit: (n: number) => number) => (Number.isFinite(value) ? fit(value as number) : fallback);

function parseSheet(value: unknown): RegistrySheet | null {
  if (!isObject(value)) return null;
  const columns = (Array.isArray(value.columns) ? value.columns : []).flatMap((item, index) =>
    isObject(item) && text(item.id)
      ? [{ id: text(item.id), title: text(item.title), width: size(item.width, index === 0 ? LIMITS.nameWidth : LIMITS.defaultWidth, clampWidth) }]
      : []);
  const rows = (Array.isArray(value.rows) ? value.rows : []).flatMap(item =>
    isObject(item) && text(item.id) ? [{ id: text(item.id), height: size(item.height, LIMITS.defaultHeight, clampHeight) }] : []);
  if (columns.length === 0) columns.push(newColumn('Name', LIMITS.nameWidth));
  const rowIds = new Set(rows.map(row => row.id));
  const columnIds = new Set(columns.map(column => column.id));
  const cells: Record<string, string> = {};
  if (isObject(value.cells)) {
    for (const [key, cell] of Object.entries(value.cells)) {
      const [rowId, columnId] = key.split('|');
      if (typeof cell === 'string' && cell !== '' && rowIds.has(rowId) && columnIds.has(columnId)) cells[key] = cell;
    }
  }
  const fills: Record<string, string> = {};
  if (isObject(value.fills)) {
    for (const [key, fill] of Object.entries(value.fills)) {
      const [rowId, columnId] = key.split('|');
      if (typeof fill === 'string' && HEX.test(fill) && rowIds.has(rowId) && columnIds.has(columnId)) fills[key] = fill.toLowerCase();
    }
  }
  const aligns: Record<string, Align> = {};
  if (isObject(value.aligns)) {
    for (const [key, align] of Object.entries(value.aligns)) {
      const [rowId, columnId] = key.split('|');
      if ((align === 'left' || align === 'center' || align === 'right') && rowIds.has(rowId) && columnIds.has(columnId)) aligns[key] = align;
    }
  }
  return { id: text(value.id) || uid('s'), name: text(value.name, 'Sheet'), ...(value.archived === true ? { archived: true } : {}), columns, rows, cells, fills, aligns };
}

/** Keeps whatever is usable from stored data or a backup file. */
export function parseRegistry(value: unknown): RegistryData {
  if (!isObject(value)) return defaultRegistry();
  const sheets = (Array.isArray(value.sheets) ? value.sheets : []).flatMap(item => parseSheet(item) ?? []);
  if (sheets.length === 0) sheets.push(createSheet('Sheet 1'));
  // At least one sheet has to be visible, and the open one can't be archived.
  if (sheets.every(sheet => sheet.archived)) delete sheets[0].archived;
  const visible = sheets.filter(sheet => !sheet.archived);
  const active = visible.some(sheet => sheet.id === value.activeSheetId) ? (value.activeSheetId as string) : visible[0].id;
  return { sheets, activeSheetId: active };
}

/* ------------------------------------------------------------------ sheets */

/** Moves a sheet in front of another one (or to the end when `beforeId` is null). */
export function moveSheet(data: RegistryData, id: string, beforeId: string | null): RegistryData {
  const moving = data.sheets.find(sheet => sheet.id === id);
  if (!moving || id === beforeId) return data;
  const rest = data.sheets.filter(sheet => sheet.id !== id);
  const at = beforeId === null ? rest.length : rest.findIndex(sheet => sheet.id === beforeId);
  if (at < 0) return data;
  const sheets = [...rest.slice(0, at), moving, ...rest.slice(at)];
  return sheets.every((sheet, index) => sheet === data.sheets[index]) ? data : { ...data, sheets };
}

/** Hides a sheet from the tabs without deleting it. The last visible sheet can't be archived. */
export function archiveSheet(data: RegistryData, id: string): RegistryData {
  const visible = data.sheets.filter(sheet => !sheet.archived);
  const index = visible.findIndex(sheet => sheet.id === id);
  if (index < 0 || visible.length < 2) return data;
  const sheets = data.sheets.map(sheet => (sheet.id === id ? { ...sheet, archived: true } : sheet));
  const activeSheetId = data.activeSheetId === id ? visible[index === 0 ? 1 : index - 1].id : data.activeSheetId;
  return { sheets, activeSheetId };
}

/** Brings an archived sheet back to the tabs and opens it. */
export function restoreSheet(data: RegistryData, id: string): RegistryData {
  if (!data.sheets.some(sheet => sheet.id === id && sheet.archived)) return data;
  const sheets = data.sheets.map(sheet => {
    if (sheet.id !== id) return sheet;
    const { archived: _archived, ...restored } = sheet;
    return restored;
  });
  return { sheets, activeSheetId: id };
}

export function loadRegistry(): RegistryData {
  try {
    const raw = localStorage.getItem(REGISTRY_KEY);
    return raw === null ? defaultRegistry() : parseRegistry(JSON.parse(raw));
  } catch {
    return defaultRegistry();
  }
}

/* ------------------------------------------------------------------- colour */

/** Black or white, whichever reads better on the colour. */
export function readableOn(hex: string): '#111111' | '#ffffff' {
  const channel = (start: number) => {
    const value = parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
  return luminance > 0.38 ? '#111111' : '#ffffff';
}

/* ------------------------------------------------------------------- editing */

export interface CellEdit {
  row: number;
  column: number;
  text: string;
}

/** Writes cells by position. Empty text removes the cell. Returns the same sheet when nothing changed. */
export function setCells(sheet: RegistrySheet, edits: readonly CellEdit[]): RegistrySheet {
  let cells = sheet.cells;
  for (const { row, column, text: value } of edits) {
    const r = sheet.rows[row];
    const c = sheet.columns[column];
    if (!r || !c) continue;
    const key = cellKey(r.id, c.id);
    if ((cells[key] ?? '') === value) continue;
    if (cells === sheet.cells) cells = { ...cells };
    if (value === '') delete cells[key];
    else cells[key] = value;
  }
  return cells === sheet.cells ? sheet : { ...sheet, cells };
}

/** Adds rows at a position. With `inherit`, they take the fill and height of the row above, like Excel. */
export function insertRows(sheet: RegistrySheet, at: number, count = 1, inherit = false): RegistrySheet {
  const index = clamp(at, 0, sheet.rows.length);
  const above = inherit && index > 0 ? sheet.rows[index - 1] : undefined;
  const added = Array.from({ length: count }, () => ({ ...newRow(), height: above?.height ?? LIMITS.defaultHeight }));
  const rows = [...sheet.rows];
  rows.splice(index, 0, ...added);
  let fills = sheet.fills;
  if (above) {
    fills = { ...fills };
    for (const column of sheet.columns) {
      const fill = sheet.fills[cellKey(above.id, column.id)];
      if (fill) for (const row of added) fills[cellKey(row.id, column.id)] = fill;
    }
  }
  return { ...sheet, rows, fills };
}

/** Adds a column at a position. With `inherit`, it takes the fill and width of the column to its left. */
export function insertColumn(sheet: RegistrySheet, at: number, title = 'New column', inherit = false): RegistrySheet {
  const index = clamp(at, 0, sheet.columns.length);
  const left = inherit && index > 0 ? sheet.columns[index - 1] : undefined;
  const added = { ...newColumn(title), width: left?.width ?? LIMITS.defaultWidth };
  const columns = [...sheet.columns];
  columns.splice(index, 0, added);
  let fills = sheet.fills;
  if (left) {
    fills = { ...fills };
    for (const row of sheet.rows) {
      const fill = sheet.fills[cellKey(row.id, left.id)];
      if (fill) fills[cellKey(row.id, added.id)] = fill;
    }
  }
  return { ...sheet, columns, fills };
}

/** Sets (or with null removes) the fill colour of a block of cells. */
export function setFills(sheet: RegistrySheet, rows: readonly [number, number], columns: readonly [number, number], color: string | null): RegistrySheet {
  let fills = sheet.fills;
  for (let r = rows[0]; r <= rows[1]; r++) {
    for (let c = columns[0]; c <= columns[1]; c++) {
      const row = sheet.rows[r];
      const column = sheet.columns[c];
      if (!row || !column) continue;
      const key = cellKey(row.id, column.id);
      if ((fills[key] ?? null) === color) continue;
      if (fills === sheet.fills) fills = { ...fills };
      if (color === null) delete fills[key];
      else fills[key] = color.toLowerCase();
    }
  }
  return fills === sheet.fills ? sheet : { ...sheet, fills };
}

/** Sets (or with null resets) the text alignment of a block of cells. */
export function setAligns(sheet: RegistrySheet, rows: readonly [number, number], columns: readonly [number, number], align: Align | null): RegistrySheet {
  let aligns = sheet.aligns;
  for (let r = rows[0]; r <= rows[1]; r++) {
    for (let c = columns[0]; c <= columns[1]; c++) {
      const row = sheet.rows[r];
      const column = sheet.columns[c];
      if (!row || !column) continue;
      const key = cellKey(row.id, column.id);
      if ((aligns[key] ?? null) === align) continue;
      if (aligns === sheet.aligns) aligns = { ...aligns };
      if (align === null) delete aligns[key];
      else aligns[key] = align;
    }
  }
  return aligns === sheet.aligns ? sheet : { ...sheet, aligns };
}

/** A sheet emptied of everything: one blank row and one blank column, with no text and no fills. */
export function resetSheet(sheet: RegistrySheet): RegistrySheet {
  return { ...sheet, columns: [newColumn('Column 1', LIMITS.nameWidth)], rows: [newRow()], cells: {}, fills: {}, aligns: {} };
}

function dropCells<T>(cells: Record<string, T>, drop: (rowId: string, columnId: string) => boolean) {
  return Object.fromEntries(Object.entries(cells).filter(([key]) => {
    const [rowId, columnId] = key.split('|');
    return !drop(rowId, columnId);
  }));
}

/** Removes rows by position. At least one row is always kept. */
export function deleteRows(sheet: RegistrySheet, from: number, to: number): RegistrySheet {
  const gone = new Set(sheet.rows.slice(from, to + 1).map(row => row.id));
  if (gone.size === 0 || gone.size >= sheet.rows.length) return sheet;
  const drop = (rowId: string) => gone.has(rowId);
  return { ...sheet, rows: sheet.rows.filter(row => !gone.has(row.id)), cells: dropCells(sheet.cells, drop), fills: dropCells(sheet.fills, drop), aligns: dropCells(sheet.aligns, drop) };
}

/** Removes columns by position. At least one column is always kept. */
export function deleteColumns(sheet: RegistrySheet, from: number, to: number): RegistrySheet {
  const gone = new Set(sheet.columns.slice(from, to + 1).map(column => column.id));
  if (gone.size === 0 || gone.size >= sheet.columns.length) return sheet;
  const drop = (_: string, columnId: string) => gone.has(columnId);
  return { ...sheet, columns: sheet.columns.filter(column => !gone.has(column.id)), cells: dropCells(sheet.cells, drop), fills: dropCells(sheet.fills, drop), aligns: dropCells(sheet.aligns, drop) };
}

export const renameColumn = (sheet: RegistrySheet, id: string, title: string): RegistrySheet =>
  ({ ...sheet, columns: sheet.columns.map(column => (column.id === id ? { ...column, title } : column)) });

/** Sets the width of one or several columns, by id. */
export function resizeColumns(sheet: RegistrySheet, ids: readonly string[], width: number): RegistrySheet {
  const size = clampWidth(width);
  if (!sheet.columns.some(column => ids.includes(column.id) && column.width !== size)) return sheet;
  return { ...sheet, columns: sheet.columns.map(column => (ids.includes(column.id) ? { ...column, width: size } : column)) };
}

/** Sets the height of one or several rows, by id. */
export function resizeRows(sheet: RegistrySheet, ids: readonly string[], height: number): RegistrySheet {
  const size = clampHeight(height);
  if (!sheet.rows.some(row => ids.includes(row.id) && row.height !== size)) return sheet;
  return { ...sheet, rows: sheet.rows.map(row => (ids.includes(row.id) ? { ...row, height: size } : row)) };
}

/* --------------------------------------------------------- copy and paste */

const needsQuotes = /[\t\n\r"]/;

export function toTsv(sheet: RegistrySheet, rows: readonly [number, number], columns: readonly [number, number]): string {
  const lines: string[] = [];
  for (let r = rows[0]; r <= rows[1]; r++) {
    const values: string[] = [];
    for (let c = columns[0]; c <= columns[1]; c++) {
      const value = sheet.cells[cellKey(sheet.rows[r].id, sheet.columns[c].id)] ?? '';
      values.push(needsQuotes.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
    }
    lines.push(values.join('\t'));
  }
  return lines.join('\n');
}

/** Reads tab-separated text such as a copy from Excel, including quoted cells with line breaks. */
export function parseTsv(input: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let value = '';
  let quoted = false;
  const data = input.replace(/\r\n?/g, '\n');
  for (let i = 0; i < data.length; i++) {
    const ch = data[i];
    if (quoted) {
      if (ch === '"' && data[i + 1] === '"') { value += '"'; i++; }
      else if (ch === '"') quoted = false;
      else value += ch;
    } else if (ch === '"' && value === '') quoted = true;
    else if (ch === '\t') { row.push(value); value = ''; }
    else if (ch === '\n') { row.push(value); rows.push(row); row = []; value = ''; }
    else value += ch;
  }
  if (value !== '' || row.length > 0) { row.push(value); rows.push(row); }
  return rows;
}

export interface PasteResult {
  sheet: RegistrySheet;
  cells: number;
}

/** Pastes a block at a position. A single value fills every selected cell; a block grows the sheet as needed. */
export function pasteBlock(
  sheet: RegistrySheet,
  at: { row: number; column: number },
  block: readonly (readonly string[])[],
  fill?: { rows: readonly [number, number]; columns: readonly [number, number] },
): PasteResult {
  if (block.length === 0) return { sheet, cells: 0 };
  const edits: CellEdit[] = [];
  let next = sheet;

  if (block.length === 1 && block[0].length === 1 && fill) {
    for (let r = fill.rows[0]; r <= fill.rows[1]; r++) {
      for (let c = fill.columns[0]; c <= fill.columns[1]; c++) edits.push({ row: r, column: c, text: block[0][0] });
    }
    return { sheet: setCells(next, edits), cells: edits.length };
  }

  const width = Math.max(...block.map(line => line.length));
  // Rows and columns added by the paste are as big as the last ones already there, not the default size.
  const missingRows = at.row + block.length - next.rows.length;
  if (missingRows > 0) {
    const height = next.rows[next.rows.length - 1].height;
    next = insertRows(next, next.rows.length, missingRows);
    next = resizeRows(next, next.rows.slice(-missingRows).map(row => row.id), height);
  }
  const missingColumns = at.column + width - next.columns.length;
  if (missingColumns > 0) {
    const size = next.columns[next.columns.length - 1].width;
    for (let i = 0; i < missingColumns; i++) next = insertColumn(next, next.columns.length, `Column ${next.columns.length}`);
    next = resizeColumns(next, next.columns.slice(-missingColumns).map(column => column.id), size);
  }
  block.forEach((line, r) => line.forEach((value, c) => edits.push({ row: at.row + r, column: at.column + c, text: value })));
  return { sheet: setCells(next, edits), cells: edits.length };
}

/* ------------------------------------------------------------------- search */

export interface FoundCell {
  sheetId: string;
  rowId: string;
  columnId: string;
}

/** Every cell holding the text, in reading order. */
export function findCells(data: RegistryData, query: string, matchCase: boolean, allSheets: boolean): FoundCell[] {
  if (!query) return [];
  const needle = matchCase ? query : query.toLowerCase();
  const found: FoundCell[] = [];
  for (const sheet of data.sheets) {
    if (sheet.archived || (!allSheets && sheet.id !== data.activeSheetId)) continue;
    for (const row of sheet.rows) {
      for (const column of sheet.columns) {
        const value = sheet.cells[cellKey(row.id, column.id)];
        if (value && (matchCase ? value : value.toLowerCase()).includes(needle)) {
          found.push({ sheetId: sheet.id, rowId: row.id, columnId: column.id });
        }
      }
    }
  }
  return found;
}

/* ------------------------------------------------------------------- export */

const csvCell = (value: string) => (/[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);

export function sheetToCsv(sheet: RegistrySheet): string {
  const lines = [sheet.columns.map(column => csvCell(column.title)).join(',')];
  for (const row of sheet.rows) {
    lines.push(sheet.columns.map(column => csvCell(sheet.cells[cellKey(row.id, column.id)] ?? '')).join(','));
  }
  return lines.join('\r\n');
}
