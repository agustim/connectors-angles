import './styles.css';

const root = document.getElementById('app');

function renderFatal(error) {
  if (!root) return;

  const box = document.createElement('div');
  box.className = 'fatal';

  const title = document.createElement('h1');
  title.textContent = "No s'ha pogut carregar la pràctica";

  const message = document.createElement('p');
  message.textContent = error?.message || String(error);

  const hint = document.createElement('p');
  hint.className = 'muted';
  hint.textContent =
    'Comprova que sources/connectors.txt i sources/voices/index.json coincideixin i que els MP3 hi siguin.';

  box.append(title, message, hint);
  root.replaceChildren(box);
}

async function boot() {
  try {
    const [{ catalog }, { createApp }] = await Promise.all([
      import('./data/catalog.js'),
      import('./app.js'),
    ]);
    createApp({ root, catalog });
  } catch (error) {
    console.error(error);
    renderFatal(error);
  }
}

boot();
