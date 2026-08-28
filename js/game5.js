"use strict";
/* ======================================================================
   GAME 5 — BELOW THE SURFACE

   A Season 1 office wearing new problems. Two doors and a top vent door, the
   same power-and-usage-bars economy the first game runs on, and nine cameras
   — but the tool that answers most of the building is the CONTROLLED SHOCK,
   which is fired at whichever camera you are looking at and costs power every
   single time. Everything in this game is paid for out of the same 100%.

   The cast splits three ways, and knowing which group somebody is in IS the
   game:

     answered by the SHOCK    Funtime Freddy (on stage only), Funtime Foxy,
                              Ballora (off-stage only), Bidybab (phases 1-2),
                              Electrobab, Ennard
     answered by a DOOR       Freddy at a corner, Foxy once he is out, Ballora
                              at whichever door the music names, Bidybab at
                              phase 3 (the vent), Bon Bon (the vent), Ennard
     answered by NEITHER      Circus Baby (the plushie), Bonnet (her nose),
                              Lolbit (type lol), Yenndo (stay in the cameras),
                              Minireenas (nothing — you just cannot see)

   Layout matches Games 1-4: constants, then state, then one updater per
   character, then update, then draw, then input, then the GAMES entry at the
   bottom. Nothing here reaches into another season.

   ART: none of it exists yet, so every room and every character is drawn
   procedurally, exactly as Game 3 shipped before its plates arrived. The hook
   for a future art drop is S5_CAM_PLATES + s5PlateKey — see the note there.
   ====================================================================== */

const S5_HOUR_SECS = 50;              // 6 AM after five minutes

/* ---- the building ------------------------------------------------------
   Nine cameras, and the order IS the number-key order: index+1 selects it, so
   CAM 1A is [1] and the Prize Counter is [9]. */
const S5_CAMS = [
  { id: '1A', name: 'Left Hall'          },
  { id: '1B', name: 'Left Hall Corner'   },
  { id: '2A', name: 'Right Hall'         },
  { id: '2B', name: 'Right Hall Corner'  },
  { id: '3',  name: 'Parts & Service'    },
  { id: '4',  name: 'Funtime Auditorium' },
  { id: '5',  name: 'Vent Camera'        },
  { id: '6',  name: 'Ballora Gallery'    },
  { id: '7',  name: 'Prize Counter'      }
];

/* ---- power -------------------------------------------------------------
   Season 1's economy with one change that matters enormously: there is NO
   building drain. Standing in the dark office with everything open costs
   nothing at all, so unlike Game 1 a night is not a race against a floor — it
   is a budget you spend on your own decisions. Four things draw a bar:

     the cameras being up          1 bar
     the left door shut            1 bar
     the right door shut           1 bar
     the vent door shut            1 bar

   ...and two things are charged as a lump rather than as a rate: 5% every
   time a door turns somebody away, and 2% every time the shock is fired.
   Those two are what actually empties the meter, which is why the shock being
   free to aim badly (any click on the feed fires it) is a real cost. */
/* 0.06 rather than the 0.10 this started on. At 0.10 a night that was answered
   perfectly still blacked out around 4 AM: the bar drain and the 2%-a-shock
   answers together came to more than 100%, and since the shock price is the
   spec's number and the answers are the game, the rate is the part that had to
   give. 0.08 fixed the blackouts and still left the last two nights finishing
   perfect play on single-digit power, which is an unwinnable night wearing a
   hard night's clothes — a human is going to be worse than an autopilot that
   answers everything on the frame it happens, so the ceiling has to leave them
   room to be. See shot_darknights_s5play.py, which is what measured all of it. */
const S5_DRAIN_PER_BAR = 0.06;        // % per second, per bar
const S5_DRAIN_NIGHT   = 0.006;       // ...plus this much per night number
const S5_BLOCK_COST    = 5;           // a door turning somebody away
const S5_SHOCK_COST    = 2;           // one controlled shock
// Electrobab is the exception to "nothing drains on its own": once she has
// settled she pulls this much a second until she is shocked off the camera.
const S5_ELECTROBAB_DRAIN = 1.6;

/* At zero the building goes dark and the desk stops answering. Nothing can be
   done and nothing is pretended otherwise — whoever was closest comes for you
   after a roll, and the only thing that saves you is 6 AM landing first. The
   window is a roll rather than a fixed number precisely so that sitting in the
   dark is not a countdown the player can read. */
const S5_BLACKOUT_MIN = 8.0;
const S5_BLACKOUT_MAX = 22.0;

/* ---- the shock --------------------------------------------------------- */
const S5_SHOCK_FLASH = 0.35;          // how long the feed whites out

/* ---- Funtime Freddy ---------------------------------------------------- */
/* Phase 1 is the "first phase" and comes in two poses, left-side and
   right-side, rolled when he first stirs. Phases 2, 3 and 4 are the three
   middle ones, each closer to the lens. Off phase 4 he leaves the stage.

   The first-phase pose is a POSE and not a tell: the corner he jumps to is
   rolled fresh when he goes, exactly as specified. Do not "fix" the two into
   agreement — a Freddy whose stage pose named his corner would make CAM 3 the
   only camera worth watching. */
const S5_FREDDY_PHASES = 4;
const S5_FREDDY_CORNER = 6.0;         // NOT from spec: his patience at a corner
const S5_FREDDY_SHOCKS = 3;           // ...and what the third one buys him
/* How long you have to shut the vent once Freddy has sent Bon Bon. The spec
   said three; four is the user's call after playing it, and it is the one number
   that decides whether his warning is usable. Freddy's line announcing him runs
   4.47s, so at three seconds the player was still being told what had happened
   after it had already killed them — the sting under it was doing all the work.
   At four the line is very nearly out before the window closes. */
const S5_BONBON_SECS   = 4.0;

/* Freddy sending Bon Bon, in his own voice. Fires on the third shock and is
   audible wherever the player is — it has to be, because the shock that
   triggers it can only be fired FROM the cameras, so every Bon Bon in the game
   starts with the player's face in the tablet and three seconds to get out of
   it and shut the vent.

   The line runs 4.5s against that three-second window, so it is still talking
   when the vent has already answered him. That is intended and is the same
   shape as a scream outliving its jumpscare plate: the cue is a taunt, not a
   timer, and nothing reads it to decide anything.

   Measured at -27.1 dBFS RMS, mono, peaking at only 0.383 — around 8dB quieter
   than this game's other voice cues, with the headroom to have been cut louder.
   It cannot be raised here: Sound.level only ever attenuates, because 1.0 is
   the ceiling on an <audio> element. Hence the synth sting layered under it at
   the call site. A hotter re-cut of the file is the real fix and would let that
   sting go. */
const S5_BONBON_SFX = 'audio/s5-freddy-bonbon.ogg';
Sound.load(S5_BONBON_SFX);

/* ---- Funtime Foxy ------------------------------------------------------ */
const S5_FOXY_PHASES = 3;
const S5_FOXY_STARE  = 7.0;           // watching him this long walks him back one
const S5_FOXY_DOOR   = 5.0;           // spec: five seconds once he is out

/* ---- Ballora ----------------------------------------------------------- */
/* One phase off the stage, which is the only moment the shock reaches her.
   Then ten seconds of nothing at all, and then she is at a door — and WHICH
   door is the one question the game answers by ear rather than by picture. */
const S5_BALLORA_GONE  = 10.0;
const S5_BALLORA_DOOR  = 6.0;         // NOT from spec: her patience at the door
const S5_BALLORA_MUSIC = 0.5;         // the odds the music plays, and so the odds of LEFT

/* ---- Circus Baby ------------------------------------------------------- */
const S5_BABY_WINDOW = 5.0;           // spec: five seconds to buy the plushie

/* ---- Bidybab ----------------------------------------------------------- */
const S5_BIDYBAB_PHASES = 3;          // 1 -> 2 -> 3, and the tick after 3 is the kill

/* ---- Electrobab -------------------------------------------------------- */
const S5_ELECTROBAB_SETTLE = 3.0;     // spec: three seconds and she starts pulling

/* ---- Bonnet ------------------------------------------------------------ */
/* She is in the OFFICE and on no camera at all — she has no feed of her own and
   appears on nobody else's. But she crosses whether or not you happen to be
   looking at the office, which is the whole of her: hiding in the cameras is how
   you lose to Bonnet. What makes that fair rather than unanswerable is the
   laugh, which is audible from anywhere, so the cameras can hide her from your
   eyes but never from your ears. Only her nose is a hit box, and only with the
   monitor down, because that is the one view she is actually in. */
const S5_BONNET_CROSS = 12.0;         // NOT from spec: seconds to cross the room
const S5_BONNET_Y     = 470;          // her feet, in canvas coordinates
const S5_BONNET_H     = 300;          // ...and how tall she is drawn
// She goes over as soon as you get her nose, and stays down long enough to be
// seen doing it: 0.5s of animation and then the last frame held.
const S5_BONNET_FALL_SECS = 1.1;
/* The laugh she arrives on. Not gated on where the player is looking — Sound.play
   is not, and that is exactly the point of it: she goes on crossing while the
   monitor is up, so this is the only thing standing between a player in the
   cameras and a death they never saw coming. It runs 12.1s against her 12s
   crossing, so it is playing for as long as she is on the desk.

   No Sound.level() call, and it could not help if there were one: the file
   measures -25.4 dBFS RMS, which is 6dB quieter than the game's other arrival
   cues (Freddy's laugh and Foxy's song are both about -19), and 1.0 is the
   CEILING on an <audio> element — level can only ever bring something down.
   There is no bed to lower against it either, since Season 5's room tone is
   synth rather than a file. If it does not cut through in play, the fix is a
   hotter re-cut of the file, not a change here. */
const S5_BONNET_LAUGH = 'audio/s5-bonnet-laugh.ogg';
Sound.load(S5_BONNET_LAUGH);

/* Her two animations, as sprite sheets. Same reason as everything else that
   moves in this game: ctx.drawImage() paints frame 0 of an animated WebP and no
   other frame, ever, so as files these would be two stills.

   The run LOOPS off her own clock; the fall plays ONCE and holds its last frame,
   because a thing that has been knocked over must not get up and be knocked over
   again. Both sheets share one crop box (see build_s5_bonnet.py), so the fall
   starts on exactly the pixel the run left off — which matters, because the
   frame you click her on is the frame you are looking hardest at. */
const S5_BONNET_RUN = {
  img: preload({ i: 'images/s5-bonnet-run.webp' }).i,
  frames: 11, cols: 6, cw: 284, ch: 334, fps: 20
};
const S5_BONNET_FALL = {
  img: preload({ i: 'images/s5-bonnet-fall.webp' }).i,
  frames: 10, cols: 6, cw: 284, ch: 334, fps: 20
};

/* Where her nose is in each frame of the run, as a fraction of the sprite.

   A single fixed point would not do, and this is measured rather than assumed:
   the walk cycle carries her across a fifth of the cell and bobs her through a
   third of it, so one nose position would be wrong by more than the nose is
   wide for most of the loop. Clicking her would miss for no reason the player
   could see, which is the sort of thing that reads as a broken mechanic rather
   than as a near miss. Regenerate with build_s5_bonnet.py if the art changes. */
const S5_BONNET_NOSE_AT = [
  [0.419, 0.428], [0.412, 0.452], [0.426, 0.470], [0.461, 0.476],
  [0.496, 0.470], [0.525, 0.458], [0.539, 0.440], [0.532, 0.422],
  [0.496, 0.410], [0.454, 0.410], [0.426, 0.428]
];
// The hit radius, as a fraction of her drawn width. Her nose is about 0.09 of
// it; this is deliberately larger because she is crossing the screen while you
// aim at it, and a target you cannot hit on a moving object is not difficulty.
const S5_BONNET_NOSE_R = 0.13;

/* ---- the Minireenas ----------------------------------------------------
   One plate, and one is right: they arrive at a random hour, own the screen for
   that whole hour and then go, and nothing they do varies in between. There is
   no state for a second picture to describe.

   It carries its own alpha and is meant to. Measured across the frame the plate
   is 61% opaque on average — 45% across the top band where the faces are, 70%
   across the bottom — so the office reads THROUGH it in gaps rather than being
   painted out. That is the mechanic working: an hour you cannot see properly is
   an hour you play badly, where an hour you cannot see at all is just an hour of
   waiting. Do not flatten this onto a background. */
const S5_MINIREENA = preload({ i: 'images/s5-minireenas.webp' }).i;
// A few per cent bigger than it needs to be, so the drift in s5DrawMinireenas
// never walks a bare strip of office in at an edge.
const S5_MINI_OVERSCAN = 1.06;

/* ---- Lolbit ------------------------------------------------------------ */
/* Ten seconds is the spec's number and it is relentless on purpose. It is also
   the one dial worth raising first if a night reads as noise rather than
   pressure — the levels table gates WHETHER she comes at all, this sets how
   often once she does. */
const S5_LOLBIT_EVERY = 10.0;
/* Her card, and the noise it makes. Both replace stand-ins: the picture was a
   drawn faceplate and the sound was a synthesised squeal scheduled every 0.22s
   from her updater.

   The plate is a CUT-OUT — 73% of it is fully transparent, and the opaque part
   is a 408x517 block dead in the middle of the file — so it composites over
   whatever feed you were looking at instead of replacing it. That is what keeps
   her costing sight rather than control, which is the whole of her: the desk
   still answers while she is up. It also means she must be drawn with plain
   drawImage and never drawFit, which fills its rect with black first and would
   paint out the room behind her. Same trap Game 3 documents on s3PhantomOver.

   The sound is a fileLoop rather than a one-shot, so the shell owns its whole
   lifetime for free — holdFiles freezes it with the pause menu, and the
   stopFiles inside kill(), winNight() and startNight() all cut it. */
const S5_LOLBIT_IMG = preload({ i: 'images/s5-lolbit.webp' }).i;
const S5_LOLBIT_SFX = 'audio/s5-lolbit.ogg';
Sound.load(S5_LOLBIT_SFX);
/* How tall the OPAQUE part of the card is drawn, in canvas pixels. Set from the
   content rather than from the file: the art is 1000x563 but only y26..y543 of
   it is her, so scaling the whole image blind would size her by its padding.
   430 puts her across the middle of the feed and still leaves the clock, the
   power readout and the camera map showing round the edges — she is a blindfold
   over the room, not over the desk.

   It is 430 rather than the 470 it started on for one reason: the three letters
   go ABOVE the card, and at 470 there were only 39 pixels of canvas over her for
   a line of type that needs about 44. The tops of the letters were sliced off by
   the edge of the screen. Raising this again means moving them or shrinking
   them; the two numbers are a pair. */
const S5_LOLBIT_H = 430;

/* ---- Ennard ------------------------------------------------------------ */
/* Night 5 and nobody else. He can be on any camera except Parts & Service, the
   Auditorium, the Gallery and the Prize Counter — so the five he CAN be on are
   the two halls, the two corners and the vent, which is exactly the set that
   is one step from the office. */
const S5_ENNARD_ROOMS = ['1A', '1B', '2A', '2B', '5'];
const S5_ENNARD_DOOR  = 2.0;          // spec: two seconds to react
/* How far into his wait he stops being a shape at the far end and becomes a
   face filling the frame. A FRACTION rather than a number of seconds, because
   the wait is not the same length everywhere he stands:

     the two corners and the vent   S5_ENNARD_DOOR, two seconds, then he has you
     the two halls                  one of his step intervals, then he moves up
                                    to the matching corner

   Both are "how long until this room stops being where he is", so one fraction
   speaks for both and the closer plate always means the same thing — he is past
   the halfway point of whatever he is waiting on. It is a plate change only:
   nothing about what answers him changes when he closes, and the door still
   works right up to the last frame.

   Raise it to make the far shot last longer; set it to 1 or above to retire the
   closer plates entirely. */
const S5_ENNARD_CLOSE = 0.5;

/* ---- Yenndo ------------------------------------------------------------ */
/* He is a punishment for a habit rather than a walker. Ten unbroken seconds on
   ONE feed and he is standing in the office; switching feeds is what sends him
   away, and dropping the monitor with him there gives you one second to put it
   back up. Note that the answer and the cause are the same action — the way out
   of Yenndo is to keep moving around the building, which is what you should
   have been doing. */
const S5_YENNDO_WATCH = 10.0;
const S5_YENNDO_GRACE = 1.0;

/* ---- the dial ----------------------------------------------------------
   Same shape as Game 4's: six levels per character, one per hour, and the
   level is an index into S5_LEVEL_SECS rather than a probability. 0 means
   asleep — that character does not move at all that hour.

   For the five that do not walk a route (baby, lolbit, yenndo, minireenas and
   the Ennard night) the level is read as a FLAG: anything above 0 means they
   are in play, and their own constants above decide the timing. Bonnet is the
   odd one out and uses both — her level is how often she comes. */
const S5_LEVEL_SECS = [
  0,                                  //  0  asleep
  26, 24, 22, 20, 18,                 //  1 ..  5
  17, 16, 15, 14, 13,                 //  6 .. 10
  12, 11, 10, 9,  8,                  // 11 .. 15
  7.5, 7, 6.5, 6, 5.5                 // 16 .. 20
];

const S5_WALKERS = ['freddy', 'foxy', 'ballora', 'bidybab', 'electrobab',
                    'bonnet', 'ennard'];

/* A level is SECONDS BETWEEN STEPS, and that is not the same thing as pressure:
   these six take wildly different numbers of steps to become a problem. Freddy
   needs five before he is at a corner; Electrobab and Bonnet need ONE. Read
   straight off the table, the same level therefore costs the player five times
   as much from Electrobab as it does from Freddy, and an autopilot that
   answered everything correctly still ran the meter to zero by 4 AM on Nights
   3 and 5 — not because it played badly but because the building was asking
   for sixty answers out of a budget of about twenty-five.

   So a level is scaled by route length here, and the numbers ARE the route
   lengths: one step to a threat is x5, five steps is x1. What that buys is a
   table where the levels can finally be compared to each other — Ballora at 9
   and Freddy at 10 now mean roughly the same amount of trouble, which is the
   only way the night tables above are readable at a glance.

   Ennard is deliberately x1 despite reaching you in one or two steps. He is the
   whole of Night 5 and there is no one else drawing on the same power, so he is
   allowed to be as relentless as the spec says he is. */
const S5_STEP_MULT = {
  freddy: 1.0,      // 4 phases on the stage, then the corner
  foxy: 1.25,       // 3 phases, then he is out
  bidybab: 1.25,    // 3 phases up the vent, then the tick that kills
  ballora: 2.4,     // off the stage and gone — two ticks, plus her ten seconds
  electrobab: 5.0,  // one tick and she is on a corner, pulling
  bonnet: 5.0,      // one tick and she is crossing the office
  /* Ennard reaches you in one step from three of his five rooms, so on the raw
     scale he is the same shape as Electrobab. The arithmetic is unforgiving: a
     door turning him away costs 5%, which is the spec's number, so a threat
     every fifteen seconds is twenty blocks and twice the meter. Shutting the
     door is also the natural thing to do when something is at your door, so the
     night cannot depend on the player knowing to hunt him with the 2% shock.

     This was 1.8 for as long as his night ran him at levels 5 to 14. Level 20
     flat broke that: 5.5s a step at 1.8 is a threat every ten seconds, which is
     thirty-six of them a night and about 170% of the meter — an autopilot that
     answered every single one still blacked out at 4 AM, on all nine runs.

     So the exception went rather than his level. He is a one-step character and
     is now scaled like the other two, which is the multiplier table doing its
     stated job: it makes a 20 mean the same amount of pressure whoever it is
     on, and his 20 is now as hard as a 20 gets rather than harder than one can
     be survived. Trimmed to 3.5 rather than the full 5.0 because he is alone —
     nothing else is drawing on the same meter, so he can afford to press.

     None of this touches how fast he is. "Extremely fast" is his TWO SECONDS at
     the door, which is spec and is untouched. How often he comes and how long
     you have when he arrives are different dials; only the first one moved. */
  ennard: 3.5
};

/* The night tables, transcribed from the spec the user wrote.

   Hours are 12AM, 1AM, 2AM, 3AM, 4AM, 5AM. Anyone not named on a night is 0 for
   all six hours of it, which is why most nights list only a handful of rows —
   an absent character is asleep, not missing.

   FOUR OF THESE ARE READ AS AN ON/OFF FLAG, NOT AS A DIAL. `baby`, `lolbit`,
   `yenndo` and `minireenas` do not walk a route, and their timings were fixed
   outright by the earlier spec — Lolbit every ten seconds, Yenndo after ten
   seconds on one feed, the Minireenas for one whole hour. s5Tune therefore reads
   those four as `> 0`, so the difference between a 2 and a 7 is currently no
   difference at all. The graded numbers below are kept exactly as written so the
   intent survives in one place: if those three should get faster as the night
   goes on, this table already says by how much and only s5Tune has to change.

   `ennard` is the exception that defines a night rather than a character: the
   PRESENCE of that row is what makes Night 5 an Ennard night, and s5Update then
   simulates nobody else. So he must never appear in a night that has a cast. */
const S5_LEVELS = {
  1: {
    // Two hours of an empty building, then the two who are answered by the
    // shock — and the two that punish how you use the tablet.
    freddy: [0, 0, 3, 4, 5, 6],
    foxy:   [0, 0, 2, 3, 4, 5],
    yenndo: [0, 0, 3, 3, 5, 6],
    lolbit: [0, 0, 2, 4, 5, 7]
  },
  2: {
    // A different four. Ballora brings the door you pick by ear, Bidybab brings
    // the vent, and Bonnet is the first thing that punishes being in the cameras.
    ballora:    [0, 3, 3, 4, 5, 7],
    foxy:       [0, 4, 4, 5, 6, 7],
    bidybab:    [0, 3, 3, 5, 6, 7],
    bonnet:     [0, 4, 4, 6, 7, 9],
    minireenas: [0, 0, 0, 4, 6, 8]
  },
  3: {
    // The first night that opens with the building already awake, and the one
    // Electrobab is on — so the first where power is taken as well as spent.
    ballora:    [3, 4, 4, 6, 7, 7],
    foxy:       [4, 5, 5, 7, 9, 9],
    electrobab: [3, 5, 5, 6, 7, 7],
    bonnet:     [4, 6, 6, 8, 10, 10],
    freddy:     [0, 4, 4, 6, 8, 8],
    lolbit:     [0, 0, 0, 7, 10, 10]
  },
  4: {
    // Everything at once, on one number that climbs every hour. Ennard is
    // deliberately NOT here: a row for him would turn this into his night and
    // switch the rest of the building off.
    //
    // A step gentler than it first read, and the reason is worth keeping. At
    // 4/6/8/10/12/12 an autopilot that answered every single threat correctly
    // on the frame it happened still finished the night on 0.2% — 25% of the
    // meter on usage bars and 75% on answers, which is what six walkers at
    // level 12 cost at 2% a shock and 5% a block. That is not a hard night, it
    // is an unwinnable one wearing a hard night's clothes.
    freddy:     [2, 4, 6, 8, 10, 10],
    foxy:       [2, 4, 6, 8, 10, 10],
    ballora:    [2, 4, 6, 8, 10, 10],
    bidybab:    [2, 4, 6, 8, 10, 10],
    electrobab: [2, 4, 6, 8, 10, 10],
    bonnet:     [2, 4, 6, 8, 10, 10],
    baby:       [2, 4, 6, 8, 10, 10],
    lolbit:     [2, 4, 6, 8, 10, 10],
    yenndo:     [2, 4, 6, 8, 10, 10],
    minireenas: [2, 4, 6, 8, 10, 10]
  },
  5: {
    // Ennard, alone, flat out from midnight.
    ennard: [20, 20, 20, 20, 20, 20]
  }
};

/* A night past the table reuses NIGHT 4 rather than Night 5, which is the one
   place this differs from the other games' "reuse the last one" rule: Night 5
   is a single-character night and falling back to it would silently empty the
   building of everybody else. */
function s5Tune(night, hour) {
  const rows = S5_LEVELS[night] || S5_LEVELS[4];
  const h = Math.max(0, Math.min(5, hour));
  const lvl  = name => (rows[name] ? rows[name][h] : 0) || 0;
  const secs = name => S5_LEVEL_SECS[lvl(name)] || 0;

  const step = {};
  for (const n of S5_WALKERS) step[n] = secs(n) * (S5_STEP_MULT[n] || 1);
  return {
    step,
    baby:       lvl('baby')       > 0,
    lolbit:     lvl('lolbit')     > 0,
    yenndo:     lvl('yenndo')     > 0,
    minireenas: lvl('minireenas') > 0,
    ennard:     !!rows.ennard
  };
}

/* ---- deaths ------------------------------------------------------------
   Every one of these plates is still to be shot. Until they are, #scare has no
   image to show and a death reads as one second of black with a scream over
   it — which is why s5Kill fires a synthesised screech underneath as well, so
   the moment lands even with nothing on disk. Drop the files in and both the
   comment and the synth line can go; nothing else changes.

   S5_SCREAM is Game 1's, on purpose rather than by accident, and is what the
   entries with no scream of their own still fall back to. Sound keeps ONE
   <audio> element per filename and two seasons sharing one would rewind each
   other's cue — but Games 1 and 5 can never be running at the same time, so
   this is safe in a way that s2/s3 sharing was not.

   The season's own screams are numbered for the files they came from
   (Scream_op5-7, Scream_op5-9), because that is the only thing about them that
   is stable — WHO uses one is a casting decision and changes, so the constant
   carries that and the filename does not. A scream shared by two characters is
   normal and not a mistake to be tidied: one <audio> per filename is exactly
   what you want when the two can never scream at once. */
const S5_SCREAM   = 'audio/s1-scream.ogg';
const S5_SCREAM_6 = 'audio/s5-scream-6.ogg';   // Funtime Foxy and Ballora, 3.65s
const S5_SCREAM_7 = 'audio/s5-scream-7.ogg';   // Yenndo and Funtime Freddy, 3.18s
const S5_SCREAM_8 = 'audio/s5-scream-8.ogg';   // Ennard, on his night and in the dark
const S5_SCREAM_9 = 'audio/s5-scream-9.ogg';   // Bon Bon, 4.13s
const S5_SCARE = {
  /* Funtime Freddy shares Yenndo's scream and nothing else about him. Same three
     omitted fields as Yenndo — no hold, no cut, no bright — and the last of
     those for the same measured reason: across the whole lunge his subject sits
     between 0 and 27, which is darker than the 51-70 band the x2 floor exists
     for, so he wants the boost #scare.on applies by default.

     His plate was COMPRESSED rather than held on the way in — see
     build_s5_scares.py. It arrived as 29 frames of 50ms, 1450ms of lunge against
     a 1000ms card, so the last third of it could never be seen: the card landed
     around frame 20 of 29. Every motion frame is 34ms now, which puts the whole
     lunge inside the second and keeps its shape instead of truncating it. That
     is the same answer Game 2 gave Toy Freddy and Game 4 gave Nightmarionne. */
  freddy:   { img: 'images/s5-freddy-jumpscare.webp',   sfx: S5_SCREAM_7, who: 'Funtime Freddy' },
  /* Bon Bon, and the first Season 5 scare that has to be flagged BRIGHT. His
     subject runs 82 to 98 across the lunge — the same range Game 2's toys sit in
     and well past what the x2 floor is there to rescue — so doubling him turns
     the blue into flat poster paint and takes the shading with it. Compare
     Freddy directly above, who is 0 to 27 and must NOT have this flag. The two
     of them are the clearest example in the game of why it is measured per plate
     rather than set per season.

     His lunge already fits (18 frames of 50ms, 900ms), so unlike Freddy's it was
     not compressed — only the last frame was given its hold. */
  bonbon:   { img: 'images/s5-bonbon-jumpscare.webp',   sfx: S5_SCREAM_9, who: 'Bon Bon',
              bright: true },
  /* Funtime Foxy, with a plate and a scream of her own. She takes none of the
     three optional fields, and the middle one is the interesting one:

       no `hold`   the house second, SCARE_SECS, which her lunge already fits.
       no `cut`    her scream runs on under the GAME OVER card, which is what
                   updateEnding does by default and what a scream should do.
       no `bright` measured across the lunge her subject sits between 50 and 61,
                   which is squarely inside the 51-70 band the x2 floor in
                   #scare.on exists to rescue. She is the textbook case for it.
                   Compare Bon Bon four lines up at 82-98, who must be flagged.

     Her plate needed almost nothing on the way in: 20 motion frames of 50ms is
     exactly SCARE_MS, so build_s5_scares.py left the timing alone and only gave
     the last frame its hold — three bytes, no re-encode.

     Frame 0 of it is PURE BLACK and frames 1 and 2 are nearly so: she fades up
     out of the dark rather than starting mid-lunge. That is safe here only
     because #scare is a CSS background, which animates. The same file drawn to
     the canvas would be a black rectangle and nothing else — the trap this game
     has hit three times. Do not move a jumpscare onto the canvas. */
  foxy:     { img: 'images/s5-foxy-jumpscare.webp',     sfx: S5_SCREAM_6, who: 'Funtime Foxy' },
  /* Ballora. Her plate was compressed like Funtime Freddy's — 23 motion frames
     of 50ms, 1150ms against a 1000ms card, so the end of her lunge was never
     reached; every motion frame is 43ms now. No bright flag: her subject runs
     3.6 to 61.5 across the lunge and she OPENS at 3.6, fading up out of black,
     so the x2 floor is what makes that ramp read as her coming out of the dark
     rather than as a dropped frame. Same case as Game 2's Golden Freddy.

     She shares S5_SCREAM_6 with Funtime Foxy, which is worth a second look. The
     two assignments were made separately — Foxy's from one pass, hers from the
     user naming Scream_op5-6 as Ballora's — and sharing is mechanically fine
     (one <audio> per filename, and only one thing ever kills you in a night).
     But Scream_op5-8 is sitting on disk unused, so it is possible one of these
     two was meant to have that instead. Nothing is broken either way; it is a
     casting question, not a bug. */
  ballora:  { img: 'images/s5-ballora-jumpscare.webp',  sfx: S5_SCREAM_6, who: 'Ballora' },
  /* Circus Baby — the death for letting her five seconds run out without buying
     the plushie, which is the only thing in Game 5 that kills you for not
     spending money.

     Her plate is the one in the set with NO alpha channel: 24 frames of solid
     RGB rather than a cut-out on transparency. Nothing needs doing about that —
     #scare paints its own black underneath and she fills the frame anyway — but
     it is why her brightness reads as a plain frame mean, and that mean climbs
     from 7.4 to 56.8 as she comes up out of the dark. So no bright flag: like
     Ballora she FADES IN, and the x2 floor is what makes the first half of that
     ramp visible instead of a black screen with a scream over it.

     Her lunge already fitted (23 frames of 40ms, 920ms), so only the last frame
     needed its hold. Third character on S5_SCREAM_6, which at this point is
     plainly a shared scream rather than anyone's own. */
  baby:     { img: 'images/s5-baby-jumpscare.webp',     sfx: S5_SCREAM_6, who: 'Circus Baby' },
  /* Bidybab, and the closest call on the bright flag in the whole table — worth
     reading before anyone "corrects" it, because the raw numbers argue for the
     flag and the right answer is still to leave it off.

     His subject runs 121 down to 62 across the lunge, so he gets DIMMER as he
     comes: the bright end is his head just entering frame, covering 2% of it,
     and by the time he fills 60% he is at 62. Area-weighted over the whole clip
     that is 71.6, and over the second half — which is what the player is
     actually looking at — 65.1, right in the 51-70 band the x2 floor exists to
     lift. Flagging him on the strength of those first two frames would darken
     the twenty-nine that matter.

     Game 2's Withered Freddy is the same shape and carries the same decision:
     53-73, "barely on screen for the first three frames, so the boost is doing
     most of the work at the point he is hardest to see."

     Compressed like Freddy's and Ballora's — 30 motion frames of 50ms was
     1500ms against the 1000ms card, half a second of it unseen. 33ms now. */
  bidybab:  { img: 'images/s5-bidybab-jumpscare.webp',  sfx: S5_SCREAM_9, who: 'Bidybab' },
  /* Bonnet — the second and last bright plate in Game 5, and she and Bidybab
     directly above make the pair worth reading together, because they share a
     scream and split on the flag.

     She runs 78.9 to 96.9, area-weighted 84.7 over the clip and 81.8 over the
     second half: the same range as Bon Bon, and past what the x2 floor is for.
     Doubling her flattens the pink to poster paint. Bidybab weighs 65.1 over
     his second half and keeps the boost. Neither is a house rule — both were
     measured, and the answer is per plate.

     Her lunge already fitted (19 frames of 50ms, 950ms), so only the last frame
     needed its hold. */
  bonnet:   { img: 'images/s5-bonnet-jumpscare.webp',   sfx: S5_SCREAM_9, who: 'Bonnet',
              bright: true },
  /* The first Season 5 scare with art and a scream of its own, and it takes
     NEITHER of the optional fields — which is the point rather than an
     oversight, so do not add them:

       no `hold`   the plate wants the house second, which is SCARE_SECS.
       no `cut`    the scream is meant to run on under the GAME OVER card until
                   it finishes, and that is what updateEnding does by default.
                   `cut: true` is for audio that is a texture rather than a
                   scream; this is a scream.
       no `bright` his plate is DARK. Measured over its opaque pixels the subject
                   is mean 31, median 12 — below even the 51-70 band the x2
                   floor exists to rescue — so it wants the boost that #scare.on
                   applies by default. Flagging him bright would show a black
                   rectangle. The half of each frame that is transparent falls
                   through to the layer's own black, exactly as Game 3's do.

     The plate was retimed on the way in — see build_s5_yenndo.py. It arrived as
     6 frames of 50ms on an infinite loop, 300ms in all, which inside a 1000ms
     card played the lunge three and a bit times over. The last frame now holds
     for 1000ms and the loop count is 1. Durations only; the pixels are untouched.

     The scream runs 3.18s against a 1.00s plate, so about two thirds of it
     plays over the GAME OVER card. That is the house shape, not a mismatch. */
  yenndo:   { img: 'images/s5-yenndo-jumpscare.webp',   sfx: S5_SCREAM_7, who: 'Yenndo' },
  /* Ennard, with his own plate and his own scream, and the BRIGHTEST plate in
     the season by a distance: his subject runs 119 to 161 with medians up to
     181, against Bon Bon's 82-98 and Funtime Foxy's 50-61. He is a white
     faceplate under a hard key light, so the x2 floor in #scare.on would take
     him to flat paper and lose the seams, the teeth and the wiring — every
     detail that makes the plate his. Hence bright, and it is the least
     debatable use of that flag in the game.

     No `hold` and no `cut`, for the same reasons as the rest: the house second,
     and a scream that carries on under the GAME OVER card.

     His lunge is 750ms inside a 1000ms card, so build_s5_scares.py left the
     motion exactly as authored and only gave the last frame its hold — three
     bytes. He finishes a quarter-second before the card lands and holds there,
     which is the same shape Yenndo has. */
  ennard:   { img: 'images/s5-ennard-jumpscare.webp',   sfx: S5_SCREAM_8, who: 'Ennard',
              bright: true },
  /* The dark. Ennard is the one who finds you in it, and he does it on every
     night rather than only on his own — so he brings his own plate and scream
     with him rather than keeping a second set that would only ever be the same
     character twice.

     Sharing one plate between two keys is deliberate and is what the table is
     for: the key is the ROUTE to the death, not the thing that caused it, which
     is why the GAME OVER card reads 'Ennard' either way. Game 3 does the same in
     reverse — two plates for one Springtrap, picked by how he reached you.

     If the blackout ever wants its own take, this is the one line to change and
     nothing else moves. */
  powerout: { img: 'images/s5-ennard-jumpscare.webp',   sfx: S5_SCREAM_8, who: 'Ennard',
              bright: true }
};
/* Decode every scream in the table, not just the shared one. This used to be a
   bare Sound.load(S5_SCREAM), which was right only while all ten entries pointed
   at the same file — the moment one brought its own (Yenndo did), that one was
   left to be fetched cold on the frame it was needed and would land audibly late
   behind its own plate. Sound.load caches per filename, so the nine that still
   share S5_SCREAM cost one fetch between them. */
/* Preloaded, and the Images are KEPT rather than dropped on the floor. s5Kill
   asks whether a character's real plate has arrived, so it needs something to
   ask — see the note there. */
const S5_SCARE_IMG = {};
for (const k in S5_SCARE) {
  S5_SCARE_IMG[k] = loadImg(S5_SCARE[k].img);
  Sound.load(S5_SCARE[k].sfx);
}

/* Game 5 deliberately does NOT register a `sixam` of its own. The 6 AM card
   holds for exactly as long as its cue runs, and a cue that is not on disk
   never plays — which would blink the survival card away in six tenths of a
   second. It borrows Game 1's until 'audio/s5-6am.mp3' exists, at which point this
   comment and one `sixam:` line in GAMES.s5 are the whole change. */

/* ---- the art hook ------------------------------------------------------
   Empty today, and shaped so that filling it needs no other edit: a camera id
   maps to a set of plates keyed by the string s5PlateKey returns for that
   camera, and any camera NOT in this table falls through to the drawn room in
   s5DrawFeed. That is the same arrangement Game 3 shipped with and the same
   one Game 4 grew into, so an art drop is one entry per camera.

   CAM 4 is the first camera to arrive. Its keys are the ones s5PlateKey was
   already returning for it — p0..p3 and 'empty' — so wiring it needed no
   change to the AI or to the key function, which is what that note was for.

   Read the set as the mechanic: p0 is the curtain shut, p1..p3 are him coming
   out of it, and 'empty' is the curtain PARTED with nobody behind it, which is
   the worst picture in the game rather than a restful one. p0 and 'empty' are
   deliberately different photographs and must never be collapsed into one
   'empty' — the whole of Funtime Foxy is the difference between a closed
   curtain and an open one. That is also why the files are named for what they
   show rather than for their key. */
const S5_CAM_PLATES = {
  '4': {
    p0:    'images/s5-cam4-closed.webp',   // curtain shut, nobody out
    p1:    'images/s5-cam4-p1.webp',       // his face in the gap
    p2:    'images/s5-cam4-p2.webp',       // standing clear of the curtain
    p3:    'images/s5-cam4-p3.webp',       // one step from leaving
    empty: 'images/s5-cam4-gone.webp'      // curtain open, he is on his way to you
  },
  /* CAM 5 holds TWO characters, and they can never be in it at the same time:
     Ennard only walks on a night whose level table names him, and s5Update
     returns straight out of s5Ennard on that night without simulating anybody
     else. So there is no Bidybab-and-Ennard state and no plate for one.

     Bidybab's three are their own renders of the whole duct rather than the
     empty plate with a baby comped in — they are fogged and lit differently,
     which is why each differs from 'empty' across about 40% of the frame. That
     is correct, not a mismatch.

     'ennard2' is him closer, and it is OPTIONAL art: see the fallback in
     s5CamPlate. A camera that only ever shoots him once keeps working. */
  '5': {
    empty:   'images/s5-cam5-empty.webp',
    p1:      'images/s5-cam5-p1.webp',       // Bidybab far down the duct
    p2:      'images/s5-cam5-p2.webp',
    p3:      'images/s5-cam5-p3.webp',       // past the shock — the vent door or nothing
    ennard:  'images/s5-cam5-ennard.webp',   // at the far end, the moment he arrives
    ennard2: 'images/s5-cam5-ennard2.webp'   // filling the duct, with a second to go
  },
  /* CAM 6, the Ballora Gallery. Only the two STILL states live here — the third
     one dances, and an animated WebP cannot be a plate on a canvas at all, so
     the stage is a sprite grid instead (see S5_CAM6_DANCE below). There is
     deliberately no 'stage' key: if the sheet has not decoded, the lookup misses
     and the feed drops to the drawn gallery, which is the right fallback.

     'offstage' is her one shockable phase — off the stage, still in the room,
     turned to face the lens. 'empty' covers BOTH of the states after it, 'gone'
     and 'door', and that is correct rather than lazy: once she has left the
     gallery the gallery is empty, and the camera has nothing left to tell you.
     Which door she is at is answered by ear, never by this feed. */
  '6': {
    offstage: 'images/s5-cam6-watching.webp',
    empty:    'images/s5-cam6-empty.webp'
  },
  /* CAM 7, the Prize Counter. One plate, and one is the whole set: Circus Baby
     is never on a camera — the sign over the counter is the entire of her — and
     CAM 7 is one of the four Ennard cannot reach, so s5PlateKey returns 'empty'
     for this feed every single frame of every night. The shelf of plushies is
     the picture, and the thing the player is looking for is printed on the sign
     the game draws over it rather than anywhere in the photograph. */
  '7': { empty: 'images/s5-cam7.webp' },
  /* CAM 1A, the left hall. Only two things are ever in this room: nothing, and
     Ennard — Freddy jumps the halls to a corner, Electrobab wakes straight onto
     one, and nobody else on the roster comes down here at all. So three plates
     are the entire camera and there is no combination to shoot.

     This is the first hall with a closer plate, and wiring it is what exposed
     the bug fixed in s5PlateKey: the escalation used to be read off doorT, which
     is only ever incremented at a corner or the vent. In a hall it stays at
     zero, so 'ennard2' could not be reached and this file would have sat on disk
     unused. It reads his step clock here instead — see that function.

     CAM 2A is the mirror and still draws; its keys are these three exactly. */
  '1A': {
    empty:   'images/s5-cam1a-empty.webp',
    ennard:  'images/s5-cam1a-ennard.webp',    // standing at the far end of the hall
    ennard2: 'images/s5-cam1a-ennard2.webp'    // close, and about to take the corner
  },
  /* CAM 1B, the left hall corner. Three characters reach it, and exactly one
     PAIR of them can be standing in it at the same time — Funtime Freddy and
     Electrobab, who pick their corner independently and gate on nothing. See
     the note on the corner branch in s5PlateKey for what that costs.

     Ennard is not part of that: his night simulates nobody else, so his plate
     can never need to share. There is no 'ennard2' shot for this corner, which
     is handled rather than missing — s5CamPlate holds this one for his whole
     approach instead of dropping to the drawn room half way through it.

     CAM 2B below is the mirror of this camera and takes the identical four
     keys, because s5PlateKey answers both corners with one branch. */
  '1B': {
    empty:      'images/s5-cam1b-empty.webp',
    freddy:     'images/s5-cam1b-freddy.webp',      // he has jumped the hall; the door now
    electrobab: 'images/s5-cam1b-electrobab.webp',  // settled in, pulling on the meter
    ennard:     'images/s5-cam1b-ennard.webp'
  },
  /* CAM 2B, the right hall corner — everything true of 1B is true here, with
     the same four keys and the same Freddy-outranks-Electrobab pairing.

     One difference worth knowing about, and it is in the FILE rather than in
     the code: s5-cam2b-electrobab.webp is a 2-frame animated WebP where every
     other plate in this game is a still. ctx.drawImage paints frame 0 of an
     animated WebP and no other, so what the camera shows is frame 0, forever.
     That is safe HERE only because frame 0 is a fully formed picture of the
     room — mean luminance 53 with 42% of it lit — and the second frame is a
     10-level brightness flicker rather than the reveal. The two frames were
     checked before this was wired; do not assume the next animated plate is as
     lucky. Game 4 has two door plates that had to be flattened for exactly this
     reason, where frame 0 was the unlit sweep and the room read as shut.
     Nothing needs doing unless the flicker is wanted, which would mean a DOM
     layer like Game 2's mask rather than a canvas draw. */
  '2B': {
    empty:      'images/s5-cam2b-empty.webp',
    freddy:     'images/s5-cam2b-freddy.webp',
    electrobab: 'images/s5-cam2b-electrobab.webp',  // animated source; frame 0 is what shows
    ennard:     'images/s5-cam2b-ennard.webp'
  },
  /* CAM 2A, the Right Hall. Only Ennard is ever on it — the hall is a room he
     passes THROUGH on his way to the corner, and nobody else in the game routes
     through it at all — so three plates are the whole camera.

     This is the first set to use 'ennard2' in a HALL, which is only reachable
     because s5PlateKey reads the closer plate off his step timer here rather
     than off doorT. doorT never moves in a hall (he is counting down to the
     corner, not to you), so on the older rule this third plate would have sat
     on disk unreachable. See the Ennard branch of s5PlateKey.

     All three are the same 1000x536 shot of the same corridor — checked rather
     than assumed, see build_s5_cam2a.py, which refuses to write them if the
     room outside his own area does not match the empty plate. Three plates of
     one hall that disagree about where the hall is would make the feed jump
     every time he took a step. */
  '2A': {
    empty:   'images/s5-cam2a-empty.webp',
    ennard:  'images/s5-cam2a-ennard.webp',    // just arrived, far down the corridor
    ennard2: 'images/s5-cam2a-ennard2.webp'    // his face against the lens
  },
  /* CAM 3, Parts & Service, and the biggest set in the game: Funtime Freddy
     alone accounts for six states. Ennard never reaches this room — it is one of
     the four missing from S5_ENNARD_ROOMS — so nothing else can ever be on this
     feed and there are no combinations.

     'stage' is him AT REST on his platform, not an empty room. He is deep in
     shadow there, which is the point: at rest he is a shape you have to look for.
     Phases 1-4 walk him out of it, and phase 1 is two plates because he picks a
     side when he steps off — that side does NOT name the corner he ends up at,
     which is rolled fresh when he leaves (see s5Freddy).

     'empty' — the room with him GONE to a corner — has no plate and is
     deliberately left unmapped, so it falls through to the drawn room. Do not be
     tempted to point it at 'images/s5-cam3-stage.webp' to close the gap: that plate has
     him standing on his platform, and showing it while he is actually at a hall
     corner would tell the player he is parked during the six seconds he is about
     to kill them. A cartoon room is ugly; a photograph that lies is fatal.

     These plates are also 1000x526 where the rest of the game is 1000x536, and
     they are DARK — see S5_PLATE_LIFT, without which none of this is visible. */
  '3': {
    stage:      'images/s5-cam3-stage.webp',     // at rest on his platform, in shadow
    'p1-left':  'images/s5-cam3-p1-left.webp',   // stepped off to the left, Bon Bon up
    'p1-right':'images/s5-cam3-p1-right.webp',
    p2:         'images/s5-cam3-p2.webp',        // out by the breaker panel
    p3:         'images/s5-cam3-p3.webp',
    p4:         'images/s5-cam3-p4.webp'         // filling the lens; the next tick is a corner
  }
};

/* Per-camera exposure, applied on the way onto the feed. Empty for every camera
   but one, and that is the point — the other seven arrive at a mean luminance of
   39 to 57 and want nothing done to them.

   CAM 3's plates arrive at a mean of 2 to 6. That is not a darker room, it is a
   different exposure: measured on the 'stage' plate, Funtime Freddy's own region
   peaks at luminance 25, so at rest he is not dim but absent — the plate with him
   on it and a plate without would be the same black rectangle, which is the one
   thing a camera in this game must never be. Game 3 hit this and answered it the
   same way; its lift is 1.75 against plates in the low twenties, and this is the
   same idea scaled to art an order of magnitude darker.

   4.5 was picked by trying 3.0, 4.5 and 6.0 against the phases and reading the
   numbers: it takes his region from a peak of 25 to 113 while clipping only about
   1% of the frame, and everything clipped is a light source — the breaker panel
   and the lit cable strands — where flat white reads correctly anyway. */
const S5_PLATE_LIFT = {
  '3': 'brightness(4.5) contrast(1.08)'
};
const S5_PLATE = {};
for (const id in S5_CAM_PLATES) S5_PLATE[id] = preload(S5_CAM_PLATES[id]);

/* Ballora dancing on her stage — the one thing in Dark Nights that MOVES on a
   camera rather than cutting between stills.

   It is a sprite GRID for the same reason the doors are sprite strips:
   ctx.drawImage() paints frame 0 of an animated WebP and no other frame, ever,
   so the file could not simply be handed to the feed. A grid rather than a
   strip because 31 frames in a row would be 15,872px wide, which is past what
   some GPUs will accept as one texture; 8 columns by 4 rows keeps the longest
   edge at 4096, which is safe everywhere.

   And the OTHER difference from the doors: a door is driven to a frame and held
   there, because a shut door must stay shut. This is driven by the clock and
   allowed to loop, because a dancer must not. Both are the same fix to the same
   limitation, aimed at opposite ends of it.

   `fps` is the source's own timing — 31 frames at 70ms — so the dance runs at
   the speed it was authored at rather than one that happened to look right.
   Driving it off g.clock means it freezes with the pause menu for free, since
   the clock only advances in update(). */
const S5_CAM6_DANCE = {
  img: preload({ i: 'images/s5-cam6-dance.webp' }).i,
  frames: 31, cols: 8, cell: 512, fps: 1000 / 70
};

// What state a camera is in, as a plate key. Written now rather than with the
// art so the AI and the art can never disagree about what a state is called.
function s5PlateKey(g, id) {
  /* Ennard first: on his night nothing else is simulated, so wherever he is
     standing is the whole of that feed.

     He has no phase counter of his own, so the two plates are read off whichever
     clock is already running in the room he is in — and there are two, because
     he is waiting on different things in different places:

       corners and the vent   doorT, counting up to S5_ENNARD_DOOR and then you
       the two halls          t, counting up to one step interval and then the
                              move to the matching corner

     Both are "how much of this room's wait is used up", so S5_ENNARD_CLOSE is a
     fraction of whichever span applies and the closer plate means one thing
     everywhere. Reading doorT alone was wrong: it is never incremented in a
     hall, so a hall could only ever show the far plate and a closer one shot for
     1A or 2A would sit on disk unreachable. */
  if (g.ennard.at === id) {
    const e = g.ennard, hall = id === '1A' || id === '2A';
    const span = hall ? (g.tune.step.ennard || 0) : S5_ENNARD_DOOR;
    const run  = hall ? e.t : e.doorT;
    return (span > 0 && run >= span * S5_ENNARD_CLOSE) ? 'ennard2' : 'ennard';
  }
  if (id === '3') {
    const f = g.freddy;
    if (f.at !== 'cam3') return 'empty';
    if (f.phase === 0) return 'stage';
    return f.phase === 1 ? 'p1-' + f.side : 'p' + f.phase;
  }
  if (id === '4') return g.foxy.out ? 'empty' : 'p' + g.foxy.phase;
  if (id === '5') return g.bidybab.phase > 0 ? 'p' + g.bidybab.phase : 'empty';
  if (id === '6') {
    const b = g.ballora;
    return b.state === 'stage' ? 'stage' : b.state === 'offstage' ? 'offstage' : 'empty';
  }
  /* The two corners, and the ONE place in Game 5 where two characters can stand
     in the same room with no plate of the pair. Funtime Freddy rolls his corner
     when he leaves the stage and Electrobab rolls hers when she wakes; neither
     gates on the other, so both can be at 1B at once.

     Freddy wins the plate deliberately. He is the one that ends the night — six
     seconds and the left door is the only answer — and a camera that hid him to
     show her would be lethal, where the reverse only costs information. What it
     costs is bounded: she is hidden for at most his six seconds, the shock still
     removes her whether or not she is the one on screen, and her drain is 1.6%/s
     against a bar's 0.06, so the power readout falls off a cliff while she is
     there. She reappears on this feed the instant he is answered.

     If a 'freddy-electrobab' plate is ever shot, add the key here ahead of both
     and nothing else has to change. */
  if (id === '1B' || id === '2B') {
    const f = g.freddy;
    const side = id === '1B' ? 'left' : 'right';
    if (f.at === 'corner' && f.side === side) return 'freddy';
    if (g.electrobab.at === id) return 'electrobab';
    return 'empty';
  }
  return 'empty';
}
function s5CamPlate(g, id) {
  const set = S5_PLATE[id];
  if (!set) return null;
  const key = s5PlateKey(g, id);
  // 'ennard2' is an optional escalation. A camera that only ever shot him once
  // holds its single plate for the whole approach rather than dropping to the
  // drawn room half way through it — which would flicker from a photograph to a
  // silhouette in the one second the player has left to answer him.
  if (key === 'ennard2' && !set.ennard2) return set.ennard;
  return set[key];
}

/* ---- palette and layout ----------------------------------------------- */
/* Ice blue, matching body.theme-ice in the stylesheet. The menu colours and
   these are two separate lists on purpose — the menu is CSS and the office is
   canvas — but they are the one palette and must be changed together. */
const S5_C = {
  ink:  '#030a10', wall: '#102734', dark: '#07161f',
  line: '#1f6a8a', edge: '#3fa8cc', hot:  '#9fe4ff',
  text: '#dcf4ff', dim:  '#7fb0c4',
  warn: '#ffb03c', bad:  '#ff3b6b', spark: '#7ee8ff'
};
// The rim light on a silhouette, the faint lines on a floor, and the wash a
// scare puts over the screen. All three used to be the violet this season
// opened as; they are the one hue and are named here so they cannot drift apart.
const S5_RIM  = 'rgba(150,225,255,.16)';
const S5_FAINT = 'rgba(150,225,255,.05)';

/* ---- the photographed office -------------------------------------------
   The room is a real plate now. Everything below is expressed in ROOM
   coordinates — the plate's own 1000x421 — and mapped to the canvas by s5rx /
   s5ry, so the doorways stay glued to the doorways whatever size the canvas is.

   The plate is 1000x421 (2.376) against a 1280x576 canvas (2.222), so it is
   STRETCHED to fill rather than fitted or cover-cropped. Both alternatives were
   wrong for this room specifically: fitting leaves bars, and cover-cropping to
   the height would trim 44px off each side — which is exactly where the two
   doors are, so it would cut the game's main mechanic off the screen. A 7%
   vertical stretch on a room this dark is invisible; losing a door is not. */
const S5_ROOM_W = 1000, S5_ROOM_H = 421;
const s5rx = x => x * W / S5_ROOM_W;
const s5ry = y => y * H / S5_ROOM_H;

/* One full-room photograph per state the office can be in, which is the house
   style — Game 1 keeps a whole plate per lighting state rather than patching a
   doorway, and for the same reason: a composited cut-out never quite sits in
   the room's own light.

   Yenndo's plate is 924x389 against the base plate's 1000x421. That is the SAME
   framing at 92.4%, not a different shot: resized to match, the two differ only
   inside x 524-817, which is exactly where he is standing. Both are drawn
   stretched to fill the canvas, so the difference in size costs nothing and the
   doors keep landing where they land. */
const S5_ROOM = preload({ i: 'images/s5-office.webp' }).i;
const S5_ROOM_YENNDO = preload({ i: 'images/s5-office-yenndo.webp' }).i;
/* The room with the power gone. Its own render rather than the lit plate
   darkened — mean luminance 3.6 against 11.5, and the monitors are OFF in it,
   which no amount of dimming would do. Same 1000x421 as the lit plate, so it
   drops into the same rect and the doorways do not move under it. */
const S5_ROOM_DEAD = preload({ i: 'images/s5-powerdown.webp' }).i;

// Which photograph the room is in right now. Only Yenndo changes it so far;
// a second state is one more line here and one more plate.
const s5RoomPlate = g =>
  (g.yenndo.up && ready(S5_ROOM_YENNDO)) ? S5_ROOM_YENNDO : S5_ROOM;

/* The doors and the vent, as sprite strips rather than animated files.

   The source art for all three is a looping close-then-open cycle, which is the
   one thing that must never be handed to the game as-is: a shut door would
   animate itself open and closed again forever, and on a canvas it would not
   animate at all, because ctx.drawImage() paints frame 0 of an animated WebP
   and no other. Game 1's doors and Game 2's mask both hit this and both
   answered it the same way. build_s5_office.py keeps only the CLOSING half —
   8 frames, ending on the fully-shut pose — and the game drives the frame index
   by hand and holds there. Do not replace these with animated files.

   `room` is where the sprite lands, in room coordinates.

   THE DOORWAYS ARE NOT AT THE EDGES OF THE PLATE. That was the first guess and
   it was wrong: the bright vertical strips at the extreme left and right of the
   room are the office's own SIDE WALLS catching light, and the doorways are the
   dead-black bands just inboard of them. Putting the doors on the lit strips
   parked them one doorway too far out.

   Measured off the plate rather than eyeballed — mean column brightness over
   y 60-330, which is the band that holds the walls and skips the ceiling and
   the desk:

     left    bright wall  x  32- 71   (peak 29.5)
             DOORWAY      x  72-155   (a flat 0.0 through the middle of it)
             frame edge   x 152-163
     right   DOORWAY      x 828-911   (a flat 0.0 again)
             bright wall  x 912-943   (peak  9.4)

   So the openings are 83 and 87 room-px wide against an 87.88 sprite, centred
   on 115.5 and 871.5 — which is what the x values below put the sprites on. The
   vertical extent needed no correction: both bands go dead black at y≈75 and
   stay black to the bottom of the frame, against a sprite that spans 67.4 to
   421, so the shutter's lip sits just above the opening exactly as it should.

   The scale needed no correction either, and the vent is why: at 0.526 the vent
   shutter comes out 126.3 x 65.3 against an opening measured at 127 x 66. Two
   independent parts of the same art agreeing to within a pixel is what says the
   scale is right and only the door x was ever wrong. */
const S5_DOOR_FRAMES = 8;
const S5_DOOR_FPS = 18;            // ~0.44s to roll shut, the same beat as Game 1
const S5_DOOR_SHEET = {
  L: { img: preload({ i: 'images/s5-door-l.webp' }).i, fw: 167, fh: 672,
       room: { x: 71.5,  y: 67.36, w: 87.88, h: 353.64 } },
  R: { img: preload({ i: 'images/s5-door-r.webp' }).i, fw: 167, fh: 672,
       room: { x: 827.5, y: 67.36, w: 87.88, h: 353.64 } },
  V: { img: preload({ i: 'images/s5-vent.webp'   }).i, fw: 240, fh: 124,
       room: { x: 433,   y: 29,    w: 126.30, h: 65.25 } }
};

/* Hit boxes. The two doors and the vent are the sprite rects above turned into
   canvas coordinates and widened evenly on both sides — you are pressing a
   doorway, not a door leaf, and now that the doors sit inboard of the side walls
   rather than flush with the screen edge there is room to grow either way. The
   monitor tab keeps the place it has in all four earlier games so the muscle
   memory carries over. Nothing here may overlap anything else; the harness
   checks that rather than trusting it. */
const s5HitOf = (k, grow) => {
  const r = S5_DOOR_SHEET[k].room;
  return { x: s5rx(r.x) - grow, y: s5ry(r.y),
           w: s5rx(r.w) + grow * 2, h: s5ry(r.h) };
};
const S5_OFF = {
  doorL: s5HitOf('L', 40),
  doorR: s5HitOf('R', 40),
  vent:  s5HitOf('V', 30),
  tab:   { x: 430, y: 522, w: 420, h: 44 }
};
const S5_MAP       = { x: 944, y: 150, w: 320, h: 290 };
const S5_SHOCK_BTN = { x: 944, y: 452, w: 320, h: 52  };
/* Where a photographed feed has to stop. The map and the shock button both
   start at x944 and are drawn AFTER the picture, so a plate fitted to the full
   1280 puts its right-hand quarter — and anyone standing in it — underneath
   them. CAM 4's plates are 1000x536 against this 944x576 strip, so they fit to
   the width and take a thin bar top and bottom instead, losing nothing
   sideways. Same constant and same reason as Game 3's S3_FEED_W and the bare
   944 Game 4 passes drawFit. The DRAWN rooms are unaffected: they centre on
   W/2 and keep their own clearance. */
const S5_FEED_W = 944;
// The Prize Counter's own furniture, drawn only on CAM 7 and clear of both the
// power readout (y466+) and the camera label (y140-202).
const S5_BUY_BTN   = { x: 60,  y: 398, w: 300, h: 62 };
const S5_SIGN      = { x: 60,  y: 300, w: 300, h: 82 };

function s5CamBtnRect(i) {
  const cols = 3, cw = 92, ch = 32, gap = 9;
  const c = i % cols, r = (i / cols) | 0;
  return { x: S5_MAP.x + 16 + c * (cw + gap), y: S5_MAP.y + 34 + r * (ch + gap),
           w: cw, h: ch };
}

/* ----------------------------------------------------------------- state */

function s5Fresh(night) {
  return {
    seasonId: 's5', night, tune: s5Tune(night, 0),
    clock: 0, hour: 0,
    ending: null, endT: 0, killer: null, scareSkip: false, paused: false,

    power: 100, blackout: false, blackT: 0, blackKill: 0,
    doorL: false, doorR: false, vent: false,
    // Where each shutter actually IS, as a frame index, 0 = open .. 7 = shut.
    // The booleans above are the INTENT and these are the picture catching up
    // with it — which is the whole reason the source animation had to be cut
    // down to its closing half: the game drives the frame, the file does not.
    doorLA: 0, doorRA: 0, ventA: 0,
    monitor: false, cam: 0, camSwapT: 0, shockT: 0,

    // 'cam3' while he is still on the stage, 'corner' once he has jumped.
    freddy:     { at: 'cam3', phase: 0, side: null, t: 0, shocks: 0, cornerT: 0 },
    bonbon:     { active: false, t: 0 },
    foxy:       { phase: 0, t: 0, stare: 0, out: false, outT: 0 },
    // 'stage' -> 'offstage' (the one shockable phase) -> 'gone' -> 'door'
    ballora:    { state: 'stage', t: 0, music: false, side: null, doorT: 0 },
    // The sign is rolled fresh every time the night starts, exactly as
    // specified — restarting is not a way to learn the hour.
    baby:       { hour: 1 + ((Math.random() * 5) | 0), armed: false, t: 0, bought: false },
    bidybab:    { phase: 0, t: 0 },
    electrobab: { at: null, t: 0, settle: 0, drain: false },
    // `t` is her own animation clock, so she starts a crossing on frame 0 and
    // the per-frame nose table lines up from the first step. `fallT` counts
    // down only while she is going over.
    bonnet:     { active: false, x: 0, t: 0, fallT: 0, nextT: rnd(20, 50) },
    lolbit:     { up: false, t: 0, nextT: S5_LOLBIT_EVERY, noiseT: 0, buf: '' },
    ennard:     { at: null, t: 0, doorT: 0 },
    minireenas: { hour: 1 + ((Math.random() * 5) | 0), up: false },
    yenndo:     { up: false, watch: 0, grace: 0 },

    shake: 0, fx: 0,

    // shims so the shared shell (updateEnding, togglePause, the death note) can
    // read this state without special-casing it
    golden: { state: 'away' }, lightL: false, lightR: false, jamming: false
  };
}

/* Nothing on the desk answers while the building is dark or while a death is
   already playing. Both own the screen until they are finished with you. */
const s5Frozen = () => !G || G.blackout || !!G.ending;

/* Every death in Game 5 goes through here rather than calling kill() directly.
   The synthesised screech is a stand-in for the jumpscare plates that have not
   been shot yet — with no image, #scare is a black rectangle, and a death that
   is neither seen nor heard does not read as a death at all. Delete this
   wrapper's two Sound lines the day the art lands; the routing is the part
   worth keeping. */
/* Every death in Game 5 goes through here rather than calling kill() directly.

   The synthesised screech is a STAND-IN for a character whose jumpscare plate
   has not been shot yet: with no image, #scare is a black rectangle, and a death
   that is neither seen nor heard does not read as a death at all.

   It is gated on the real plate having arrived, so it retires itself one
   character at a time — drop a file in, and the character it belongs to stops
   getting the stand-in on the next load, with nothing here to remember to
   change. Which matters now that some of the cast HAVE their own art and their
   own screams: laying a synth screech over a real one would be worse than
   either alone. When the last plate lands this whole wrapper can go. */
function s5Kill(g, who) {
  if (g.ending) return true;
  if (!ready(S5_SCARE_IMG[who])) {
    Sound.burst(0.45, 4000, 0.50, 'highpass');
    Sound.tone(900, 0.50, 'sawtooth', 0.35, 90);
  }
  kill(who);
  return true;
}

/* ---- power ------------------------------------------------------------- */

// The usage bars, and the drain, are the same number: one bar is one thing you
// have switched on. Season 1 counted a building drain on top of these; this
// game deliberately does not.
function s5Bars(g) {
  let n = 0;
  if (g.monitor) n++;
  if (g.doorL)   n++;
  if (g.doorR)   n++;
  if (g.vent)    n++;
  return n;
}

// A door turning somebody away. Charged as a lump rather than folded into the
// drain so that the player feels the block itself, and so that a night spent
// answering everything correctly still costs something.
function s5Block(g) {
  g.power = Math.max(0, g.power - S5_BLOCK_COST);
  Sound.bang();
  g.shake = 0.5;
  if (g.power <= 0) s5Blackout(g);
}

function s5Blackout(g) {
  if (g.blackout) return;
  g.blackout = true;
  g.power = 0;
  g.doorL = g.doorR = g.vent = false;
  g.monitor = false;
  g.blackT = 0;
  // A roll rather than a fixed number, so sitting in the dark is not a
  // countdown the player can read off the clock and plan around.
  g.blackKill = rnd(S5_BLACKOUT_MIN, S5_BLACKOUT_MAX);
  Sound.allOff();
  Sound.powerOut();
}

/* ---- the controlled shock ---------------------------------------------
   Fired at whatever camera is on screen, and it costs 2% whether or not
   anybody was there to feel it. That is the whole design of the tool: it is
   not a scan, and aiming it badly is how a night is lost. */
function s5Shock(g) {
  if (s5Frozen() || !g.monitor) return;
  if (g.power < S5_SHOCK_COST) {                 // not enough left to fire it
    Sound.burst(0.20, 300, 0.25);
    return;
  }
  g.power -= S5_SHOCK_COST;
  g.shockT = S5_SHOCK_FLASH;
  Sound.burst(0.25, 2400, 0.35, 'highpass');
  Sound.tone(240, 0.28, 'sawtooth', 0.22, 60);

  const id = S5_CAMS[g.cam].id;

  // Ennard first: on his night he is the only thing that can be on a feed.
  if (g.ennard.at === id) { g.ennard.at = null; g.ennard.t = 0; g.ennard.doorT = 0; }

  // Funtime Freddy — and ONLY while he is still on the stage. Once he has
  // jumped to a hall corner the shock does not reach him and the door is the
  // only answer left.
  if (id === '3' && g.freddy.at === 'cam3') {
    const f = g.freddy;
    f.phase = 0; f.t = 0; f.side = null;
    f.shocks++;
    if (f.shocks >= S5_FREDDY_SHOCKS) {
      /* He has had enough of it and sends Bon Bon up the vent instead.

         Two sounds, deliberately, where elsewhere in this game a named cue
         REPLACES an anonymous one. They are not saying the same thing: the
         sting is the alarm — something just changed, act now — and the line is
         Freddy telling you what. Layering a synth hit under a file for a big
         moment is house style; Game 3 does exactly this when the Puppet takes
         the screen.

         It also covers a real weakness in the file. See S5_BONBON_SFX: the line
         is 8dB quieter than this game's other voice cues and cannot be raised,
         so on its own it might not carry over the fan in the three seconds the
         player has. The sting is what guarantees the warning lands; the line is
         what gives it a face. */
      f.shocks = 0;
      g.bonbon.active = true;
      g.bonbon.t = S5_BONBON_SECS;
      Sound.burst(0.5, 1800, 0.40, 'highpass');
      Sound.play(S5_BONBON_SFX);
      g.fx = 0.6;
    }
  }

  // Funtime Foxy — all the way back to the start of the auditorium, which is
  // what makes the shock worth more on him than the seven-second stare.
  if (id === '4' && !g.foxy.out) {
    g.foxy.phase = 0; g.foxy.t = 0; g.foxy.stare = 0;
  }

  // Ballora — only in the one phase where she is off the stage and still in
  // the gallery. Once she has gone there is nothing on CAM 6 to shock.
  if (id === '6' && g.ballora.state === 'offstage') {
    g.ballora.state = 'stage'; g.ballora.t = 0;
  }

  // Bidybab — phases 1 and 2 only. At phase 3 she is past it and the vent door
  // is the whole answer.
  if (id === '5' && g.bidybab.phase > 0 && g.bidybab.phase < S5_BIDYBAB_PHASES) {
    g.bidybab.phase--; g.bidybab.t = 0;
  }

  // Electrobab — she has no other exit. Shocking her off the corner is the
  // only thing that stops the drain.
  if (g.electrobab.at === id) {
    g.electrobab.at = null; g.electrobab.t = 0;
    g.electrobab.settle = 0; g.electrobab.drain = false;
  }

  if (g.power <= 0) s5Blackout(g);
}

/* ------------------------------------------------------------- the cast */

/* ---- Funtime Freddy ----------------------------------------------------
   Four phases on the stage, then a jump to one of the two hall corners. The
   shock reaches him for the first half of that and nothing but a door reaches
   him for the second, which is the shape the whole season is built on. */
function s5Freddy(g, dt) {
  const f = g.freddy, secs = g.tune.step.freddy;

  if (f.at === 'corner') {
    const shut = f.side === 'left' ? g.doorL : g.doorR;
    if (shut) {
      f.at = 'cam3'; f.phase = 0; f.t = 0; f.side = null; f.cornerT = 0;
      s5Block(g);
      return false;
    }
    f.cornerT += dt;
    if (f.cornerT >= S5_FREDDY_CORNER) return s5Kill(g, 'freddy');
    return false;
  }

  if (!secs) return false;
  f.t += dt;
  if (f.t < secs) return false;
  f.t = 0;

  if (f.phase === 0) {
    // The first phase, and which of its two poses he takes. See the note on
    // S5_FREDDY_PHASES: this does NOT name the corner he will end up at.
    f.side = Math.random() < 0.5 ? 'left' : 'right';
    f.phase = 1;
    Sound.step();
    return false;
  }
  if (f.phase < S5_FREDDY_PHASES) { f.phase++; Sound.step(); return false; }

  f.at = 'corner';
  f.cornerT = 0;
  f.side = Math.random() < 0.5 ? 'left' : 'right';   // rolled fresh, as specified
  Sound.bang();
  g.fx = 0.4;
  return false;
}

// Bon Bon, and the three seconds he gives you. He is not on a camera and never
// was — the vent door is the entire interaction.
function s5BonBon(g, dt) {
  const b = g.bonbon;
  if (!b.active) return false;
  if (g.vent) { b.active = false; b.t = 0; s5Block(g); return false; }
  b.t -= dt;
  if (b.t <= 0) { b.active = false; return s5Kill(g, 'bonbon'); }
  return false;
}

/* ---- Funtime Foxy ------------------------------------------------------
   Watching him does two things at once and they are deliberately not the same
   thing: it STALLS him for as long as you look, and at seven seconds it walks
   him back a phase. So a glance is worth nothing, and the camera he is on is
   somewhere you have to actually commit to. */
function s5Foxy(g, dt) {
  const f = g.foxy, secs = g.tune.step.foxy;

  if (f.out) {
    if (g.doorR) {
      f.out = false; f.outT = 0; f.phase = 0; f.t = 0; f.stare = 0;
      s5Block(g);
      return false;
    }
    f.outT -= dt;
    if (f.outT <= 0) return s5Kill(g, 'foxy');
    return false;
  }

  if (!secs) return false;

  if (g.monitor && S5_CAMS[g.cam].id === '4') {
    f.stare += dt;
    if (f.stare >= S5_FOXY_STARE && f.phase > 0) {
      f.stare = 0; f.t = 0; f.phase--;
      Sound.step();
    }
    return false;                                  // looking also stalls him
  }

  f.stare = 0;                                     // look away and the stare restarts
  f.t += dt;
  if (f.t < secs) return false;
  f.t = 0;
  f.phase++;
  if (f.phase > S5_FOXY_PHASES) {
    f.out = true; f.outT = S5_FOXY_DOOR;
    Sound.bang();
    g.fx = 0.5;                                    // the wash is the only warning
  }
  return false;
}

/* ---- Ballora -----------------------------------------------------------
   The one character answered by ear. She goes dark for ten seconds and then
   arrives at a door, and the ONLY thing that says which door is whether her
   music is playing — music means she came round to the left, silence means she
   is at the right. Both are half the time, so there is nothing to learn except
   to listen. */
/* Her waltz, and it replaces a six-note synth arpeggio that stood in for it.

   It runs 122 seconds against a window that is at most sixteen, which is the
   point of handing it a long file: the loop never comes round, so two visits in
   the same night do not sound like the same recording twice.

   Ducked to 0.5 rather than played flat, and the number is measured. Raw it is
   -17.8 dBFS RMS, within a couple of dB of Game 4's ambience beds, and those had
   to come down to about -30 to stop them burying the cue on top of them. This is
   not a bed — it IS the cue, and the only one Ballora gives — so it does not go
   nearly that far: 0.5 puts it near -23.8 dBFS, which leaves it well clear of
   the screams at -6 to -8 and still obviously louder than an ambience.
   Re-measure with _dns5levels.py if the file is ever re-cut. */
const S5_BALLORA_SFX = 'audio/s5-ballora-music.ogg';
Sound.load(S5_BALLORA_SFX);
Sound.level(S5_BALLORA_SFX, 0.5);

function s5Ballora(g, dt) {
  const b = g.ballora, secs = g.tune.step.ballora;
  /* Her waltz, driven off state every frame rather than started and stopped by
     hand. It is on for exactly as long as she is on her way to the LEFT door and
     standing at it — 'gone' plus 'door' — and idempotent, so this costs nothing
     and no path can leave it playing after she has been answered.
     Sitting above the early return matters: with her level at 0 she is not
     simulated at all, and a music loop still running from the hour before would
     otherwise never be switched off. */
  Sound.fileLoop(S5_BALLORA_SFX,
                 b.music && (b.state === 'gone' || b.state === 'door'));
  if (!secs && b.state === 'stage') return false;

  if (b.state === 'stage') {
    b.t += dt;
    if (b.t >= secs) { b.t = 0; b.state = 'offstage'; Sound.step(); }
    return false;
  }

  if (b.state === 'offstage') {
    // The one window the shock reaches her in. Miss it and she is simply gone.
    b.t += dt;
    if (b.t >= (secs || S5_BALLORA_GONE)) {
      b.t = 0; b.state = 'gone';
      b.music = Math.random() < S5_BALLORA_MUSIC;
    }
    return false;
  }

  if (b.state === 'gone') {
    b.t += dt;
    if (b.t >= S5_BALLORA_GONE) {
      b.state = 'door'; b.doorT = 0;
      b.side = b.music ? 'left' : 'right';
    }
    return false;
  }

  const shut = b.side === 'left' ? g.doorL : g.doorR;
  if (shut) {
    b.state = 'stage'; b.t = 0; b.side = null; b.music = false;
    s5Block(g);
    return false;
  }
  b.doorT += dt;
  if (b.doorT >= S5_BALLORA_DOOR) return s5Kill(g, 'ballora');
  return false;
}

/* ---- Circus Baby -------------------------------------------------------
   She is never on a camera and there is nothing to watch for. The sign over
   the Prize Counter names an hour, and when the clock reaches it there are
   five seconds to buy the plushie — which means being ON CAM 7 when the hour
   turns, not arriving after it. The sign is the only warning and it is up all
   night. */
function s5Baby(g, dt) {
  const b = g.baby;
  if (!g.tune.baby || !b.armed) return false;
  b.t += dt;
  if (b.t >= S5_BABY_WINDOW) { b.armed = false; return s5Kill(g, 'baby'); }
  return false;
}

// The button under the sign. It only counts inside the five seconds — buying
// ahead of the hour does nothing, or the sign would be a thing you answer once
// at 12 AM and forget.
function s5Buy(g) {
  const b = g.baby;
  if (!g.monitor || S5_CAMS[g.cam].id !== '7') return;
  if (!b.armed) { Sound.blip(); return; }
  b.armed = false; b.bought = true; b.t = 0;
  Sound.chime();
}

/* ---- Bidybab -----------------------------------------------------------
   Three phases up the vent and then she is in. The shock reaches her for the
   first two and not the third, so the vent door is what the third one is for
   — and the vent door is also a usage bar, which is what stops it being left
   shut all night. */
function s5Bidybab(g, dt) {
  const b = g.bidybab, secs = g.tune.step.bidybab;
  if (!secs) return false;
  b.t += dt;
  if (b.t < secs) return false;
  b.t = 0;

  if (b.phase < S5_BIDYBAB_PHASES) {
    b.phase++;
    Sound.step();
    if (b.phase === S5_BIDYBAB_PHASES) g.fx = 0.35;   // she is past the shock now
    return false;
  }
  if (g.vent) { b.phase = 0; s5Block(g); return false; }
  return s5Kill(g, 'bidybab');
}

/* ---- Electrobab --------------------------------------------------------
   She does not kill and she does not leave. Three seconds after she settles on
   a corner she starts pulling power, and she goes on pulling it until she is
   shocked — so she is the one character who turns "I will deal with that in a
   minute" into a number on the meter. */
function s5Electrobab(g, dt) {
  const e = g.electrobab, secs = g.tune.step.electrobab;
  if (!secs) return false;

  if (!e.at) {
    e.t += dt;
    if (e.t < secs) return false;
    e.t = 0;
    e.at = Math.random() < 0.5 ? '1B' : '2B';
    e.settle = 0; e.drain = false;
    Sound.whisper();
    return false;
  }

  e.settle += dt;
  if (!e.drain && e.settle >= S5_ELECTROBAB_SETTLE) {
    e.drain = true;
    Sound.burst(0.35, 1200, 0.22, 'highpass');
  }
  return false;
}

/* ---- Bonnet ------------------------------------------------------------
   In the office, crossing, and she does not care whether you are looking. That
   is the whole of her: she is the reason the cameras are not a hiding place,
   and the only thing that stops her is her nose — which is only clickable with
   the monitor down, because the office is the one view she is in. */
function s5Bonnet(g, dt) {
  const b = g.bonnet, secs = g.tune.step.bonnet;

  /* Knocked over. This is FIRST, and above the level check, on purpose: she has
     already been answered, so she must finish going down and clear off even if
     the hour turned and her level dropped to 0 underneath her. Gated the other
     way round she would freeze mid-fall and stay on the desk all night. */
  if (b.fallT > 0) {
    b.fallT -= dt;
    if (b.fallT <= 0) { b.fallT = 0; b.active = false; b.nextT = rnd(20, 50); }
    return false;
  }

  if (!secs) return false;

  if (!b.active) {
    b.nextT -= dt;
    if (b.nextT > 0) return false;
    b.active = true;
    b.x = 0;
    b.t = 0;
    // The laugh, and it is the whole reason she is answerable at all: she keeps
    // crossing while the monitor is up, so if her arrival were silent a player
    // in the cameras would simply lose without ever having been told.
    Sound.play(S5_BONNET_LAUGH);
    return false;
  }

  b.t += dt;                              // her own clock, so she starts on frame 0
  b.x += dt / S5_BONNET_CROSS;
  if (b.x >= 1) { b.active = false; return s5Kill(g, 'bonnet'); }
  return false;
}

/* Which frame of the run she is on. One function, read by both the renderer and
   the click test, so the picture and the hit box can never be a frame apart —
   which would mean clicking exactly where her nose looks and missing. */
const s5BonnetFrame = g =>
  Math.floor(g.bonnet.t * S5_BONNET_RUN.fps) % S5_BONNET_RUN.frames;

/* The rect she occupies on screen, or null. She travels from fully off one edge
   to fully off the other, so x runs the sprite's own width past each side.

   She always runs left to right, which is the direction the art was animated in.
   She used to pick a side at random, and that only worked while she was a drawn
   silhouette: mirroring a character who is facing the camera flips her bow and
   her buttons to the wrong side, and not mirroring her would have her crossing
   backwards. */
function s5BonnetRect(g) {
  const b = g.bonnet;
  if (!b.active) return null;
  const h = S5_BONNET_H;
  const w = h * (S5_BONNET_RUN.cw / S5_BONNET_RUN.ch);
  return { x: -w + b.x * (W + w * 2), y: S5_BONNET_Y - h, w, h };
}

function s5BonnetNose(g) {
  const b = g.bonnet;
  // Nothing to click once she is going down — she has already been answered,
  // and a second hit would only re-arm the fall she is in the middle of.
  if (b.fallT > 0) return null;
  const r = s5BonnetRect(g);
  if (!r) return null;
  const n = S5_BONNET_NOSE_AT[s5BonnetFrame(g)];
  const rad = S5_BONNET_NOSE_R * r.w;
  return { x: r.x + n[0] * r.w - rad, y: r.y + n[1] * r.h - rad,
           w: rad * 2, h: rad * 2 };
}

/* ---- Lolbit ------------------------------------------------------------
   Every ten seconds, over the top of whatever you were doing, and the only way
   out is to type her name. She takes the middle of the screen and nothing
   else — the desk still answers, so she costs you sight rather than control.
   Her face carries the three letters, which is the whole hint: no caption
   tells the player to type anything. */
function s5Lolbit(g, dt) {
  const l = g.lolbit;
  if (!g.tune.lolbit) return false;

  // Driven off l.up every frame rather than started and stopped by hand. It is
  // idempotent, so this costs nothing, and it means the loop can never be left
  // running by a path that clears her without thinking about the sound.
  Sound.fileLoop(S5_LOLBIT_SFX, l.up);

  if (l.up) { l.t += dt; return false; }

  l.nextT -= dt;
  if (l.nextT <= 0) { l.up = true; l.t = 0; l.buf = ''; }
  return false;
}

function s5LolbitGone(g) {
  const l = g.lolbit;
  l.up = false; l.t = 0; l.buf = '';
  l.nextT = S5_LOLBIT_EVERY;
  // Cut here as well as in the updater. s5Lolbit returns early on the Ennard
  // night and whenever her level is 0, so leaving the loop to the next frame
  // would strand it playing on any path that clears her outside those.
  Sound.fileStop(S5_LOLBIT_SFX);
  Sound.blip();
}

/* ---- Ennard (Night 5) --------------------------------------------------
   Alone, and fast. He turns up on one of the five cameras that are a step from
   the office, walks the two halls in to their corners, and then gives you two
   seconds. Doors and the shock both stop him; nothing else in the building is
   running that night, so both are affordable — which is the only mercy in it. */
function s5Ennard(g, dt) {
  const e = g.ennard, secs = g.tune.step.ennard;
  if (!secs) return false;

  if (!e.at) {
    e.t += dt;
    if (e.t < secs) return false;
    e.t = 0;
    e.at = S5_ENNARD_ROOMS[(Math.random() * S5_ENNARD_ROOMS.length) | 0];
    e.doorT = 0;
    Sound.step();
    return false;
  }

  // The two halls are one more step rather than a doorway: he closes to the
  // matching corner and the two seconds start there.
  if (e.at === '1A' || e.at === '2A') {
    e.t += dt;
    if (e.t >= secs) {
      e.t = 0;
      e.at = e.at === '1A' ? '1B' : '2B';
      e.doorT = 0;
      Sound.step();
    }
    return false;
  }

  const door = e.at === '1B' ? 'doorL' : e.at === '2B' ? 'doorR' : 'vent';
  if (g[door]) {
    e.at = null; e.t = 0; e.doorT = 0;
    s5Block(g);
    return false;
  }
  e.doorT += dt;
  if (e.doorT >= S5_ENNARD_DOOR) return s5Kill(g, 'ennard');
  return false;
}

/* ---- Yenndo ------------------------------------------------------------
   Not a walker and not on a dial in the usual sense — he is what sitting still
   costs. Ten unbroken seconds on ONE feed puts him in the office behind you;
   changing feed sends him away and resets the clock, and dropping the monitor
   while he is there is one second from a death.

   The answer and the mistake are the same action, which is the point: the way
   out of Yenndo is to keep moving around the building, which is what you
   should have been doing instead of parking on a camera. */
function s5Yenndo(g, dt) {
  const y = g.yenndo;
  if (!g.tune.yenndo) return false;

  if (!y.up) {
    if (g.monitor) {
      y.watch += dt;
      if (y.watch >= S5_YENNDO_WATCH) { y.up = true; y.grace = 0; Sound.whisper(); }
    } else {
      y.watch = 0;
    }
    return false;
  }

  if (g.monitor) { y.grace = 0; return false; }
  y.grace += dt;
  if (y.grace >= S5_YENNDO_GRACE) { y.up = false; return s5Kill(g, 'yenndo'); }
  return false;
}

/* ---------------------------------------------------------------- update */

function s5Update(dt) {
  const g = G;
  if (g.shake > 0)    g.shake    = Math.max(0, g.shake - dt * 2.4);
  if (g.fx > 0)       g.fx       = Math.max(0, g.fx - dt * 2.2);
  if (g.shockT > 0)   g.shockT   = Math.max(0, g.shockT - dt);
  if (g.camSwapT > 0) g.camSwapT -= dt;

  /* The three shutters roll toward their target frame and STOP there. Driving
     the strip by hand is what stops the source animation cycling open and shut
     forever — the whole reason it was cut down to its closing half.

     Above the `ending` guard on purpose, exactly as Game 1 does it: a door that
     was rolling when the night ended should finish rolling under the jumpscare
     rather than snapping to a frame. */
  for (const s of ['L', 'R', 'V']) {
    const k = s === 'V' ? 'ventA' : 'door' + s + 'A';
    const shut = s === 'L' ? g.doorL : s === 'R' ? g.doorR : g.vent;
    const want = shut ? S5_DOOR_FRAMES - 1 : 0;
    if (g[k] !== want) {
      const step = S5_DOOR_FPS * dt;
      g[k] = want > g[k] ? Math.min(want, g[k] + step) : Math.max(want, g[k] - step);
    }
  }

  if (g.ending) { updateEnding(dt); return; }

  /* ---- clock ----
     Advanced BEFORE the blackout branch and exactly once, so that 6 AM can
     still land on a player sitting in the dark — which is the only thing that
     saves them once the power has gone. */
  g.clock += dt;
  const h = Math.floor(g.clock / S5_HOUR_SECS);
  if (h !== g.hour) {
    g.hour = h;
    if (h >= 6) { winNight(); return; }
    g.tune = s5Tune(g.night, h);
    Sound.tone(180, 0.5, 'triangle', 0.10);
    // Baby's hour, and the five seconds it opens. Armed here rather than
    // polled, so it fires once on the turn and cannot be re-armed by anything.
    if (g.tune.baby && !g.baby.bought && h === g.baby.hour) {
      g.baby.armed = true; g.baby.t = 0;
      Sound.whisper();
    }
    // The Minireenas own exactly one hour and are gone with it.
    g.minireenas.up = !!g.tune.minireenas && h === g.minireenas.hour;
  }

  /* ---- power ---- */
  if (!g.blackout) {
    const rate = S5_DRAIN_PER_BAR + g.night * S5_DRAIN_NIGHT;
    g.power -= rate * s5Bars(g) * dt;
    if (g.electrobab.drain) g.power -= S5_ELECTROBAB_DRAIN * dt;
    if (g.power <= 0) { g.power = 0; s5Blackout(g); }
  }

  if (g.blackout) {
    g.blackT += dt;
    if (g.blackT >= g.blackKill) s5Kill(g, 'powerout');
    return;
  }

  // Lolbit and Yenndo sit outside the Night 5 split on purpose... except that
  // Ennard is specified as being ALONE, so they do not. Both are gated by the
  // levels table, and Night 5's table names nobody but him — so this is one
  // rule expressed once rather than a special case per character.
  if (g.tune.ennard) { s5Ennard(g, dt); return; }

  if (s5Freddy(g, dt))     return;
  if (s5BonBon(g, dt))     return;
  if (s5Foxy(g, dt))       return;
  if (s5Ballora(g, dt))    return;
  if (s5Baby(g, dt))       return;
  if (s5Bidybab(g, dt))    return;
  if (s5Electrobab(g, dt)) return;
  if (s5Bonnet(g, dt))     return;
  if (s5Lolbit(g, dt))     return;
  if (s5Yenndo(g, dt))     return;
}

/* ------------------------------------------------------------------ draw */

function s5Render() {
  const g = G;
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  if (g.shake > 0) {
    const s = g.shake * 16;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }

  if (g.blackout)   s5DrawBlackout(g);
  else if (g.monitor) s5DrawMonitor(g);
  else                s5DrawOffice(g);

  ctx.restore();

  if (!g.blackout) s5DrawHUD(g);

  // The three things that go OVER whatever view you are in. Order matters:
  // the Minireenas are the room filling up, Lolbit is a face pressed against
  // the screen in front of all of it, and the shock flash is the tube itself.
  if (g.minireenas.up) s5DrawMinireenas(g);
  if (g.lolbit.up)     s5DrawLolbit(g);
  if (g.shockT > 0) {
    ctx.fillStyle = 'rgba(190,235,255,' + (g.shockT / S5_SHOCK_FLASH * 0.55) + ')';
    ctx.fillRect(0, 0, W, H);
  }
  if (g.fx > 0) {
    ctx.fillStyle = 'rgba(120,210,255,' + (g.fx * 0.30) + ')';
    ctx.fillRect(0, 0, W, H);
  }
  vign();
}

/* ---- the office ---- */

// One frame of a shutter, drawn at its room rect. `a` is the animation position
// in frames; it is rounded to land on a real frame rather than blending two.
function s5DrawShutter(g, key, a) {
  const d = S5_DOOR_SHEET[key];
  if (a <= 0 || !ready(d.img)) return;   // fully open — the plate already has it
  const f = Math.max(0, Math.min(S5_DOOR_FRAMES - 1, Math.round(a)));
  const r = d.room;
  ctx.drawImage(d.img, f * d.fw, 0, d.fw, d.fh,
                s5rx(r.x), s5ry(r.y), s5rx(r.w), s5ry(r.h));
}

function s5DrawOffice(g) {
  // The photographed room, if it has decoded. Same rule the cameras use: the
  // picture already IS the office, so none of the drawn room below runs. The
  // drawn version stays as the fallback for the frames before it decodes.
  const im = s5RoomPlate(g);
  const plate = ready(im);
  // Whether the photograph is the one WITH Yenndo in it. If it is, the drawn
  // silhouette further down stands down — he is already in the picture, and
  // painting the stand-in over his own plate would put two of him in the room.
  const yenndoShown = plate && im === S5_ROOM_YENNDO;
  if (plate) {
    ctx.drawImage(im, 0, 0, W, H);
  } else {
    ctx.fillStyle = S5_C.ink; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = S5_C.wall; ctx.fillRect(0, 96, W, 350);
    ctx.fillStyle = S5_C.dark; ctx.fillRect(0, 446, W, H - 446);
    // the floor running away from you
    ctx.strokeStyle = S5_FAINT; ctx.lineWidth = 2;
    for (let x = -220; x < W + 220; x += 96) {
      ctx.beginPath(); ctx.moveTo(x, 446); ctx.lineTo(x - 240, H); ctx.stroke();
    }
    ctx.fillStyle = '#03101a'; ctx.fillRect(0, 0, W, 96);          // ceiling
    s5DrawDoorway(g, 'left');
    s5DrawDoorway(g, 'right');
    s5DrawVent(g);
  }

  // The three shutters go over the plate either way — over the photograph when
  // it is up, and over the drawn doorways when it is not.
  if (plate) {
    s5DrawShutter(g, 'L', g.doorLA);
    s5DrawShutter(g, 'R', g.doorRA);
    s5DrawShutter(g, 'V', g.ventA);
    s5VentAlarm(g);
  }

  /* Whoever is actually standing in a doorway shows as a shape in it — and only
     while that door is OPEN. A shut door is drawn as a solid plate above, so a
     shape painted after it would sit on top of the shutter and read as somebody
     who had walked through it. The door being shut is the answer; the picture
     has to agree. */
  const open = side => side === 'left' ? !g.doorL : !g.doorR;
  // The doorway centres, taken from the sprite rects rather than guessed, so a
  // shape stands IN the doorway the photograph shows and not beside it.
  const doorX = side => side === 'left'
    ? s5rx(S5_DOOR_SHEET.L.room.x + S5_DOOR_SHEET.L.room.w / 2)
    : s5rx(S5_DOOR_SHEET.R.room.x + S5_DOOR_SHEET.R.room.w / 2);
  const fr = g.freddy;
  const footY = s5ry(S5_DOOR_SHEET.L.room.y + S5_DOOR_SHEET.L.room.h) - 14;
  if (fr.at === 'corner' && open(fr.side)) s5DrawShape(doorX(fr.side), footY, 0.62, S5_C.hot);
  if (g.foxy.out && open('right'))         s5DrawShape(doorX('right'), footY, 0.62, '#ff8ac0');
  if (g.ballora.state === 'door' && open(g.ballora.side))
    s5DrawShape(doorX(g.ballora.side), footY, 0.62, '#8ad8ff');
  if (g.ennard.at === '1B' && open('left'))  s5DrawShape(doorX('left'),  footY, 0.66, '#c9ff8a');
  if (g.ennard.at === '2B' && open('right')) s5DrawShape(doorX('right'), footY, 0.66, '#c9ff8a');

  // Yenndo does not stand in a doorway. He is simply in the room with you, off
  // to one side, and the only thing to be done about him is to go back to the
  // cameras — so the stand-in is drawn where it cannot be mistaken for a door
  // problem. It only runs when his own plate is NOT the one on screen, which
  // today means only in the frames before the art has decoded.
  if (g.yenndo.up && !yenndoShown) s5DrawShape(W / 2 + 300, 470, 0.92, '#d8c48a');

  if (g.bonnet.active) s5DrawBonnet(g);

  s5MonitorTab();
  grain(0.02);
}

function s5DrawDoorway(g, side) {
  const b = side === 'left' ? S5_OFF.doorL : S5_OFF.doorR;
  const shut = side === 'left' ? g.doorL : g.doorR;

  ctx.fillStyle = '#04020a';
  ctx.fillRect(b.x, b.y, b.w, b.h);
  if (shut) {
    // A shut door is unmistakable: the whole frame is plated over, and the
    // ribs read as a shutter rather than as a wall.
    ctx.fillStyle = '#2a1b45';
    ctx.fillRect(b.x + 6, b.y + 6, b.w - 12, b.h - 12);
    ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 3;
    for (let y = b.y + 22; y < b.y + b.h - 10; y += 26) {
      ctx.beginPath(); ctx.moveTo(b.x + 8, y); ctx.lineTo(b.x + b.w - 8, y); ctx.stroke();
    }
  }
  ctx.strokeStyle = shut ? S5_C.edge : S5_C.line;
  ctx.lineWidth = 5;
  ctx.strokeRect(b.x, b.y, b.w, b.h);
}

function s5DrawVent(g) {
  const b = S5_OFF.vent;
  ctx.fillStyle = g.vent ? '#123a4e' : '#04020a';
  ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = 3;
  for (let y = b.y + 16; y < b.y + b.h - 8; y += 20) {
    ctx.beginPath(); ctx.moveTo(b.x + 8, y); ctx.lineTo(b.x + b.w - 8, y); ctx.stroke();
  }
  ctx.strokeStyle = g.vent ? S5_C.edge : S5_C.line;
  ctx.lineWidth = 5;
  ctx.strokeRect(b.x, b.y, b.w, b.h);
}

/* Bon Bon's three seconds, told by the hatch itself rather than by a line of
   text: the vent's own frame goes hot and pulses, and the sound arrived with
   him. Split out of the drawn vent above so it runs over the PHOTOGRAPH too —
   it is the only warning the player gets, and it must not be a thing that only
   works while the art has not decoded.

   It traces the vent opening in the plate rather than the hit box, which is
   wider: the alarm should ring on the hole, not on the target you press. */
function s5VentAlarm(g) {
  if (!g.bonbon.active || Math.sin(g.clock * 22) <= -0.2) return;
  const r = S5_DOOR_SHEET.V.room;
  ctx.save();
  ctx.shadowColor = S5_C.bad; ctx.shadowBlur = 26;
  ctx.strokeStyle = S5_C.bad; ctx.lineWidth = 6;
  ctx.strokeRect(s5rx(r.x) - 3, s5ry(r.y) - 3, s5rx(r.w) + 6, s5ry(r.h) + 6);
  ctx.restore();
}

function s5MonitorTab() {
  const b = S5_OFF.tab;
  ctx.fillStyle = 'rgba(4,14,22,.92)';
  rr(b.x, b.y, b.w, b.h, 6); ctx.fill();
  ctx.strokeStyle = S5_C.line; ctx.lineWidth = 3;
  rr(b.x, b.y, b.w, b.h, 6); ctx.stroke();
  ctx.fillStyle = S5_C.hot;
  ctx.font = 'bold 20px Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('▲  MONITOR  ▲', b.x + b.w / 2, b.y + 32);
  ctx.textAlign = 'left';
}

/* ---- the dark ---- */

function s5DrawBlackout(g) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  // The room with the power gone — its own render, not the lit plate dimmed.
  // The doors are open by now (s5Blackout drops them), so no shutters are drawn
  // over it: there is nothing left to shut and nothing left to shut it with.
  if (ready(S5_ROOM_DEAD)) ctx.drawImage(S5_ROOM_DEAD, 0, 0, W, H);

  /* Two eyes, in one of the two doorways, and not always there.
     They are placed on a DOORWAY rather than sweeping the middle of the room —
     the doors are standing open and that is the way in, so the one thing left to
     look at is the way in. Which doorway swaps on a slow clock, so the dark is
     not a fixed picture you can stop reading. */
  if (Math.sin(g.blackT * 2.3) > 0.25) {
    const d = Math.sin(g.blackT * 0.21) > 0 ? S5_DOOR_SHEET.L : S5_DOOR_SHEET.R;
    const cx = s5rx(d.room.x + d.room.w / 2);
    const cy = s5ry(d.room.y + d.room.h * 0.42);
    ctx.save();
    ctx.globalAlpha = 0.35 + 0.35 * Math.sin(g.blackT * 7);
    ctx.shadowColor = '#c9ff8a'; ctx.shadowBlur = 30;
    ctx.fillStyle = '#e8ffd0';
    ctx.beginPath(); ctx.arc(cx - 26, cy, 7, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + 26, cy, 7, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  grain(0.10);
}

/* ---- the cameras ---- */

/* One cell of a sprite grid, fitted into a rect the way drawFit fits a still —
   black behind it, scaled to fit whole, centred. Matching drawFit matters: the
   dancing stage and the two still gallery plates are all square sources landing
   in the same feed, so they have to come out at the same size in the same place
   or the camera would jump every time she steps off. */
function s5DrawSheet(sh, t, x, y, w, h) {
  const f = Math.floor(t * sh.fps) % sh.frames;
  const s = Math.min(w / sh.cell, h / sh.cell);
  const d = sh.cell * s;
  ctx.fillStyle = '#000'; ctx.fillRect(x, y, w, h);
  ctx.drawImage(sh.img, (f % sh.cols) * sh.cell, ((f / sh.cols) | 0) * sh.cell,
                sh.cell, sh.cell,
                x + (w - d) / 2, y + (h - d) / 2, d, d);
}

/* The photographed half of a feed. Returns false when this camera has no art
   for the state it is in, so the caller can fall through to the drawn room —
   which is also what happens for the few frames before an image has decoded.
   Kept as its own function so the animated case sits beside the still one
   rather than inside the middle of s5DrawMonitor. */
function s5DrawPlated(g, id) {
  // The Ballora Gallery with her still on the stage is the one feed that moves.
  if (id === '6' && s5PlateKey(g, '6') === 'stage' && ready(S5_CAM6_DANCE.img)) {
    s5DrawSheet(S5_CAM6_DANCE, g.clock, 0, 0, S5_FEED_W, H);
    return true;
  }
  const plate = s5CamPlate(g, id);
  if (!plate || !ready(plate)) return false;
  // Cameras whose art needs lifting say so in S5_PLATE_LIFT. The save/restore is
  // what keeps the filter off everything drawn after the picture — the grain, the
  // scan bar, the camera map — which at CAM 3's 4.5x would be blinding.
  const lift = S5_PLATE_LIFT[id];
  if (lift) { ctx.save(); ctx.filter = lift; }
  drawFit(plate, 0, 0, S5_FEED_W, H);
  if (lift) ctx.restore();
  return true;
}

function s5DrawMonitor(g) {
  const cam = S5_CAMS[g.cam];

  ctx.fillStyle = '#030a10'; ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.beginPath(); rr(0, 0, W, H, 10); ctx.clip();

  // A camera with real art draws its plate and stops; everything else falls
  // through to the drawn room. Fitted to S5_FEED_W rather than W so nothing in
  // the picture ends up under the camera map — see that constant.
  const plated = s5DrawPlated(g, cam.id);
  if (!plated) s5DrawFeed(g, cam.id);

  // A photograph brings its own grain, so the synthetic layer is dialled back
  // over one — at the drawn room's 0.15 the two stacked, which is what buried
  // Springtrap in Game 3 before it was split the same way.
  grain(g.camSwapT > 0 ? 0.55 : (plated ? 0.05 : 0.15));
  if (g.camSwapT > 0) {
    ctx.fillStyle = 'rgba(0,0,0,' + Math.min(0.75, g.camSwapT * 3) + ')';
    ctx.fillRect(0, 0, W, H);
  }
  // rolling scan bar
  const yb = ((g.clock * 130) % (H + 220)) - 110;
  const sg = ctx.createLinearGradient(0, yb - 50, 0, yb + 50);
  sg.addColorStop(0, 'rgba(200,240,255,0)');
  sg.addColorStop(0.5, 'rgba(200,240,255,.055)');
  sg.addColorStop(1, 'rgba(200,240,255,0)');
  ctx.fillStyle = sg; ctx.fillRect(0, yb - 50, W, 100);
  ctx.restore();

  ctx.strokeStyle = S5_C.line; ctx.lineWidth = 3;
  rr(0, 0, W, H, 10); ctx.stroke();

  // label, below the power readout that owns the top-left corner
  ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(18, 140, 360, 62);
  ctx.fillStyle = S5_C.hot;
  ctx.font = 'bold 34px Impact, sans-serif';
  ctx.fillText('CAM ' + cam.id, 32, 178);
  ctx.fillStyle = S5_C.text;
  ctx.font = '15px Consolas, monospace';
  ctx.fillText(cam.name.toUpperCase(), 152, 177);

  s5DrawMap(g);
  s5Panel(S5_SHOCK_BTN, g.shockT > 0, 'CONTROLLED SHOCK',
          '[ X ]  OR CLICK THE FEED  —  ' + S5_SHOCK_COST + '%');
  if (cam.id === '7') s5DrawCounter(g);
  s5MonitorTab();
}

function s5Panel(b, on, label, sub) {
  ctx.save();
  if (on) { ctx.shadowColor = 'rgba(126,232,255,.9)'; ctx.shadowBlur = 26; }
  ctx.fillStyle = on ? '#0f4258' : '#04121c';
  rr(b.x, b.y, b.w, b.h, 7); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = on ? S5_C.spark : S5_C.line; ctx.lineWidth = 3;
  rr(b.x, b.y, b.w, b.h, 7); ctx.stroke();
  ctx.fillStyle = on ? '#e6f8ff' : S5_C.text;
  ctx.font = 'bold 17px Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, b.x + b.w / 2, b.y + (sub ? b.h / 2 : b.h / 2 + 6));
  if (sub) {
    ctx.font = '10px Consolas, monospace';
    ctx.fillStyle = on ? '#a7d8ea' : S5_C.dim;
    ctx.fillText(sub, b.x + b.w / 2, b.y + b.h / 2 + 17);
  }
  ctx.textAlign = 'left';
}

function s5DrawMap(g) {
  ctx.fillStyle = 'rgba(3,12,20,.88)';
  rr(S5_MAP.x, S5_MAP.y, S5_MAP.w, S5_MAP.h, 8); ctx.fill();
  ctx.strokeStyle = S5_C.edge; ctx.lineWidth = 3;
  rr(S5_MAP.x, S5_MAP.y, S5_MAP.w, S5_MAP.h, 8); ctx.stroke();
  ctx.fillStyle = S5_C.dim; ctx.font = '12px Consolas, monospace';
  ctx.fillText('CAMERA MAP', S5_MAP.x + 14, S5_MAP.y + 22);

  S5_CAMS.forEach((c, i) => {
    const r = s5CamBtnRect(i);
    const on = i === g.cam;
    ctx.fillStyle = on ? '#0d4257' : '#061019';
    rr(r.x, r.y, r.w, r.h, 5); ctx.fill();
    ctx.strokeStyle = on ? S5_C.hot : S5_C.line;
    ctx.lineWidth = 2;
    rr(r.x, r.y, r.w, r.h, 5); ctx.stroke();
    ctx.fillStyle = on ? '#fff' : S5_C.dim;
    ctx.font = 'bold 17px Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(c.id, r.x + r.w / 2, r.y + 24);
    ctx.textAlign = 'left';
  });
}

/* The Prize Counter's sign and its button. The sign is diegetic — it is a
   thing hanging over a counter inside the building, not a caption — and it is
   the only place the hour is ever stated, which is why it is up all night
   rather than only when the hour comes. */
function s5DrawCounter(g) {
  const s = S5_SIGN, b = g.baby;
  ctx.fillStyle = 'rgba(4,14,22,.88)';
  rr(s.x, s.y, s.w, s.h, 8); ctx.fill();
  ctx.strokeStyle = b.armed ? S5_C.bad : S5_C.edge; ctx.lineWidth = 3;
  rr(s.x, s.y, s.w, s.h, 8); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = S5_C.dim; ctx.font = '12px Consolas, monospace';
  ctx.fillText('PLUSHIE OF THE NIGHT', s.x + s.w / 2, s.y + 26);
  ctx.fillStyle = b.armed ? S5_C.bad : S5_C.hot;
  ctx.font = 'bold 42px Impact, sans-serif';
  ctx.fillText(hourLabel(b.hour), s.x + s.w / 2, s.y + 68);
  ctx.textAlign = 'left';

  s5Panel(S5_BUY_BTN, b.armed, b.bought ? 'SOLD OUT' : 'BUY PLUSHIE', '[ B ]');
  if (b.armed) {
    // The five seconds, as a bar rather than a number: it is a till running
    // out, not a readout.
    const w = S5_BUY_BTN.w - 24;
    ctx.fillStyle = '#1a0610';
    ctx.fillRect(S5_BUY_BTN.x + 12, S5_BUY_BTN.y + S5_BUY_BTN.h - 12, w, 6);
    ctx.fillStyle = S5_C.bad;
    ctx.fillRect(S5_BUY_BTN.x + 12, S5_BUY_BTN.y + S5_BUY_BTN.h - 12,
                 w * Math.max(0, 1 - b.t / S5_BABY_WINDOW), 6);
  }
}

/* Nine drawn rooms. Each one paints its own shape of space and then whoever is
   standing in it — replacing any of these with a photograph is one entry in
   S5_CAM_PLATES and no change here. */
function s5DrawFeed(g, id) {
  const cx = W / 2, base = H;

  if (id === '1A' || id === '2A') {                 // the two halls
    feedBase('#0e2434', '#06040c');
    s5Corridor(cx, id === '1A' ? -1 : 1);
    if (g.ennard.at === id) s5DrawShape(cx, base - 60, 0.80, '#c9ff8a');

  } else if (id === '1B' || id === '2B') {          // the two corners
    feedBase('#0d2232', '#06040c');
    ctx.fillStyle = '#0b1c28';
    ctx.fillRect(120, 70, W - 240, H - 150);
    ctx.fillStyle = '#030a10';                      // the office door at the end
    ctx.fillRect(id === '1B' ? cx + 190 : cx - 390, 120, 200, 420);
    ctx.strokeStyle = S5_C.line; ctx.lineWidth = 7;
    ctx.strokeRect(id === '1B' ? cx + 190 : cx - 390, 120, 200, 420);
    const fr = g.freddy;
    const mine = id === '1B' ? 'left' : 'right';
    if (fr.at === 'corner' && fr.side === mine) s5DrawShape(cx - 120, base - 50, 0.95, S5_C.hot);
    if (g.electrobab.at === id) s5DrawElectrobab(g, cx + 60, base - 90);
    if (g.ennard.at === id) s5DrawShape(cx, base - 50, 0.95, '#c9ff8a');

  } else if (id === '3') {                          // Parts & Service
    feedBase('#12303f', '#07050e');
    ctx.fillStyle = '#17394a';                      // the stage
    ctx.fillRect(cx - 430, base - 190, 860, 56);
    ctx.fillStyle = '#0c1e2a';
    ctx.fillRect(cx - 430, base - 134, 860, 134);
    ctx.fillStyle = '#1e4e63';                      // the rail behind it
    for (let x = cx - 400; x < cx + 400; x += 60) ctx.fillRect(x, 90, 14, 240);
    const f = g.freddy;
    if (f.at === 'cam3') {
      // Phase 1 is a pose to one side; the middle phases walk him at the lens.
      const px = f.phase === 1 ? cx + (f.side === 'left' ? -230 : 230) : cx;
      const sc = f.phase === 0 ? 0.62 : 0.62 + (f.phase - 1) * 0.16;
      s5DrawShape(px, base - 150 + f.phase * 26, sc, S5_C.hot);
    }

  } else if (id === '4') {                          // Funtime Auditorium
    feedBase('#0d2130', '#030a10');
    ctx.fillStyle = S5_FAINT;
    for (let i = 0; i < 5; i++) {
      const r = 90 + i * 90;
      ctx.beginPath(); ctx.arc(cx, base - 40, r, Math.PI, Math.PI * 2); ctx.fill();
    }
    if (!g.foxy.out) {
      const f = g.foxy;
      s5DrawShape(cx, base - 200 + f.phase * 56, 0.50 + f.phase * 0.20, '#ff8ac0');
    }

  } else if (id === '5') {                          // the vent
    feedBase('#0a1b26', '#02090e');
    for (let k = 6; k >= 0; k--) {
      const t = k / 6, w = 220 + 660 * t, h = 150 + 380 * t;
      ctx.strokeStyle = 'rgba(150,225,255,' + (0.05 + 0.08 * (1 - t)) + ')';
      ctx.lineWidth = 3;
      ctx.strokeRect(cx - w / 2, H / 2 - h / 2, w, h);
    }
    const b = g.bidybab;
    if (b.phase > 0) s5DrawShape(cx, H / 2 + 60 + b.phase * 40, 0.28 + b.phase * 0.22, '#ffd08a');
    if (g.ennard.at === '5') s5DrawShape(cx, H / 2 + 170, 0.85, '#c9ff8a');

  } else if (id === '6') {                          // Ballora Gallery
    feedBase('#0a2130', '#020a10');
    ctx.fillStyle = '#123245';                      // the raised floor
    ctx.fillRect(cx - 400, base - 170, 800, 48);
    ctx.strokeStyle = 'rgba(138,216,255,.08)'; ctx.lineWidth = 2;
    for (let i = 1; i <= 4; i++) {
      ctx.beginPath();
      ctx.ellipse(cx, base - 146, 120 * i, 34 * i, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
    }
    const b = g.ballora;
    if (b.state === 'stage')    s5DrawShape(cx, base - 130, 0.72, '#8ad8ff');
    if (b.state === 'offstage') s5DrawShape(cx - 190, base - 70, 0.86, '#8ad8ff');

  } else {                                          // CAM 7, Prize Counter
    feedBase('#0e2536', '#05030c');
    ctx.fillStyle = '#153a4c';                      // the counter itself
    ctx.fillRect(cx - 360, base - 210, 720, 210);
    ctx.strokeStyle = S5_C.line; ctx.lineWidth = 4;
    ctx.strokeRect(cx - 360, base - 210, 720, 210);
    ctx.fillStyle = '#0b1f2c';                      // the shelf of prizes
    for (let r = 0; r < 3; r++)
      for (let c = 0; c < 7; c++)
        ctx.fillRect(cx - 330 + c * 96, 110 + r * 84, 74, 62);
    // Baby is never drawn. She is not on this camera and she is not on any
    // other — the sign is the whole of her, which is the point of her.
  }
}

function s5Corridor(cx, dir) {
  const base = H;
  ctx.fillStyle = '#16374a';
  ctx.beginPath();
  ctx.moveTo(0, base); ctx.lineTo(W, base);
  ctx.lineTo(cx + 160, 300); ctx.lineTo(cx - 160, 300);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#0d2130'; ctx.fillRect(cx - 160, 110, 320, 200);
  ctx.fillStyle = '#030a10'; ctx.fillRect(cx - 74, 146, 148, 164);
  ctx.strokeStyle = S5_FAINT; ctx.lineWidth = 3;
  for (let i = 1; i <= 5; i++) {
    const t = i / 6;
    const y = 300 + (base - 300) * t;
    const half = 160 + (W / 2 - 160) * t;
    ctx.beginPath(); ctx.moveTo(cx - half, y); ctx.lineTo(cx + half, y); ctx.stroke();
  }
  for (let i = 0; i < 3; i++) {                     // ceiling strips
    const w = 130 - i * 28;
    ctx.fillStyle = 'rgba(170,230,255,' + (0.09 - i * 0.02) + ')';
    ctx.fillRect(cx - w / 2 + dir * i * 10, 70 + i * 30, w, 9);
  }
}

/* ---- the cast, drawn ---- */

// One silhouette for all of them, tinted by who it is. Which one it is has
// never been the question in this game — where it is, and whether the answer
// is a door or the shock, is.
function s5DrawShape(x, footY, scale, tint) {
  ctx.save();
  ctx.translate(x, footY); ctx.scale(scale, scale);

  ctx.fillStyle = '#08202c';
  ctx.beginPath();
  ctx.moveTo(-84, 0); ctx.lineTo(-66, -216); ctx.lineTo(66, -216); ctx.lineTo(84, 0);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = S5_RIM; ctx.lineWidth = 3; ctx.stroke();

  ctx.beginPath(); ctx.ellipse(-96, -140, 19, 88, 0.11, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse( 96, -140, 19, 88, -0.11, 0, Math.PI * 2); ctx.fill();

  ctx.beginPath(); ctx.arc(0, -280, 74, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = S5_RIM; ctx.lineWidth = 3; ctx.stroke();

  ctx.fillStyle = '#051620';                                   // the faceplate seam
  ctx.beginPath(); ctx.ellipse(0, -246, 46, 28, 0, 0, Math.PI * 2); ctx.fill();

  ctx.save();
  ctx.shadowColor = tint; ctx.shadowBlur = 24;
  ctx.fillStyle = tint;
  ctx.beginPath(); ctx.arc(-27, -294, 9, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc( 27, -294, 9, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  ctx.restore();
}

// Electrobab is small and she sparks, which is the only thing that says she is
// draining rather than merely present.
function s5DrawElectrobab(g, x, footY) {
  s5DrawShape(x, footY, 0.42, '#7ee8ff');
  if (!g.electrobab.drain) return;
  ctx.save();
  ctx.strokeStyle = S5_C.spark; ctx.lineWidth = 2;
  ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(g.clock * 14));
  for (let i = 0; i < 5; i++) {
    const a = Math.random() * Math.PI * 2, r = 40 + Math.random() * 60;
    ctx.beginPath();
    ctx.moveTo(x, footY - 90);
    ctx.lineTo(x + Math.cos(a) * r, footY - 90 + Math.sin(a) * r);
    ctx.stroke();
  }
  ctx.restore();
}

/* Bonnet, crossing the office. Her nose is drawn as the one bright thing on
   her, which is the entire hint that it is the thing to click — no caption
   says so. */
/* One cell of a sprite sheet with RECTANGULAR cells, composited with its alpha
   intact and nothing painted behind it.

   Deliberately not s5DrawSheet: that one fills black first, because a camera
   plate has to cover the whole feed. A sprite standing in the office must not —
   it would paint a box over the room it is standing in. Two similar-looking
   helpers with opposite backgrounds is worth it over one with a flag. */
function s5DrawSprite(sh, f, x, y, w, h) {
  const i = Math.max(0, Math.min(sh.frames - 1, f));
  ctx.drawImage(sh.img, (i % sh.cols) * sh.cw, ((i / sh.cols) | 0) * sh.ch,
                sh.cw, sh.ch, x, y, w, h);
}

function s5DrawBonnet(g) {
  const b = g.bonnet;
  const r = s5BonnetRect(g);
  if (!r) return;

  const falling = b.fallT > 0;
  const sh = falling ? S5_BONNET_FALL : S5_BONNET_RUN;
  // The run loops; the fall runs once and then HOLDS its last frame for what is
  // left of S5_BONNET_FALL_SECS, so she is visibly down rather than gone in a
  // blink. s5DrawSprite clamps, so the hold needs no arithmetic of its own.
  const f = falling
    ? Math.floor((S5_BONNET_FALL_SECS - b.fallT) * sh.fps)
    : s5BonnetFrame(g);

  if (ready(sh.img)) { s5DrawSprite(sh, f, r.x, r.y, r.w, r.h); return; }

  // Art not decoded yet: the drawn stand-in, at the same rect so the nose still
  // lines up with the hit box.
  ctx.save();
  ctx.translate(r.x + r.w / 2, r.y + r.h);
  ctx.scale(r.h / 300, r.h / 300);

  ctx.fillStyle = '#2a1030';
  ctx.beginPath();
  ctx.moveTo(-48, 0); ctx.lineTo(-36, -126); ctx.lineTo(36, -126); ctx.lineTo(48, 0);
  ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.arc(0, -170, 48, 0, Math.PI * 2); ctx.fill();
  // the ears
  ctx.save(); ctx.translate(-24, -232); ctx.rotate(-0.16);
  ctx.beginPath(); ctx.ellipse(0, 0, 14, 54, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  ctx.save(); ctx.translate(24, -236); ctx.rotate(0.13);
  ctx.beginPath(); ctx.ellipse(0, 0, 14, 54, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();

  ctx.fillStyle = '#ff5aa8';                                   // eyes
  ctx.beginPath(); ctx.arc(-18, -180, 7, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc( 18, -180, 7, 0, Math.PI * 2); ctx.fill();

  ctx.save();                                                  // the nose
  ctx.shadowColor = '#ff2fa0'; ctx.shadowBlur = 26;
  ctx.fillStyle = '#ff7ec2';
  ctx.beginPath(); ctx.arc(0, -144, 17, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  ctx.restore();
}

/* Lolbit takes the middle and nothing else. The three letters are ON her — she
   is telling you her name, which is the only instruction the player gets and
   is a thing in the world rather than a caption about it. */
function s5DrawLolbit(g) {
  const cx = W / 2, cy = H / 2;
  ctx.save();
  // The jitter is hers, not the feed's — it is what makes her read as something
  // pushed in front of the picture rather than part of it.
  ctx.translate(Math.sin(g.lolbit.t * 31) * 4, Math.cos(g.lolbit.t * 27) * 3);

  const im = S5_LOLBIT_IMG;
  if (ready(im)) {
    // Sized off the OPAQUE band (y26..y543 of 563), not off the file, so the
    // padding round her cannot decide how big she is. Plain drawImage: the art
    // has real alpha and the room has to stay visible around it.
    const s = S5_LOLBIT_H / 517;          // 517 = the opaque band, measured
    const dw = im.naturalWidth * s, dh = im.naturalHeight * s;
    ctx.drawImage(im, cx - dw / 2, cy - dh / 2, dw, dh);
  } else {
    // Until it decodes, the old drawn faceplate. Never a blank screen: she is
    // the one thing in this game that is supposed to be IN THE WAY, and an
    // invisible blocker is a night the player cannot explain losing.
    ctx.fillStyle = 'rgba(2,10,16,.94)';
    ctx.fillRect(cx - 300, cy - 220, 600, 440);
    ctx.strokeStyle = '#ff8a3c'; ctx.lineWidth = 5;
    ctx.strokeRect(cx - 300, cy - 220, 600, 440);
    ctx.fillStyle = '#f0e2ff';
    ctx.beginPath(); ctx.ellipse(cx, cy - 30, 170, 200, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1a0a24';
    ctx.beginPath(); ctx.ellipse(cx - 66, cy - 66, 30, 42, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + 66, cy - 66, 30, 42, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff8a3c';
    ctx.beginPath(); ctx.ellipse(cx, cy + 44, 74, 46, 0, 0, Math.PI * 2); ctx.fill();
  }

  /* The three letters stay, and they are the one thing on this card that is not
     the artwork. Nothing anywhere in Game 5 names Lolbit — there are no captions
     by design — so without them "type lol" is not a thing a player can discover,
     only a thing they can be told out of band. They sit ABOVE her rather than
     across her the way they did over the drawn faceplate, which the photograph
     has no room for. */
  ctx.fillStyle = Math.sin(g.lolbit.t * 18) > 0 ? '#ff8a3c' : '#7ee8ff';
  ctx.font = 'bold 52px Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('L O L', cx, cy - S5_LOLBIT_H / 2 - 14);
  ctx.textAlign = 'left';
  ctx.restore();
}

/* The Minireenas do not do anything. They stand in front of you for an hour
   and you work around them, which is the whole mechanic — so they are drawn
   dense enough to cost real sight and sparse enough to leave the doors and the
   monitor tab reachable. */
function s5DrawMinireenas(g) {
  if (ready(S5_MINIREENA)) {
    /* Covered rather than stretched. The plate is 16:9 against a 20:9 canvas, so
       stretching it to fill would widen them by a quarter and they would read as
       squashed rather than as crowding the lens; cover fills the width and loses
       a slice off the top and bottom instead, which on a mass of arms and skirts
       costs nothing. The faces sit in the middle band and survive it.

       OVERSCAN is what makes the drift below safe. Sliding an exactly-covering
       layer would walk a strip of bare office in at whichever edge it moved away
       from, so the plate is drawn a few per cent larger than it needs to be.

       And the drift itself: they own the screen for a full in-game hour, which
       is fifty real seconds, and a still bolted to the canvas for that long stops
       reading as something in the room and starts reading as a frozen frame. The
       drawn version this replaced swayed for exactly the same reason — this is
       the same idea applied to the whole layer rather than per doll. */
    const im = S5_MINIREENA;
    const s = Math.max(W / im.naturalWidth, H / im.naturalHeight) * S5_MINI_OVERSCAN;
    const dw = im.naturalWidth * s, dh = im.naturalHeight * s;
    ctx.save();
    ctx.translate(Math.sin(g.clock * 0.9) * 7, Math.cos(g.clock * 0.7) * 5);
    ctx.drawImage(im, (W - dw) / 2, (H - dh) / 2, dw, dh);
    ctx.restore();
    return;
  }

  // Not decoded yet: the drawn stand-in.
  ctx.save();
  ctx.globalAlpha = 0.82;
  for (let i = 0; i < 11; i++) {
    // Fixed positions off the index rather than random ones, so they do not
    // strobe every frame — they are standing there, not flickering.
    const x = 70 + (i * 137) % (W - 140);
    const y = H - 40 - ((i * 61) % 120);
    const s = 0.30 + ((i * 7) % 5) * 0.045;
    const sway = Math.sin(g.clock * 1.4 + i) * 5;
    ctx.save();
    ctx.translate(x + sway, y); ctx.scale(s, s);
    ctx.fillStyle = '#d8cfe8';
    ctx.beginPath();
    ctx.moveTo(-70, 0); ctx.lineTo(-30, -230); ctx.lineTo(30, -230); ctx.lineTo(70, 0);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -270, 44, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#12081c';
    ctx.beginPath(); ctx.arc(-16, -278, 8, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc( 16, -278, 8, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

/* ---- HUD ---- */

function s5DrawHUD(g) {
  // The 6 AM card is a DOM overlay and covers the canvas outright, so the HUD
  // stands down exactly as it does in the four earlier games.
  if (g.ending === 'win') return;

  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.fillRect(W - 240, 12, 224, 84);
  ctx.font = 'bold 46px Impact, sans-serif';
  ctx.fillStyle = S5_C.text;
  ctx.textAlign = 'right';
  ctx.fillText(hourLabel(Math.min(g.hour, 5)), W - 34, 68);
  ctx.font = '14px Consolas, monospace';
  ctx.fillStyle = S5_C.dim;
  ctx.fillText('NIGHT ' + g.night, W - 34, 92);
  ctx.textAlign = 'left';

  // power — Season 1's readout, because it is Season 1's economy
  const low = g.power < 20;
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.fillRect(20, 466, 290, 92);
  ctx.font = '15px Consolas, monospace';
  ctx.fillStyle = low && Math.sin(g.clock * 8) > 0 ? S5_C.bad : S5_C.text;
  ctx.fillText('POWER LEFT:', 34, 494);
  ctx.font = 'bold 38px Impact, sans-serif';
  ctx.fillStyle = low ? S5_C.bad : '#eafaff';
  ctx.fillText(Math.ceil(g.power) + '%', 176, 502);

  // usage — one bar per thing switched on, which IS the drain
  const use = s5Bars(g);
  ctx.font = '15px Consolas, monospace';
  ctx.fillStyle = S5_C.text;
  ctx.fillText('USAGE:', 34, 540);
  for (let i = 0; i < 4; i++) {
    const on = i < use;
    ctx.fillStyle = on ? (i >= 3 ? S5_C.bad : (i >= 2 ? '#ff8a24' : '#46e06a')) : '#122633';
    ctx.fillRect(110 + i * 24, 524, 18, 20);
  }
  // Electrobab's pull is the one drain that is not a bar, so it is marked
  // beside them rather than folded in and hidden.
  if (g.electrobab.drain && Math.sin(g.clock * 9) > 0) {
    ctx.fillStyle = S5_C.spark;
    ctx.fillRect(110 + 4 * 24, 524, 18, 20);
  }
}

/* ---------------------------------------------------------------- input */

function s5SetMonitor(g, on) {
  if (s5Frozen() || g.monitor === on) return;
  g.monitor = on;
  g.camSwapT = 0.28;
  // Yenndo's clock is per unbroken session on ONE feed, so raising the monitor
  // starts it from zero the same way switching cameras does.
  g.yenndo.watch = 0;
  if (on) { Sound.staticOn(); Sound.blip(); }
  else    { Sound.staticOff(); Sound.blip(); }
}

function s5SetCam(g, i) {
  if (s5Frozen() || !g.monitor) return;
  if (i < 0 || i >= S5_CAMS.length || i === g.cam) return;
  g.cam = i;
  g.camSwapT = 0.26;
  // Switching feeds is what sends Yenndo away, and it is also what resets the
  // ten seconds — the same action, because it is the same lesson.
  g.yenndo.up = false;
  g.yenndo.watch = 0;
  Sound.blip();
}

function s5Toggle(g, which) {
  if (s5Frozen() || g.monitor) return;       // the desk is not reachable from the tablet
  g[which] = !g[which];
  Sound.doorMove();
}

function s5MouseDown(p) {
  const g = G;
  if (s5Frozen()) return;

  if (g.monitor) {
    for (let i = 0; i < S5_CAMS.length; i++) {
      if (inRect(p, s5CamBtnRect(i))) { s5SetCam(g, i); return; }
    }
    if (S5_CAMS[g.cam].id === '7' && inRect(p, S5_BUY_BTN)) { s5Buy(g); return; }
    if (inRect(p, S5_SHOCK_BTN)) { s5Shock(g); return; }
    if (inRect(p, S5_OFF.tab))   { s5SetMonitor(g, false); return; }
    if (inRect(p, S5_MAP))       return;     // the panel itself swallows the click
    // Anywhere else on the feed IS the shock, exactly as specified — which is
    // also why a stray click costs 2%.
    s5Shock(g);
    return;
  }

  // Bonnet's nose is tested before the doors, so a click that lands on her
  // while she is crossing a doorway saves you rather than opening the door.
  const nose = s5BonnetNose(g);
  if (nose && inRect(p, nose)) {
    // She does not vanish on the click — she falls over, and s5Bonnet clears her
    // when the fall has finished playing. Setting `active` false here instead
    // would throw the animation away on the frame it was earned.
    g.bonnet.fallT = S5_BONNET_FALL_SECS;
    Sound.bang();
    return;
  }

  if (inRect(p, S5_OFF.doorL)) { s5Toggle(g, 'doorL'); return; }
  if (inRect(p, S5_OFF.doorR)) { s5Toggle(g, 'doorR'); return; }
  if (inRect(p, S5_OFF.vent))  { s5Toggle(g, 'vent');  return; }
  if (inRect(p, S5_OFF.tab))   { s5SetMonitor(g, true); return; }
}

function s5KeyDown(k, e) {
  const g = G;
  if (!g || g.ending) return;

  /* Lolbit reads every letter that goes past, and does NOT swallow them. She
     takes the screen, not the desk — 'l' and 'o' are bound to nothing else, so
     typing her name can never move a door by accident. */
  if (k.length === 1 && k >= 'a' && k <= 'z') {
    g.lolbit.buf = (g.lolbit.buf + k).slice(-3);
    if (g.lolbit.up && g.lolbit.buf === 'lol') { s5LolbitGone(g); return; }
  }

  if (g.blackout) return;                    // nothing on the desk answers now

  if (k === 'a' || k === 'arrowleft')  { s5Toggle(g, 'doorL'); e.preventDefault(); return; }
  if (k === 'd' || k === 'arrowright') { s5Toggle(g, 'doorR'); e.preventDefault(); return; }
  if (k === 'w' || k === 'arrowup')    { s5Toggle(g, 'vent');  e.preventDefault(); return; }
  if (k === ' ' || k === 's' || k === 'arrowdown') {
    s5SetMonitor(g, !g.monitor); e.preventDefault(); return;
  }
  if (k === 'x') { s5Shock(g); return; }
  if (k === 'b') { s5Buy(g);   return; }
  if (k >= '1' && k <= '9') { s5SetCam(g, parseInt(k, 10) - 1); return; }
}

GAMES.s5 = {
  scare:  S5_SCARE,
  init:   night => s5Fresh(night),
  update: dt => s5Update(dt),
  render: () => s5Render(),
  onDown: p => s5MouseDown(p),
  // Nothing in Game 5 is a held control — the doors and the vent are toggles
  // and the shock is a press — so there is no hold to release.
  onUp:   () => { holding = null; },
  onKey:  (k, e) => s5KeyDown(k, e),
  onKeyUp: () => {},
  // Nothing to hold here but the static. Ballora's waltz and Lolbit's card were
  // both synth once and stopped on their own because update() does not run while
  // paused; both are looping FILES now and still need nothing, for the opposite
  // reason — togglePause calls Sound.holdFiles(), so the shell freezes and
  // resumes them. Anything added here that makes a sound should be a file for
  // exactly that reason.
  onPause:  () => { Sound.staticOff(); },
  onResume: () => { if (G && G.monitor) Sound.staticOn(); }
};
