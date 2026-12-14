/**
 * Un sol element d'àudio reutilitzat per a tota l'aplicació. Així no se'n
 * creen 135, i canviar de targeta atura el so anterior.
 */
export function createAudioManager() {
  const element = document.createElement('audio');
  element.preload = 'auto';
  element.hidden = true;
  element.setAttribute('aria-hidden', 'true');
  document.body.append(element);

  let rate = 1;
  let currentUrl = null;
  let playing = false;
  let blocked = false;
  let error = null;
  const listeners = new Set();

  function snapshot() {
    return {
      playing,
      blocked,
      error,
      url: currentUrl,
      rate,
      duration: Number.isFinite(element.duration) ? element.duration : 0,
    };
  }

  function emit() {
    const state = snapshot();
    for (const listener of listeners) listener(state);
  }

  element.addEventListener('play', () => {
    playing = true;
    blocked = false;
    error = null;
    emit();
  });

  element.addEventListener('pause', () => {
    playing = false;
    emit();
  });

  element.addEventListener('ended', () => {
    playing = false;
    emit();
  });

  element.addEventListener('loadedmetadata', emit);

  element.addEventListener('error', () => {
    playing = false;
    error = "No s'ha pogut carregar l'àudio d'aquesta entrada.";
    emit();
  });

  async function play(url, { restart = true, nextRate = rate } = {}) {
    if (!url) {
      error = "No hi ha cap àudio disponible per aquesta entrada.";
      blocked = false;
      emit();
      return false;
    }

    rate = nextRate;
    error = null;

    if (currentUrl !== url) {
      currentUrl = url;
      element.src = url;
      element.load();
    }

    if (restart) {
      try {
        element.currentTime = 0;
      } catch {
        // El navegador encara no té metadades; play() començarà des de zero.
      }
    }

    element.playbackRate = rate;

    try {
      await element.play();
      return true;
    } catch (caught) {
      playing = false;

      if (caught?.name === 'NotAllowedError') {
        blocked = true;
        error = null;
      } else if (caught?.name !== 'AbortError') {
        blocked = false;
        error = "No s'ha pogut reproduir l'àudio. Torna-ho a provar.";
      }

      emit();
      return false;
    }
  }

  function replay() {
    if (!currentUrl) return Promise.resolve(false);
    return play(currentUrl, { restart: true, nextRate: rate });
  }

  function pause() {
    try {
      element.pause();
    } catch {
      // Ignorem errors en aturar un element sense font.
    }
  }

  function setRate(nextRate) {
    rate = nextRate;
    element.playbackRate = rate;
    emit();
  }

  function subscribe(listener) {
    listeners.add(listener);
    listener(snapshot());
    return () => listeners.delete(listener);
  }

  return {
    element,
    play,
    replay,
    pause,
    setRate,
    subscribe,
    getState: snapshot,
    get rate() {
      return rate;
    },
  };
}
