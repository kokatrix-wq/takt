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
  await until(directory);
  await evaluate(directory + '.focus()');
  await key('Enter', 13);
  await until(`document.querySelector('#directory-links a[href^="#dossier="]')`);
  await key('Tab', 9);
  await until(`document.activeElement.matches('#directory-links a')`);
  await key('Escape', 27);
  await until(`document.activeElement === ${directory} && ${directory}.ariaExpanded === 'false'`);

  await evaluate('scrollTo({top: 720, behavior: "instant"})');
  await evaluate(directory + '.click()');
  await click('#directory-links a[href^="#dossier="]');
  await until(`location.hash.startsWith('#dossier=') && scrollY === 0 && document.querySelector('main article h2')`);
  const hash = await evaluate('location.hash');
  await until(directory + ".ariaExpanded === 'false'");
  await evaluate('scrollTo({top: 3000, behavior: "instant"})');
  await click('#takt-tab-configurator');
  await until(`location.hash === '#section=configurateur' && !${directory} && scrollY === 0`);
  await evaluate('history.back()');
  await until(`location.hash === '${hash}' && scrollY === 3000`);
  await evaluate('history.forward()');
  await until(`location.hash === '#section=configurateur'`);
  await evaluate('history.back()');
  await until(`location.hash === '${hash}' && scrollY === 3000`);

  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  for (const parent of ['header', 'footer']) {
    await evaluate('scrollTo({top: 650, behavior: "instant"})');
    await click(parent + ' button[aria-label="Revenir en haut de la page"]');
    assert.equal(await evaluate('scrollY'), 0);
    assert.equal(await evaluate('location.hash'), hash);
  }
  await evaluate('history.back()');
  await until('!location.hash && scrollY === 720');

  await click('main a[href^="#fiche="]');
  await until(`location.hash.startsWith('#fiche=') && scrollY === 0 && document.activeElement?.id === 'card-heading'`);
  const firstCard = await evaluate('location.hash');
  await click('article[aria-labelledby=card-heading] a[aria-label^="Modèle suivant"]');
  await until(`location.hash !== '${firstCard}' && scrollY === 0 && document.activeElement?.id === 'card-heading'`);
  const length = await evaluate('history.length');
  await click('article[aria-labelledby=card-heading] header button:first-child');
  await until('!location.hash && scrollY === 720');
  assert.equal(await evaluate('history.length'), length);

  for (const width of [390, 768, 1024, 1440, 2560]) {
    await resize(width);
    await until(`!!document.querySelector('[aria-controls="main-links"]') === ${width < 1024}`);
    await until(`document.querySelector('header').offsetHeight === parseFloat(document.documentElement.style.getPropertyValue('--takt-header-h'))`);
    assert(await evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'));
  }
  console.log('Navigation clavier, Retour/Suivant, logos, fiche et hauteurs vérifiés.');
} finally {
  socket.close();
  await fetch(api + 'close/' + tab.id);
}
