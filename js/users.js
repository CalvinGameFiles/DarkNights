"use strict";
/* ==========================================================================
   USERS
   Named save files guarded by a 6-digit password — the same flow as the
   SlayerFiles Users button, minus its server: this game never leaves the
   machine, so every save lives in localStorage under darknights.users.v1.

   The game always boots with NO save loaded: only Night 1 of each game is
   open and nothing persists until a save is opened. Open one and it is the
   live `save` object (data.js) — every unlock writes straight back to it.
   Log out and the progress on screen goes back to a blank, unsaved night.

     Users button (top-right, main menu; reads the open save's name)
       -> Users screen: Create New Game / Log Out, the clickable list of saves
       -> Create: 'name' step (Submit) -> 'pass' step, 6 digits (Create)
       -> Open:   click a save -> its password (Open)
     Only one field is ever on screen at a time.

   The password is a gate, not a vault: anyone at this keyboard can read
   localStorage. It is stored salted and hashed all the same, so the digits
   are never written down anywhere.
   ========================================================================== */

const USERS_KEY = 'darknights.users.v1';
const PASS_RE = /^\d{6}$/;                      // exactly six digits — the whole password rule
const SAVE_NAME_RE = /^[A-Za-z0-9 _'-]{1,20}$/;
const LOCK_AFTER = 10, LOCK_MINS = 5;           // wrong passwords before a save locks, and for how long

// users.list[name] = { salt, hash, progress, fails, lockUntil, played }
// users.current   = the open save's name, or null with no game loaded.
let users = { list: {}, current: null };
try {
  const p = JSON.parse(localStorage.getItem(USERS_KEY));
  if (p && p.list) users = { list: p.list, current: p.current || null };
} catch (e) {}

function usersStore() {
  try { localStorage.setItem(USERS_KEY, JSON.stringify(users)); } catch (e) {}
}

/* ---- progress ----------------------------------------------------------- */

const curSaveName = () => users.current;

// data.js's persist() lands here: the live `save` is written into the open
// save's record. With no game loaded it is a no-op — that is what "your
// progress is not being saved" means.
function usersPersist() {
  const u = users.current && users.list[users.current];
  if (!u) return;
  u.progress = save;
  usersStore();
}

// Make a save the live game.
function usersOpen(name) {
  const u = users.list[name];
  u.played = Date.now();
  users.current = name;
  save = u.progress || (u.progress = freshProgress());
  usersStore();
  paintUsersButton();
  buildGames(); refreshQuickStart();
}

function usersLogout() {
  users.current = null;
  usersStore();
  save = freshProgress();
  paintUsersButton();
  buildGames(); refreshQuickStart();
}

// The one thing Erase Saved Progress does: the OPEN save's nights, and only
// those. Every other save is untouched, and with no game loaded it just
// blanks the unsaved session.
function usersEraseProgress() {
  save = freshProgress();
  usersPersist();
  buildGames(); refreshQuickStart();
}

function progressLabel(p) {
  let n = 0;
  for (const k in (p || {})) n += ((p[k] && p[k].beaten) || []).length;
  return n === 0 ? 'No nights beaten yet' : n === 1 ? '1 night beaten' : n + ' nights beaten';
}

/* ---- password hashing --------------------------------------------------- */

// A plain SHA-256 in JS, so it works the same from a double-clicked file as
// from a server. Stretched a few thousand rounds over a per-save salt.
function sha256(str) {
  const K = [];
  for (let i = 0, p = 2; K.length < 64; p++) {
    let ok = true;
    for (let d = 2; d * d <= p; d++) if (p % d === 0) { ok = false; break; }
    if (ok) K[i++] = Math.floor(Math.pow(p, 1 / 3) * 4294967296) >>> 0;
  }
  const H = [];
  for (let i = 0, p = 2; H.length < 8; p++) {
    let ok = true;
    for (let d = 2; d * d <= p; d++) if (p % d === 0) { ok = false; break; }
    if (ok) H[i++] = Math.floor(Math.sqrt(p) * 4294967296) >>> 0;
  }
  const bytes = new TextEncoder().encode(str);
  const len = bytes.length, bitLen = len * 8;
  const padded = new Uint8Array(((len + 9 + 63) >> 6) << 6);
  padded.set(bytes); padded[len] = 0x80;
  for (let i = 0; i < 4; i++) padded[padded.length - 1 - i] = (bitLen >>> (8 * i)) & 0xff;
  const w = new Uint32Array(64);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++)
      w[i] = (padded[off + 4 * i] << 24) | (padded[off + 4 * i + 1] << 16) | (padded[off + 4 * i + 2] << 8) | padded[off + 4 * i + 3];
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
  }
  return H.map(x => x.toString(16).padStart(8, '0')).join('');
}
function hashPass(salt, pass) {
  let h = salt + ':' + pass;
  for (let i = 0; i < 3000; i++) h = sha256(h);
  return h;
}
function newSalt() {
  const a = new Uint8Array(12);
  (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : a.forEach((_, i) => { a[i] = (Math.random() * 256) | 0; });
  return Array.from(a, b => b.toString(16).padStart(2, '0')).join('');
}

/* ---- create / open ------------------------------------------------------ */
// Both return null on success, or the message to show under the form.

const findName = name => Object.keys(users.list).find(n => n.toLowerCase() === name.toLowerCase());

function usersCreate(name, pass) {
  if (findName(name)) return 'That name is taken.';
  users.list[name] = { salt: newSalt(), hash: '', progress: freshProgress(), fails: 0, lockUntil: 0, played: 0 };
  users.list[name].hash = hashPass(users.list[name].salt, pass);
  usersOpen(name);
  return null;
}

function usersLogin(name, pass) {
  const u = users.list[name];
  if (!u) return 'No save by that name.';
  const now = Date.now();
  if (u.lockUntil && u.lockUntil > now) {
    const m = Math.ceil((u.lockUntil - now) / 60000);
    return 'Too many wrong passwords. Try again in ' + m + (m === 1 ? ' minute.' : ' minutes.');
  }
  if (hashPass(u.salt, pass) !== u.hash) {
    u.fails = (u.fails || 0) + 1;
    if (u.fails >= LOCK_AFTER) { u.fails = 0; u.lockUntil = now + LOCK_MINS * 60000; }
    usersStore();
    if (u.lockUntil > now) return 'Too many wrong passwords. Try again in ' + LOCK_MINS + ' minutes.';
    return 'Wrong password.';
  }
  u.fails = 0; u.lockUntil = 0;
  usersOpen(name);
  return null;
}

/* ---- the Users screen --------------------------------------------------- */

function paintUsersButton() {
  $('#usersBtn').textContent = users.current || 'Users';
}

function openUsers() {
  Sound.ctx(); Sound.blip();
  paintUsersScreen();
  show('users');
}

function paintUsersScreen() {
  const n = users.current;
  $('#userStatus').textContent = n
    ? 'Playing "' + n + '" — progress auto-saves'
    : 'No game loaded — your progress is not being saved';
  $('#btnNewSave').style.display = n ? 'none' : '';
  $('#btnSignOut').style.display = n ? '' : 'none';
  $('#authNote').textContent = n
    ? 'Log out and the nights on screen go back to a blank, unsaved start. Your save keeps everything.'
    : 'Create a game to keep your progress. Without one only Night 1 is open, and nothing is saved.';

  // Every save, most recently played first. Click one and the password bar
  // for it comes up — the name alone never gets anybody in.
  const list = $('#saveList');
  list.innerHTML = '';
  const names = Object.keys(users.list).sort((a, b) => (users.list[b].played || 0) - (users.list[a].played || 0));
  if (!names.length) {
    const d = document.createElement('div'); d.className = 'sv-msg';
    d.textContent = 'No games yet — create the first one.'; list.appendChild(d); return;
  }
  names.forEach(name => {
    const row = document.createElement('div');
    row.className = 'sv-row' + (name === n ? ' me' : '');
    const col = document.createElement('div');
    const nm = document.createElement('div'); nm.className = 'sv-name'; nm.textContent = name;   // never innerHTML: names are typed by players
    const lv = document.createElement('div'); lv.className = 'sv-lvl'; lv.textContent = progressLabel(users.list[name].progress);
    col.append(nm, lv);
    const lock = document.createElement('div'); lock.className = 'sv-lock';
    lock.textContent = name === n ? '▶' : '🔒';    // the open save shows as playing, not locked
    row.append(col, lock);
    row.addEventListener('click', () => { Sound.blip(); openSaveForm('load', name); });
    list.appendChild(row);
  });
}

/* ---- the Create / Open form (one screen, one step at a time) ------------ */

let saveFormMode = 'new';     // 'new' | 'load'
let saveFormStep = 'name';    // 'name' | 'pass'
let pendingName = '';         // the name typed in step 1, or the save clicked in the list

function openSaveForm(mode, name) {
  saveFormMode = mode;
  saveFormStep = mode === 'new' ? 'name' : 'pass';
  pendingName = name || '';
  $('#saveName').value = '';
  $('#savePass').value = '';
  $('#saveFormErr').textContent = '';
  show('saveform');
  paintSaveForm();
}

function paintSaveForm() {
  const onName = saveFormStep === 'name';
  $('#saveName').style.display = onName ? '' : 'none';           // only ever one field on screen
  $('#savePass').style.display = onName ? 'none' : '';
  if (onName) {
    $('#saveFormTitle').textContent = 'Create New Game';
    $('#saveFormHint').textContent  = 'Name your save.';
    $('#saveFormNote').textContent  = '';
    $('#saveFormGo').textContent    = 'Submit';
  } else if (saveFormMode === 'new') {
    $('#saveFormTitle').textContent = 'Set a Password';
    $('#saveFormHint').textContent  = 'Choose a 6-digit password for "' + pendingName + '". Nobody can open this save without it.';
    $('#saveFormNote').textContent  = 'Write it down — a lost password cannot be recovered.';
    $('#saveFormGo').textContent    = 'Create';
  } else {
    $('#saveFormTitle').textContent = pendingName;
    $('#saveFormHint').textContent  = "Enter this save's 6-digit password.";
    $('#saveFormNote').textContent  = '';
    $('#saveFormGo').textContent    = 'Open';
  }
  setTimeout(() => (onName ? $('#saveName') : $('#savePass')).focus(), 0);
}

function closeSaveForm() { paintUsersScreen(); show('users'); }

// Back on a new game's password step returns to the name step instead of
// throwing the name away.
function backFromSaveForm() {
  Sound.blip();
  if (saveFormMode === 'new' && saveFormStep === 'pass') {
    saveFormStep = 'name'; $('#savePass').value = ''; $('#saveFormErr').textContent = '';
    paintSaveForm();
    return;
  }
  closeSaveForm();
}

function submitSaveForm() {
  Sound.ctx();
  // ---- step 1: the name ----
  if (saveFormStep === 'name') {
    const name = $('#saveName').value.trim();
    if (!name) { $('#saveFormErr').textContent = 'Give your save a name.'; return; }
    if (!SAVE_NAME_RE.test(name)) { $('#saveFormErr').textContent = "Use 1–20 letters, numbers, spaces, _ - or '."; return; }
    if (findName(name)) { $('#saveFormErr').textContent = 'That name is taken.'; return; }
    pendingName = name;
    saveFormStep = 'pass';
    $('#saveFormErr').textContent = '';
    Sound.blip();
    paintSaveForm();
    return;
  }
  // ---- step 2: the 6-digit password ----
  const pass = $('#savePass').value;
  if (!PASS_RE.test(pass)) { $('#saveFormErr').textContent = 'The password is exactly 6 digits.'; return; }
  const err = saveFormMode === 'new' ? usersCreate(pendingName, pass) : usersLogin(pendingName, pass);
  if (err) {
    $('#saveFormErr').textContent = err;
    $('#savePass').value = '';
    // A taken name is a step-1 problem — send them back to fix it rather than stranding them on the password.
    if (saveFormMode === 'new' && /taken/i.test(err)) { saveFormStep = 'name'; paintSaveForm(); }
    return;
  }
  Sound.blip();
  closeSaveForm();
}

/* ---- wiring ------------------------------------------------------------- */

$('#usersBtn').addEventListener('click', openUsers);
$('#btnNewSave').addEventListener('click', () => { Sound.blip(); openSaveForm('new'); });
$('#btnSignOut').addEventListener('click', () => { Sound.blip(); usersLogout(); paintUsersScreen(); });
$('#saveFormGo').addEventListener('click', submitSaveForm);
$('#saveFormBack').addEventListener('click', backFromSaveForm);
// Enter advances the step, exactly like pressing the button.
$('#saveName').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); submitSaveForm(); } });
$('#savePass').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); submitSaveForm(); } });
// Keep the field to digits only, so "6 digits" is what it actually accepts rather than just what it asks for.
$('#savePass').addEventListener('input', () => { $('#savePass').value = $('#savePass').value.replace(/\D/g, '').slice(0, 6); });
// Typing in a field must never reach the game's key handlers (SPACE, digits, ESC...).
[$('#saveName'), $('#savePass')].forEach(f => f.addEventListener('keydown', e => e.stopPropagation()));

// On boot: the save that was open last time is silently reopened, so a
// reload (the Skins panel does one) does not log the player out.
(function initUsers() {
  if (users.current && users.list[users.current]) usersOpen(users.current);
  else { users.current = null; paintUsersButton(); }
})();
