"use strict";
/* ==========================================================================
   DARK NIGHTS
   A single-file survival-horror night shift.  No build step, no server:
   double-click the file.  Art for the office and cameras is drawn on the
   canvas at runtime; only the jumpscares and screams come from the .webp /
   .ogg files sitting next to this HTML.
   ========================================================================== */

/* ------------------------------------------------------------------ data */

const SEASONS = [
  {
    id: 's1',
    name: "Freddy Fazbear's Pizza",
    tag: 'Game 1',
    blurb: 'The original location. Five nights.',
    open: true,
    nights: 5
  },
  {
    id: 's2',
    name: 'The New Opening',
    tag: 'Game 2',
    blurb: 'The bright new place. No doors. Six nights.',
    open: true,
    nights: 6,
    theme: 'blue'
  },
  {
    id: 's3',
    name: 'Fazbear Frights',
    tag: 'Game 3',
    blurb: 'The horror attraction. Only one of them is real.',
    open: true,
    nights: 5,
    theme: 'green'
  },
  {
    id: 's4',
    name: 'Bad Dreams',
    tag: 'Game 4',
    blurb: 'A child\'s bedroom. Two doors, a closet, and a bed behind you.',
    open: true,
    nights: 6,
    theme: 'crimson'
  },
  {
    id: 's5',
    name: 'Below The Surface',
    tag: 'Game 5',
    blurb: 'Underground. Two doors, a vent, and a shock you pay for.',
    open: true,
    nights: 5,
    theme: 'ice'
  }
];

// Night subtitles per game. Game 2 runs six nights, so the lists are keyed by
// season rather than shared — a new game adds a key here and nothing else.
const NIGHT_SUB_BY_GAME = {
  s1: ['', 'Orientation', 'They Learn Your Habits', 'The Curtain Moves',
       'Something Ignores The Doors', 'Final Night'],
  s2: ['', 'Orientation', 'The Vents Open', 'Something Old Is Awake',
       'The Box Runs Down', 'They Stop Waiting', 'Final Night'],
  s3: ['', 'Orientation', 'He Finds The Vents', 'The Phantoms Wake',
       'Everything Fails At Once', 'Final Night'],
  s4: ['', 'Bad Dreams', 'Something In The Hall', 'The Closet Does Not Stay Shut',
       'He Is On The Bed', 'They All Come At Once', 'Nightmare'],
  s5: ['', 'Orientation', 'The Gallery Empties', 'Something In The Vent',
       'They Are All Awake', 'Ennard']
};
const subsFor = sid => NIGHT_SUB_BY_GAME[sid] || NIGHT_SUB_BY_GAME.s1;

// AI aggression on the classic 1-20 dial. The number IS a percentage in disguise:
// every level is worth 5%, so the roll below (Math.random() * 20 < lv) fires lv/20
// of the time — 1 is a 5% chance to advance a room, 10 is 50%, and 20 is 100% and
// never misses. 0 means asleep.
//
// The levels climb DURING the night, not just between nights: each night is four
// tiers, and the clock walks you up them. That is why a night that felt survivable
// at 12 AM turns on you around 3 AM — nothing changed about your options, the dial
// moved. Tiers below are ordered 12-1 AM, 2 AM, 3 AM, 4-5 AM.
const TIER_BY_HOUR = [0, 0, 1, 2, 3, 3];   // hour 0..5 -> which tier

const NIGHTS = {
  1: [
    { bonnie: 0, chica: 0, foxy: 0, freddy: 0, golden: 0 },
    { bonnie: 1, chica: 0, foxy: 0, freddy: 0, golden: 0 },
    { bonnie: 2, chica: 1, foxy: 1, freddy: 0, golden: 0 },
    { bonnie: 3, chica: 2, foxy: 2, freddy: 0, golden: 0 }
  ],
  2: [
    { bonnie: 3, chica: 1, foxy: 1, freddy: 0, golden: 0 },
    { bonnie: 4, chica: 1, foxy: 1, freddy: 0, golden: 0 },
    { bonnie: 5, chica: 2, foxy: 2, freddy: 0, golden: 0 },
    { bonnie: 6, chica: 3, foxy: 3, freddy: 0, golden: 0 }
  ],
  3: [
    { bonnie: 0, chica: 5, foxy: 2, freddy: 1, golden: 0 },
    { bonnie: 1, chica: 5, foxy: 2, freddy: 1, golden: 0 },
    { bonnie: 2, chica: 6, foxy: 3, freddy: 1, golden: 0 },
    { bonnie: 3, chica: 7, foxy: 4, freddy: 1, golden: 0 }
  ],
  4: [
    { bonnie: 2, chica: 4, foxy: 6, freddy: 1, golden: 0 },
    { bonnie: 3, chica: 4, foxy: 6, freddy: 2, golden: 0 },
    { bonnie: 4, chica: 5, foxy: 7, freddy: 2, golden: 1 },
    { bonnie: 5, chica: 6, foxy: 8, freddy: 3, golden: 1 }
  ],
  5: [
    { bonnie: 5, chica: 7, foxy: 5, freddy: 3, golden: 0 },
    { bonnie: 6, chica: 7, foxy: 5, freddy: 3, golden: 1 },
    { bonnie: 7, chica: 8, foxy: 6, freddy: 4, golden: 2 },
    { bonnie: 8, chica: 9, foxy: 7, freddy: 5, golden: 3 }
  ]
};

// Hours past 5 only happen on the frame 6 AM lands, and that frame ends the night.
const levelsFor = (night, hour) =>
  NIGHTS[night][TIER_BY_HOUR[Math.max(0, Math.min(hour, 5))]];

// Reaching a door buys you exactly this long, every night, for everyone who
// stands in a doorway.
const DOOR_GRACE = 5.0;
// Freddy is the exception. He never steps into the doorway — he sits in the East
// Hall Corner for a stretch this long and then either takes you or gives up, and
// CAM 4B is the only thing that will tell you which way it went.
const FREDDY_HOLD_MIN = 10.0;
const FREDDY_HOLD_MAX = 30.0;

// The four regular scares are animated .webp lunges — 25fps, 0.44s to 1.24s,
// looping. They are set as a CSS background rather than drawn to the canvas
// because drawImage would freeze them on frame 0, and frame 0 of the Freddy and
// Foxy ones is an empty office: the whole scare is in the frames after it.
// The scream outlives the picture and carries on over the GAME OVER card.
const SCARE = {
  bonnie: { img: 'images/s1-bonnie-jumpscare.webp',   sfx: 'audio/s1-scream.ogg',         who: 'Bonnie'        },
  chica:  { img: 'images/s1-chica-jumpscare.webp',    sfx: 'audio/s1-scream.ogg',         who: 'Chica'         },
  freddy: { img: 'images/s1-freddy-jumpscare.webp',   sfx: 'audio/s1-scream.ogg',         who: 'Freddy'        },
  foxy:   { img: 'images/s1-foxy-jumpscare.webp',     sfx: 'audio/s1-scream.ogg',         who: 'Foxy'          },
  // Sparky (Custom Night only) dies as a VIDEO: `vid` plays fullscreen with its
  // own soundtrack on every skin, exactly like an anime mp4 scare (kill() in
  // game1.js). The plate and scream are the fallback if the clip cannot play.
  sparky: { img: 'images/s1-ecorner-sparky.webp',     sfx: 'audio/s1-scream.ogg',         who: 'Sparky',
            vid: 'video/s1-sparky-jumpscare.mp4' },
  // Freddy has two. This one ends the power-out sequence, and he rises up out of
  // the dark for it rather than swinging in from the office door.
  powerout:{img: 'images/s1-powerout-jumpscare.webp', sfx: 'audio/s1-scream.ogg',         who: 'Freddy'        },
  // hold:'audio' keeps hers on screen for the whole scream instead of the flat
  // second the others get. SPACE cuts it short.
  golden: { img: 'images/s1-golden-jumpscare.webp',   sfx: 'audio/s1-golden-scream.ogg',  who: 'Golden Freddy',
            hold: 'audio', bright: true }
};
const SCARE_SECS = 1.0;        // how long a plain scare holds before GAME OVER
let scareSeq = 0;              // bumped per death to force the animation to frame 0

// CAM 1A is a real photo set rather than a drawn room: which frame shows depends
// on who is still standing on the Show Stage. Freddy leaves on his own clock —
// he no longer waits for Bonnie and Chica — so the stage can be seen with him
// gone and the two of them still up there (noFreddy). The two frames that do
// not exist yet are Bonnie-alone and Chica-alone; stageImage() in game1.js says
// what stands in for them.
const STAGE_IMGS = {
  all:        'images/s1-stage-all.webp',          // Bonnie + Chica + Freddy
  noBonnie:   'images/s1-stage-no-bonnie.webp',    // Chica + Freddy
  noChica:    'images/s1-stage-no-chica.webp',     // Bonnie + Freddy
  noFreddy:   'images/s1-stage-no-freddy.webp',    // Bonnie + Chica
  freddyOnly: 'images/s1-stage-freddy-only.webp',  // Freddy alone
  empty:      'images/s1-stage-empty.webp'         // stage cleared
};
const preload = map => {
  const out = {};
  // Through the anime layer: default file when the theme is off, the
  // images/anime/ twin (with per-file fallback) when it is on.
  for (const k in map) out[k] = loadImg(map[k]);
  return out;
};
const STAGE = preload(STAGE_IMGS);

// CAM 1B (Dining Area) is a photo set too, keyed on who is standing in it.
// Freddy is picky about walking in here — see the gate in update().
const DINE_IMGS = {
  all:         'images/s1-dine-all.webp',           // Bonnie + Chica + Freddy
  bonnieChica: 'images/s1-dine-bonnie-chica.webp',  // Bonnie + Chica
  bonnie:      'images/s1-dine-bonnie.webp',        // Bonnie
  chica:       'images/s1-dine-chica.webp',         // Chica
  freddy:      'images/s1-dine-freddy.webp',        // Freddy
  empty:       'images/s1-dine-empty.webp'          // nobody
};
const DINE = preload(DINE_IMGS);

// CAM 3 (Backstage). Bonnie is the only one routed through this room, so it is
// simply "Bonnie is here" or "Bonnie is not".
const BACK_IMGS = {
  bonnie: 'images/s1-backstage-bonnie.webp',
  sparky: 'images/s1-backstage-sparky.webp',   // Sparky, where he first appears (Custom Night)
  endo:   'images/s1-backstage-endo.webp',     // Endo 01 up off the table (Custom Night)
  endoGone: 'images/s1-backstage-endo-gone.webp', // ...and the bare table while he is loose in the building
  empty:  'images/s1-backstage-empty.webp'
};
const BACK = preload(BACK_IMGS);

// CAM 1C (Pirate Cove). Foxy has exactly two phases behind the curtain; the
// third step is him leaving, which starts the FOXY_WINDOW countdown.
const COVE_IMGS = {
  closed: 'images/s1-cove-closed.webp',   // stage 0 — curtain shut, OUT OF ORDER
  phase1: 'images/s1-cove-phase1.webp',   // stage 1 — peeking out
  phase2: 'images/s1-cove-phase2.webp',   // stage 2 — most of the way out
  gone:   'images/s1-cove-gone.webp'      // stage 3 — cove empty, he is on his way
};
const COVE = preload(COVE_IMGS);

// Seconds between Foxy leaving the cove and reaching the left door.
const FOXY_WINDOW = 3.0;
// ...and how far into that run he becomes visible in the West Hall.
const FOXY_SPRINT_AT = 1.5;
// Watching CAM 1C does more than stall him: hold the camera on him this long
// and he backs up a whole phase. Twice over walks him all the way back in.
// Was 10s until 2026-08-01.
const FOXY_STARE = 6;
// What a closed left door costs when he slams into it. Flat, every time — it used
// to climb with each block, which quietly made a night that answered him
// correctly more expensive than one that did not.
const FOXY_DOOR_COST = 5;
// His cue, on the phase where he is one step from running.
const FOXY_SFX = 'audio/s1-foxy-song.mp3';

/* Freddy's laugh, on every step he takes. He is the only one of the four whose
   movement is announced by name — Bonnie and Chica get the anonymous footstep,
   and Foxy gets a cue only on the phase before he runs — which is what makes
   the laugh worth having: it is the one sound in the game that tells you WHO
   moved rather than that something did. See the walker loop in update().

   No Sound.level() call, and that is measured rather than assumed: it sits at
   -19.2 dBFS RMS against s1-foxy-song.mp3's -19.1, so it is already mixed with
   the other "he is coming" cue in this game and needs no correction. */
const FREDDY_LAUGH = 'audio/s1-freddy-laugh.mp3';

// CAM 2A (West Hall). Foxy mid-sprint outranks Bonnie — he is the emergency.
const WEST_IMGS = {
  empty:  'images/s1-westhall-empty.webp',
  bonnie: 'images/s1-westhall-bonnie.webp',
  sparky: 'images/s1-westhall-sparky.webp',    // Custom Night
  endo:   'images/s1-westhall-endo.webp',      // Custom Night
  foxy:   'images/s1-westhall-foxy.webp'
};
const WEST = preload(WEST_IMGS);

// CAM 2B (West Hall Corner). Golden Freddy outranks Bonnie here for the same
// reason Foxy outranks her in 2A: she is the thing you have seconds to answer,
// and the left hall light still tells you about Bonnie.
const WCORNER_IMGS = {
  empty:  'images/s1-wcorner-empty.webp',
  bonnie: 'images/s1-wcorner-bonnie.webp',   // Bonnie, one room from your left door
  sparky: 'images/s1-wcorner-sparky.webp',   // Sparky, ten seconds from your left door (Custom Night)
  endo:   'images/s1-wcorner-endo.webp',     // Endo 01, eight seconds from taking your doors (Custom Night)
  golden: 'images/s1-wcorner-golden.webp'    // Golden Freddy, waiting to be noticed
};
const WCORNER = preload(WCORNER_IMGS);

// CAM 4A (East Hall). Only Chica and Freddy come down this side, and the
// one-per-room rule (see roomTaken) means they can never both be standing here,
// so three frames cover it.
const EAST_IMGS = {
  empty:  'images/s1-easthall-empty.webp',
  chica:  'images/s1-easthall-chica.webp',
  freddy: 'images/s1-easthall-freddy.webp',
  sparky: 'images/s1-easthall-sparky.webp'     // Custom Night
};
const EAST = preload(EAST_IMGS);

// CAM 4B (East Hall Corner) — the last room before your right door. Same
// one-per-room rule as 4A, so again three frames are the whole set.
const ECORNER_IMGS = {
  empty:  'images/s1-ecorner-empty.webp',
  chica:  'images/s1-ecorner-chica.webp',    // Chica, one room from your right door
  freddy: 'images/s1-ecorner-freddy.webp',   // Freddy grinning under the rules poster
  sparky: 'images/s1-ecorner-sparky.webp'    // Sparky, ten seconds from your right door (Custom Night)
};
const ECORNER = preload(ECORNER_IMGS);

// CAM 5 (Kitchen) never shows a picture — who is in there is told entirely by
// what you hear, so these are real recordings rather than the synth.
const KITCHEN_SFX = {
  chica:  'audio/s1-kitchen-chica.mp3',
  freddy: 'audio/s1-kitchen-freddy.ogg'
};

/* ---- the office itself -------------------------------------------------- */

// One full-room photo per lighting state. Turning a hall light on re-lights the
// whole room, so these are swaps rather than patches over a doorway.
const OFFICE_IMGS = {
  idle:   'images/s1-office.webp',
  lightL: 'images/s1-office-lightL.webp',
  lightR: 'images/s1-office-lightR.webp',
  bonnie: 'images/s1-office-bonnie.webp',   // left light + Bonnie in the doorway
  chica:  'images/s1-office-chica.webp',    // right light + Chica in the doorway
  golden: 'images/s1-office-golden.webp',   // Golden Freddy sitting in the room with you
  sparky: 'images/s1-office-sparky.webp',   // Sparky standing in the room with you (Custom Night)
  endo:   'images/s1-office-endo.webp'      // Endo 01 holding both button panels (Custom Night)
};
const OFFICE = preload(OFFICE_IMGS);

// The power-out sequence gets real photos rather than a drawn stand-in: the
// office with everything dead, then Freddy lit up in the left doorway.
const BLACKOUT_IMGS = {
  dark:   'images/s1-blackout.webp',
  freddy: 'images/s1-blackout-freddy.webp'
};
const BLACKOUT = preload(BLACKOUT_IMGS);

const POWEROUT_SFX = 'audio/s1-powerout.mp3';   // one-shot when the lights die
const MUSICBOX_SFX = 'audio/s1-musicbox.ogg';   // Freddy stays for exactly its length
const BLACK_DARK_SECS = 15;     // dead, empty office before he shows up
const BLACK_GAP_SECS  = 2;      // solid black between the music box and the scare
const MUSICBOX_SILENT = 20;     // how long he holds if the box never plays at all

/* ---- Golden Freddy ------------------------------------------------------
   She is the only one who does not walk a route. She simply turns up on CAM 2B,
   waits to be seen, and lets herself into the office if she is not. The radio
   jammer is the only thing that sends her back, and it only works with the
   monitor down — so answering her costs you the cameras and the power both. */
const GOLDEN_SFX     = 'audio/s1-golden-office.mp3';  // plays once she is in the room
const GOLDEN_NOTICE  = 5;      // seconds on camera before she walks in unnoticed
const GOLDEN_JAM_MIN = 2.5;    // jammer seconds needed to push her back out...
const GOLDEN_JAM_MAX = 5.0;    // ...rolled fresh each visit, so you must re-check
const GOLDEN_OFFICE_SILENT = 8;// how long she sits there if the mp3 never plays

// Surviving to 6 AM. The card holds for exactly as long as the cue runs.
const SIXAM_SFX  = 'audio/s1-6am.mp3';
const SIXAM_CEIL = 30;         // ...unless the cue never plays, then move on anyway

const BTN_IMGS = {
  Loff: 'images/s1-btn-l-off.webp',  Llight: 'images/s1-btn-l-light.webp',
  Ldoor:'images/s1-btn-l-door.webp', Lboth:  'images/s1-btn-l-both.webp',
  Roff: 'images/s1-btn-r-off.webp',  Rlight: 'images/s1-btn-r-light.webp',
  Rdoor:'images/s1-btn-r-door.webp', Rboth:  'images/s1-btn-r-both.webp'
};
const BTNS = preload(BTN_IMGS);

// The source door art is a looping close-then-open cycle; build_office.py sliced
// out just the 16 closing frames into a horizontal strip, so the game can drive
// it to a frame and hold there instead of cycling forever.
const DOOR_FRAMES = 16;
const DOOR_FPS = 34;               // ~0.45s to roll shut
const DOOR_SHEET = {
  L: { img: preload({ i: 'images/s1-door-l.webp' }).i, fw: 178, x: 0    },
  R: { img: preload({ i: 'images/s1-door-r.webp' }).i, fw: 198, x: 1082 }
};

// Button panels sit on the wall pillar beside each doorway, clear of both the
// closed door and of Bonnie/Chica when they show up.
const PANEL = {
  L: { x: 234, y: 180, w: 72, h: 193 },
  R: { x: 996, y: 180, w: 72, h: 193 }
};
const DOOR_SPLIT = 0.52;           // top of the panel is DOOR, bottom is LIGHT

// Camera order matters: index+1 is the number key that selects it.
const CAMS = [
  { id: '1A', name: 'Show Stage'      },
  { id: '1B', name: 'Dining Area'     },
  { id: '1C', name: 'Pirate Cove'     },
  { id: '2A', name: 'West Hall'       },
  { id: '2B', name: 'W. Hall Corner'  },
  { id: '3',  name: 'Backstage'       },
  { id: '4A', name: 'East Hall'       },
  { id: '4B', name: 'E. Hall Corner'  },
  { id: '5',  name: 'Kitchen'         }
];
const camIndex = id => CAMS.findIndex(c => c.id === id);

// Walking routes. Last entry is the room they strike your door from.
// Freddy takes the same east-side path as Chica, Kitchen included — which is why
// the one-per-room rule below matters: they queue up behind each other.
const ROUTES = {
  bonnie: ['1A', '3',  '1B', '2A', '2B'],
  chica:  ['1A', '1B', '5',  '4A', '4B'],
  freddy: ['1A', '1B', '5',  '4A', '4B']
};
const SIDE = { bonnie: 'L', chica: 'R', freddy: 'R' };

// Freddy and Chica never stand in the same room. The Show Stage and the Dining
// Area are the only rooms big enough for both, so everywhere else whoever got
// there first holds it until they move on. That is what keeps the CAM 4A art
// down to three frames and the Kitchen down to one sound at a time.
const SHAREABLE = ['1A', '1B'];

/* ---- Sparky (Custom Night only) -----------------------------------------
   Appears in Backstage, takes either hall to its corner, and strikes from
   whichever door that is. See updateSparky() in game1.js. */
const SPARKY_CORNER_SECS = 10;   // at a corner this long, then the door decides
const SPARKY_OFFICE_SECS = 45;   // in the office this long, then he takes you

/* ---- Endo 01 (Custom Night only) ----------------------------------------
   Appears in Backstage, walks the west side to its corner, and takes your
   doors if the left one is open. See updateEndo() in game1.js. */
const ENDO_CORNER_SECS = 8;      // at the corner this long, then the left door decides

const HOUR_SECS = 50;          // 6 hours -> a 5 minute night
const DRAIN = { door: 0.22, light: 0.16, monitor: 0.09, jammer: 1.0 };

/* --------------------------------------------------------------- storage */

// `save` is the live progress: which nights are open and beaten, per game.
// The game boots with a blank one and NOTHING is written anywhere until a
// named save is opened from the Users button (users.js) — then `save` IS
// that save's progress and persist() writes it back. With no game loaded,
// persist() is a no-op: progress lasts until the page closes, and that is
// the whole point. (The old anonymous darknights.save.v1 key is left alone
// and no longer read.)
const freshProgress = () => ({ s1: { unlocked: 1, beaten: [] } });
let save = freshProgress();

function persist() {
  if (typeof usersPersist === 'function') usersPersist();
}
function unlockedFor(sid)  { return (save[sid] && save[sid].unlocked) || 1; }
function beatenFor(sid)    { return (save[sid] && save[sid].beaten)   || []; }
function nextNight(sid) {
  const beaten = beatenFor(sid);
  for (let n = 1; n <= 5; n++) if (!beaten.includes(n)) return Math.min(n, unlockedFor(sid));
  return 5;
}
function markBeaten(sid, n) {
  save[sid] = save[sid] || { unlocked: 1, beaten: [] };
  if (!save[sid].beaten.includes(n)) save[sid].beaten.push(n);
  save[sid].unlocked = Math.max(save[sid].unlocked, Math.min(n + 1, 5));
  persist();
}

