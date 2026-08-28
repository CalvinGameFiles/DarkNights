"use strict";
/* ======================================================================
   GAME
   ====================================================================== */

const cv  = $('#game');
const ctx = cv.getContext('2d');
// The office and camera art is all 1000x450, so the canvas keeps that exact
// 20:9 aspect and every photo fills it edge to edge with no letterboxing.
const W = 1280, H = 576;

function fitCanvas() {
  const s = Math.min(window.innerWidth / W, window.innerHeight / H);
  cv.style.width  = Math.floor(W * s) + 'px';
  cv.style.height = Math.floor(H * s) + 'px';
  syncMask();
}

// The canvas is centred and letterboxed, so the mask layer cannot just be
// inset:0 — it has to track wherever the canvas actually landed.
function syncMask() {
  const m = document.getElementById('s2mask');
  if (!m) return;
  const r = cv.getBoundingClientRect();
  m.style.left = r.left + 'px';
  m.style.top = r.top + 'px';
  m.style.width = r.width + 'px';
  m.style.height = r.height + 'px';
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

// Static tiles for the camera feed / office grain. Built on their own
// canvases so the game canvas never needs a (taint-blocked) read.
const TILES = (function () {
  const out = [];
  for (let t = 0; t < 5; t++) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const x = c.getContext('2d');
    const img = x.createImageData(256, 256), d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = (Math.random() * 255) | 0;
      d[i] = d[i + 1] = d[i + 2] = v;
      d[i + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    out.push(c);
  }
  return out;
})();

let G = null;         // live game state
let running = false;
let lastT = 0;

// `custom` is the Custom Night's dial sheet (custom.js) or undefined. When it
// is set the tiers in data.js are ignored: `lv` IS the sheet, all night long,
// and the night neither unlocks nor marks anything beaten.
function freshState(seasonId, night, custom) {
  return {
    // `lv` is the CURRENT hour's tier, swapped out every time the clock turns
    // over — see the hour block in update(). Everything reads it live.
    seasonId, night, custom: custom || null,
    lv: custom || levelsFor(night, 0),
    clock: 0,               // seconds since 12 AM
    hour: 0,
    power: 100,
    dead: false, won: false, paused: false,
    ending: null,           // 'dead' | 'win' while the outro plays

    doorL: false, doorR: false,
    doorLA: 0, doorRA: 0,   // door sprite position, 0 = open .. 15 = shut
    lightL: false, lightR: false,
    monitor: false,
    cam: 0,
    camSwapT: 0,            // brief static burst after switching feeds

    jamming: false,
    whisperT: 0,

    // Golden Freddy: 'away' -> 'cam' (on 2B) -> 'office' (and that is the end).
    // `seen` latches the moment the player looks at 2B while she is on it.
    golden: { state: 'away', t: 0, nextT: 0, seen: false, jam: 0, need: 0, heard: false },

    // walkers
    walk: {
      bonnie: { i: 0, t: 0, strike: 0 },
      chica:  { i: 0, t: 0, strike: 0 },
      freddy: { i: 0, t: 0, strike: 0 }
    },
    foxy: { stage: 0, t: 0, watch: 0, rushing: false, rushT: 0, blocked: 0 },
    // Sparky (Custom Night). room: null (not yet appeared) | '3' | '2A' | '2B'
    // | '4A' | '4B' | 'office'. `hold` counts his stand at a corner, `office`
    // his stand in the room. See updateSparky().
    sparky: { room: null, t: 0, hold: 0, office: 0 },
    // Endo 01 (Custom Night). room: null (out of the building) | '3' | '2A' |
    // '2B' | 'office'. See updateEndo().
    endo: { room: null, t: 0, hold: 0 },

    blackout: false, blackT: 0,
    blackStep: 0, blackStepT: 0,   // 0 dark office, 1 Freddy + music box, 2 black
    boxDone: false, boxHeard: false,
    shake: 0, flash: 0,
    fan: 0
  };
}

function startNight(seasonId, night, custom) {
  Sound.ctx();
  s2ShowMask(false);
  Sound.stopFiles();          // a scream or music box left over from last try
  clearGameOver();            // ...and a GAME OVER card still counting down
  G = (GAMES[seasonId] || GAMES.s1).init(night, custom);
  applyTheme((SEASONS.find(s => s.id === seasonId) || {}).theme);
  animeSyncShared(seasonId);   // the GAME OVER card follows this season's skin
  // A key still held when the last night ended (or a keyup swallowed by the
  // overlay) would otherwise stay latched in `keys` and be ignored as
  // auto-repeat forever after.
  keys.clear();
  holding = null;
  running = true;
  lastT = performance.now();
  $$('.screen').forEach(s => s.classList.remove('active'));
  $$('.overlay').forEach(o => o.classList.remove('active'));
  $('#scare').className = '';
  animeScareStop();
  $('#screen-game').classList.add('active');
  document.body.classList.add('ingame');
  fitCanvas();
  Sound.fanOn();
  requestAnimationFrame(loop);
}

function quitToMenu(where) {
  running = false;
  s2ShowMask(false);
  Sound.allOff();
  Sound.stopFiles();
  clearGameOver();
  document.body.classList.remove('ingame');
  $('#scare').className = '';
  animeScareStop();
  $$('.overlay').forEach(o => o.classList.remove('active'));
  if (where === 'nights' && G && G.custom) {
    openCustomNight();          // a custom night hands back to its dials (custom.js)
  } else if (where === 'nights') {
    buildNights(SEASONS.find(s => s.id === currentSeason) || SEASONS[0]);
    show('nights');
  } else {
    show('main');
  }
}

/* ------------------------------------------------------------ main loop */

function loop(now) {
  if (!running) return;
  let dt = (now - lastT) / 1000;
  lastT = now;
  if (dt > 0.1) dt = 0.1;            // tab-switch guard
  // ...and rAF hands you the START of the frame, which can predate the
  // performance.now() startNight just took — so the first dt of a night comes
  // back NEGATIVE. Unclamped that pushes the clock below zero, the hour reads
  // -1, and the hour block fires twice before 12 AM has even happened: a
  // phantom chime, "-1 AM" on the HUD, and the difficulty tier reset underneath
  // whatever the night had already set.
  if (dt < 0) dt = 0;
  if (!G.paused) GM().update(dt);
  // A video scare covers the whole screen with an opaque clip, so the canvas
  // paint under it is invisible work — and on software-rendered machines it is
  // heavy enough to steal frames from the video itself. The clock above keeps
  // ticking; only the paint is skipped.
  if (!(G.ending === 'dead' && G.scareVid && !scareDone(G))) GM().render();
  requestAnimationFrame(loop);
}

function update(dt) {
  const g = G;
  g.fan += dt;
  if (g.camSwapT > 0) g.camSwapT -= dt;
  if (g.shake > 0) g.shake = Math.max(0, g.shake - dt * 2.4);
  if (g.flash > 0) g.flash = Math.max(0, g.flash - dt * 2.2);

  // Doors roll toward their target frame and stop there. Driving the strip by
  // hand is what stops the source animation cycling open/shut forever.
  for (const s of ['L', 'R']) {
    const k = 'door' + s + 'A';
    const want = (s === 'L' ? g.doorL : g.doorR) ? DOOR_FRAMES - 1 : 0;
    if (g[k] !== want) {
      const step = DOOR_FPS * dt;
      g[k] = want > g[k] ? Math.min(want, g[k] + step) : Math.max(want, g[k] - step);
    }
  }

  if (g.ending) { updateEnding(dt); return; }

  /* ---- clock ---- */
  g.clock += dt;
  const h = Math.floor(g.clock / HOUR_SECS);
  if (h !== g.hour) {
    g.hour = h;
    if (h >= 6) { winNight(); return; }
    if (!g.custom) g.lv = levelsFor(g.night, h);   // the dial climbs with the clock (not on Night C)
    Sound.tone(180, 0.5, 'triangle', 0.10);   // the hour turns over by ear only
  }

  /* ---- power ---- */
  if (!g.blackout) {
    let d = 0.10 + g.night * 0.008;                    // the building itself
    if (g.doorL)   d += DRAIN.door;
    if (g.doorR)   d += DRAIN.door;
    if (g.lightL)  d += DRAIN.light;
    if (g.lightR)  d += DRAIN.light;
    if (g.monitor) d += DRAIN.monitor;
    if (g.jamming) d += DRAIN.jammer;
    g.power -= d * dt;
    if (g.power <= 0) { g.power = 0; goBlackout(); }
  }

  if (g.blackout) { updateBlackout(dt); return; }

  /* ---- Golden Freddy ---- */
  if (g.lv.golden > 0 && !updateGolden(dt)) return;

  /* ---- walkers: Bonnie, Chica, Freddy ---- */
  for (const name of ['bonnie', 'chica', 'freddy']) {
    const lv = g.lv[name];
    if (lv <= 0) continue;
    const w = g.walk[name];
    const route = ROUTES[name];
    const atDoor = w.i >= route.length - 1;
    const side = SIDE[name];

    // Freddy is the odd one out: he only advances while the monitor is down.
    // (He used to wait on the Show Stage until Bonnie and Chica had both left;
    // that gate is gone — a Custom Night with the other two asleep would have
    // held him there all night. CAM 1A has a no-Freddy plate for it.)
    if (name === 'freddy' && g.monitor) continue;
    // Freddy is picky about the Dining Area: he steps into 1B only when it is
    // empty or when BOTH Bonnie and Chica are already there. Exactly one of
    // them present and he stays put.
    if (name === 'freddy' && route[w.i + 1] === '1B' &&
        inRoom('bonnie', '1B') !== inRoom('chica', '1B')) continue;

    if (atDoor) {
      const lurker = name === 'freddy';
      if (w.strike <= 0) {
        w.strike = lurker
          ? FREDDY_HOLD_MIN + Math.random() * (FREDDY_HOLD_MAX - FREDDY_HOLD_MIN)
          : DOOR_GRACE;
      }
      w.strike -= dt;
      if (w.strike <= 0) {
        const shut = side === 'L' ? g.doorL : g.doorR;
        if (shut) {
          // Nobody announces themselves on the way out. The bang, and the jolt
          // that came with it, told the player the door had just done its job
          // and whoever it was had given up — which is the one thing the doors
          // must not answer for free. The jolt leaked it even harder than the
          // sound did: render() shakes the whole canvas, so it read through the
          // monitor as well. The hall light and the cameras are the only things
          // that say whether a doorway is clear. What they cost you is the 1%,
          // which is a price, not a message.
          if (!lurker) g.power = Math.max(0, g.power - 1);
          // Knocked back two rooms — but not into one the other of the pair is
          // holding, or a bounced Chica would land on top of Freddy in the
          // Kitchen. Index 0 is the Show Stage, so this always finds a room.
          let back = Math.max(0, w.i - 2);
          while (back > 0 && roomTaken(name, route[back])) back--;
          w.i = back;
          w.t = 0; w.strike = 0;
        } else {
          kill(name); return;
        }
      }
      continue;
    }

    w.t += dt;
    const interval = Math.max(2.4, 5.0 - g.night * 0.20);
    if (w.t >= interval) {
      w.t = 0;
      // The next room is occupied by the other of the Freddy/Chica pair: wait
      // here and re-roll rather than doubling up in it.
      if (roomTaken(name, route[w.i + 1])) continue;
      if (Math.random() * 20 < lv) {
        w.i++;
        if (w.i >= route.length - 1) w.strike = 0;
        /* Freddy laughs every time he takes a step, and it REPLACES the
           anonymous footstep rather than stacking on it — the step is
           deliberately "somebody moved" and the laugh is deliberately "it was
           him", so playing both would blunt the one that carries the name.
           Same reasoning as Balloon Boy's echo replacing the vent scrape in
           Game 2.

           Not gated on the monitor being down, unlike the footstep. That is
           because it is what "every time he moves" means, not because it
           changes anything today: the guard at the top of this loop already
           stops Freddy advancing at all while the monitor is up, so he can
           never take a step you would not hear. If that guard ever goes, this
           line already says the right thing.

           The cue runs 5.3s and his roll interval is about 4, so a second step
           can land mid-laugh. Sound.play rewinds the one cached <audio> per
           file, so that restarts it rather than layering a second copy — which
           is the behaviour we want and needs no cooldown of its own. */
        if (name === 'freddy')   Sound.play(FREDDY_LAUGH);
        else if (!g.monitor)     Sound.step();
      }
    }
  }

  /* ---- Foxy: the curtain, then the sprint ---- */
  if (g.lv.foxy > 0) {
    const f = g.foxy;
    if (f.rushing) {
      f.rushT -= dt;
      if (f.rushT <= 0) {
        if (g.doorL) {
          Sound.bang();
          g.shake = 0.7;
          g.power = Math.max(0, g.power - FOXY_DOOR_COST);
          f.blocked++;
          foxyStage(0); f.t = 0; f.watch = 0; f.rushing = false;
        } else { kill('foxy'); return; }
      }
    } else {
      const watching = g.monitor && CAMS[g.cam].id === '1C';
      if (watching) {
        f.t = Math.max(0, f.t - dt * 2.0);            // watching stalls him...
        f.watch += dt;
        if (f.watch >= FOXY_STARE && f.stage > 0) {   // ...and staring reverses him
          f.watch = 0; f.t = 0;
          foxyStage(f.stage - 1);
        }
      } else {
        f.watch = 0;                                  // look away and the stare restarts
        f.t += dt;
        const interval = Math.max(2.6, 5.6 - g.night * 0.42);
        if (f.t >= interval) {
          f.t = 0;
          if (Math.random() * 20 < g.lv.foxy) {
            // Two phases behind the curtain (1, 2); the third step is him gone.
            foxyStage(Math.min(3, f.stage + 1));
            if (f.stage >= 3) {
              f.rushing = true;
              f.rushT = FOXY_WINDOW;
              Sound.burst(0.5, 900, 0.30, 'highpass');
              Sound.tone(140, 0.5, 'sawtooth', 0.22, 420);
              g.flash = 0.5;   // the red wash is the only warning he gives
            }
          }
        }
      }
    }
  }

  /* ---- Sparky (Custom Night): Backstage, a hall, a corner, the office ---- */
  if (g.lv.sparky > 0 && !updateSparky(dt)) return;
  /* ---- Endo 01 (Custom Night): Backstage, West Hall, the corner, your doors ---- */
  if (g.lv.endo > 0) updateEndo(dt);

  updateKitchen();
}

// Every move Foxy makes goes through here, so the phase-2 cue can never be left
// playing after he has stepped off that phase — backwards when the player has
// stared him down, or forwards when he finally goes.
function foxyStage(n) {
  const f = G.foxy;
  if (f.stage === n) return;
  f.stage = n;
  if (n === 2) Sound.play(FOXY_SFX);
  else         Sound.fileStop(FOXY_SFX);
}

// CAM 5 shows nothing, so the Kitchen is played rather than drawn: pull the feed
// up on it and you hear whoever is in there. Off the camera it stays silent,
// which is what makes checking it cost you power.
function updateKitchen() {
  const watching = G.monitor && CAMS[G.cam].id === '5';
  Sound.fileLoop(KITCHEN_SFX.chica,  watching && inRoom('chica',  '5'));
  Sound.fileLoop(KITCHEN_SFX.freddy, watching && inRoom('freddy', '5'));
}

/* -------------------------------------------------------- Golden Freddy */

// Returns false when she has taken the room over and the rest of the night
// should stop being simulated.
function updateGolden(dt) {
  const g = G, gf = g.golden;
  gf.t += dt;

  if (gf.state === 'office') {
    // Nothing left to play for. She sits there for the length of her cue and
    // then takes you; only a missing file cuts it short.
    const live = Sound.playing(GOLDEN_SFX);
    if (live) gf.heard = true;
    if (live || (!gf.heard && gf.t < GOLDEN_OFFICE_SILENT)) return false;
    kill('golden');
    return false;
  }

  if (gf.state === 'cam') {
    // "Checking the camera" means CAM 2B specifically, and it only has to
    // happen once — after that she is waiting on the jammer, not on the clock.
    if (g.monitor && CAMS[g.cam].id === '2B') gf.seen = true;

    // The jammer only counts with the monitor down, and how long she takes to
    // give up is rerolled every visit, so looking is the only way to know.
    if (g.jamming && !g.monitor) {
      gf.jam += dt;
      if (gf.jam >= gf.need) { goldenLeaves(); return true; }
    }

    if (!gf.seen && gf.t >= GOLDEN_NOTICE) goldenEnters();
    return true;
  }

  gf.nextT -= dt;                                    // 'away' — roll for a visit
  if (gf.nextT <= 0) {
    gf.nextT = goldenGap();
    // Never on top of Bonnie: 2B has one frame, and covering Bonnie one room
    // from your left door would cost the player a warning they had earned.
    if (Math.random() * 20 < g.lv.golden && !inRoom('bonnie', '2B') && !sparkyIn('2B') && !endoIn('2B')) goldenSpawns();
  }
  return true;
}

const goldenGap = () => Math.max(18, 55 - G.lv.golden * 1.6);

function goldenSpawns() {
  const gf = G.golden;
  gf.state = 'cam'; gf.t = 0; gf.seen = false; gf.jam = 0;
  gf.need = GOLDEN_JAM_MIN + Math.random() * (GOLDEN_JAM_MAX - GOLDEN_JAM_MIN);
  Sound.whisper();          // the only tell she gives you: go and look
}

// Silently. Announcing that she had gone would let the player jam by ear and
// never raise the monitor, and looking is the point.
function goldenLeaves() {
  const gf = G.golden;
  gf.state = 'away'; gf.t = 0; gf.seen = false; gf.jam = 0;
  gf.nextT = goldenGap();
}

function goldenEnters() {
  const g = G, gf = g.golden;
  gf.state = 'office'; gf.t = 0; gf.heard = false;
  g.monitor = false;
  g.lightL = g.lightR = false;
  g.jamming = false;
  Sound.staticOff(); Sound.lightOff(); Sound.jamOff();
  Sound.play(GOLDEN_SFX);
}

/* ---- Sparky (Custom Night only) -------------------------------------------
   He has no start: on his dial he APPEARS in Backstage, then takes either hall
   — West Hall -> West Hall Corner or East Hall -> East Hall Corner — and can
   strike from either door. At a corner he stands SPARKY_CORNER_SECS, then
   walks in if that door is open; a shut door sends him back to Backstage. He
   never steps into a doorway, so the hall lights will not find him — the
   cameras are the only way to see him coming. Once he is in the office he
   stands there SPARKY_OFFICE_SECS and then takes you; nothing sends him out.

   His rooms are shared: the others walk through a room he is standing in
   unseen (his plate wins the camera) and carry on. The corners are the
   exception — he will not step into one somebody is holding, and roomTaken()
   keeps the walkers out of a corner he holds (Golden Freddy's spawn checks
   2B the same way). Returns false when the night ended on this frame. */
const sparkyIn   = room => G.sparky.room === room;
const isCorner   = room => room === '2B' || room === '4B';
const cornerHeld = room =>
  (room === '2B' && (inRoom('bonnie', '2B') || G.golden.state === 'cam' || sparkyIn('2B') || endoIn('2B'))) ||
  (room === '4B' && (inRoom('chica', '4B') || inRoom('freddy', '4B') || sparkyIn('4B')));

/* ---- Endo 01 (Custom Night only) ------------------------------------------
   He does not kill; he takes your doors. No start: on his dial he APPEARS in
   Backstage, walks West Hall -> West Hall Corner, stands ENDO_CORNER_SECS,
   and the left door decides. Shut, and he is gone from the building entirely
   — not back to Backstage; he has to appear all over again, and the Backstage
   table goes back to its default frame. Open, and he is in the office for
   good: both button panels vanish (drawPanels), the doors roll open, the
   lights die, and A/D/Q/E answer nothing for the rest of the night
   (toggleDoor / setLight) — everyone else still comes. While he is loose in
   the building Backstage shows his bare table (BACK.endoGone). Never in a
   doorway; the corner is exclusive, same as Sparky (roomTaken). */
const endoIn  = room => G.endo.room === room;
const endoOut = () => endoIn('2A') || endoIn('2B') || endoIn('office');

function updateEndo(dt) {
  const g = G, e = g.endo;

  if (e.room === 'office') {                      // the sabotage, held every frame
    g.doorL = g.doorR = false;
    g.lightL = g.lightR = false;
    return;
  }

  if (e.room === '2B') {
    e.hold += dt;
    if (e.hold >= ENDO_CORNER_SECS) {
      if (g.doorL) { e.room = null; e.t = 0; e.hold = 0; }   // out of the building
      else {
        e.room = 'office';
        if (g.doorR) Sound.doorMove();                       // the right door rolls up too
      }
    }
    return;
  }

  e.t += dt;
  const interval = Math.max(2.4, 5.0 - g.night * 0.20);      // the walkers' clock
  if (e.t < interval) return;
  e.t = 0;
  if (Math.random() * 20 >= g.lv.endo) return;

  if (!e.room)              e.room = '3';                      // he appears
  else if (e.room === '3')  e.room = '2A';
  else if (e.room === '2A') {
    if (cornerHeld('2B')) return;                              // wait, re-roll
    e.room = '2B'; e.hold = 0;
  }
  if (!g.monitor) Sound.step();
}

function updateSparky(dt) {
  const g = G, s = g.sparky, lv = g.lv.sparky;

  if (s.room === 'office') {
    s.office += dt;
    if (s.office >= SPARKY_OFFICE_SECS) { kill('sparky'); return false; }
    return true;
  }

  if (isCorner(s.room)) {
    s.hold += dt;
    if (s.hold >= SPARKY_CORNER_SECS) {
      const shut = s.room === '2B' ? g.doorL : g.doorR;
      if (shut) { s.room = '3'; s.t = 0; s.hold = 0; }      // the door sends him home
      else      { s.room = 'office'; s.office = 0; }
    }
    return true;
  }

  s.t += dt;
  const interval = Math.max(2.4, 5.0 - g.night * 0.20);    // the walkers' clock
  if (s.t < interval) return true;
  s.t = 0;
  if (Math.random() * 20 >= lv) return true;

  if (!s.room)             s.room = '3';                                 // he appears
  else if (s.room === '3') s.room = Math.random() < 0.5 ? '2A' : '4A';   // picks a side
  else {
    const corner = s.room === '2A' ? '2B' : '4B';
    if (cornerHeld(corner)) return true;                                 // wait, re-roll
    s.room = corner; s.hold = 0;
  }
  if (!g.monitor) Sound.step();               // anonymous, like everyone else's
  return true;
}

function hourLabel(h) { return h === 0 ? '12 AM' : h + ' AM'; }
// What the HUD and the cards call the night: its number, or "C" for a custom one.
function nightLabel(g) { return g.custom ? customNightLabel() : g.night; }
function cap(s) { return s[0].toUpperCase() + s.slice(1); }

/* ------------------------------------------------------------- blackout */

function goBlackout() {
  const g = G;
  if (g.blackout) return;
  g.blackout = true;
  g.blackT = 0;
  g.blackStep = 0; g.blackStepT = 0;
  g.boxDone = false; g.boxHeard = false;
  g.doorL = g.doorR = false;
  g.lightL = g.lightR = false;
  g.monitor = false;
  g.jamming = false;
  Sound.staticOff(); Sound.lightOff(); Sound.jamOff(); Sound.fanOff();
  updateKitchen();          // monitor just went down, so the Kitchen goes quiet
  // The lights can die while Golden Freddy is mid-visit. The outage wins, and
  // her cue must not keep playing underneath the power-out one.
  Sound.stopFiles();
  Sound.play(POWEROUT_SFX);
}

// Three beats, none of them random: fifteen seconds of a dead, empty office,
// then Freddy in the left doorway for exactly as long as the music box runs,
// then two seconds of nothing at all before he takes you.
function updateBlackout(dt) {
  const g = G;
  g.blackT += dt;
  g.blackStepT += dt;
  // The clock and the 6 AM rescue are update()'s job and it runs them before it
  // ever gets here — advancing them again ran the night at double speed for the
  // whole outage, which at 79 seconds long is worth more than three in-game hours.

  if (g.blackStep === 0) {
    if (g.blackStepT < BLACK_DARK_SECS) return;
    g.blackStep = 1; g.blackStepT = 0;
    Sound.play(MUSICBOX_SFX, () => { g.boxDone = true; });
  } else if (g.blackStep === 1) {
    // He holds for exactly as long as the music box runs. Do NOT time this
    // against the file's reported length — an ogg answers with an estimate off
    // its nominal bitrate until it has actually been played through, and this
    // one under-reports by 23 seconds. 'ended' is the signal; the silent hold
    // below only covers a file that never played at all.
    if (Sound.playing(MUSICBOX_SFX)) { g.boxHeard = true; return; }
    if (!g.boxDone && !g.boxHeard && g.blackStepT < MUSICBOX_SILENT) return;
    g.blackStep = 2; g.blackStepT = 0;
  } else if (g.blackStepT >= BLACK_GAP_SECS) {
    kill('powerout');          // his own lunge, not the one he uses at the door
  }
}

/* -------------------------------------------------------- end of a night */

function kill(who) {
  const g = G;
  if (g.ending) return;
  s2ShowMask(false);
  g.ending = 'dead';
  g.endT = 0;
  g.killer = who;
  g.scareSkip = false;
  Sound.allOff();
  Sound.stopFiles();            // cut the music box before the scream lands
  const s = scareFor(who);
  // An anime-theme scare that ships as an mp4 (see anime.js) IS the whole
  // scare: the clip's soundtrack replaces the scream, the plate stays down.
  // A scare entry can also carry its own clip (`vid`, e.g. Sparky's) that
  // plays on every skin; an anime twin still wins when the theme is on.
  const vid = animeScareVideo(s.img) || s.vid || null;
  g.scareVid = !!vid;
  if (vid) {
    animeScarePlay(vid);
    return;
  }
  Sound.scream(s.sfx);
  const el = $('#scare');
  // An animated .webp carries ONE animation clock per image resource, and
  // showing the element again does not rewind it — the second death would open
  // partway through the lunge, and for Freddy and Foxy that can mean opening on
  // the empty office the animation starts from. A fresh query string makes it a
  // new resource, and a new resource always begins on frame 0. Chrome drops the
  // query when resolving a file:// path, so this still loads on a double-click.
  el.style.backgroundImage = "url('" + s.img + "?" + (++scareSeq) + "')";
  el.className = s.bright ? 'on bright' : 'on';
}

function winNight() {
  const g = G;
  if (g.ending) return;
  g.ending = 'win';
  g.endT = 0;
  g.hour = 6;
  g.doorL = g.doorR = false;
  g.monitor = false; g.jamming = false;
  Sound.allOff();
  Sound.stopFiles();            // 6 AM can land mid power-out
  if (!g.custom) markBeaten(g.seasonId, g.night);   // Night C never unlocks anything
  // The card carries no controls: it holds for the cue and then hands the player
  // back to the night list, with the night they just earned already unlocked.
  currentSeason = g.seasonId;
  Sound.play(sixamSfx());
  $('#ov-sixam').classList.add('active');
}

// How long the GAME OVER card holds before the options appear on their own.
const GAMEOVER_SECS = 15;
let gameoverTimer = null;

// The card carries no controls, so the only two ways past it are the timer and
// the SPACE key — both land here.
function showDeathOptions() {
  clearTimeout(gameoverTimer);
  gameoverTimer = null;
  $('#ov-gameover').classList.remove('active');
  $('#ov-dead').classList.add('active');
}

// Retrying or quitting while the card is still up has to kill the pending timer,
// or it fires later and throws the options screen over whatever you moved on to.
function clearGameOver() {
  clearTimeout(gameoverTimer);
  gameoverTimer = null;
  $('#ov-gameover').classList.remove('active');
}

// Most scares are a beat and a quarter. A hold:'audio' one stays up for as long
// as its scream actually runs — 'ended' decides, never the reported length —
// with a floor so a missing file cannot blink it away, a ceiling so a stuck one
// cannot trap you, and SPACE to cut it short whenever you have had enough.
const SCARE_FLOOR = 0.6, SCARE_CEIL = 25;

// Each game brings its own cast, so never index SCARE directly — Game 2's
// killers (Mangle, the withereds, the Puppet) are not in Game 1's table, and an
// undefined lookup here throws mid-death.
const scareFor = who => (GM().scare || SCARE)[who] || SCARE.freddy;

// A game may bring its own 6 AM cue, and the card holds for exactly as long as
// that cue runs — so this is the one place the length of the survival screen is
// decided. Resolved through the module the way the scare table is: a new game
// adds one `sixam` field and nothing here changes.
const sixamSfx = () => (GM().sixam || SIXAM_SFX);

function scareDone(g) {
  if (g.scareSkip) return true;
  // A video scare runs for exactly one play-through — 'ended' decides, with
  // the same ceiling every long scare gets so a stalled clip cannot trap you.
  if (g.scareVid) return g.endT > SCARE_CEIL || animeScareOver();
  const s = scareFor(g.killer);
  /* A NUMBER is a flat hold in seconds, for a scare that wants longer than the
     house beat but must not be at the mercy of how long its sound happens to be.
     hold:'audio' below asks the file to decide; this asks nothing and just holds.
     Game 4's Nightmare is the first to use it — three seconds of him, whatever is
     playing underneath. Anything without a `hold` is unaffected. */
  if (typeof s.hold === 'number') return g.endT > s.hold;
  if (s.hold !== 'audio') return g.endT > SCARE_SECS;
  if (g.endT > SCARE_CEIL) return true;
  return g.endT > SCARE_FLOOR && !Sound.playing(s.sfx);
}

function updateEnding(dt) {
  const g = G;
  g.endT += dt;
  if (g.ending === 'dead' && scareDone(g)) {
    running = false;
    const s = scareFor(g.killer);
    // The scream is deliberately NOT cut here by default: it carries on
    // underneath the GAME OVER card and finishes there. Restarting or quitting
    // stops it.
    //
    // `cut: true` on a scare entry opts out of that, and the two lines go down
    // together — the sound ends on the frame the plate does. It is for a scare
    // whose audio is a TEXTURE rather than a scream: a scream trailing off over
    // the card reads as the last of the animatronic, but a loopable drone doing
    // the same just sounds like the card itself is broken. Nightmarionne's
    // distortion is the first of these; see S4_SCARE.
    $('#scare').className = '';
    animeScareStop();           // a video scare goes down with its own audio
    if (s.cut) Sound.fileStop(s.sfx);
    // Filled in now so the options screen is ready the instant the card clears.
    $('#deadNote').innerHTML =
      '<b>' + s.who + '</b> got you<br>Night ' + nightLabel(g) + ' &nbsp;&#8226;&nbsp; ' +
      hourLabel(Math.min(g.hour, 5)) + (g.blackout ? '<br>The power ran out' : '');
    $('#ov-gameover').classList.add('active');
    clearTimeout(gameoverTimer);
    gameoverTimer = setTimeout(showDeathOptions, GAMEOVER_SECS * 1000);
  }
  // Same rule as a hold:'audio' scare — the cue decides, never a guessed length,
  // with a floor so a missing file cannot blink the card away and a ceiling so a
  // stuck one cannot strand the player on it.
  if (g.ending === 'win' &&
      (g.endT > SIXAM_CEIL || (g.endT > 0.6 && !Sound.playing(sixamSfx())))) {
    running = false;
    quitToMenu('nights');       // clears the card and rebuilds the unlocked list
  }
}

/* ================================================================ render */

function render() {
  const g = G;
  ctx.save();
  ctx.clearRect(0, 0, W, H);

  if (g.shake > 0) {
    const s = g.shake * 16;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }

  if (g.blackout)                       drawBlackout();
  else if (g.golden.state === 'office') drawGoldenOffice();
  else if (g.monitor)                   drawMonitor();
  else                                  drawOffice();

  ctx.restore();

  drawHUD();

  if (g.flash > 0) {
    ctx.fillStyle = 'rgba(255,40,40,' + (g.flash * 0.30) + ')';
    ctx.fillRect(0, 0, W, H);
  }

  vign();
}

function grain(alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  const t = TILES[(Math.random() * TILES.length) | 0];
  for (let x = 0; x < W; x += 256)
    for (let y = 0; y < H; y += 256)
      ctx.drawImage(t, x - ((Math.random() * 40) | 0), y - ((Math.random() * 40) | 0));
  ctx.restore();
}

function vign() {
  // The photographic office and camera art is already vignetted; this only adds
  // a light edge falloff on top, otherwise the room turns to mud.
  const gr = ctx.createRadialGradient(W / 2, H / 2, H * 0.62, W / 2, H / 2, H * 1.15);
  gr.addColorStop(0, 'rgba(0,0,0,0)');
  gr.addColorStop(1, 'rgba(0,0,0,.38)');
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, W, H);
}

function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/* ------------------------------------------------------------- the office */

// Layout constants, shared by the renderer and the click hit-testing.
const OFF = {
  tab: { x: 430, y: 522, w: 420, h: 44 },
  jam: { x: 856, y: 470, w: 220, h: 80 }   // fits between the monitor tab and the closed right door
};

// The DOOR lamp is the top of each wall panel, the LIGHT lamp the bottom.
function panelHit(side, part) {
  const p = PANEL[side];
  const dh = Math.round(p.h * DOOR_SPLIT);
  return part === 'door' ? { x: p.x, y: p.y,      w: p.w, h: dh }
                         : { x: p.x, y: p.y + dh, w: p.w, h: p.h - dh };
}

const ready = im => !!im && im.complete && im.naturalWidth > 0;

// The room photo. Sparky standing in the office beats everything — the hall
// lights still cost power, they just no longer change the picture. Otherwise
// whichever hall light is on, and who is standing in it.
function officeImage() {
  const g = G;
  if (sparkyIn('office')) return OFFICE.sparky;
  if (endoIn('office'))   return OFFICE.endo;
  if (g.lightL) return whoAtDoor('L') === 'bonnie' ? OFFICE.bonnie : OFFICE.lightL;
  if (g.lightR) return whoAtDoor('R') === 'chica'  ? OFFICE.chica  : OFFICE.lightR;
  return OFFICE.idle;
}

function drawOffice() {
  const g = G;
  const base = officeImage();

  if (ready(base)) ctx.drawImage(base, 0, 0, W, H);
  else { ctx.fillStyle = '#050406'; ctx.fillRect(0, 0, W, H); }

  // Freddy used to get a drawn stand-in in the lit right doorway. He no longer
  // appears there at all — the light showing an empty hall while he waits in the
  // corner is the mechanic, not an oversight.

  drawDoorSprite('L');
  drawDoorSprite('R');
  drawPanels();
  drawJammerPad();
  drawMonitorTab();

  grain(0.018);
}

function drawDoorSprite(side) {
  const g = G;
  const d = DOOR_SHEET[side];
  const a = side === 'L' ? g.doorLA : g.doorRA;
  if (a <= 0 || !ready(d.img)) return;   // fully open — the room art already has it
  const f = Math.max(0, Math.min(DOOR_FRAMES - 1, Math.round(a)));
  ctx.drawImage(d.img, f * d.fw, 0, d.fw, d.img.naturalHeight, d.x, 0, d.fw, H);
}

function drawPanels() {
  const g = G;
  if (endoIn('office')) return;        // Endo 01 has the panels — see updateEndo()
  for (const s of ['L', 'R']) {
    const door = s === 'L' ? g.doorL  : g.doorR;
    const lite = s === 'L' ? g.lightL : g.lightR;
    const im = BTNS[s + (door && lite ? 'both' : door ? 'door' : lite ? 'light' : 'off')];
    const p = PANEL[s];
    if (ready(im)) ctx.drawImage(im, p.x, p.y, p.w, p.h);
  }
}

function poster(x, y, w, h, col) {
  ctx.fillStyle = col; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = 'rgba(255,255,255,.05)';
  for (let i = 0; i < 4; i++) ctx.fillRect(x + 12, y + 22 + i * 26, w - 24, 8);
}

// Anyone standing in the corner room adjacent to that door, or Foxy sprinting.
// Freddy is deliberately absent: he holds the East Hall Corner rather than
// stepping into the doorway, so the right-hand light reads empty even when he is
// seconds from taking you. CAM 4B is the only place he shows.
function whoAtDoor(side) {
  const g = G;
  if (side === 'L' && g.foxy.rushing) return 'foxy';
  for (const name of ['bonnie', 'chica']) {
    if (SIDE[name] !== side) continue;
    const w = g.walk[name];
    if (w.i >= ROUTES[name].length - 1) return name;
  }
  return null;
}

function drawJammerPad() {
  const g = G;
  const b = OFF.jam;
  const live = g.lv.golden > 0;

  ctx.save();
  if (g.jamming) { ctx.shadowColor = 'rgba(255,40,40,.9)'; ctx.shadowBlur = 30; }
  ctx.fillStyle = g.jamming ? '#3a060b' : '#0a0709';
  rr(b.x, b.y, b.w, b.h, 8); ctx.fill();
  ctx.restore();

  ctx.strokeStyle = live ? (g.jamming ? '#ff3232' : '#8d0f18') : '#2b1418';
  ctx.lineWidth = 3;
  rr(b.x, b.y, b.w, b.h, 8); ctx.stroke();

  ctx.font = 'bold 16px Impact, sans-serif';
  ctx.fillStyle = live ? (g.jamming ? '#ffdada' : '#a2666c') : '#4b3034';
  ctx.fillText('RADIO JAMMER', b.x + 14, b.y + 26);

  ctx.font = '11px Consolas, monospace';
  ctx.fillStyle = live ? '#8a5a60' : '#3d282c';
  ctx.fillText(live ? '[ J ] HOLD  —  HIGH DRAIN' : 'OFFLINE THIS NIGHT', b.x + 14, b.y + 46);

  // The pad reports the jammer and nothing else. It deliberately does NOT say
  // whether she is still out there — that answer only lives on CAM 2B.
  const bw = b.w - 28, bx = b.x + 14, by = b.y + 58;
  ctx.fillStyle = '#160a0c'; ctx.fillRect(bx, by, bw, 14);
  if (g.jamming) {
    const sweep = (g.clock * 1.7) % 1;
    ctx.fillStyle = '#ff7a20';
    ctx.fillRect(bx + (bw - 46) * sweep, by, 46, 14);
  }
  ctx.strokeStyle = '#43181e'; ctx.lineWidth = 2;
  ctx.strokeRect(bx, by, bw, 14);
}

function drawMonitorTab() {
  const b = OFF.tab;
  ctx.fillStyle = 'rgba(10,8,10,.92)';
  rr(b.x, b.y, b.w, b.h, 6); ctx.fill();
  ctx.strokeStyle = '#7d0a14'; ctx.lineWidth = 3;
  rr(b.x, b.y, b.w, b.h, 6); ctx.stroke();
  ctx.fillStyle = '#c1444c';
  ctx.font = 'bold 20px Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('▲  MONITOR  ▲', b.x + b.w / 2, b.y + 32);
  ctx.textAlign = 'left';
}

// Golden Freddy is in the room. One photo, no controls, no HUD — the office
// stops being a place you can do anything about.
function drawGoldenOffice() {
  if (ready(OFFICE.golden)) ctx.drawImage(OFFICE.golden, 0, 0, W, H);
  else { ctx.fillStyle = '#050406'; ctx.fillRect(0, 0, W, H); }
  grain(0.03);
}

/* ------------------------------------------------------------- blackout */

function drawBlackout() {
  const g = G;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  if (g.blackStep >= 2) return;                    // the two dead seconds

  const im = g.blackStep === 0 ? BLACKOUT.dark : BLACKOUT.freddy;
  if (ready(im)) { ctx.drawImage(im, 0, 0, W, H); grain(0.03); return; }

  // Art missing: fall back to the drawn eyes so the beat still reads.
  const t = g.blackStepT;
  if (g.blackStep === 1 && Math.sin(t * 3.1) > -0.35) {
    const cx = 170, cy = 520;
    ctx.save();
    ctx.globalAlpha = 0.55 + 0.45 * Math.sin(t * 6);
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#fff'; ctx.shadowBlur = 26;
    ctx.beginPath(); ctx.arc(cx - 26, cy - 240, 7, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + 26, cy - 240, 7, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = 0.10;
    drawChar('freddy', cx, cy, 0.80, false);
    ctx.restore();
  }
  grain(0.10);
}

/* -------------------------------------------------------------- monitor */

const MAP  = { x: 944, y: 294, w: 320, h: 264 };
const FEED = { x: 0, y: 0, w: W, h: H };

function drawMonitor() {
  const g = G;
  const cam = CAMS[g.cam];

  ctx.fillStyle = '#050406'; ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.beginPath(); rr(FEED.x, FEED.y, FEED.w, FEED.h, 10); ctx.clip();

  if (cam.id === '5') drawKitchen();
  else if (!drawRoom(cam.id)) drawOccupants(cam.id);

  // feed grain, heavier right after a switch
  grain(g.camSwapT > 0 ? 0.55 : 0.14);
  if (g.camSwapT > 0) {
    ctx.fillStyle = 'rgba(0,0,0,' + Math.min(0.75, g.camSwapT * 3) + ')';
    ctx.fillRect(FEED.x, FEED.y, FEED.w, FEED.h);
  }
  // rolling scan bar
  const yb = ((g.clock * 130) % (FEED.h + 220)) - 110;
  const gr = ctx.createLinearGradient(0, FEED.y + yb - 50, 0, FEED.y + yb + 50);
  gr.addColorStop(0, 'rgba(255,255,255,0)');
  gr.addColorStop(0.5, 'rgba(255,255,255,.055)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gr; ctx.fillRect(FEED.x, FEED.y + yb - 50, FEED.w, 100);
  ctx.restore();

  ctx.strokeStyle = '#5d0a12'; ctx.lineWidth = 3;
  rr(FEED.x, FEED.y, FEED.w, FEED.h, 10); ctx.stroke();

  // label
  ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(FEED.x + 18, FEED.y + 18, 320, 62);
  ctx.fillStyle = '#ff3a3a';
  ctx.font = 'bold 34px Impact, sans-serif';
  ctx.fillText('CAM ' + cam.id, FEED.x + 32, FEED.y + 56);
  ctx.fillStyle = '#b9a4a4';
  ctx.font = '15px Consolas, monospace';
  ctx.fillText(cam.name.toUpperCase(), FEED.x + 152, FEED.y + 55);

  // recording dot — kept beside the cam label, clear of the clock plate that
  // owns the top-right corner
  const rx = FEED.x + 366, ry = FEED.y + 52;
  if (Math.sin(g.clock * 4) > 0) {
    ctx.fillStyle = '#ff2020';
    ctx.beginPath(); ctx.arc(rx, ry - 5, 9, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#8a7274'; ctx.font = '14px Consolas, monospace';
  ctx.fillText('REC', rx + 16, ry);

  drawMap();
  drawMonitorTab();
}

function drawMap() {
  const g = G;
  ctx.fillStyle = 'rgba(6,5,7,.88)';
  rr(MAP.x, MAP.y, MAP.w, MAP.h, 8); ctx.fill();
  ctx.strokeStyle = '#6d0c15'; ctx.lineWidth = 3;
  rr(MAP.x, MAP.y, MAP.w, MAP.h, 8); ctx.stroke();

  ctx.fillStyle = '#a2666c'; ctx.font = '12px Consolas, monospace';
  ctx.fillText('CAMERA MAP', MAP.x + 14, MAP.y + 22);

  CAMS.forEach((c, i) => {
    const r = camBtnRect(i);
    const on = i === g.cam;
    ctx.fillStyle = on ? '#3d070d' : '#0b0809';
    rr(r.x, r.y, r.w, r.h, 5); ctx.fill();
    ctx.strokeStyle = on ? '#ff2c2c' : '#66131b';
    ctx.lineWidth = 2;
    rr(r.x, r.y, r.w, r.h, 5); ctx.stroke();
    ctx.fillStyle = on ? '#fff' : '#a2666c';
    ctx.font = 'bold 17px Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(c.id, r.x + r.w / 2, r.y + 24);
    ctx.textAlign = 'left';
  });

  // The jammer cannot be worked from up here, and saying so is the whole hint
  // the player gets about how Golden Freddy is answered.
  if (g.lv.golden > 0) {
    const bx = MAP.x + 14, by = MAP.y + MAP.h - 18;
    ctx.font = '11px Consolas, monospace';
    ctx.fillStyle = g.jamming ? '#ff7a20' : '#6d474c';
    ctx.fillText(g.jamming ? 'JAMMER RUNNING — MONITOR DOWN TO WORK IT'
                           : 'JAMMER: MONITOR DOWN, HOLD [ J ]', bx, by);
  }
}

function camBtnRect(i) {
  const cols = 3, cw = 92, ch = 32, gap = 9;
  const c = i % cols, r = (i / cols) | 0;
  return { x: MAP.x + 16 + c * (cw + gap), y: MAP.y + 34 + r * (ch + gap), w: cw, h: ch };
}

/* ------------------------------------------------------- camera contents */

function feedBase(top, bottom) {
  const gr = ctx.createLinearGradient(0, FEED.y, 0, FEED.y + FEED.h);
  gr.addColorStop(0, top); gr.addColorStop(1, bottom);
  ctx.fillStyle = gr;
  ctx.fillRect(FEED.x, FEED.y, FEED.w, FEED.h);
}

// Fit an image inside a box without cropping. These stage shots are wider than
// the feed, and cover-cropping would slice Bonnie and Freddy off the edges.
function drawFit(img, x, y, w, h) {
  if (!img || !img.complete || !img.naturalWidth) return false;
  const s = Math.min(w / img.naturalWidth, h / img.naturalHeight);
  const dw = img.naturalWidth * s, dh = img.naturalHeight * s;
  ctx.fillStyle = '#000';
  ctx.fillRect(x, y, w, h);
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  return true;
}

const inRoom  = (name, id) => ROUTES[name][G.walk[name].i] === id;
const onStage = name => inRoom(name, '1A');

// True when `name` may not step into `room` because the other of the
// Freddy/Chica pair is standing in it. Bonnie is never blocked and never blocks:
// the only room he shares with them is the Dining Area, which is shareable.
function roomTaken(name, room) {
  if (!room || SHAREABLE.includes(room)) return false;
  if (isCorner(room) && (sparkyIn(room) || endoIn(room))) return true;   // a custom-night visitor holds a corner against everyone
  const other = name === 'freddy' ? 'chica' : name === 'chica' ? 'freddy' : null;
  return !!other && inRoom(other, room);
}

function stageImage() {
  const b = onStage('bonnie'), c = onStage('chica'), f = onStage('freddy');
  if (f) {
    if (b && c) return STAGE.all;
    if (c)      return STAGE.noBonnie;
    if (b)      return STAGE.noChica;
    return STAGE.freddyOnly;
  }
  // Freddy gone, Bonnie and Chica still up there.
  if (b && c) return STAGE.noFreddy;
  // Freddy gone and exactly one of them left: there is no Bonnie-alone or
  // Chica-alone plate yet. Empty is the stand-in — a stage that looks cleared
  // makes the player expect them in the halls, which is the wrong guess that
  // costs the least. Add the two plates to STAGE_IMGS and branch here.
  return STAGE.empty;
}

function dineImage() {
  const b = inRoom('bonnie', '1B'), c = inRoom('chica', '1B'), f = inRoom('freddy', '1B');
  if (b && c && f)   return DINE.all;
  if (b && c)        return DINE.bonnieChica;
  if (f && !b && !c) return DINE.freddy;
  // Freddy's gate stops him ENTERING beside just one of them, but the other two
  // can still walk in on him afterwards. There is no art for Bonnie+Freddy or
  // Chica+Freddy, so those fall back to whoever is actually lit — Freddy sits
  // deep in shadow in his own frame anyway.
  if (b) return DINE.bonnie;
  if (c) return DINE.chica;
  return DINE.empty;
}

// Sparky's plate wins every room he is in: the others walk through unseen.
function backstageImage() {
  if (sparkyIn('3'))         return BACK.sparky;
  if (endoIn('3'))           return BACK.endo;
  if (inRoom('bonnie', '3')) return BACK.bonnie;
  if (endoOut())             return BACK.endoGone;   // Endo 01 is loose: the table is bare
  return BACK.empty;
}

function westHallImage() {
  const g = G;
  // Second half of Foxy's run: he is in the hall and nothing else matters.
  if (g.foxy.rushing && g.foxy.rushT <= FOXY_SPRINT_AT) return WEST.foxy;
  if (sparkyIn('2A'))         return WEST.sparky;
  if (endoIn('2A'))           return WEST.endo;
  if (inRoom('bonnie', '2A')) return WEST.bonnie;
  return WEST.empty;
}

// CAM 4A. roomTaken() guarantees at most one of them is ever standing here, so
// these three frames are exhaustive — no "both of them" case to draw.
function eastHallImage() {
  if (sparkyIn('4A'))         return EAST.sparky;
  if (inRoom('chica',  '4A')) return EAST.chica;
  if (inRoom('freddy', '4A')) return EAST.freddy;
  return EAST.empty;
}

function wCornerImage() {
  if (G.golden.state === 'cam') return WCORNER.golden;
  if (sparkyIn('2B'))           return WCORNER.sparky;
  if (endoIn('2B'))             return WCORNER.endo;
  if (inRoom('bonnie', '2B'))   return WCORNER.bonnie;
  return WCORNER.empty;
}

function eCornerImage() {
  if (sparkyIn('4B'))         return ECORNER.sparky;
  if (inRoom('chica',  '4B')) return ECORNER.chica;
  if (inRoom('freddy', '4B')) return ECORNER.freddy;
  return ECORNER.empty;
}

function coveImage() {
  const f = G.foxy;
  if (f.rushing || f.stage >= 3) return COVE.gone;
  if (f.stage === 2) return COVE.phase2;
  if (f.stage === 1) return COVE.phase1;
  return COVE.closed;
}

// Returns true when it drew a photographic room, meaning the caller should not
// paint drawn silhouettes over the top of it.
function drawRoom(id) {
  const cx = FEED.x + FEED.w / 2, base = FEED.y + FEED.h;

  if (id === '1A') {                                  // Show Stage
    if (drawFit(stageImage(), FEED.x, FEED.y, FEED.w, FEED.h)) return true;
    // until the images decode, fall back to the drawn stage
    feedBase('#241a1c', '#0b0809');
    ctx.fillStyle = '#3d1220';                        // curtain backdrop
    ctx.fillRect(cx - 400, FEED.y + 60, 800, 300);
    ctx.fillStyle = 'rgba(0,0,0,.30)';
    for (let x = cx - 400; x < cx + 400; x += 34) ctx.fillRect(x, FEED.y + 60, 12, 300);
    ctx.fillStyle = '#2b2126';                        // stage
    ctx.fillRect(cx - 440, base - 190, 880, 60);
    ctx.fillStyle = '#191317';
    ctx.fillRect(cx - 440, base - 132, 880, 132);
    ctx.fillStyle = '#7a5a22'; ctx.font = 'bold 26px Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('★  LET’S EAT  ★', cx, FEED.y + 108);
    ctx.textAlign = 'left';

  } else if (id === '1B') {                           // Dining Area
    if (drawFit(dineImage(), FEED.x, FEED.y, FEED.w, FEED.h)) return true;
    feedBase('#1d1a1c', '#090809');
    ctx.fillStyle = '#241d21';                        // floor
    ctx.fillRect(FEED.x, base - 300, FEED.w, 300);
    ctx.strokeStyle = 'rgba(255,255,255,.035)'; ctx.lineWidth = 2;
    for (let x = FEED.x; x < FEED.x + FEED.w; x += 70) {
      ctx.beginPath(); ctx.moveTo(x, base - 300); ctx.lineTo(x - 120, base); ctx.stroke();
    }
    for (let i = 0; i < 5; i++) {                     // tables
      const tx = FEED.x + 150 + i * 230, ty = base - 210 + (i % 2) * 70, s = 1 + (i % 2) * 0.28;
      ctx.fillStyle = '#2f262b';
      ctx.beginPath(); ctx.ellipse(tx, ty, 74 * s, 22 * s, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1a1418'; ctx.fillRect(tx - 5, ty, 10, 40 * s);
      ctx.fillStyle = '#5a1e2a';                      // party hats
      ctx.beginPath();
      ctx.moveTo(tx - 26 * s, ty - 6 * s);
      ctx.lineTo(tx - 16 * s, ty - 38 * s);
      ctx.lineTo(tx - 6 * s, ty - 6 * s);
      ctx.closePath(); ctx.fill();
    }

  } else if (id === '1C') {                           // Pirate Cove
    if (drawFit(coveImage(), FEED.x, FEED.y, FEED.w, FEED.h)) return true;
    feedBase('#1c1420', '#08060a');
    const f = G.foxy;
    ctx.fillStyle = '#3a1030';                        // curtains
    ctx.fillRect(cx - 340, FEED.y + 50, 680, 470);
    ctx.fillStyle = 'rgba(255,220,120,.10)';
    for (let i = 0; i < 16; i++) {
      const sx = cx - 320 + (i * 79) % 640, sy = FEED.y + 90 + ((i * 137) % 380);
      star(sx, sy, 9);
    }
    // the gap opens as Foxy comes out
    const gap = [0, 70, 150, 250, 330][Math.min(f.stage, 4)];
    if (gap > 0) {
      ctx.fillStyle = '#0a0508';
      ctx.fillRect(cx - gap / 2, FEED.y + 50, gap, 470);
      if (f.stage >= 1 && !f.rushing) {
        drawChar('foxy', cx, base - 30, 0.72 + f.stage * 0.10, false);
      }
    }
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.fillRect(cx - 340, FEED.y + 50, 680, 470);
    ctx.fillStyle = '#c9b06a'; ctx.font = 'bold 24px Impact, sans-serif';
    ctx.textAlign = 'center';
    if (f.stage === 0) ctx.fillText('SORRY!  OUT OF ORDER', cx, base - 40);
    else if (f.rushing) { ctx.fillStyle = '#ff2020'; ctx.fillText('EMPTY', cx, base - 40); }
    ctx.textAlign = 'left';

  } else if (id === '2A') {                           // West Hall
    if (drawFit(westHallImage(), FEED.x, FEED.y, FEED.w, FEED.h)) return true;
    feedBase('#1e1a1a', '#080707');
    hallway(cx, -1);

  } else if (id === '4A') {                           // East Hall
    if (drawFit(eastHallImage(), FEED.x, FEED.y, FEED.w, FEED.h)) return true;
    feedBase('#1e1a1a', '#080707');
    hallway(cx, 1);

  } else if (id === '2B' || id === '4B') {            // hall corners
    if (id === '2B' && drawFit(wCornerImage(), FEED.x, FEED.y, FEED.w, FEED.h)) return true;
    if (id === '4B' && drawFit(eCornerImage(), FEED.x, FEED.y, FEED.w, FEED.h)) return true;
    feedBase('#1a1618', '#070607');
    ctx.fillStyle = '#221c1f';
    ctx.fillRect(FEED.x + 120, FEED.y + 60, FEED.w - 240, FEED.h - 120);
    ctx.fillStyle = '#0b090a';                        // the office door
    ctx.fillRect(cx + 190, FEED.y + 120, 200, 420);
    ctx.strokeStyle = '#332a2e'; ctx.lineWidth = 8;
    ctx.strokeRect(cx + 190, FEED.y + 120, 200, 420);
    poster(FEED.x + 190, FEED.y + 150, 110, 140, '#33191c');

  } else if (id === '3') {                            // Backstage
    if (drawFit(backstageImage(), FEED.x, FEED.y, FEED.w, FEED.h)) return true;
    feedBase('#1a1618', '#070607');
    ctx.fillStyle = '#241c20';
    ctx.fillRect(FEED.x + 60, base - 260, FEED.w - 120, 60);       // table
    ctx.fillStyle = '#171216';
    ctx.fillRect(FEED.x + 60, base - 200, FEED.w - 120, 200);
    for (let i = 0; i < 4; i++) {                                   // spare heads
      const hx = FEED.x + 220 + i * 220;
      ctx.fillStyle = '#2e2428';
      ctx.beginPath(); ctx.arc(hx, base - 300, 46, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(hx - 34, base - 344, 18, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(hx + 34, base - 344, 18, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#0a0708';
      ctx.beginPath(); ctx.arc(hx - 16, base - 310, 8, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(hx + 16, base - 310, 8, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#1e181b';
    ctx.fillRect(FEED.x + 40, FEED.y + 60, 90, 300);
  }
}

function hallway(cx, dir) {
  const base = FEED.y + FEED.h;
  ctx.fillStyle = '#241d20';
  ctx.beginPath();
  ctx.moveTo(FEED.x, base);
  ctx.lineTo(FEED.x + FEED.w, base);
  ctx.lineTo(cx + 150, FEED.y + 300);
  ctx.lineTo(cx - 150, FEED.y + 300);
  ctx.closePath(); ctx.fill();

  ctx.fillStyle = '#2a2226';
  ctx.fillRect(cx - 150, FEED.y + 120, 300, 190);
  ctx.fillStyle = '#0d0a0c';
  ctx.fillRect(cx - 70, FEED.y + 150, 140, 160);

  ctx.strokeStyle = 'rgba(255,255,255,.05)'; ctx.lineWidth = 3;
  for (let i = 1; i <= 5; i++) {
    const t = i / 6;
    const y = FEED.y + 300 + (base - FEED.y - 300) * t;
    const half = 150 + (FEED.w / 2 - 150) * t;
    ctx.beginPath(); ctx.moveTo(cx - half, y); ctx.lineTo(cx + half, y); ctx.stroke();
  }
  // ceiling lights
  for (let i = 0; i < 3; i++) {
    const t = 0.18 + i * 0.26;
    const y = FEED.y + 60 + t * 120, w = 120 - i * 26;
    ctx.fillStyle = 'rgba(255,240,200,' + (0.10 - i * 0.02) + ')';
    ctx.fillRect(cx - w / 2, y, w, 10);
  }
  poster(cx + dir * 300, FEED.y + 250, 100, 130, '#331a1e');
}

function drawKitchen() {
  ctx.fillStyle = '#050505'; ctx.fillRect(FEED.x, FEED.y, FEED.w, FEED.h);
  grain(0.85);
  ctx.fillStyle = 'rgba(0,0,0,.55)';
  ctx.fillRect(FEED.x, FEED.y + FEED.h / 2 - 70, FEED.w, 140);
  ctx.fillStyle = '#ff3030';
  ctx.font = 'bold 56px Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CAMERA DISABLED', FEED.x + FEED.w / 2, FEED.y + FEED.h / 2);
  ctx.fillStyle = '#a2666c';
  ctx.font = '17px Consolas, monospace';
  ctx.fillText('AUDIO ONLY', FEED.x + FEED.w / 2, FEED.y + FEED.h / 2 + 38);
  ctx.textAlign = 'left';
  // The clattering used to be synthesised here; updateKitchen() now runs the
  // real recordings instead, so this draw is picture-only.
}

function star(x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const rad = i % 2 ? r * 0.45 : r;
    ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rad, y + Math.sin(a) * rad);
  }
  ctx.closePath(); ctx.fill();
}

function drawOccupants(id) {
  const g = G;
  const base = FEED.y + FEED.h;
  const here = [];
  for (const name of ['bonnie', 'chica', 'freddy']) {
    if (g.lv[name] <= 0 && g.walk[name].i === 0 && id !== '1A') continue;
    if (ROUTES[name][g.walk[name].i] === id) here.push(name);
  }
  // Foxy is only ever drawn inside Pirate Cove, handled in drawRoom
  here.forEach((name, k) => {
    const spread = here.length > 1 ? (k - (here.length - 1) / 2) * 260 : 0;
    drawChar(name, FEED.x + FEED.w / 2 + spread, base - 40, 0.9, false);
  });
}

/* ------------------------------------------------------------ characters */

// Silhouettes, drawn from the feet up. `lit` gives the doorway version a
// harder rim light so it reads as "right there".
function drawChar(name, x, footY, scale, lit) {
  ctx.save();
  ctx.translate(x, footY);
  ctx.scale(scale, scale);

  const body = lit ? '#151013' : '#0e0b0d';
  const rim  = lit ? 'rgba(255,190,190,.30)' : 'rgba(255,160,160,.13)';
  const eye  = name === 'golden' ? '#ffffff' : '#ff2626';

  const P = {
    bonnie: { headR: 92,  hy: -300, bw: 200 },
    chica:  { headR: 88,  hy: -290, bw: 196 },
    freddy: { headR: 96,  hy: -300, bw: 214 },
    foxy:   { headR: 82,  hy: -286, bw: 184 },
    golden: { headR: 96,  hy: -300, bw: 214 }
  }[name] || { headR: 92, hy: -300, bw: 200 };

  // torso
  ctx.fillStyle = name === 'golden' ? '#231d0d' : body;
  ctx.beginPath();
  ctx.moveTo(-P.bw / 2, 0);
  ctx.lineTo(-P.bw / 2 + 18, P.hy + P.headR * 0.75);
  ctx.lineTo( P.bw / 2 - 18, P.hy + P.headR * 0.75);
  ctx.lineTo( P.bw / 2, 0);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = rim; ctx.lineWidth = 3; ctx.stroke();

  // arms
  ctx.fillStyle = name === 'golden' ? '#231d0d' : body;
  ctx.beginPath(); ctx.ellipse(-P.bw / 2 - 6, P.hy + 200, 24, 92, 0.10, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse( P.bw / 2 + 6, P.hy + 200, 24, 92, -0.10, 0, Math.PI * 2); ctx.fill();

  // head + species bits
  ctx.fillStyle = name === 'golden' ? '#2b2410' : body;

  if (name === 'bonnie') {
    ctx.save(); ctx.translate(-46, P.hy - 70); ctx.rotate(-0.14);
    ctx.beginPath(); ctx.ellipse(0, 0, 26, 96, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    ctx.save(); ctx.translate(46, P.hy - 74); ctx.rotate(0.10);
    ctx.beginPath(); ctx.ellipse(0, 0, 26, 96, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  } else if (name === 'freddy' || name === 'golden') {
    ctx.beginPath(); ctx.arc(-66, P.hy - 56, 34, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc( 66, P.hy - 56, 34, 0, Math.PI * 2); ctx.fill();
  } else if (name === 'chica') {
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 26 - 14, P.hy - 78);
      ctx.lineTo(i * 26,      P.hy - 128);
      ctx.lineTo(i * 26 + 14, P.hy - 78);
      ctx.closePath(); ctx.fill();
    }
  } else if (name === 'foxy') {
    ctx.beginPath(); ctx.moveTo(-52, P.hy - 60); ctx.lineTo(-34, P.hy - 122);
    ctx.lineTo(-14, P.hy - 62); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(52, P.hy - 60); ctx.lineTo(34, P.hy - 122);
    ctx.lineTo(14, P.hy - 62); ctx.closePath(); ctx.fill();
  }

  ctx.beginPath(); ctx.arc(0, P.hy, P.headR, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = rim; ctx.lineWidth = 3; ctx.stroke();

  // muzzle / beak / snout
  ctx.fillStyle = name === 'golden' ? '#332b13' : (lit ? '#1c1518' : '#120e10');
  if (name === 'chica') {
    ctx.beginPath();
    ctx.moveTo(-40, P.hy + 22); ctx.lineTo(0, P.hy + 74); ctx.lineTo(40, P.hy + 22);
    ctx.closePath(); ctx.fill();
  } else if (name === 'foxy') {
    ctx.beginPath(); ctx.ellipse(0, P.hy + 34, 62, 30, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,150,150,.25)'; ctx.lineWidth = 4;   // hook
    ctx.beginPath(); ctx.arc(P.bw / 2 + 26, P.hy + 292, 26, Math.PI * 0.2, Math.PI * 1.5); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.ellipse(0, P.hy + 40, 54, 34, 0, 0, Math.PI * 2); ctx.fill();
  }

  // hat for the bears
  if (name === 'freddy' || name === 'golden') {
    ctx.fillStyle = name === 'golden' ? '#1c170a' : '#080607';
    ctx.fillRect(-72, P.hy - 100, 144, 14);
    ctx.fillRect(-46, P.hy - 158, 92, 62);
  }

  // eyes
  ctx.save();
  ctx.shadowColor = eye;
  ctx.shadowBlur = lit ? 30 : 20;
  ctx.fillStyle = eye;
  const er = name === 'golden' ? 7 : 13;
  ctx.beginPath(); ctx.arc(-36, P.hy - 12, er, 0, Math.PI * 2); ctx.fill();
  if (name !== 'foxy') { ctx.beginPath(); ctx.arc(36, P.hy - 12, er, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();

  if (name === 'foxy') {                                   // eyepatch
    ctx.fillStyle = '#050405';
    ctx.fillRect(16, P.hy - 34, 48, 40);
  }

  ctx.restore();
}

/* ------------------------------------------------------------------ HUD */

function drawHUD() {
  const g = G;
  // The 6 AM card is a DOM overlay and covers the canvas outright, so the HUD
  // just stands down; so do both scripted sequences that own the whole screen.
  if (g.ending === 'win' || g.blackout || g.golden.state === 'office') return;

  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.fillRect(W - 240, 12, 224, 84);
  ctx.font = 'bold 46px Impact, sans-serif';
  ctx.fillStyle = '#efe6e6';
  ctx.textAlign = 'right';
  ctx.fillText(hourLabel(Math.min(g.hour, 5)), W - 34, 68);
  ctx.font = '14px Consolas, monospace';
  ctx.fillStyle = '#b09093';
  ctx.fillText('NIGHT ' + nightLabel(g), W - 34, 92);
  ctx.textAlign = 'left';

  // power
  const low = g.power < 20;
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.fillRect(20, 466, 290, 92);
  ctx.font = '15px Consolas, monospace';
  ctx.fillStyle = low && Math.sin(g.clock * 8) > 0 ? '#ff3030' : '#cdb0b2';
  ctx.fillText('POWER LEFT:', 34, 494);
  ctx.font = 'bold 38px Impact, sans-serif';
  ctx.fillStyle = low ? '#ff2424' : '#efe6e6';
  ctx.fillText(Math.ceil(g.power) + '%', 176, 502);

  // usage bars
  let use = 1;
  if (g.doorL)   use++;
  if (g.doorR)   use++;
  if (g.lightL || g.lightR) use++;
  if (g.monitor) use++;
  if (g.jamming) use += 2;
  use = Math.min(use, 6);
  ctx.font = '15px Consolas, monospace';
  ctx.fillStyle = '#cdb0b2';
  ctx.fillText('USAGE:', 34, 540);
  for (let i = 0; i < 6; i++) {
    const on = i < use;
    ctx.fillStyle = on ? (i >= 4 ? '#ff2424' : (i >= 2 ? '#ff8a24' : '#37c73c')) : '#231416';
    ctx.fillRect(110 + i * 20, 524, 15, 20);
  }

  // Nothing pops up here any more. The game used to narrate itself — who was
  // blocked, when Foxy hit the door, the hour rolling over — and every one of
  // those lines answered a question the player was supposed to sweat.

  // Golden Freddy deliberately gets NO warning light. Whether she is still in
  // the corner is a question only CAM 2B answers — put a readout here and the
  // player never has to look, which is the whole mechanic.
}


/* ---------------------------------------------------------------- input */

function toCanvas(e) {
  const r = cv.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) * (W / r.width),
    y: (e.clientY - r.top)  * (H / r.height)
  };
}
const inRect = (p, b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;

let holding = null;    // 'lightL' | 'lightR' | 'jam'

// Nothing on the desk answers while the room is dark or while she is sitting in
// it. Both are scripted and own the screen until they are finished with you.
const frozen = () => !G || G.blackout || G.ending || G.golden.state === 'office';

function toggleDoor(side) {
  const g = G;
  if (frozen() || g.monitor || endoIn('office')) return;   // no panels, no doors
  if (side === 'L') g.doorL = !g.doorL; else g.doorR = !g.doorR;
  Sound.doorMove();
}
function setLight(side, on) {
  const g = G;
  if (frozen() || endoIn('office')) return;               // no panels, no lights
  if (on && g.monitor) return;
  const key = side === 'L' ? 'lightL' : 'lightR';
  if (g[key] === on) return;
  g[key] = on;
  if (on) { g[side === 'L' ? 'lightR' : 'lightL'] = false; Sound.lightOn(); }
  else if (!g.lightL && !g.lightR) Sound.lightOff();
}
function setMonitor(on) {
  const g = G;
  if (frozen()) return;
  if (g.monitor === on) return;
  g.monitor = on;
  if (on) {
    g.lightL = g.lightR = false;
    setJam(false);           // the jammer cannot be worked from behind the tablet
    Sound.lightOff(); Sound.staticOn(); Sound.blip();
    g.camSwapT = 0.28;
  } else {
    Sound.staticOff(); Sound.blip();
  }
}
function setJam(on) {
  const g = G;
  if (frozen()) return;
  if (g.lv.golden <= 0) return;              // no jammer to speak of tonight
  // Answering her costs you the cameras: the jammer is a desk unit, and you
  // cannot hold it and watch the halls at the same time.
  if (on && g.monitor) return;
  if (g.jamming === on) return;
  g.jamming = on;
  if (on) Sound.jamOn(); else Sound.jamOff();
}
function setCam(i) {
  const g = G;
  if (frozen() || !g.monitor) return;
  if (i < 0 || i >= CAMS.length || i === g.cam) return;
  g.cam = i;
  g.camSwapT = 0.26;
  Sound.blip();
}

cv.addEventListener('mousedown', e => {
  if (!running || !G || G.paused || G.ending) return;
  GM().onDown(toCanvas(e));
});

// Where the pointer is, for games that care about hovering rather than clicking
// — Game 3's Phantom Foxy is triggered by the mouse crossing him, not by a click.
// Optional on purpose: Games 1 and 2 do not define onMove and never need to.
cv.addEventListener('mousemove', e => {
  if (!running || !G || G.paused || G.ending) return;
  const onMove = GM().onMove;
  if (onMove) onMove(toCanvas(e));
});

function s1MouseDown(p) {
  if (frozen()) return;
  if (G.monitor) {
    for (let i = 0; i < CAMS.length; i++) if (inRect(p, camBtnRect(i))) { setCam(i); return; }
    if (inRect(p, OFF.tab)) { setMonitor(false); return; }
    return;
  }
  if (inRect(p, panelHit('L', 'door')))  { toggleDoor('L'); return; }
  if (inRect(p, panelHit('R', 'door')))  { toggleDoor('R'); return; }
  if (inRect(p, panelHit('L', 'light'))) { holding = 'lightL'; setLight('L', true); return; }
  if (inRect(p, panelHit('R', 'light'))) { holding = 'lightR'; setLight('R', true); return; }
  if (inRect(p, OFF.jam))   { holding = 'jam';    setJam(true);        return; }
  if (inRect(p, OFF.tab))   { setMonitor(true);   return; }
}

function releaseHold() {
  if (!holding) return;
  if (holding === 'lightL') setLight('L', false);
  if (holding === 'lightR') setLight('R', false);
  if (holding === 'jam')    setJam(false);
  holding = null;
}
window.addEventListener('mouseup', () => { if (G) GM().onUp(); else releaseHold(); });
window.addEventListener('blur', () => { if (G) GM().onUp(); else releaseHold(); keys.clear(); });

const keys = new Set();

window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();

  if (k === 'escape') {
    if (running && G && !G.ending) togglePause();
    return;
  }
  // SPACE skips the GAME OVER card. This has to sit above the guard below:
  // `running` is already false by the time the card is up, so the guard would
  // swallow the key.
  if (k === ' ' && gameoverTimer) { showDeathOptions(); e.preventDefault(); return; }
  // ...and SPACE cuts a long jumpscare short, straight to that card. Same
  // reason it sits above the guard: G.ending is already set.
  if (k === ' ' && running && G && G.ending === 'dead') {
    G.scareSkip = true; e.preventDefault(); return;
  }
  if (!running || !G || G.paused || G.ending) return;
  if (keys.has(k)) return;                      // ignore auto-repeat
  keys.add(k);
  GM().onKey(k, e);
});

window.addEventListener('keyup', e => {
  const k = e.key.toLowerCase();
  keys.delete(k);
  if (!G) return;
  GM().onKeyUp(k);
});

/* Game 1's own handlers, unchanged in behaviour -- the registry calls them. */
function s1KeyDown(k, e) {
  if (frozen()) return;
  if (k === 'a' || k === 'arrowleft')  { toggleDoor('L'); e.preventDefault(); return; }
  if (k === 'd' || k === 'arrowright') { toggleDoor('R'); e.preventDefault(); return; }
  if (k === 'q') { setLight('L', true); return; }
  if (k === 'e') { setLight('R', true); return; }
  if (k === 'j') { setJam(true); return; }
  if (k === ' ' || k === 's' || k === 'arrowdown' || k === 'arrowup') {
    setMonitor(!G.monitor); e.preventDefault(); return;
  }
  if (k >= '1' && k <= '9') { setCam(parseInt(k, 10) - 1); return; }
}

function s1KeyUp(k) {
  if (k === 'q') setLight('L', false);
  if (k === 'e') setLight('R', false);
  if (k === 'j') setJam(false);
}

/* ---------------------------------------------------------------- pause */

function togglePause() {
  const g = G;
  g.paused = !g.paused;
  if (g.paused) {
    Sound.allOff();
    Sound.holdFiles();          // the power-out cues freeze with the timer
    GM().onUp();
    GM().onPause();
    $('#ov-pause').classList.add('active');
  } else {
    $('#ov-pause').classList.remove('active');
    if (!g.blackout) {
      Sound.fanOn();
      if (g.monitor) Sound.staticOn();
      if (g.lightL || g.lightR) Sound.lightOn();
      if (g.jamming) Sound.jamOn();
    }
    GM().onResume();
    Sound.resumeFiles();
    lastT = performance.now();
  }
}

$('#pResume').addEventListener('click', () => togglePause());
$('#pRestart').addEventListener('click', () => {
  $('#ov-pause').classList.remove('active');
  startNight(G.seasonId, G.night, G.custom);
});
$('#pQuit').addEventListener('click', () => quitToMenu('nights'));
$('#dRetry').addEventListener('click', () => startNight(G.seasonId, G.night, G.custom));
$('#dQuit').addEventListener('click',  () => quitToMenu('nights'));
// (The 6 AM card has no buttons to wire — it times out into the night list.)

