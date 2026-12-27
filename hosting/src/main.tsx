import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import './estilo.css';
import { ignorarToqueNoQueMudou } from './toqueDuplo.ts';

ignorarToqueNoQueMudou();

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
