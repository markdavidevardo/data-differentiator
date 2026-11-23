# Changelog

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
