import { h, icon } from '../dom.js';
import { badge, progressBar } from '../components.js';

const MODE_COPY = {
  audio: {
    title: 'Amb so',
    icon: 'ear',
    description: 'Escolta el connector i escriu-lo en anglès i en català.',
    action: 'Escoltar',
  },
  written: {
    title: 'Sense so',
    icon: 'keyboard',
    description: 'Et donem una banda i escrius l’altra. La direcció va alternant.',
    action: 'Traduir',
  },
};

function modeCard({ track, summary, onStart, onErrors }) {
  const copy = MODE_COPY[track];
  const percentage = summary.total
    ? Math.round((summary.mastered / summary.total) * 100)
    : 0;
  const done = summary.active === 0;
  const started = summary.mastered > 0 || summary.learning > 0 || summary.fresh < summary.total;

  return h(
    'section',
    { class: `mode-card mode-card-${track}` },
    h(
      'div',
      { class: 'mode-head' },
      h('span', { class: 'mode-icon' }, icon(copy.icon)),
      h(
        'div',
        { class: 'mode-title' },
        h('h2', {}, copy.title),
        h('p', {}, copy.description),
      ),
    ),
    h(
      'div',
      { class: 'mode-progress' },
      h(
        'div',
        { class: 'mode-progress-labels' },
        h('span', {}, `${summary.mastered}/${summary.total} dominats`),
        h('span', { class: 'muted' }, `${percentage}%`),
      ),
      progressBar(
        summary.mastered,
        summary.total,
        `Progrés de la pràctica «${copy.title}»`,
      ),
    ),
    h(
      'div',
      { class: 'mode-meta' },
      summary.errors > 0
        ? badge(`${summary.errors} ${summary.errors === 1 ? 'error' : 'errors'}`, 'warn')
        : badge('Cap error pendent', 'ok'),
      h('span', { class: 'muted' }, `${summary.active} pendents`),
    ),
    h(
      'div',
      { class: 'mode-actions' },
      h(
        'button',
        {
          class: 'button primary',
          type: 'button',
          disabled: done,
          onClick: () => onStart(track),
        },
        done ? 'Completat' : started ? 'Continua' : 'Comença',
        icon('chevronRight', 'button-icon'),
      ),
      summary.errors > 0
        ? h(
            'button',
            {
              class: 'button ghost',
              type: 'button',
              onClick: () => onErrors(track),
            },
            icon('refresh', 'button-icon'),
            `Repassa els errors (${summary.errors})`,
          )
        : null,
    ),
  );
}

export function renderStart({
  catalog,
  summaries,
  settings,
  audioMissing = 0,
  onStart,
  onErrors,
  onSettings,
}) {
  const allDone = summaries.audio.active === 0 && summaries.written.active === 0;

  return h(
    'div',
    { class: 'view view-start' },
    h(
      'header',
      { class: 'hero' },
      h(
        'div',
        { class: 'hero-top' },
        badge('135 expressions', 'brand'),
        h(
          'button',
          {
            class: 'icon-button',
            type: 'button',
            'aria-label': 'Opcions',
            onClick: onSettings,
          },
          icon('settings'),
        ),
      ),
      h('p', { class: 'eyebrow' }, 'Pràctica d’anglès'),
      h(
        'h1',
        { tabindex: '-1', 'data-autofocus': '' },
        'Connectors i adverbis',
      ),
      h(
        'p',
        { class: 'lede' },
        'Escolta, tradueix i deixa que les que falles tornin a sortir. Sense presses.',
      ),
      allDone
        ? h(
            'div',
            { class: 'celebrate' },
            icon('trophy', 'celebrate-icon'),
            h('p', {}, 'Has dominat tots els connectors en els dos modes. Bona feina!'),
          )
        : null,
    ),
    h(
      'main',
      { class: 'mode-grid' },
      modeCard({ track: 'audio', summary: summaries.audio, onStart, onErrors }),
      modeCard({ track: 'written', summary: summaries.written, onStart, onErrors }),
    ),
    audioMissing > 0
      ? h(
          'p',
          { class: 'inline-warning' },
          `${audioMissing} ${audioMissing === 1 ? 'àudio no està disponible' : 'àudios no estan disponibles'}; el mode amb so els omet.`,
        )
      : null,
    h(
      'details',
      { class: 'how' },
      h('summary', {}, 'Com funciona'),
      h(
        'ul',
        {},
        h('li', {}, 'Cada mode porta el seu progrés: pots dominar un connector amb so i encara tenir-lo pendent sense so.'),
        h('li', {}, 'Un connector deixa de sortir quan l’encertes 3 vegades seguides.'),
        h('li', {}, 'Si falles o demanes la resposta, torna a sortir abans i compta com a error.'),
        h('li', {}, `Cada sessió treballa ${settings.sessionSize === 'all' ? 'tots els pendents' : `${settings.sessionSize} connectors`} (ho pots canviar a Opcions).`),
        h('li', {}, 'El progrés es desa en aquest navegador.'),
      ),
    ),
    h(
      'footer',
      { class: 'start-footer' },
      h(
        'button',
        { class: 'link-button', type: 'button', onClick: onSettings },
        icon('settings', 'button-icon'),
        'Opcions',
      ),
      h(
        'p',
        { class: 'muted small' },
        `Veu en-GB-SoniaNeural · ${catalog.entries.length} àudios locals`,
      ),
    ),
  );
}
