import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { migrateStoredData } from './utils/migrate.ts';
import './index.css';

// Runs before the first render, which is when the app reads its saved data.
migrateStoredData();

const root = document.getElementById('root');
if (root) createRoot(root).render(<App />);
