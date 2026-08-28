"use strict";
/* ==========================================================================
   CUSTOM NIGHT (Game 1)
   The "Custom Night" button in the bottom-left of Game 1's night list opens
   this screen: seven character icons, each with an AI dial under it. Hover an
   icon and the mouse wheel turns its dial (0 asleep .. 20 flat out; a click
   also nudges it +1, a right-click -1). PLAY starts the night as "Night C".

   The dial is the SAME 1-20 dial the story nights run on (data.js NIGHTS):
   each level is 5% — a 1 rolls a move one time in twenty, a 20 never misses.
   A custom night uses Night 5's building (power drain, walk cadence) and the
   dial is the only thing that changes; it holds all night instead of climbing
   by the hour, and it never touches the save (no unlocks, nothing marked
   beaten).

   Endo 01 and Sparky are custom-night exclusives. Their dials are carried on
   the night (G.custom.endo / G.custom.sparky) but nothing in game1.js reads
   them yet — their behaviour is still to be written.
   ========================================================================== */

const CUSTOM_ROSTER = [
  { key: 'freddy', name: 'Freddy',        img: 'images/custom/freddy.webp' },
  { key: 'bonnie', name: 'Bonnie',        img: 'images/custom/bonnie.webp' },
  { key: 'chica',  name: 'Chica',         img: 'images/custom/chica.webp'  },
  { key: 'foxy',   name: 'Foxy',          img: 'images/custom/foxy.webp'   },
  { key: 'golden', name: 'Golden Freddy', img: 'images/custom/golden.webp' },
  { key: 'endo',   name: 'Endo 01',       img: 'images/custom/endo.webp'   },
  { key: 'sparky', name: 'Sparky',        img: 'images/custom/sparky.webp' }
];
const CUSTOM_MAX = 20;

// The dials, remembered for the session so a retry or a trip back to the
// menu does not wipe what the player set.
const customLevels = {};
CUSTOM_ROSTER.forEach(c => { customLevels[c.key] = 0; });

const customNightLabel = () => 'C';   // what the HUD and the cards say

function customSet(key, v) {
  const nv = Math.max(0, Math.min(CUSTOM_MAX, v | 0));
  if (nv === customLevels[key]) return;
  customLevels[key] = nv;
  const el = $('#cn-' + key + ' .cn-num');
  if (el) el.textContent = nv;
  Sound.blip();
}

function buildCustomNight() {
  const wrap = $('#customGrid');
  wrap.innerHTML = '';
  CUSTOM_ROSTER.forEach(c => {
    const card = document.createElement('div');
    card.className = 'cn-card';
    card.id = 'cn-' + c.key;
    card.innerHTML =
      '<div class="cn-name">' + c.name + '</div>' +
      '<div class="cn-icon" style="background-image:url(\'' + c.img + '\')"></div>' +
      '<div class="cn-num">' + customLevels[c.key] + '</div>';
    // Wheel up raises the dial, wheel down lowers it. passive:false so the page
    // behind the card does not scroll with it.
    card.addEventListener('wheel', e => {
      e.preventDefault();
      customSet(c.key, customLevels[c.key] + (e.deltaY < 0 ? 1 : -1));
    }, { passive: false });
    card.addEventListener('click', () => customSet(c.key, customLevels[c.key] + 1));
    card.addEventListener('contextmenu', e => { e.preventDefault(); customSet(c.key, customLevels[c.key] - 1); });
    wrap.appendChild(card);
  });
}

function openCustomNight() {
  buildCustomNight();
  show('custom');
}

$('#customBtn').addEventListener('click', () => { Sound.ctx(); Sound.blip(); openCustomNight(); });
$('#customPlay').addEventListener('click', () => {
  Sound.ctx(); Sound.blip();
  startNight('s1', 5, Object.assign({}, customLevels));
});
