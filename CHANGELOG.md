# Changelog

## 2.0.2
### Added
- **Duplicate sheet (Registry).** Right-click a sheet tab and choose Duplicate sheet. The copy, with all its contents, colours, alignment and sizes, is placed right after the original and opened. It is named like Excel does, for example Sheet 1 (2). Ctrl+Z removes it.
- **Font colour (Registry).** A Font button next to Fill changes the text colour of the selected cells, row or column. Click the button to reuse the last colour, or the arrow for the full palette (theme, standard, recent and any custom colour). Automatic goes back to the normal colour. Also in the right-click menu. Font colours are saved, copied with Duplicate sheet, shown in the archive preview and used in the PDF export.

### Changed
- The selection text in the bottom bar (for example "PAID · COMPANY NAME, row 67") is gone. The bar now shows only short confirmations, the number of rows and columns, and zoom.

## 2.0.1
### Added
- **Move sheets (Registry).** Drag a sheet tab left or right to change the order, like in Excel. A line shows where it will land. Ctrl+Z puts it back.
- **Archive sheets (Registry).** Right-click a sheet tab and choose Archive sheet to put it away without deleting it. The **Archived** button in the toolbar, next to Find, opens a window with every archived sheet: pick one to preview its contents (with colours and alignment), then Restore or Delete it. Archived sheets are saved, included in backups, and skipped by Find.
- Right-click a sheet tab also has Rename.
- Ctrl+- removes the selected rows or columns, like Excel.

### Changed
- The Left, Center and Right alignment buttons now look like the rest of the toolbar (same icon size, colour and highlight).
- **New sheets start empty,** like a new Excel sheet: columns A to J and 30 blank rows, instead of Name and the twelve months.
- The sheet tab bar has a scroll bar under it, so many sheets are easy to scroll. The bar scrolls with the mouse wheel and keeps the open sheet in view.
- The Delete key on a selected row or column also works when the focus is on a toolbar button or after a menu closes.

### Fixed
- **Registry:** with many sheets open, the tabs ran over the info text and zoom controls.

## 2.0.0 – Hopia
The app is now **Hopia**, a small set of tools instead of one.

### Added
- **Size menu** in Registry: make all rows the same height, all columns the same width, AutoFit columns, or reset to standard size, in one click (toolbar and right-click). Rows and columns added by pasting from Excel now take the size of the last ones instead of the default.
- **Text alignment** in Registry: Left, Center and Right buttons in the toolbar, Ctrl+L / Ctrl+E / Ctrl+R, and in the right-click menu. Works on cells, rows and columns, and is kept in the PDF export.
- **New logo:** a hopia with a bite taken out of it.
- **Setup wizard:** the Windows installer is now a standard step-by-step setup (choose folder, shortcuts, launch after install) instead of the one-click animation.
- Faster start: Notes, Registry, Settings and History load only when first opened.
- **Registry.** Sheets of rows and columns that work like a simple Excel.
  - **Fill colour** on whatever is selected: a cell, or a whole row or column (click its number or title). The Fill button remembers the last colour; the arrow beside it opens Excel's palette (theme colours, tints, standard colours, recent colours and any colour).
  - **Resize with the mouse:** drag a row or column edge (several selected rows or columns resize together). Double-click a column edge to fit its contents.
  - **Insert** and **Delete** drop-downs in the toolbar, like Excel: insert rows above or below and columns left or right, as many as are selected; delete rows, columns or all cells. Pressing Delete with a row or column selected removes it; with cells selected it clears them. New rows and columns copy the fill of their neighbour.
  - **Right-click menu** on cells, row numbers and column titles: fill colour, insert, delete, clear contents, delete all cells.
  - Several sheets (tabs at the bottom), zoom (also Ctrl + mouse wheel), paste from Excel, copy and cut cells, undo and redo (Ctrl+Z, Ctrl+Y), find (Ctrl+F) with highlighting, export as CSV or PDF with the colours.
  - Registry sheets are saved automatically and included in backups.

### Changed
- **New name and logo.** Data Differentiator is now Hopia, with a black logo. The accent colour follows it: black in light mode and white in dark mode. Windows lists the app as just "Hopia".
- **Grouped navigation.** The left bar has the three tools: Data Differentiator, Registry and Notes. The Dashboard, Data Editor and Export pages, History and Clear are inside Data Differentiator.
- Notes and Registry use the whole window, with simpler icons that match.
- Settings > Display says what applies to the whole app and what only applies to Data Differentiator.
- Installer files are now `Hopia-Setup.exe` and `Hopia-Portable.exe`, and backups are named `Hopia_Backup_<date>.json`. Older backup files still restore.
- Saved data keeps working after the rename: notes, comparisons, history and settings are moved to the new storage names the first time Hopia opens.

### Fixed
- **Notes:** undo after deleting a note brought its text back into the note that was open. Deleted notes now come back as their own page (Ctrl+Z), and Ctrl+Y deletes them again. An open note with text is never touched.

---

Earlier versions were released as Data Differentiator.

## 1.4.0
### Added
- **Find in a note (Ctrl+F).** On the Notes tab, Ctrl+F opens a find bar for the note you are writing. Every match of a word is highlighted inside the text, with a count ("3 of 12"), Enter / Shift+Enter to jump between matches, a Match case option, and Esc to close.
- **Hide zero-value entries** (Settings > Display, or the "Hide zero values" button above the table). Hides entries whose values are all zero or empty from All Entries on the Dashboard. A note under the table shows how many are hidden, with a Show button. Other filters, totals and exports are not affected.
- **Thousands separator** setting (Settings > Display). Values show commas in the whole-number part only (1,234,567.50). Decimals are never changed. Values in the Data Editor show commas too, and switch to the plain number while you edit.
- **Mark rows.** The # of every row is now a bookmark button, on the Dashboard and in the Data Editor. Marked rows are highlighted. Use the new "Marked" filter on the Dashboard, or the Marked button in the Data Editor, to see only marked rows. "Unmark all" clears them.
- Marks can be undone, and they are saved in backups. Backups now also keep manual matches.
- **Notes.** A simple, lightweight notepad in its own tab. Write notes, save them (button or Ctrl+S), and find them again in the list on the left with search. Notes have their own name field and their own Undo / Redo (buttons, Ctrl+Z and Ctrl+Y), fully separate from the comparison. The comparison's undo, redo and name field are hidden while you are in Notes. Notes are included in backups.
- Notes list: tick notes to select them, or use Select all. Delete removes the selected notes (with a confirmation).
- Notes export as PDF or a plain text file. It exports the selected notes, or every listed note when none are selected.
- New **Zero Values** option in the Dashboard filter list. It shows only the zero-value entries, even when Hide zero values is on.
- Escape closes every dialog.

### Changed
- The Dashboard stays on the same page when you edit or delete a row, instead of jumping back to page 1.
- Difference values for negative single entries are shown correctly (for example -5.00 instead of +-5.00).
- The version shown in Settings > About now follows package.json.
- Removed the icon next to "Theme" in Settings.
- Notes: simpler paper-and-pencil menu icon, and the delete confirmations now fit in the list and toolbar.
- Code cleanup: Dataset A and B editors share one component, table rows only redraw when they change, and unused code, props and styles were removed. Search typing is smoother on large lists.

## 1.3.0
### Added
- Copy text from anywhere in the app. Names, values and other text can now be selected with the mouse and copied with Ctrl+C.
- Right-click menu with Copy, Paste, Select all and "Copy all text on this screen".
- Ctrl+Shift+C copies all the text on the current screen. Tables are copied one row per line, so they paste straight into Excel.

### Fixed
- Notes PDF export: long text without spaces (links, keys) now wraps inside the page instead of running off the edge.
- Dataset B values in the Data Editor were blue in dark mode. They now match Dataset A.

### Changed
- Replaced the "Panel 1 / Panel 2" labels in the Bulk Paste dialog, PDF and CSV export with "Name" and "Value".
- Cleaned up code comments and removed leftover template headers.

## 1.2.0
### Changed
- Removed the A / B badge from the entry action buttons and edit dialog.
- One font (Segoe UI Variable, the Windows 11 system font) used everywhere. Falls back to Segoe UI on Windows 10.
- The Clear button on the home screen is now an eraser labelled "Clear" instead of a trash can.
- Window buttons (minimize, maximize, close) sit flush against the top-right corner of the screen.
- The whole empty title bar can be used to drag the window, also when the window is not maximized.

### Fixed
- Edited entries no longer jump back to an earlier value after repeated or heavy editing. Every change now builds on the newest data.
- Number cells no longer snap back to 0 while you type, clear the field or enter a decimal point.

### Housekeeping
- Removed unused files and code, cleaned comments, and corrected `.gitignore`.
