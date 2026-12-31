import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { initModalTriggerTracking } from './components/useModalDialog';
import { loadFirstPage } from './firstPage';
import { currentAddress, parseView, replaceLegacyAddress } from './navigation';
import './index.css';

initModalTriggerTracking();
replaceLegacyAddress();

const root = document.getElementById('root')!;
const render = () => createRoot(root).render(<StrictMode><App /></StrictMode>);

// L'adresse canonique dit quelle page le HTML contient. Ancien lien, page inconnue, `vite dev` : c'est l'accueil
// qui est servi, il n'y a pas de texte à garder.
const view = parseView(currentAddress());
const served = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
const loading = view && served && new URL(served.href).pathname === view.href ? loadFirstPage(view) : null;

if (loading) {
  // Dans `#root` : React l'enlève avec le reste du HTML.
  const slow = setTimeout(() => root.insertAdjacentHTML(
    'beforeend',
    '<p role="status" class="fixed inset-x-4 bottom-4 z-50 mx-auto w-fit rounded-lg border border-border bg-surface px-4 py-2 text-sm text-ink">Chargement en cours. Vous pouvez déjà lire la page ; les menus et la recherche arrivent.</p>',
  ), 5000);
  void loading.then(() => {
    clearTimeout(slow);
    render();
  });
} else {
  render();
}
