"use strict";
/* ==========================================================================
   ANIME THEME / SKINS
   A reskin layer, not a game change. One skin per season, remembered across
   sessions, and one rule: while a season is on Anime, any of its images with
   a same-named file in images/anime/ is drawn from there, and any image
   without one keeps the default. An empty anime folder IS the default look, so re-skinning a room,
   a plate or a menu is dropping one file in that folder — no code moves.

   Loaded FIRST, before data.js: preload() runs at script parse time and
   routes through loadImg below, so loadImg has to exist before any art does.
   ========================================================================== */

/* Which skin each season wears — 'default' or 'anime', stored PER SEASON, so
   Game 1 can be anime while Game 3 stays on the original art. Chosen from the
   Skins panel in the top-right of each season's night list (menu.js). */
const SKIN_KEY = 'darknights.skins.v1';
const SKIN_NAMES = { default: 'Default', anime: 'Anime' };
// How many "?" placeholder buttons each season's Skins panel shows after
// Default and Anime: the skins that do not exist yet.
const SKIN_SLOTS = { s1: 7, s2: 7, s3: 0, s4: 1, s5: 0 };
const SKINS = { s1: 'default', s2: 'default', s3: 'default', s4: 'default', s5: 'default' };
try {
  const raw = localStorage.getItem(SKIN_KEY);
  if (raw) {
    const p = JSON.parse(raw) || {};
    for (const k in SKINS) if (typeof p[k] === 'string' && p[k] in SKIN_NAMES) SKINS[k] = p[k];
  } else if (localStorage.getItem('darknights.anime.v1') === '1') {
    // The old single switch, from before skins were per season. It meant
    // "everything anime", so that is what it migrates to — and the debug
    // harness still sets it, which keeps those runs working unchanged.
    for (const k in SKINS) SKINS[k] = 'anime';
  }
} catch (e) {}

const skinOf = sid => SKINS[sid] || 'default';
function setSkin(sid, name) {
  if (!(sid in SKINS) || !(name in SKIN_NAMES)) return;
  SKINS[sid] = name;
  try { localStorage.setItem(SKIN_KEY, JSON.stringify(SKINS)); } catch (e) {}
}

/* Which season a file belongs to, read off its name: images/s3-office.webp is
   Game 3's, and s1-menu-main.webp (the shared main menu) follows Game 1's
   skin. A file with no sN- prefix (gameover.webp, puppet-jumpscare.webp)
   belongs to whichever season is asking: the caller's `fallback` if it knows,
   else the night being played, else the night list that is open, else Game 1. */
function seasonOfSrc(src, fallback) {
  const m = /^(s\d+)-/.exec(src.split('/').pop());
  if (m) return m[1];
  if (fallback) return fallback;
  if (typeof G !== 'undefined' && G && G.seasonId) return G.seasonId;
  if (typeof currentSeason !== 'undefined' && currentSeason) return currentSeason;
  return 's1';
}
const animeWants = (src, fallback) => skinOf(seasonOfSrc(src, fallback)) === 'anime';

const ANIME_DIR = 'images/anime/';

// images/foo.webp -> images/anime/foo.webp. Basename only, so a path that is
// already anime comes back unchanged instead of nesting.
const animePathOf = src => ANIME_DIR + src.split('/').pop();

/* The one image loader. Season on Default: the default file, exactly as
   before. Season on Anime: point at the anime file and let the error event
   fall back to the default — the browser already knows which files exist, so
   no manifest has to be kept true when art lands or leaves. */
function loadImg(src) {
  const im = new Image();
  if (animeWants(src)) {
    im.onerror = () => { im.onerror = null; im.src = src; };
    im.src = animePathOf(src);
  } else {
    im.src = src;
  }
  return im;
}

/* Late sites — kill()'s plate, Game 2's mask — build a CSS url string at the
   moment they fire, so they cannot use an error-event fallback: a background
   that fails to load is just invisible. They ask this instead, answered by
   the probes below. */
const animeHas = new Set();
const animeUrl = src => (animeWants(src) && animeHas.has(src)) ? animePathOf(src) : src;

function animeProbe(src, onYes) {
  const t = new Image();
  t.onload = () => { animeHas.add(src); if (onYes) onYes(src); };
  t.src = animePathOf(src);
}

/* A scare can also ship as a VIDEO: drop images/anime/<scare-basename>.mp4
   (e.g. s1-chica-jumpscare.mp4) and, while the theme is on, that death plays
   the clip once — fullscreen, with the clip's own soundtrack — instead of the
   webp plate and the scream. Probed the same way the images are, keyed by
   basename so it works whether the scare's img string has been rewritten to
   the anime path or not. kill()/scareDone() in game1.js ask these. */
const animeVidHas = new Set();
const vidBase = src => src.split('/').pop().replace(/\.\w+$/, '');

function animeProbeVideo(src) {
  const v = document.createElement('video');
  v.onloadedmetadata = () => animeVidHas.add(vidBase(src));
  v.preload = 'metadata';
  v.src = ANIME_DIR + vidBase(src) + '.mp4';
}

function animeScareVideo(imgSrc) {
  if (!animeWants(imgSrc)) return null;
  const b = vidBase(imgSrc);
  return animeVidHas.has(b) ? ANIME_DIR + b + '.mp4' : null;
}

let scareVidOver = false;
function animeScarePlay(url) {
  const v = document.getElementById('scareVideo');
  if (!v) { scareVidOver = true; return; }
  scareVidOver = false;
  v.onended = v.onerror = () => { scareVidOver = true; };
  v.src = url;               // a fresh src always starts at 0:00, every death
  v.classList.add('on');
  const p = v.play();
  // A blocked or failed play() must not strand the player on a black screen.
  if (p && p.catch) p.catch(() => { scareVidOver = true; });
}
function animeScareStop() {
  const v = document.getElementById('scareVideo');
  if (!v) return;
  v.onended = v.onerror = null;      // the reset below must not read as "over"
  v.classList.remove('on');
  try { v.pause(); } catch (e) {}
  v.removeAttribute('src');
  try { v.load(); } catch (e) {}
}
const animeScareOver = () => scareVidOver;

/* The menu and card backgrounds live in style.css underneath gradient stacks,
   so they are overridden through custom properties rather than by rewriting
   whole rules: each url() there reads var(--skin-<name>, <default>), unset
   until the matching anime file proves it exists. Absolute URLs on purpose —
   a url() inside a JS-set custom property resolves against whichever base
   happens to apply, and building the URL here removes the question. */
const ANIME_CSS_FILES = [
  'gameover.webp',
  's1-menu-main.webp', 's1-menu-games.webp', 's1-menu-nights.webp',
  's1-6am.webp', 's1-dead-options.webp',
  's2-menu-nights.webp', 's2-dead-options.webp',
  's3-menu-nights.webp', 's3-dead-options.webp',
  's4-menu-nights.webp', 's4-dead-options.webp', 's4-6am.webp',
  's5-menu-nights.webp', 's5-dead-options.webp'
];

/* gameover.webp is the one skinned file with no season in its name — the same
   card ends every night of every game — so its override is set per night
   rather than once at load: on for a night in an anime season, off for the
   rest. buildNights and startNight call this with the season in hand. */
function animeSyncShared(sid) {
  const on = animeHas.has('images/gameover.webp') &&
             skinOf(sid || seasonOfSrc('gameover.webp')) === 'anime';
  const st = document.documentElement.style;
  if (on) st.setProperty('--skin-gameover',
    "url('" + new URL(ANIME_DIR + 'gameover.webp', location.href).href + "')");
  else st.removeProperty('--skin-gameover');
}

window.addEventListener('DOMContentLoaded', () => {
  /* Picking a skin (menu.js) saves it and reloads the page: every preload in
     the game runs at parse time, so a live swap would mean chasing hundreds
     of Image objects, and the reload does it in one. So by the time this
     runs, SKINS is settled for the life of the page. */
  if (!Object.keys(SKINS).some(k => SKINS[k] === 'anime')) return;

  // CSS-side overrides, one custom property per proven file, for the seasons
  // wearing anime. gameover.webp is the per-night case above.
  ANIME_CSS_FILES.forEach(f => {
    if (f === 'gameover.webp' || !animeWants('images/' + f)) return;
    animeProbe('images/' + f, src => {
      const abs = new URL(animePathOf(src), location.href).href;
      document.documentElement.style.setProperty(
        '--skin-' + f.replace(/\.webp$/, ''), "url('" + abs + "')");
    });
  });
  animeProbe('images/gameover.webp', () => animeSyncShared());

  /* JS-side string tables. Every scare table hangs off GAMES, so a future
     season is covered without a line here; Game 3's phantom table is the one
     scare-shaped table that is not registered. Rewriting the img STRING in
     place is what lets kill() and s3ShowPhantomPlate stay untouched — by the
     time a death can happen the string already points the right way. The
     GAMES key is passed along as the season for files with no sN- prefix. */
  const tables = [];
  if (typeof GAMES !== 'undefined')
    for (const id in GAMES) if (GAMES[id].scare) tables.push([id, GAMES[id].scare]);
  if (typeof S3_PHANTOMS !== 'undefined') tables.push(['s3', S3_PHANTOMS]);
  tables.forEach(([sid, t]) => Object.values(t).forEach(s => {
    if (s && s.img && animeWants(s.img, sid)) {
      animeProbeVideo(s.img);
      animeProbe(s.img, () => { s.img = animePathOf(s.img); });
    }
  }));

  // The mask is two consts rather than a table, so its call sites go through
  // animeUrl — these probes are what give animeUrl its answer.
  if (typeof S2_MASK_ANIM  !== 'undefined' && animeWants(S2_MASK_ANIM))  animeProbe(S2_MASK_ANIM);
  if (typeof S2_MASK_STILL !== 'undefined' && animeWants(S2_MASK_STILL)) animeProbe(S2_MASK_STILL);
});
