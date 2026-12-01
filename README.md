# Hopia

An offline Windows app with a few everyday tools in one place.

Built with TypeScript, React, Vite, Tailwind CSS and Electron.

## Tools
- **Data Differentiator** – paste or type two datasets and see matches, changed values and entries that appear in only one list. Fuzzy name matching, manual matching, undo and redo, History, PDF and CSV export.
- **Notes** – a simple notepad with search, find in a note (Ctrl+F), undo and redo, PDF and text export.
- **Registry** – sheets of names, rows and columns, like a simple Excel. Fill colours on cells, rows and columns, resize with the mouse, Insert and Delete like Excel, right-click menu, zoom and paste from Excel. Undo and redo, find (Ctrl+F), copy and paste, CSV and PDF export.

Everything works offline and is saved on the computer. Settings > Backup & Restore saves all of it in one JSON file.

## Development
Requires Node.js 22 or newer.

```
npm install
npm run dev        # run in the browser at http://localhost:3000
npm test           # unit tests
npm run lint       # type check
npm run electron   # run the desktop app (after npm run build)
```

## Build the Windows app
Double-click `build-app.bat`, or run:

```
npm ci
npm run dist
```

The `release` folder will contain `Hopia-Setup.exe` and `Hopia-Portable.exe`.
