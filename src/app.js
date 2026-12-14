import { checkAnswer } from './core/answers.js';
import {
  getDefaultStorage,
  loadProgress,
  resetAllProgress,
  resetTrack,
  saveProgress,
  summarizeTrack,
} from './core/progress.js';
import { createSession, selectSessionItems } from './core/session.js';
import { createAudioManager } from './ui/audio.js';
import { noticeBanner } from './ui/components.js';
import { clear, h, icon } from './ui/dom.js';
import { renderPractice } from './ui/views/practice.js';
import { renderSettings } from './ui/views/settings.js';
import { renderStart } from './ui/views/start.js';
import { renderSummary } from './ui/views/summary.js';

export function createApp({ root, catalog, storage = getDefaultStorage() }) {
  if (!root) throw new Error('Falta el contenidor #app.');

  const loaded = loadProgress({
    storage,
    catalog,
    fingerprint: catalog.fingerprint,
  });

  let progress = loaded.progress;
  let storageRef = loaded.storage;
  let storageAvailable = loaded.storageOk;
  let notice = loaded.notice;

  const audio = createAudioManager();
  const byId = new Map(catalog.entries.map((entry) => [entry.id, entry]));

  const state = {
    view: 'start',
    track: null,
    session: null,
    card: null,
    feedback: null,
  };

  audio.setRate(progress.settings.slowAudio ? 0.75 : 1);

  // Si el progrés s'ha hagut de reiniciar (versió, fingerprint o dades
  // corruptes), desa l'estat net de seguida perquè l'avís no es repeteixi.
  if (loaded.notice && storageRef && storageAvailable) {
    saveProgress(storageRef, progress);
  }

  function summaries() {
    return {
      audio: summarizeTrack(progress, 'audio', catalog),
      written: summarizeTrack(progress, 'written', catalog),
    };
  }

  function showToast(message, tone = 'info') {
    for (const existing of document.querySelectorAll('.toast')) existing.remove();

    const toast = h(
      'div',
      { class: `toast toast-${tone}`, role: 'status' },
      icon(tone === 'error' ? 'x' : 'info'),
      h('p', {}, message),
    );

    document.body.append(toast);
    setTimeout(() => toast.classList.add('is-hiding'), 3800);
    setTimeout(() => toast.remove(), 4400);
  }

  function persist() {
    if (!storageRef || !storageAvailable) return false;

    const saved = saveProgress(storageRef, progress);
    if (!saved) {
      storageAvailable = false;
      storageRef = null;
      showToast(
        "No s'ha pogut desar el progrés. Continua la sessió, però es perdrà en recarregar.",
        'error',
      );
    }
    return saved;
  }

  function scrollAndFocus() {
    requestAnimationFrame(() => {
      const focusTarget = root.querySelector('[data-autofocus]');
      if (focusTarget) focusTarget.focus({ preventScroll: true });

      const scrollTarget = root.querySelector('[data-scroll]');
      if (scrollTarget) {
        scrollTarget.scrollIntoView({ block: 'start', behavior: 'auto' });
      } else if (focusTarget) {
        focusTarget.scrollIntoView({ block: 'nearest', behavior: 'auto' });
      }
    });
  }

  function render() {
    clear(root);

    const shell = h('div', { class: 'app-shell' });

    if (notice) {
      const banner = noticeBanner(notice, () => {
        notice = null;
        banner.remove();
      });
      shell.append(banner);
    }

    shell.append(renderView());
    root.append(shell);
    scrollAndFocus();
  }

  function renderView() {
    if (state.view === 'settings') {
      return renderSettings({
        catalog,
        progress,
        summaries: summaries(),
        onBack: home,
        onSessionSize: (value) => {
          progress.settings.sessionSize = value;
          persist();
          render();
        },
        onToggleStrict: (value) => {
          progress.settings.strictAccents = Boolean(value);
          persist();
          render();
        },
        onToggleSlow: (value) => setSlow(value, { rerender: true }),
        onToggleAutoplay: (value) => {
          progress.settings.autoplay = Boolean(value);
          persist();
          render();
        },
        onResetTrack: resetOne,
        onResetAll: resetEverything,
      });
    }

    if (state.view === 'practice' && state.session && state.card) {
      return renderPractice({
        card: state.card,
        session: state.session,
        track: state.track,
        feedback: state.feedback,
        settings: progress.settings,
        onPlay: () => playAudioUrl(state.card?.item.audioUrl),
        onSubmit: ({ values }) => answerCurrent(values),
        onReveal: ({ values }) => answerCurrent(values, { dontKnow: true }),
        onNext: nextCard,
        onExit: home,
        onEnd: showSummary,
        onToggleSlow: (value) => setSlow(value),
      });
    }

    if (state.view === 'summary' && state.session && state.track) {
      return renderSummary({
        catalog,
        track: state.track,
        session: state.session,
        summary: summarizeTrack(progress, state.track, catalog),
        progress,
        onErrors: () => startSession(state.track, { onlyErrors: true }),
        onAnother: () => startSession(state.track),
        onHome: home,
        onPlayAudio: playAudioUrl,
      });
    }

    return renderStart({
      catalog,
      summaries: summaries(),
      settings: progress.settings,
      audioMissing: catalog.missingAudio?.length ?? 0,
      onStart: (track) => startSession(track),
      onErrors: (track) => startSession(track, { onlyErrors: true }),
      onSettings: openSettings,
    });
  }

  function buildCard(id, track) {
    const item = byId.get(id);
    if (!item) throw new Error(`No existeix l'entrada ${id}.`);

    if (track === 'audio') {
      return { mode: 'audio', item };
    }

    const trackState = progress.tracks.written;
    const direction =
      trackState.items[String(id)]?.nextDirection === 'ca-en' ? 'ca-en' : 'en-ca';

    return {
      mode: 'written',
      item,
      direction,
      prompt: direction === 'en-ca' ? item.english : item.catalan,
      promptLang: direction === 'en-ca' ? 'en' : 'ca',
      accepted: direction === 'en-ca' ? item.answers.ca : item.answers.en,
    };
  }

  function startSession(track, { onlyErrors = false } = {}) {
    const ids = selectSessionItems({
      catalog,
      trackState: progress.tracks[track],
      mode: track,
      onlyErrors,
      size: progress.settings.sessionSize,
    });

    if (ids.length === 0) {
      showToast(
        onlyErrors
          ? 'No tens errors pendents en aquest mode.'
          : 'No queden connectors pendents en aquest mode.',
        'info',
      );
      return;
    }

    audio.pause();

    const session = createSession({
      ids,
      mode: track,
      trackState: progress.tracks[track],
    });

    state.track = track;
    state.session = session;
    state.feedback = null;
    state.view = 'practice';

    const firstId = session.next();
    state.card = buildCard(firstId, track);
    render();
    autoplayCurrent();
  }

  function answerCurrent(values, { dontKnow = false } = {}) {
    if (!state.session || !state.card || state.feedback) return;

    const { card } = state;
    const strictAccents = progress.settings.strictAccents;
    const fields = [];
    let correct = false;
    let accentWarning = false;

    if (card.mode === 'audio') {
      const english = checkAnswer(values.en ?? '', card.item.enVariants, {
        strictAccents,
      });
      const catalan = checkAnswer(values.ca ?? '', card.item.caVariants, {
        strictAccents,
      });

      const englishOk = !dontKnow && english.ok;
      const catalanOk = !dontKnow && catalan.ok;
      correct = englishOk && catalanOk;
      accentWarning = english.accentWarning || catalan.accentWarning;

      fields.push(
        {
          key: 'en',
          label: 'Anglès',
          lang: 'en',
          userValue: values.en ?? '',
          accepted: card.item.enVariants,
          ok: englishOk,
          accentWarning: !dontKnow && english.accentWarning,
        },
        {
          key: 'ca',
          label: 'Català',
          lang: 'ca',
          userValue: values.ca ?? '',
          accepted: card.item.caVariants,
          ok: catalanOk,
          accentWarning: !dontKnow && catalan.accentWarning,
        },
      );
    } else {
      const check = checkAnswer(values.answer ?? '', card.accepted, {
        strictAccents,
      });
      const answerOk = !dontKnow && check.ok;
      correct = answerOk;
      accentWarning = check.accentWarning;

      fields.push({
        key: 'answer',
        label: card.direction === 'en-ca' ? 'Català' : 'Anglès',
        lang: card.direction === 'en-ca' ? 'ca' : 'en',
        userValue: values.answer ?? '',
        accepted: card.accepted,
        ok: answerOk,
        accentWarning: !dontKnow && check.accentWarning,
      });
    }

    const result = state.session.answer(correct);
    persist();
    audio.pause();

    state.feedback = {
      correct,
      dontKnow,
      fields,
      accentWarning,
      result,
      card,
    };

    render();
  }

  function nextCard() {
    if (!state.session) {
      home();
      return;
    }

    if (state.session.isDone()) {
      showSummary();
      return;
    }

    const id = state.session.next();
    if (id == null) {
      showSummary();
      return;
    }

    state.feedback = null;
    state.card = buildCard(id, state.track);
    render();
    autoplayCurrent();
  }

  function showSummary() {
    audio.pause();
    if (!state.session) {
      home();
      return;
    }
    state.view = 'summary';
    state.feedback = null;
    render();
  }

  function home() {
    audio.pause();
    clear(root);
    state.view = 'start';
    state.track = null;
    state.session = null;
    state.card = null;
    state.feedback = null;
    render();
  }

  function openSettings() {
    audio.pause();
    state.view = 'settings';
    state.feedback = null;
    render();
  }

  function setSlow(value, { rerender = false } = {}) {
    progress.settings.slowAudio = Boolean(value);
    persist();
    audio.setRate(progress.settings.slowAudio ? 0.75 : 1);
    if (rerender) render();
  }

  function resetOne(track) {
    const label = track === 'audio' ? 'Amb so' : 'Sense so';
    if (
      !window.confirm(
        `Segur que vols esborrar el progrés de «${label}»? Aquesta acció no es pot desfer.`,
      )
    ) {
      return;
    }

    resetTrack(progress, catalog, track);
    persist();
    showToast(`Progrés de «${label}» reiniciat.`, 'info');
    render();
  }

  function resetEverything() {
    if (
      !window.confirm(
        'Segur que vols esborrar tot el progrés de les dues pràctiques? Aquesta acció no es pot desfer.',
      )
    ) {
      return;
    }

    resetAllProgress(progress, catalog);
    persist();
    showToast('Tot el progrés s’ha reiniciat.', 'info');
    render();
  }

  function playAudioUrl(url) {
    if (!url) {
      showToast("Aquesta entrada no té cap àudio disponible.", 'info');
      return;
    }

    audio
      .play(url, { nextRate: progress.settings.slowAudio ? 0.75 : 1 })
      .then((ok) => {
        if (ok) return;
        const audioState = audio.getState();
        if (audioState.blocked) {
          showToast(
            'El navegador ha bloquejat l’àudio. Torna a tocar «Escolta».',
            'info',
          );
        } else if (audioState.error) {
          showToast(audioState.error, 'error');
        }
      });
  }

  function autoplayCurrent() {
    if (!progress.settings.autoplay) return;
    if (state.view !== 'practice' || !state.card || state.feedback) return;
    if (state.card.mode !== 'audio') return;

    const url = state.card.item.audioUrl;
    if (!url) return;

    audio
      .play(url, { nextRate: progress.settings.slowAudio ? 0.75 : 1 })
      .then((ok) => {
        if (ok) return;
        const audioState = audio.getState();
        if (audioState.error) showToast(audioState.error, 'error');
      });
  }

  render();

  return { render, state };
}
