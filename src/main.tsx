import { createRoot } from 'react-dom/client';
import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-500.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow/latin-700.css';
import '@fontsource/barlow-condensed/latin-500.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import './styles/base.css';
import './styles/kit.css';
import './styles/match.css';
import './styles/shell.css';
import './styles/screens.css';
import './styles/result.css';
import './styles/career.css';
import { App } from './App';

// Sem StrictMode: a montagem dupla recriaria o estádio inteiro
createRoot(document.getElementById('root')!).render(<App />);

if (import.meta.env.DEV) void import('./dev');
