import rawText from '../../sources/connectors.txt?raw';
import indexRows from '../../sources/voices/index.json';
import { buildCatalog } from './parse.js';

// Vite empaqueta els MP3 com a assets i ens en dona les URL. Així no cal
// copiar 135 fitxers a public/ ni mantenir una segona llista de noms.
const audioModules = import.meta.glob('../../sources/voices/*.mp3', {
  eager: true,
  query: '?url',
  import: 'default',
});

const audioUrls = Object.create(null);

for (const [path, url] of Object.entries(audioModules)) {
  const file = path.split('/').pop();
  if (file) audioUrls[file] = url;
}

export const catalog = buildCatalog({ rawText, indexRows, audioUrls });
