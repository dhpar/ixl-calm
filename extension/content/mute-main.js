/*
 * IXL Calm — main-world audio mute (runs at document_start, before IXL boots)
 * --------------------------------------------------------------------------
 * Content scripts cannot patch page prototypes, so this file runs in the
 * page's MAIN world. It blocks playback of <audio> elements while muting is on,
 * and mutes anything already playing when the setting flips.
 *
 * The flag is passed via a data attribute on <html> (set by content.js) plus a
 * CustomEvent, because a MAIN-world script can't read chrome.storage.
 */

(() => {
  'use strict';

  const shouldMute = () =>
    document.documentElement.getAttribute('data-ixlcalm-mute') !== 'off';

  const muteElement = (el) => {
    try {
      el.muted = true;
      el.volume = 0;
      el.pause();
    } catch (e) { /* ignore */ }
  };

  const muteAll = () => {
    if (!shouldMute()) return;
    document.querySelectorAll('audio, video').forEach(muteElement);
  };

  try {
    const originalPlay = HTMLMediaElement.prototype.play;

    HTMLMediaElement.prototype.play = function play(...args) {
      try {
        if (shouldMute() && this.tagName === 'AUDIO') {
          this.muted = true;
          this.volume = 0;
          return Promise.resolve();
        }
      } catch (e) { /* fall through to the real play */ }
      return originalPlay.apply(this, args);
    };
  } catch (e) { /* ignore */ }

  document.addEventListener('ixlcalm:mute', (event) => {
    if (event && event.detail && event.detail.muted === false) return;
    muteAll();
  });

  window.addEventListener('load', muteAll);
  document.addEventListener('DOMContentLoaded', muteAll);
})();
