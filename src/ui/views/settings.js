import { h, icon } from '../dom.js';
import { badge } from '../components.js';

const SIZE_OPTIONS = [
  { value: 10, label: '10' },
  { value: 20, label: '20' },
  { value: 'all', label: 'Tots' },
];

function switchRow({ title, description, checked, onChange }) {
  return h(
    'label',
    { class: 'switch-row' },
    h(
      'span',
      { class: 'switch-copy' },
      h('strong', {}, title),
      h('small', {}, description),
    ),
    h('span', { class: 'switch' },
      h('input', {
        type: 'checkbox',
        checked,
        onChange: (event) => onChange(event.target.checked),
      }),
      h('span', { class: 'switch-track', 'aria-hidden': 'true' }),
    ),
  );
}

export function renderSettings({
  catalog,
  progress,
  summaries,
  onBack,
  onSessionSize,
  onToggleStrict,
  onToggleSlow,
  onToggleAutoplay,
  onResetTrack,
  onResetAll,
}) {
  const settings = progress.settings;

  return h(
    'div',
    { class: 'view view-settings' },
    h(
      'header',
      { class: 'subpage-header' },
      h(
        'button',
        { class: 'icon-button', type: 'button', 'aria-label': 'Torna', onClick: onBack },
        icon('arrowLeft'),
      ),
      h(
        'div',
        {},
        h('p', { class: 'eyebrow' }, 'Configuració'),
        h('h1', { tabindex: '-1', 'data-autofocus': '' }, 'Opcions'),
      ),
    ),
    h(
      'main',
      { class: 'settings-main' },
      h(
        'section',
        { class: 'settings-card' },
        h('h2', {}, 'Mida de la sessió'),
        h(
          'p',
          { class: 'muted small' },
          'Quants connectors diferents es treballen en cada sessió. Els errors tornen dins la mateixa sessió.',
        ),
        h(
          'div',
          { class: 'segmented', role: 'group', 'aria-label': 'Mida de la sessió' },
          ...SIZE_OPTIONS.map((option) =>
            h(
              'button',
              {
                class: `segment ${settings.sessionSize === option.value ? 'is-active' : ''}`,
                type: 'button',
                'aria-pressed': String(settings.sessionSize === option.value),
                onClick: () => onSessionSize(option.value),
              },
              option.label,
            ),
          ),
        ),
      ),
      h(
        'section',
        { class: 'settings-card' },
        h('h2', {}, 'Correcció'),
        switchRow({
          title: 'Accents estrictes',
          description:
            'Si està desactivat, un accent que falta es marca com a avís però no com a error.',
          checked: settings.strictAccents,
          onChange: onToggleStrict,
        }),
      ),
      h(
        'section',
        { class: 'settings-card' },
        h('h2', {}, 'Àudio'),
        switchRow({
          title: 'Reproducció automàtica',
          description: 'Intenta reproduir l’àudio en entrar a cada targeta amb so.',
          checked: settings.autoplay,
          onChange: onToggleAutoplay,
        }),
        switchRow({
          title: 'Àudio lent per defecte',
          description: 'Reprodueix a 0,75×. També ho pots canviar durant la pràctica.',
          checked: settings.slowAudio,
          onChange: onToggleSlow,
        }),
      ),
      h(
        'section',
        { class: 'settings-card' },
        h('h2', {}, 'Progrés'),
        h(
          'div',
          { class: 'progress-summary' },
          h(
            'div',
            {},
            h('strong', {}, 'Amb so'),
            h('span', { class: 'muted small' }, `${summaries.audio.mastered}/${summaries.audio.total} dominats`),
          ),
          h(
            'div',
            {},
            h('strong', {}, 'Sense so'),
            h('span', { class: 'muted small' }, `${summaries.written.mastered}/${summaries.written.total} dominats`),
          ),
        ),
        h(
          'div',
          { class: 'reset-list' },
          h(
            'button',
            { class: 'button ghost danger', type: 'button', onClick: () => onResetTrack('audio') },
            icon('trash', 'button-icon'),
            'Reinicia «Amb so»',
          ),
          h(
            'button',
            { class: 'button ghost danger', type: 'button', onClick: () => onResetTrack('written') },
            icon('trash', 'button-icon'),
            'Reinicia «Sense so»',
          ),
          h(
            'button',
            { class: 'button ghost danger', type: 'button', onClick: onResetAll },
            icon('trash', 'button-icon'),
            'Reinicia tot el progrés',
          ),
        ),
        h(
          'p',
          { class: 'muted small' },
          'Reiniciar esborra els encerts i els errors d’aquest navegador. No es pot desfer.',
        ),
      ),
      h(
        'section',
        { class: 'settings-card about-card' },
        h('h2', {}, 'Sobre aquesta pràctica'),
        h(
          'p',
          {},
          `Les ${catalog.entries.length} expressions surten de `,
          h('code', {}, 'sources/connectors.txt'),
          '. L’àudio és la veu britànica en-GB-SoniaNeural, un fitxer MP3 per entrada.',
        ),
        h(
          'p',
          { class: 'muted small' },
          'El progrés és local: es desa al localStorage d’aquest navegador. Si esborres les dades del lloc, es perd.',
        ),
        h(
          'div',
          { class: 'chip-row' },
          badge(`${catalog.entries.length} entrades`, 'brand'),
          badge(`${catalog.entries.filter((entry) => entry.audioUrl).length} àudios`, 'neutral'),
        ),
      ),
    ),
  );
}
