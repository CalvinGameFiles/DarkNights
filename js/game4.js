"use strict";
/* ======================================================================
   GAME 4 — BAD DREAMS

   No office. A child's bedroom with a left door, a right door, a closet in
   front and a bed behind, and you can only ever be looking at ONE of those
   four. Everything in this game is a consequence of that: the thing you are
   not looking at is the thing that is moving.

   The flashlight is the only tool, and it is a different tool depending on
   who it lands on. On most of the cast it is a threat that pushes them back.
   On Bonnie and Chica AT the door it is how you die. Learning which is which
   by ear — the breathing — is the whole game.

   A tablet by the down arrow opens eight house cameras. The cameras are not
   safety: Freddy has to be pushed back through them by hand, and every second
   spent on them is a second not spent at a door.

   Layout of this module matches Games 1-3: constants, then state, then one
   updater per character, then update, then draw, then input, then the GAMES
   entry at the bottom. Nothing here reaches into another season.
   ====================================================================== */

const S4_HOUR_SECS = 50;              // 6 AM after just over four minutes

/* ---- the house --------------------------------------------------------
   Numbered the way the player reads them on the tablet, 1 at the top. The
   order in this array IS the button order, so CAM 1 sits top-left. */
const S4_CAMS = [
  { id: '1', name: 'Second Floor'  },   // looking down the stairs
  { id: '2', name: 'Living Room'   },
  { id: '3', name: 'Basement'      },
  { id: '4', name: 'Kitchen'       },
  { id: '5', name: 'Front Door'    },   // inside, looking at it
  { id: '6', name: 'Side Of House' },   // the high camera over the field
  { id: '7', name: 'Back Yard'     },
  { id: '8', name: 'Front Yard'    }
];
const s4CamIndex = id => S4_CAMS.findIndex(c => c.id === id);

// The four things you can be looking at. 'closet' is straight ahead, 'bed' is
// behind you, and the two doors are to either side.
const S4_FACES = ['left', 'right', 'closet', 'bed'];

/* ---- real camera art ---------------------------------------------------
   CAM 6 is photographed, and unlike any camera in Game 3 its plate depends on
   the WHOLE set of who is standing in it rather than on one occupant: three of
   them can share the field, so the combinations are shot rather than composited.
   That is eight plates for the ordinary cast plus one for Night 6.

   Mangle is the exception that keeps the count at eight instead of sixteen. She
   never shares this camera — she will not walk into it while anyone else is
   there, and while she is there nobody else walks in — so there is no
   'mangle-with-anyone' plate to shoot. The one thing that ignores her is
   Freddy, who steps straight past CAM 6 and is not seen on it at all.
   Both halves of that live in s4Cam6Gate.

   The plates are 1000x747 against a 944x576 feed, so they are fitted whole with
   bars rather than cropped: the animatronics stand at the edges of this frame —
   Chica against the house on the left, Freddy out in the corn on the right — and
   filling the width would cut off whoever is furthest out. */
const S4_CAM6_PLATES = {
  empty:           'images/s4-cam6-empty.webp',
  bonnie:          'images/s4-cam6-bonnie.webp',
  chica:           'images/s4-cam6-chica.webp',
  freddy:          'images/s4-cam6-freddy.webp',
  'bonnie-chica':  'images/s4-cam6-bonnie-chica.webp',
  'chica-freddy':  'images/s4-cam6-chica-freddy.webp',
  'bonnie-freddy': 'images/s4-cam6-bonnie-freddy.webp',
  all:             'images/s4-cam6-all.webp',
  // Mangle is here on her own and never beside anybody — s4Cam6Gate holds the
  // rest of the cast out of the field while she is in it — so this one plate
  // completes the camera. The set has no holes left to fall through.
  mangle:          'images/s4-cam6-mangle.webp'
};
const S4_CAM6 = preload(S4_CAM6_PLATES);

// Which of those plates the feed is in right now. Nightmare owns the frame on
// Night 6 — he is the only thing on the cameras then, so nothing can share it.
function s4Cam6Key(g) {
  if (g.nightmare.at === 'cam' && g.nightmare.cam === '6') return 'nightmare';
  const on = n => g.who[n] && g.who[n].at === 'cam' && g.who[n].cam === '6';
  if (on('mangle')) return 'mangle';
  const b = on('bonnie'), c = on('chica'), f = on('freddy');
  if (b && c && f) return 'all';
  if (b && c) return 'bonnie-chica';
  if (c && f) return 'chica-freddy';
  if (b && f) return 'bonnie-freddy';
  if (b) return 'bonnie';
  if (c) return 'chica';
  if (f) return 'freddy';
  return 'empty';
}

/* Whether `name` may step into CAM 6 this tick, and what to do if not.
     'ok'   — walk in
     'wait' — stay where you are and try again next step
     'skip' — go straight past it, never seen on this camera
   Mangle has the field to herself in both directions. Freddy is the one who
   does not queue for her: he skips the camera entirely, which is why he can
   vanish from the tablet for a whole step and turn up further down the house. */
function s4Cam6Gate(g, name) {
  const on = n => g.who[n] && g.who[n].at === 'cam' && g.who[n].cam === '6';
  if (name === 'mangle') {
    return ['bonnie', 'chica', 'freddy', 'fredbear'].some(on) ? 'wait' : 'ok';
  }
  if (!on('mangle')) return 'ok';
  return name === 'freddy' ? 'skip' : 'wait';
}

/* ---- CAM 1, the Second Floor ------------------------------------------
   The top of the stairs, and the last camera on the path for everyone who
   reaches it: Bonnie, Chica, Freddy, Mangle and Fredbear all end here before
   the halls. Foxy is the one who never climbs them — his route stops in the
   basement — so he has no plate on this camera and never needs one.

   Mangle is the reason this set is nine rather than eighteen. She comes up here
   like the rest of them, but the camera looks down the stairwell from above and
   she travels along the ceiling behind it, so there is no angle on which she
   could appear: the room photographs identically whether she is in it or not.
   s4Cam1Key therefore does not consult her at all, which is not a missing plate
   but the correct picture — the same reasoning that drops Chica behind Foxy on
   CAM 8, and it is worth knowing as a player that this camera cannot clear her.

   With Mangle invisible and Fredbear alone, what is left is every combination of
   the other three, and all eight of those are shot. This is the only photographed
   camera that needs no compatibility rule: nothing here refuses anybody except
   Fredbear, so Bonnie, Chica and Freddy pile up on the landing freely. */
const S4_CAM1_PLATES = {
  empty:                  'images/s4-cam1-empty.webp',
  bonnie:                 'images/s4-cam1-bonnie.webp',
  chica:                  'images/s4-cam1-chica.webp',
  freddy:                 'images/s4-cam1-freddy.webp',
  'bonnie-chica':         'images/s4-cam1-bonnie-chica.webp',
  'bonnie-freddy':        'images/s4-cam1-bonnie-freddy.webp',
  'chica-freddy':         'images/s4-cam1-chica-freddy.webp',
  'bonnie-chica-freddy':  'images/s4-cam1-bonnie-chica-freddy.webp',
  fredbear:               'images/s4-cam1-fredbear.webp'
  // No 'nightmare', the same as CAM 2 and for the same reason: Night 6 is
  // getting its own treatment on both of these later. The key still resolves,
  // finds nothing and drops through to the drawn feed, which paints him.
};
const S4_CAM1 = preload(S4_CAM1_PLATES);

// Bonnie on the landing at the left, Chica over the banister at the right,
// Freddy down in the stairwell. Mangle is deliberately absent from the join —
// see the note above; she is on this camera and simply cannot be photographed.
function s4Cam1Key(g) {
  if (g.nightmare.at === 'cam' && g.nightmare.cam === '1') return 'nightmare';
  const on = n => g.who[n] && g.who[n].at === 'cam' && g.who[n].cam === '1';
  if (on('fredbear')) return 'fredbear';
  return ['bonnie', 'chica', 'freddy'].filter(on).join('-') || 'empty';
}

/* Fredbear owns the landing outright, the same as the back yard and the
   basement. Mangle is listed here even though she never shows up in the
   picture: the rule is about who is standing in the room, not about who can be
   seen, and Fredbear sharing with an invisible Mangle would still be him
   sharing. Freddy does not get his CAM 2 'skip' here — CAM 1 is the end of
   everybody's path, so there is no room beyond it to step into. */
function s4Cam1Gate(g, name) {
  const on = n => g.who[n] && g.who[n].at === 'cam' && g.who[n].cam === '1';
  if (name === 'fredbear') {
    return ['bonnie', 'chica', 'freddy', 'mangle'].some(on) ? 'wait' : 'ok';
  }
  return on('fredbear') ? 'wait' : 'ok';
}

/* ---- CAM 2, the Living Room -------------------------------------------
   The junction of the whole house: all six of the cast route through it, and
   for four of them it is the last camera before the halls. Sixty-four occupancy
   states if anyone could stand anywhere, which is not a set anybody is going to
   shoot — so this camera works the other way round from every other one. The
   fifteen plates are the truth, and the AI is held to them.

   S4_CAM2_PAIRS below is that truth written down: who is willing to share the
   living room with whom. A character may step in only if EVERY one already
   standing there is on their list, which leaves exactly the fifteen states that
   have been photographed — six of them alone, six pairs, two trios and the
   empty room. Nothing else can happen, so nothing else needs a plate.

   The trios are the two that fall out of the pairs rather than a rule of their
   own: Mangle shares with Bonnie, Chica and Freddy, so Bonnie-Mangle-Freddy and
   Chica-Mangle-Freddy compose. Foxy-Mangle-Freddy does not, because Foxy and
   Mangle do not share at all, and Bonnie-Chica-anything does not either. */
const S4_CAM2_PAIRS = {
  bonnie:   ['freddy', 'mangle'],
  chica:    ['freddy', 'mangle'],
  foxy:     ['freddy'],
  freddy:   ['bonnie', 'chica', 'foxy', 'mangle'],
  mangle:   ['bonnie', 'chica', 'freddy'],
  // Fredbear shares with nobody, the same as on CAMs 3 and 7. An empty list
  // gives both halves of that at once: he waits for anyone standing here, and
  // since he is on nobody else's list, everyone waits for him.
  fredbear: []
};

const S4_CAM2_PLATES = {
  empty:                  'images/s4-cam2-empty.webp',
  bonnie:                 'images/s4-cam2-bonnie.webp',
  chica:                  'images/s4-cam2-chica.webp',
  foxy:                   'images/s4-cam2-foxy.webp',
  freddy:                 'images/s4-cam2-freddy.webp',
  mangle:                 'images/s4-cam2-mangle.webp',
  'bonnie-freddy':        'images/s4-cam2-bonnie-freddy.webp',
  'chica-freddy':         'images/s4-cam2-chica-freddy.webp',
  'foxy-freddy':          'images/s4-cam2-foxy-freddy.webp',
  'mangle-freddy':        'images/s4-cam2-mangle-freddy.webp',
  'bonnie-mangle':        'images/s4-cam2-bonnie-mangle.webp',
  'chica-mangle':         'images/s4-cam2-chica-mangle.webp',
  'bonnie-mangle-freddy': 'images/s4-cam2-bonnie-mangle-freddy.webp',
  'chica-mangle-freddy':  'images/s4-cam2-chica-mangle-freddy.webp',
  fredbear:               'images/s4-cam2-fredbear.webp'
  // No 'nightmare' here, and that is deliberate rather than a hole: Night 6 is
  // getting its own treatment on this camera later. s4Cam2Key still returns the
  // key, finds nothing, and drops through to the drawn feed — which paints his
  // silhouette — so the room stays honest until the plate arrives.
};
const S4_CAM2 = preload(S4_CAM2_PLATES);

/* The order here IS the filename order: whoever is on the left of the room
   first, then Mangle at the window, then Freddy in the dark on the right. */
function s4Cam2Key(g) {
  if (g.nightmare.at === 'cam' && g.nightmare.cam === '2') return 'nightmare';
  const on = n => g.who[n] && g.who[n].at === 'cam' && g.who[n].cam === '2';
  if (on('fredbear')) return 'fredbear';
  return ['bonnie', 'chica', 'foxy', 'mangle', 'freddy'].filter(on).join('-') || 'empty';
}

/* Whether `name` may step into the living room this tick. Unlike CAMs 3, 6 and
   7 there is no single owner of the room — the question is asked against every
   character already standing in it, and one refusal is enough.

   No 'skip' branch. A character held out of CAM 2 has to keep the step rather
   than lose it: for Bonnie, Chica and Mangle the room is second to last on the
   path, so skipping it would walk them straight into the halls a whole camera
   early and out of the player's sight. */
function s4Cam2Gate(g, name) {
  const on = n => g.who[n] && g.who[n].at === 'cam' && g.who[n].cam === '2';
  const shares = S4_CAM2_PAIRS[name] || [];
  for (const other in g.who) {
    if (other === name || !on(other)) continue;
    if (!shares.includes(other)) {
      // Freddy walks past rather than queues, exactly as he walks past Mangle on
      // CAM 6, and here it is load-bearing rather than flavour. The only thing
      // that can refuse him in this room is Fredbear — he shares with everyone
      // else — and if he QUEUED for Fredbear the house would lock solid:
      // Fredbear leaves CAM 2 by way of CAM 3, and CAM 3 is where Freddy would
      // be standing; Freddy leaves CAM 3 by way of CAM 2, and CAM 2 is where
      // Fredbear is. Each holds the only room the other can move into. Letting
      // Freddy step past is what keeps that pair from being a dead end.
      return name === 'freddy' ? 'skip' : 'wait';
    }
  }
  return 'ok';
}

/* ---- CAM 3, the Basement ----------------------------------------------
   The end of the line for two of the cast and the middle of it for a third:
   Foxy finishes his route here, Freddy passes through on his way to the second
   floor, and Fredbear stops here between the back yard and the stairs. Bonnie,
   Chica and Mangle never come down, so six plates — the four occupancy states
   the two of them can make, Fredbear alone, and Nightmare — cover the room
   completely with nothing left over.

   Fredbear alone is the rule here for the same reason it is on CAM 7: he owns
   the basement outright (see s4Cam3Gate), so there is no Fredbear-and-anyone
   state to shoot. That is what keeps this at six plates instead of eight.

   The plates are 1000x747 against a 944x576 feed and are fitted whole with bars
   like CAM 6's and CAM 8's. Freddy stands hard against the right edge, up on the
   crates by the shelving, so filling the width would cut him out of frame. */
const S4_CAM3_PLATES = {
  empty:         'images/s4-cam3-empty.webp',
  foxy:          'images/s4-cam3-foxy.webp',
  freddy:        'images/s4-cam3-freddy.webp',
  'foxy-freddy': 'images/s4-cam3-foxy-freddy.webp',
  fredbear:      'images/s4-cam3-fredbear.webp'
};
const S4_CAM3 = preload(S4_CAM3_PLATES);

function s4Cam3Key(g) {
  if (g.nightmare.at === 'cam' && g.nightmare.cam === '3') return 'nightmare';
  const on = n => g.who[n] && g.who[n].at === 'cam' && g.who[n].cam === '3';
  // Fredbear is a plate on his own rather than one more name in the join below,
  // exactly as on CAM 7: the gate guarantees he is never standing here beside
  // anybody, so 'fredbear' and the Foxy/Freddy states cannot overlap.
  if (on('fredbear')) return 'fredbear';
  return ['foxy', 'freddy'].filter(on).join('-') || 'empty';
}

/* Fredbear has the basement to himself in both directions, the same way he has
   the back yard: he will not step down here while anyone is in the room, and
   nobody steps down while he is. Without this the two of them could share the
   camera, and 'fredbear-foxy' is a state with no plate behind it.

   No 'skip' here either — nothing walks past Fredbear, on this camera or on
   CAM 7. Foxy and Freddy simply queue and try again next step. */
function s4Cam3Gate(g, name) {
  const on = n => g.who[n] && g.who[n].at === 'cam' && g.who[n].cam === '3';
  if (name === 'fredbear') return ['foxy', 'freddy'].some(on) ? 'wait' : 'ok';
  return on('fredbear') ? 'wait' : 'ok';
}

/* ---- CAM 4, the Kitchen ------------------------------------------------
   Chica, Freddy and Mangle all route through the kitchen, but only two of them
   are ever PHOTOGRAPHED in it: Chica takes the camera with her. While she is in
   there the feed is dead and s4DrawCams paints POOR CONNECTION over it instead,
   so there is no Chica plate and no combination containing her — which is why
   five plates cover a room three of them walk through.

   What she leaves behind instead is a sound. See S4_KITCHEN_SFX below. */
const S4_CAM4_PLATES = {
  empty:           'images/s4-cam4-empty.webp',
  freddy:          'images/s4-cam4-freddy.webp',
  mangle:          'images/s4-cam4-mangle.webp',
  'freddy-mangle': 'images/s4-cam4-freddy-mangle.webp'
};
const S4_CAM4 = preload(S4_CAM4_PLATES);

// Chica is deliberately not consulted here. If she is in the kitchen the feed
// never reaches a plate at all — the POOR CONNECTION branch in s4DrawCams runs
// first and wins, whoever else is standing in the room.
function s4Cam4Key(g) {
  if (g.nightmare.at === 'cam' && g.nightmare.cam === '4') return 'nightmare';
  const on = n => g.who[n] && g.who[n].at === 'cam' && g.who[n].cam === '4';
  return ['freddy', 'mangle'].filter(on).join('-') || 'empty';
}

/* The oven, running the whole time Chica is in the kitchen. It replaces the
   synthesised jammer buzz this used to borrow from Game 1, which was a stand-in
   and sounded like one.

   It is a real file on a fileLoop rather than a synth loop, which also hands the
   pause menu to the shell for free: the cached <audio> lives in Sound's cache,
   so holdFiles/resumeFiles catch it and stopFiles kills it on a death, a win or
   a quit without any of those needing to know it exists. */
const S4_KITCHEN_SFX = 'audio/s4-kitchen-chica.ogg';
Sound.load(S4_KITCHEN_SFX);

/* ---- CAM 5, the Front Door ---------------------------------------------
   The quietest photographed camera: Bonnie and Freddy are the only two whose
   routes touch it, so four occupancy states plus Nightmare is the whole set and
   there is nothing to fall back to.

   No gate here. The two of them stand in opposite halves of the frame — Bonnie
   filling the left with his face against the lens, Freddy a pair of eyes and a
   reaching hand out of the dark doorway on the right — so they compose, and the
   both-of-them plate is a real photograph rather than a compromise. */
const S4_CAM5_PLATES = {
  empty:           'images/s4-cam5-empty.webp',
  bonnie:          'images/s4-cam5-bonnie.webp',
  freddy:          'images/s4-cam5-freddy.webp',
  'bonnie-freddy': 'images/s4-cam5-bonnie-freddy.webp'
};
const S4_CAM5 = preload(S4_CAM5_PLATES);

function s4Cam5Key(g) {
  if (g.nightmare.at === 'cam' && g.nightmare.cam === '5') return 'nightmare';
  const on = n => g.who[n] && g.who[n].at === 'cam' && g.who[n].cam === '5';
  return ['bonnie', 'freddy'].filter(on).join('-') || 'empty';
}

/* ---- CAM 7, the Back Yard ----------------------------------------------
   Four of the cast route through here — Chica, Freddy, Mangle and Fredbear —
   and Bonnie and Foxy never do, so ten plates cover this camera completely with
   nothing left over: every combination of the first three, Fredbear alone, and
   Nightmare for Night 6.

   Fredbear alone is not a gap in the set, it is the rule. He owns the back yard
   outright (see s4Cam7Gate), so there is no Fredbear-and-anyone state to shoot.
   That is also why this is the only photographed camera with no missing key. */
const S4_CAM7_PLATES = {
  empty:                 'images/s4-cam7-empty.webp',
  chica:                 'images/s4-cam7-chica.webp',
  freddy:                'images/s4-cam7-freddy.webp',
  mangle:                'images/s4-cam7-mangle.webp',
  'chica-freddy':        'images/s4-cam7-chica-freddy.webp',
  'chica-mangle':        'images/s4-cam7-chica-mangle.webp',
  'freddy-mangle':       'images/s4-cam7-freddy-mangle.webp',
  'chica-freddy-mangle': 'images/s4-cam7-chica-freddy-mangle.webp',
  fredbear:              'images/s4-cam7-fredbear.webp'
};
const S4_CAM7 = preload(S4_CAM7_PLATES);

function s4Cam7Key(g) {
  if (g.nightmare.at === 'cam' && g.nightmare.cam === '7') return 'nightmare';
  const on = n => g.who[n] && g.who[n].at === 'cam' && g.who[n].cam === '7';
  // Fredbear is a plate on his own rather than one more name in the join below,
  // because the gate guarantees he is never standing here beside anybody.
  if (on('fredbear')) return 'fredbear';
  return ['chica', 'freddy', 'mangle'].filter(on).join('-') || 'empty';
}

/* Fredbear has the back yard to himself in both directions: he will not step
   into it while anyone is there, and nobody steps into it while he is.

   Same shape as s4Cam6Gate, and deliberately without its 'skip'. On CAM 6
   Freddy walks straight past Mangle; nothing walks past Fredbear, so every
   other member of the cast simply queues and tries again next step. */
function s4Cam7Gate(g, name) {
  const on = n => g.who[n] && g.who[n].at === 'cam' && g.who[n].cam === '7';
  if (name === 'fredbear') {
    return ['chica', 'freddy', 'mangle'].some(on) ? 'wait' : 'ok';
  }
  return on('fredbear') ? 'wait' : 'ok';
}

/* The five cameras that can refuse an arrival. Everywhere else is always 'ok',
   and s4Step asks through here so it does not grow a branch per camera. */
function s4CamGate(g, name, cam) {
  if (cam === '1') return s4Cam1Gate(g, name);
  if (cam === '2') return s4Cam2Gate(g, name);
  if (cam === '3') return s4Cam3Gate(g, name);
  if (cam === '6') return s4Cam6Gate(g, name);
  if (cam === '7') return s4Cam7Gate(g, name);
  return 'ok';
}

/* ---- CAM 8, the Front Yard --------------------------------------------
   The second photographed camera, and the busiest one in the house: Foxy,
   Freddy and Mangle all START here, and Chica walks through on her way round
   the back, so it is the one feed that can hold four of them at once.

   Unlike CAM 6 there is no gate — nobody queues for this camera — so the
   plates are shot per combination the same way, and the key is just the cast
   list joined with dashes. Each of the four stands in his own part of the
   frame, which is what makes the combinations compositable at all: Freddy up
   on the porch roof at the left, Mangle strung up the tall pine behind, Chica
   out in the grass by the wrecked car, and Foxy right up against the lens.

   The plates are 1000x747 like CAM 6's and are fitted whole into the 944-wide
   feed for the same reason: Freddy sits hard against the left edge and the car
   against the right, so filling the width would cut one of them off. */
const S4_CAM8_PLATES = {
  empty:                 'images/s4-cam8-empty.webp',
  chica:                 'images/s4-cam8-chica.webp',
  foxy:                  'images/s4-cam8-foxy.webp',
  freddy:                'images/s4-cam8-freddy.webp',
  mangle:                'images/s4-cam8-mangle.webp',
  'chica-freddy':        'images/s4-cam8-chica-freddy.webp',
  'chica-mangle':        'images/s4-cam8-chica-mangle.webp',
  'foxy-freddy':         'images/s4-cam8-foxy-freddy.webp',
  'foxy-mangle':         'images/s4-cam8-foxy-mangle.webp',
  'freddy-mangle':       'images/s4-cam8-freddy-mangle.webp',
  'chica-freddy-mangle': 'images/s4-cam8-chica-freddy-mangle.webp',
  'foxy-freddy-mangle':  'images/s4-cam8-foxy-freddy-mangle.webp'
  // Twelve plates against sixteen possible states, and the three that are
  // "missing" are not art debt — see the note in s4Cam8Key. Do NOT render them.
};
const S4_CAM8 = preload(S4_CAM8_PLATES);

// Same shape as s4Cam6Key: Nightmare owns Night 6 outright, otherwise the key is
// whoever is standing in the field, in cast order.
function s4Cam8Key(g) {
  if (g.nightmare.at === 'cam' && g.nightmare.cam === '8') return 'nightmare';
  const on = n => g.who[n] && g.who[n].at === 'cam' && g.who[n].cam === '8';
  let here = ['chica', 'foxy', 'freddy', 'mangle'].filter(on);
  // Dropping Chica whenever Foxy is here is not a fallback for missing art — it
  // IS the correct picture. Foxy is shot as a head-on close-up right against the
  // lens, and he stands between the camera and the patch of grass by the wrecked
  // car that Chica occupies: his head covers her completely. A plate with both of
  // them in it would be pixel-for-pixel the plate without her, so the four
  // Chica-and-Foxy states are not worth shooting and never will be.
  //
  // This costs the player nothing either, for the same reason — with Foxy in the
  // yard there is no angle on which Chica could have been visible, so nothing is
  // being withheld that the camera could otherwise have shown.
  if (here.length > 1 && here.includes('chica') && here.includes('foxy')) {
    here = here.filter(n => n !== 'chica');
  }
  return here.join('-') || 'empty';
}

/* ---- which cameras are photographed ------------------------------------
   All eight of them now, each with the function that works out which of its
   plates the feed is showing. No camera renders as the drawn silhouette feed
   any more on nights 1 to 5.

   Removing this table's entry for a camera, or shooting a plate set with a hole
   in it, degrades to the drawn feed rather than to a blank screen, which is what
   made it safe to wire each of these up before its set was complete. Nothing in
   Game 4 relies on that any more — every state on every camera is photographed
   on every night — but it is still the floor under a future camera. */
const S4_PHOTO_CAMS = {
  '1': { set: S4_CAM1, key: s4Cam1Key },
  '2': { set: S4_CAM2, key: s4Cam2Key },
  '3': { set: S4_CAM3, key: s4Cam3Key },
  '4': { set: S4_CAM4, key: s4Cam4Key },
  '5': { set: S4_CAM5, key: s4Cam5Key },
  '6': { set: S4_CAM6, key: s4Cam6Key },
  '7': { set: S4_CAM7, key: s4Cam7Key },
  '8': { set: S4_CAM8, key: s4Cam8Key }
};
/* ---- and the same eight on Night 6 -------------------------------------
   The red house is shot through the cameras too. Night 6 needs only two plates
   per feed and not the dozens the other nights do, because nobody else walks
   that night: the six are asleep, so every camera is either empty or has
   Nightmare standing in it, and there is no combination to photograph.

   Layered over the ordinary set rather than replacing it, exactly like
   S4_ART_N6. The 'empty' each one carries is an override — the red house's own
   version of a feed with nothing in it — but 'nightmare' exists ONLY here, on
   all eight. None of the ordinary sets has a plate of him any more: he cannot
   appear on nights 1 to 5, so theirs were never reachable and were deleted.
   Remove a camera from this table and Night 6 falls to the drawn silhouette
   feed for that feed rather than to a photograph. */
const S4_CAM_N6 = {
  '1': Object.assign({}, S4_CAM1, preload({ empty: 'images/s4-n6-cam1-empty.webp',
                                            nightmare: 'images/s4-n6-cam1-nightmare.webp' })),
  '2': Object.assign({}, S4_CAM2, preload({ empty: 'images/s4-n6-cam2-empty.webp',
                                            nightmare: 'images/s4-n6-cam2-nightmare.webp' })),
  '3': Object.assign({}, S4_CAM3, preload({ empty: 'images/s4-n6-cam3-empty.webp',
                                            nightmare: 'images/s4-n6-cam3-nightmare.webp' })),
  '4': Object.assign({}, S4_CAM4, preload({ empty: 'images/s4-n6-cam4-empty.webp',
                                            nightmare: 'images/s4-n6-cam4-nightmare.webp' })),
  '5': Object.assign({}, S4_CAM5, preload({ empty: 'images/s4-n6-cam5-empty.webp',
                                            nightmare: 'images/s4-n6-cam5-nightmare.webp' })),
  '6': Object.assign({}, S4_CAM6, preload({ empty: 'images/s4-n6-cam6-empty.webp',
                                            nightmare: 'images/s4-n6-cam6-nightmare.webp' })),
  '7': Object.assign({}, S4_CAM7, preload({ empty: 'images/s4-n6-cam7-empty.webp',
                                            nightmare: 'images/s4-n6-cam7-nightmare.webp' })),
  '8': Object.assign({}, S4_CAM8, preload({ empty: 'images/s4-n6-cam8-empty.webp',
                                            nightmare: 'images/s4-n6-cam8-nightmare.webp' }))
};

/* The key function is the same on both nights — s4CamNKey already answers
   'nightmare' when he is on that feed and 'empty' when the house is asleep, and
   it does not need to know which house it is describing. Only the set it is
   looked up in changes, which is the whole reason Night 6 needed no new key. */
function s4CamPlate(g, id) {
  const c = S4_PHOTO_CAMS[id];
  if (!c) return null;
  const set = (g.tune.nightmare && S4_CAM_N6[id]) || c.set;
  return set[c.key(g)];
}

/* ---- what each of them costs you --------------------------------------
   These are the numbers the spec did not give, and every one of them is a
   difficulty dial rather than a rule. They are grouped here so a night that
   plays too hard can be retuned without going near the AI. */
/* How long one of them stands at a door before coming in. Seven seconds, and it
   is shared by everything that waits at a doorway rather than being Bonnie and
   Chica's alone:

     Bonnie and Chica  seven seconds at the door, in s4UpdateDoorPair
     Fredbear          seven seconds in a hall, unless the door is shut on him
     Nightmarionne     fourteen, the doubling below being deliberate — the right
                       hall is a trap where the LIGHT kills, so the clock that
                       runs when the player does nothing is the slow one

   Standing at the door does not just pause this, it puts it back to zero: being
   there is the answer, and stepping away starts the seven again. */
const S4_DOOR_GRACE   = 7.0;
const S4_FLASH_WINDOW = 1.6;   // spec says "quickly" for three freddles; this is it
// How long the light has to be HELD on the freddles to burn them off. A tap used
// to clear them the instant it landed, which made the bed the cheapest problem
// in the game — you could answer it on the way past. Two seconds is two seconds
// not spent at a door, and that is the whole cost of the mechanic.
const S4_FREDDLE_BURN = 2.0;
const S4_PUPPET_KILL  = 5.0;   // spec: she kills in 5s on the bed unless lit
const S4_NIGHTMARE_LOOK = 5.0; // spec: 5s to find him on a camera
// How long the feed has to be HELD on him once found before he leaves it. The
// kill clock stops while you are watching, so this is time spent on the tablet
// and off the doors, not time closer to dying — the cost is the same shape as
// the freddle burn. Looking away resets it; three seconds is three in a row.
const S4_NIGHTMARE_SEEN = 3.0;
const S4_NIGHTMARE_DOOR = 1.0; // spec: 1s to shut the door once the light is on
// How long a hall door can stay shut before Nightmare Freddy takes you through
// it. Shutting a door is the answer to almost everything at it, and without a
// cost the answer would be to shut both and never open them again. Three
// seconds is enough to put someone back and not enough to hide behind.
const S4_DOOR_HOLD = 3.0;
const S4_FLASHES_OFF  = 10;    // spec: ten flashes to push one back
const S4_FREDDY_TAPS  = 10;    // spec: ten taps on his camera
// NOT from the spec: Foxy and Mangle are described as "reset by shutting the
// closet" with no stated way for them to kill. Left literally they would be
// harmless, so a closet nobody shuts eventually opens. This is the dwell that
// gives you before it does. Set it to Infinity to get the literal reading back.
const S4_CLOSET_DWELL = 22.0;
// Breathing starts when one of them is at the door rather than in the hall. It
// is the single most important cue in the game, so it is its own constant.
const S4_HALL_TO_DOOR = 4.0;   // how long they spend in the hall before the door

/* ---- the cast ---------------------------------------------------------
   `path` is the camera route, front to back. `ends` says what happens when
   they run off the end of it. Everything else about a character lives in its
   own updater below, because no two of them answer to the same thing. */
const S4_CAST = {
  bonnie:   { path: ['6', '5', '2', '1'],                     ends: 'hallL'  },
  chica:    { path: ['6', '7', '8', '4', '2', '1'],           ends: 'hallR'  },
  foxy:     { path: ['8', '2', '3'],                          ends: 'hall?'  },
  freddy:   { path: ['8', '7', '6', '5', '4', '3', '2', '1'], ends: 'freddy' },
  mangle:   { path: ['8', '7', '6', '4', '2', '1'],           ends: 'hallR'  },
  fredbear: { path: ['7', '2', '3', '1'],                     ends: 'any'    }
};

/* ---- AI levels, hour by hour -------------------------------------------
   Six numbers per character, one for each hour: 12AM, 1AM, 2AM, 3AM, 4AM, 5AM.
   Higher is more aggressive and 0 means asleep — that character does not move
   at all that hour, which is how Night 1 opens with nothing in the house and
   how Fredbear and Nightmarionne stay out of the early nights entirely.

   These are the difficulty, and they are the whole difficulty. What a level
   MEANS is S4_LEVEL_SECS below; a character missing from a night's table is 0
   for all six hours. Nothing else in Game 4 encodes how hard a night is.

   A night whose table has a `nightmare` row IS a Nightmare night — that is
   where g.tune.nightmare comes from, so the red house, its ambience and its
   camera art all follow from this table rather than from the night number. */
const S4_LEVELS = {
  1: {
    freddy:   [0, 0, 1, 2, 2, 2],
    bonnie:   [0, 0, 1, 3, 3, 3],
    chica:    [0, 0, 1, 2, 2, 2]
  },
  2: {
    bonnie:   [5, 5, 5, 7, 7, 7],
    chica:    [5, 5, 5, 7, 7, 7],
    freddy:   [2, 2, 2, 3, 3, 3],
    foxy:     [1, 1, 1, 4, 4, 4]
  },
  3: {
    freddy:   [3, 3, 3, 3, 3, 3],
    foxy:     [10, 10, 10, 10, 10, 10],
    bonnie:   [7, 7, 7, 10, 10, 10],
    chica:    [7, 7, 7, 10, 10, 10],
    mangle:   [2, 2, 3, 3, 7, 7]
  },
  4: {
    freddy:   [4, 4, 4, 4, 4, 4],
    bonnie:   [10, 10, 10, 12, 12, 12],
    chica:    [10, 10, 10, 12, 12, 12],
    foxy:     [5, 5, 5, 10, 10, 10],
    mangle:   [4, 4, 5, 5, 10, 10],
    puppet:   [1, 1, 3, 3, 5, 5]
  },
  5: {
    // Chica and Foxy are the only characters in the game who get EASIER as the
    // night goes on — 12 to 10 and 10 to 5 at 4AM. That is what the spec says
    // and it is left exactly as given; if it was meant to read 15 and 15 it is
    // these two rows and nothing else that need changing.
    freddy:   [4, 4, 4, 4, 5, 5],
    bonnie:   [12, 12, 12, 12, 15, 15],
    chica:    [12, 12, 12, 12, 10, 10],
    foxy:     [10, 10, 10, 10, 5, 5],
    mangle:   [7, 7, 7, 7, 10, 10],
    puppet:   [5, 5, 5, 5, 7, 7],
    fredbear: [8, 8, 8, 8, 12, 12]
  },
  6: {
    // Nobody else. The first hour at 0 is the quiet one the night opens on.
    nightmare: [0, 10, 15, 20, 20, 20]
  }
};

/* What a level is worth, in seconds between steps. Index IS the level, so this
   is a dial the whole game can be retuned on without touching a single row
   above — and it is a table rather than a formula so that no level is at the
   mercy of a curve fitted to the others.

   The numbers are not invented: they were chosen to land the levels this game
   already had on the seconds it already used. Bonnie's night-by-night 26, 22,
   19, 16, 14 comes out of levels 3, 5, 7, 10 and 12 exactly, which is what says
   the spec and the old hand-tuned table are describing the same difficulty. */
const S4_LEVEL_SECS = [
  0,                            //  0  asleep — never takes a step
  30, 28, 26, 24, 22,           //  1 ..  5
  20, 19, 18, 17, 16,           //  6 .. 10
  15, 14, 13, 12, 11,           // 11 .. 15
  10, 9.5, 9, 8.5, 8            // 16 .. 20
];

/* Nightmarionne is not on that scale. She does not walk a path — her level is
   how often she turns up at all — so seconds-between-steps would mean nothing
   for her and she gets her own curve. Level 1 is a visit every two and a half
   minutes, level 7 every ninety seconds. */
const s4PuppetSecs = lvl => lvl > 0 ? Math.max(30, 160 - 10 * lvl) : 0;

/* The tuning for one hour of one night, in the shape the rest of Game 4 already
   reads: g.tune.step is still seconds per character and g.tune.puppet is still
   seconds between visits, so nothing downstream had to learn what a level is.

   Recomputed on every hour change rather than once at the start of the night —
   see the clock block in s4Update. */
function s4Tune(night, hour) {
  const rows = S4_LEVELS[night] || S4_LEVELS[5];
  const h = Math.max(0, Math.min(5, hour));
  const lvl = name => (rows[name] ? rows[name][h] : 0) || 0;
  const secs = name => S4_LEVEL_SECS[lvl(name)] || 0;

  const step = {};
  for (const name in S4_CAST) step[name] = secs(name);
  return {
    step,
    puppet: s4PuppetSecs(lvl('puppet')),
    // Nightmare's level is how long he waits between appearances, on the same
    // scale as everyone else's step. 0 is the hour he does not come at all.
    nightmare: !!rows.nightmare,
    nightmareSecs: secs('nightmare'),
    // Kept at 0 because the levels do this job now: Fredbear is held out of the
    // early nights by being level 0 in them, not by an hour threshold. The field
    // stays so s4UpdateFredbear needs no change, and remains usable as a dial.
    fredbearFrom: 0
  };
}

// Game 4's own scream, and the first sound in this game that is not borrowed
// from Game 1. It runs 2.36s against a scare plate that holds for one, which is
// the intended shape rather than a mismatch: kill() starts it and updateEnding
// deliberately does NOT cut it, so the last second and a half of it plays over
// the GAME OVER card. Only the entries that have been re-cut point at it so far.
const S4_JUMPSCARE_SFX = 'audio/s4-jumpscare.ogg';

/* The distortion, shared by the only two deaths in Game 4 that are not the
   default scream: Nightmarionne and Nightmare. It is named for the sound rather
   than for either of them because it belongs to neither — it arrived as
   Distortion.ogg and it is 2.65s of drone, which is why both entries that use it
   also carry `cut: true`. */
const S4_DISTORTION = 'audio/s4-distortion.ogg';
Sound.load(S4_DISTORTION);

// Every character in Game 4 now has a plate of their own. Nightmarionne and
// Nightmare were the last two borrowing — hers from the Puppet, his from
// Fredbear — and both were replaced on 2026-08-01.
const S4_SCARE = {
  /* Nightmare Bonnie is the first of the cast to get TWO plates, picked by how
     he got you rather than by who he is — see s4Kill.
       bonnie-flash  the light in his face while he is at the door
       bonnie-wait   left alone long enough that he lets himself in
     Both are 26-frame lunges running exactly 1.00s, which is SCARE_SECS, so each
     plays through once and stops on the frame the card replaces.

     Both also START FROM DARKNESS — 'bonnie-wait' opens on a frame that is
     literally pure black, with the whole scare in the frames after it. That is
     harmless here and would be fatal anywhere else in this file: the scare
     overlay is a CSS background, which animates, and ctx.drawImage would freeze
     either of these on a black rectangle. Do not "fix" them into stills. */
  'bonnie-flash': { img: 'images/s4-bonnie-jumpscare-doorway.webp', sfx: S4_JUMPSCARE_SFX, who: 'Nightmare Bonnie' },
  'bonnie-wait':  { img: 'images/s4-bonnie-jumpscare-room.webp',    sfx: S4_JUMPSCARE_SFX, who: 'Nightmare Bonnie' },
  /* Chica's pair, shot to the same spec as Bonnie's and picked the same way by
     s4Kill — she needed no code of her own, only these two lines.
       chica-flash  the light in her face at the door; she takes you in the hall
       chica-wait   left alone long enough that the CUPCAKE comes for you instead
     'chica-wait' is the cupcake rather than Chica herself. That is the death, not
     a mislabelled file, so it stays under her key: the cupcake has no route, no
     door and no state of its own — it is only ever what waiting at Chica's door
     costs you. `who` still reads Nightmare Chica for the same reason.

     Like Bonnie's, both are 26 frames of 40ms plus a 1000ms hold frame: exactly
     SCARE_SECS of motion, then a still the GAME OVER card lands on top of. And
     'chica-wait' opens on a frame that is pure black, harder than Bonnie's does —
     see the warning above. CSS background only. Never ctx.drawImage.

     The flash keeps S4_JUMPSCARE_SFX because the file handed over for it was
     byte-identical to it. The wait gets its own 1.55s scream, the only sound in
     Game 4 belonging to a single death — it outlasts the one-second plate by half
     a second and finishes over the card, which is the house style, not a bug. */
  'chica-flash': { img: 'images/s4-chica-jumpscare-doorway.webp', sfx: S4_JUMPSCARE_SFX,          who: 'Nightmare Chica' },
  'chica-wait':  { img: 'images/s4-chica-jumpscare-room.webp',    sfx: 'audio/s4-chica-jumpscare.ogg', who: 'Nightmare Chica' },
  /* Foxy is the one member of the cast with a single death and no variants — the
     hall cannot touch you and the closet is the only place he finishes, so there
     is one plate and it is his whole entry. This is not a fallback the way the
     two below it are; nothing drops to it, everything arrives at it. */
  foxy:      { img: 'images/s4-foxy-jumpscare.webp',           sfx: S4_JUMPSCARE_SFX, who: 'Nightmare Foxy'   },
  // Kept as the fallback s4Kill drops to, and as what any other path that kills
  // with a plain 'bonnie' would still get.
  bonnie:    { img: 'images/nightmarebonnie-jumpscare.webp',   sfx: S4_JUMPSCARE_SFX, who: 'Nightmare Bonnie' },
  chica:     { img: 'images/nightmarechica-jumpscare.webp',    sfx: S4_JUMPSCARE_SFX, who: 'Nightmare Chica'  },
  /* Freddy and the Freddles are two deaths off the same character, and they are
     already separate keys because they are separate mechanics rather than two
     variants of one — Freddy is the walk that ends past CAM 1, the Freddles are
     the bed. So neither needs s4Kill; the plain kill() at each site resolves
     straight to its own entry here.

     Watch the naming. The source art arrived as 'freddyonbed' and 'freddyinroom'
     and the mapping is the opposite of what those read like: the ON BED plate is
     the FREDDLES kill, because the bed is where they take you, and the IN ROOM
     plate is Freddy's own. They are stored under the name of the death rather
     than the name of the file, so do not "correct" either of them back. */
  freddy:    { img: 'images/s4-freddy-jumpscare.webp',   sfx: S4_JUMPSCARE_SFX, who: 'Nightmare Freddy' },
  freddles:  { img: 'images/s4-freddles-jumpscare.webp', sfx: S4_JUMPSCARE_SFX, who: 'The Freddles'     },
  /* Mangle's only death, and the one plate in Game 4 not shot to the house spec:
     800x600 rather than 1000x750, and 23 frames rather than 26. Neither matters.
     The size is the same 4:3 the others are and #scare is background-size:cover,
     so it composes identically; the frame count is invisible once the timing is
     right. What DID matter was that it arrived as 920ms of motion with no hold
     frame on an infinite loop — against a 1000ms card that replayed the first
     80ms of the lunge right at the climax. The last frame's duration was patched
     40ms -> 1000ms in the file itself, so it now ends the way the others do.
     That patch is three bytes of ANMF header and no re-encode, which is why this
     plate is still pixel-for-pixel what was handed over. */
  mangle:    { img: 'images/s4-mangle-jumpscare.webp',         sfx: S4_JUMPSCARE_SFX, who: 'Nightmare Mangle' },
  /* Nightmarionne, and the one death in Game 4 whose sound is not the default.
     `cut: true` ends the distortion on the same frame the plate goes — see
     updateEnding. It is 2.65s of drone against a 1.00s plate, and left to run it
     would still be droning under GAME OVER with nothing on screen to own it.

     This also takes her off the shared 'images/puppet-jumpscare.webp', which Game 2 is
     still using at its own scare table — so the retiming below could be done to
     her copy without reaching into another season. She was 29 frames of 40ms
     (1160ms) on an infinite loop with no hold: every frame was retimed to 35/36ms
     so the whole lunge lands inside SCARE_SECS instead of being cut 160ms short,
     and the last frame holds for 1000ms. Durations only — no re-encode.

     Her art is a PLACEHOLDER. It arrived named
     'images/Nightmarionnevrwikiplaceholderuntilwegetfiles.webp' and it is 600x338
     against the 4:3 the rest of the set is, so #scare's background-size:cover
     crops her sides where it bars the others. Worth re-shooting; nothing here
     changes when it is, only the file behind this one name. */
  puppet:    { img: 'images/s4-puppet-jumpscare.webp', sfx: S4_DISTORTION, cut: true, who: 'Nightmarionne' },
  /* Fredbear's only death, and the one plate so far that arrived already to the
     house spec — 1000x750, 26 frames, 1.00s of motion and a 1000ms hold. Nothing
     was patched into this file.

     Nightmare no longer borrows it. He was a repaint of Fredbear with no render
     of his own for as long as this table has existed; he has his own plate now,
     and the note at the top of the table about him borrowing is out of date. */
  fredbear:  { img: 'images/s4-fredbear-jumpscare.webp', sfx: S4_JUMPSCARE_SFX, who: 'Nightmare Fredbear' },
  /* Night 6's death, and the only one in any of the four games that is not a beat
     and a quarter: `hold: 3` keeps him on screen for three seconds. He is the
     whole of that night — nothing else walks, nothing else kills — so the death
     that ends it is given room the others are not, and the number is his alone
     rather than a change to SCARE_SECS.

     `cut: true` takes the distortion down with the plate, the same way it does
     for Nightmarionne, who is the other half of this sound. Note the file runs
     2.65s against a 3.00s hold, so it ends a third of a second BEFORE he does and
     the cut never actually fires — those last 350ms are him in silence. That is
     the one part of this worth listening to before deciding it is right.

     His plate is also the one STILL image in Game 4 — a single frame, not the
     26-frame lunge every other death is. Nothing needs to change for that, and a
     still is a fair reading of a three-second hold, but it is why he does not
     move when the others do. */
  nightmare: { img: 'images/s4-nightmare-jumpscare.webp', sfx: S4_DISTORTION, hold: 3, cut: true, who: 'Nightmare' }
};
/* Game 4's default scream, and s1-scream.ogg is now gone from this table entirely.
   Every entry either uses S4_JUMPSCARE_SFX or was told to differ — and exactly one
   was: 'chica-wait', the cupcake. Anything added here inherits the default by
   simply not saying otherwise, which is the point of writing it this way. */
Object.values(S4_SCARE).forEach(s => { loadImg(s.img); Sound.load(s.sfx); });

/* Kill the player with the plate that matches HOW they died, not just who did
   it. `how` is a suffix on the scare key, and a character with no variant of
   that name falls straight back to their own single plate — so Chica, who shares
   every line of s4UpdateDoorPair with Bonnie, keeps working untouched until her
   own pair is shot. Adding a variant later is two files and two table entries;
   nothing at the call sites has to change again. */
const s4Kill = (name, how) =>
  kill(S4_SCARE[name + '-' + how] ? name + '-' + how : name);

// Game 4's own 6 AM cue. The survival card holds for exactly as long as this
// runs and not a moment that was guessed, so swapping this file is the only
// thing that changes how long the player sits on it.
const S4_SIXAM_SFX = 'audio/s4-6am.mp3';
Sound.load(S4_SIXAM_SFX);

/* The house itself, running under everything else for the whole night. It is on
   the same fileLoop the kitchen oven uses, which means the shell already owns
   its lifetime: startNight's stopFiles clears it before the night begins,
   holdFiles/resumeFiles freeze it with the pause menu, and the stopFiles inside
   kill() and winNight() cuts it so the scream and the 6 AM cue land on silence.
   Nothing here has to know about any of those.

   Night 6 does not get this one. It used to get NOTHING, on the reasoning that
   Nightmare is alone in the house and the night is built to take away any floor
   to listen against — but the user has since given Night 6 an ambience of its
   own, so what the split means now is that the two nights sound like different
   places rather than that one of them is silent.

   Both key off g.tune.nightmare rather than the night number, so they stay right
   if Night 6's tuning is ever reused, and they are exact opposites — exactly one
   of them is running at any moment. */
const S4_AMBIENCE = 'audio/s4-ambience.ogg';
const S4_AMBIENCE_N6 = 'audio/s4-nightmare-ambience.ogg';   // 69s, Night 6 only
Sound.load(S4_AMBIENCE);
Sound.load(S4_AMBIENCE_N6);

/* Both beds are ducked so the breathing sits on top of them, and the numbers are
   measured rather than guessed. Raw, every one of these files opens at 1.0 and:

     s4-breathing.ogg            RMS -23.8 dBFS
     s4-ambience.ogg             RMS -16.1 dBFS   <- 7.7 dB LOUDER than the breathing
     s4-nightmare-ambience.ogg   RMS -14.3 dBFS   <- 9.5 dB louder

   So the bed was burying the one cue the player has to hear, and on Night 6 it
   was burying it hardest. The breathing cannot be raised — 1.0 is the ceiling on
   an <audio> element — so the beds come down instead.

   These two gains put both beds at about -29.7 dBFS, which leaves the breathing
   roughly 6 dB clear of either. They also match the two beds TO EACH OTHER: Night
   6's was 1.8 dB hotter than the other, so the house used to get quieter the
   moment the night got worse. Re-measure with
   slayerfiles-debug\measure_s4_levels.py if either file is ever re-cut. */
Sound.level(S4_AMBIENCE,    0.21);
Sound.level(S4_AMBIENCE_N6, 0.17);

/* The hour, on Night 6 only. Every night ticks over with Sound.chime(); this
   lands on top of it when Nightmare is the one in the house, so the clock stops
   being a neutral readout and starts being five things that happen to you.

   It hangs off the same g.tune.nightmare test as the ambience, and off the SAME
   hour branch the chime uses — so it can only fire on a real hour change, and it
   cannot fire on the roll to 6 AM, because winNight() returns out of that branch
   before either sound is reached. Five of these a night, 1 AM through 5 AM. */
const S4_HOUR_SFX = 'audio/s4-nightmare-hour.mp3';
Sound.load(S4_HOUR_SFX);

/* The breathing, and the moment the game stops being generous with it.

   It used to be a synth blip that fired once, from anywhere, the instant one of
   them reached a door: a free warning that told you WHICH door without costing
   you anything. Now it is a real loop and you have to go and listen for it —
   s4Breathing only runs it while you are standing at that doorway, so learning
   which door is occupied costs exactly what answering it costs, which is that
   you are not at the other one. s4Facing already requires the room view, so
   raising the tablet silences it without this having to know about the tablet.

   It is only ever Bonnie and Chica. Foxy and Mangle stand in the same halls and
   must never make this sound, or the one cue the game gives would mean two
   things — s4AtDoor is what enforces that, not this. */
const S4_BREATH_SFX = 'audio/s4-breathing.ogg';
Sound.load(S4_BREATH_SFX);

/* A footstep in the halls. One shot on Sound.play rather than a loop, because
   it marks a moment rather than a state: somebody just closed some distance.

   It fires on any move that takes a character deeper into a hall and never on
   the way out — see s4HallStage. Leaving is already told by the peek plate and
   by the breathing stopping, and a footstep for it would read as an arrival. */
const S4_HALL_STEP_SFX = 'audio/s4-hall-step.oga';
Sound.load(S4_HALL_STEP_SFX);

/* The freddles, and only while the light is actually on them. The condition is
   the same `burning` that drives the burn timer in s4UpdateFreddy — light, on
   the bed, with at least one of them there — so the sound cannot disagree with
   the mechanic: it is running for exactly as long as the burn is progressing.

   Which means it stops three ways without needing to know about any of them.
   They finish burning off and there is nothing left to reveal; the player turns
   away or drops the light and they are not revealed any more; or the burn never
   started because the bed was empty. */
const S4_FREDDLE_SFX = 'audio/s4-freddles.ogg';
Sound.load(S4_FREDDLE_SFX);

/* Nightmare arriving on a camera, on Night 6. Eleven seconds long and NOT
   restarted by a second arrival: if he turns up on another feed while it is
   still running, that arrival passes in silence and the cue simply finishes.
   The next arrival after it has ended starts it again.

   Sound.playing() is the guard rather than a timer of our own — "not paused,
   not ended, no error" is the only honest answer to whether it is still going,
   and it costs nothing to ask every frame.

   Unlike the breathing this is audible from anywhere: it is not gated on where
   the player is facing or whether the tablet is up. He is somewhere in the
   house and you are being told so, not being told where. */
const S4_WHISPER_SFX = 'audio/s4-shadow-whispers.mp3';
Sound.load(S4_WHISPER_SFX);

/* ---- real bedroom art --------------------------------------------------
   Four views, each with its own set. The rule everywhere is the same one the
   cameras use: the photograph already shows whoever is there, so a view with a
   plate draws it and none of the drawn room runs.

   The plates are 1000x750 and 1000x563 against a 1280x576 screen, so they are
   COVERED rather than fitted — cropping a little off the top and bottom of a
   4:3 plate keeps the subject full-width, where fitting it whole would leave a
   third of the screen as black bars either side. Everything that matters in
   these is centred, which is what makes that safe here and not on the cameras. */
const S4_ART = preload({
  main:          'images/s4-room-main.webp',

  bedDark:       'images/s4-bed-dark.webp',        // the bed with the light off
  bedLit:        'images/s4-bed-lit.webp',
  // One plate per freddle rather than one for "some freddles": the count IS the
  // countdown, and at three the flash window is already open.
  bedFreddles1:  'images/s4-bed-freddles1.webp',
  bedFreddles2:  'images/s4-bed-freddles2.webp',
  bedFreddles3:  'images/s4-bed-freddles3.webp',
  bedFredbear:   'images/s4-bed-fredbear.webp',
  bedPuppet:     'images/s4-bed-puppet.webp',

  closetDark:    'images/s4-closet-dark.webp',     // shut, or unlit
  closetShut:    'images/s4-closet-shut.webp',
  closetFoxy0:   'images/s4-closet-lit-foxy.webp', // lit and empty: the plush is the tell
  closetFoxy1:   'images/s4-closet-foxy1.webp',
  closetFoxy2:   'images/s4-closet-foxy2.webp',
  closetFoxy3:   'images/s4-closet-foxy3.webp',
  closetMangle0: 'images/s4-closet-lit-mangle.webp',
  closetMangle1: 'images/s4-closet-mangle1.webp',
  closetMangle2: 'images/s4-closet-mangle2.webp',
  closetMangle3: 'images/s4-closet-mangle3.webp',
  closetPuppet:  'images/s4-closet-puppet.webp',
  closetFredbear:'images/s4-closet-fredbear.webp',

  // These two MUST stay static images. They were animated .webp files once — a
  // light sweeping across the door over 21 frames — and every frame of that
  // except the middle of the sweep is nearly black. ctx.drawImage() paints frame
  // 0 of an animated webp and no other, so what the game actually drew was the
  // unlit first frame: a shut door came out at a mean luminance of 4, against
  // the 0.6 of doorDark below. The two were the same picture on screen, which
  // meant the game could not tell the player whether the door they were standing
  // at was open or shut — the one thing it must never get wrong. If either plate
  // is ever re-exported, flatten it; do not hand this an animation.
  doorLeft:      'images/s4-door-left.webp',       // shut, from inside the room
  doorRight:     'images/s4-door-right.webp',
  doorDark:      'images/s4-door-dark.webp',       // standing at an open door, no light
  // The hall plates below ARE animated (9 to 20 frames) and are deliberately
  // left that way. Their animation is a grain flicker rather than a lighting
  // change, so frame 0 sits within half a percent of their brightest frame and
  // whoever is standing in the hall reads perfectly well from it. Nothing to fix.
  hallLeft:      'images/s4-hall-left.webp',       // lit and empty
  hallRight:     'images/s4-hall-right.webp',
  hallLeftFoxy:  'images/s4-hall-left-foxy.webp',
  hallRightFoxy: 'images/s4-hall-right-foxy.webp',
  hallLeftBonnie:'images/s4-hall-left-bonnie.webp',
  hallRightChica:'images/s4-hall-right-chica.webp',
  hallLeftFredbear1: 'images/s4-hall-left-fredbear1.webp',
  hallLeftFredbear2: 'images/s4-hall-left-fredbear2.webp',
  hallRightFredbear1:'images/s4-hall-right-fredbear1.webp',
  hallRightFredbear2:'images/s4-hall-right-fredbear2.webp',
  hallLeftPuppet:'images/s4-hall-left-puppet.webp',
  hallRightPuppet:'images/s4-hall-right-puppet.webp'
});

/* ---- Night 6's own bedroom ---------------------------------------------
   The sixth night repaints the house red. It is the same room from the same
   four angles, so this is an OVERRIDE rather than a second art set: every key
   listed here replaces its counterpart above, and every key not listed falls
   through to the ordinary plate. That is what makes it safe to hand this a
   partial set — the ones that have not been shot yet keep the Night 5 picture
   instead of leaving a hole, and finishing them later is one line each.

   Two keys are still on the ordinary art, and deliberately: doorDark (standing
   at an open door with the light off) and bedDark. Both are near-black plates
   whose whole job is to show nothing, so there is nothing in them for the red
   to land on — a black doorway photographs the same in either house.

   'closetFoxy0' and 'closetMangle0' are both the lit-and-empty closet — which
   of the two s4ClosetPlate reaches depends on whose plush is on the floor, a
   question with no meaning on a night when neither of them walks. Pointing both
   at the one photograph means the answer is the same whichever branch wins. */
const S4_ART_N6 = Object.assign({}, S4_ART, preload({
  main:           'images/s4-n6-room-main.webp',
  bedLit:         'images/s4-n6-bed-lit.webp',
  closetDark:     'images/s4-n6-closet-dark.webp',
  closetShut:     'images/s4-n6-closet-shut.webp',
  closetFoxy0:    'images/s4-n6-closet-lit.webp',
  closetMangle0:  'images/s4-n6-closet-lit.webp',
  doorLeft:       'images/s4-n6-door-left.webp',
  doorRight:      'images/s4-n6-door-right.webp',
  hallLeft:       'images/s4-n6-hall-left.webp',
  hallRight:      'images/s4-n6-hall-right.webp',

  // Nightmare himself, in the four places he can be found in the bedroom. These
  // four live ONLY here, unlike everything above them: he does not exist on any
  // other night, so the ordinary art had no use for a plate of him and its own
  // versions were deleted once these arrived. There is nothing to fall back to
  // if one of these is ever removed — s4ClosetPlate and s4BedPlate would hand
  // back undefined and the view would drop to the drawn room.
  bedNightmare:       'images/s4-n6-bed-nightmare.webp',
  closetNightmare:    'images/s4-n6-closet-nightmare.webp',
  hallLeftNightmare:  'images/s4-n6-hall-left-nightmare.webp',
  hallRightNightmare: 'images/s4-n6-hall-right-nightmare.webp'
}));

/* Which set the room is drawing from tonight. Keyed off g.tune.nightmare rather
   than the night number, the same way s4Ambience is, so both stay right if that
   tuning is ever reused. Every plate lookup below goes through this — none of
   them mention S4_ART directly any more, which is what stops a new view being
   added later that quietly ignores Night 6. */
const s4Art = g => g.tune.nightmare ? S4_ART_N6 : S4_ART;

// Cover rather than fit. Same signature as drawFit so the two read alike.
function s4Cover(img) {
  if (!ready(img)) return false;
  const s = Math.max(W / img.naturalWidth, H / img.naturalHeight);
  const dw = img.naturalWidth * s, dh = img.naturalHeight * s;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
  return true;
}

/* How far into the closet whoever is in there has got. Three phases over the
   dwell, and phase 3 is the one the doors have to be shut on — the art escalates
   with it, which is the only warning the player gets that the dwell is nearly up.
   Measured from the plates rather than assumed: Nf_2/3/4 sit 2.4, 3.7 and 5.0
   mean levels off the empty closet, and Mangle's are NOT in filename order —
   NMinthecloset2 is the first phase and NMinthecloset the second. */
const s4ClosetPhase = a =>
  Math.min(3, 1 + Math.floor((a.dwell || 0) / (S4_CLOSET_DWELL / 3)));

// Which plate the closet is showing. Order matters: a shut door beats everything,
// and the light is what turns a dark rectangle into a photograph.
function s4ClosetPlate(g) {
  const A = s4Art(g);
  if (g.shut.closet) return A.closetShut;
  if (!s4LitOn(g, 'closet')) return A.closetDark;
  if (g.nightmare.at === 'closet') return A.closetNightmare;
  if (g.puppet.at === 'closet')    return A.closetPuppet;
  const fb = g.who.fredbear;
  if (fb && fb.at === 'closet')    return A.closetFredbear;
  const fx = g.who.foxy, mg = g.who.mangle;
  if (fx && fx.at === 'closet')    return A['closetFoxy' + s4ClosetPhase(fx)];
  if (mg && mg.at === 'closet')    return A['closetMangle' + s4ClosetPhase(mg)];
  // Lit and empty. Whose plush is on the floor says whose turn it is next.
  return (mg && mg.at !== 'away') ? A.closetMangle0 : A.closetFoxy0;
}

function s4BedPlate(g) {
  const A = s4Art(g);
  if (!s4LitOn(g, 'bed')) return A.bedDark;
  if (g.nightmare.at === 'bed') return A.bedNightmare;
  if (g.puppet.at === 'bed')    return A.bedPuppet;
  const fb = g.who.fredbear;
  if (fb && fb.at === 'bed')    return A.bedFredbear;
  if (g.freddles > 0) return A['bedFreddles' + Math.min(3, g.freddles)];
  return A.bedLit;
}

/* A hall is only ever lit or not, and what the light finds there is either
   nothing, somebody who will still be there in a second, or somebody who will
   not. Bonnie, Chica and Foxy are the three that flash up and are gone again —
   their plates run off a one second peek timer set when they arrive, and the
   hall goes back to empty underneath them whether or not the player reacted. */
function s4HallPlate(g, side) {
  const A = s4Art(g);
  const R = side === 'right';
  if (g.shut[side]) return R ? A.doorRight : A.doorLeft;
  // Standing at an open door with the light off is its own plate, and it is
  // black — the hall is only ever visible while the light is on it, which is
  // exactly why turning the light on is a decision rather than a habit.
  if (!s4LitOn(g, side)) return A.doorDark;

  const at = s4HallOf(side);
  if (g.nightmare.at === at) return R ? A.hallRightNightmare : A.hallLeftNightmare;
  if (g.puppet.at === at)    return R ? A.hallRightPuppet    : A.hallLeftPuppet;

  const fb = g.who.fredbear;
  if (fb && fb.at === at) {
    const close = fb.dwell >= S4_HALL_TO_DOOR;
    return R ? (close ? A.hallRightFredbear2 : A.hallRightFredbear1)
             : (close ? A.hallLeftFredbear2  : A.hallLeftFredbear1);
  }
  const fx = g.who.foxy;
  if (fx && fx.at === at && fx.peek > 0) return R ? A.hallRightFoxy : A.hallLeftFoxy;
  const dp = g.who[R ? 'chica' : 'bonnie'];
  if (dp && dp.at === at && dp.peek > 0) return R ? A.hallRightChica : A.hallLeftBonnie;

  return R ? A.hallRight : A.hallLeft;
}

/* ---- palette and layout ---------------------------------------------- */
const S4_C = {
  ink: '#05040a', wall: '#181426', dark: '#0b0912',
  line: '#4a3a7a', edge: '#6f57b0', hot: '#b08bff', text: '#d8cff0',
  dim: '#8a7cb0', warn: '#ff9a3c', bad: '#ff3b3b'
};

/* ---- the controls -----------------------------------------------------
   The four arrows sit where the thing they lead to actually is, so the layout
   is the map: the doors are off the left and right EDGES of the screen, the
   closet is ahead at the top, the bed is behind you at the bottom. Nothing is
   in a row at the bottom of the screen any more, because a row implies the four
   are interchangeable and they are not — you cannot get from one to another.

   The monitor lives beside the bed arrow, which is the only place it can be:
   the tablet only works from the middle of the room, and the middle of the room
   is the one view where every arrow is on screen at once. */
const S4_UI = {
  toLeft:   { x: 26,   y: 196, w: 96,  h: 96 },   // left edge, high on the wall
  toRight:  { x: 1158, y: 196, w: 96,  h: 96 },   // ...and mirrored
  toCloset: { x: 592,  y: 18,  w: 96,  h: 72 },   // ahead of you
  toBed:    { x: 520,  y: 488, w: 96,  h: 72 },   // behind you
  tablet:   { x: 632,  y: 488, w: 152, h: 72 },   // beside the bed arrow
  door:     { x: 60,   y: 488, w: 176, h: 62 }    // contextual: only when facing one
};
// Which arrow leads where. Used by both the pointer and the keys so the two can
// never disagree about what is clickable.
const S4_ARROWS = [
  { face: 'left',   rect: 'toLeft',   glyph: '◀', key: '[ ← ]' },
  { face: 'right',  rect: 'toRight',  glyph: '▶', key: '[ → ]' },
  { face: 'closet', rect: 'toCloset', glyph: '▲', key: '[ ↑ ]' },
  { face: 'bed',    rect: 'toBed',    glyph: '▼', key: '[ ↓ ]' }
];
const S4_MAP = { x: 966, y: 96, w: 292, h: 300 };
function s4CamBtnRect(i) {
  const cols = 2, cw = 126, ch = 52, gap = 10;
  const c = i % cols, r = (i / cols) | 0;
  return { x: S4_MAP.x + 14 + c * (cw + gap), y: S4_MAP.y + 44 + r * (ch + gap),
           w: cw, h: ch };
}

/* ----------------------------------------------------------------- state */

function s4Fresh(night) {
  // Hour 0 — 12AM. Every hour after this one is re-derived by s4Retune.
  const tune = s4Tune(night, 0);
  const who = {};
  for (const name in S4_CAST) {
    // peek: the one second a hall plate stays up before the hall goes back to
    // looking empty. Bonnie, Chica and Foxy are the three that use it.
    who[name] = { at: 'away', cam: null, i: -1, t: 0, flashes: 0, dwell: 0,
                  hall: null, peek: 0 };
  }
  return {
    seasonId: 's4', night, tune,
    clock: 0, hour: 0,
    ending: null, endT: 0, killer: null, scareSkip: false, paused: false,

    view: 'room',              // 'room' | 'cams'
    // 'main' is the middle of the room — the chair. Every trip out to a door,
    // the closet or the bed starts and ends here, and the tablet only works
    // here, so time spent looking at the cameras is time spent in the one spot
    // that is not covering anything.
    face: 'main',              // 'main' or one of S4_FACES
    light: false,              // the flashlight, held rather than toggled
    shut: { left: false, right: false, closet: false },
    cam: 0,                    // index into S4_CAMS while the tablet is up

    who,                       // the six walkers
    puppet: { at: 'away', t: 0, flashes: 0, kill: 0 },
    nightmare: { at: 'away', t: 0, flashes: 0, look: 0, seen: 0, laughed: false, doorT: 0, armed: false },
    freddles: 0, freddleT: 0, freddleWin: 0, freddleBurn: 0,
    freddyTaps: 0,
    grace: { left: 0, right: 0 },   // the 5s doors clock, one per side
    held:  { left: 0, right: 0 },   // how long each hall door has been shut
    kitchenOut: false,              // CAM 4 dead while Chica is in it
    breath: null,                   // 'left' | 'right' — who is at a door
    // How deep into a hall each of them was last frame, so s4Footsteps can hear
    // the change rather than every updater having to remember to make a noise.
    hallStage: {},
    // Whether Nightmare was on a camera last frame, so s4Whispers can hear him
    // ARRIVE on one rather than firing every frame he stands there.
    nmOnCam: false,
    hint: '', hintT: 0,

    // shims so the shared shell can read this state without special-casing it
    blackout: false, power: 100, monitor: false, golden: { state: 'away' }
  };
}

/* The click the flashlight makes. Game 4's light is the only one in any of the
   four seasons that had no sound on it at all — Game 1's doorway lights run
   Sound.lightOn/lightOff, a synth hum that suits a fluorescent panel and would
   be wrong on a hand torch.

   Every way of turning it on goes through s4Flash so the click cannot end up
   attached to the mouse and not the [F] key, and so a HELD key clicks once.
   That second one is the whole reason this is a function: keydown repeats while
   a key is down, Sound.play rewinds the file to 0 on every call, and a held [F]
   would otherwise machine-gun this thirty times a second.

   Releasing is silent on purpose. The file is the switch going ON — playing it
   again on the way out would read as a second flash, which in this game is a
   second chance to die at a door. */
const S4_FLASH_SFX = 'audio/s4-flashlight.ogg';
Sound.load(S4_FLASH_SFX);
function s4Flash(g, on) {
  if (on && !g.light) Sound.play(S4_FLASH_SFX);
  g.light = on;
}

/* ---- little readers used everywhere below ---------------------------- */
const s4Facing   = (g, f) => g.view === 'room' && g.face === f;
// The flashlight only exists in the room, and only on the thing you face.
const s4LitOn    = (g, f) => g.light && s4Facing(g, f);
const s4HallOf   = side => side === 'left' ? 'hallL' : 'hallR';
const s4SideOf   = at => at === 'hallL' ? 'left' : at === 'hallR' ? 'right' : null;
// Who is AT the door on this side, as opposed to still back in the hall. Only
// Bonnie and Chica can be: they are the two the breathing belongs to, and the
// two the light kills you for. Foxy and Mangle stand in the same hall and must
// never make that sound, or the one cue the game gives would mean two things.
function s4AtDoor(g, side) {
  const at = s4HallOf(side), name = side === 'left' ? 'bonnie' : 'chica';
  const a = g.who[name];
  return (a.at === at && a.dwell >= S4_HALL_TO_DOOR) ? name : null;
}
function s4InHall(g, side) {
  const at = s4HallOf(side);
  for (const n in g.who) if (g.who[n].at === at) return n;
  return null;
}
function s4InCloset(g) {
  for (const n in g.who) if (g.who[n].at === 'closet') return n;
  return null;
}
/* Silenced rather than deleted, and the fourteen callers left standing.
   Nothing draws g.hint any more (see s4DrawHUD), so this records the last thing
   that happened and shows nobody. Keeping it costs one assignment a few times a
   night and keeps every "this worked" moment in Game 4 marked in one greppable
   place; deleting it would scatter that knowledge into fourteen silent returns.
   Re-printing them is one line in s4DrawHUD, if it is ever wanted for a tutorial
   night. hintT stays at 0 so no timer ever runs on it. */
function s4Say(g, msg) { g.hint = msg; }

// Which camera the player currently has up, or null with the tablet down. The
// watched feed is frozen: nothing walks off it and nothing walks onto it while
// you are looking. See s4Step for both halves.
const s4Watched = g => g.view === 'cams' ? S4_CAMS[g.cam].id : null;

// Shutting a door is what resets everything that answers to a shut door.
function s4Toggle(g, which) {
  g.shut[which] = !g.shut[which];
  Sound.doorMove();
  if (!g.shut[which]) return;

  if (which === 'closet') {
    // Everyone in the closet is put back where they came from. Foxy and Mangle
    // are named in the spec; Fredbear and Nightmarionne are here because the
    // spec gives them a closet appearance and no other way out of it.
    for (const n in g.who) {
      if (g.who[n].at === 'closet') { g.who[n].at = 'away'; g.who[n].i = -1;
                                      g.who[n].t = 0; g.who[n].dwell = 0; }
    }
    if (g.puppet.at === 'closet') { g.puppet.at = 'away'; g.puppet.t = 0; g.puppet.flashes = 0; }
    if (g.nightmare.at === 'closet') { g.nightmare.at = 'away'; g.nightmare.t = 0;
                                       g.nightmare.flashes = 0; g.nightmare.laughed = false; }
    return;
  }

  // A door shut on Nightmarionne in the LEFT hall is how she kills you. She is
  // the only thing in the game that punishes the correct answer to everything
  // else, which is the entire reason she exists.
  if (which === 'left' && g.puppet.at === 'hallL') { kill('puppet'); return; }

  const at = s4HallOf(which);
  for (const n in g.who) {
    if (g.who[n].at === at) { g.who[n].at = 'away'; g.who[n].i = -1;
                              g.who[n].t = 0; g.who[n].dwell = 0; }
  }
  if (g.puppet.at === at) { g.puppet.at = 'away'; g.puppet.t = 0; g.puppet.flashes = 0; }
  if (g.nightmare.at === at) { g.nightmare.at = 'away'; g.nightmare.t = 0;
                               g.nightmare.doorT = 0; g.nightmare.armed = false;
                               g.nightmare.laughed = false; }
  g.grace[which] = 0;
  g.held[which] = 0;
}

/* A door left shut is a door Nightmare Freddy comes through. The clock runs on
   each hall door for as long as it is shut and clears the moment it opens, so
   every shut is a fresh S4_DOOR_HOLD. The closet is not a hall door and its
   own dwell already answers for it. Nights 1-5 only: s4Update never reaches
   this on a Nightmare night, where Freddy is not in the house. */
function s4DoorHold(g, dt) {
  for (const side of ['left', 'right']) {
    if (!g.shut[side]) { g.held[side] = 0; continue; }
    g.held[side] += dt;
    if (g.held[side] > S4_DOOR_HOLD) { kill('freddy'); return; }
  }
}

/* ------------------------------------------------------------ the walkers */

// One step along a path. Returns true when the character has run off the end
// of it, which is where each of them stops being generic.
function s4Step(g, name, dt) {
  const a = g.who[name], secs = g.tune.step[name] || 0;
  if (!secs) return false;                       // asleep this night
  a.t += dt;
  if (a.t < secs) return false;
  a.t = 0;
  const watched = s4Watched(g);

  // Being looked at pins you where you stand. This is checked before the step
  // is even worked out, so it holds them against the END of the path too — a
  // camera you are watching cannot be the one they walk out of the house from.
  if (a.at === 'cam' && a.cam === watched) return false;

  const path = S4_CAST[name].path;
  const from = a.i;              // where to put the step back to if refused
  a.i++;
  if (a.i >= path.length) return true;

  // CAMs 1, 2, 3, 6 and 7 are the rooms that can refuse you — Mangle owns the
  // field, Fredbear owns the back yard, the basement and the landing, and the
  // living room is shared only by the pairs in S4_CAM2_PAIRS. A 'wait' puts the
  // step back rather than dropping it, so whoever is queueing tries again on
  // their next tick instead of losing a room to whoever is standing there.
  let next = path[a.i];
  let gate = s4CamGate(g, name, next);

  // The room after a skip IS gated again, which it did not used to be. That was
  // safe while both rooms Freddy skips landed him somewhere that refuses nobody,
  // but CAM 1 is gated now and it is exactly where skipping CAM 2 puts him.
  //
  // Today the loop can only ever run once — Freddy skips CAM 2 only for Fredbear,
  // CAM 1 refuses him only for Fredbear, and Fredbear cannot stand in both. The
  // loop is here so that stops being something the house has to be lucky about.
  while (gate === 'skip') {
    a.i++;
    if (a.i >= path.length) return true;
    next = path[a.i];
    gate = s4CamGate(g, name, next);
  }
  if (gate === 'wait') { a.i = from; return false; }

  // ...and the watched feed refuses arrivals the same way, by the same means.
  // Rolling back to `from` rather than decrementing matters here: a Freddy who
  // just skipped CAM 6 has moved the index twice, and one decrement would drop
  // him into the room he was supposed to have walked past.
  if (next === watched) { a.i = from; return false; }

  a.at = 'cam'; a.cam = next;
  return false;
}

/* ---- Nightmare Bonnie, Nightmare Chica --------------------------------
   The pair the game is built around. Down their side of the house, into their
   hall, then to the door — and at the door the flashlight stops being a tool
   and becomes the way you die. The breathing is the only warning, and it is
   the one thing that is audible with the tablet down and your back turned. */
function s4UpdateDoorPair(g, name, dt) {
  const a = g.who[name], side = name === 'bonnie' ? 'left' : 'right';

  // peek: he is visible in the hall for one second on arrival and then the hall
  // looks empty again, whether or not anyone was pointing a light at it. That is
  // the only time his own photograph is on screen — at the DOOR he is invisible
  // and the breathing is all you get, because a light there kills you.
  const arrive = () => { a.at = s4HallOf(side); a.dwell = 0; a.peek = 1.0; };
  if (a.at === 'away') { if (s4Step(g, name, dt)) arrive(); return; }
  if (a.at === 'cam') {
    // Flashing the camera he is on does nothing — the light is a bedroom tool.
    if (s4Step(g, name, dt)) arrive();
    return;
  }

  if (a.at !== s4HallOf(side)) return;

  /* Standing at his door pins him where he is. While you are at that doorway the
     walk down the hall neither advances nor unwinds — he holds the distance he
     had when you arrived, and picks it up again the moment you turn away.

     The light is the deliberate exception, which is why s4LitOn is subtracted out
     rather than folded in: raising it un-pins him for that frame and the branch
     below then drives him off. So the doorway gives you two answers instead of
     one — stand there and nothing changes, or light him and he goes — and the
     cost of both is the same, that you are not at the other door while you do it.

     Only the approach freezes. The give-up timer under g.shut[side] below is left
     running on purpose: shutting the door is supposed to end the visit, and
     freezing that too would mean a shut door you stood behind never cleared. */
  const pinned = s4Facing(g, side) && !s4LitOn(g, side);
  if (!pinned) a.dwell += dt;
  const atDoor = a.dwell >= S4_HALL_TO_DOOR;

  if (!atDoor) {
    // Far back in the hall: no breathing, and the light drives him off. This is
    // the safe half of the mechanic and the only reason to ever open a door.
    if (s4LitOn(g, side) && !g.shut[side]) {
      a.at = 'away'; a.i = -1; a.t = 0; a.dwell = 0;
      s4Say(g, 'It backed off.');
    }
    return;
  }

  // At the door. The light is now lethal, and the clock is running.
  // 'flash' — you put the light in his face at the door. He is still in the
  // doorway when he takes you, and the plate is shot that way.
  if (s4LitOn(g, side) && !g.shut[side]) { s4Kill(name, 'flash'); return; }
  if (g.shut[side]) {
    // Held out. He gives up on his own once the door has been shut on him.
    a.t += dt;
    if (a.t > 3.0) { a.at = 'away'; a.i = -1; a.t = 0; a.dwell = 0; }
    return;
  }
  // S4_DOOR_GRACE seconds of not being at this door and he is in. Standing at
  // the door zeroes it whether the door is open or shut — being there is the
  // answer, and it is a reset rather than a pause, so walking away starts the
  // whole seven again rather than resuming where it stopped.
  if (s4Facing(g, side)) { g.grace[side] = 0; return; }
  g.grace[side] += dt;
  // 'wait' — nobody answered the door at all, so he came the rest of the way in.
  // A different plate from 'flash' above precisely because it is a different
  // mistake, and the picture is the only thing that tells the player which.
  if (g.grace[side] >= S4_DOOR_GRACE) s4Kill(name, 'wait');
}

/* ---- Nightmare Foxy ---------------------------------------------------
   Cannot touch you from the hall, and the light sends him all the way back to
   the front yard. The closet is where that stops working. */
function s4UpdateFoxy(g, dt) {
  const a = g.who.foxy;

  if (a.at === 'away' || a.at === 'cam') {
    if (s4Step(g, 'foxy', dt)) {
      a.at = Math.random() < 0.5 ? 'hallL' : 'hallR';
      a.dwell = 0;
      a.peek = 1.0;                    // one second in the doorway, then gone
    }
    return;
  }

  if (a.at === 'hallL' || a.at === 'hallR') {
    const side = s4SideOf(a.at);
    // Pinned at the doorway the same way Bonnie and Chica are — see the note in
    // s4UpdateDoorPair. What it buys him here is the closet rather than the door,
    // so standing in front of him is what stops the eight seconds running out and
    // putting him somewhere the light no longer works.
    const pinned = s4Facing(g, side) && !s4LitOn(g, side);
    if (!pinned) a.dwell += dt;
    if (s4LitOn(g, side) && !g.shut[side]) {          // straight back to CAM 8
      a.at = 'cam'; a.cam = '8'; a.i = 0; a.t = 0; a.dwell = 0;
      s4Say(g, 'Foxy is back in the yard.');
      return;
    }
    if (a.dwell > 8) { a.at = 'closet'; a.dwell = 0; }  // ignored long enough
    return;
  }

  if (a.at === 'closet') {
    // The light does nothing now. Only the closet doors put him back.
    a.dwell += dt;
    if (a.dwell >= S4_CLOSET_DWELL && !g.shut.closet) kill('foxy');
  }
}

/* ---- Nightmare Freddy and the Freddles --------------------------------
   Two problems wearing one name. The freddles pile onto the bed behind you and
   have to be burned off before the third one lands; Freddy himself walks the
   whole house and is pushed back by tapping his camera, and the moment he
   steps off CAM 1 there is nothing left to push. */
function s4UpdateFreddy(g, dt) {
  const a = g.who.freddy;

  // --- the bed ---
  // Asleep this hour means asleep on the bed too. The freddles used to fall
  // back to a 30 second rate whenever Freddy's step was 0, which was harmless
  // while 0 only meant "not in this night's table" — but a level of 0 is now a
  // real state that Night 1 spends its first two hours in, and a bed filling up
  // during them would be the one thing moving in a house meant to be empty.
  // Only the GATHERING is gated, not the rest of this function: freddles that
  // are already on the bed when the hour turns must still burn off and must
  // still be able to kill, or a level dropping to 0 under them would strand
  // three of them there permanently and harmlessly.
  const rate = g.tune.step.freddy * 0.55;
  if (rate) {
    g.freddleT += dt;
    if (g.freddles < 3 && g.freddleT >= rate) {
      g.freddleT = 0; g.freddles++;
      if (g.freddles === 3) g.freddleWin = S4_FLASH_WINDOW;   // the window opens
      Sound.whisper();
    }
  }
  // The light burns them off rather than blinking them away: it has to be held
  // on the bed for S4_FREDDLE_BURN, and they stay on screen for all of it. The
  // progress PAUSES when you look away instead of resetting — losing it outright
  // would make a glance at a door cost you the whole burn.
  const burning = g.freddles > 0 && s4LitOn(g, 'bed');
  // Driven off the same flag, so the sound and the burn can never disagree.
  // Safe above the kill below rather than needing to dodge it: the freddles can
  // only take you while they are NOT lit, so a frame that kills is a frame this
  // has already switched off.
  Sound.fileLoop(S4_FREDDLE_SFX, burning);
  if (burning) {
    g.freddleBurn += dt;
    if (g.freddleBurn >= S4_FREDDLE_BURN) {
      g.freddles = 0; g.freddleT = 0; g.freddleWin = 0; g.freddleBurn = 0;
      s4Say(g, 'You burned them off.');
    }
  }
  // ...and the kill window only runs while the light is NOT on them. It is
  // shorter than the burn, so a player who is doing exactly the right thing
  // would otherwise die halfway through doing it.
  if (!burning && g.freddleWin > 0) {
    g.freddleWin -= dt;
    if (g.freddleWin <= 0) { kill('freddles'); return; }
  }

  // --- the walk ---
  if (a.at === 'away' || a.at === 'cam') {
    if (s4Step(g, 'freddy', dt)) kill('freddy');   // he was on CAM 1 and left it
  }
}

// Ten taps on the camera he is standing in pushes him a room back up the house.
function s4TapFreddy(g) {
  const a = g.who.freddy;
  if (a.at !== 'cam' || S4_CAMS[g.cam].id !== a.cam) return false;
  g.freddyTaps++;
  Sound.blip();
  if (g.freddyTaps < S4_FREDDY_TAPS) return true;
  g.freddyTaps = 0;
  a.i = Math.max(0, a.i - 1);
  a.cam = S4_CAST.freddy.path[a.i];
  a.t = 0;
  s4Say(g, 'He gave ground.');
  return true;
}

/* ---- Nightmare Mangle -------------------------------------------------
   Two routes out of the back yard. One in three she comes through a window
   into the right hall, where the light still works on her. Otherwise she takes
   the long way round the house and ends up in the closet, where it does not. */
function s4UpdateMangle(g, dt) {
  const a = g.who.mangle;

  if (a.at === 'away' || a.at === 'cam') {
    const wasBackYard = a.cam === '7';
    if (!s4Step(g, 'mangle', dt)) return;
    if (wasBackYard && a.i === 2) {
      // She just left CAM 7. One roll in three takes the window instead.
      if (Math.random() < 1 / 3) {
        a.at = 'hallR'; a.dwell = 0; a.window = true;
        Sound.bang();
        s4Say(g, 'Glass. Right hall.');
        return;
      }
    }
    if (a.i >= S4_CAST.mangle.path.length) { a.at = 'hallR'; a.dwell = 0; a.window = false; }
    return;
  }

  if (a.at === 'hallR') {
    a.dwell += dt;
    if (s4LitOn(g, 'right') && !g.shut.right) {
      a.at = 'cam'; a.cam = '8'; a.i = 0; a.t = 0; a.dwell = 0; a.window = false;
      s4Say(g, 'She went back.');
      return;
    }
    // Only the long way round ends in the closet. The window route just waits
    // in the hall until the light or the door deals with her.
    if (!a.window && a.dwell > 8) { a.at = 'closet'; a.dwell = 0; }
    return;
  }

  if (a.at === 'closet') {
    a.dwell += dt;
    if (a.dwell >= S4_CLOSET_DWELL && !g.shut.closet) kill('mangle');
  }
}

/* ---- Nightmare Fredbear ----------------------------------------------
   Arrives late and can turn up anywhere, and what he wants depends on where he
   landed: a door shut on him in a hall, ten flashes anywhere else. */
function s4UpdateFredbear(g, dt) {
  const a = g.who.fredbear;
  if (!g.tune.step.fredbear || g.hour < g.tune.fredbearFrom) return;

  if (a.at === 'away' || a.at === 'cam') {
    if (!s4Step(g, 'fredbear', dt)) return;
    a.at = ['hallL', 'hallR', 'closet', 'bed'][(Math.random() * 4) | 0];
    a.dwell = 0; a.flashes = 0;
    return;
  }

  const side = s4SideOf(a.at);
  if (side) {
    a.dwell += dt;
    if (g.shut[side]) { a.at = 'away'; a.i = -1; a.t = 0; return; }
    if (a.dwell > S4_DOOR_GRACE) kill('fredbear');
    return;
  }

  // Closet or bed: ten flashes. A closet door shut on him counts too, which is
  // handled in s4Toggle — this is the flashing half.
  const face = a.at === 'bed' ? 'bed' : 'closet';
  a.dwell += dt;
  if (s4LitOn(g, face) && !a.wasLit) { a.flashes++; }
  a.wasLit = s4LitOn(g, face);
  if (a.flashes >= S4_FLASHES_OFF) { a.at = 'away'; a.i = -1; a.t = 0; a.flashes = 0;
                                     s4Say(g, 'He is gone.'); return; }
  if (a.dwell > S4_CLOSET_DWELL) kill('fredbear');
}

/* ---- Nightmarionne ----------------------------------------------------
   Rare and built to punish the habits the rest of the game teaches. On the bed
   she is a countdown that only the light stops. In the RIGHT hall the light
   kills you on the second flash and the door is the answer; in the LEFT hall
   it is the exact reverse, and shutting the door is how you die. */
function s4UpdatePuppet(g, dt) {
  const p = g.puppet;
  if (!g.tune.puppet) return;

  if (p.at === 'away') {
    p.t += dt;
    if (p.t < g.tune.puppet) return;
    p.t = 0; p.flashes = 0; p.kill = 0; p.wasLit = false;
    p.at = ['bed', 'hallL', 'hallR', 'closet'][(Math.random() * 4) | 0];
    Sound.whisper();
    return;
  }

  if (p.at === 'closet') {                      // only the doors move her
    p.t += dt;
    if (p.t >= S4_CLOSET_DWELL && !g.shut.closet) kill('puppet');
    return;
  }

  if (p.at === 'hallR') {                       // the light is the trap here
    const lit = s4LitOn(g, 'right') && !g.shut.right;
    if (lit && !p.wasLit) p.flashes++;
    p.wasLit = lit;
    if (p.flashes >= 2) { kill('puppet'); return; }
    p.t += dt;
    if (p.t > S4_DOOR_GRACE * 2) kill('puppet');
    return;
  }

  // The bed and the left hall both want ten flashes, and both run a clock that
  // the light itself pauses.
  const face = p.at === 'bed' ? 'bed' : 'left';
  const lit = s4LitOn(g, face) && (face === 'bed' || !g.shut.left);
  if (lit && !p.wasLit) p.flashes++;
  p.wasLit = lit;
  if (p.flashes >= S4_FLASHES_OFF) {
    p.at = 'away'; p.t = 0; p.flashes = 0;
    s4Say(g, 'She let go.');
    return;
  }
  if (lit) return;                              // spec: the timer pauses on light
  p.kill += dt;
  if (p.kill >= S4_PUPPET_KILL) kill('puppet');
}

/* What being seen sounds like. It runs while Nightmare is CAUGHT in the light —
   on the bed or in the closet with the beam on him — and stops the instant the
   beam does.

   fileLoop rather than a one-shot, and that is the whole requirement: the sound
   has to cut with the light, and Sound.play would carry on for its own 1.43s
   after the light went out. fileLoop also rewinds to 0 when it stops, so the next
   flash starts it from the top rather than partway in, and being idempotent it
   costs nothing to drive every frame. The shell owns its lifetime exactly the way
   it owns the ambience — pause freezes it, a death or a win cuts it.

   The halls and the cameras are deliberately not included. The light at a door
   kills in one second and a camera is a search, not an exposure; the bed and the
   closet are the only two places where being SEEN is the thing that happens. */
const S4_NIGHTMARE_LIT_SFX = 'audio/s4-nightmare-lit.ogg';
Sound.load(S4_NIGHTMARE_LIT_SFX);
function s4NightmareLit(g) {
  const n = g.nightmare;
  Sound.fileLoop(S4_NIGHTMARE_LIT_SFX,
    !!g.tune.nightmare && (n.at === 'bed' || n.at === 'closet') && s4LitOn(g, n.at));
}

/* ---- Nightmare (Night 6) ----------------------------------------------
   Alone, and every rule is tighter. On a camera you have five seconds to find
   him. At a door you have one second from the light going on. On the bed or in
   the closet he wants ten flashes — unless he laughed on the way in, and then
   flashing him is the wrong answer entirely. */
function s4UpdateNightmare(g, dt) {
  const n = g.nightmare;
  if (!g.tune.nightmare) return;

  if (n.at === 'away') {
    // His level is the wait between appearances, and it climbs through the
    // night: 0 at 12AM (he does not come at all), then 10, 15 and 20. A flat
    // twelve seconds used to live here, which made the whole night one speed.
    const wake = g.tune.nightmareSecs;
    if (!wake) return;
    n.t += dt;
    if (n.t < wake) return;
    n.t = 0; n.flashes = 0; n.look = 0; n.seen = 0; n.doorT = 0; n.armed = false; n.wasLit = false;
    const roll = Math.random();
    if (roll < 0.4) {
      n.at = 'cam';
      n.cam = S4_CAMS[(Math.random() * S4_CAMS.length) | 0].id;
      n.look = S4_NIGHTMARE_LOOK;
    } else if (roll < 0.7) {
      n.at = Math.random() < 0.5 ? 'hallL' : 'hallR';
    } else {
      n.at = Math.random() < 0.5 ? 'bed' : 'closet';
      // The laugh is the tell, and it flips what the answer is.
      n.laughed = Math.random() < 0.5;
      if (n.laughed) { Sound.whisper(); s4Say(g, 'Something laughed.'); }
    }
    return;
  }

  if (n.at === 'cam') {
    // Being watched holds him: the kill clock stops and the watch clock runs.
    // He only goes once the feed has stayed on him for S4_NIGHTMARE_SEEN in
    // one go — look away and the watch starts over, and he starts closing in
    // again from where he left off.
    if (g.view === 'cams' && S4_CAMS[g.cam].id === n.cam) {
      n.seen += dt;
      if (n.seen >= S4_NIGHTMARE_SEEN) {
        n.at = 'away'; n.t = 0; n.seen = 0; s4Say(g, 'You found him.');
      }
      return;
    }
    n.seen = 0;
    n.look -= dt;
    if (n.look <= 0) kill('nightmare');
    return;
  }

  const side = s4SideOf(n.at);
  if (side) {
    // With the light off he simply waits, for as long as it takes — which is
    // what makes checking cost. The first time the beam lands on him through an
    // open door the clock ARMS, and from then on it runs whether the light
    // stays on him or not: seeing him is the trigger, and the only answer is
    // the door, shut within S4_NIGHTMARE_DOOR. Shutting it is what sends him
    // away (s4Toggle), which is why nothing here has to disarm.
    if (!n.armed && s4LitOn(g, side) && !g.shut[side]) n.armed = true;
    if (n.armed) {
      n.doorT += dt;
      if (n.doorT >= S4_NIGHTMARE_DOOR) kill('nightmare');
    }
    return;
  }

  // Bed or closet.
  const face = n.at === 'bed' ? 'bed' : 'closet';
  const lit = s4LitOn(g, face);
  n.t += dt;
  if (n.laughed) {
    // He laughed: the closet wants its doors, the bed wants the light HELD.
    if (face === 'closet') { if (n.t > S4_CLOSET_DWELL) kill('nightmare'); return; }
    if (lit) { n.flashes = 0; if (n.t > 6) { n.at = 'away'; n.t = 0; s4Say(g, 'It passed.'); } }
    else if (n.t > S4_PUPPET_KILL) kill('nightmare');
    return;
  }
  if (lit && !n.wasLit) n.flashes++;
  n.wasLit = lit;
  if (n.flashes >= S4_FLASHES_OFF) { n.at = 'away'; n.t = 0; s4Say(g, 'It passed.'); return; }
  if (n.t > S4_CLOSET_DWELL) kill('nightmare');
}

/* ---------------------------------------------------------------- update */

function s4Update(dt) {
  const g = G;
  // The shared shell owns everything after a death: it holds the plate for
  // SCARE_SECS, takes it down, and puts up GAME OVER. Counting endT here
  // instead would leave the jumpscare on screen forever.
  if (g.ending) { updateEnding(dt); return; }
  if (g.hintT > 0) g.hintT = Math.max(0, g.hintT - dt);
  // Every peek runs down on its own whether or not the player was looking.
  for (const n in g.who) if (g.who[n].peek > 0) g.who[n].peek -= dt;

  /* ---- clock ---- */
  g.clock += dt;
  const h = Math.floor(g.clock / S4_HOUR_SECS);
  if (h !== g.hour) {
    g.hour = h;
    if (g.hour >= 6) { winNight(); return; }
    // The hour IS the difficulty in Game 4 — every character has six levels and
    // this is where they change hands. Rebuilt rather than mutated so a level
    // that drops back down (Chica and Foxy both do, at 4AM on Night 5) takes
    // effect the same way one that climbs does.
    //
    // Nobody's progress is disturbed by it: s4Tune only produces the interval
    // between steps, and each character's own clock, path index and dwell live
    // in g.who and are not touched here. Somebody four seconds into a six
    // second wait keeps those four seconds.
    g.tune = s4Tune(g.night, g.hour);
    Sound.chime();
    if (g.tune.nightmare) Sound.play(S4_HOUR_SFX);
  }

  // Above the Night 6 split so it is driven on both paths — it is the one thing
  // in this update that every night agrees on, even if what it does on Night 6
  // is switch itself off.
  s4Ambience(g);

  // s4NightmareLit runs BEFORE the update, not after, and the order is load
  // bearing: s4UpdateNightmare can kill(), and kill() calls Sound.stopFiles().
  // Driving the loop afterwards would find him still lit on the bed and start it
  // up again on top of the jumpscare, a frame after the shell had just cut it.
  // s4Whispers runs AFTER the update rather than before it, unlike its neighbour
  // above: it has to hear the arrival on the frame it happens, and it carries its
  // own g.ending guard for the stopFiles hazard that ordering would otherwise
  // create. See the comment on s4Whispers.
  if (g.tune.nightmare) {
    s4NightmareLit(g); s4UpdateNightmare(g, dt); s4Whispers(g); s4Kitchen(g); return;
  }

  s4DoorHold(g, dt);
  if (g.ending) return;
  s4UpdateDoorPair(g, 'bonnie', dt);
  if (g.ending) return;
  s4UpdateDoorPair(g, 'chica', dt);
  if (g.ending) return;
  s4UpdateFoxy(g, dt);
  if (g.ending) return;
  s4UpdateFreddy(g, dt);
  if (g.ending) return;
  s4UpdateMangle(g, dt);
  if (g.ending) return;
  s4UpdateFredbear(g, dt);
  if (g.ending) return;
  s4UpdatePuppet(g, dt);
  if (g.ending) return;

  s4Kitchen(g);

  // The breathing and the footsteps. Both are deliberately the last things
  // worked out each frame, so they always agree with where everyone actually
  // ended up rather than with where they were part-way through the update.
  //
  // g.breath stays WHO is at a door irrespective of where the player is looking
  // — that is the simulation's own state and other things read it. Whether the
  // player can HEAR it is the separate question, and the answer is that they
  // have to be standing there.
  const b = s4AtDoor(g, 'left') ? 'left' : s4AtDoor(g, 'right') ? 'right' : null;
  g.breath = b;
  Sound.fileLoop(S4_BREATH_SFX, !!b && s4Facing(g, b));
  s4Footsteps(g);
}

// Chica in the kitchen takes the kitchen camera with her, exactly as she does
// in Game 1: you get the audio and nothing to look at.
function s4Kitchen(g) {
  g.kitchenOut = !!(g.who.chica && g.who.chica.at === 'cam' && g.who.chica.cam === '4');
  // Driven every frame rather than on the change, the way Game 1's updateKitchen
  // is. fileLoop is idempotent — it only acts when the element is not already in
  // the state asked for — so this costs nothing, and it means the loop repairs
  // itself if anything else ever stops it out from under this.
  Sound.fileLoop(S4_KITCHEN_SFX, g.kitchenOut);
}

// The night's noise floor. Driven every frame for the same reason the kitchen
// is: fileLoop only acts when the element is not already in the state asked
// for, so this is free, and the bed repairs itself if anything ever stops it
// out from under the night. Night 6 runs its own bed instead — see S4_AMBIENCE.
//
// Driven every frame as a pair rather than switched once on the change: fileLoop
// only acts when the element is not already in the state asked for, so the two
// calls cost nothing and the wrong one can never be left running if the night's
// tuning changes under them.
function s4Ambience(g) {
  Sound.fileLoop(S4_AMBIENCE,    !g.tune.nightmare);
  Sound.fileLoop(S4_AMBIENCE_N6,  g.tune.nightmare);
}

/* How deep into a hall someone is, as a number that only goes up while they are
   coming: 0 not in a hall, 1 in the hall, 2 right outside the door.

   Stage 2 is only ever Bonnie and Chica, because s4AtDoor is what defines it —
   Foxy, Mangle and Fredbear stand in these halls too but have no door stage, so
   they make one footstep on the way in and nothing after. */
function s4HallStage(g, name) {
  const side = s4SideOf(g.who[name].at);
  if (!side) return 0;
  return s4AtDoor(g, side) === name ? 2 : 1;
}

/* One footstep per move that closes distance. Worked out by comparing this
   frame's stage against last frame's rather than by calling a sound from inside
   each of the five updaters — they all reach the halls by different routes
   (Foxy rolls a side, Mangle can come through a window, Fredbear picks from
   four places at once) and a per-updater call would have been five chances to
   forget one, and to double up when a character moved twice in a frame.

   Only increases fire. A character leaving is already told by their peek plate
   and by the breathing stopping, and a footstep there would read as an arrival.
   Nightmare is not in g.who and so makes none of these — Night 6 stays as silent
   as its ambience, which is deliberate until that night's plan says otherwise. */
function s4Footsteps(g) {
  for (const n in g.who) {
    const now = s4HallStage(g, n);
    if (now > (g.hallStage[n] || 0)) Sound.play(S4_HALL_STEP_SFX);
    g.hallStage[n] = now;
  }
}

/* Nightmare arriving on a camera. Fires on the transition onto one, never for
   standing there, and never twice over — a second arrival while the cue is
   still running passes in silence rather than restarting it or queueing behind
   it. The state still changes underneath; only the sound is skipped.

   The g.ending guard is the same hazard s4NightmareLit answers, from the other
   side: kill() runs Sound.stopFiles(), so anything that starts a sound after
   the update has run can put one on top of a jumpscare the shell just cut. An
   arrival cannot actually coincide with a kill — he needs S4_NIGHTMARE_LOOK on
   the feed before he takes you — but that is a fact about the current tuning
   rather than something this should be relying on. */
function s4Whispers(g) {
  const on = g.nightmare.at === 'cam';
  if (on && !g.nmOnCam && !g.ending && !Sound.playing(S4_WHISPER_SFX)) {
    Sound.play(S4_WHISPER_SFX);
  }
  g.nmOnCam = on;
}

/* ------------------------------------------------------------------ draw */

function s4Render() {
  const g = G;
  ctx.save();
  if (g.view === 'cams') s4DrawCams(g); else s4DrawRoom(g);
  ctx.restore();
  s4DrawHUD(g);
  vign();
}

// Everything in the room is drawn rather than photographed — Game 4 has no art
// yet, and the shapes carry the information the player needs: which way you are
// facing, what is shut, and whether the light is on.
// Which photograph this view is, or null for the four drawn rooms below. Kept
// as one dispatch so the room and the plate can never disagree about the face.
function s4RoomPlate(g) {
  if (g.face === 'main')   return s4Art(g).main;
  if (g.face === 'bed')    return s4BedPlate(g);
  if (g.face === 'closet') return s4ClosetPlate(g);
  if (g.face === 'left' || g.face === 'right') return s4HallPlate(g, g.face);
  return null;
}

function s4DrawRoom(g) {
  const lit = g.light;

  // A photographed view draws its plate and stops — the picture already shows
  // the light, the doors and whoever is standing in them. The drawn room below
  // stays as the fallback for anything that has not decoded yet.
  const plate = s4RoomPlate(g);
  if (plate && s4Cover(plate)) {
    s4DrawControls(g);
    grain(0.03);
    return;
  }

  ctx.fillStyle = S4_C.ink; ctx.fillRect(0, 0, W, H);

  // the cone, drawn first so everything else sits inside it
  if (lit) {
    const gr = ctx.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, 520);
    gr.addColorStop(0, 'rgba(226,214,255,.16)');
    gr.addColorStop(1, 'rgba(226,214,255,0)');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
  }

  const wall = lit ? '#241d38' : '#100c1c';
  ctx.fillStyle = wall; ctx.fillRect(0, 70, W, 380);
  ctx.fillStyle = lit ? '#191330' : '#0a0714'; ctx.fillRect(0, 450, W, H - 450);

  if (g.face === 'main')                       s4DrawMain(g, lit);
  else if (g.face === 'left' || g.face === 'right') s4DrawDoorway(g, g.face, lit);
  else if (g.face === 'closet')                s4DrawCloset(g, lit);
  else                                         s4DrawBed(g, lit);

  s4DrawControls(g);
  grain(0.03);
}

/* The middle of the room. Everything is visible from here and nothing is
   covered from here, which is the trade the whole game is built on: this is the
   only place the tablet works and the only place any of the four is reachable
   from, and it is also the one place you are not standing at a door.
   The two doorways are drawn in perspective at the edges so the arrows have
   something to point at, and whoever is in one shows as a shape at that end. */
function s4DrawMain(g, lit) {
  const cx = W / 2;

  ctx.fillStyle = lit ? '#0f0b1c' : '#070510';        // the far wall, the closet
  ctx.fillRect(cx - 250, 150, 500, 300);
  ctx.strokeStyle = S4_C.line; ctx.lineWidth = 4;
  ctx.strokeRect(cx - 250, 150, 500, 300);
  if (g.shut.closet) {
    ctx.strokeStyle = S4_C.edge; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cx, 154); ctx.lineTo(cx, 446); ctx.stroke();
  }
  s4Label('CLOSET', cx - 250, 138);

  // The side walls run out to the edges, and the doorways sit in them.
  [['left', 150], ['right', W - 310]].forEach(([side, x]) => {
    ctx.fillStyle = lit ? '#0b0816' : '#05040c';
    ctx.fillRect(x, 176, 160, 268);
    ctx.strokeStyle = g.shut[side] ? S4_C.edge : S4_C.line; ctx.lineWidth = 4;
    ctx.strokeRect(x, 176, 160, 268);
    if (g.shut[side]) {
      ctx.fillStyle = lit ? '#241c38' : '#120d20';
      ctx.fillRect(x + 6, 182, 148, 256);
    } else if (s4InHall(g, side) || g.puppet.at === s4HallOf(side)
                                 || g.nightmare.at === s4HallOf(side)) {
      s4DrawShape(x + 80, 436, 0.52, lit);
    }
    s4Label(side === 'left' ? 'LEFT DOOR' : 'RIGHT DOOR', x, 164);
  });

  // The bed is behind you and cannot be seen from the chair. This used to be
  // half of a pair with the FREDDLES n / 3 readout, which is now gone — so it is
  // the last instructional caption left in Game 4 and the odd one out. Kept only
  // because it was not part of the sweep that took the others; it should go the
  // same way the moment the bed is discoverable without it.
  ctx.fillStyle = S4_C.dim; ctx.font = '12px Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('THE BED IS BEHIND YOU', cx, 470);
  ctx.textAlign = 'left';
}

function s4DrawDoorway(g, side, lit) {
  // The frame starts below the closet arrow and the breathing warning that sits
  // under it — at the old y the warning printed across the top of the doorway.
  const x = W / 2 - 150;
  ctx.fillStyle = lit ? '#0d0a16' : '#05040a';
  ctx.fillRect(x, 150, 300, 300);
  ctx.strokeStyle = S4_C.line; ctx.lineWidth = 6;
  ctx.strokeRect(x, 150, 300, 300);

  if (g.shut[side]) {
    ctx.fillStyle = lit ? '#2c2344' : '#150f24';
    ctx.fillRect(x + 8, 158, 284, 284);
    ctx.fillStyle = S4_C.dim; ctx.font = 'bold 20px Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SHUT', W / 2, 300);
    ctx.textAlign = 'left';
  } else {
    const who = s4InHall(g, side);
    const atDoor = s4AtDoor(g, side);
    const pup = g.puppet.at === s4HallOf(side);
    const nm  = g.nightmare.at === s4HallOf(side);
    if (who || pup || nm) s4DrawShape(W / 2, 430, atDoor || pup || nm ? 1.0 : 0.62, lit);
  }
  s4Label(side === 'left' ? 'LEFT DOOR' : 'RIGHT DOOR', x, 136);
}

function s4DrawCloset(g, lit) {
  const x = W / 2 - 190;
  ctx.fillStyle = lit ? '#0c0916' : '#05040a';
  ctx.fillRect(x, 120, 380, 330);
  ctx.strokeStyle = S4_C.line; ctx.lineWidth = 6;
  ctx.strokeRect(x, 120, 380, 330);
  if (g.shut.closet) {
    ctx.fillStyle = lit ? '#2c2344' : '#150f24';
    ctx.fillRect(x + 8, 128, 364, 314);
    ctx.strokeStyle = S4_C.edge; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(W / 2, 128); ctx.lineTo(W / 2, 442); ctx.stroke();
    ctx.fillStyle = S4_C.dim; ctx.font = 'bold 20px Impact, sans-serif';
    ctx.textAlign = 'center'; ctx.fillText('SHUT', W / 2, 300); ctx.textAlign = 'left';
  } else {
    const who = s4InCloset(g);
    const pup = g.puppet.at === 'closet', nm = g.nightmare.at === 'closet';
    if (who || pup || nm) s4DrawShape(W / 2, 440, 1.0, lit);
  }
  s4Label('CLOSET', x, 106);
}

function s4DrawBed(g, lit) {
  ctx.fillStyle = lit ? '#1d1730' : '#0b0816';
  ctx.fillRect(240, 250, 800, 200);
  ctx.strokeStyle = S4_C.line; ctx.lineWidth = 5;
  ctx.strokeRect(240, 250, 800, 200);
  ctx.fillStyle = lit ? '#2a2143' : '#120d20';
  ctx.fillRect(260, 190, 200, 70);              // the pillow

  for (let i = 0; i < g.freddles; i++) {
    const fx = 470 + i * 150;
    s4DrawShape(fx, 262, 0.34, lit);
  }
  const pup = g.puppet.at === 'bed', nm = g.nightmare.at === 'bed';
  const fb  = g.who.fredbear && g.who.fredbear.at === 'bed';
  if (pup || nm || fb) s4DrawShape(880, 262, 0.8, lit);
  s4Label('BED', 240, 236);
}

// One silhouette for all of them. Which one it is has never been the question
// in this game — where it is, and whether the light is the answer, is.
function s4DrawShape(x, footY, scale, lit) {
  ctx.save();
  ctx.translate(x, footY); ctx.scale(scale, scale);
  ctx.globalAlpha = lit ? 0.95 : 0.5;
  ctx.fillStyle = lit ? '#221a33' : '#0d0a16';
  ctx.beginPath();
  ctx.moveTo(-70, 0); ctx.lineTo(-52, -170); ctx.lineTo(52, -170); ctx.lineTo(70, 0);
  ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.arc(0, -212, 54, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(-46, -292, 26, 68); ctx.fillRect(20, -292, 26, 68);   // ears
  ctx.globalAlpha = 1;
  ctx.save();
  ctx.shadowColor = '#ffd9a0'; ctx.shadowBlur = 22;
  ctx.fillStyle = '#fff2d0';
  ctx.beginPath(); ctx.arc(-20, -220, 8, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(20, -220, 8, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.restore();
}

function s4Label(t, x, y) {
  ctx.fillStyle = S4_C.dim; ctx.font = '12px Consolas, monospace';
  ctx.fillText(t, x, y);
}

function s4Btn(r, label, sub, on) {
  ctx.fillStyle = on ? 'rgba(120,90,200,.30)' : 'rgba(14,10,24,.88)';
  rr(r.x, r.y, r.w, r.h, 8); ctx.fill();
  ctx.strokeStyle = on ? S4_C.hot : S4_C.line; ctx.lineWidth = 3;
  rr(r.x, r.y, r.w, r.h, 8); ctx.stroke();
  ctx.fillStyle = on ? '#efe6ff' : S4_C.text;
  ctx.font = 'bold 17px Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, r.x + r.w / 2, r.y + (sub ? 26 : 36));
  if (sub) {
    ctx.font = '10px Consolas, monospace'; ctx.fillStyle = S4_C.dim;
    ctx.fillText(sub, r.x + r.w / 2, r.y + 44);
  }
  ctx.textAlign = 'left';
}

function s4DrawControls(g) {
  // Out at a spot, only the arrow that brought you here is live — it is the way
  // back. The other three are drawn dimmed so the map stays readable, but they
  // are not routes from where you are standing.
  for (const a of S4_ARROWS) {
    const here = g.face === a.face, home = g.face === 'main';
    ctx.globalAlpha = (home || here) ? 1 : 0.28;
    s4Btn(S4_UI[a.rect], a.glyph, here ? 'BACK' : a.key, here);
    ctx.globalAlpha = 1;
  }
  // The tablet is only a control from the chair.
  ctx.globalAlpha = g.face === 'main' ? 1 : 0.28;
  s4Btn(S4_UI.tablet, 'MONITOR', g.face === 'main' ? '[ TAB ]' : 'CHAIR ONLY',
        g.view === 'cams');
  ctx.globalAlpha = 1;

  const which = g.face === 'left' ? 'left' : g.face === 'right' ? 'right'
              : g.face === 'closet' ? 'closet' : null;
  if (which) s4Btn(S4_UI.door, g.shut[which] ? 'OPEN' : 'SHUT', '[ D ]', g.shut[which]);
}

function s4DrawCams(g) {
  ctx.fillStyle = '#05040a'; ctx.fillRect(0, 0, W, H);
  const cam = S4_CAMS[g.cam];

  if (g.kitchenOut && cam.id === '4') {
    feedBase('#1a1626', '#05040a');
    grain(0.34);
    ctx.fillStyle = S4_C.warn; ctx.font = 'bold 30px Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('POOR CONNECTION', 470, 300);
    ctx.font = '13px Consolas, monospace'; ctx.fillStyle = S4_C.dim;
    ctx.fillText('CAM 4  —  KITCHEN', 470, 330);
    ctx.textAlign = 'left';
  } else if (ready(s4CamPlate(g, cam.id))) {
    // A photographed camera draws its plate and stops: whoever is in the field
    // is already in the picture, so none of the drawn silhouettes below run.
    // The grain is dialled back from the drawn feed's — the photograph carries
    // its own, and doubling it was what buried Freddy out in the corn.
    //
    // One branch for all three of them now rather than one apiece. It keeps the
    // property the separate branches had, which is the one that matters: a
    // camera with no entry in S4_PHOTO_CAMS, or one whose plate for the current
    // occupancy has not been shot, hands back nothing and drops through to the
    // drawn feed on its own.
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    drawFit(s4CamPlate(g, cam.id), 0, 0, 944, H);
    grain(0.05);
  } else {
    feedBase('#171327', '#05040a');
    const cx = 470, base = H - 40;
    ctx.fillStyle = '#0d0a18';
    ctx.beginPath();
    ctx.moveTo(0, base); ctx.lineTo(944, base);
    ctx.lineTo(cx + 190, 250); ctx.lineTo(cx - 190, 250);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#100c1e'; ctx.fillRect(cx - 190, 110, 380, 140);

    for (const n in g.who) {
      const a = g.who[n];
      if (a.at === 'cam' && a.cam === cam.id) {
        s4DrawShape(cx + (n === 'freddy' ? 150 : -120), base - 30, 0.72, true);
      }
    }
    if (g.nightmare.at === 'cam' && g.nightmare.cam === cam.id) {
      s4DrawShape(cx, base - 30, 0.9, true);
    }
    grain(0.09);
  }

  // the tablet's own panel
  ctx.fillStyle = 'rgba(8,6,16,.92)';
  rr(S4_MAP.x, S4_MAP.y, S4_MAP.w, S4_MAP.h, 10); ctx.fill();
  ctx.strokeStyle = S4_C.line; ctx.lineWidth = 3;
  rr(S4_MAP.x, S4_MAP.y, S4_MAP.w, S4_MAP.h, 10); ctx.stroke();
  ctx.fillStyle = S4_C.text; ctx.font = '12px Consolas, monospace';
  ctx.fillText('HOUSE CAMERAS', S4_MAP.x + 14, S4_MAP.y + 26);

  for (let i = 0; i < S4_CAMS.length; i++) {
    const r = s4CamBtnRect(i), c = S4_CAMS[i];
    s4Btn(r, 'CAM ' + c.id, c.name.toUpperCase(), i === g.cam);
  }

  // Freddy's tap counter used to be printed over his feed. It is gone with the
  // rest of Game 4's words: finding out that clicking him works is the mechanic,
  // and a label reading CLICK HIM BACK 3 / 10 was doing that discovery for the
  // player. g.freddyTaps still counts exactly as it did — it is only unprinted.
  s4Btn(S4_UI.tablet, 'ROOM', '[ TAB ]', false);
}

function s4DrawHUD(g) {
  ctx.fillStyle = S4_C.text;
  ctx.font = 'bold 34px Impact, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(hourLabel(g.hour), W - 24, 58);
  ctx.font = '13px Consolas, monospace'; ctx.fillStyle = S4_C.dim;
  ctx.fillText('NIGHT ' + g.night, W - 24, 78);
  ctx.textAlign = 'left';

  /* Three readouts used to print here and all three are gone: BREATHING when one
     of them reached a door, FREDDLES n / 3 while they gathered on the bed, and
     the fading line s4Say put up after anything worked. Game 4 tells you these
     things without words now, and every one of them already had a channel:

       breathing  Sound.whisper() fires the moment g.breath changes. The comment
                  that used to sit here said the breathing is meant to be HEARD
                  rather than seen, and then printed it on screen anyway.
       freddles   the bed art is per-count — s4-bed-freddles1/2/3.webp — so
                  turning round and looking at the bed is the counter.
       s4Say      every line it showed followed something the player could see or
                  hear happen: a shape leaving the hall, the whisper stopping.

     g.breath, g.freddles and g.hint are all still maintained. Nothing was taken
     out of the simulation — only its subtitles. */
}

/* ----------------------------------------------------------------- input */

/* An arrow is a round trip, not a destination. Pressing it from the middle of
   the room walks you out to that spot; pressing the SAME one again walks you
   back. Pressing a different one while you are already out does nothing at all
   — there is no path from the left door to the bed that does not go through the
   chair, and pretending otherwise would let a player cover two things at once. */
function s4Go(g, f) {
  if (g.view === 'cams') { s4SetView(g, 'room'); return; }
  if (g.face === f)      { g.face = 'main'; Sound.step(); return; }
  if (g.face !== 'main') { s4Say(g, 'Back to the middle of the room first.'); return; }
  g.face = f;
  Sound.step();
}

function s4SetView(g, v) {
  if (g.view === v) return;
  // The tablet is on the chair. Standing at a door with it is exactly the thing
  // the layout exists to prevent, so it simply does not come up from out there.
  if (v === 'cams' && g.face !== 'main') {
    s4Say(g, 'The monitor is back in the middle of the room.');
    return;
  }
  g.view = v;
  g.monitor = v === 'cams';
  g.freddyTaps = 0;
  if (v === 'cams') Sound.staticOn(); else Sound.staticOff();
}

function s4MouseDown(p) {
  const g = G;
  if (!g || g.ending) return;

  if (inRect(p, S4_UI.tablet)) { s4SetView(g, g.view === 'cams' ? 'room' : 'cams'); return; }

  if (g.view === 'cams') {
    for (let i = 0; i < S4_CAMS.length; i++) {
      if (inRect(p, s4CamBtnRect(i))) { g.cam = i; g.freddyTaps = 0; Sound.blip(); return; }
    }
    s4TapFreddy(g);            // anywhere on the feed counts as a tap
    return;
  }

  for (const a of S4_ARROWS) {
    if (inRect(p, S4_UI[a.rect])) { s4Go(g, a.face); return; }
  }
  if (inRect(p, S4_UI.door)) {
    const w = g.face === 'left' ? 'left' : g.face === 'right' ? 'right'
            : g.face === 'closet' ? 'closet' : null;
    if (w) s4Toggle(g, w);
    return;
  }
  s4Flash(g, true);            // anywhere else in the room is the flashlight
}

function s4MouseUp() { const g = G; if (g) s4Flash(g, false); }

function s4KeyDown(k, e) {
  const g = G;
  if (!g || g.ending) return;
  if (k === 'arrowleft')  { s4Go(g, 'left');   e.preventDefault(); return; }
  if (k === 'arrowright') { s4Go(g, 'right');  e.preventDefault(); return; }
  if (k === 'arrowdown')  { s4Go(g, 'bed');    e.preventDefault(); return; }
  // Up for the closet, because the closet is what is drawn at the top of the
  // screen. 'c' still works for anyone who learned it the other way.
  if (k === 'arrowup')    { s4Go(g, 'closet'); e.preventDefault(); return; }
  if (k === 'c')          { s4Go(g, 'closet'); return; }
  if (k === 'tab')        { s4SetView(g, g.view === 'cams' ? 'room' : 'cams');
                            e.preventDefault(); return; }
  if (k === 'd') {
    const w = g.face === 'left' ? 'left' : g.face === 'right' ? 'right'
            : g.face === 'closet' ? 'closet' : null;
    if (w && g.view === 'room') s4Toggle(g, w);
    return;
  }
  if (k === ' ' || k === 'f') { if (g.view === 'room') s4Flash(g, true); e.preventDefault(); return; }
  if (g.view === 'cams' && k >= '1' && k <= '8') {
    g.cam = s4CamIndex(k); g.freddyTaps = 0; return;
  }
}

function s4KeyUp(k) {
  const g = G;
  if (!g) return;
  if (k === ' ' || k === 'f') s4Flash(g, false);
}

GAMES.s4 = {
  scare:  S4_SCARE,
  sixam:  S4_SIXAM_SFX,
  init:   night => s4Fresh(night),
  update: dt => s4Update(dt),
  render: () => s4Render(),
  onDown: p => s4MouseDown(p),
  onUp:   () => s4MouseUp(),
  onKey:  (k, e) => s4KeyDown(k, e),
  onKeyUp: k => s4KeyUp(k),
  // The light is a held control, so it must not survive a pause — coming back
  // with it still on would flash whoever walked up while the menu was open.
  // The oven needs nothing here any more. It used to be a synth loop that had to
  // be stopped and restarted by hand; as a file loop the shell's holdFiles and
  // resumeFiles already catch it either side of the pause menu.
  onPause:  () => { const g = G; if (g) s4Flash(g, false); Sound.staticOff(); },
  onResume: () => { const g = G; if (!g) return;
                    if (g.view === 'cams') Sound.staticOn(); }
};

