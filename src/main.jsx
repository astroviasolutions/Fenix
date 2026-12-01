import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import ErroTela from './ErroTela.jsx';
import './styles.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErroTela><App /></ErroTela>
  </StrictMode>,
);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}

/* Depois de uma atualização do site, uma aba que ficou aberta pode pedir um arquivo que não existe mais (tela em branco).
   Nesse caso recarrega uma vez para pegar a versão nova. */
window.addEventListener('vite:preloadError', () => {
  try { if (sessionStorage.getItem('fenix_recarregou')) return; sessionStorage.setItem('fenix_recarregou', '1'); } catch { /* sem storage */ }
  location.reload();
});
