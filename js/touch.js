"use strict";
/* ======================================================================
   PHONE / TABLET CONTROLS

   Every desk button in every game is already something you click on the
   canvas, so a finger only has to reach the same onDown/onMove/onUp hooks the
   mouse does. Touch events are used (not the browser's fake mouse clicks)
   because a fake click releases straight away — holding a light or winding
   the music box needs the finger to count as held until it lifts.

   The few things that were keyboard-only get on-screen buttons:
     PAUSE  (Esc)          every game
     MASK   (hold Space)   Game 2
     LOL    (type l-o-l)   Game 5, only while Lolbit is on the screen
   and tapping skips a jumpscare / the GAME OVER card the way Space does.
   ====================================================================== */

const IS_TOUCH = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
if (IS_TOUCH) document.body.classList.add('touch');

(function () {
  if (!IS_TOUCH) return;

  const fakeKey = { preventDefault() {}, stopPropagation() {} };
  const live = () => running && G && !G.paused && !G.ending;

  /* ------------------------------------------------------------ canvas */
  cv.addEventListener('touchstart', e => {
    e.preventDefault();                       // no fake mouse click after it
    if (!live()) return;
    const t = e.changedTouches[0];
    const p = toCanvas(t);
    const onMove = GM().onMove;
    if (onMove) onMove(p);                    // Game 3 cares where the finger is
    GM().onDown(p);
  }, { passive: false });

  cv.addEventListener('touchmove', e => {
    e.preventDefault();
    if (!live()) return;
    const onMove = GM().onMove;
    if (onMove) onMove(toCanvas(e.changedTouches[0]));
  }, { passive: false });

  const lift = e => {
    if (e.touches.length) return;             // another finger is still holding something
    if (G) GM().onUp(); else releaseHold();
  };
  cv.addEventListener('touchend', lift);
  cv.addEventListener('touchcancel', lift);

  /* ------------------------------------------- tap = Space on scare cards */
  document.addEventListener('touchstart', e => {
    if (e.target.closest('button')) return;   // Retry / Quit stay normal buttons
    if (gameoverTimer) { showDeathOptions(); return; }
    if (running && G && G.ending === 'dead') G.scareSkip = true;
  }, { passive: true });

  /* ---------------------------------------------------- on-screen buttons */
  const bar = document.createElement('div');
  bar.id = 'touchBar';
  bar.innerHTML =
    '<button id="tPause" class="tbtn" aria-label="Pause">&#10074;&#10074;</button>' +
    '<button id="tMask"  class="tbtn wide">MASK</button>' +
    '<button id="tLol"   class="tbtn wide">LOL</button>';
  document.body.appendChild(bar);
  const bPause = bar.querySelector('#tPause');
  const bMask  = bar.querySelector('#tMask');
  const bLol   = bar.querySelector('#tLol');

  bPause.addEventListener('touchstart', e => {
    e.preventDefault();
    if (running && G && !G.ending) togglePause();
  }, { passive: false });

  // Hold to wear, exactly like holding Space.
  bMask.addEventListener('touchstart', e => {
    e.preventDefault();
    if (live()) GM().onKey(' ', fakeKey);
    bMask.classList.add('on');
  }, { passive: false });
  const maskOff = e => {
    e.preventDefault();
    bMask.classList.remove('on');
    if (G) GM().onKeyUp(' ');
  };
  bMask.addEventListener('touchend', maskOff, { passive: false });
  bMask.addEventListener('touchcancel', maskOff, { passive: false });

  // Types her name for you.
  bLol.addEventListener('touchstart', e => {
    e.preventDefault();
    if (!live()) return;
    for (const k of 'lol') GM().onKey(k, fakeKey);
  }, { passive: false });

  // Which buttons a game needs changes as it plays (Lolbit comes and goes).
  setInterval(() => {
    const inGame = running && G && !G.ending;
    bar.classList.toggle('show', !!inGame);
    if (!inGame) return;
    bPause.classList.toggle('show', !G.paused);
    bMask.classList.toggle('show', G.seasonId === 's2' && !G.paused);
    bLol.classList.toggle('show', G.seasonId === 's5' && !G.paused && !!(G.lolbit && G.lolbit.up));
  }, 100);

  /* ------------------------------- full screen + sideways on first touch */
  // Only in a phone browser: the Android app is already full screen and sideways.
  const inApp = /DarkNightsApp/.test(navigator.userAgent);
  if (!inApp) {
    document.addEventListener('touchend', function goFull() {
      document.removeEventListener('touchend', goFull);
      const el = document.documentElement;
      const req = el.requestFullscreen || el.webkitRequestFullscreen;
      if (!req) return;
      Promise.resolve(req.call(el)).then(() => {
        if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
      }).catch(() => {});
    });
  }

  const rot = document.createElement('div');
  rot.id = 'rotateMsg';
  rot.innerHTML = '<div class="phone">&#128241;</div><p>Turn your phone sideways to play</p>';
  document.body.appendChild(rot);
})();
