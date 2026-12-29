import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import './estilo.css';
import { VersaoNova } from './telas/VersaoNova.tsx';
import { ignorarToqueNoQueMudou } from './toqueDuplo.ts';

ignorarToqueNoQueMudou();

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <VersaoNova />
    <App />
  </StrictMode>,
);
