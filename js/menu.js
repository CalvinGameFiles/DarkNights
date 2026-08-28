"use strict";
/* ------------------------------------------------------------ menu logic */

const $  = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));

let currentSeason = 's1';

// Screens that belong to no particular game stay in the house colours. Only the
// night list and the night itself wear the game's theme, so coming back out of
// Game 2 does not leave the main menu blue.
const SHARED_SCREENS = ['main', 'games', 'gameplay', 'library-intro', 'library', 'users', 'saveform', 'custom'];

function show(id) {
  $$('.screen').forEach(s => s.classList.remove('active'));
  $('#screen-game').classList.remove('active');
  const el = $('#screen-' + id);
  if (el) el.classList.add('active');
  $$('.overlay').forEach(o => o.classList.remove('active'));
  closeSkins();
  if (SHARED_SCREENS.includes(id)) applyTheme(null);
}

$$('[data-go]').forEach(b => b.addEventListener('click', () => {
  Sound.ctx(); Sound.blip();
  const to = b.getAttribute('data-go');
  if (to === 'games')    buildGames();
  if (to === 'gameplay') refreshQuickStart();
  show(to);
}));

function buildGames() {
  const wrap = $('#gameList');
  wrap.innerHTML = '';
  SEASONS.forEach(s => {
    const b = document.createElement('button');
    b.className = 'btn' + (s.open ? '' : ' locked');
    b.innerHTML = s.open
      ? s.tag + ': ' + s.name + '<small>' + s.blurb + '</small>'
      : s.tag + ': ' + s.name + '<small>Locked &#8212; Coming Soon</small>';
    if (s.open) b.addEventListener('click', () => {
      Sound.blip(); currentSeason = s.id; buildNights(s); show('nights');
    });
    wrap.appendChild(b);
  });
}

const NIGHT_WORD = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven'];

function buildNights(season) {
  $('#nightsTitle').textContent = season.name;
  $('#nightsSub').innerHTML =
    season.tag + ' &nbsp;&#8226;&nbsp; ' + (NIGHT_WORD[season.nights] || season.nights) + ' Nights';
  // Each game carries its own colour. The theme class rides on <body> so the
  // night-select screen, its buttons and the in-game HUD all read from one place.
  applyTheme(season.theme);
  animeSyncShared(season.id);
  buildSkins(season);
  $('#customBtn').hidden = season.id !== 's1';   // Custom Night is Game 1's alone (custom.js)
  const wrap = $('#nightList');
  wrap.innerHTML = '';
  const unlocked = unlockedFor(season.id);
  const beaten   = beatenFor(season.id);
  const subs     = subsFor(season.id);

  for (let n = 1; n <= season.nights; n++) {
    const isFinal  = n === season.nights;
    const isOpen   = n <= unlocked;
    const isBeaten = beaten.includes(n);

    const b = document.createElement('button');
    b.className = 'btn' + (!isOpen ? ' locked' : (isFinal ? ' final' : (isBeaten ? ' done' : '')));
    let sub = subs[n] || '';
    if (!isOpen)      sub = 'Locked &#8212; Beat Night ' + (n - 1);
    else if (isBeaten) sub = (subs[n] || '') + ' &nbsp;&#8226;&nbsp; Complete';
    b.innerHTML = 'Night ' + n + '<small>' + sub + '</small>';
    if (isOpen) b.addEventListener('click', () => { Sound.blip(); startNight(season.id, n); });
    wrap.appendChild(b);
  }
}

// 'blue' for Game 2, 'green' for Game 3, the original red for everything else.
// Adding a game means adding its theme name to THEMES and a matching
// body.theme-<name> block in the CSS — nothing here has to change again.
const THEMES = ['blue', 'green', 'crimson', 'ice'];
function applyTheme(name) {
  THEMES.forEach(t => document.body.classList.remove('theme-' + t));
  if (name && THEMES.includes(name)) document.body.classList.add('theme-' + name);
}

function refreshQuickStart() {
  const n = nextNight('s1');
  $('#quickStart').innerHTML =
    'Begin Night ' + n + "<small>Freddy Fazbear&#39;s Pizza</small>";
}
$('#quickStart').addEventListener('click', () => {
  Sound.ctx(); Sound.blip(); startNight('s1', nextNight('s1'));
});

$('#unlockAll').addEventListener('click', () => {
  const season = SEASONS.find(s => s.id === currentSeason);
  save[currentSeason] = save[currentSeason] || { unlocked: 1, beaten: [] };
  // Open every night the season actually has — six for Game 2 and Game 4,
  // five elsewhere — instead of a hard-coded 5 that left Night 6 locked.
  save[currentSeason].unlocked = (season && season.nights) || 5;
  persist();
  Sound.blip();
  buildNights(season);
});

// Erases the OPEN save's progress and nobody else's (users.js); with no game
// loaded it blanks the unsaved session.
$('#wipe').addEventListener('click', () => {
  usersEraseProgress(); Sound.blip();
  $('#wipe').textContent = 'Progress Erased';
  setTimeout(() => { $('#wipe').textContent = 'Erase Saved Progress'; }, 1400);
});

/* ---------------------------------------------------------------- skins */

// The Skins button sits in the top-right of every season's night list and
// opens a panel with one button per skin: Default and Anime are real, and the
// "?" slots (SKIN_SLOTS in anime.js) are the skins that do not exist yet.
// Picking one saves it for THIS season only and reloads the page — see
// anime.js for why — and the reload lands straight back on this night list
// through RESUME_KEY (read in main.js). No blip on the pick: the reload would
// cut it off before it was heard.
const RESUME_KEY = 'darknights.resume';

function buildSkins(season) {
  const wrap = $('#skinList');
  wrap.innerHTML = '';
  const cur = skinOf(season.id);
  Object.keys(SKIN_NAMES).forEach(name => {
    const on = name === cur;
    const b = document.createElement('button');
    b.className = 'btn' + (on ? ' on' : '');
    b.innerHTML = SKIN_NAMES[name] + '<small>' + (on ? 'Selected' : 'Select') + '</small>';
    if (!on) b.addEventListener('click', () => {
      setSkin(season.id, name);
      try { sessionStorage.setItem(RESUME_KEY, season.id); } catch (e) {}
      location.reload();
    });
    wrap.appendChild(b);
  });
  for (let i = 0; i < (SKIN_SLOTS[season.id] || 0); i++) {
    const b = document.createElement('button');
    b.className = 'btn locked';
    b.innerHTML = '?<small>Coming Soon</small>';
    wrap.appendChild(b);
  }
}
function closeSkins() { $('#skinsBox').classList.remove('open'); }
$('#skinsBtn').addEventListener('click', () => {
  Sound.ctx(); Sound.blip(); $('#skinsBox').classList.toggle('open');
});
$('#skinsClose').addEventListener('click', () => { Sound.blip(); closeSkins(); });

/* ------------------------------------------------------ background noise */

(function menuStatic() {
  const c = $('#noise'), x = c.getContext('2d');
  const S = 160;
  c.width = S; c.height = S;
  const img = x.createImageData(S, S);
  function paint() {
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = (Math.random() * 255) | 0;
      d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
    }
    x.putImageData(img, 0, 0);
  }
  paint();
  setInterval(paint, 70);
})();

