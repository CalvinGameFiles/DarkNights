"use strict";
/* ======================================================================
   GAME 3 — FAZBEAR FRIGHTS

   One animatronic that can kill you and six that cannot. Springtrap walks CAM
   10 down to CAM 1 and the whole game is spent pushing him back up it with the
   audio lure, while three systems run down on 30 second clocks and the phantoms
   knock them over early.

   Everything below is drawn rather than photographed — Game 3 has no room art —
   so the rooms are procedural and the cast are silhouettes. Only the jumpscare
   plates are real files. Swapping a drawn room for a photo later means changing
   one function, not the AI.
   ====================================================================== */

const S3_HOUR_SECS = 45;                 // 6 hours -> a 4.5 minute night

/* ---- the building ------------------------------------------------------
   Ten cameras on the main board and five vent cameras on a second one. The two
   boards are a deliberate cost: the vents are where he is answered and you
   cannot watch them and the halls at the same time. */
const S3_CAMS = [
  { id: '1',  name: 'Office Hall'     },
  { id: '2',  name: 'Hall Junction'   },
  { id: '3',  name: 'Storage'         },
  { id: '4',  name: 'Attraction Hall' },
  { id: '5',  name: 'Spring Room'     },
  { id: '6',  name: 'Prop Store'      },
  { id: '7',  name: 'Arcade'          },
  { id: '8',  name: 'Puppet Display'  },
  { id: '9',  name: 'Back Corridor'   },
  { id: '10', name: 'Entrance'        }
];

// Each vent hangs off one main camera, and what it costs you depends entirely on
// which one he picked. Two of these five end the night outright.
const S3_VENTS = [
  { id: '1A', name: 'Vent — Entrance',       from: '10', dest: 'kill'   },
  { id: '1B', name: 'Vent — Back Corridor',  from: '9',  dest: 'cam1'   },
  { id: '1C', name: 'Vent — Puppet Display', from: '8',  dest: 'cam1'   },
  { id: '1D', name: 'Vent — Spring Room',    from: '5',  dest: 'window' },
  { id: '1E', name: 'Vent — Hall Junction',  from: '2',  dest: 'kill'   }
];

// The walk, front to back. He starts at the END of this list and works toward
// the start; stepping off CAM 2 puts him outside the window, not on CAM 1, which
// is why CAM 1 is not in it. CAM 1 is only ever reached from the window or from
// vents 1B and 1C.
const S3_ROUTE = ['10', '9', '8', '7', '6', '5', '4', '3', '2'];

const S3_VENT_BY_CAM = {}, S3_VENT_BY_ID = {};
S3_VENTS.forEach(v => { S3_VENT_BY_CAM[v.from] = v; S3_VENT_BY_ID[v.id] = v; });

/* ---- Springtrap's numbers ----------------------------------------------
   He does not cross a camera in one step. Every room holds him for two:

     phase 1 — he has just walked in, and is standing at the back of it
     phase 2 — he has crossed it and is on his way out the other side

   Leaving only happens off phase 2, which is also where the 1/3 vent roll is
   made, so a room is always two ticks of his clock whichever way he goes out of
   it. The audio lure moves him exactly one of those steps back: off phase 2 he
   drops to phase 1 of the same room, and off phase 1 he is pulled all the way
   back into phase 2 of the room behind. That makes the whole map twice as long
   as it was and the lure worth half as much, which leaves the tug of war at the
   same ratio and simply plays it out at half speed. */
const S3_PHASES = 2;
const S3_VENT_CHANCE = 1 / 3;   // at a camera with a vent, the odds he takes it
// How long he sits in a duct before it resolves. This is the whole window the
// player has to notice which vent he took and seal it, so it is the one timing
// that gets easier early rather than only harder late: five seconds is enough to
// swap to the vent board and read it, three is barely enough to react at all.
// Nights 4 and 5 go back to the original three.
const S3_VENT_SECS_EARLY = 5.0;   // Nights 1-3
const S3_VENT_SECS_LATE  = 3.0;   // Nights 4-5
const s3VentSecs = night => night <= 3 ? S3_VENT_SECS_EARLY : S3_VENT_SECS_LATE;
const S3_WINDOW_SECS = 15.0;    // outside the window before he moves on to CAM 1
const S3_CAM1_SECS   = 30.0;    // CAM 1 before the doorway. Nothing reaches him now
const S3_DOOR_SECS   = 20.0;    // the doorway, and then he has you

/* ---- AI difficulty ------------------------------------------------------
   One level per character per night, read the FNaF way: a level is how hard that
   character presses, and a level of 0 means it sits the night out entirely. This
   replaced a single move-speed and a single average gap between phantoms, which
   could not say "Foxy is the dangerous one tonight" — and on Nights 4 and 5 that
   is the whole shape of it.

   Note Phantom Foxy alone: 1, 2, 5, 10, 12. He climbs far faster than the other
   five, so by Night 4 he is twice anyone else and is what the night is really
   about. The Puppet does not appear at all until Night 3, and Freddy and Chica
   not until Night 2. */
const S3_AI = {
  1: { springtrap: 2, bb: 2, mangle: 2, freddy: 0, chica: 0, puppet: 0, foxy: 1  },
  2: { springtrap: 3, bb: 3, mangle: 3, freddy: 3, chica: 3, puppet: 0, foxy: 2  },
  3: { springtrap: 4, bb: 4, mangle: 4, freddy: 4, chica: 4, puppet: 4, foxy: 5  },
  4: { springtrap: 5, bb: 5, mangle: 5, freddy: 5, chica: 5, puppet: 5, foxy: 10 },
  5: { springtrap: 7, bb: 7, mangle: 7, freddy: 7, chica: 7, puppet: 7, foxy: 12 }
};

// Springtrap is the one character whose level is NOT a dice roll. He is not a
// chance to be dodged but a position that advances, so his level buys seconds off
// the gap between his steps instead of odds of moving.
//
// Anchored rather than tabulated, so a level the table above never uses still
// means something: S3_MOVE_AT is how many seconds a step takes at
// S3_MOVE_LEVEL, and every other level scales off it by S3_MOVE_RATIO. Level 0
// is not "very slow" but "never moves", which is what a 0 means everywhere else.
const S3_MOVE_LEVEL = 5;        // <- the level the current feel was judged at
const S3_MOVE_AT    = 6.5;      // <- ...and the seconds per step it felt like
const S3_MOVE_RATIO = 0.88;     // each level up takes 12% off the gap
const s3MoveSecs = lv =>
  lv > 0 ? S3_MOVE_AT * Math.pow(S3_MOVE_RATIO, lv - S3_MOVE_LEVEL) : Infinity;

// Every S3_AI_TICK seconds each phantom that could turn up rolls a d20 against
// its own level and appears on a roll at or under it. That is what an AI level
// means, and it is why a 0 needs no special case anywhere: it can never win a
// roll. Only one phantom is ever out at a time, so when several win the tie goes
// to one of them at random — a high level therefore both rolls in more often and
// takes more of the ties.
//
// The tick is the one knob that sets the overall cadence without touching the
// levels: it is set so Night 1 lands on a phantom roughly every 30 seconds, which
// is the pacing Game 3 already had. Everything after Night 1 gets busier on its
// own, because the levels say it should.
const S3_AI_TICK = 7.0;
const S3_AI_DIE  = 20;

// The lure has to have a floor on it. Audio only works one camera behind him, and
// the camera behind him is always one you can sit on — without a cooldown you
// could pin him at the entrance for the whole night by tapping one button. This
// is the number that makes it a tug of war instead. It is NOT from the spec.
const S3_AUDIO_COOL = 3.5;

// The lure's own noise: three takes, picked fresh on every press, exactly the way
// Balloon Boy's step sound works in Game 2 (see S2_BB_SFX) and for exactly the
// same reason — this is a button the player leans on all night, and one clip on a
// 3.5s cooldown turns into a metronome.
//
// They are the same three recordings Game 2 uses, copied under their own names
// rather than pointed at s2-bb-echo*.ogg. Sound keeps ONE <audio> element per
// filename, so sharing one would have the two games rewinding each other's cue;
// s2-bb-office.ogg already exists as a copy for that reason.
const S3_LURE_SFX = ['audio/s3-lure-echo1.ogg', 'audio/s3-lure-echo2.ogg', 'audio/s3-lure-echo3.ogg'];
const s3LureEcho  = () => S3_LURE_SFX[Math.floor(Math.random() * S3_LURE_SFX.length)];
// Decoded up front: a cold first play would land a beat after the press.
S3_LURE_SFX.forEach(f => Sound.load(f));

/* ---- the three systems -------------------------------------------------
   The spec gave the timers and the reset lengths but never said what an error
   actually costs, so each one is made to cost the thing it is named after:

     VIDEO       — the feeds go to static. The map still works, so you can still
                   move between cameras; you simply cannot see anything on them,
                   which means you cannot see where to aim the lure.
     AUDIO       — the lure does nothing at all.
     VENTILATION — the office warps and doubles. Nothing is hidden outright, but
                   reading the window and the doorway becomes real work.

   None of the three is directly lethal. Every one of them helps Springtrap, and
   that is the intended pressure. If you want ventilation to suffocate the player
   the way it does in the source material, that is one timer and one kill(). */
const S3_SYS_NAMES  = ['video', 'audio', 'vent'];
const S3_SYS_LABEL  = { video: 'VIDEO', audio: 'AUDIO', vent: 'VENTILATION' };

/* The three systems no longer share one clock. Each is spent by the thing it is
   named after, which is why they read so differently on the panel:

     AUDIO  is spent by USE. A counter, not a timer — see s3PlayAudio. Nothing
            drains it while it sits there, and the tenth lure on Night 2 is the
            one that takes it down.
     VIDEO  is spent by TIME IN THE CAMERAS, and only there. Leaving the cameras
            stops the drain but does not give any of it back; a reset is the only
            thing that does. That is what makes it a budget for the whole night
            rather than a cooldown.
     VENT   is a wall clock. It runs at the same rate whatever the player does,
            which is why it is the one number that does not move between nights.

   Night 1 is unlimited on both of the spendable ones on purpose: it is the night
   that teaches the building, and there is nothing to learn from a system erroring
   before you know what it does. */
const S3_AUDIO_USES = { 1: Infinity, 2: 10, 3: 4, 4: 3, 5: 2 };
const S3_VIDEO_SECS = { 1: Infinity, 2: 60, 3: 48, 4: 36, 5: 24 };
const S3_VENT_SECS  = 120;      // every night, unchanged — the metronome
// Nights past the fifth reuse the fifth's numbers, the same way S3_AI does.
const s3SysMax = (night, name) =>
  name === 'vent'  ? S3_VENT_SECS  :
  name === 'audio' ? (S3_AUDIO_USES[night] ?? S3_AUDIO_USES[5])
                   : (S3_VIDEO_SECS[night] ?? S3_VIDEO_SECS[5]);

// The last quarter of a timer reads as a warning. A use counter cannot be read
// that way — a quarter of two uses is half a use — so it warns on its last one.
const S3_SYS_LOW    = 15;
const s3SysLow = (s, name) => !s.err && isFinite(s.max) &&
  (name === 'audio' ? s.t <= 1 : s.t < S3_SYS_LOW);

// Both readouts are shared by the maintenance panel and the corner HUD, so the
// two can never disagree about what a system has left.
const s3SysFrac = s => isFinite(s.max) ? (s.max > 0 ? s.t / s.max : 0) : 1;
// Seconds for the two timers, a bare count for the use counter, and an infinity
// for a night that has no limit at all.
const s3SysRead = (s, name) =>
  !isFinite(s.max) ? '∞'
  : name === 'audio' ? String(Math.max(0, Math.ceil(s.t)))
  : Math.ceil(s.t) + 's';

const S3_RESET_SECS = { video: 5, audio: 5, vent: 5, all: 12 };

/* ---- the phantoms ------------------------------------------------------
   None of them can kill you. What they do is take a system down early, or take
   the screen away from you for long enough that Springtrap gets a free walk.
   Only one is ever present at a time — six of them overlapping would be noise
   rather than pressure, and it keeps "switch away to lose him" unambiguous. */
const S3_PHANTOMS = {
  bb:     { img: 'images/s3-phantom-bb-jumpscare.webp',     sfx: 'audio/s3-phantom-scream.ogg', hits: 'audio' },
  foxy:   { img: 'images/s3-phantom-foxy-jumpscare.webp',   sfx: 'audio/s3-phantom-scream.ogg', hits: 'video' },
  freddy: { img: 'images/s3-phantom-freddy-jumpscare.webp', sfx: 'audio/s3-phantom-scream.ogg', hits: 'vent'  },
  chica:  { img: 'images/s3-phantom-chica-jumpscare.webp',  sfx: 'audio/s3-phantom-scream.ogg', hits: 'all'   },
  // These two have no plate and take nothing down. Mangle is twenty seconds of
  // noise you have to work through; the Puppet is ten seconds of not working at all.
  mangle: { img: null, sfx: null, hits: null },
  puppet: { img: null, sfx: null, hits: null }
};

const S3_STARE        = 1.0;    // BB and Mangle: how long a look costs you
const S3_CLICK_STARE  = 2.0;    // Chica and the Puppet: the window to click them
const S3_FREDDY_GRACE = 1.0;    // to get the monitor up once he is at the window
const S3_FOXY_DWELL   = 6.0;    // how long he waits in the room to be touched
const S3_PH_DWELL     = 12.0;   // an unnoticed phantom gives up after this
// One second of picture, then it is gone — and the scream carries on playing
// underneath whatever is on screen next. This is deliberately NOT tied to the
// length of the audio: these plates fire often enough that riding a three-and-a-
// half second scream took the screen away for most of the gap between them.
// The sound is the tail of the scare; the image is the hit.
const S3_PH_SCARE     = 1.0;    // how long a phantom plate holds. NOT a death
const S3_PUPPET_BLOCK = 10.0;   // screen blocked, no input
const S3_MANGLE_NOISE = 20.0;   // her distraction
const S3_MANGLE_OFFICE = 20.0;  // ...and how long she stands in the room for it

// Springtrap is the only thing in Game 3 that ends a night, so both entries here
// are him: he has a second take for the kill that comes out of a duct, and which
// one you get is the only thing that tells you afterwards how he reached you.
// Both say 'Springtrap' on the GAME OVER card — the key is routing, not a name.
//
// No bright flag on either. These run at a subject brightness in the low teens
// even at their brightest frame and want the x2 floor, same as the darker Game 2
// art; the transparent 70-odd percent of each frame falls through to the layer's
// own black, which is why the alpha does not need flattening first.
//
// No hold:'audio' on either, so both take the plain SCARE_SECS — one second of
// picture and then the GAME OVER card. The scream is not cut when the plate goes:
// updateEnding leaves it running and it finishes underneath the card. Adding
// hold:'audio' here would keep the image up for the whole 3.4s scream instead,
// which is what Game 1 does for Golden Freddy alone and is NOT wanted here.
const S3_SCARE = {
  springtrap:     { img: 'images/s3-springtrap-jumpscare.webp',      sfx: 'audio/s3-scream.ogg',
                    who: 'Springtrap' },
  springtrapVent: { img: 'images/s3-springtrap-jumpscare-vent.webp', sfx: 'audio/s3-scream.ogg',
                    who: 'Springtrap' }
};

Object.values(S3_SCARE).forEach(s => { loadImg(s.img); Sound.load(s.sfx); });
Object.values(S3_PHANTOMS).forEach(p => {
  if (p.img) loadImg(p.img);
  if (p.sfx) Sound.load(p.sfx);
});

/* ---- the Puppet's ten seconds ------------------------------------------
   Her entry in S3_PHANTOMS is null/null on purpose — she has no jumpscare
   plate and no scream, because she is not a scare. She takes the screen for
   S3_PUPPET_BLOCK seconds instead, so the two things she does have live here:
   the head that covers it, and a loop that runs for exactly as long as she is
   on it. The loop is a file, which means stopFiles() already cuts it on a
   death, at 6 AM and on a restart; the only cut it needs of its own is the one
   for the block simply running out. */
const S3_PUPPET_IMG  = 'images/s3-puppet-block.webp';
const S3_PUPPET_LOOP = 'audio/s3-puppet-mask.ogg';
const S3_PUPPET_ART  = loadImg(S3_PUPPET_IMG);
Sound.load(S3_PUPPET_LOOP);

// The one cue that tells you he has left the rooms for the ducts. It has to be
// decoded up front like Game 2's: it fires on the frame he steps in, and a first
// play that was still fetching would land after the move it is announcing.
const S3_VENT_SFX = 'audio/s3-vent-enter.ogg';
Sound.load(S3_VENT_SFX);

// Mangle in the room. She stands there for S3_MANGLE_NOISE seconds and the file
// runs 6.5, so it LOOPS for as long as her timer has left rather than playing
// once and leaving fourteen seconds of silence to sit through. This replaced the
// synthesised jammer that stood in for her: Game 3 has no jammer of its own, and
// borrowing Game 1's meant her noise was the one cue in the game that was not a
// recording.
const S3_MANGLE_SFX = 'audio/s3-mangle-garble.ogg';
Sound.load(S3_MANGLE_SFX);

/* Phantom sprites that go OVER a feed rather than replacing it. A camera plate
   can bake a phantom into the picture (CAM 4 does for Mangle, 7 for Chica, 8 for
   the Puppet) because each of those three is pinned to one room. The ones that
   roam cannot work that way — a plate each would mean one per camera — so they
   get a cut-out with its own alpha that composites onto whichever feed they
   turned up on, and the room stays visible around them.

   BB is the reason this is no longer vents-only: s3SpawnPhantom puts him on ANY
   camera and ANY duct, so his cut-out has to work on both boards.

   `fit` is how the sprite meets the feed:
     'feed' — fitted whole into the strip left of the camera map, the same
              geometry the plates use. For a close-up meant to BE the picture.
     'hang' — its own aspect at two thirds of the height, anchored to the TOP of
              the feed. Mangle hangs off the roof of a duct rather than standing
              in it, and stretching her to a rect was obvious against a
              photographed one. */
const S3_PH_OVER_IMGS = {
  bb:     { img: 'images/s3-phantom-bb.webp',          fit: 'feed' },
  mangle: { img: 'images/s3-phantom-mangle-vent.webp', fit: 'hang' }
};
const S3_PH_OVER = {};
for (const k in S3_PH_OVER_IMGS) {
  S3_PH_OVER[k] = { img: loadImg(S3_PH_OVER_IMGS[k].img), fit: S3_PH_OVER_IMGS[k].fit };
}

/* ---- real camera art ---------------------------------------------------
   Keyed by camera id, one plate per state that camera can be in: empty, him on
   the near side, him on the far side. A camera listed here draws its photograph
   and nothing else; every camera NOT listed falls through to the procedural room
   below, so giving CAM 7 art later means adding one entry and no other change.

   The plates are 825x650 against a 1280x576 feed. That is far squarer than the
   feed, and filling the width would crop 43% off the height — which on these
   three takes the top of Springtrap's head with it. So they are fitted whole,
   with bars, into the strip left of the camera map rather than cover-cropped. */
const S3_CAM_PLATES = {
  '10': { empty: 'images/s3-cam10-empty.webp', p1: 'images/s3-cam10-p1.webp', p2: 'images/s3-cam10-p2.webp' },
  // p1 is him stopped at the far end of the corridor, p2 is him crouched right
  // under the lens with the camera's own indicator lit beside him. The source
  // files had those two the other way round (...Cam09B is the FIRST phase,
  // ...Cam09A the second); they are named by phase here, not by their origin.
  '9':  { empty: 'images/s3-cam9-empty.webp',  p1: 'images/s3-cam9-p1.webp',  p2: 'images/s3-cam9-p2.webp'  },
  // Same B-is-first, A-is-second swap again, and the second camera with a phantom
  // plate: the Puppet is pinned to '8' in s3SpawnPhantom, which is the room he is
  // named for. He hangs at the far end of the corridor rather than replacing
  // anything in the near half, so this plate reads as the empty room with one
  // extra thing in the doorway — which is the whole point of him being missable.
  '8':  { empty: 'images/s3-cam8-empty.webp',  p1: 'images/s3-cam8-p1.webp',  p2: 'images/s3-cam8-p2.webp',
          puppet: 'images/s3-cam8-puppet.webp' },
  // Same B-is-first, A-is-second swap as CAM 9. CAM 7 is the other camera with a
  // phantom plate: Phantom Chica is pinned to '7' in s3SpawnPhantom, so the
  // arcade cabinet with her face on its screen is the empty room's stand-in for as
  // long as she is up. Those two are the only phantoms tied to a fixed camera.
  '7':  { empty: 'images/s3-cam7-empty.webp',  p1: 'images/s3-cam7-p1.webp',  p2: 'images/s3-cam7-p2.webp',
          chica: 'images/s3-cam7-chica.webp' },
  // Same swap again. This room's own light is out in all three plates, so he is
  // read here by shape alone: p1 is him standing in the lit doorway at the back,
  // p2 is him hard against the left edge in the foreground — the only camera so
  // far where he arrives on the left rather than the right.
  '6':  { empty: 'images/s3-cam6-empty.webp',  p1: 'images/s3-cam6-p1.webp',  p2: 'images/s3-cam6-p2.webp'  },
  // Same swap again. The star-hung corridor, and the one plate set where p1 is
  // genuinely hard to see: he is a silhouette standing in the far doorway, in the
  // gap the TV backlights, so what changes between empty and p1 is that the blue
  // screen at the end of the hall goes out behind him. p2 puts him against the
  // RIGHT edge in the foreground, which is the half of the feed no panel covers.
  '5':  { empty: 'images/s3-cam5-empty.webp',  p1: 'images/s3-cam5-p1.webp',  p2: 'images/s3-cam5-p2.webp'  },
  // NOT the same swap. CAM 4 is the first set that arrived the other way round —
  // ...Cam04A is the FIRST phase here and ...Cam04B the second, the reverse of
  // every camera above, and the source files drop the Lights/NoLights suffix too.
  // Check a new plate against the room before assuming the B-is-first rule holds:
  // p1 is him down the left-hand wall, p2 is the top of his head filling the
  // bottom right corner directly under the lens.
  //
  // It is also the third camera with a phantom plate, and the only one where the
  // phantom replaces the room rather than standing in it: Mangle hangs off the
  // ceiling light in the player's face. She is pinned to the vents and to '4' by
  // s3SpawnPhantom, so on any vent she still falls through to the drawn version.
  '4':  { empty: 'images/s3-cam4-empty.webp',  p1: 'images/s3-cam4-p1.webp',  p2: 'images/s3-cam4-p2.webp',
          mangle: 'images/s3-cam4-mangle.webp' },
  // Back to B-is-first — and CAM 3 drops the Lights suffix exactly like CAM 4
  // does, so the suffix is NOT what tells you which way round a set arrived.
  // Nothing in the filename does. Read the plates: phase 2 is always him close
  // under the lens with the camera's own indicator lit beside him, and here that
  // is ...Cam03A, the head filling the bottom right corner. p1 is the silhouette
  // halfway down the left-hand side.
  '3':  { empty: 'images/s3-cam3-empty.webp',  p1: 'images/s3-cam3-p1.webp',  p2: 'images/s3-cam3-p2.webp'  },
  // A-is-first again, like CAM 4 — that is three cameras now that disagree with
  // their neighbours, so the order really is per-set and the only way to know is
  // to look. The empty plate here is the source file's Light_On variant; there is
  // no lights-out state wired for this room. p1 is him just showing past the prop
  // in the far doorway, p2 is him at the RIGHT edge in the foreground.
  '2':  { empty: 'images/s3-cam2-empty.webp',  p1: 'images/s3-cam2-p1.webp',  p2: 'images/s3-cam2-p2.webp'  },
  // No A/B at all on this one, and that is correct rather than a missing file:
  // CAM 1 is the only room he occupies at a single distance. He reaches it just
  // from the window or from vents 1B/1C, always at phase 1 (see the two places
  // that set st.cam = '1'), nothing advances his phase while he sits there, and
  // s3LureCam returns null the moment st.cam === '1' — so the lure can neither
  // pull him off CAM 1 nor push him onto it at phase 2. Both phase keys point at
  // the one plate anyway: if a later change ever does put him here at phase 2,
  // that must still show his photograph rather than silently dropping the whole
  // camera back to the drawn room, which is what a missing p2 would do.
  '1':  { empty: 'images/s3-cam1-empty.webp',  p1: 'images/s3-cam1-p1.webp',  p2: 'images/s3-cam1-p1.webp'  }
};
const S3_PLATE = {};
for (const id in S3_CAM_PLATES) S3_PLATE[id] = preload(S3_CAM_PLATES[id]);

/* ---- real office art ---------------------------------------------------
   The room the guard is actually sitting in, keyed the same way the cameras
   are: one plate per state the office can be in. The base is where Springtrap
   is (nowhere / at the window / in the doorway), and a phantom in the room
   either has a plate of its own or gets drawn over the base, exactly as on a
   camera. 'mangle-window' is the one combination that shipped as its own
   photograph; every other pairing composites.

   Two things to know about this set. The art is 1000x384 against a 1280x576
   office — much WIDER than the screen rather than squarer, the opposite
   problem the camera plates have — so it is fitted to the width and leaves a
   bar top and bottom. The HUD and the monitor tab already live in those bars.

   And the room is mirrored relative to the drawn office this replaces: in the
   photographs the doorway is on the LEFT and the window is the wide one on the
   RIGHT, where S3_OFF.win/S3_OFF.door put them the other way round. Those two
   rects are draw-only so nothing breaks, but do not trust them to point at the
   right half of the picture — S3_OFF.foxy is the one that also takes input,
   and it is re-aimed at the art below. */
const S3_OFF_PLATES = {
  empty:           'images/s3-office-empty.webp',
  window:          'images/s3-office-window.webp',
  door:            'images/s3-office-door.webp',
  freddy:          'images/s3-office-freddy.webp',
  foxy:            'images/s3-office-foxy.webp',
  mangle:          'images/s3-office-mangle.webp',
  'mangle-window': 'images/s3-office-mangle-window.webp'
  // Three more plates exist on disk and are deliberately NOT wired:
  //   s3-office-ventfail.webp  — the alarm-blinking room. It cannot be a base,
  //     because a ventilation error can happen while Springtrap is at the window
  //     and this plate would then hide the only thing that ends the night. It
  //     also measures within a gray level and a half of the plain empty room —
  //     whatever is meant to be blinking did not survive the export.
  //   s3-office-bb.webp        — BB standing in the room. There is no state for
  //     this. BB takes AUDIO down and shows his jumpscare plate; he never stands
  //     in the office first. Wiring it means adding that beat, not a key here.
  //   s3-office-foxy-mangle.webp — Foxy and Mangle together. s3SpawnPhantom
  //     keeps exactly one phantom alive at a time, so the pair cannot co-occur.
};
const S3_OFF_ART = preload(S3_OFF_PLATES);

// Which photograph the room is in right now, or null to draw it. Springtrap
// picks the base because he is the one who ends the night; a phantom refines it
// only when the exact pairing was photographed. Anything with no plate of its
// own comes back as {im, over} and gets the drawn phantom on top of the base.
function s3OfficeArt(g) {
  const base = g.st.where === 'window' ? 'window'
             : g.st.where === 'door'   ? 'door' : 'empty';
  const ph   = g.ph.who === 'freddy' ? 'freddy'
             : g.ph.who === 'foxy'   ? 'foxy'
             : g.mangleOffice > 0    ? 'mangle' : null;

  if (ph) {
    const combo = base === 'empty' ? ph : ph + '-' + base;
    if (ready(S3_OFF_ART[combo])) return { im: S3_OFF_ART[combo], over: null };
  }
  if (!ready(S3_OFF_ART[base])) return null;      // not decoded yet — draw it
  return { im: S3_OFF_ART[base], over: ph };
}

/* ---- the same, for the ducts -------------------------------------------
   A vent has no phases: he is either in it or he is not, so these sets are
   {empty, here} rather than {empty, p1, p2}. Kept apart from S3_CAM_PLATES
   because the two are reached by different draw paths and a vent id is looked
   up by S3_VENTS id, not by a camera index — the ids happen not to collide,
   but relying on that would make one wrong lookup silently draw the other board.

   The source filenames do NOT pair up by number: FNAF3EmptyVent1 is the same
   duct as SpringtrapInVent2, and FNAF3EmptyVent3 is the same duct as
   SpringtrapInVent1. Match a new pair by the shape of the duct in the picture,
   never by the digit on the end. */
const S3_VENT_PLATES = {
  '1A': { empty: 'images/s3-vent1a-empty.webp', here: 'images/s3-vent1a-here.webp' },
  '1B': { empty: 'images/s3-vent1b-empty.webp', here: 'images/s3-vent1b-here.webp' },
  // Paired by the duct rather than the digit, per the note above, and then
  // checked rather than assumed: against every remaining Springtrap frame these
  // two are the closest match by a clear margin — VentCAM13 sits 8.8 mean levels
  // from SpringtrapInVent3 where the next best is 33, and FNAF3EmptyVent4 sits
  // 22.6 from SpringtrapInVent5 where the next best is 32.6.
  //
  // 1D is the duct that comes out at the WINDOW rather than at CAM 1, so its
  // 'here' plate is the last warning the player gets before he is at the glass.
  '1C': { empty: 'images/s3-vent1c-empty.webp', here: 'images/s3-vent1c-here.webp' },
  '1D': { empty: 'images/s3-vent1d-empty.webp', here: 'images/s3-vent1d-here.webp' },
  // FNAF3EmptyVent2 with SpringtrapInVent4, as the leftover-pair reasoning above
  // predicted and as the duct's own geometry confirms — the same dark diagonal
  // sill runs across the bottom left of both frames.
  //
  // 1E and 1A are the two ducts whose dest is 'kill', and this is the closer of
  // the two shots: he fills the right of the frame with his face already turned
  // into the lens. Nothing about it needs to be subtle. By the time this plate is
  // on screen the only move left is the seal.
  '1E': { empty: 'images/s3-vent1e-empty.webp', here: 'images/s3-vent1e-here.webp' }
};
const S3_VPLATE = {};
for (const id in S3_VENT_PLATES) S3_VPLATE[id] = preload(S3_VENT_PLATES[id]);

// The feed ends where the camera map begins. Art is fitted inside this so no
// part of a plate — least of all whoever is standing in it — ends up underneath
// the map panel.
const S3_FEED_W = 944;

/* ---- palette ----------------------------------------------------------- */
const S3_C = {
  ink:  '#040805', wall: '#12211a', dark: '#0b1610',
  line: '#1d5f3a', edge: '#2a8f52', hot: '#46e06a',
  text: '#bfe8cc', dim: '#5f8f72',
  warn: '#ff9a3c', bad: '#ff3b3b', orange: '#ff8a1e'
};

/* ---- layout ------------------------------------------------------------
   Hit boxes double as draw rects, so nothing here may overlap anything else on
   the same view. Phantom Foxy's box is deliberately clear of the systems button:
   he is triggered by the pointer crossing him, and a player reaching for a button
   must never set him off on the way. */
const S3_OFF = {
  win:    { x: 372, y: 150, w: 300, h: 196 },
  door:   { x: 858, y: 118, w: 208, h: 388 },
  sysBtn: { x: 56,  y: 470, w: 196, h: 60  },
  tab:    { x: 430, y: 522, w: 420, h: 44  },
  // Re-aimed at the photographed office rather than the drawn one. Foxy stands
  // just left of centre in the art, not hard against the left wall — measured
  // off the plate: he covers x 245-420 of a 1000-wide picture, which fitted to
  // the 1280 screen is x 314-538. The height is cut short of his feet on
  // purpose so the box stops clear of the monitor tab at y 522: reaching for
  // MONITOR must not walk the pointer through him.
  foxy:   { x: 314, y: 120, w: 224, h: 400 }
};

// Where the ART puts each phantom that has no plate of its own, for the frames
// where one has to be drawn over a photograph. Derived from the plates that DO
// exist: Freddy fills the right-hand window, Mangle is the small tangle hanging
// centre-right. Nothing here is used while the drawn room is up — that path
// keeps its own positions.
const S3_OFF_ART_POS = {
  freddy: { x: 1018, y: 334, s: 0.52 },
  foxy:   { x: 426,  y: 534, s: 0.72 },
  mangle: { x: 753,  y: 300, s: 0.46 }
};
const S3_MAP       = { x: 944, y: 116, w: 320, h: 336 };
const S3_AUDIO_BTN = { x: 944, y: 462, w: 320, h: 46 };
const S3_SEAL_BTN  = { x: 944, y: 514, w: 320, h: 46 };
const S3_RESET_BTNS = {
  video: { x: 60,  y: 356, w: 260, h: 58 },
  audio: { x: 340, y: 356, w: 260, h: 58 },
  vent:  { x: 620, y: 356, w: 260, h: 58 },
  all:   { x: 900, y: 356, w: 300, h: 58 }
};

function s3CamBtnRect(i) {
  const cols = 3, cw = 92, ch = 34, gap = 9;
  const c = i % cols, r = (i / cols) | 0;
  return { x: S3_MAP.x + 16 + c * (cw + gap), y: S3_MAP.y + 46 + r * (ch + gap), w: cw, h: ch };
}

/* ----------------------------------------------------------------- state */

function s3Fresh(night) {
  const ai = S3_AI[night] || S3_AI[5];
  return {
    // Both derived once rather than per frame: neither can change mid-night, and
    // s3UpdateSpringtrap reads them on every tick of every step.
    seasonId: 's3', night, ai,
    moveSecs: s3MoveSecs(ai.springtrap), ventSecs: s3VentSecs(night),
    clock: 0, hour: 0,
    ending: null, endT: 0, killer: null, scareSkip: false, paused: false,

    view: 'office',        // 'office' | 'cams' | 'systems'
    board: 'main',         // 'main' | 'vent'
    cam: 9,                // index into S3_CAMS — opens on CAM 10, where he is
    vcam: 0,               // index into S3_VENTS
    camSwapT: 0,

    // where: 'cam' (cam holds the id, phase is 1 or 2) | 'vent' | 'window' | 'door'
    st: { where: 'cam', cam: '10', phase: 1, vent: null, t: 0 },
    sealed: null,          // the ONE vent id currently shut
    audioCool: 0,

    // `max` is carried on each system rather than looked up per frame, so every
    // bar, readout and reset reads the night's own number without knowing which
    // night it is. Infinity is a legal max — see the isFinite guards.
    sys: S3_SYS_NAMES.reduce((o, n) => {
      o[n] = { t: s3SysMax(night, n), max: s3SysMax(night, n), err: false };
      return o;
    }, {}),
    reset: null,           // { which, t, total } while a reset is running

    // The first roll is held off a little longer than the rest, so no night can
    // open with a phantom already in your face before you have looked at anything.
    ph: { who: null, cam: null, t: 0, stare: 0, seen: false, pMoves: 0,
          nextT: rnd(S3_AI_TICK, S3_AI_TICK * 2.5) },
    scare: null,           // a phantom plate on screen — NOT a death
    stun: 0,               // input locked while one is up
    block: 0,              // the Puppet owns the screen for this long
    noise: 0, mangleOffice: 0,

    pointer: { x: -1, y: -1 }, pMoves: 0,
    shake: 0, fx: 0,

    // shims so the shared shell (updateEnding, the death note, togglePause) can
    // read this state without special-casing it
    blackout: false, power: 100, monitor: false, golden: { state: 'away' }
  };
}

// The id of whatever camera is on screen right now, or null if the monitor is
// down. Both boards answer through this, so the phantoms never care which one
// they are on.
const s3ViewCam = g => g.view !== 'cams' ? null
  : (g.board === 'main' ? S3_CAMS[g.cam].id : S3_VENTS[g.vcam].id);

/* ---------------------------------------------------------------- update */

function s3Update(dt) {
  const g = G;
  if (g.shake > 0) g.shake = Math.max(0, g.shake - dt * 2.4);
  if (g.fx > 0)    g.fx    = Math.max(0, g.fx - dt * 2.2);
  if (g.camSwapT > 0) g.camSwapT -= dt;

  if (g.ending) { updateEnding(dt); return; }

  // A phantom plate holds for exactly S3_PH_SCARE and takes the screen with it.
  // g.stun is zeroed here rather than left to run its own timer down, so the
  // input lock and the picture can never come off on different frames.
  if (g.scare) {
    g.scare.t += dt;
    if (g.scare.t >= S3_PH_SCARE) { g.scare = null; g.stun = 0; $('#scare').className = ''; }
  }
  if (g.stun > 0)  g.stun  = Math.max(0, g.stun - dt);
  // The Puppet blocks the screen but stops NOTHING underneath it: the clock,
  // Springtrap and the system timers all keep running, which is the punishment.
  if (g.block > 0) {
    g.block = Math.max(0, g.block - dt);
    // Her loop is tied to the block and not to the phantom slot: she is already
    // gone from g.ph the moment she lands, so waiting on that would never cut it.
    if (g.block <= 0) Sound.fileStop(S3_PUPPET_LOOP);
  }
  if (g.audioCool > 0) g.audioCool = Math.max(0, g.audioCool - dt);
  if (g.mangleOffice > 0) g.mangleOffice = Math.max(0, g.mangleOffice - dt);
  if (g.noise > 0) {
    g.noise -= dt;
    if (g.noise <= 0) g.noise = 0;
  }
  // Driven by her timer rather than switched on at the hit. A fileLoop keyed off
  // state means the pause menu, a death and quitting to the menu all silence her
  // through holdFiles/stopFiles, with no cleanup call of her own to forget.
  Sound.fileLoop(S3_MANGLE_SFX, g.noise > 0);

  /* ---- clock ---- */
  g.clock += dt;
  const h = Math.floor(g.clock / S3_HOUR_SECS);
  if (h !== g.hour) {
    g.hour = h;
    if (h >= 6) { winNight(); return; }
    Sound.tone(180, 0.5, 'triangle', 0.10);
  }

  s3UpdateSystems(g, dt);
  if (s3UpdateSpringtrap(g, dt)) return;
  s3UpdatePhantoms(g, dt);
}

/* ---------------------------------------------------------------- systems */

function s3UpdateSystems(g, dt) {
  /* VIDEO — spent only while the cameras are actually up. The systems tablet is
     a different view and does not count, which matters: reading the panel to see
     how much video you have left must not be the thing that spends it.

     Nothing gives it back. Dropping out of the cameras stops the drain where it
     stands and it stays there until a reset, so across a night this is a budget
     rather than a cooldown — the question is not how long you can look, it is how
     many times you can afford to. */
  const vid = g.sys.video;
  if (!vid.err && isFinite(vid.max) && g.view === 'cams') {
    vid.t -= dt;
    if (vid.t <= 0) { vid.t = 0; s3Fail(g, 'video'); }
  }

  // VENTILATION — the wall clock, and the only one of the three the player cannot
  // slow down. Two minutes, every night, whatever else is happening.
  const vnt = g.sys.vent;
  if (!vnt.err) {
    vnt.t -= dt;
    if (vnt.t <= 0) { vnt.t = 0; s3Fail(g, 'vent'); }
  }

  // AUDIO is deliberately absent from this function. It is spent by use, not by
  // time, so there is nothing here to tick — see s3PlayAudio.

  if (!g.reset) return;
  // A reset only runs while the tablet is actually up — closing it abandons the
  // job with nothing to show for it. That is the whole cost of Reset All: seven
  // seconds with your face in a screen that tells you nothing about the building.
  if (g.view !== 'systems') { g.reset = null; return; }
  g.reset.t -= dt;
  if (g.reset.t > 0) return;
  const which = g.reset.which;
  (which === 'all' ? S3_SYS_NAMES : [which]).forEach(n => {
    g.sys[n].err = false; g.sys[n].t = g.sys[n].max;
  });
  g.reset = null;
  Sound.chime();
}

// One system down, whether it ran out on its own or a phantom knocked it over.
function s3Fail(g, name) {
  const s = g.sys[name];
  if (s.err) return;
  s.err = true; s.t = 0;
  Sound.burst(0.5, 320, 0.45);
  Sound.tone(90, 0.5, 'square', 0.20, 40);
  g.fx = 0.35;
}

function s3StartReset(g, which) {
  if (g.reset && g.reset.which === which) return;
  g.reset = { which, t: S3_RESET_SECS[which], total: S3_RESET_SECS[which] };
  Sound.blip();
}

/* ------------------------------------------------------------ Springtrap */

// Returns true when he has ended the night and the rest of the frame should stop.
function s3UpdateSpringtrap(g, dt) {
  const st = g.st;
  st.t += dt;

  if (st.where === 'vent') {
    // Five seconds in the duct on Nights 1-3, three from Night 4. The only
    // question at the end of them is whether that vent is shut — sealing it while
    // he is in there works, and so does having sealed it before he ever chose it.
    if (st.t < g.ventSecs) return false;
    const v = S3_VENT_BY_ID[st.vent];
    st.t = 0;
    if (g.sealed === v.id) {
      // Blocked. He backs out into the camera he came from and starts that room
      // again from the top — two more steps before he can leave it — so the seal
      // costs him the trip, not the night.
      st.where = 'cam'; st.cam = v.from; st.phase = 1; st.vent = null;
      Sound.bang(); g.shake = 0.5;
      return false;
    }
    st.vent = null;
    g.fx = 0.5;
    Sound.burst(0.4, 700, 0.30);
    // The duct kill gets his own take. This is the ONLY place it is used: every
    // other route to a death goes through the doorway, which is the other plate.
    if (v.dest === 'kill')   { kill('springtrapVent'); return true; }
    if (v.dest === 'cam1')   { st.where = 'cam'; st.cam = '1'; st.phase = 1; }
    if (v.dest === 'window') { st.where = 'window'; }
    return false;
  }

  if (st.where === 'door') {
    if (st.t >= S3_DOOR_SECS) { kill('springtrap'); return true; }
    return false;
  }

  if (st.where === 'window') {
    // The last place the lure still reaches him: audio on CAM 2 pulls him back in.
    if (st.t >= S3_WINDOW_SECS) {
      st.where = 'cam'; st.cam = '1'; st.phase = 1; st.t = 0; Sound.step();
    }
    return false;
  }

  if (st.cam === '1') {
    // Nothing reaches him here — not audio, not a seal. Thirty seconds in the
    // hall, then the doorway, and the doorway is only twenty more.
    if (st.t >= S3_CAM1_SECS) { st.where = 'door'; st.t = 0; Sound.bang(); g.shake = 0.6; }
    return false;
  }

  // Infinity at level 0 — he sits the night out and this never passes.
  if (st.t < g.moveSecs) return false;
  st.t = 0;

  // Crossing the room he is already in. Nothing else can happen off phase 1 —
  // the vent roll and the step onward are both made from the far side.
  if (st.phase < S3_PHASES) { st.phase++; Sound.step(); return false; }

  const vent = S3_VENT_BY_CAM[st.cam];
  if (vent && Math.random() < S3_VENT_CHANCE) {
    st.where = 'vent'; st.vent = vent.id;
    // The real cue, in place of the synthesised clang that stood in for it. Both
    // together read as two separate events happening at once, and this moment is
    // one event: he is in the ducts now.
    Sound.play(S3_VENT_SFX);
    return false;
  }
  const i = S3_ROUTE.indexOf(st.cam);
  if (i === S3_ROUTE.length - 1) { st.where = 'window'; Sound.step(); return false; }
  st.cam = S3_ROUTE[i + 1];
  st.phase = 1;
  Sound.step();
  return false;
}

// Which camera the lure would work from right now, or null when he is out of
// reach of it. One camera BEHIND him means one step back up the route — CAM 10
// when he is on CAM 9 — and the window answers to CAM 2 for the same reason.
function s3LureCam(g) {
  const st = g.st;
  if (st.where === 'window') return '2';
  if (st.where !== 'cam' || st.cam === '1') return null;
  const i = S3_ROUTE.indexOf(st.cam);
  return i > 0 ? S3_ROUTE[i - 1] : null;
}

// Audio plays on the camera you are LOOKING at, so aiming the lure means finding
// him first. Nothing here reports whether it worked: if it did, he walks into the
// feed you are already watching, which is the only confirmation the game gives.
function s3PlayAudio(g) {
  if (g.view !== 'cams' || g.board !== 'main') return;
  if (g.audioCool > 0) return;
  if (g.sys.audio.err) { Sound.burst(0.25, 260, 0.30); return; }   // dead system, dead lure
  g.audioCool = S3_AUDIO_COOL;

  /* Spend the use. Deliberately BEFORE the rest of the function rather than
     after: every path below this line returns early somewhere, and a counter
     that only decremented on the way out would hand back a free lure to anyone
     who aimed it at the wrong camera.
     s3Fail here does not cancel this lure — it only raises the error flag, and
     the check above is what stops the NEXT one. So on Night 2 the tenth press
     works and is also the one that takes the system down, which is what "when
     the number hits 0 the player has to reboot" means. */
  const au = g.sys.audio;
  if (isFinite(au.max)) {
    au.t = Math.max(0, au.t - 1);
    if (au.t <= 0) s3Fail(g, 'audio');
  }
  // Before the reach is worked out, not after: the noise is the lure being
  // played into that room, and it plays whether or not he was there to hear it.
  // Being unable to tell those two apart by ear is the point of the mechanic.
  Sound.play(s3LureEcho());
  if (S3_CAMS[g.cam].id !== s3LureCam(g)) return;
  const st = g.st;
  // One step back, and a step is half a room. Deep in a room he only gets pushed
  // to the near side of it; on the near side he is pulled the whole way into the
  // room behind — and into the FAR side of that one, since that is the step that
  // sits behind the one he was on.
  if (st.where === 'cam' && st.phase > 1) { st.phase--; st.t = 0; return; }
  st.where = 'cam'; st.cam = S3_CAMS[g.cam].id; st.phase = S3_PHASES;
  st.vent = null; st.t = 0;
}

function s3Seal(g) {
  // Only one vent can be shut at a time, so sealing a new one lets the last one
  // go on its own. Pressing it on the vent that is already sealed opens it again.
  const v = S3_VENTS[g.vcam];
  g.sealed = g.sealed === v.id ? null : v.id;
  Sound.doorMove();
}

/* -------------------------------------------------------------- phantoms */

function s3UpdatePhantoms(g, dt) {
  const p = g.ph;
  if (p.who) { s3PhantomPresent(g, dt); return; }
  // Nothing new turns up while you are already being punished — you could not
  // answer it, and stacking them would only be noise.
  if (g.block > 0 || g.stun > 0 || g.scare) return;
  p.nextT -= dt;
  if (p.nextT > 0) return;
  // Every tick is a roll, and a tick where nobody makes their level is a real
  // outcome rather than a retry — that silence IS what a low-level night is.
  p.nextT = S3_AI_TICK;
  s3SpawnPhantom(g);
}

function s3SpawnPhantom(g) {
  const pool = [];
  // Phantom Freddy is only worth sending while the guard is looking at the room:
  // the answer to him is to raise the monitor, and that is not an answer you can
  // give if the monitor is already up. Foxy is in the office for the same reason.
  if (g.view === 'office') pool.push('freddy', 'foxy');
  pool.push('bb', 'mangle', 'chica', 'puppet');

  // Each of them rolls against its own level, the same d20 the earlier games use
  // for Golden Freddy. A level of 0 can never clear this, which is how a phantom
  // sits a night out without being filtered anywhere.
  const made = pool.filter(who => Math.random() * S3_AI_DIE < (g.ai[who] | 0));
  if (!made.length) return;         // a quiet tick — nobody made their level
  // Only one is ever out at a time, so the tie goes to one of the winners at
  // random. A higher level wins more of these ties as well as entering more of
  // them, which is why Foxy at 10 dominates a Night 4 where everyone else is 5.
  const who = made[(Math.random() * made.length) | 0];
  const p = g.ph;
  p.who = who; p.t = 0; p.stare = 0; p.seen = false; p.pMoves = g.pMoves;

  if (who === 'bb') {
    // Anywhere at all — either board.
    const all = S3_CAMS.map(c => c.id).concat(S3_VENTS.map(v => v.id));
    p.cam = all[(Math.random() * all.length) | 0];
  } else if (who === 'mangle') {
    // The vents, and CAM 4. Nowhere else.
    const where = S3_VENTS.map(v => v.id).concat(['4']);
    p.cam = where[(Math.random() * where.length) | 0];
  } else if (who === 'chica')  p.cam = '7';
  else if (who === 'puppet')   p.cam = '8';
  else                         p.cam = null;   // foxy and freddy are in the room

  if (who === 'freddy') Sound.whisper();
}

function s3PhantomPresent(g, dt) {
  const p = g.ph;
  p.t += dt;
  const looking = p.cam !== null && s3ViewCam(g) === p.cam;

  if (p.who === 'foxy') {
    // In the room with you. Harmless to look at, and lethal to the video feed the
    // moment the pointer crosses him. The pointer must have MOVED since he turned
    // up — otherwise a mouse left sitting where he happens to appear is an
    // unanswerable death sentence.
    if (g.view === 'office' && g.pMoves > p.pMoves && inRect(g.pointer, S3_OFF.foxy)) {
      s3PhantomHit(g, 'foxy'); return;
    }
    if (p.t >= S3_FOXY_DWELL) s3PhantomGone(g);
    return;
  }

  if (p.who === 'freddy') {
    // One second to get the monitor up. Which camera it lands on does not matter.
    if (g.view === 'cams') { s3PhantomGone(g); return; }
    if (p.t >= S3_FREDDY_GRACE) s3PhantomHit(g, 'freddy');
    return;
  }

  if (p.who === 'chica' || p.who === 'puppet') {
    // These two have to be CLICKED, not looked away from. Two seconds to do it,
    // and switching off the camera without having clicked is the same failure.
    if (looking) {
      p.seen = true;
      p.stare += dt;
      if (p.stare >= S3_CLICK_STARE) s3PhantomHit(g, p.who);
      return;
    }
    if (p.seen) { s3PhantomHit(g, p.who); return; }
    if (p.t >= S3_PH_DWELL) s3PhantomGone(g);
    return;
  }

  // Balloon Boy and Mangle: switching away is the answer, and a second of looking
  // is the mistake.
  if (looking) {
    p.seen = true;
    p.stare += dt;
    if (p.stare >= S3_STARE) s3PhantomHit(g, p.who);
    return;
  }
  if (p.seen) { s3PhantomGone(g); return; }     // seen, and switched off in time
  if (p.t >= S3_PH_DWELL) s3PhantomGone(g);
}

function s3PhantomGone(g) {
  g.ph.who = null; g.ph.cam = null; g.ph.t = 0; g.ph.stare = 0; g.ph.seen = false;
  g.ph.nextT = S3_AI_TICK;
}

function s3PhantomHit(g, who) {
  const P = S3_PHANTOMS[who];
  s3PhantomGone(g);
  // Every one of them throws you out of the monitor. That alone is the expensive
  // part: the building goes unwatched for as long as the punishment lasts, and
  // Springtrap does not stop walking for any of it.
  s3SetView(g, 'office');
  g.shake = 0.8;

  if (who === 'mangle') {
    // No plate and no sabotage — she simply turns up in the room and screams over
    // everything for twenty seconds. Her noise is S3_MANGLE_SFX, looped off the
    // timer in s3Update; nothing to start here.
    g.mangleOffice = S3_MANGLE_OFFICE;
    g.noise = S3_MANGLE_NOISE;
    return;
  }
  if (who === 'puppet') {
    g.block = S3_PUPPET_BLOCK;
    Sound.burst(0.8, 500, 0.50);
    Sound.tone(120, 0.9, 'sawtooth', 0.22, 50);
    // Runs under the two one-shots and keeps running until the block clears.
    Sound.fileLoop(S3_PUPPET_LOOP, true);
    return;
  }

  s3ShowPhantomPlate(g, who);
  if (P.hits === 'all') S3_SYS_NAMES.forEach(n => s3Fail(g, n));
  else if (P.hits)      s3Fail(g, P.hits);
}

// The phantom jumpscare overlay. It borrows the same #scare layer the deaths use,
// but NOTHING else about a death: no ending, no GAME OVER card. It is cleared by
// a timer in s3Update, so pausing or quitting takes it down with everything else.
// The plate runs on a plain clock — S3_PH_SCARE and nothing else. It does NOT
// wait on the scream, which keeps playing after the picture has gone. There is
// deliberately no audio in this decision: the length of a cue is not the length
// of a scare, and tying the two made a 3.4s file hold the screen for 3.4s.
function s3ShowPhantomPlate(g, who) {
  const P = S3_PHANTOMS[who];
  if (!P.img) return;
  g.scare = { who, sfx: P.sfx, t: 0 };
  // Same length as the plate, and s3Update zeroes it on the frame the plate comes
  // down, so the input lock and the picture can never come off separately.
  g.stun = S3_PH_SCARE;
  const el = $('#scare');
  // Fresh query string so the animated WebP starts on frame 0 instead of resuming
  // mid-lunge from the last time it was shown — same trick as Games 1 and 2.
  el.style.backgroundImage = "url('" + P.img + "?" + (++scareSeq) + "')";
  el.className = 'on';        // never 'bright': all five plates are dark enough
                              // to want the brightness floor
  if (P.sfx) Sound.play(P.sfx);
}

/* ----------------------------------------------------------------- views */

function s3SetView(g, v) {
  if (g.view === v) return;
  g.view = v;
  g.monitor = v === 'cams';        // the shim togglePause reads to restore static
  if (v === 'cams') { Sound.staticOn(); g.camSwapT = 0.30; }
  else              { Sound.staticOff(); }
  if (v !== 'systems') g.reset = null;
  Sound.blip();
}

function s3SetBoard(g) {
  g.board = g.board === 'main' ? 'vent' : 'main';
  g.camSwapT = 0.30;
  Sound.blip();
}

function s3SetCam(g, i) {
  const list = g.board === 'main' ? S3_CAMS : S3_VENTS;
  if (i < 0 || i >= list.length) return;
  if (i === (g.board === 'main' ? g.cam : g.vcam)) return;
  if (g.board === 'main') g.cam = i; else g.vcam = i;
  g.camSwapT = 0.26;
  Sound.blip();
}

/* ---------------------------------------------------------------- render */

function s3Render() {
  const g = G;
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  if (g.shake > 0) {
    const s = g.shake * 16;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }
  if (g.block > 0)               s3DrawPuppetBlock(g);
  else if (g.view === 'cams')    s3DrawCams(g);
  else if (g.view === 'systems') s3DrawSystems(g);
  else                           s3DrawOffice(g);
  ctx.restore();

  if (g.block <= 0) s3DrawHUD(g);
  if (g.fx > 0) {
    ctx.fillStyle = 'rgba(70,224,106,' + (g.fx * 0.26) + ')';
    ctx.fillRect(0, 0, W, H);
  }
  vign();
}

// Ventilation down: the picture doubles and drifts. Drawing the canvas back onto
// itself is what makes the ghost — cheap, and it never reads a pixel, so it
// cannot taint the context the way getImageData would.
function s3VentWarp(g) {
  if (!g.sys.vent.err) return;
  const t = g.clock;
  ctx.save();
  ctx.globalAlpha = 0.30;
  ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(cv, Math.sin(t * 2.1) * 15, Math.cos(t * 1.7) * 9);
  ctx.restore();
  ctx.fillStyle = 'rgba(20,90,45,' + (0.14 + 0.06 * Math.sin(t * 3)) + ')';
  ctx.fillRect(0, 0, W, H);
  grain(0.09);
}

function s3Panel(b, on, label, sub, col) {
  ctx.save();
  if (on) { ctx.shadowColor = col || 'rgba(70,224,106,.9)'; ctx.shadowBlur = 24; }
  ctx.fillStyle = on ? '#0d3a22' : '#060f0a';
  rr(b.x, b.y, b.w, b.h, 7); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = on ? (col || S3_C.hot) : S3_C.line;
  ctx.lineWidth = 3;
  rr(b.x, b.y, b.w, b.h, 7); ctx.stroke();
  ctx.fillStyle = on ? '#dcffe6' : S3_C.dim;
  ctx.font = 'bold 18px Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, b.x + b.w / 2, b.y + (sub ? b.h / 2 : b.h / 2 + 6));
  if (sub) {
    ctx.font = '11px Consolas, monospace';
    ctx.fillStyle = on ? '#8fd8a6' : '#3f6a52';
    ctx.fillText(sub, b.x + b.w / 2, b.y + b.h / 2 + 18);
  }
  ctx.textAlign = 'left';
}

/* ---- the office ---- */

function s3DrawOffice(g) {
  const st = g.st;

  // The photographed room, if it has decoded. Same deal as a camera with art:
  // the picture already shows whoever is in it, so none of the drawn room runs.
  // A phantom with no plate of its own is the one thing still drawn on top, at
  // the position the ART puts that character rather than the one the drawn room
  // did — see S3_OFF_ART_POS.
  const art = s3OfficeArt(g);
  if (art) {
    drawFit(art.im, 0, 0, W, H);
    if (art.over) {
      const p = S3_OFF_ART_POS[art.over];
      s3DrawPhantom(art.over, p.x, p.y, p.s);
    }
  } else {

  // room
  ctx.fillStyle = S3_C.dark; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = S3_C.wall; ctx.fillRect(0, 90, W, 330);
  ctx.fillStyle = '#0d1811';                                  // floor
  ctx.fillRect(0, 420, W, H - 420);
  ctx.strokeStyle = 'rgba(70,224,106,.05)'; ctx.lineWidth = 2;
  for (let x = -200; x < W + 200; x += 90) {
    ctx.beginPath(); ctx.moveTo(x, 420); ctx.lineTo(x - 220, H); ctx.stroke();
  }
  ctx.fillStyle = '#0a130d'; ctx.fillRect(0, 0, W, 90);       // ceiling

  // the window, and whatever is standing in it
  const wn = S3_OFF.win;
  ctx.fillStyle = '#050b07'; ctx.fillRect(wn.x - 10, wn.y - 10, wn.w + 20, wn.h + 20);
  const gr = ctx.createLinearGradient(0, wn.y, 0, wn.y + wn.h);
  gr.addColorStop(0, '#1b3326'); gr.addColorStop(1, '#070f0a');
  ctx.fillStyle = gr; ctx.fillRect(wn.x, wn.y, wn.w, wn.h);
  ctx.strokeStyle = 'rgba(70,224,106,.10)'; ctx.lineWidth = 2;
  for (let i = 1; i < 4; i++) {
    const y = wn.y + wn.h * (i / 4);
    ctx.beginPath(); ctx.moveTo(wn.x, y); ctx.lineTo(wn.x + wn.w, y); ctx.stroke();
  }
  if (st.where === 'window') s3DrawSpringtrap(wn.x + wn.w / 2, wn.y + wn.h - 6, 0.42);
  if (g.ph.who === 'freddy') s3DrawPhantom('freddy', wn.x + wn.w / 2, wn.y + wn.h - 8, 0.44);
  ctx.strokeStyle = S3_C.line; ctx.lineWidth = 5;
  ctx.strokeRect(wn.x, wn.y, wn.w, wn.h);
  ctx.fillStyle = S3_C.dim; ctx.font = '12px Consolas, monospace';
  ctx.fillText('HALLWAY', wn.x + 6, wn.y - 16);

  // the doorway on the far side
  const dr = S3_OFF.door;
  ctx.fillStyle = '#040705'; ctx.fillRect(dr.x, dr.y, dr.w, dr.h);
  ctx.strokeStyle = '#1a3d29'; ctx.lineWidth = 8;
  ctx.strokeRect(dr.x, dr.y, dr.w, dr.h);
  if (st.where === 'door') s3DrawSpringtrap(dr.x + dr.w / 2, dr.y + dr.h - 10, 0.78);
  ctx.fillStyle = S3_C.dim; ctx.font = '12px Consolas, monospace';
  ctx.fillText('DOORWAY', dr.x + 6, dr.y - 16);

  // the phantoms that come into the room rather than onto a camera
  if (g.ph.who === 'foxy') {
    const f = S3_OFF.foxy;
    s3DrawPhantom('foxy', f.x + f.w / 2, f.y + f.h, 0.62);
  }
  if (g.mangleOffice > 0) s3DrawPhantom('mangle', 700, 500, 0.66);

  }

  // the orange systems button, and the monitor
  const sb = S3_OFF.sysBtn;
  ctx.save();
  ctx.shadowColor = 'rgba(255,138,30,.8)'; ctx.shadowBlur = g.view === 'systems' ? 26 : 14;
  ctx.fillStyle = '#40230a';
  rr(sb.x, sb.y, sb.w, sb.h, 8); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = S3_C.orange; ctx.lineWidth = 3;
  rr(sb.x, sb.y, sb.w, sb.h, 8); ctx.stroke();
  ctx.fillStyle = '#ffd7a8'; ctx.font = 'bold 19px Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SYSTEMS', sb.x + sb.w / 2, sb.y + 27);
  ctx.font = '11px Consolas, monospace'; ctx.fillStyle = '#c9925c';
  ctx.fillText('[ T ]  TABLET', sb.x + sb.w / 2, sb.y + 46);
  ctx.textAlign = 'left';

  s3MonitorTab();
  grain(0.02);
  s3VentWarp(g);
}

function s3MonitorTab() {
  const b = S3_OFF.tab;
  ctx.fillStyle = 'rgba(6,14,9,.92)';
  rr(b.x, b.y, b.w, b.h, 6); ctx.fill();
  ctx.strokeStyle = S3_C.line; ctx.lineWidth = 3;
  rr(b.x, b.y, b.w, b.h, 6); ctx.stroke();
  ctx.fillStyle = '#4ac47a';
  ctx.font = 'bold 20px Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('▲  MONITOR  ▲', b.x + b.w / 2, b.y + 32);
  ctx.textAlign = 'left';
}

/* ---- the cameras ---- */

function s3DrawCams(g) {
  const onVent = g.board === 'vent';
  const list = onVent ? S3_VENTS : S3_CAMS;
  const item = list[onVent ? g.vcam : g.cam];

  ctx.fillStyle = S3_C.ink; ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.beginPath(); rr(0, 0, W, H, 10); ctx.clip();

  if (g.sys.video.err) {
    // Video down. The map still works, so you can still move around the building
    // — you simply cannot see any of it, which is what makes this the error that
    // loses nights.
    ctx.fillStyle = '#060c08'; ctx.fillRect(0, 0, W, H);
    grain(0.85);
    ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(0, H / 2 - 74, W, 148);
    ctx.fillStyle = S3_C.bad;
    ctx.font = 'bold 62px Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('VIDEO SYSTEM ERROR', W / 2, H / 2 + 4);
    ctx.fillStyle = S3_C.dim; ctx.font = '16px Consolas, monospace';
    ctx.fillText('RESET FROM THE SYSTEMS TABLET', W / 2, H / 2 + 42);
    ctx.textAlign = 'left';
  } else {
    // A photographic camera comes back true and gets a fraction of the grain: the
    // plate has its own baked in, and the synthetic layer on top of it was what
    // made Springtrap indistinguishable from an empty room.
    let plated = false;
    if (onVent) plated = s3DrawDuct(g, item);
    else        plated = s3DrawRoom(g, g.cam);
    grain(g.camSwapT > 0 ? 0.55 : (plated ? 0.05 : 0.16));
    if (g.camSwapT > 0) {
      ctx.fillStyle = 'rgba(0,0,0,' + Math.min(0.75, g.camSwapT * 3) + ')';
      ctx.fillRect(0, 0, W, H);
    }
    // rolling scan bar
    const yb = ((g.clock * 130) % (H + 220)) - 110;
    const sg = ctx.createLinearGradient(0, yb - 50, 0, yb + 50);
    sg.addColorStop(0, 'rgba(190,255,210,0)');
    sg.addColorStop(0.5, 'rgba(190,255,210,.05)');
    sg.addColorStop(1, 'rgba(190,255,210,0)');
    ctx.fillStyle = sg; ctx.fillRect(0, yb - 50, W, 100);
  }
  ctx.restore();

  ctx.strokeStyle = S3_C.line; ctx.lineWidth = 3;
  rr(0, 0, W, H, 10); ctx.stroke();

  // label, below the system meters that own the top-left corner
  ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(18, 140, 400, 62);
  ctx.fillStyle = S3_C.hot;
  ctx.font = 'bold 32px Impact, sans-serif';
  ctx.fillText((onVent ? 'VENT ' : 'CAM ') + item.id, 32, 178);
  ctx.fillStyle = S3_C.text;
  ctx.font = '15px Consolas, monospace';
  ctx.fillText(item.name.toUpperCase(), onVent ? 170 : 150, 177);

  s3DrawMap(g);
  s3Panel(S3_AUDIO_BTN, g.audioCool > 0,
          g.sys.audio.err ? 'AUDIO OFFLINE' : 'PLAY AUDIO',
          g.sys.audio.err ? 'RESET THE AUDIO SYSTEM'
                          : (g.audioCool > 0 ? 'RECHARGING ' + g.audioCool.toFixed(1) + 's'
                                             : '[ A ]  LURE HIM ONE CAMERA BACK'),
          g.sys.audio.err ? 'rgba(255,60,60,.9)' : null);
  if (onVent) {
    const sealedHere = g.sealed === item.id;
    s3Panel(S3_SEAL_BTN, sealedHere, sealedHere ? 'SEALED' : 'SEAL VENT',
            sealedHere ? '[ V ]  PRESS AGAIN TO OPEN' : '[ V ]  ONE VENT AT A TIME');
  }
  s3MonitorTab();
}

function s3DrawMap(g) {
  const onVent = g.board === 'vent';
  const list = onVent ? S3_VENTS : S3_CAMS;
  const cur  = onVent ? g.vcam : g.cam;

  ctx.fillStyle = 'rgba(4,10,6,.90)';
  rr(S3_MAP.x, S3_MAP.y, S3_MAP.w, S3_MAP.h, 8); ctx.fill();
  ctx.strokeStyle = S3_C.edge; ctx.lineWidth = 3;
  rr(S3_MAP.x, S3_MAP.y, S3_MAP.w, S3_MAP.h, 8); ctx.stroke();

  ctx.fillStyle = S3_C.dim; ctx.font = '12px Consolas, monospace';
  ctx.fillText(onVent ? 'VENT BOARD' : 'MAIN BOARD', S3_MAP.x + 14, S3_MAP.y + 22);
  ctx.fillStyle = S3_C.hot; ctx.font = 'bold 12px Consolas, monospace';
  ctx.fillText(onVent ? '10 CAMERAS ▸' : '5 VENTS ▸', S3_MAP.x + 200, S3_MAP.y + 22);

  list.forEach((c, i) => {
    const r = s3CamBtnRect(i);
    const on = i === cur;
    ctx.fillStyle = on ? '#0e4527' : '#070d09';
    rr(r.x, r.y, r.w, r.h, 5); ctx.fill();
    // A sealed vent is marked on the board itself, so the one thing you have to
    // remember about the vents is never more than a glance away.
    const sealed = onVent && g.sealed === c.id;
    ctx.strokeStyle = sealed ? S3_C.warn : (on ? S3_C.hot : S3_C.line);
    ctx.lineWidth = 2;
    rr(r.x, r.y, r.w, r.h, 5); ctx.stroke();
    ctx.fillStyle = on ? '#fff' : (sealed ? S3_C.warn : S3_C.dim);
    ctx.font = 'bold 16px Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(c.id, r.x + r.w / 2, r.y + 23);
    ctx.textAlign = 'left';
  });

  ctx.fillStyle = S3_C.dim; ctx.font = '11px Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('CLICK THE MAP TO SWAP BOARDS  ·  [ M ]',
               S3_MAP.x + S3_MAP.w / 2, S3_MAP.y + S3_MAP.h - 14);
  ctx.textAlign = 'left';
}

// One plate, composited the way this feed composites plates. Both the rooms and
// the ducts go through here so the lift cannot drift between them.
//
// These plates land at a subject brightness in the twenties, and the feed then
// puts grain and a vignette on top of them. Composited raw, the plate with
// Springtrap in it and the plate without were the same dark rectangle — the one
// thing the camera exists to tell you, unreadable. So the picture is lifted on
// the way in. The grain over it is dialled back to match (see s3DrawCams): the
// plate carries its own film grain already, and piling the synthetic layer on
// top was half of what buried him.
//
// Returns false when the image has not decoded yet, so every caller can fall
// through to its drawn version rather than showing the player a black rectangle.
function s3Plate(im) {
  if (!ready(im)) return false;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.filter = 'brightness(1.75) contrast(1.14)';
  drawFit(im, 0, 0, S3_FEED_W, H);
  ctx.restore();
  return true;
}

function s3DrawRoom(g, i) {
  const cx = W / 2, base = H;
  const id = S3_CAMS[i].id;

  // A camera with real art draws the plate for whichever of its three states the
  // room is actually in, and stops there — the photograph already shows him.
  const set = S3_PLATE[id];
  if (set) {
    const here = g.st.where === 'cam' && g.st.cam === id;
    // Springtrap outranks the phantom for the plate. He is the only thing in this
    // game that ends a night, so when both are on the same camera his picture is
    // the one that has to be on screen; the phantom then goes on top of it drawn,
    // exactly as it did before any of these cameras had art.
    const phPlate = !here && g.ph.who && g.ph.cam === id && ready(set[g.ph.who])
      ? set[g.ph.who] : null;
    const im = here ? (g.st.phase >= S3_PHASES ? set.p2 : set.p1)
             : (phPlate || set.empty);
    if (s3Plate(im)) {
      // The phantom goes on the far side of the plate from Springtrap, who on
      // these ones is baked into the right of the picture — unless the plate we
      // just drew IS the phantom, in which case drawing her again would put two
      // Chicas on the same feed.
      if (!phPlate && g.ph.who && g.ph.cam === id) s3PhantomOnFeed(g.ph.who, 300, base - 60, 0.72);
      return true;
    }
    // ...and if it has not decoded yet, fall through to the drawn room rather
    // than showing the player a black rectangle.
  }

  feedBase('#16261d', '#050a07');

  ctx.fillStyle = '#14211a';                                  // floor
  ctx.beginPath();
  ctx.moveTo(0, base); ctx.lineTo(W, base);
  ctx.lineTo(cx + 210, 300); ctx.lineTo(cx - 210, 300);
  ctx.closePath(); ctx.fill();

  ctx.fillStyle = '#0e1a13';                                  // back wall
  ctx.fillRect(cx - 210, 120, 420, 180);
  ctx.fillStyle = '#040705';                                  // a way out of it
  ctx.fillRect(cx - 60 + ((i * 37) % 90) - 45, 150, 120, 150);

  ctx.strokeStyle = 'rgba(70,224,106,.055)'; ctx.lineWidth = 2;
  for (let k = 1; k <= 5; k++) {
    const y = 300 + (base - 300) * (k / 6);
    ctx.beginPath(); ctx.moveTo(cx - 210 - k * 140, y); ctx.lineTo(cx + 210 + k * 140, y); ctx.stroke();
  }
  for (let k = 0; k < 2 + (i % 3); k++) {                     // crates and props
    const px = 110 + ((i * 191 + k * 337) % (W - 320));
    const pw = 70 + ((i * 53 + k * 91) % 90);
    const ph = 60 + ((i * 71 + k * 43) % 120);
    ctx.fillStyle = k % 2 ? '#101c15' : '#16241b';
    ctx.fillRect(px, base - 50 - ph, pw, ph);
    ctx.strokeStyle = 'rgba(70,224,106,.10)'; ctx.lineWidth = 2;
    ctx.strokeRect(px, base - 50 - ph, pw, ph);
  }

  // Both of them stand well clear of x944, where the camera map begins: anything
  // drawn under the map is a warning the player paid for and never got to see.
  // Springtrap is off to one side rather than centred so the room reads around
  // him, and he steps across it as his phase advances — the drawn stand-in for
  // what the CAM 10 plates show properly.
  if (g.st.where === 'cam' && g.st.cam === id) {
    s3DrawSpringtrap(cx - 250 + (g.st.phase - 1) * 170, base - 46, 0.62);
  }
  if (g.ph.who && g.ph.cam === id) s3PhantomOnFeed(g.ph.who, cx + 190, base - 60, 0.72);
  return false;                 // drawn, not photographed — full grain over it
}

/* Composites a phantom's cut-out onto the feed already on screen. Returns false
   for anyone who has no cut-out so the caller can fall back to the drawn one.

   Everything here is centred on the FEED, not on the canvas. The canvas is 1280
   wide but the picture stops at S3_FEED_W to keep clear of the camera map, so
   centring on W/2 hangs the sprite off the right edge of the photograph and onto
   the black bar.

   The lift is the same one s3Plate puts on every photographed thing in this
   game, and these are photographs that happen to have alpha. It matters most for
   BB: measured over his opaque pixels he is mean luminance 10 with a median of
   0, which is DARKER than the empty plates he is drawn on top of — raw, he is a
   black shape on a near-black room, which is the one thing a camera in this game
   must never be. brightness() and contrast() touch the colour channels only, so
   the alpha that makes him a cut-out survives it. */
function s3PhantomOver(who) {
  const o = S3_PH_OVER[who];
  if (!o || !ready(o.img)) return false;
  const im = o.img;
  ctx.save();
  ctx.filter = 'brightness(1.75) contrast(1.14)';
  if (o.fit === 'hang') {
    const h = H * 0.66, w = im.naturalWidth * (h / im.naturalHeight);
    ctx.drawImage(im, (S3_FEED_W - w) / 2, 0, w, h);
  } else {
    // Fitted whole, and deliberately NOT via drawFit: that fills its rect with
    // black first, which would paint out the feed this is supposed to composite
    // onto and leave the cut-out sitting on a rectangle of nothing.
    const s = Math.min(S3_FEED_W / im.naturalWidth, H / im.naturalHeight);
    const dw = im.naturalWidth * s, dh = im.naturalHeight * s;
    ctx.drawImage(im, (S3_FEED_W - dw) / 2, (H - dh) / 2, dw, dh);
  }
  ctx.restore();
  return true;
}

// However this phantom shows on a feed: its cut-out if it has one, the drawn
// wash if it does not. The x/footY/scale are the drawn fallback's, and are
// ignored by every phantom that has real art.
function s3PhantomOnFeed(who, x, footY, scale) {
  if (s3PhantomOver(who)) return;
  s3DrawPhantom(who, x, footY, scale);
}

function s3DrawDuct(g, vent) {
  const cx = W / 2, cy = H / 2;
  let plated = false;

  // A duct with real art, same rules as a room: he outranks a phantom for the
  // plate, and a phantom already baked into the plate is not drawn again on top.
  const set = S3_VPLATE[vent.id];
  if (set) {
    const here = g.st.where === 'vent' && g.st.vent === vent.id;
    const phPlate = !here && g.ph.who && g.ph.cam === vent.id && ready(set[g.ph.who])
      ? set[g.ph.who] : null;
    plated = s3Plate(here ? set.here : (phPlate || set.empty));
    if (plated && !phPlate && g.ph.who && g.ph.cam === vent.id) {
      s3PhantomOnFeed(g.ph.who, cx + 170, cy + 140, 0.66);
    }
  }

  if (!plated) {
    feedBase('#101a15', '#040705');
    for (let k = 6; k >= 0; k--) {
      const t = k / 6;
      const w = 210 + 640 * t, h = 140 + 400 * t;
      ctx.strokeStyle = 'rgba(70,224,106,' + (0.05 + 0.07 * (1 - t)) + ')';
      ctx.lineWidth = 3;
      ctx.strokeRect(cx - w / 2, cy - h / 2, w, h);
    }
    if (g.st.where === 'vent' && g.st.vent === vent.id) s3DrawSpringtrap(cx, cy + 150, 0.70);
    if (g.ph.who && g.ph.cam === vent.id) s3PhantomOnFeed(g.ph.who, cx + 170, cy + 140, 0.66);
  }

  // Outside the branch on purpose: SEALED is the state of the vent, not of the
  // picture, and it has to cover a photographed duct exactly as it covers a
  // drawn one. A sealed vent that still showed him crawling up it would be a lie.
  if (g.sealed === vent.id) {
    // A shut vent is unmistakable: the duct is plated over.
    ctx.fillStyle = 'rgba(10,20,14,.92)';
    ctx.fillRect(cx - 250, cy - 160, 500, 320);
    // The hatching is clipped to the plate — unclipped, the diagonals ran on past
    // its right edge and out under the camera map.
    ctx.save();
    ctx.beginPath(); ctx.rect(cx - 250, cy - 160, 500, 320); ctx.clip();
    ctx.strokeStyle = 'rgba(255,154,60,.35)'; ctx.lineWidth = 8;
    for (let x = -410; x < 250; x += 44) {
      ctx.beginPath(); ctx.moveTo(cx + x, cy - 160); ctx.lineTo(cx + x + 160, cy + 160); ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = S3_C.warn; ctx.lineWidth = 5;
    ctx.strokeRect(cx - 250, cy - 160, 500, 320);
    ctx.fillStyle = S3_C.warn;
    ctx.font = 'bold 46px Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SEALED', cx, cy + 14);
    ctx.textAlign = 'left';
  }
  return plated;                // photographed ducts want the dialled-back grain too
}

/* ---- the systems tablet ---- */

function s3DrawSystems(g) {
  ctx.fillStyle = '#050c08'; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = S3_C.line; ctx.lineWidth = 3;
  rr(0, 0, W, H, 10); ctx.stroke();

  ctx.fillStyle = S3_C.orange;
  ctx.font = 'bold 40px Impact, sans-serif';
  ctx.fillText('MAINTENANCE PANEL', 60, 82);
  ctx.fillStyle = S3_C.dim; ctx.font = '14px Consolas, monospace';
  ctx.fillText('EACH SYSTEM ERRORS AT ZERO.  A RESET REFILLS IT — ' +
               S3_RESET_SECS.video + 's EACH, ' + S3_RESET_SECS.all + 's FOR ALL THREE.',
               60, 108);

  S3_SYS_NAMES.forEach((n, i) => {
    const s = g.sys[n], y = 150 + i * 62;
    const low = s3SysLow(s, n);
    ctx.fillStyle = '#08120c'; ctx.fillRect(60, y, 1160, 48);
    ctx.strokeStyle = s.err ? S3_C.bad : (low ? S3_C.warn : S3_C.line);
    ctx.lineWidth = 2; ctx.strokeRect(60, y, 1160, 48);

    ctx.fillStyle = s.err ? S3_C.bad : S3_C.text;
    ctx.font = 'bold 22px Impact, sans-serif';
    ctx.fillText(S3_SYS_LABEL[n], 78, y + 32);

    const bx = 300, bw = 700;
    ctx.fillStyle = '#050d08'; ctx.fillRect(bx, y + 15, bw, 18);
    ctx.fillStyle = s.err ? '#5a1620' : (low ? S3_C.warn : S3_C.hot);
    // An unlimited system reads as a full bar rather than an empty one — Night 1
    // has nothing to spend, not everything spent.
    ctx.fillRect(bx, y + 15, bw * s3SysFrac(s), 18);
    ctx.strokeStyle = '#12321f'; ctx.lineWidth = 2;
    ctx.strokeRect(bx, y + 15, bw, 18);

    ctx.font = 'bold 24px Impact, sans-serif';
    ctx.fillStyle = s.err ? S3_C.bad : (low ? S3_C.warn : S3_C.text);
    ctx.textAlign = 'right';
    ctx.fillText(s.err ? 'ERROR' : s3SysRead(s, n), 1200, y + 33);
    ctx.textAlign = 'left';
  });

  const order = ['video', 'audio', 'vent', 'all'];
  order.forEach((k, i) => {
    const b = S3_RESET_BTNS[k];
    const live = !!g.reset && g.reset.which === k;
    s3Panel(b, live, k === 'all' ? 'RESET ALL' : 'RESET ' + S3_SYS_LABEL[k],
            '[ ' + (i + 1) + ' ]   ' + S3_RESET_SECS[k] + ' SECONDS');
    if (live) {
      const p = 1 - g.reset.t / g.reset.total;
      ctx.fillStyle = S3_C.hot;
      ctx.fillRect(b.x + 4, b.y + b.h - 8, (b.w - 8) * p, 5);
    }
  });

  if (g.reset) {
    ctx.fillStyle = S3_C.warn; ctx.font = '15px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('RESETTING — ' + g.reset.t.toFixed(1) + 's  ·  CLOSING THE TABLET ABANDONS IT',
                 W / 2, 452);
    ctx.textAlign = 'left';
  }

  const b = S3_OFF.tab;
  ctx.fillStyle = 'rgba(6,14,9,.92)';
  rr(b.x, b.y, b.w, b.h, 6); ctx.fill();
  ctx.strokeStyle = S3_C.orange; ctx.lineWidth = 3;
  rr(b.x, b.y, b.w, b.h, 6); ctx.stroke();
  ctx.fillStyle = '#ffd7a8';
  ctx.font = 'bold 20px Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('▼  CLOSE TABLET  ▼', b.x + b.w / 2, b.y + 32);
  ctx.textAlign = 'left';
  grain(0.03);
}

/* ---- the Puppet's ten seconds ---- */

function s3DrawPuppetBlock(g) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  const cx = W / 2, cy = H / 2 - 10;
  const s = 1 + 0.02 * Math.sin(g.clock * 9);

  ctx.save();
  ctx.translate(cx, cy); ctx.scale(s, s);

  // The photographed head, if it has decoded. Her plate carries its own matte —
  // a clean silhouette, nothing else in the file is opaque — so it composites
  // straight onto the black with no rectangle around it and no keying needed
  // here. Drawn at the height the ellipse below used, so the pulse, the grain
  // and the countdown all sit exactly where they did.
  if (ready(S3_PUPPET_ART)) {
    const ph = 500, pw = ph * S3_PUPPET_ART.naturalWidth / S3_PUPPET_ART.naturalHeight;
    ctx.drawImage(S3_PUPPET_ART, -pw / 2, -ph / 2, pw, ph);
    ctx.restore();
  } else {

  ctx.fillStyle = '#f2f0ea';                                  // the mask
  ctx.beginPath(); ctx.ellipse(0, 0, 190, 250, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#0a0a0c';                                  // eyes
  ctx.beginPath(); ctx.ellipse(-72, -40, 34, 46, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse( 72, -40, 34, 46, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7a2ea8';                                  // tear streaks
  ctx.fillRect(-84, 10, 24, 150);
  ctx.fillRect( 60, 10, 24, 150);
  ctx.fillStyle = '#b0304a';                                  // cheeks
  ctx.beginPath(); ctx.arc(-116, 74, 26, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc( 116, 74, 26, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#0a0a0c'; ctx.lineWidth = 7;             // the smile
  ctx.beginPath(); ctx.arc(0, 96, 76, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  ctx.restore();

  }

  grain(0.12);
  ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(0, H - 74, W, 74);
  ctx.fillStyle = S3_C.bad;
  ctx.font = 'bold 26px Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SYSTEMS UNRESPONSIVE — ' + Math.ceil(g.block) + 's', W / 2, H - 28);
  ctx.textAlign = 'left';
}

/* ---- the cast, drawn ---- */

// Springtrap: taller and thinner than anything in the first two games, with the
// ears and the two lights in the sockets doing all the identifying.
function s3DrawSpringtrap(x, footY, scale) {
  ctx.save();
  ctx.translate(x, footY); ctx.scale(scale, scale);

  const body = '#1c2417', rim = 'rgba(150,220,150,.16)';
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-92, 0); ctx.lineTo(-74, -224); ctx.lineTo(74, -224); ctx.lineTo(92, 0);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = rim; ctx.lineWidth = 3; ctx.stroke();

  ctx.beginPath(); ctx.ellipse(-104, -150, 20, 96, 0.12, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse( 104, -150, 20, 96, -0.12, 0, Math.PI * 2); ctx.fill();

  ctx.fillStyle = '#232c1c';                                   // ears
  ctx.save(); ctx.translate(-42, -368); ctx.rotate(-0.13);
  ctx.beginPath(); ctx.ellipse(0, 0, 21, 84, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  ctx.save(); ctx.translate(42, -372); ctx.rotate(0.10);
  ctx.beginPath(); ctx.ellipse(0, 0, 21, 84, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();

  ctx.beginPath(); ctx.arc(0, -288, 78, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = rim; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#141a10';                                   // muzzle
  ctx.beginPath(); ctx.ellipse(0, -252, 48, 30, 0, 0, Math.PI * 2); ctx.fill();

  // the tears in the suit
  ctx.strokeStyle = 'rgba(0,0,0,.65)'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-40, -170); ctx.lineTo(-14, -104); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(36, -196);  ctx.lineTo(58, -132);  ctx.stroke();

  ctx.save();                                                  // the two lights
  ctx.shadowColor = '#8effa8'; ctx.shadowBlur = 26;
  ctx.fillStyle = '#c9ffd6';
  ctx.beginPath(); ctx.arc(-28, -300, 9, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc( 28, -300, 9, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  ctx.restore();
}

// The phantoms are burnt-out and half there, so they are drawn as a wash rather
// than a solid: same silhouette work, much lower alpha, and the eyes carry them.
function s3DrawPhantom(who, x, footY, scale) {
  const P = {
    bb:     { hr: 60, hy: -196, bw: 118, eye: '#ffffff' },
    foxy:   { hr: 62, hy: -212, bw: 128, eye: '#ffe89a' },
    mangle: { hr: 54, hy: -186, bw: 112, eye: '#ffd0e0' },
    freddy: { hr: 74, hy: -228, bw: 152, eye: '#ffffff' },
    chica:  { hr: 68, hy: -220, bw: 140, eye: '#fff3a8' },
    puppet: { hr: 62, hy: -232, bw: 108, eye: '#ffffff' }
  }[who] || { hr: 64, hy: -212, bw: 130, eye: '#ffffff' };

  ctx.save();
  ctx.translate(x, footY); ctx.scale(scale, scale);
  ctx.globalAlpha = 0.55;

  ctx.fillStyle = '#2d3a2a';
  ctx.beginPath();
  ctx.moveTo(-P.bw / 2, 0); ctx.lineTo(-P.bw / 2 + 14, P.hy + P.hr * 0.8);
  ctx.lineTo(P.bw / 2 - 14, P.hy + P.hr * 0.8); ctx.lineTo(P.bw / 2, 0);
  ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.ellipse(-P.bw / 2 - 5, P.hy + 140, 17, 66, 0.1, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse( P.bw / 2 + 5, P.hy + 140, 17, 66, -0.1, 0, Math.PI * 2); ctx.fill();

  if (who === 'bb') {                                          // propeller cap
    ctx.fillRect(-34, P.hy - P.hr - 16, 68, 8);
  } else if (who === 'foxy' || who === 'mangle') {              // ears
    ctx.beginPath(); ctx.moveTo(-40, P.hy - 40); ctx.lineTo(-26, P.hy - 92);
    ctx.lineTo(-10, P.hy - 42); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(40, P.hy - 40); ctx.lineTo(26, P.hy - 92);
    ctx.lineTo(10, P.hy - 42); ctx.closePath(); ctx.fill();
  } else if (who === 'freddy') {                                // hat
    ctx.fillRect(-56, P.hy - P.hr - 18, 112, 11);
    ctx.fillRect(-34, P.hy - P.hr - 62, 68, 46);
  } else if (who === 'chica') {                                 // beak
    ctx.beginPath(); ctx.moveTo(-30, P.hy + 16); ctx.lineTo(0, P.hy + 56);
    ctx.lineTo(30, P.hy + 16); ctx.closePath(); ctx.fill();
  } else if (who === 'puppet') {                                // stripes
    ctx.fillRect(-P.bw / 2, P.hy + 120, P.bw, 10);
    ctx.fillRect(-P.bw / 2, P.hy + 156, P.bw, 10);
  }

  ctx.beginPath(); ctx.arc(0, P.hy, P.hr, 0, Math.PI * 2); ctx.fill();

  ctx.globalAlpha = 1;
  ctx.save();
  ctx.shadowColor = P.eye; ctx.shadowBlur = 24;
  ctx.fillStyle = P.eye;
  ctx.beginPath(); ctx.arc(-24, P.hy - 8, 8, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc( 24, P.hy - 8, 8, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  ctx.restore();
}

/* ---- HUD ---- */

function s3DrawHUD(g) {
  if (g.ending === 'win') return;

  // clock
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.fillRect(W - 240, 12, 224, 84);
  ctx.font = 'bold 46px Impact, sans-serif';
  ctx.fillStyle = '#e8f6ec';
  ctx.textAlign = 'right';
  ctx.fillText(hourLabel(Math.min(g.hour, 5)), W - 34, 68);
  ctx.font = '14px Consolas, monospace';
  ctx.fillStyle = S3_C.dim;
  ctx.fillText('NIGHT ' + g.night, W - 34, 92);
  ctx.textAlign = 'left';

  // The three systems, on screen in the office and on the cameras alike — they
  // are the only thing in Game 3 that runs down whether or not you are watching.
  // Not on the tablet, though: it prints the same three numbers twice the size,
  // and this panel sat straight on top of its heading.
  if (g.view !== 'systems') {
    ctx.fillStyle = 'rgba(0,0,0,.45)';
    ctx.fillRect(20, 12, 300, 118);
    S3_SYS_NAMES.forEach((n, i) => {
      const s = g.sys[n], y = 30 + i * 34;
      const low = s3SysLow(s, n);
      ctx.font = '13px Consolas, monospace';
      ctx.fillStyle = s.err ? S3_C.bad : (low && Math.sin(g.clock * 8) > 0 ? S3_C.warn : S3_C.text);
      ctx.fillText(S3_SYS_LABEL[n], 34, y + 4);
      ctx.fillStyle = '#050d08'; ctx.fillRect(150, y - 10, 130, 14);
      ctx.fillStyle = s.err ? '#5a1620' : (low ? S3_C.warn : S3_C.hot);
      ctx.fillRect(150, y - 10, 130 * s3SysFrac(s), 14);
      ctx.strokeStyle = '#12321f'; ctx.lineWidth = 1;
      ctx.strokeRect(150, y - 10, 130, 14);
      ctx.font = 'bold 13px Consolas, monospace';
      ctx.fillStyle = s.err ? S3_C.bad : S3_C.dim;
      ctx.fillText(s.err ? 'ERR' : s3SysRead(s, n), 290, y + 4);
    });
  }

  // Mangle's twenty seconds are the one thing worth announcing: the noise is the
  // punishment, and a player who cannot tell it from a bug will think it is one.
  if (g.noise > 0) {
    ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(W / 2 - 210, H - 66, 420, 34);
    ctx.fillStyle = S3_C.warn;
    ctx.font = '15px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('INTERFERENCE — ' + Math.ceil(g.noise) + 's', W / 2, H - 44);
    ctx.textAlign = 'left';
  }

  // Where Springtrap is is NEVER on the HUD. The cameras are the only thing that
  // answers that, which is the entire game.
}

/* ---------------------------------------------------------------- input */

function s3MouseDown(p) {
  const g = G;
  if (g.block > 0 || g.stun > 0) return;      // the Puppet, or a plate, owns the screen

  if (g.view === 'systems') {
    for (const k in S3_RESET_BTNS) if (inRect(p, S3_RESET_BTNS[k])) { s3StartReset(g, k); return; }
    if (inRect(p, S3_OFF.tab)) s3SetView(g, 'office');
    return;
  }

  if (g.view === 'cams') {
    const list = g.board === 'main' ? S3_CAMS : S3_VENTS;
    for (let i = 0; i < list.length; i++) {
      if (inRect(p, s3CamBtnRect(i))) { s3SetCam(g, i); return; }
    }
    if (inRect(p, S3_AUDIO_BTN)) { s3PlayAudio(g); return; }
    if (g.board === 'vent' && inRect(p, S3_SEAL_BTN)) { s3Seal(g); return; }
    if (inRect(p, S3_OFF.tab)) { s3SetView(g, 'office'); return; }
    // Left-clicking the map itself is what swaps the two boards over. Tested
    // AFTER the buttons on it, or every camera press would flip the board instead.
    if (inRect(p, S3_MAP)) { s3SetBoard(g); return; }
    // Anywhere else is the feed, and that is the click Phantom Chica and the
    // Puppet are waiting for.
    s3ClickFeed(g);
    return;
  }

  if (inRect(p, S3_OFF.sysBtn)) { s3SetView(g, 'systems'); return; }
  if (inRect(p, S3_OFF.tab))    { s3SetView(g, 'cams');    return; }
}

function s3ClickFeed(g) {
  const p = g.ph;
  if ((p.who === 'chica' || p.who === 'puppet') && s3ViewCam(g) === p.cam) {
    s3PhantomGone(g);
    Sound.blip();
  }
}

function s3KeyDown(k, e) {
  const g = G;
  if (g.block > 0 || g.stun > 0) return;

  if (k === ' ' || k === 's' || k === 'arrowdown' || k === 'arrowup') {
    s3SetView(g, g.view === 'cams' ? 'office' : 'cams'); e.preventDefault(); return;
  }
  if (k === 't') { s3SetView(g, g.view === 'systems' ? 'office' : 'systems'); return; }
  if (k === 'm' || k === 'tab') {
    if (g.view === 'cams') s3SetBoard(g);
    e.preventDefault(); return;
  }
  if (k === 'a') { s3PlayAudio(g); return; }
  if (k === 'v') { if (g.view === 'cams' && g.board === 'vent') s3Seal(g); return; }
  if (g.view === 'cams' && k >= '1' && k <= '9') { s3SetCam(g, parseInt(k, 10) - 1); return; }
  if (g.view === 'cams' && k === '0' && g.board === 'main') { s3SetCam(g, 9); return; }
  if (g.view === 'systems' && k >= '1' && k <= '4') {
    s3StartReset(g, ['video', 'audio', 'vent', 'all'][parseInt(k, 10) - 1]);
  }
}

GAMES.s3 = {
  scare:  S3_SCARE,
  init:   night => s3Fresh(night),
  update: dt => s3Update(dt),
  render: () => s3Render(),
  onDown: p => s3MouseDown(p),
  // Phantom Foxy is the only thing in the three games that answers to the pointer
  // moving rather than to a click, so Game 3 is the only module with an onMove.
  onMove: p => { const g = G; if (g) { g.pointer = p; g.pMoves++; } },
  onUp:   () => { holding = null; },
  onKey:  (k, e) => s3KeyDown(k, e),
  onKeyUp: () => {},
  onPause:  () => {
    const g = G; if (!g) return;
    // A phantom plate sits ABOVE the pause menu in the stacking order, so it has
    // to come down or it would hide the menu behind it.
    g.scare = null; g.stun = 0; $('#scare').className = '';
    g.reset = null;
    // Mangle's noise needs nothing here: holdFiles has already caught it, and
    // s3Update restarts it off g.noise the moment the loop runs again.
  },
  onResume: () => {
    const g = G; if (!g) return;
    if (g.view === 'cams') Sound.staticOn();
  }
};

