# Connectors i adverbis

Aplicació d'una sola pàgina, feta amb Vite, per practicar les **135 expressions** de
[`sources/connectors.txt`](sources/connectors.txt) amb àudio, traducció i repetició espaiada.

- **Amb so** — sona el connector en anglès i escrius la forma anglesa i el significat català.
- **Sense so** — et mostra una banda (anglès o català) i escrius l'altra. La direcció va alternant.
- **Veure la resposta** — sempre disponible abans de respondre. Revela la solució i compta com a error.
- **Repetició espaiada** — cada mode porta el seu progrés. Un connector deixa de sortir quan l'encertes
  3 vegades seguides; si falles o demanes la resposta, torna abans.
- **Repàs d'errors** — pots practicar només les entrades que has fallat.

Tot es desa al `localStorage` del navegador. No hi ha backend, comptes ni sincronització.

## Posar-lo en marxa

Cal Node.js 20.19+ (o 22.12+). Amb Node 26 també funciona.

```sh
npm install
npm run dev
```

Vite mostrarà la URL local (per defecte `http://127.0.0.1:5173/`). Per obrir-lo des d'un mòbil
a la mateixa xarxa:

```sh
npm run dev -- --host
```

## Publicació a GitHub Pages

El desplegament és automàtic: cada `push` a `main` (o una execució manual del workflow)
valida les dades, passa els tests, genera la build i publica `dist/` a GitHub Pages. El
workflow és a [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml).

Cal activar-ho un sol cop al repositori: **Settings → Pages → Build and deployment →
Source: GitHub Actions**. A partir d'aquí la pàgina queda a
<https://agustim.github.io/connectors-angles/>.

No cal cap branca `gh-pages` ni fer la build en local: l'Action fa `npm ci`, `npm run
validate`, `npm test` i `npm run build`, i penja l'artefacte de `dist/`. Com que la build
fa servir `base: './'`, també funcionaria en un altre subdirectori o domini. GitHub Pages
només publica repositoris públics als comptes gratuïts.

## Com funciona la pràctica

Cada mode (`Amb so` i `Sense so`) té un progrés independent perquè escoltar/reconèixer i traduir
són habilitats diferents.

- Una entrada comença a `box` 0.
- Cada encert puja un nivell; en arribar a `box` 3 (3 encerts seguits) deixa de sortir.
- Un error, o **Veure la resposta**, la torna a `box` 0 i la posa a la cua una mica més endavant.
- Les targetes surten en ordre aleatori, amb més pes per a les que tenen errors i per a les noves.
- La sessió treballa 10 connectors per defecte; a **Opcions** pots triar 20 o tots els pendents.

La cua de la sessió viu en memòria. Si recarregues la pàgina, el progrés es conserva, però la
sessió en curs comença de nou amb els pendents.

## Correcció de respostes

- No distingeix majúscules, espais, puntuació, apòstrofs ni el punt volat.
- Els accents catalans s'accepten per defecte amb un avís; es pot activar **Accents estrictes**.
- Les alternatives del full (`/`, `,`, `;`) es poden escriure totes o una de sola.
- Quan una traducció catalana és compartida per diverses entrades, s'accepten les formes angleses
  de totes (per exemple, `de tota manera` accepta `however`, `nevertheless`, `and yet`, `even so`
  i `all the same`).

## Dades i àudio

L'aplicació llegeix directament:

| Fitxer | Ús |
| --- | --- |
| [`sources/connectors.txt`](sources/connectors.txt) | Text anglès–català, 135 entrades |
| [`sources/voices/index.json`](sources/voices/index.json) | Nom del MP3, forma parlada, durada |
| [`sources/voices/*.mp3`](sources/voices/) | Un àudio anglès per entrada |

Els MP3 s'importen amb `import.meta.glob` i Vite els empaqueta a `dist/`; no se'n fa cap còpia
manual. La veu és `en-GB-SoniaNeural` (anglès britànic).

Si canvies `connectors.txt`, torna a generar els àudios i l'índex:

```sh
python3 scripts/make_voices.py --force
```

Les entrades 34 (`talking of / about`) i 82 (`on a journey / trip / excursion / holiday`) tenen
una forma parlada amb les alternatives separades per comes; l'app accepta les formes completes
correctes i mostra què diu l'àudio al feedback. L'entrada 50 també s'amplia a `in the future`.

## Ordres

| Ordre | Què fa |
| --- | --- |
| `npm run dev` | Servidor de desenvolupament amb HMR |
| `npm run build` | Valida les dades i genera `dist/` |
| `npm run preview` | Serveix la build de `dist/` |
| `npm run validate` | Comprova el full, l'índex, els MP3 i les variants |
| `npm test` | Tests del parser, correcció, planificador i persistència |
| `npm run check` | `validate` + tests + build |

La build inclou els 135 MP3 i es pot servir des de qualsevol subdirectori (`base: './'`).
No l'obris amb `file://`: cal un servidor estàtic.

## Estructura

```text
index.html
src/
  main.js                 entrada
  app.js                  estat, navegació i accions
  styles.css              disseny mobile-first, mode fosc
  core/                   lògica pura i testable
    answers.js            normalització i correcció
    progress.js           esquema, localStorage, resums
    session.js            cues, cooldowns i planificador
    text.js               normalització de text
    fingerprint.js        versió del full
  data/
    catalog.js            importa el full, l'índex i els MP3
    parse.js              valida i construeix el catàleg
    overrides.js          variants que no es dedueixen del text
  ui/
    audio.js              reproductor únic
    dom.js                helpers de DOM i icones
    components.js         peces compartides
    views/                inici, pràctica, resum i opcions
tests/                    tests amb node --test
scripts/validate-data.mjs validació de dades
```

## Progrés i privacitat

El progrés es desa sota la clau `connectors-angles.progress.v1` al `localStorage` d'aquest
navegador. Si l'emmagatzematge no està disponible o falla, l'app continua en memòria i ho avisa.
Per esborrar-lo: **Opcions → Reinicia**. També pots esborrar les dades del lloc des del navegador.

No hi ha cap petició de xarxa fora dels fitxers locals de l'app.

## Limitacions conegudes

- No hi ha PWA ni funcionament offline instal·lat; la pàgina s'ha de servir.
- La sessió en curs no es reprèn després de recarregar (el progrés sí).
- El llindar de domini és 3 encerts seguits i les mides de sessió són 10/20/tots; es poden canviar
  al codi (`src/core/progress.js` i `src/core/session.js`).
