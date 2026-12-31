// Avec Vite et une instance Chrome de test (--headless --remote-debugging-port=9222 --user-data-dir=…)
// node scripts/test-navigation.mjs http://127.0.0.1:5173 9222
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { setTimeout as wait } from 'node:timers/promises';

const [, , url = 'http://127.0.0.1:5173', port = '9222'] = process.argv;
const api = 'http://127.0.0.1:' + port + '/json/';
const tab = await (await fetch(api + 'new?about:blank', { method: 'PUT' })).json();
const socket = new WebSocket(tab.webSocketDebuggerUrl);
await once(socket, 'open');

let sequence = 0;
function send(method, params) {
  const id = ++sequence;
  return new Promise((resolve, reject) => {
    socket.onmessage = ({ data }) => {
      const response = JSON.parse(data);
      if (response.id !== id) return;
      if (response.error) reject(new Error(response.error.message));
      else resolve(response.result);
    };
    socket.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression) {
  const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, returnByValue: true });
  assert(!exceptionDetails, result.description);
  return result.value;
}
async function until(expression) {
  const end = Date.now() + 10000;
  while (!await evaluate(`Boolean(${expression})`)) {
    assert(Date.now() < end, expression);
    await wait(50);
  }
}
async function key(key, windowsVirtualKeyCode) {
  for (const type of ['keyDown', 'keyUp']) {
    await send('Input.dispatchKeyEvent', { type, key, windowsVirtualKeyCode, text: key === 'Enter' && type === 'keyDown' ? '\r' : '' });
  }
}
const directory = `document.querySelector('[aria-controls="directory-links"]')`;
const click = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
const resize = (width) => send('Emulation.setDeviceMetricsOverride', {
  width, height: 844, mobile: false, deviceScaleFactor: 1,
});

try {
  await resize(1440);
  await send('Page.navigate', { url });
  // La page du build montre déjà l'en-tête : attendre que React ait pris le relais.
  await until(`document.querySelector('#takt-panel-models') && ${directory}`);
  await evaluate(directory + '.focus()');
  await key('Enter', 13);
  await until(`document.querySelector('#directory-links a[href^="/dossiers/"]')`);
  await key('Tab', 9);
  await until(`document.activeElement.matches('#directory-links a')`);
  await key('Escape', 27);
  await until(`document.activeElement === ${directory} && ${directory}.ariaExpanded === 'false'`);

  await evaluate('scrollTo({top: 720, behavior: "instant"})');
  await evaluate(directory + '.click()');
  await click('#directory-links a[href^="/dossiers/"]');
  await until(`location.pathname.startsWith('/dossiers/') && scrollY === 0 && document.querySelector('main article h2')`);
  const dossier = await evaluate('location.pathname');
  await until(directory + ".ariaExpanded === 'false'");
  await evaluate('scrollTo({top: 3000, behavior: "instant"})');
  await click('#takt-tab-configurator');
  await until(`location.pathname === '/configurateur' && !${directory} && scrollY === 0`);
  await evaluate('history.back()');
  await until(`location.pathname === '${dossier}' && scrollY === 3000`);
  await evaluate('history.forward()');
  await until(`location.pathname === '/configurateur'`);
  await evaluate('history.back()');
  await until(`location.pathname === '${dossier}' && scrollY === 3000`);

  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  for (const parent of ['header', 'footer']) {
    await evaluate('scrollTo({top: 650, behavior: "instant"})');
    await click(parent + ' button[aria-label="Revenir en haut de la page"]');
    assert.equal(await evaluate('scrollY'), 0);
    assert.equal(await evaluate('location.pathname'), dossier);
  }
  await evaluate('history.back()');
  await until("location.pathname === '/' && scrollY === 720");

  await click('main a[href^="/modeles/"]');
  await until(`location.pathname.startsWith('/modeles/') && scrollY === 0 && document.activeElement?.id === 'card-heading'`);
  const firstCard = await evaluate('location.pathname');
  await click('article[aria-labelledby=card-heading] a[aria-label^="Modèle suivant"]');
  await until(`location.pathname !== '${firstCard}' && scrollY === 0 && document.activeElement?.id === 'card-heading'`);
  const length = await evaluate('history.length');
  await click('article[aria-labelledby=card-heading] header button:first-child');
  await until("location.pathname === '/' && scrollY === 720");
  assert.equal(await evaluate('history.length'), length);

  // Anciens liens : remplacés sur place, au chargement comme sur `hashchange`.
  const address = 'location.pathname + location.hash';
  await evaluate(`location.hash = '#fiche=gpt-6.3-astra&onglet=notes'`);
  await until(`${address} === '/modeles/gpt-6.3-astra#onglet=notes' && document.querySelector('#card-tab-notes')?.ariaSelected === 'true'`);
  // Une seule entrée, à la place des deux fiches ouvertes plus haut.
  assert.equal(await evaluate('history.length'), length - 1);
  assert.match(await evaluate('document.title'), /^GPT-6\.3 Astra/);
  await click('#card-tab-bugs');
  await until(`${address} === '/modeles/gpt-6.3-astra#onglet=bugs'`);
  await evaluate('history.back()');
  await until(`${address} === '/' && !document.querySelector('#card-heading')`);
  assert.match(await evaluate('document.title'), /^Takt/);

  // Ctrl+clic : le navigateur garde la main, la page courante ne bouge pas.
  assert.equal(await evaluate(`(() => {
    const link = document.querySelector('main a[href^="/modeles/"]');
    let intercepted;
    addEventListener('click', (e) => { intercepted = e.defaultPrevented; e.preventDefault(); }, { once: true });
    link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true }));
    return intercepted;
  })()`), false);
  assert.equal(await evaluate(address), '/');

  // Tableau : un clic sur la ligne ouvre la fiche sans recharger la page.
  await evaluate(`window.sameDocument = true; [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Tableau').click()`);
  await until(`document.querySelector('main tbody tr')`);
  await click('main tbody tr td:last-child');
  await until(`location.pathname.startsWith('/modeles/') && window.sameDocument && document.querySelector('#card-heading')`);

  const load = async (path, ready) => {
    await send('Page.navigate', { url: 'about:blank' });
    await send('Page.navigate', { url: new URL(path, url).href });
    await until(`document.readyState === 'complete' && ${ready}`);
  };
  await load('/#dossier=gpt-6.2-sol&ancre=source-1', `${address} === '/dossiers/gpt-6.2-sol#ancre=source-1' && document.querySelector('#source-1[data-reader-target]')`);
  const y = await evaluate('scrollY');
  assert(y > 0);
  await evaluate(`location.hash = '#ancre=source-2'`);
  await until(`document.querySelector('#source-2[data-reader-target]')`);
  await load('/modeles/gpt-6.3-astra#onglet=mesures', `document.querySelector('#card-tab-mesures')?.ariaSelected === 'true'`);
  await load('/modeles/inconnu-1.2', `document.querySelector('[role="alert"]')?.textContent.includes('inconnu-1.2')`);
  await click('[role="alert"] button');
  await until(`${address} === '/' && !document.querySelector('[role="alert"]')`);
  await load('/notation#config=invalide', `${address} === '/configurateur#config=invalide' && document.querySelector('[role="alert"]')`);

  // Ouverture directe : le texte du HTML reste là jusqu'à la page interactive (`vite dev` ne sert pas ce texte).
  await send('Page.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `document.addEventListener('readystatechange', () => {
    if (document.querySelector('main .takt-prose-editorial')) new MutationObserver(() => {
      window.textLost ||= !document.querySelector('main .takt-prose-editorial');
    }).observe(document.querySelector('#root'), { childList: true, subtree: true });
  }, { once: true })` });
  await load('/dossiers/gpt-6.2-sol#ancre=source-1', `document.querySelector('#source-1[data-reader-target]') && scrollY > 0`);
  assert(!await evaluate('window.textLost'), 'le texte du dossier a disparu pendant le chargement');
  // Échec du chargement : un message, pas une page figée.
  await send('Network.enable');
  await send('Network.setBlockedURLs', { urls: ['*KnowledgeBaseTab*'] });
  await load('/dossiers/gpt-6.2-sol', `document.querySelector('main [role="alert"]')`);
  await send('Network.setBlockedURLs', { urls: [] });

  for (const width of [390, 768, 1024, 1440, 2560]) {
    await resize(width);
    await until(`!!document.querySelector('[aria-controls="main-links"]') === ${width < 1024}`);
    await until(`document.querySelector('header').offsetHeight === parseFloat(document.documentElement.style.getPropertyValue('--takt-header-h'))`);
    assert(await evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'));
  }
  console.log('Navigation clavier, Retour/Suivant, logos, fiche, anciens liens, adresses directes et hauteurs vérifiés.');
} finally {
  socket.close();
  await fetch(api + 'close/' + tab.id);
}
