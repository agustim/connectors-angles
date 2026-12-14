import { h, icon } from '../dom.js';
import { badge, statBlock } from '../components.js';

function reviewItem(item, onPlayAudio) {
  return h(
    'li',
    { class: 'review-item' },
    h(
      'div',
      { class: 'review-text' },
      h('p', { class: 'review-english', lang: 'en' }, item.english),
      h('p', { class: 'review-catalan', lang: 'ca' }, item.catalan),
    ),
    item.audioUrl
      ? h(
          'button',
          {
            class: 'icon-button small',
            type: 'button',
            'aria-label': `Escolta: ${item.english}`,
            onClick: () => onPlayAudio(item.audioUrl),
          },
          icon('speaker'),
        )
      : null,
  );
}

export function renderSummary({
  catalog,
  track,
  session,
  summary,
  progress,
  onErrors,
  onAnother,
  onHome,
  onPlayAudio,
}) {
  const trackState = progress.tracks[track];
  const trackLabel = track === 'audio' ? 'Amb so' : 'Sense so';
  const selected = session.selectedIds.length;
  const mastered = session.stats.masteredIds.size;
  const pending = session.remainingIds;
  const attempted = session.stats.attempts.size;
  const accuracy = session.stats.answeredCards
    ? Math.round((session.stats.correctCards / session.stats.answeredCards) * 100)
    : 0;

  const wrongIds = [...session.stats.wrongIds];
  const weakIds = wrongIds.filter(
    (id) => (trackState.items[String(id)]?.box ?? 0) < 3,
  );
  const recovered = wrongIds.length - weakIds.length;
  const byId = new Map(catalog.entries.map((entry) => [entry.id, entry]));
  const done = pending.length === 0;

  return h(
    'div',
    { class: 'view view-summary' },
    h(
      'header',
      { class: 'summary-hero' },
      h(
        'span',
        { class: 'summary-icon' },
        icon(done ? 'trophy' : 'check'),
      ),
      h('p', { class: 'eyebrow' }, `Sessió · ${trackLabel}`),
      h(
        'h1',
        { tabindex: '-1', 'data-autofocus': '' },
        done ? 'Sessió completada' : 'Sessió acabada',
      ),
      h(
        'p',
        { class: 'lede' },
        done
          ? `Has dominat ${mastered} de ${selected} connectors d’aquesta sessió.`
          : `Has dominat ${mastered} de ${selected}. Tens ${pending.length} ${pending.length === 1 ? 'connector pendent' : 'connectors pendents'} d’aquesta sessió.`,
      ),
    ),
    h(
      'main',
      { class: 'summary-main' },
      h(
        'section',
        { class: 'score-grid', 'aria-label': 'Resultats de la sessió' },
        statBlock(`${mastered}/${selected}`, 'connectors dominats'),
        statBlock(`${accuracy}%`, 'encerts'),
        statBlock(`${session.stats.firstTryCorrect}/${attempted}`, 'a la primera'),
        statBlock(`${session.stats.answeredCards}`, 'targetes'),
      ),
      recovered > 0
        ? h(
            'p',
            { class: 'recovered-note' },
            icon('refresh', 'inline-icon'),
            `Has recuperat ${recovered} ${recovered === 1 ? 'connector' : 'connectors'} que havies fallat en aquesta sessió.`,
          )
        : null,
      h(
        'section',
        { class: 'summary-section' },
        h(
          'div',
          { class: 'section-heading' },
          h('h2', {}, 'Punts febles'),
          weakIds.length > 0 ? badge(`${weakIds.length}`, 'warn') : null,
        ),
        weakIds.length > 0
          ? h(
              'ul',
              { class: 'review-list' },
              ...weakIds
                .map((id) => byId.get(id))
                .filter(Boolean)
                .map((item) => reviewItem(item, onPlayAudio)),
            )
          : h(
              'p',
              { class: 'empty-state' },
              icon('check', 'empty-icon'),
              'Cap error en aquesta sessió. Bona feina!',
            ),
      ),
      pending.length > 0
        ? h(
            'details',
            { class: 'pending-details' },
            h(
              'summary',
              {},
              `Veure els ${pending.length} ${pending.length === 1 ? 'pendent' : 'pendents'}`,
            ),
            h(
              'ul',
              { class: 'review-list compact' },
              ...pending
                .map((id) => byId.get(id))
                .filter(Boolean)
                .map((item) => reviewItem(item, onPlayAudio)),
            ),
          )
        : null,
      summary.active === 0
        ? h(
            'div',
            { class: 'celebrate' },
            icon('trophy', 'celebrate-icon'),
            h('p', {}, 'Has dominat tots els connectors d’aquest mode. Perfecte!'),
          )
        : null,
      h(
        'div',
        { class: 'summary-actions' },
        summary.errors > 0
          ? h(
              'button',
              {
                class: 'button primary',
                type: 'button',
                onClick: onErrors,
              },
              icon('refresh', 'button-icon'),
              `Repassa els errors (${summary.errors})`,
            )
          : null,
        summary.active > 0
          ? h(
              'button',
              {
                class: 'button secondary',
                type: 'button',
                onClick: onAnother,
              },
              icon('play', 'button-icon'),
              'Una altra sessió',
            )
          : null,
        h(
          'button',
          { class: 'button ghost', type: 'button', onClick: onHome },
          icon('arrowLeft', 'button-icon'),
          'Inici',
        ),
      ),
    ),
  );
}
