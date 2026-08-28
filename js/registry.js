"use strict";
/* ======================================================================
   GAME REGISTRY

   The shell (menus, saves, jumpscare overlay, GAME OVER cards, pause) is
   shared. Everything that makes a game a game — its state, its AI, what it
   draws, what its controls do — lives in a module registered here. Game 1 is
   a thin wrapper around the original functions so nothing about it changed;
   Game 2 is self-contained. A third game adds one more entry.
   ====================================================================== */

const GAMES = {};
const GM = () => GAMES[(G && G.seasonId) || 's1'] || GAMES.s1;

GAMES.s1 = {
  scare:  SCARE,
  init:   (night, custom) => freshState('s1', night, custom),
  update: dt => update(dt),
  render: () => render(),
  onDown: p  => s1MouseDown(p),
  onUp:   () => releaseHold(),
  onKey:  (k, e) => s1KeyDown(k, e),
  onKeyUp: k => s1KeyUp(k),
  onPause:  () => {},
  onResume: () => {}
};

