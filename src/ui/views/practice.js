import { h, icon } from '../dom.js';
import { answerChips, badge, progressBar } from '../components.js';

function practiceHeader({ track, session, onExit, onEnd }) {
  const label = track === 'audio' ? 'Amb so' : 'Sense so';
  const mastered = session.stats.masteredIds.size;
  const selected = session.selectedIds.length;
  const streak = session.stats.currentStreak;

  return h(
    'header',
    { class: 'practice-header' },
    h(
      'div',
      { class: 'practice-topbar' },
      h(
        'button',
        {
          class: 'icon-button',
          type: 'button',
          'aria-label': 'Torna a l’inici',
          onClick: onExit,
        },
        icon('arrowLeft'),
      ),
      h(
        'span',
        { class: 'mode-chip' },
        icon(track === 'audio' ? 'ear' : 'keyboard'),
        label,
      ),
      h(
        'button',
        { class: 'link-button compact', type: 'button', onClick: onEnd },
        'Finalitza',
      ),
    ),
    h(
      'div',
      { class: 'practice-progress' },
      h(
        'div',
        { class: 'practice-progress-meta' },
        h('span', {}, `${mastered}/${selected} dominats`),
        streak >= 2
          ? h(
              'span',
              { class: 'streak', title: `Ratxa de ${streak}` },
              icon('flame'),
              `${streak}`,
            )
          : null,
      ),
      progressBar(mastered, selected, 'Progrés de la sessió'),
    ),
  );
}

function makeInput({ id, lang, label, hint }) {
  const input = h('input', {
    id,
    name: id,
    type: 'text',
    class: 'text-input',
    lang,
    autocomplete: 'off',
    autocapitalize: 'none',
    autocorrect: 'off',
    enterkeyhint: 'done',
    'aria-describedby': `${id}-hint`,
  });
  input.spellcheck = false;

  return {
    input,
    field: h(
      'div',
      { class: 'field' },
      h('label', { for: id }, label),
      input,
      h('p', { class: 'field-hint', id: `${id}-hint` }, hint),
    ),
  };
}

function valuesFrom({ enInput, caInput, answerInput }) {
  return {
    en: enInput?.value ?? '',
    ca: caInput?.value ?? '',
    answer: answerInput?.value ?? '',
  };
}

function renderAnswerForm({ card, onSubmit, onReveal }) {
  const isAudio = card.mode === 'audio';
  let enInput = null;
  let caInput = null;
  let answerInput = null;
  const fields = [];

  if (isAudio) {
    const english = makeInput({
      id: 'answer-en',
      lang: 'en',
      label: 'En anglès',
      hint: 'El connector que has sentit.',
    });
    const catalan = makeInput({
      id: 'answer-ca',
      lang: 'ca',
      label: 'En català',
      hint: 'El significat.',
    });
    enInput = english.input;
    caInput = catalan.input;
    fields.push(english.field, catalan.field);
  } else {
    const answerLanguage = card.direction === 'en-ca' ? 'ca' : 'en';
    const answer = makeInput({
      id: 'answer-main',
      lang: answerLanguage,
      label: answerLanguage === 'ca' ? 'En català' : 'En anglès',
      hint: answerLanguage === 'ca' ? 'Escriu la traducció catalana.' : 'Escriu la forma anglesa.',
    });
    answerInput = answer.input;
    fields.push(answer.field);
  }

  const submit = h(
    'button',
    { class: 'button primary', type: 'submit', disabled: true },
    icon('check', 'button-icon'),
    'Comprova',
  );

  const reveal = h(
    'button',
    { class: 'button ghost reveal-button', type: 'button' },
    icon('eye', 'button-icon'),
    'Veure la resposta',
  );

  const allInputs = [enInput, caInput, answerInput].filter(Boolean);

  function ready() {
    if (isAudio) {
      return Boolean(enInput?.value.trim() && caInput?.value.trim());
    }
    return Boolean(answerInput?.value.trim());
  }

  function updateSubmit() {
    submit.disabled = !ready();
  }

  for (const input of allInputs) input.addEventListener('input', updateSubmit);

  const form = h(
    'form',
    {
      class: 'answer-form',
      novalidate: true,
      onSubmit: (event) => {
        event.preventDefault();
        if (!ready()) return;
        onSubmit({ values: valuesFrom({ enInput, caInput, answerInput }) });
      },
    },
    h(
      'fieldset',
      { class: 'fields' },
      h('legend', { class: 'sr-only' }, 'La teva resposta'),
      h(
        'div',
        { class: isAudio ? 'fields-grid' : 'fields-single' },
        ...fields,
      ),
    ),
    h('div', { class: 'form-actions' }, submit, reveal),
    h(
      'p',
      { class: 'form-note' },
      icon('info', 'inline-icon'),
      'Veure la resposta sempre està disponible i compta com a error.',
    ),
  );

  reveal.addEventListener('click', () => {
    onReveal({ values: valuesFrom({ enInput, caInput, answerInput }) });
  });

  return form;
}

function renderFeedback({
  card,
  session,
  feedback,
  onNext,
  onPlay,
}) {
  const { correct, dontKnow, fields, result } = feedback;
  const tone = correct ? 'correct' : dontKnow ? 'reveal' : 'incorrect';
  const mastered = Boolean(result?.mastered);
  const title = correct
    ? 'Molt bé!'
    : dontKnow
      ? 'Aquesta és la resposta'
      : 'Gairebé!';
  const subtitle = correct
    ? feedback.accentWarning
      ? mastered
        ? 'Correcte, però vigila els accents. Ja està dominat en aquesta pràctica.'
        : 'Correcte, però vigila els accents.'
      : mastered
        ? 'Ho tens. Aquest connector ja està dominat en aquesta pràctica.'
        : 'Ho tens. Aquest connector tornarà a sortir més endavant.'
    : dontKnow
      ? 'Has demanat la resposta. Compta com a error i el connector tornarà a sortir.'
      : 'La targeta tornarà a sortir més endavant.';

  return h(
    'section',
    {
      class: `feedback feedback-${tone}`,
      role: 'status',
      'aria-live': 'polite',
      'aria-labelledby': 'feedback-title',
      'data-scroll': '',
    },
    h(
      'div',
      { class: 'feedback-heading' },
      h(
        'span',
        { class: 'feedback-icon' },
        icon(correct ? 'check' : dontKnow ? 'eye' : 'x'),
      ),
      h(
        'div',
        {},
        h('h1', { id: 'feedback-title', tabindex: '-1' }, title),
        h('p', {}, subtitle),
      ),
    ),
    card.mode === 'audio'
      ? h(
          'div',
          { class: 'transcript' },
          h('p', { class: 'transcript-label' }, 'L’àudio diu'),
          h('p', { class: 'transcript-text', lang: 'en' }, card.item.spoken),
        )
      : h(
          'div',
          { class: 'prompt-recap' },
          h('span', { class: 'muted small' }, 'La pregunta era'),
          h('p', { lang: card.promptLang }, card.prompt),
        ),
    h(
      'div',
      { class: 'feedback-fields' },
      ...fields.map((field) =>
        h(
          'div',
          { class: `feedback-field ${field.ok ? 'is-ok' : 'is-bad'}` },
          h(
            'div',
            { class: 'feedback-field-head' },
            h('span', { class: 'feedback-field-label' }, field.label),
            h(
              'span',
              { class: 'feedback-status' },
              icon(field.ok ? 'check' : 'x'),
              field.ok ? 'Correcte' : 'Incorrecte',
            ),
          ),
          h(
            'p',
            { class: 'user-answer' },
            h('span', { class: 'muted small' }, 'La teva resposta: '),
            h('span', { lang: field.lang }, field.userValue.trim() || '—'),
          ),
          h(
            'div',
            { class: 'correct-answer' },
            h('span', { class: 'correct-label' }, 'Resposta correcta'),
            answerChips(field.accepted, field.lang),
          ),
          field.accentWarning
            ? h(
                'p',
                { class: 'accent-note' },
                icon('info', 'inline-icon'),
                'Correcte, però fixa’t en els accents.',
              )
            : null,
        ),
      ),
    ),
    result?.mastered
      ? h(
          'p',
          { class: 'mastered-note' },
          badge('Dominat en aquest mode', 'ok'),
          ' Aquest connector ja no tornarà a sortir en aquesta pràctica.',
        )
      : null,
    h(
      'div',
      { class: 'feedback-actions' },
      card.item.audioUrl
        ? h(
            'button',
            { class: 'button ghost', type: 'button', onClick: onPlay },
            icon('speaker', 'button-icon'),
            'Torna a escoltar',
          )
        : null,
      h(
        'button',
        {
          class: 'button primary next-button',
          type: 'button',
          'data-autofocus': '',
          onClick: onNext,
        },
        session.isDone() ? 'Veure resum' : 'Següent',
        icon('chevronRight', 'button-icon'),
      ),
    ),
  );
}

export function renderPractice({
  card,
  session,
  track,
  feedback,
  settings,
  onPlay,
  onSubmit,
  onReveal,
  onNext,
  onExit,
  onEnd,
  onToggleSlow,
}) {
  const article = h('article', {
    class: `card practice-card ${feedback ? 'is-feedback' : ''}`,
    'data-mode': card.mode,
    'data-item-id': String(card.item.id),
    'data-direction': card.direction ?? '',
  });

  if (feedback) {
    article.append(
      renderFeedback({ card, session, feedback, onNext, onPlay }),
    );
  } else {
    if (card.mode === 'audio') {
      let slow = Boolean(settings.slowAudio);
      const slowLabel = h('span', {}, slow ? '0,75× activat' : '0,75×');
      const slowButton = h(
        'button',
        {
          class: `button ghost small ${slow ? 'is-active' : ''}`.trim(),
          type: 'button',
          'aria-pressed': String(slow),
          onClick: () => {
            slow = !slow;
            slowButton.setAttribute('aria-pressed', String(slow));
            slowButton.classList.toggle('is-active', slow);
            slowLabel.textContent = slow ? '0,75× activat' : '0,75×';
            onToggleSlow(slow);
          },
        },
        icon('volume', 'button-icon'),
        slowLabel,
      );

      article.append(
        h(
          'div',
          { class: 'audio-prompt' },
          h(
            'p',
            { class: 'eyebrow' },
            'Escolta i escriu',
          ),
          h(
            'h1',
            { class: 'audio-title', tabindex: '-1', 'data-autofocus': '' },
            'Què has sentit?',
          ),
          h(
            'p',
            { class: 'hint' },
            'Escriu una de les formes que sentis i el significat en català.',
          ),
          h(
            'div',
            { class: 'audio-controls' },
            h(
              'button',
              {
                class: 'play-button',
                type: 'button',
                'aria-label': 'Escolta l’àudio',
                onClick: onPlay,
              },
              h('span', { class: 'play-icon' }, icon('speaker')),
              h('span', { class: 'play-copy' }, 'Escolta'),
            ),
            slowButton,
          ),
          h(
            'p',
            { class: 'hint small-muted' },
            'Pots tornar-lo a escoltar quan vulguis.',
          ),
        ),
      );
    } else {
      article.append(
        h(
          'div',
          { class: 'written-prompt' },
          h(
            'div',
            { class: 'direction-chip' },
            icon('translate'),
            card.direction === 'en-ca' ? 'Anglès → Català' : 'Català → Anglès',
          ),
          h(
            'h1',
            {
              class: 'prompt',
              lang: card.promptLang,
              tabindex: '-1',
              'data-autofocus': '',
            },
            card.prompt,
          ),
          card.item.hasPlaceholder && card.direction === 'en-ca'
            ? h(
                'p',
                { class: 'placeholder-note' },
                'SVC = subjecte + verb + complement · NOUN = substantiu. Escriu només el connector.',
              )
            : null,
          h(
            'p',
            { class: 'hint' },
            card.direction === 'en-ca'
              ? 'Escriu-ho en català.'
              : 'Escriu-ho en anglès.',
          ),
        ),
      );
    }

    article.append(renderAnswerForm({ card, onSubmit, onReveal }));
  }

  return h(
    'div',
    { class: 'view view-practice' },
    practiceHeader({ track, session, onExit, onEnd }),
    h('main', { class: 'practice-main' }, article),
  );
}
