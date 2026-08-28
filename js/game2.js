"use strict";
/* ======================================================================
   GAME 2 — THE NEW OPENING
   No doors. A flashlight that runs down, a mask that only works on some of
   them, two vents, twelve cameras and a music box you have to keep winding.
   ====================================================================== */

const S2_HOUR_SECS = 45;                 // 6 AM after 4.5 minutes

// Somebody climbing into a duct. One recording for both vents on purpose — the
// office hears the same scrape either side, so the sound says "check the vents"
// and not which one.
const S2_VENT_SFX = 'audio/s2-ventwalk.ogg';
// Decoded up front like the other cues: it fires the instant somebody steps into
// a duct, and a first play that was still fetching would land after the move.
Sound.load(S2_VENT_SFX);

// Mangle's radio. It runs on a loop for exactly as long as she is showing at the
// right vent mouth, and it is the only one of the four vent visitors who announces
// herself — Toy Bonnie, Toy Chica and Balloon Boy sit there in silence. It stops
// the moment she is in the room with you, because by then it has told you all it
// can and the office plate is doing the talking.
const S2_MANGLE_SFX = 'audio/s2-mangle-garble.ogg';
Sound.load(S2_MANGLE_SFX);

// Balloon Boy is the only one who makes a noise of his own every time he takes a
// step. Three takes of it rather than one, picked at random, so a night of him
// crossing the building never turns into the same clip on a metronome.
const S2_BB_SFX = ['audio/s2-bb-echo1.ogg', 'audio/s2-bb-echo2.ogg', 'audio/s2-bb-echo3.ogg'];
const s2BBEcho = () => S2_BB_SFX[Math.floor(Math.random() * S2_BB_SFX.length)];
// Decoded up front. Each one is a cached <audio> that rewinds on reuse, so a
// cold first play would otherwise land a beat after the step that caused it.
S2_BB_SFX.forEach(f => Sound.load(f));

// What he plays once he is actually in the room, as opposed to taking a step: it
// loops for as long as he is sitting there, which is the rest of the night.
// A copy of Echo4b.ogg under its own filename on purpose. It is byte-identical to
// s2-bb-echo3.ogg, but Sound.fileLoop and Sound.play share ONE <audio> element
// per filename — pointing the office loop at the echo he also steps with would
// have the two of them rewinding and pausing each other.
const S2_BB_OFFICE_SFX = 'audio/s2-bb-office.ogg';
Sound.load(S2_BB_OFFICE_SFX);

// Camera order is the grid order on the monitor: 4 columns x 3 rows.
const S2_CAMS = [
  { id: '1',  name: 'Show Stage'      },
  { id: '1A', name: 'Party Room 1'    },
  { id: '1B', name: 'Left Vent'       },
  { id: '2',  name: 'Dining Area'     },
  { id: '2A', name: 'Party Room 2'    },
  { id: '2B', name: 'Right Vent'      },
  { id: '3',  name: 'Kids Cove'       },
  { id: '3A', name: 'Party Room 3'    },
  { id: '4',  name: 'Parts & Service' },
  { id: '4A', name: 'Party Room 4'    },
  { id: '5',  name: 'Main Hall'       },
  { id: '6',  name: 'Prize Counter'   }
];
const s2CamIndex = id => S2_CAMS.findIndex(c => c.id === id);

// Rooms that are NOT cameras: the hallway you light by hand, the two vent
// mouths that open into the office, and the office itself.
const HALL = 'HALL', HALL2 = 'HALL2', VL = 'VL', VR = 'VR', OFC = 'OFC';
// Toy Freddy owns HALL2; everyone else who reaches the hallway stops at HALL.
const s2InHall = room => room === HALL || room === HALL2;

// The office is one full photo per state, chosen by s2OfficeImage() below.
const S2_IMGS = {
  idle:       'images/s2-office.webp',
  hall:       'images/s2-office-hall.webp',
  ventL:      'images/s2-office-ventL.webp',
  ventR:      'images/s2-office-ventR.webp',

  hToyFreddy1: 'images/s2-hall-toyfreddy1.webp',   // far back
  hToyFreddy2: 'images/s2-hall-toyfreddy2.webp',   // close
  // PLACEHOLDER — currently a copy of the empty lit hallway. The real plate of
  // Toy Chica standing in the office hallway was overwritten and no copy of it
  // survives, so lighting the hall while she is in it shows an empty hall. She
  // is only informational there (she kills from the left vent, not the hall),
  // so this costs a warning rather than a life. Drop the real art back in.
  hToyChica:   'images/s2-hall-toychica.webp',
  hMangle:     'images/s2-hall-mangle.webp',
  hWBonnie:    'images/s2-hall-wbonnie.webp',
  hWFoxy:      'images/s2-hall-wfoxy.webp',
  hWFreddy:    'images/s2-hall-wfreddy.webp',
  hGolden:     'images/s2-hall-golden.webp',
  hMangleFoxy: 'images/s2-hall-mangle-wfoxy.webp',
  hBonnieFoxy: 'images/s2-hall-wbonnie-wfoxy.webp',

  vToyChica:  'images/s2-vent-toychica.webp',
  vToyBonnie: 'images/s2-vent-toybonnie.webp',
  vMangle:    'images/s2-vent-mangle.webp',
  vBB:        'images/s2-vent-bb.webp',

  oToyFreddy: 'images/s2-office-toyfreddy.webp',
  oMangle:    'images/s2-office-mangle.webp',
  oWBonnie:   'images/s2-office-wbonnie.webp',
  oWChica:    'images/s2-office-wchica.webp',
  oWFreddy:   'images/s2-office-wfreddy.webp',
  oGolden:    'images/s2-office-golden.webp',
  oBB:        'images/s2-office-bb.webp'
};
const S2IMG = preload(S2_IMGS);

// CAM 1 (Show Stage) — the first Season 2 camera with real art rather than
// silhouettes. Two plates per state because the cameras have a flashlight: what
// you see unlit is a banner and a string of bulbs, and the light is what tells
// you who is still standing there.
//
// The three toys are the only ones whose path touches CAM 1 (all three start on
// it), so these four states cover the room completely — provided they leave in
// order, which the S2_ROOM_SETS table below enforces for exactly this reason.
const S2_STAGE_IMGS = {
  all:          'images/s2-stage-all.webp',            // Freddy + Bonnie + Chica
  allLit:       'images/s2-stage-all-lit.webp',
  noBonnie:     'images/s2-stage-no-bonnie.webp',      // Freddy + Chica
  noBonnieLit:  'images/s2-stage-no-bonnie-lit.webp',
  freddy:       'images/s2-stage-freddy-only.webp',    // Freddy alone
  freddyLit:    'images/s2-stage-freddy-only-lit.webp',
  empty:        'images/s2-stage-empty.webp',          // banner and bulbs, nobody left
  // No lit plate exists for the empty stage yet, so the light finds nothing to
  // pick out and the unlit one stands for both. Drop a lit version in as
  // 'images/s2-stage-empty-lit.webp' and point this at it.
  emptyLit:     'images/s2-stage-empty.webp'
};
const S2STAGE = preload(S2_STAGE_IMGS);

// Who is still on the Show Stage, and therefore which plate.
function s2StageImage() {
  const g = G, on = n => s2Room(g, n) === '1';
  const f = on('toyFreddy'), b = on('toyBonnie'), c = on('toyChica');
  if (f && b && c) return g.camLight ? S2STAGE.allLit      : S2STAGE.all;
  if (f && (b || c)) return g.camLight ? S2STAGE.noBonnieLit : S2STAGE.noBonnie;
  if (f)             return g.camLight ? S2STAGE.freddyLit   : S2STAGE.freddy;
  return g.camLight ? S2STAGE.emptyLit : S2STAGE.empty;
}

// CAM 2 (Dining Area). Two things vary independently: whether Balloon Boy is
// still standing in it, and whether the camera light is on. Toy Freddy and
// Mangle are only revealed by the light — unlit, the room reads as ordinary.
const S2_CAM2_IMGS = {
  bb:       'images/s2-cam2-bb.webp',          // dark, Balloon Boy in place
  empty:    'images/s2-cam2-empty.webp',       // dark, he has gone
  litBB:    'images/s2-cam2-lit-bb.webp',
  lit:      'images/s2-cam2-lit.webp',
  freddyBB: 'images/s2-cam2-freddy-bb.webp',   // lit, Toy Freddy, BB still there
  freddy:   'images/s2-cam2-freddy.webp',      // lit, Toy Freddy, BB gone
  mangle:   'images/s2-cam2-mangle.webp'       // lit, Mangle — only exists WITH BB
};
const S2CAM2 = preload(S2_CAM2_IMGS);

function s2Cam2Image() {
  const g = G;
  const bb = s2Room(g, 'balloonBoy') === '2' && g.ai.balloonBoy.leaveT <= 0;
  if (!g.camLight) return bb ? S2CAM2.bb : S2CAM2.empty;
  // Mangle can only be in this room while Balloon Boy is (see s2Blocked), so
  // the single Mangle plate covers every case it can occur in.
  if (s2Room(g, 'mangle') === '2')    return S2CAM2.mangle;
  if (s2Room(g, 'toyFreddy') === '2') return bb ? S2CAM2.freddyBB : S2CAM2.freddy;
  return bb ? S2CAM2.litBB : S2CAM2.lit;
}

// CAM 5 (Main Hall). The hall has its own ceiling lamp over the near end, so
// unlit is not black — it shows the front of the room and swallows the back.
// That is why only Toy Chica has an unlit plate: she stands at the front, and
// everyone else who comes here stands in the doorway at the back, where the
// lamp does not reach. Unlit, they are genuinely not visible, so the plate for
// whoever IS visible at the front is the honest picture of the room.
// Named s2-cam5-*, matching the Dining Area's s2-cam2-*. NOT s2-hall-*: that
// prefix is already taken by the office hallway you light by hand, which is a
// different room seen from the desk.
const S2_HALL_IMGS = {
  empty:        'images/s2-cam5-empty.webp',
  emptyLit:     'images/s2-cam5-empty-lit.webp',
  chica:        'images/s2-cam5-toychica.webp',        // front left, visible unlit
  chicaLit:     'images/s2-cam5-toychica-lit.webp',
  mangleLit:    'images/s2-cam5-mangle-lit.webp',      // back — lit only
  wFreddyLit:   'images/s2-cam5-wfreddy-lit.webp',
  wBonnieLit:   'images/s2-cam5-wbonnie-lit.webp',
  mangleBonnieLit: 'images/s2-cam5-mangle-wbonnie-lit.webp',
  chicaMangleLit:  'images/s2-cam5-toychica-mangle-lit.webp'
};
const S2HALL = preload(S2_HALL_IMGS);

function s2HallImage() {
  const g = G, inHall = n => s2Room(g, n) === '5' && g.ai[n].leaveT <= 0;
  const c = inHall('toyChica'), m = inHall('mangle');
  const b = inHall('wBonnie'),  f = inHall('wFreddy');
  if (!g.camLight) return c ? S2HALL.chica : S2HALL.empty;   // the back is dark
  if (c && m) return S2HALL.chicaMangleLit;
  if (m && b) return S2HALL.mangleBonnieLit;
  if (c) return S2HALL.chicaLit;
  if (m) return S2HALL.mangleLit;
  if (b) return S2HALL.wBonnieLit;
  if (f) return S2HALL.wFreddyLit;
  return S2HALL.emptyLit;
}

// CAM 3 (Kids Cove). Mangle starts here, and the camera light is the only thing
// that tells you whether he is still hanging in it — unlit, the cove reads the
// same either way.
const S2_CAM3_IMGS = {
  dark:   'images/s2-cam3-dark.webp',     // no camera light
  mangle: 'images/s2-cam3-mangle.webp',   // lit, still in the cove
  empty:  'images/s2-cam3-empty.webp'     // lit, he has gone
};
const S2CAM3 = preload(S2_CAM3_IMGS);

function s2Cam3Image() {
  const g = G;
  if (!g.camLight) return S2CAM3.dark;
  return s2Room(g, 'mangle') === '3' && g.ai.mangle.leaveT <= 0
    ? S2CAM3.mangle : S2CAM3.empty;
}

// CAM 3A (Party Room 3). Same shape as Party Room 1: one dark plate for the
// whole room, then a lit plate per occupant. Nobody here reads unlit — they all
// stand at the front left, which the camera's own light is the only thing to
// reach — so the dark plate covers every case.
const S2_CAM3A_IMGS = {
  dark:        'images/s2-cam3a-dark.webp',
  emptyLit:    'images/s2-cam3a-empty-lit.webp',
  chicaLit:    'images/s2-cam3a-toychica-lit.webp',
  wBonnieLit:  'images/s2-cam3a-wbonnie-lit.webp'
};
const S2CAM3A = preload(S2_CAM3A_IMGS);

function s2Cam3aImage() {
  const g = G, here = n => s2Room(g, n) === '3A' && g.ai[n].leaveT <= 0;
  if (!g.camLight) return S2CAM3A.dark;
  // Balloon Boy walks through this room with no plate of his own, exactly as he
  // does in Party Room 1, so he falls through to whatever the room needs. The
  // S2_ROOM_SETS entry below leaves him out of the cast for the same reason.
  if (here('toyChica')) return S2CAM3A.chicaLit;
  if (here('wBonnie'))  return S2CAM3A.wBonnieLit;
  return S2CAM3A.emptyLit;
}

// CAM 4A (Party Room 4). Withered Chica is the one exception to the party-room
// rule that unlit means invisible: she stands right up against the lens, so she
// blocks out the banner and reads as a silhouette even with the light off, and
// she has her own dark plate for it. Toy Bonnie and Mangle stand back beside the
// table, where only the camera light reaches, so they are lit-only.
const S2_CAM4A_IMGS = {
  dark:         'images/s2-cam4a-dark.webp',
  emptyLit:     'images/s2-cam4a-empty-lit.webp',
  wChica:       'images/s2-cam4a-wchica.webp',
  wChicaLit:    'images/s2-cam4a-wchica-lit.webp',
  toyBonnieLit: 'images/s2-cam4a-toybonnie-lit.webp',
  mangleLit:    'images/s2-cam4a-mangle-lit.webp'
};
const S2CAM4A = preload(S2_CAM4A_IMGS);

function s2Cam4aImage() {
  const g = G, here = n => s2Room(g, n) === '4A' && g.ai[n].leaveT <= 0;
  const c = here('wChica');
  if (!g.camLight) return c ? S2CAM4A.wChica : S2CAM4A.dark;
  if (c)                  return S2CAM4A.wChicaLit;
  if (here('mangle'))     return S2CAM4A.mangleLit;
  if (here('toyBonnie'))  return S2CAM4A.toyBonnieLit;
  return S2CAM4A.emptyLit;
}

// CAM 4 (Parts & Service). The art is a SEQUENCE, not a set of independent
// slots: everyone, then Bonnie gone, then Chica gone too, then empty. That is
// why s2Blocked forces them out in that order — any other order has no plate.
const S2_CAM4_IMGS = {
  dark:        'images/s2-cam4-dark.webp',           // no camera light
  all:         'images/s2-cam4-all.webp',            // Bonnie + Chica + Freddy
  chicaFreddy: 'images/s2-cam4-chica-freddy.webp',   // Bonnie gone
  freddy:      'images/s2-cam4-freddy.webp',         // Bonnie + Chica gone
  foxy:        'images/s2-cam4-foxy.webp',           // Foxy back, deactivated, room otherwise clear
  empty:       'images/s2-cam4-empty.webp'
};
const S2CAM4 = preload(S2_CAM4_IMGS);

function s2Cam4Image() {
  const g = G;
  if (!g.camLight) return S2CAM4.dark;
  const at = n => s2Room(g, n) === '4' && g.ai[n].leaveT <= 0;
  const b = at('wBonnie'), c = at('wChica'), f = at('wFreddy');
  // Withered Foxy is never on camera while he is active. He only shows here
  // slumped in deactive mode after the strobe drove him back, and only once the
  // other three have cleared out — which is why he does not start turning up
  // until the later nights.
  if (!b && !c && !f && g.ai.wFoxy.downT > 0 && s2Room(g, 'wFoxy') === '4') return S2CAM4.foxy;
  if (b && c && f) return S2CAM4.all;
  if (c && f)      return S2CAM4.chicaFreddy;
  if (f)           return S2CAM4.freddy;
  return S2CAM4.empty;
}

// CAM 6 (Prize Counter) — the Puppet's box lives here, and so does the only
// control that winds it. p1..p5 are how far out of the box she has climbed; she
// never climbs back in, so this feed only ever moves one way.
//
// The five phase plates were rendered at three different fields of view — p2 at
// the full 25:12, p1 slightly narrower, and p3/p4/p5 at 4:3 — so the narrow ones
// had the plush shelf and the balloons grafted back onto their edges from p2 and
// were brightness-matched at the seam. See build_cam6.py; if a phase is ever
// re-rendered, put it through the same pass so the room does not jump between
// phases.
const S2_CAM6_IMGS = {
  dark: 'images/s2-cam6-dark.webp',      // no camera light — the same picture whatever she is doing
  lit:  'images/s2-cam6-lit.webp',       // lit, box shut: also what you see once she has GONE
  p1:   'images/s2-cam6-p1.webp',
  p2:   'images/s2-cam6-p2.webp',
  p3:   'images/s2-cam6-p3.webp',
  p4:   'images/s2-cam6-p4.webp',
  p5:   'images/s2-cam6-p5.webp'
};
const S2CAM6 = preload(S2_CAM6_IMGS);

// Which plate the Prize Counter shows. Unlit it is always the dark one: the
// phase art is all lit renders, and the music box meter on the HUD is what tells
// you where you stand regardless — the camera light only buys you the sight of
// her.
function s2Cam6Image() {
  const g = G, p = g.puppet;
  if (!g.camLight) return S2CAM6.dark;
  // Out of the box and on her way: the counter reads exactly as it did before
  // she ever started climbing, which is the cruel part — nothing on this feed
  // tells you she is coming.
  if (p.loose || p.phase < 1) return S2CAM6.lit;
  return S2CAM6['p' + Math.min(p.phase, S2_PUPPET_PHASES)];
}

// CAM 1A (Party Room 1). Withered Freddy stands right up against the lens here,
// so unlike the Main Hall he reads even unlit — he has his own dark plate. Toy
// Bonnie stands back by the wall and has none, so unlit he is simply not there.
// The source art is 4:3 and the feed is 25:12, so these are centre-cropped to
// the band that holds the table and the balloons.
const S2_CAM1A_IMGS = {
  empty:      'images/s2-cam1a-empty.webp',
  emptyLit:   'images/s2-cam1a-empty-lit.webp',
  bonnieLit:  'images/s2-cam1a-toybonnie-lit.webp',
  wFreddy:    'images/s2-cam1a-wfreddy.webp',
  wFreddyLit: 'images/s2-cam1a-wfreddy-lit.webp'
};
const S2CAM1A = preload(S2_CAM1A_IMGS);

function s2Cam1aImage() {
  const g = G, here = n => s2Room(g, n) === '1A' && g.ai[n].leaveT <= 0;
  const f = here('wFreddy'), b = here('toyBonnie');
  // Balloon Boy passes through this room too and has no art for it, so he falls
  // through to whatever the rest of the room needs.
  if (!g.camLight) return f ? S2CAM1A.wFreddy : S2CAM1A.empty;
  if (f) return S2CAM1A.wFreddyLit;
  if (b) return S2CAM1A.bonnieLit;
  return S2CAM1A.emptyLit;
}

// CAM 2A (Party Room 2). Four of them walk through here, and the art splits them
// the same way the Main Hall does: Toy Bonnie comes right up against the lens and
// reads even unlit, so he has a dark plate; Toy Chica and Withered Chica stand
// back at the standee wall where the camera light is the only thing that finds
// them, so unlit the room is honestly just empty.
//
// One at a time — there is no plate of any two of them in here together, which is
// what the S2_ROOM_SETS entry below enforces.
const S2_CAM2A_IMGS = {
  empty:      'images/s2-cam2a-empty.webp',
  emptyLit:   'images/s2-cam2a-empty-lit.webp',
  bonnie:     'images/s2-cam2a-toybonnie.webp',      // face in the lens, visible unlit
  bonnieLit:  'images/s2-cam2a-toybonnie-lit.webp',
  chicaLit:   'images/s2-cam2a-toychica-lit.webp',   // back at the wall — lit only
  wChicaLit:  'images/s2-cam2a-wchica-lit.webp'
};
const S2CAM2A = preload(S2_CAM2A_IMGS);

function s2Cam2aImage() {
  const g = G, here = n => s2Room(g, n) === '2A' && g.ai[n].leaveT <= 0;
  const b = here('toyBonnie'), c = here('toyChica'), wc = here('wChica');
  // Balloon Boy walks this room too and has no plate for it — same as Party Room
  // 1, he passes through and simply is not drawn.
  if (!g.camLight) return b ? S2CAM2A.bonnie : S2CAM2A.empty;
  if (b)  return S2CAM2A.bonnieLit;
  if (c)  return S2CAM2A.chicaLit;
  if (wc) return S2CAM2A.wChicaLit;
  return S2CAM2A.emptyLit;
}

// CAM 2B (Right Vent). A duct, not a room: unlit it is genuinely black past the
// first bend, so the camera light is the only thing that tells you whether
// anyone is crawling up it. That is the whole cost of checking this feed, and it
// is what Withered Chica trades on — she waits INSIDE the vent rather than at
// the mouth, so an unlit 2B is the same picture whether or not she is there.
//
// Deliberately NOT gated by S2_ROOM_SETS, unlike the party rooms. Withered
// Chica's path ENDS here and she will sit in the duct indefinitely if the player
// never raises the monitor, so a one-at-a-time rule would wall Toy Bonnie and
// Mangle out of the right vent for the rest of the night. They share the duct
// instead, and the plate shows whoever is most urgent.
const S2_CAM2B_IMGS = {
  dark:      'images/s2-cam2b-dark.webp',
  lit:       'images/s2-cam2b-lit.webp',
  wChica:    'images/s2-cam2b-wchica.webp',
  mangle:    'images/s2-cam2b-mangle.webp',
  toyBonnie: 'images/s2-cam2b-toybonnie.webp'
};
const S2CAM2B = preload(S2_CAM2B_IMGS);

function s2Cam2bImage() {
  const g = G, here = n => s2Room(g, n) === '2B' && g.ai[n].leaveT <= 0;
  if (!g.camLight) return S2CAM2B.dark;
  // Withered Chica first: this is where she stops, and she is the only one of
  // the three who can kill you from inside the duct.
  if (here('wChica'))    return S2CAM2B.wChica;
  if (here('mangle'))    return S2CAM2B.mangle;
  if (here('toyBonnie')) return S2CAM2B.toyBonnie;
  return S2CAM2B.lit;
}

// CAM 1B (Left Vent) — the mirror of 2B, and it works the same way. The duct is
// black past the first bend, so the camera light is the only thing that tells you
// whether anyone is crawling up it; unlit, the feed is the same picture whether
// it is empty or not.
//
// Ungated for the same reason 2B is: Withered Bonnie's path ENDS in this duct and
// he will sit in it indefinitely if the player never raises the monitor, so a
// one-at-a-time rule would wall Toy Chica and Balloon Boy out of the left vent
// for the rest of the night — and 1B is the only way either of them reaches it.
// They share the duct, and the plate shows whoever is most urgent.
const S2_CAM1B_IMGS = {
  dark:      'images/s2-cam1b-dark.webp',
  lit:       'images/s2-cam1b-empty-lit.webp',
  wBonnie:   'images/s2-cam1b-wbonnie-lit.webp',
  toyChica:  'images/s2-cam1b-toychica-lit.webp',
  balloonBoy:'images/s2-cam1b-bb-lit.webp'
};
const S2CAM1B = preload(S2_CAM1B_IMGS);

function s2Cam1bImage() {
  const g = G, here = n => s2Room(g, n) === '1B' && g.ai[n].leaveT <= 0;
  if (!g.camLight) return S2CAM1B.dark;
  // Withered Bonnie first: this is where he stops, and he is the only one of the
  // three who can kill you from inside the duct (see s2VentWaiter).
  if (here('wBonnie'))    return S2CAM1B.wBonnie;
  if (here('toyChica'))   return S2CAM1B.toyChica;
  if (here('balloonBoy')) return S2CAM1B.balloonBoy;
  return S2CAM1B.lit;
}

// Cameras that have real art. Anything not listed falls back to the drawn feed.
function s2CamPlate(id) {
  if (id === '1') return s2StageImage();
  if (id === '1A') return s2Cam1aImage();
  if (id === '1B') return s2Cam1bImage();
  if (id === '2') return s2Cam2Image();
  if (id === '2A') return s2Cam2aImage();
  if (id === '2B') return s2Cam2bImage();
  if (id === '3') return s2Cam3Image();
  if (id === '3A') return s2Cam3aImage();
  if (id === '4') return s2Cam4Image();
  if (id === '4A') return s2Cam4aImage();
  if (id === '6') return s2Cam6Image();
  if (id === '5') return s2HallImage();
  return null;
}

/* ---- who is allowed to stand with whom ---------------------------------
   Some of them will share a room and some will not, and what decides it is
   simply whether a picture of that combination exists. Each room with art
   lists every group it HAS a plate for; a move is only allowed when it leaves
   both the room behind and the room ahead in a state that can be drawn.
   Anything not listed here is unconstrained.

   The Show Stage is the same rule wearing a different hat: the only legal sets
   are the four the art covers, and reading them backwards gives the order they
   have to clear off in — Toy Bonnie, then Toy Chica, then Toy Freddy. Left to
   their own rolls Toy Freddy could walk off first and leave the other two on a
   stage with no picture of them.

   `cast` is who the rule actually watches in that room. Rooms whose art covers
   everyone who can walk in list them all. The party rooms do not:
   Balloon Boy passes through them with no plate of his own, and if the rule
   counted him he could never take a step — every group containing him would be
   one the room "has no picture of". So he is left out of the cast, passes
   through freely, and simply is not drawn. */
const S2_ROOM_SETS = {
  '1':  { cast: ['toyFreddy', 'toyBonnie', 'toyChica'],
          sets: [[], ['toyFreddy'], ['toyFreddy', 'toyChica'],
                 ['toyFreddy', 'toyBonnie', 'toyChica']] },
  '5':  { cast: ['toyChica', 'mangle', 'wBonnie', 'wFreddy'],
          sets: [[], ['toyChica'], ['mangle'], ['wBonnie'], ['wFreddy'],
                 ['mangle', 'wBonnie'], ['toyChica', 'mangle']] },
  // No plate of Toy Bonnie and Withered Freddy in here together, so whichever
  // arrives second waits outside until the first has moved on.
  '1A': { cast: ['toyBonnie', 'wFreddy'],
          sets: [[], ['toyBonnie'], ['wFreddy']] },
  // Party Room 2 has a plate of each of its three on their own and none of any
  // pair, so it is one at a time. Nothing can jam behind this: all three leave
  // 2A for rooms with no rule of their own, so whoever is standing in it is
  // always free to move on and let the next one in.
  '2A': { cast: ['toyBonnie', 'toyChica', 'wChica'],
          sets: [[], ['toyBonnie'], ['toyChica'], ['wChica']] },
  // Party Room 3 has a lit plate for Toy Chica and one for Withered Bonnie, but
  // none of the two of them at once — they stand in the same spot at the front
  // left — so whichever arrives second waits outside.
  '3A': { cast: ['toyChica', 'wBonnie'],
          sets: [[], ['toyChica'], ['wBonnie']] },
  // Party Room 4 is one plate per occupant and none of any pairing, so it is
  // one at a time. Nobody can deadlock in here: the room each of them leaves to
  // is ungated, and none of them starts in this room.
  '4A': { cast: ['toyBonnie', 'wChica', 'mangle'],
          sets: [[], ['toyBonnie'], ['wChica'], ['mangle']] }
};
const s2SetKey = names => names.slice().sort().join(',');
for (const r in S2_ROOM_SETS) {
  S2_ROOM_SETS[r].keys = S2_ROOM_SETS[r].sets.map(s2SetKey);
}

// Is `names` a group this room has a picture of? Anyone outside the room's cast
// is ignored — the rule only speaks for the characters it has art for.
function s2SetOK(room, names) {
  const R = S2_ROOM_SETS[room];
  if (!R) return true;
  return R.keys.includes(s2SetKey(names.filter(n => R.cast.includes(n))));
}

// Everyone standing in `room` right now, optionally ignoring one of them.
function s2Occupants(g, room, except) {
  return S2_NAMES.filter(n => n !== except && s2Room(g, n) === room &&
                              g.ai[n].leaveT <= 0);
}

// True when `name` has to stand still: either stepping out would strand the
// room behind in a group with no art, or the room ahead cannot take them yet.
function s2Held(g, name) {
  const from = s2Room(g, name);
  if (!s2SetOK(from, s2Occupants(g, from, name))) return true;
  const path = S2_PATHS[name], nxt = path[g.ai[name].i + 1];
  if (nxt === undefined) return false;
  return !s2SetOK(nxt, s2Occupants(g, nxt).concat(name));
}
const S2_MASK_STILL = 'images/s2-mask.webp';
// NOT 'images/s2-mask-on.webp'. That file is the raw source cycle: 18 frames running
// mask-on -> mask-off -> mask-on, with the WebP loop count set to infinite. Set
// as a background it does exactly what it says — wearing the mask animated
// taking it off and putting it back on, over and over, forever. Same trap the
// Game 1 door art had, and the same answer: keep only the half you want.
// 'images/s2-mask-puton.webp' is frames 8..17 of it, the putting-ON half, written with
// a loop count of 1 so the browser plays it once and holds the seated frame.
// The source cycle is still on disk untouched if the other half is ever needed.
const S2_MASK_ANIM  = 'images/s2-mask-puton.webp';
const S2_MASK_ANIM_MS = 750;     // the whole put-on: 9 frames at 50ms, then a 300ms hold

// Paths exactly as specified. Last entry is where each one stops and waits.
// Toy Freddy's two hallway phases are HALL then HALL2 — the art shows him at two
// depths in the office hallway, so both are the hallway you light by hand rather
// than the Main Hall camera.
const S2_PATHS = {
  toyFreddy:  ['1', '2', HALL, HALL2, OFC],
  toyBonnie:  ['1', '1A', '2A', '4A', '2B', VR],
  toyChica:   ['1', '5', '2A', HALL, '3A', '1B', VL],
  mangle:     ['3', '6', '2', '5', HALL, '2B', VR],
  balloonBoy: ['2', '1A', '2A', '3A', '1B', VL],
  // He does not touch Party Room 1 at all: Parts & Service, the Main Hall, the
  // office hallway, Party Room 3, and then he is inside the left vent.
  wBonnie:    ['4', '5', HALL, '3A', '1B'],
  wChica:     ['4', '2A', '4A', '2B'],
  // He drifts between the office hallway and PARTY ROOM 1, not Party Room 3.
  wFreddy:    ['4', '5', HALL, '1A'],
  wFoxy:      ['4', HALL]
};

const S2_NAMES = Object.keys(S2_PATHS);

// Which drawn silhouette stands in for each of them until real art exists.
const S2_LOOK = {
  toyFreddy: 'freddy', toyBonnie: 'bonnie', toyChica: 'chica',
  mangle: 'foxy', balloonBoy: 'chica', wBonnie: 'bonnie',
  wChica: 'chica', wFreddy: 'freddy', wFoxy: 'foxy'
};

const S2_LABEL = {
  toyFreddy: 'Toy Freddy', toyBonnie: 'Toy Bonnie', toyChica: 'Toy Chica',
  mangle: 'Mangle', balloonBoy: 'Balloon Boy', wBonnie: 'Withered Bonnie',
  wChica: 'Withered Chica', wFreddy: 'Withered Freddy', wFoxy: 'Withered Foxy',
  golden: 'Withered Golden Freddy', puppet: 'The Puppet'
};

const S2_SCARE = {
  // Same build as the other two toys, and deliberately the same scream: the three
  // of them share s2-scream.ogg the way Game 1's four share s1-scream.ogg.
  // His source runs 18 frames at 60ms — 1200ms raw — so unlike Toy Bonnie's it is
  // the only one that has to be compressed rather than stretched — his lunge alone
  // is 17x60 = 1020ms, already over the second. Scaled proportionally to 50ms a
  // frame with a 150ms hold, so the hold keeps its share instead of being crushed.
  // bright:true on the same evidence as the others; at a subject brightness of 89
  // the floor turns his orange into flat poster paint and loses all the shading.
  toyFreddy:  { img: 'images/s2-toyfreddy-jumpscare.webp', sfx: 'audio/s2-scream.ogg',           who: 'Toy Freddy',
                bright: true },
  // The first Season 2 scare with its own art. The source was 13 alpha frames of
  // him lunging against nothing, so the office he lunges INTO is composited in
  // behind him. Retimed to exactly 1000ms, which is SCARE_SECS, so the clip runs
  // once and lands on the final frame rather than visibly restarting at the end.
  // bright:true because this plate is properly exposed — the brightness floor the
  // older, darker art needs washes his blue out and clips his muzzle flat.
  toyBonnie:  { img: 'images/s2-toybonnie-jumpscare.webp', sfx: 'audio/s2-scream.ogg',           who: 'Toy Bonnie',
                bright: true },
  // Her own art and her own scream. Retimed the same way Toy Bonnie's was — 12
  // frames of lunge at the source's 50ms, then the last frame held for the
  // remaining 400ms — because the clip runs 650ms raw and loops, so it would
  // visibly restart a third of the way back through the one second it is up.
  // bright:true for the same reason as his: at a subject brightness of 104 she is
  // already well past the 51-70 the brightness floor exists to rescue, and
  // doubling her makes the orange glow.
  // The scream is NOT cut when the picture goes: updateEnding leaves it running
  // and it finishes underneath the GAME OVER card.
  toyChica:   { img: 'images/s2-toychica-jumpscare.webp', sfx: 'audio/s2-scream.ogg',           who: 'Toy Chica',
                bright: true },
  // Same scream and same one-second timing as Toy Chica. Her source runs 1080ms,
  // so only the tail needed trimming: 15 frames of lunge at her own 60ms and the
  // final frame held 100ms, which lands the clip on the last frame exactly as
  // SCARE_SECS ends instead of cutting 80ms into the hold.
  // bright:true — subject brightness 106, near enough identical to Toy Chica's.
  mangle:     { img: 'images/s2-mangle-jumpscare.webp',   sfx: 'audio/s2-scream.ogg',           who: 'Mangle',
                bright: true },
  // The first Season 2 scare that actually WANTS the brightness floor, so no
  // bright:true here. He is a navy animatronic in a dark room — subject
  // brightness 27, against 89-111 for the toys — and left unboosted his face and
  // the endoskeleton inside his jaw sink into the murk. This is the case the
  // floor was written for. 16 frames: 15 of lunge at the source's 50ms, then the
  // last held 250ms to make the second up.
  wBonnie:    { img: 'images/s2-wbonnie-jumpscare.webp',  sfx: 'audio/s2-scream.ogg',           who: 'Withered Bonnie' },
  // No bright:true, same as Withered Bonnie. At subject brightness 72 she sits
  // between the toys and him, but what matters is that the whole point of her
  // plate is the wiring inside her jaw, and that only reads with the floor on —
  // the cost is her yellow head flattening a little, which is worth it.
  // 12 frames, 11 at the source's 60ms then a 340ms hold to make the second.
  wChica:     { img: 'images/s2-wchica-jumpscare.webp',   sfx: 'audio/s2-scream.ogg',           who: 'Withered Chica'  },
  // Same scream and the same second as the rest. His source is Toy Chica's shape
  // exactly — 13 frames of 50ms, 650ms, looping — so it gets her numbers: 12 at
  // 50ms and the last held 400ms, or it would snap back to the start with a third
  // of the second still to run.
  // No bright flag, for Withered Foxy's reason: he runs 53 to 73 across the lunge,
  // which is the 51-70 the x2 floor is there to lift. He is also barely on screen
  // for the first three frames (2% of the plate, then 4%, then 13%), so the boost
  // is doing most of the work at the point he is hardest to see.
  wFreddy:    { img: 'images/s2-wfreddy-jumpscare.webp',  sfx: 'audio/s2-scream.ogg',           who: 'Withered Freddy' },
  // Same scream and the same one second as the other two, retimed 840ms -> 1000ms
  // at his own 60ms a frame with the remaining 220ms held on the last one — his
  // source has no hold at all, so without one the clip would loop back to an
  // almost-empty frame with 160ms of the scare still to run.
  // NO bright flag, unlike Toy Chica and Mangle: this plate really is dark. He
  // opens at a subject brightness of 5, is still only 45 halfway through the lunge
  // and reaches 60 at the end — the 51-70 band the x2 floor exists to rescue. Flag
  // him bright and the first half of his lunge is a black screen.
  wFoxy:      { img: 'images/s2-wfoxy-jumpscare.webp',    sfx: 'audio/s2-scream.ogg',           who: 'Withered Foxy'   },
  // Now on the shared scream rather than her own, and the same second as the rest:
  // 780ms -> 1000ms at her own 60ms a frame with 280ms held on the last, which is
  // also the frame she finally fills the plate on.
  // No bright flag — she is the darkest of the lot at 42 to 55, and she FADES UP:
  // frame 0 is a flat black silhouette, literally luminance zero, invisible against
  // the overlay until frame 1 starts filling her in. The x2 floor is what makes
  // that ramp read as her coming out of the dark instead of as a dropped frame.
  // (Game 1's Golden Freddy is the opposite case and is flagged bright — different
  // plate, different problem. These two must not be assumed to match.)
  golden:     { img: 'images/s2-golden-jumpscare.webp',   sfx: 'audio/s2-scream.ogg',           who: 'Golden Freddy'   },
  // The one scare you get for running a clock down rather than for anyone walking
  // in — kill('puppet') fires the moment the music box empties. Built like the
  // toys: 15 alpha frames over the office, 14 of lunge at the source's 50ms then
  // a 300ms hold. She arrives as a silhouette and only becomes a face on the last
  // few frames, so most of what you see is the room she is crossing.
  // bright:true — her mask is near-white already and the floor clips it flat,
  // taking the shading and the tear streaks with it.
  puppet:     { img: 'images/s2-puppet-jumpscare.webp',   sfx: 'audio/s2-scream.ogg',           who: 'The Puppet',
                bright: true }
};
Object.values(S2_SCARE).forEach(s => loadImg(s.img));
// The screams too, the way Game 1 does it. These outlive the picture — they carry
// on under the GAME OVER card — so one still fetching when the scare lands would
// be audibly late, and the plate would flash by in silence.
Object.values(S2_SCARE).forEach(s => Sound.load(s.sfx));

/* ---- Game 2 aggression, hour by hour -----------------------------------
   Same 1-20 dial as Game 1: each level is 5%, so the roll fires lv/20 of the
   time. 0 is asleep.

   NOT built on TIER_BY_HOUR the way Game 1 is. That table gives 12 AM and 1 AM
   the same tier, and this schedule changes between those two hours on nights 2,
   3 and 5 — so the tiers cannot say what these nights do. These are explicit
   hour blocks instead, and TIER_BY_HOUR is left to Game 1 alone.

   Each block is the COMPLETE dial for the hours it covers, not a delta on the
   block before it: anyone not named is 0 for those hours. Levels that hold "for
   the entire night" are therefore restated in every block of that night, which
   is deliberate — reading one block tells you the whole hour with no arithmetic.

   `from` is the first hour a block covers (0 = 12 AM ... 5 = 5 AM); the
   highest `from` at or below the current hour wins. */
const S2_NIGHTS = {
  1: [
    { from: 0, lv: {} },                                                    // 12-1 AM: nobody is awake
    { from: 2, lv: { toyBonnie: 2, toyChica: 2, puppet: 1 } },              // 2 AM
    { from: 3, lv: { toyBonnie: 3, toyChica: 2, toyFreddy: 2, puppet: 1 } } // 3-5 AM
  ],
  2: [
    { from: 0, lv: { puppet: 5 } },                                         // 12 AM: the box, and nothing else
    { from: 1, lv: { toyBonnie: 3, toyChica: 3, mangle: 3, balloonBoy: 3,   // 1-5 AM
                     toyFreddy: 2, wFoxy: 1, puppet: 5 } }
  ],
  3: [
    { from: 0, lv: { balloonBoy: 1, wBonnie: 1, wChica: 1, wFoxy: 2,        // 12 AM
                     puppet: 8 } },
    { from: 1, lv: { balloonBoy: 2, wChica: 2, wFreddy: 2,                  // 1-5 AM
                     wBonnie: 3, wFoxy: 3,
                     toyBonnie: 1, toyChica: 1,                             // the toys wind down as
                     puppet: 8 } }                                          // the withereds take over
  ],
  4: [
    { from: 0, lv: { wBonnie: 1,                                            // 12-1 AM
                     balloonBoy: 3, mangle: 5, wFoxy: 7, puppet: 9 } },
    { from: 2, lv: { wBonnie: 4, wChica: 4, wFreddy: 3, toyBonnie: 1,       // 2-5 AM
                     balloonBoy: 3, mangle: 5, wFoxy: 7, puppet: 9 } }
  ],
  5: [
    { from: 0, lv: { wBonnie: 2, wChica: 2, wFreddy: 2, wFoxy: 5,           // 12 AM
                     toyFreddy: 5, mangle: 1,
                     balloonBoy: 5, toyBonnie: 2, toyChica: 2, puppet: 10 } },
    { from: 1, lv: { wBonnie: 5, wChica: 5, wFreddy: 5, wFoxy: 7,           // 1-5 AM
                     toyFreddy: 1, mangle: 10,
                     balloonBoy: 5, toyBonnie: 2, toyChica: 2, puppet: 10 } }
  ],
  6: [
    { from: 0, lv: { wBonnie: 5, wChica: 5, wFreddy: 5, balloonBoy: 5,      // 12-1 AM
                     wFoxy: 10, mangle: 3, golden: 10, puppet: 15 } },
    { from: 2, lv: { wBonnie: 10, wChica: 10, wFreddy: 10, mangle: 10,      // 2-5 AM
                     wFoxy: 15, balloonBoy: 9, golden: 3,
                     toyFreddy: 5, toyBonnie: 5, toyChica: 5, puppet: 15 } }
  ]
};

// Everyone the dial speaks for. The walkers come from S2_PATHS; Golden Freddy and
// the Puppet are on the dial too but do not walk a route, so they are named here.
const S2_LV_NAMES = S2_NAMES.concat(['golden', 'puppet']);

// Hour 6 only exists on the frame 6 AM lands, and that frame ends the night.
function s2Levels(night, hour) {
  const blocks = S2_NIGHTS[night] || S2_NIGHTS[6];
  const h = Math.max(0, Math.min(hour, 5));
  let pick = blocks[0];
  for (const b of blocks) if (b.from <= h) pick = b;
  // Filled out in full rather than returned as-is, so callers never read an
  // undefined level — `undefined <= 0` is false, which would quietly make an
  // unlisted character permanently awake instead of permanently asleep.
  const out = {};
  for (const n of S2_LV_NAMES) out[n] = pick.lv[n] || 0;
  return out;
}

// Timings the spec named outright.
const S2_FREDDY_GRACE = 2.0;    // Toy Freddy in the office
const S2_WITHER_GRACE = 1.0;    // withereds and Golden Freddy
const S2_MANGLE_OFFICE = 30.0;  // Mangle in the office before she takes you
const S2_FOXY_HALL = 8.0;       // Withered Foxy standing in the hallway
const S2_FOXY_FLASHES = 10;     // strobe count that sends him back
const S2_FOXY_WINDOW = 1.4;     // max gap between flashes or the count resets
// (Golden Freddy used to need the hallway left unlit for a spell before she could
// appear in it. She no longer does — she arrives while the monitor is up wherever
// she arrives, and the hall light is what STARTS her second rather than what
// prevents her. The constant and the g.hallUnseen clock it read are both gone.)
/* ---- the mask ----------------------------------------------------------
   It is a commitment, not a switch. Whoever the mask answers does not vanish the
   frame you put it on — they stay exactly where they are, on the other side of it,
   for this long, and only then give up: in the room for the ones who walked in, in
   the vent mouth for the ones who crawled. Four seconds of holding your nerve
   while something stands over you, which is the whole point of wearing it.

   What pulling it off early costs depends on where they are standing:

     in the office  — they never left, and now they can see your face. Fatal.
                      Toy Freddy, Withered Bonnie, Withered Chica, Withered
                      Freddy and Golden Freddy all fall under this. Raising the
                      monitor with one of them in the room is fatal too: the
                      tablet is not a hiding place, the mask is the only answer.
     at a vent mouth — nothing, except that the four seconds start again from
                      zero. Toy Bonnie, Toy Chica, Mangle and Balloon Boy will sit
                      in that mouth all night; outlasting them is the only way out
                      of it, and raising the monitor is still what kills you.

   (It used to be a single frame of mask and a 1-4 second random departure, which
   is why S2_MASK_MIN/MAX are gone: a window you can fail has to be a number the
   player can learn, not a roll.) */
const S2_MASK_HOLD = 4.0;

// Flashlight drain per second, by what is switched on.
// The flashlight is metered in FLASHES, not seconds. Five flashes to the
// percent. Clicking a light on is one flash; holding it on spends another for
// every full second it stays lit, so a two-second look costs two. All four
// lights share the one battery and the one count — holding two at once is still
// one flash a second, because it is one flashlight.
const S2_FLASHES_PER_PCT = 5;
const S2_FLASH_COST = 1 / S2_FLASHES_PER_PCT;   // 0.2% of the battery per flash
const S2_HOLD_SECS  = 1.0;                      // a held light re-flashes this often
// Music box, % per second — but only AT PUPPET LEVEL 8. She is the one on the
// dial whose level is not a chance to take a step: she has no route to walk, so
// her number drives how fast her box runs down instead. The rate scales straight
// off it, with 8 pinned to the 1.9%/s the box has always used, so level 5 runs a
// little slower than that, level 1 far slower, and level 15 nearly twice as fast.
// Level 0 stops the box dead — it cannot reach the red, so she never climbs.
const S2_BOX_DRAIN = 1.9;
const S2_BOX_LV_NORM = 8;       // the level that means "the speed it always ran at"
const s2BoxDrain = g => S2_BOX_DRAIN * (g.lv.puppet || 0) / S2_BOX_LV_NORM;
const S2_BOX_WIND  = 26.0;      // % per second while the wind button is held

/* ---- the Puppet --------------------------------------------------------
   She is not on a dial like the rest of them and she does not walk a route.
   She is a ratchet: every time the music box is allowed to fall into the red
   she climbs one phase further out of her box, and NOTHING puts her back — not
   winding it to full, not the mask, not the night going quiet. Five phases of
   that, and the sixth time it goes red she is out.

   The box hitting a flat zero skips the whole ladder: she is free that instant
   whatever phase she was on.

   Once she is out you have ten seconds, and there is nothing to do with them.
   The music box stops mattering; so does everything else. */
const S2_BOX_RED = 30;          // below this the readout goes red — her cue to climb
const S2_PUPPET_PHASES = 5;     // plates p1..p5; the sixth red is her getting out
const S2_PUPPET_FREE_SECS = 10; // out of the box to on top of you

const S2_PUPPET_SFX   = 'audio/s2-jackinthebox.ogg';    // one shot, the moment she is loose
const S2_BOXMUSIC_SFX = 'audio/s2-musicbox-melody.ogg'; // her box, looping, CAM 6 only
[S2_PUPPET_SFX, S2_BOXMUSIC_SFX].forEach(f => Sound.load(f));

const rnd = (a, b) => a + Math.random() * (b - a);

function s2Fresh(night) {
  const ai = {};
  for (const n of S2_NAMES) ai[n] = { i: 0, t: 0, leaveT: 0, armed: false, strikeT: 0, maskT: 0 };
  ai.toyFreddy.officeT = 0;
  ai.mangle.office = false; ai.mangle.officeT = 0;
  ai.balloonBoy.inOffice = false;
  ai.wFoxy.hallT = 0; ai.wFoxy.downT = 0; ai.wFoxy.flashes = 0; ai.wFoxy.flashT = 0;
  return {
    seasonId: 's2', night, lv: s2Levels(night, 0),
    clock: 0, hour: 0,
    ending: null, endT: 0, killer: null, scareSkip: false, paused: false,

    flash: 100, flashDead: false, flashHeld: 0,
    hallLight: false, ventL: false, ventR: false, camLight: false,
    mask: false,
    monitor: false, cam: 0, camSwapT: 0,
    box: 100, winding: false,
    // `inRed` latches the dip so one long spell in the red only costs one phase.
    // Winding back up out of the red is what re-arms it for the next one.
    puppet: { phase: 0, inRed: false, loose: false, freeT: 0 },
    // golden2.strikeT is 0 until something starts her second — dropping the
    // monitor if she is in the office, lighting the hallway if she is out there.
    ai, golden2: { where: null, t: 0, strikeT: 0, maskT: 0, nextT: rnd(20, 45) },
    shake: 0, fx: 0,

    // shims so the shared shell (updateEnding, frozen(), the win note) can read
    // this state without special-casing it
    blackout: false, power: 100, golden: { state: 'away' }
  };
}

const s2At   = (g, name, room) => S2_PATHS[name][g.ai[name].i] === room;
const s2Room = (g, name) => S2_PATHS[name][g.ai[name].i];
// The mask does not send everyone the same distance. Balloon Boy is the only one
// who goes all the way back to where he started — which matters beyond him,
// because Mangle can only cross the Dining Area while Balloon Boy is standing in
// it. Everyone else drops two rooms and comes again, never reaching their start.
function s2Reset(g, name) {
  const a = g.ai[name];
  a.i = name === 'balloonBoy' ? 0 : Math.max(1, a.i - 2);
  a.t = 0; a.leaveT = 0; a.armed = false; a.strikeT = 0; a.maskT = 0;
}

// The mask window, shared by everyone the mask answers so they all agree on what
// wearing it means. `a` is any object with a maskT — an ai entry, or golden2.
//   'held'  — on, the window is running, they are still standing there
//   'gone'  — the window is up; the caller sends them away
//   'early' — taken off inside the window (see S2_MASK_HOLD for what that costs)
//   'off'   — not wearing it, and no window was open to fail
function s2MaskHold(a, mask, dt) {
  if (mask) { a.maskT += dt; return a.maskT >= S2_MASK_HOLD ? 'gone' : 'held'; }
  if (a.maskT > 0) { a.maskT = 0; return 'early'; }
  return 'off';
}

// Pausing must not read as whipping the mask off. The pause menu drops g.mask (it
// has to — the DOM layer comes down with it), so without this every open window
// would come back as an 'early' on the first frame after Resume, and pausing with
// Withered Bonnie in the vent would be a death sentence.
function s2ClearMaskHolds(g) {
  for (const n of S2_NAMES) g.ai[n].maskT = 0;
  g.golden2.maskT = 0;
}

// Room-entry gates. Mangle only passes through the Dining Area while Balloon Boy
// is still in it.
// Room occupancy as of the START of the current frame. The walker loop moves
// everyone in one pass, so a gate that read live positions would see whoever ran
// earlier in the same pass as already gone — Bonnie and Chica share a movement
// tick, and both would leave Parts & Service on the same frame, skipping the
// "Bonnie gone" plate entirely. Snapshotting makes the gates order-independent.
let s2Snap = null;
const s2SnapRoom = n => (s2Snap && s2Snap[n]) || s2Room(G, n);

function s2Blocked(name, room) {
  if (name === 'mangle' && room === '2') return s2SnapRoom('balloonBoy') !== '2';
  // Parts & Service empties in one order — Bonnie, then Chica, then Freddy —
  // because that is the sequence there are plates for. Only the step OUT of the
  // room is gated, and none of them can ever return to it (s2Reset never sends
  // anyone back to index 0 except Balloon Boy), so this cannot deadlock.
  if (name === 'wChica' && s2SnapRoom('wChica') === '4') {
    return s2SnapRoom('wBonnie') === '4';
  }
  if (name === 'wFreddy' && s2SnapRoom('wFreddy') === '4') {
    return s2SnapRoom('wBonnie') === '4' || s2SnapRoom('wChica') === '4';
  }
  return false;
}

/* -------------------------------------------------------------- update */

function s2Update(dt) {
  const g = G;
  if (g.shake > 0) g.shake = Math.max(0, g.shake - dt * 2.4);
  if (g.fx > 0)    g.fx    = Math.max(0, g.fx - dt * 2.2);
  if (g.camSwapT > 0) g.camSwapT -= dt;

  if (g.ending) { updateEnding(dt); return; }

  /* ---- clock ---- */
  g.clock += dt;
  const h = Math.floor(g.clock / S2_HOUR_SECS);
  if (h !== g.hour) {
    g.hour = h;
    if (h >= 6) { winNight(); return; }
    g.lv = s2Levels(g.night, h);
    Sound.tone(180, 0.5, 'triangle', 0.10);
  }

  /* ---- flashlight ---- */
  const anyLight = g.hallLight || g.ventL || g.ventR || g.camLight;
  if (anyLight && !g.flashDead) {
    // The press itself was charged in s2Light; this is the holding cost.
    g.flashHeld += dt;
    while (g.flashHeld >= S2_HOLD_SECS) {
      g.flashHeld -= S2_HOLD_SECS;
      s2SpendFlash(g);
    }
    if (g.flash <= 0) { g.hallLight = g.ventL = g.ventR = g.camLight = false; }
  } else {
    g.flashHeld = 0;                       // the second starts fresh on the next press
  }
  g.power = g.flash;                       // what the 6 AM note reports

  /* ---- the music box, and the Puppet it is holding shut ---- */
  // Winding only counts while CAM 6 is actually up; the button is on that feed.
  const onBox = g.monitor && S2_CAMS[g.cam].id === '6';
  const pup = g.puppet;
  // Her box plays only to whoever is watching it, and it stops the moment she is
  // no longer in it.
  Sound.fileLoop(S2_BOXMUSIC_SFX, onBox && !pup.loose);

  if (pup.loose) {
    // Nothing left to do about her. The box is irrelevant now, so it is not even
    // simulated — she is already somewhere in the building on her way here.
    pup.freeT -= dt;
    if (pup.freeT <= 0) { kill('puppet'); return; }
  } else {
    if (g.winding && onBox) g.box = Math.min(100, g.box + S2_BOX_WIND * dt);
    else                    g.box = Math.max(0, g.box - s2BoxDrain(g) * dt);

    // A flat zero skips the ladder outright, whatever phase she was on. Checked
    // before the red test because zero is also in the red.
    if (g.box <= 0) s2PuppetFree(g);
    else if (g.box < S2_BOX_RED) {
      if (!pup.inRed) { pup.inRed = true; s2PuppetClimb(g); }
    } else {
      pup.inRed = false;            // wound back out of the red, armed for the next dip
    }
  }

  /* ---- walkers ---- */
  s2Snap = {};
  for (const n of S2_NAMES) s2Snap[n] = s2Room(g, n);
  for (const name of S2_NAMES) {
    const lv = g.lv[name];
    const a = g.ai[name];
    const path = S2_PATHS[name];
    const room = path[a.i];
    if (lv <= 0 && a.i === 0) continue;

    // Anyone the mask has sent away is counting down to leaving, not walking.
    if (a.leaveT > 0) {
      a.leaveT -= dt;
      if (a.leaveT <= 0) s2Reset(g, name);
      continue;
    }

    if (name === 'wFoxy')      { if (s2Foxy(g, dt)) return; continue; }
    if (name === 'toyFreddy')  { if (s2ToyFreddy(g, dt)) return; continue; }
    if (name === 'wFreddy')    { if (s2WFreddy(g, dt)) return; continue; }

    // The two withereds that sit INSIDE a vent and wait for the monitor.
    if ((name === 'wBonnie' && room === '1B') || (name === 'wChica' && room === '2B')) {
      if (s2VentWaiter(g, name, dt)) return;
      continue;
    }

    // Toy Bonnie / Toy Chica / Mangle / Balloon Boy parked at a vent mouth.
    if (room === VL || room === VR) { if (s2AtVent(g, name, dt)) return; continue; }

    // ordinary advance
    if (s2Held(g, name)) continue;   // no picture of where that step would lead
    a.t += dt;
    const interval = Math.max(2.2, 5.0 - g.night * 0.22);
    if (a.t >= interval) {
      a.t = 0;
      if (Math.random() * 20 < lv && a.i < path.length - 1 &&
          !s2Blocked(name, path[a.i + 1])) {
        a.i++;
        // Crawling into a duct has its own sound, and unlike a footstep it plays
        // with the monitor up as well: it is the same noise on either side, so it
        // tells you somebody is in the vents without telling you which one, and
        // it is the only warning Withered Bonnie and Withered Chica ever give
        // before they are already inside waiting on the monitor.
        // Balloon Boy's echo speaks for him wherever he goes, ducts included, and
        // it plays with the monitor up for the same reason the vent scrape does.
        // It replaces the vent scrape rather than stacking on it: the scrape is
        // deliberately anonymous, and his laugh is deliberately not.
        if (name === 'balloonBoy') Sound.play(s2BBEcho());
        else if (path[a.i] === '1B' || path[a.i] === '2B') Sound.play(S2_VENT_SFX);
        else if (!g.monitor) Sound.step();
      }
    }
  }

  // Driven after the walkers so it answers to where she actually is this frame.
  // Her being at the mouth is not conditional on the vent light — the office plate
  // shows her either way — so neither is the noise.
  const mg = g.ai.mangle;
  Sound.fileLoop(S2_MANGLE_SFX, s2Room(g, 'mangle') === VR && mg.leaveT <= 0 && !mg.office);

  // Balloon Boy never leaves once he is through, so this runs to 6 AM: it is the
  // company you keep for the rest of the night now that the light is gone. A
  // fileLoop rather than a one-shot on entry, so it is driven by where he IS —
  // which means the pause menu, a death and quitting to the menu all silence it
  // through holdFiles/stopFiles without a special case.
  Sound.fileLoop(S2_BB_OFFICE_SFX, g.ai.balloonBoy.inOffice);

  if (s2Golden(g, dt)) return;
  if (g.ai.mangle.office && s2MangleOffice(g, dt)) return;
}

// One rung further out of the box. There is no matching function to put her back
// — that is the entire point of her, and the reason the meter going red is worth
// panicking about even when it costs you nothing that second.
function s2PuppetClimb(g) {
  const p = g.puppet;
  p.phase++;
  if (p.phase > S2_PUPPET_PHASES) s2PuppetFree(g);
}

// Out. From here the night is on a ten second fuse and no input changes it.
function s2PuppetFree(g) {
  const p = g.puppet;
  if (p.loose) return;
  p.loose = true;
  p.phase = S2_PUPPET_PHASES + 1;
  p.freeT = S2_PUPPET_FREE_SECS;
  g.box = 0;
  Sound.fileStop(S2_BOXMUSIC_SFX);   // her box is empty; it does not get to keep playing
  Sound.play(S2_PUPPET_SFX);
  g.fx = 0.6;
}

// Toy Freddy walks all the way in. Two seconds of mask or he takes you.
function s2ToyFreddy(g, dt) {
  const a = g.ai.toyFreddy;
  const path = S2_PATHS.toyFreddy;
  if (path[a.i] !== OFC) {
    if (s2Held(g, 'toyFreddy')) return false;   // he clears the stage last
    a.t += dt;
    const interval = Math.max(2.4, 5.4 - g.night * 0.24);
    if (a.t >= interval) {
      a.t = 0;
      // The last step is the office doorway, and he only takes it while your face
      // is in the monitor — the same condition the withereds arm under. He cannot
      // walk in on a guard who is watching the room.
      if (path[a.i + 1] === OFC && !g.monitor) return false;
      if (Math.random() * 20 < g.lv.toyFreddy && a.i < path.length - 1) {
        a.i++;
        if (path[a.i] === OFC) g.fx = 0.4;
      }
    }
    return false;
  }
  // He is standing in the room. Raising the monitor with him in it is death —
  // you have put a tablet between your face and his, and he is already inside.
  // The mask is the only answer once he has walked in. He is the only one of the
  // group who gives you two seconds instead of one before he takes you himself.
  if (g.monitor) { kill('toyFreddy'); return true; }
  const m = s2MaskHold(a, g.mask, dt);
  if (m === 'gone')  { a.officeT = 0; s2Reset(g, 'toyFreddy'); return false; }
  if (m === 'held')  return false;               // he is still standing over you
  if (m === 'early') { kill('toyFreddy'); return true; }
  if (a.officeT === 0) a.officeT = S2_FREDDY_GRACE;
  a.officeT -= dt;
  if (a.officeT <= 0) { kill('toyFreddy'); return true; }
  return false;
}

// Withered Freddy never settles: he flips between Party Room 3 and the hallway,
// and the moment the monitor comes DOWN you have a second.
function s2WFreddy(g, dt) {
  const a = g.ai.wFreddy;
  const path = S2_PATHS.wFreddy;
  a.t += dt;
  if (a.i < 2) {
    if (a.t >= Math.max(2.4, 5.4 - g.night * 0.24)) {
      a.t = 0;
      // He walks on his own timer rather than the shared one, so the Parts &
      // Service leave-order gate has to be applied here too — the generic
      // advance never sees him.
      if (Math.random() * 20 < g.lv.wFreddy && !s2Blocked('wFreddy', path[a.i + 1])) a.i++;
    }
    return false;
  }
  // At the hallway or Party Room 3: drift between the two.
  if (a.t >= 3.2) {
    a.t = 0;
    if (Math.random() < 0.5) a.i = a.i === 2 ? 3 : 2;
  }
  // The first raise is what lets him in; he is only IN the room once the monitor
  // has come down and his second (or your mask) has started. Raising it again
  // then is death: the tablet is not a place to hide from something inside.
  if (g.monitor) {
    if (a.strikeT > 0 || a.maskT > 0) { kill('wFreddy'); return true; }
    a.armed = true; return false;
  }
  if (a.armed) {                                  // monitor just came down
    const m = s2MaskHold(a, g.mask, dt);
    if (m === 'gone')  { a.armed = false; a.strikeT = 0; s2Reset(g, 'wFreddy'); return false; }
    if (m === 'held')  return false;              // leaning in, waiting you out
    if (m === 'early') { kill('wFreddy'); return true; }
    if (a.strikeT === 0) a.strikeT = S2_WITHER_GRACE;
    a.strikeT -= dt;
    if (a.strikeT <= 0) { kill('wFreddy'); return true; }
  }
  return false;
}

// Withered Bonnie and Withered Chica stop INSIDE the vent and never show at the
// mouth: camera up, camera down, then one second.
function s2VentWaiter(g, name, dt) {
  const a = g.ai[name];
  // The first raise is what brings them through; they are only IN the room once
  // the monitor has come down and their second (or your mask) has started.
  // Raising it again then is death — only the mask sends them back.
  if (g.monitor) {
    if (a.strikeT > 0 || a.maskT > 0) { kill(name); return true; }
    a.armed = true; return false;
  }
  if (!a.armed) return false;
  const m = s2MaskHold(a, g.mask, dt);
  if (m === 'gone')  { a.armed = false; a.strikeT = 0; s2Reset(g, name); return false; }
  if (m === 'held')  return false;                // still in the duct, still there
  if (m === 'early') { kill(name); return true; }
  if (a.strikeT === 0) a.strikeT = S2_WITHER_GRACE;
  a.strikeT -= dt;
  if (a.strikeT <= 0) { kill(name); return true; }
  return false;
}

// A vent mouth: they sit there until the mask, and raising the monitor while
// they are there is what kills you.
function s2AtVent(g, name, dt) {
  const a = g.ai[name];

  if (name === 'balloonBoy' && a.inOffice) return false;   // already in, already won
  // Same for Mangle once she is through: her thirty seconds are running and the
  // mask is too late. Without this the mask branch below would still fire and walk
  // her back down her route while s2MangleOffice went on counting — she would be
  // in the office and halfway across the building at the same time.
  if (name === 'mangle' && a.office) return false;

  if (g.monitor) {
    if (name === 'toyBonnie' || name === 'toyChica') { kill(name); return true; }
    if (name === 'mangle' && !a.office) { a.office = true; a.officeT = S2_MANGLE_OFFICE; }
    if (name === 'balloonBoy' && !a.inOffice) {
      a.inOffice = true;
      g.flashDead = true;                       // no light for the rest of the night
      g.hallLight = g.ventL = g.ventR = g.camLight = false;
      Sound.burst(0.6, 900, 0.35, 'highpass');
    }
    return false;
  }

  // Four seconds of mask and they crawl back down the duct. Pulling it off early
  // does not kill — they are on the far side of a vent grate, not leaning over the
  // desk — but they do not go anywhere either: the count starts again at zero and
  // they are still sitting in the mouth. Outlasting them is the only way to clear
  // it. Giving up and raising the monitor is handled above, and is what kills you.
  if (g.mask) {
    a.maskT += dt;
    if (a.maskT >= S2_MASK_HOLD) s2Reset(g, name);
  } else {
    a.maskT = 0;
  }
  return false;
}

// Mangle in the office: thirty seconds, and the mask does not help any more.
function s2MangleOffice(g, dt) {
  const a = g.ai.mangle;
  a.officeT -= dt;
  if (a.officeT <= 0) { kill('mangle'); return true; }
  return false;
}

// Withered Foxy ignores the mask. Ten flashes of the hallway light send him back.
function s2Foxy(g, dt) {
  const a = g.ai.wFoxy;
  if (a.downT > 0) { a.downT -= dt; return false; }        // deactivated backstage

  if (S2_PATHS.wFoxy[a.i] !== HALL) {
    a.t += dt;
    if (a.t >= Math.max(3.0, 6.5 - g.night * 0.35)) {
      a.t = 0;
      if (Math.random() * 20 < g.lv.wFoxy) { a.i = 1; a.hallT = 0; a.flashes = 0; a.flashT = 0; }
    }
    return false;
  }

  // He is in the hallway. Count strobe flashes; too slow and the count dies.
  a.flashT += dt;
  if (a.flashT > S2_FOXY_WINDOW) { a.flashes = 0; a.flashT = 0; }
  if (a.flashes >= S2_FOXY_FLASHES) {
    a.i = 0; a.downT = rnd(8, 15); a.hallT = 0; a.flashes = 0;
    Sound.burst(0.3, 1400, 0.25, 'highpass');
    return false;
  }
  // Light on him is a stall. The eight seconds only run while the hallway is
  // dark, so holding the light freezes him where he stands — at a flash a second
  // off the battery, which is what stops it being free.
  //
  // Holding is NOT repelling, and the two cannot be done at once: the strobe
  // count above only moves on a rising edge (see s2Light), and a light held past
  // S2_FOXY_WINDOW wipes the count back to zero. So a held light buys you time
  // and nothing else; ten taps are still the only thing that sends him back.
  if (!g.hallLight) a.hallT += dt;
  if (a.hallT >= S2_FOXY_HALL) { kill('wFoxy'); return true; }
  return false;
}

// Golden Freddy. She belongs to the same group as the withereds — she arrives
// while your face is in the monitor and then gives you one second — but she picks
// one of two places to arrive, and where she stands changes what starts the clock.
//
//   office: the second starts when you DROP the cameras and find her in the room.
//   hall:   nothing starts at all until you shine the light down the hallway. She
//           will stand out there indefinitely, and the moment you light her up you
//           have the same one second.
//
// Once the second is running it runs. Lifting the monitor again, or letting the
// hall light go, does not buy it back — the mask is the only answer, either way.
function s2Golden(g, dt) {
  const gf = g.golden2;
  if (g.lv.golden <= 0) return false;

  if (gf.where) {
    // Four seconds of mask wherever she is standing — the hallway is not a safer
    // place to fail it than the office is, and she is the one who arrived without
    // walking anywhere, so she gets no allowance for it either.
    const m = s2MaskHold(gf, g.mask, dt);
    if (m === 'gone')  { gf.where = null; gf.strikeT = 0; gf.nextT = rnd(20, 45); return false; }
    if (m === 'held')  return false;
    if (m === 'early') { kill('golden'); return true; }
    if (gf.strikeT === 0) {
      const started = gf.where === 'office' ? !g.monitor : g.hallLight;
      if (!started) return false;                 // she is there, but not yet counting
      gf.strikeT = S2_WITHER_GRACE;
    }
    // Her second is running and you have found her in the room: raising the
    // monitor again is death, the same as for everyone else who is inside.
    if (g.monitor && gf.where === 'office') { kill('golden'); return true; }
    gf.strikeT -= dt;
    if (gf.strikeT <= 0) { kill('golden'); return true; }
    return false;
  }

  gf.nextT -= dt;
  if (gf.nextT > 0) return false;
  gf.nextT = rnd(20, 45);
  if (Math.random() * 20 >= g.lv.golden) return false;
  // She only ever turns up behind the tablet, wherever she is turning up.
  if (!g.monitor) return false;
  gf.where = Math.random() < 0.5 ? 'hall' : 'office';
  gf.strikeT = 0;                                 // arrived, armed, not yet counting
  gf.t = 0;
  Sound.whisper();
  return false;
}

/* -------------------------------------------------------------- render */

// Hit boxes double as draw rects, so they must not overlap: the CAM LIGHT pad
// used to sit inside the left vent and the vent was tested first, which meant
// clicking the pad lit the vent instead.
// Traced off the office art. It is 1000x480 (2.083) against a 1280x576 feed
// (2.222), so it is drawn COVER — scaled to fill the width, losing 19px top and
// bottom — and these boxes are in the resulting canvas coordinates.
const S2_OFFICE = {
  ventL: { x: 0,    y: 358, w: 173, h: 173 },
  ventR: { x: 1114, y: 346, w: 166, h: 173 },
  hall:  { x: 435,  y: 102, w: 410, h: 403 },
  tab:   { x: 430,  y: 522, w: 420, h: 44 },
  camLight: { x: 196, y: 470, w: 200, h: 52 },
  // The music box readout and its wind button, tucked into the bottom-left of
  // the CAM 6 feed so the Prize Counter art is not covered up. Kept clear of
  // the CAM LIGHT pad (y470+) and the monitor tab (x430+, y522+).
  box:      { x: 24,  y: 322, w: 252, h: 132 },
  wind:     { x: 36,  y: 392, w: 228, h: 50 }
};

// Fill the canvas rather than letterbox: the office art is slightly wider than
// tall relative to the feed, and 3% off the top and bottom costs nothing while
// black bars down both sides would be obvious.
function drawCover(img) {
  if (!img || !img.complete || !img.naturalWidth) return false;
  const s = Math.max(W / img.naturalWidth, H / img.naturalHeight);
  const dw = img.naturalWidth * s, dh = img.naturalHeight * s;
  ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
  return true;
}

// One picture per state, most urgent first. Anything standing in the office
// outranks a vent mouth, which outranks the hallway, which outranks a bare light.
function s2OfficeImage() {
  const g = G, a = g.ai;

  // 1. already inside with you
  if (a.balloonBoy.inOffice)          return S2IMG.oBB;
  if (a.mangle.office)                return S2IMG.oMangle;
  if (g.golden2.where === 'office')   return S2IMG.oGolden;
  if (s2Room(g, 'toyFreddy') === OFC) return S2IMG.oToyFreddy;
  // strikeT is the second they are counting down; maskT is the four they spend
  // waiting behind the mask. Both mean the same thing for the picture — they are
  // in the room — and the mask one matters most: it is what you are looking at
  // through the eye holes while you decide whether you have held it long enough.
  //
  // Ordered wBonnie, wChica, wFreddy: that is S2_NAMES order, which is the order
  // the walker loop resolves them in, so when two of them are lunging at once the
  // one drawn is the one whose kill lands first. Same rule as the vent mouths.
  if (a.wBonnie.strikeT > 0 || a.wBonnie.maskT > 0) return S2IMG.oWBonnie;   // mid-lunge
  if (a.wChica.strikeT  > 0 || a.wChica.maskT  > 0) return S2IMG.oWChica;
  if (a.wFreddy.strikeT > 0 || a.wFreddy.maskT > 0) return S2IMG.oWFreddy;

  // 2. at a vent mouth — and ONLY while you are shining that vent's own light.
  // They used to show up unasked, which meant the vents answered themselves: a
  // glance at the office told you both mouths were clear without spending a
  // thing. Now the duct is as dark as the hallway is, and finding out costs the
  // same flash as everything else does. An unlit mouth is the same picture
  // whether or not somebody is crouched in it.
  //
  // The left and right mouths can be occupied at the same time and there is only
  // one office photo, so when both are lit and both are taken only one of them
  // can be drawn. The order below is therefore not arbitrary: it is S2_NAMES
  // order, which is the order the walker loop resolves them in, so the one that
  // is drawn is always the one that acts on you.
  //
  // Getting this wrong is a death you cannot see coming. Checking the left mouth
  // first meant Toy Chica's plate won while Toy Bonnie stood at the right mouth
  // — and then raising the monitor killed you as Toy Bonnie, who reaches the
  // kill in the loop first and was never on screen.
  if (g.ventR && s2Room(g, 'toyBonnie')  === VR) return S2IMG.vToyBonnie; // kills on monitor-up
  if (g.ventL && s2Room(g, 'toyChica')   === VL) return S2IMG.vToyChica;  // kills on monitor-up
  if (g.ventR && s2Room(g, 'mangle')     === VR) return S2IMG.vMangle;    // lets herself in
  if (g.ventL && s2Room(g, 'balloonBoy') === VL) return S2IMG.vBB;        // lets himself in

  // 3. down the hallway — only if you are actually shining the light
  if (g.hallLight) {
    const inHall = n => s2InHall(s2Room(g, n)) && g.ai[n].leaveT <= 0;
    const foxy = inHall('wFoxy');
    if (foxy && inHall('mangle'))  return S2IMG.hMangleFoxy;
    if (foxy && inHall('wBonnie')) return S2IMG.hBonnieFoxy;
    if (foxy)                      return S2IMG.hWFoxy;
    if (g.golden2.where === 'hall') return S2IMG.hGolden;
    if (s2Room(g, 'toyFreddy') === HALL2) return S2IMG.hToyFreddy2;
    if (s2Room(g, 'toyFreddy') === HALL)  return S2IMG.hToyFreddy1;
    if (inHall('wFreddy'))  return S2IMG.hWFreddy;
    if (inHall('wBonnie'))  return S2IMG.hWBonnie;
    if (inHall('mangle'))   return S2IMG.hMangle;
    if (inHall('toyChica')) return S2IMG.hToyChica;
    return S2IMG.hall;
  }

  // 4. nobody there, just the light
  if (g.ventL) return S2IMG.ventL;
  if (g.ventR) return S2IMG.ventR;
  return S2IMG.idle;
}

function s2Render() {
  const g = G;
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  if (g.shake > 0) {
    const s = g.shake * 16;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }
  if (g.monitor) s2DrawMonitor(); else s2DrawOffice();
  ctx.restore();
  s2DrawHUD();
  if (g.fx > 0) {
    ctx.fillStyle = 'rgba(60,150,255,' + (g.fx * 0.30) + ')';
    ctx.fillRect(0, 0, W, H);
  }
  vign();
}

function s2DrawOffice() {
  const g = G;
  if (!drawCover(s2OfficeImage())) {            // art still decoding
    ctx.fillStyle = '#03050a'; ctx.fillRect(0, 0, W, H);
  }
  s2Button(S2_OFFICE.camLight, 'CAM LIGHT', g.camLight, !g.flashDead && g.flash > 0);
  s2MonitorTab();
  grain(0.02);
}

function s2Button(b, label, on, enabled) {
  ctx.save();
  if (on) { ctx.shadowColor = 'rgba(60,170,255,.9)'; ctx.shadowBlur = 24; }
  ctx.fillStyle = on ? '#0b3a68' : '#060a11';
  rr(b.x, b.y, b.w, b.h, 7); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = enabled ? (on ? '#4fb4ff' : '#17527f') : '#16202b';
  ctx.lineWidth = 3;
  rr(b.x, b.y, b.w, b.h, 7); ctx.stroke();
  ctx.fillStyle = enabled ? (on ? '#dcefff' : '#5f8fb5') : '#2b3a48';
  ctx.font = 'bold 17px Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, b.x + b.w / 2, b.y + b.h / 2 + 6);
  ctx.textAlign = 'left';
}

function s2MonitorTab() {
  const b = S2_OFFICE.tab;
  ctx.fillStyle = 'rgba(6,10,18,.92)';
  rr(b.x, b.y, b.w, b.h, 6); ctx.fill();
  ctx.strokeStyle = '#17527f'; ctx.lineWidth = 3;
  rr(b.x, b.y, b.w, b.h, 6); ctx.stroke();
  ctx.fillStyle = '#4a9ad4';
  ctx.font = 'bold 20px Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('▲  MONITOR  ▲', b.x + b.w / 2, b.y + 32);
  ctx.textAlign = 'left';
}

function s2DrawMonitor() {
  const g = G;
  const cam = S2_CAMS[g.cam];
  ctx.fillStyle = '#04070c'; ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.beginPath(); rr(0, 0, W, H, 10); ctx.clip();
  const gr = ctx.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, g.camLight ? '#1b2e42' : '#0b131d');
  gr.addColorStop(1, '#04070c');
  ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);

  // A camera with real art draws one plate and nothing else — the picture
  // already shows whoever is standing in the room.
  const plate = s2CamPlate(cam.id);
  if (plate && ready(plate)) {
    s2DrawPlate(plate);
  } else {
    // whoever is standing in this room. Balloon Boy is invisible in party rooms,
    // and Withered Foxy is never on camera at all.
    const here = S2_NAMES.filter(n => s2Room(G, n) === cam.id && G.ai[n].leaveT <= 0)
      .filter(n => !(n === 'balloonBoy' && ['1A', '2A', '3A', '4A'].includes(cam.id)))
      .filter(n => n !== 'wFoxy');
    const shown = g.camLight ? here : here.filter(n => !n.startsWith('w'));
    shown.forEach((n, k) => {
      const spread = shown.length > 1 ? (k - (shown.length - 1) / 2) * 260 : 0;
      drawChar(S2_LOOK[n], W / 2 + spread, H - 40, 0.85, g.camLight);
    });
  }

  grain(g.camSwapT > 0 ? 0.55 : 0.15);
  if (g.camSwapT > 0) {
    ctx.fillStyle = 'rgba(0,0,0,' + Math.min(0.75, g.camSwapT * 3) + ')';
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();

  ctx.strokeStyle = '#17527f'; ctx.lineWidth = 3;
  rr(0, 0, W, H, 10); ctx.stroke();

  // Below the flashlight and music box meters, which own x20-320 / y12-130. The
  // label used to sit right underneath them and was only invisible because the
  // feed behind it was a flat dark gradient — the moment a photo went in, CAM 1
  // and FLASHLIGHT were legibly printed on top of each other.
  ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(18, 140, 360, 62);
  ctx.fillStyle = '#3fa8ff';
  ctx.font = 'bold 34px Impact, sans-serif';
  ctx.fillText('CAM ' + cam.id, 32, 178);
  ctx.fillStyle = '#a4bccd';
  ctx.font = '15px Consolas, monospace';
  ctx.fillText(cam.name.toUpperCase(), 152, 177);

  s2DrawMap();
  s2Button(S2_OFFICE.camLight, 'CAM LIGHT', g.camLight, !g.flashDead && g.flash > 0);
  if (cam.id === '6') {
    s2DrawBoxFeed();
    s2Button(S2_OFFICE.wind, 'WIND MUSIC BOX', g.winding, true);
  }
  s2MonitorTab();
}

// Camera plates are 25:12 and the feed is 20:9, so they fill it and lose a
// sliver top and bottom rather than sitting in letterbox bars.
function s2DrawPlate(img) {
  const s = Math.max(W / img.naturalWidth, H / img.naturalHeight);
  const dw = img.naturalWidth * s, dh = img.naturalHeight * s;
  ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
}

function s2DrawBoxFeed() {
  const g = G;
  const b = S2_OFFICE.box;
  // The same threshold the Puppet reads, deliberately: the readout going red IS
  // the warning, so it must not be able to disagree with what she is doing.
  const low = g.box < S2_BOX_RED;
  ctx.fillStyle = 'rgba(6,14,24,.86)';
  rr(b.x, b.y, b.w, b.h, 8); ctx.fill();
  ctx.strokeStyle = low ? '#a8323c' : '#2a6ea8'; ctx.lineWidth = 3;
  rr(b.x, b.y, b.w, b.h, 8); ctx.stroke();

  ctx.fillStyle = low ? '#ff3b3b' : '#7fc4f0';
  ctx.font = '13px Consolas, monospace';
  ctx.fillText('MUSIC BOX', b.x + 14, b.y + 26);
  ctx.font = 'bold 30px Impact, sans-serif';
  ctx.fillStyle = low ? '#ff5b5b' : '#dceaf6';
  ctx.textAlign = 'right';
  ctx.fillText(Math.ceil(g.box) + '%', b.x + b.w - 14, b.y + 30);
  ctx.textAlign = 'left';

  const bw = b.w - 28, bx = b.x + 14, by = b.y + 40;
  ctx.fillStyle = '#07101a'; ctx.fillRect(bx, by, bw, 16);
  ctx.fillStyle = low ? '#ff2f2f' : '#3f9ede';
  ctx.fillRect(bx, by, bw * (g.box / 100), 16);
  ctx.strokeStyle = '#1d4e78'; ctx.lineWidth = 2;
  ctx.strokeRect(bx, by, bw, 16);
}

const S2_MAP = { x: 944, y: 150, w: 320, h: 290 };

function s2CamBtnRect(i) {
  const cols = 3, cw = 92, ch = 30, gap = 8;
  const c = i % cols, r = (i / cols) | 0;
  return { x: S2_MAP.x + 16 + c * (cw + gap), y: S2_MAP.y + 34 + r * (ch + gap), w: cw, h: ch };
}

function s2DrawMap() {
  const g = G;
  ctx.fillStyle = 'rgba(4,8,14,.88)';
  rr(S2_MAP.x, S2_MAP.y, S2_MAP.w, S2_MAP.h, 8); ctx.fill();
  ctx.strokeStyle = '#1d5f96'; ctx.lineWidth = 3;
  rr(S2_MAP.x, S2_MAP.y, S2_MAP.w, S2_MAP.h, 8); ctx.stroke();
  ctx.fillStyle = '#5f8fb5'; ctx.font = '12px Consolas, monospace';
  ctx.fillText('CAMERA MAP', S2_MAP.x + 14, S2_MAP.y + 22);

  S2_CAMS.forEach((c, i) => {
    const r = s2CamBtnRect(i);
    const on = i === g.cam;
    ctx.fillStyle = on ? '#0b3f6d' : '#070c12';
    rr(r.x, r.y, r.w, r.h, 5); ctx.fill();
    ctx.strokeStyle = on ? '#4fb4ff' : '#1a4a70';
    ctx.lineWidth = 2;
    rr(r.x, r.y, r.w, r.h, 5); ctx.stroke();
    ctx.fillStyle = on ? '#fff' : '#5f8fb5';
    ctx.font = 'bold 16px Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(c.id, r.x + r.w / 2, r.y + 22);
    ctx.textAlign = 'left';
  });
}

function s2DrawHUD() {
  const g = G;
  // The 6 AM card is the #ov-sixam DOM overlay and it covers the canvas
  // outright, so the HUD just stands down — exactly as Game 1's drawHUD does.
  // This used to call a drawSixAM() that was never written: the ReferenceError
  // came out of render() on the very frame the night was won, which killed the
  // requestAnimationFrame chain before updateEnding could ever run. `running`
  // stayed true, quitToMenu('nights') never fired, and the card sat there
  // forever. Nothing is drawn here on purpose; do not "restore" a draw call.
  if (g.ending === 'win') return;

  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.fillRect(W - 240, 12, 224, 84);
  ctx.font = 'bold 46px Impact, sans-serif';
  ctx.fillStyle = '#e6eef6';
  ctx.textAlign = 'right';
  ctx.fillText(hourLabel(Math.min(g.hour, 5)), W - 34, 68);
  ctx.font = '14px Consolas, monospace';
  ctx.fillStyle = '#8fa9bd';
  ctx.fillText('NIGHT ' + g.night, W - 34, 92);
  ctx.textAlign = 'left';

  // flashlight
  const dead = g.flashDead || g.flash <= 0;
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.fillRect(20, 12, 300, 60);
  ctx.font = '15px Consolas, monospace';
  ctx.fillStyle = dead ? '#ff3b3b' : '#a9c4d8';
  ctx.fillText(g.flashDead ? 'FLASHLIGHT DISABLED' : 'FLASHLIGHT', 34, 36);
  ctx.fillStyle = '#07101a'; ctx.fillRect(34, 46, 250, 16);
  ctx.fillStyle = dead ? '#54202a' : (g.flash < 25 ? '#ff8a24' : '#3f9ede');
  ctx.fillRect(34, 46, 250 * (g.flash / 100), 16);
  ctx.strokeStyle = '#1d4e78'; ctx.lineWidth = 2;
  ctx.strokeRect(34, 46, 250, 16);
  ctx.fillStyle = dead ? '#ff6b6b' : '#dceaf6';
  ctx.font = 'bold 20px Impact, sans-serif';
  ctx.fillText(Math.ceil(g.flash) + '%', 292, 61);

  // music box — the one thing that kills you while you are looking elsewhere
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.fillRect(20, 84, 300, 46);
  ctx.font = '15px Consolas, monospace';
  const boxLow = g.box < S2_BOX_RED;
  ctx.fillStyle = boxLow ? '#ff3b3b' : '#a9c4d8';
  ctx.fillText('MUSIC BOX', 34, 106);
  ctx.fillStyle = '#07101a'; ctx.fillRect(126, 94, 180, 16);
  ctx.fillStyle = boxLow ? '#ff2f2f' : '#3f9ede';
  ctx.fillRect(126, 94, 180 * (g.box / 100), 16);
  ctx.strokeStyle = '#1d4e78'; ctx.lineWidth = 2;
  ctx.strokeRect(126, 94, 180, 16);
}

// The mask lives on a DOM layer (see #s2mask): the put-on art is an animated
// WebP and canvas would freeze it on frame 0. It plays one 1.4s pass and then
// holds the still frame.
//
// Mechanically the mask counts as ON the instant you press SPACE, before the
// animation finishes — Withered Bonnie and Withered Freddy only give you one
// second, so a 1.4s put-on would make them unsurvivable.
let s2MaskAnimT = null, s2MaskSeq = 0;

function s2ShowMask(on) {
  const m = document.getElementById('s2mask');
  if (!m) return;
  clearTimeout(s2MaskAnimT); s2MaskAnimT = null;
  if (!on) { m.className = ''; m.style.backgroundImage = ''; return; }
  syncMask();
  // A fresh query string makes it a new resource, and a new resource always
  // starts on frame 0 — otherwise the second use opens mid-animation.
  m.style.backgroundImage = "url('" + animeUrl(S2_MASK_ANIM) + "?" + (++s2MaskSeq) + "')";
  m.className = 'on';
  // Keyed off the layer's own state rather than G.mask: if the mask came back
  // off in the meantime the layer is already hidden and there is nothing to swap.
  s2MaskAnimT = setTimeout(() => {
    if (m.classList.contains('on')) m.style.backgroundImage = "url('" + animeUrl(S2_MASK_STILL) + "')";
  }, S2_MASK_ANIM_MS);
}

/* --------------------------------------------------------------- input */

function s2SetMonitor(on) {
  const g = G;
  if (!g || g.ending) return;
  if (g.monitor === on) return;
  g.monitor = on;
  g.camSwapT = 0.26;
  if (on) { g.hallLight = g.ventL = g.ventR = false; Sound.staticOn(); }
  else    { g.winding = false; Sound.staticOff(); }
  Sound.blip();
}

function s2SetCam(i) {
  const g = G;
  if (!g || !g.monitor || g.ending) return;
  if (i < 0 || i >= S2_CAMS.length || i === g.cam) return;
  g.cam = i; g.camSwapT = 0.24;
  if (S2_CAMS[i].id !== '6') g.winding = false;
  Sound.blip();
}

// One flash off the battery per press. Charged here rather than in the update
// loop so a tap costs the same whether the frame it landed on was long or short.
function s2SpendFlash(g) {
  if (g.flashDead) return;
  g.flash = Math.max(0, g.flash - S2_FLASH_COST);
}

function s2Light(which, on) {
  const g = G;
  if (!g || g.ending) return;
  if (on && (g.flashDead || g.flash <= 0)) return;
  const key = which === 'hall' ? 'hallLight' : which === 'cam' ? 'camLight'
            : which === 'ventL' ? 'ventL' : 'ventR';
  if (g[key] === on) return;         // no state change, so nothing to charge for
  const wasLit = g.hallLight || g.ventL || g.ventR || g.camLight;

  if (which === 'hall' && on) {
    // every rising edge is one strobe flash toward sending Foxy back
    const a = g.ai.wFoxy;
    if (S2_PATHS.wFoxy[a.i] === HALL) { a.flashes++; a.flashT = 0; }
  }
  g[key] = on;

  if (on) {
    s2SpendFlash(g);
    if (!wasLit) g.flashHeld = 0;    // the holding clock starts with the first light
    Sound.blip();
  }
}

function s2MouseDown(p) {
  const g = G;
  if (g.monitor) {
    for (let i = 0; i < S2_CAMS.length; i++) if (inRect(p, s2CamBtnRect(i))) { s2SetCam(i); return; }
    if (S2_CAMS[g.cam].id === '6' && inRect(p, S2_OFFICE.wind)) { holding = 's2wind'; g.winding = true; return; }
    if (inRect(p, S2_OFFICE.camLight)) { holding = 's2cam'; s2Light('cam', true); return; }
    if (inRect(p, S2_OFFICE.tab)) { s2SetMonitor(false); return; }
    return;
  }
  if (inRect(p, S2_OFFICE.camLight)) { holding = 's2cam';   s2Light('cam', true);   return; }
  if (inRect(p, S2_OFFICE.ventL))    { holding = 's2ventL'; s2Light('ventL', true); return; }
  if (inRect(p, S2_OFFICE.ventR))    { holding = 's2ventR'; s2Light('ventR', true); return; }
  if (inRect(p, S2_OFFICE.hall))     { holding = 's2hall';  s2Light('hall', true);  return; }
  if (inRect(p, S2_OFFICE.tab))      { s2SetMonitor(true);  return; }
}

function s2MouseUp() {
  const g = G; if (!g) return;
  if (holding === 's2hall')  s2Light('hall', false);
  if (holding === 's2ventL') s2Light('ventL', false);
  if (holding === 's2ventR') s2Light('ventR', false);
  if (holding === 's2cam')   s2Light('cam', false);
  if (holding === 's2wind')  g.winding = false;
  holding = null;
}

function s2KeyDown(k, e) {
  const g = G;
  if (g.ending) return;
  if (k === ' ') { if (!g.mask) { g.mask = true; s2ShowMask(true); }
                   e.preventDefault(); return; }   // hold to wear
  if (k === 'q') { s2Light('ventL', true); return; }
  if (k === 'e') { s2Light('ventR', true); return; }
  if (k === 'f') { s2Light('hall',  true); return; }
  if (k === 'c') { s2Light('cam',   true); return; }
  if (k === 's' || k === 'arrowdown' || k === 'arrowup') {
    s2SetMonitor(!g.monitor); e.preventDefault(); return;
  }
  if (k >= '1' && k <= '9') { s2SetCam(parseInt(k, 10) - 1); return; }
  if (k === '0') { s2SetCam(9);  return; }
  if (k === '-') { s2SetCam(10); return; }
  if (k === '=') { s2SetCam(11); return; }
}

function s2KeyUp(k) {
  const g = G; if (!g) return;
  if (k === ' ') { g.mask = false; s2ShowMask(false); }
  if (k === 'q') s2Light('ventL', false);
  if (k === 'e') s2Light('ventR', false);
  if (k === 'f') s2Light('hall',  false);
  if (k === 'c') s2Light('cam',   false);
}

GAMES.s2 = {
  scare:  S2_SCARE,
  init:   night => s2Fresh(night),
  update: dt => s2Update(dt),
  render: () => s2Render(),
  onDown: p => s2MouseDown(p),
  onUp:   () => s2MouseUp(),
  onKey:  (k, e) => s2KeyDown(k, e),
  onKeyUp: k => s2KeyUp(k),
  onPause:  () => { s2ShowMask(false); const g = G; if (g) { g.mask = false; g.winding = false;
                    g.hallLight = g.ventL = g.ventR = g.camLight = false;
                    s2ClearMaskHolds(g); } },
  onResume: () => { if (G && G.monitor) Sound.staticOn(); }
};

