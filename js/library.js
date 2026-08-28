"use strict";
/* ==========================================================================
   LIBRARY
   Main menu -> "Library" -> an intro video -> the book. The book has three
   chapters on coloured tabs across the top: Characters (brown), Rewards (red)
   Extras (grey), Rewards (red) and Boss Levels (black, blood-red lettering).
   Characters and Extras share a shape — one entry per page, a small square
   portrait beside the words, and the arrow keys (or the arrows under the
   page) turn the pages of whichever of the two is open. Rewards and Boss
   Levels are empty on purpose until there is something to put in them.
   ========================================================================== */

/* The character entries. One object per character, in the order the pages
   turn. `img` is a small square picture (any size, it is cropped to a square)
   dropped in images/library/. `how` is the text beside it — plain text, or a
   little HTML if a line break or an <em> is wanted. Empty until the art and
   the descriptions arrive; add entries here and nothing else has to change.

     { name: 'Bonnie', img: 'images/library/bonnie.webp',
       how:  'Left side only. Check the left light; if he is there, shut the door.' }
*/
const LIBRARY_CHARS = [
  { name: 'Freddy Fazbear', img: 'images/library/freddy.webp',
    how: 'He leaves the stage on his own clock — he does not wait for Bonnie and Chica — but he never takes a ' +
         'step while your monitor is up. His path is the right side: <em>Show Stage &rarr; Dining Area &rarr; Kitchen ' +
         '&rarr; East Hall &rarr; East Hall Corner</em>. The Kitchen camera is dead; in there he is a sound, not a picture.<br><br>' +
         '<em>The laugh is him.</em> Every footstep in the building is anonymous; the laugh plays every time Freddy ' +
         'moves, and it is the one sound that tells you WHO moved.<br><br>' +
         '<em>He never stands in the doorway</em>, so the hall light will not show him. He waits in the East Hall Corner ' +
         '(<em>CAM 4B</em>) for ten to thirty seconds, then walks in through an open right door or gives up in silence. ' +
         'CAM 4B is the only way to know which. Once the laugh has reached the corner, <em>shut the right door</em> and ' +
         'watch 4B until he is gone.<br><br>' +
         'Run out of power and he is the one who comes: a dead office, then him in the left doorway for as long as the ' +
         'music box plays. When the box stops, so do you.' },

  { name: 'Bonnie', img: 'images/library/bonnie.webp',
    how: 'The first one moving, and the one who moves most. His path is the left side: ' +
         '<em>Show Stage &rarr; Backstage &rarr; Dining Area &rarr; West Hall &rarr; West Hall Corner</em>, ' +
         'and then your left door. He is the only one who goes through Backstage (<em>CAM 3</em>), so a body in that ' +
         'room is always him.<br><br>' +
         'Each move is a footstep — you only hear it with the monitor down. When the West Hall Corner (<em>CAM 2B</em>) ' +
         'has him, he is one room from you.<br><br>' +
         '<em>His weakness is the left door.</em> Hold the left hall light to see if he is standing in the doorway. ' +
         'If he is, shut the door: after about five seconds he gives up, gets knocked two rooms back, and it costs you ' +
         'a single point of power. Leave it open through those five seconds and the night is over. ' +
         'Nobody announces themselves on the way out, so it is the light or the cameras that tell you the doorway is clear.' },

  { name: 'Chica', img: 'images/library/chica.webp',
    how: 'The right side is hers: <em>Show Stage &rarr; Dining Area &rarr; Kitchen &rarr; East Hall &rarr; East Hall Corner</em>, ' +
         'and then your right door. <em>CAM 5</em>, the Kitchen, shows nothing but static — when she is in there you hear ' +
         'pots and pans instead of seeing her. That noise is your map.<br><br>' +
         'She walks the same halls as Freddy, and they never share a room: whoever gets there first holds it and the ' +
         'other one waits behind. So if the East Hall (<em>CAM 4A</em>) has one of them, the other is further back.<br><br>' +
         '<em>Her weakness is the right door.</em> Hold the right hall light and look; if she is in the doorway, shut it. ' +
         'Five seconds later she gives up, drops two rooms back, and it costs a point of power. Open door, five seconds, ' +
         'and she has you. She and Bonnie work the same way from opposite sides — the trick is not spending two doors ' +
         'when one hall is empty.' },

  { name: 'Foxy', img: 'images/library/foxy.webp',
    how: 'He does not walk a route. He lives behind the curtain in <em>Pirate Cove (CAM 1C)</em> and comes out in stages: ' +
         'curtain shut &rarr; peeking &rarr; most of the way out &rarr; gone. His song plays on the stage before he runs, ' +
         'and that is your last chance.<br><br>' +
         '<em>Watching the Cove stalls him, and staring reverses him.</em> Hold CAM 1C on him for six seconds and he backs ' +
         'up a whole stage; look away and the stare starts over. Check him often, but do not live on that camera — ' +
         'the monitor costs power, and the others are still walking.<br><br>' +
         'When the Cove is empty he is <em>sprinting the West Hall</em> — you have about three seconds. The screen ' +
         'flashes red, and that flash is the only warning he gives. <em>Shut the left door.</em> He slams into it, ' +
         'you lose five points of power, and he is sent all the way back behind the curtain. ' +
         'If that door is open when he arrives, nothing else you do matters.' },

  { name: 'Golden Freddy', img: 'images/library/golden.webp',
    how: 'Nights 4 and 5 only, and there is no path. He simply appears in the <em>West Hall Corner (CAM 2B)</em>. ' +
         'The only tell is a whisper — when you hear it, go and look.<br><br>' +
         '<em>You have five seconds to see him on CAM 2B.</em> Look at him in time and he waits; miss him and he lets ' +
         'himself into the office. Once he is in the room with you nothing works — no doors, no lights, no monitor — ' +
         'and he takes you when his sound ends.<br><br>' +
         '<em>The jammer is the only thing that sends him back.</em> Put the monitor DOWN and hold the jammer (J): ' +
         'somewhere between two and a half and five seconds of it, rolled fresh every visit, and he is gone. ' +
         'He leaves in silence, so raise the monitor and check 2B to be sure. The jammer burns a point of power every ' +
         'second and only counts with the monitor down — answering him costs you both the cameras and the power. ' +
         'He never shows up on 2B while Bonnie is standing there.' },

  /* ---- Game 2: The New Opening. No doors — the mask (hold SPACE), the vent
     lights (Q / E), the hallway light (F) and the music box on CAM 6. ---- */

  { name: 'Toy Bonnie', img: 'images/library/toy-bonnie.webp',
    how: 'His path: <em>Show Stage &rarr; Party Room 1 &rarr; Party Room 2 &rarr; Party Room 4 &rarr; the Right Vent</em>. ' +
         'A scrape from the ducts means somebody has climbed in — it is the same sound on either side, so it does not ' +
         'say who. CAM 2B shows him crawling.<br><br>' +
         '<em>He never walks into the office.</em> He shows his face at the mouth of the right vent, and only when you ' +
         'shine the right vent light (E) — an unlit vent looks empty whether he is there or not. He sits there in ' +
         'silence.<br><br>' +
         '<em>Weakness: the mask.</em> Put it on and hold it for four full seconds and he crawls back down the duct. ' +
         'Take it off early and nothing happens except the four seconds start over — he is on the far side of the ' +
         'grate, not over your desk. What kills you is <em>raising the monitor while he is in the mouth</em>. ' +
         'Never lift the cameras until the vent is clear.' },

  { name: 'Toy Chica', img: 'images/library/toy-chica.webp',
    how: 'Her path: <em>Show Stage &rarr; Main Hall &rarr; Party Room 2 &rarr; the hallway outside your office &rarr; ' +
         'Party Room 3 &rarr; the Left Vent</em>. She is the only toy who walks the hallway on her way round: light it ' +
         '(F) and you will see her standing in it before she doubles back to the vent.<br><br>' +
         '<em>She never walks into the office.</em> She shows her face at the mouth of the left vent, and only when you ' +
         'shine the left vent light (Q). No sound of her own — just the duct scrape when she climbs in.<br><br>' +
         '<em>Weakness: the mask.</em> Four full seconds of it and she crawls away. Pulling it off early only resets ' +
         'the four seconds. <em>Raising the monitor while she is in the mouth is what kills you</em>, so check Q ' +
         'before every trip to the cameras. Both mouths can be full at once — check both.' },

  { name: 'Toy Freddy', img: 'images/library/toy-freddy.webp',
    how: 'The last to leave the Show Stage. His path: <em>Show Stage &rarr; Dining Area &rarr; the hallway</em>, ' +
         'where he comes in two steps — far end, then right up close — <em>&rarr; and then into the office</em>. ' +
         'The hallway light (F) shows him at either depth.<br><br>' +
         '<em>He is the one toy who walks all the way in and shows his face in the room.</em> He only takes that last ' +
         'step while your face is in the monitor; he cannot walk in on a guard who is watching the room.<br><br>' +
         '<em>Weakness: the mask — but on a clock.</em> Once he is inside you have <em>two seconds</em> from the moment ' +
         'the monitor drops. Hiding in the cameras freezes the count; putting the mask on and holding it four full ' +
         'seconds sends him away. <em>Pulling the mask off early, with him in the room, is fatal</em> — he never left, ' +
         'and now he can see your face.' },

  { name: 'Mangle', img: 'images/library/mangle.webp',
    how: 'The long way round: <em>Kids Cove &rarr; Prize Counter &rarr; Dining Area &rarr; Main Hall &rarr; the hallway ' +
         '&rarr; the Right Vent</em>. The hallway light (F) shows her hanging there on the way past.<br><br>' +
         '<em>She is the only vent visitor who announces herself.</em> Her radio garble plays for as long as she is ' +
         'at the mouth of the right vent, lit or not — when you hear it, shine E and you will see her.<br><br>' +
         '<em>Weakness: the mask</em>, four full seconds, same as the other toys. But her punishment is different: ' +
         'raise the monitor while she is in the mouth and she does not kill you on the spot — <em>she lets herself ' +
         'in</em>. Then she hangs from the ceiling for thirty seconds, the mask no longer helps, and there is nothing ' +
         'to do but wait for her. The garble stopping is how you know she is already inside.' },

  { name: 'The Puppet', img: 'images/library/puppet.webp',
    how: 'No path, no cameras to catch her on, and the mask means nothing to her. She lives in the box at the ' +
         '<em>Prize Counter (CAM 6)</em>, and the only thing holding her in is the music box — which winds down on its own ' +
         'all night. Its melody plays only while you are watching CAM 6.<br><br>' +
         '<em>Weakness: a wound box.</em> Open CAM 6 and hold the wind button. Every time the meter drops into the ' +
         '<em>red</em> she climbs one step further out, and <em>nothing ever puts her back</em> — not winding to full, ' +
         'not the mask, not a quiet night. Five steps, and the sixth time it goes red she is out. Let it hit zero and ' +
         'she is out that instant, whatever step she was on.<br><br>' +
         'Once she is loose you have ten seconds, and nothing you do changes them. Keep the box out of the red and ' +
         'she never leaves it.' },

  { name: 'Balloon Boy ( BB )', img: 'images/library/bb.webp',
    how: 'His path: <em>Dining Area &rarr; Party Room 1 &rarr; Party Room 2 &rarr; Party Room 3 &rarr; the Left Vent</em>. ' +
         '<em>He laughs every time he moves</em>, even with your monitor up — he is the only one in the building who ' +
         'names himself. The laugh getting louder is him getting closer.<br><br>' +
         'He shows his face at the mouth of the left vent, under the left vent light (Q). ' +
         '<em>Weakness: the mask</em> — four full seconds and he crawls back the way he came.<br><br>' +
         '<em>He never kills you himself.</em> Raise the monitor while he is in the mouth and he lets himself in, and ' +
         'once he is in the room he never leaves: your flashlight is dead for the rest of the night — no vent lights, ' +
         'no hallway light — and he sits there giggling. Withered Foxy is only ever stopped by that light. ' +
         'Losing it to BB is how Foxy gets you.' },

  /* ---- Game 2, the withereds. They wake on Night 3 (Withered Foxy on Night 2)
     and arm while your face is in the monitor; the mask is the answer to all of
     them but Foxy, and pulling it off early with one of them inside is fatal. ---- */

  { name: 'Withered Bonnie', img: 'images/library/w-bonnie.webp',
    how: 'First out of <em>Parts &amp; Service</em> — the old crew leave that room in one order, Bonnie, then Chica, ' +
         'then Freddy. His path: <em>Parts &amp; Service &rarr; Main Hall &rarr; the hallway &rarr; Party Room 3 &rarr; ' +
         'inside the Left Vent</em>. The hallway light (F) catches him on the way past.<br><br>' +
         '<em>He never shows at the vent mouth.</em> The vent light will not find him: he stops deep inside the left ' +
         'duct and waits, and the scrape of him climbing in is the only warning you get.<br><br>' +
         'He arms while your face is in the monitor. <em>The moment the cameras come down you have one second.</em> ' +
         'Lifting them again stops the count, but every time they drop it starts over.<br><br>' +
         '<em>Weakness: the mask, instantly.</em> Drop the monitor, mask on, hold it four full seconds and he goes. ' +
         'Take it off early and he is standing over you — fatal.' },

  { name: 'Withered Chica', img: 'images/library/w-chica.webp',
    how: 'Second out of <em>Parts &amp; Service</em>, once Bonnie has gone. Her path: <em>Parts &amp; Service &rarr; ' +
         'Party Room 2 &rarr; Party Room 4 &rarr; inside the Right Vent</em>. She never walks the hallway, so the ' +
         'hallway light will not show her — the party-room cameras and CAM 2B are where you catch her.<br><br>' +
         '<em>She never shows at the vent mouth either.</em> Like Bonnie she stops deep inside the duct, and the ' +
         'climbing scrape is her only announcement. The right vent light finds nothing.<br><br>' +
         'She arms while your face is in the monitor. <em>Cameras down, one second.</em> Raising them again pauses ' +
         'it; every drop restarts it.<br><br>' +
         '<em>Weakness: the mask, instantly.</em> Four full seconds of it sends her back down. Pull it off early ' +
         'with her in the room and she takes you.' },

  { name: 'Withered Foxy', img: 'images/library/w-foxy.webp',
    how: 'Awake from Night 2. His path is two rooms long: <em>Parts &amp; Service &rarr; the hallway</em>, and he ' +
         'goes no further. He is only ever seen under the hallway light (F).<br><br>' +
         '<em>The mask means nothing to him.</em> Once he is in the hallway a clock runs while the hall is dark: ' +
         '<em>eight seconds</em> of darkness and he is on you. Holding the light on him freezes that clock — at a ' +
         'flash a second off your battery — but holding does not send him anywhere.<br><br>' +
         '<em>Weakness: the strobe.</em> Tap the hallway light <em>ten times</em>, fast — more than a second and a ' +
         'half between taps and the count wipes back to zero. Ten flashes and he is knocked back to Parts &amp; ' +
         'Service for a while. Holding and tapping cannot be mixed: a light held too long resets the count too.<br><br>' +
         'Lose your flashlight to Balloon Boy and there is nothing left that stops him.' },

  { name: 'Withered Freddy', img: 'images/library/w-freddy.webp',
    how: 'Last out of <em>Parts &amp; Service</em>, after Bonnie and Chica. His path: <em>Parts &amp; Service &rarr; ' +
         'Main Hall &rarr; the hallway</em> — and then he never settles, drifting back and forth between the ' +
         'hallway and <em>Party Room 1</em> for the rest of the night. The hallway light (F) shows him when he is ' +
         'out there.<br><br>' +
         '<em>He shows his face in the room.</em> He arms while your face is in the monitor, wherever he is standing, ' +
         'and <em>the moment the cameras come down you have one second</em> before he is on you. Lifting them again ' +
         'stops the count; every drop restarts it.<br><br>' +
         '<em>Weakness: the mask.</em> Cameras down, mask on, four full seconds, and he backs off. Pull it off early ' +
         'and he never left — fatal. Leaning on the cameras is the safe place to hide from him, not the mask.' },

  { name: 'Withered Golden Freddy', img: 'images/library/w-golden.webp',
    how: '<em>Night 6 only.</em> No path — he only ever appears while your face is in the monitor, and the whisper is ' +
         'the only tell. He picks one of two places:<br><br>' +
         '<em>In the office:</em> the clock starts when you drop the cameras and find him there — one second. ' +
         'Raise the monitor again with him in the room and he takes you.<br>' +
         '<em>In the hallway:</em> nothing starts until you shine the hallway light on him. He will stand out there ' +
         'as long as it takes; the moment you light him up you have the same one second, and letting the light go ' +
         'does not buy it back.<br><br>' +
         '<em>Weakness: the mask, wherever he stands.</em> Four full seconds and he is gone for a while. Pulling it ' +
         'off early is fatal in the hallway just as it is in the office — he gets no allowance for having walked ' +
         'nowhere.' },

  /* ---- Game 3: Fazbear Frights. One killer and six phantoms. The lure (A) on
     the camera BEHIND him pushes Springtrap back; vents seal with V on the vent
     board (M); the maintenance panel (T) reboots a failed system. ---- */

  { name: 'Phantom Balloon Boy ( BB )', img: 'images/library/p-bb.webp',
    how: 'He cannot kill you. He turns up on <em>any camera at all</em> — the main board or the vent board — and ' +
         'waits to be stared at.<br><br>' +
         '<em>Looking at him for one full second is the mistake.</em> Do that and he screams in your face, throws ' +
         'you out of the monitor, and <em>takes the AUDIO system down</em>: the lure does nothing until you reboot ' +
         'it (T, then AUDIO — five seconds with your eyes off the cameras). Every second of that is a free walk for ' +
         'Springtrap.<br><br>' +
         '<em>Weakness: switch away.</em> See him and change camera inside that second and he simply goes. Never ' +
         'seen at all, he gives up on his own after twelve seconds. The one thing you must not do is sit on the ' +
         'feed he is standing in.' },

  { name: 'Phantom Foxy', img: 'images/library/p-foxy.webp',
    how: 'He cannot kill you. He only ever appears <em>in the office</em>, and only while you are looking at the ' +
         'room — never while your monitor is up.<br><br>' +
         '<em>Looking at him is harmless. Touching him is not.</em> The moment your pointer crosses him he screams, ' +
         'and <em>the VIDEO system goes down</em>: every feed turns to static. The map still works, so you can still ' +
         'change camera — you just cannot see anything on it, which means you cannot see where to aim the lure. ' +
         'Reboot it from the panel (T, VIDEO, five seconds).<br><br>' +
         '<em>Weakness: keep the mouse off him.</em> He stands in the room for six seconds and then leaves on his ' +
         'own. A mouse that has not moved since he appeared is safe — only a pointer you drag across him counts.' },

  { name: 'Phantom Freddy', img: 'images/library/p-freddy.webp',
    how: 'He cannot kill you. He comes only while you are looking at the office, and the <em>whisper</em> is his ' +
         'one warning — hear it and move.<br><br>' +
         '<em>You have one second to get the monitor up.</em> Any camera will do; it is the raising that answers ' +
         'him, not where it lands. Too slow and he screams, throws you back into the room, and <em>takes ' +
         'VENTILATION down</em>: the office warps and doubles, and reading the window and the doorway — the two ' +
         'things that tell you where Springtrap is when he is closest — becomes real work until you reboot it ' +
         '(T, VENTILATION, five seconds).<br><br>' +
         '<em>Weakness: reflexes.</em> Whisper, monitor, done. He is the reason you do not linger in the office ' +
         'with your hands off the tablet.' },

  { name: 'Phantom Mangle', img: 'images/library/p-mangle.webp',
    how: 'She cannot kill you and she breaks nothing. She hangs in <em>the vent cameras, or CAM 4 — the Attraction ' +
         'Hall</em>, and nowhere else.<br><br>' +
         '<em>One second of looking at her</em> and she is in the office with you for <em>twenty seconds</em>, ' +
         'screaming her radio garble over everything. No plate, no system error — she is simply twenty seconds of ' +
         'noise you have to keep working through, and she throws you out of the monitor to start it. Twenty ' +
         'seconds is most of a room for Springtrap.<br><br>' +
         '<em>Weakness: switch away.</em> Change camera inside that first second and she goes. Left alone she ' +
         'gives up after twelve. Since she likes the vent board, check it in quick glances rather than long ' +
         'stares — that is where you need to be when he goes into the ducts.' },

  { name: 'Phantom Chica', img: 'images/library/p-chica.webp',
    how: 'She cannot kill you, but she is the worst of the six. She appears in one place only: <em>CAM 7, the ' +
         'Arcade</em>, in the picture itself.<br><br>' +
         '<em>She must be CLICKED, not looked away from.</em> Two seconds on that camera without clicking her, ' +
         'or switching off it without having clicked, and she screams — and <em>all three systems fail at ' +
         'once</em>: no picture, no lure, and the office warping. The full reboot (T, then ALL) takes twelve ' +
         'seconds, with Springtrap walking the whole time.<br><br>' +
         '<em>Weakness: click her the instant you see her.</em> One click anywhere on the feed while she is on ' +
         'it and she is gone. Treat CAM 7 as a room you enter clicking.' },

  { name: 'Phantom Puppet', img: 'images/library/p-puppet.webp',
    how: 'She cannot kill you and she breaks nothing — she takes the screen instead. She appears in one place: ' +
         '<em>CAM 8, the Puppet Display</em>, in the picture.<br><br>' +
         '<em>Like Chica, she must be CLICKED.</em> Two seconds on her camera without a click, or leaving it ' +
         'without one, and her head fills the screen for <em>ten seconds</em> with no input at all — no cameras, ' +
         'no lure, no seals, nothing. Whatever Springtrap does in those ten seconds, he does unanswered, and if ' +
         'he was already close that is the night.<br><br>' +
         '<em>Weakness: click her the instant you see her.</em> One click anywhere on the feed while she is on ' +
         'it and she is gone. Never leave CAM 8 without having clicked.' },

  { name: 'Springtrap', img: 'images/library/springtrap.webp',
    how: '<em>The only one in the building who can kill you.</em> He starts at <em>CAM 10, the Entrance</em>, and ' +
         'walks the cameras down in order — 10, 9, 8, 7, 6, 5, 4, 3, 2 — two steps to cross each room. Off CAM 2 ' +
         'he is outside your <em>window</em> for fifteen seconds, then in the <em>Office Hall (CAM 1)</em> for ' +
         'thirty, then the doorway for twenty, and then you.<br><br>' +
         '<em>Weakness: the audio lure (A), played on the camera ONE BEHIND him</em> — CAM 10 when he is on 9; ' +
         'CAM 2 when he is at the window. It pulls him one step back; it has a cooldown and a use limit, and it is ' +
         'the whole fight. <em>Nothing reaches him on CAM 1.</em> Once he is there the night is a clock.<br><br>' +
         'At cameras 10, 9, 8, 5 and 2 he may take a <em>vent</em> instead — you hear him climb in. Find it on the ' +
         'vent board (M) and seal it (V) before the timer runs out: five seconds on Nights 1–3, three after. ' +
         'Only one vent seals at a time. The Entrance and Hall Junction vents come out on you — miss those and ' +
         'it is over.' },

  /* ---- Game 4: Bad Dreams. A bedroom: left door, right door, closet ahead,
     bed behind, and you face ONE of them (arrow keys). D shuts the door you
     face, SPACE/F is the flashlight, TAB the house cameras. ---- */

  { name: 'Nightmare Freddy', img: 'images/library/n-freddy.webp',
    how: 'He walks the whole house, front to back: <em>Front Yard &rarr; Back Yard &rarr; Side Of House &rarr; Front ' +
         'Door &rarr; Kitchen &rarr; Basement &rarr; Living Room &rarr; Second Floor</em> — every camera in order, ' +
         'though he steps straight past the Side Of House without ever showing on it. A camera you are watching ' +
         'freezes whoever is on it.<br><br>' +
         '<em>He never comes to a door.</em> The moment he steps off the Second Floor (CAM 1) he is on you, and ' +
         'nothing pushes him then. <em>Weakness: ten quick clicks on the camera he is standing in</em> push him ' +
         'one room back up the house. Find him early and keep him far away.<br><br>' +
         '<em>He is also why you cannot hide behind a shut door.</em> Leave a hall door shut for more than three ' +
         'seconds and he comes through it. Shut, then open — always. The small ones on the bed are his too: ' +
         'see the Freddles.' },

  { name: 'Nightmare Bonnie', img: 'images/library/n-bonnie.webp',
    how: 'The left side is his: <em>Side Of House &rarr; Front Door &rarr; Living Room &rarr; Second Floor &rarr; ' +
         'the left hall</em>. You see him in the hall for one second when he arrives, and then the hall looks empty ' +
         'whether he is in it or not.<br><br>' +
         '<em>The flashlight is two different things.</em> Deep in the hall — his first four seconds — light drives ' +
         'him away. Then he is AT the door, and <em>the breathing starts</em>. From there a light in his face is ' +
         'how you die, and seven seconds away from that door is how he walks in.<br><br>' +
         '<em>Weakness: the breathing, and the door.</em> Hear it on the left, face the door and shut it (D): he ' +
         'gives up in three seconds. Then open it — a door held shut longer than three seconds is Freddy\'s way in. ' +
         'Standing at his door freezes him; only leaving it lets him move.' },

  { name: 'Nightmare Chica', img: 'images/library/n-chica.webp',
    how: 'The right side is hers, the long way: <em>Side Of House &rarr; Back Yard &rarr; Front Yard &rarr; ' +
         'Kitchen &rarr; Living Room &rarr; Second Floor &rarr; the right hall</em>. In the Kitchen you hear her ' +
         'rather than see her. One second in the hall on arrival, then invisible.<br><br>' +
         'Same rules as Bonnie, mirrored: <em>deep in the hall the light sends her off; at the door the light ' +
         'kills</em>. The breathing is the only thing that tells you which she is — no breathing, flash; breathing, ' +
         'never flash.<br><br>' +
         '<em>Weakness: shut the right door on the breathing</em> (face right, D). She gives up in three seconds; ' +
         'open it again before Freddy takes the shut door as an invitation. Seven seconds with nobody at her ' +
         'door and she comes in on her own. Learn the two halls by ear, because you can only face one.' },

  { name: 'Nightmare Foxy', img: 'images/library/n-foxy.webp',
    how: 'His path: <em>Front Yard &rarr; Living Room &rarr; Basement</em>, and then whichever hall he feels like — ' +
         'a second in the doorway, then he vanishes into it. He never breathes; the breathing is only ever ' +
         'Bonnie or Chica.<br><br>' +
         '<em>He cannot touch you from a hall.</em> Light him there and he is sent all the way back to the Front ' +
         'Yard. Standing at that doorway freezes him where he is.<br><br>' +
         '<em>Ignore him for eight seconds and he is in the closet</em>, and the closet is where the light stops ' +
         'working. <em>Weakness there: shut the closet doors</em> (face the closet, D) and he is put back where he ' +
         'came from. Leave him in an open closet for twenty-two seconds and he comes out for you. Check the ' +
         'closet whenever a hall went quiet without a fight.' },

  { name: 'Nightmare Mangle', img: 'images/library/n-mangle.webp',
    how: 'Her path: <em>Front Yard &rarr; Back Yard &rarr; Side Of House &rarr; Kitchen &rarr; Living Room &rarr; ' +
         'Second Floor &rarr; the right hall</em>. She has the Side Of House to herself — nobody shares that camera ' +
         'with her.<br><br>' +
         '<em>One time in three she skips the walk</em>: leaving the Back Yard she comes through a window straight ' +
         'into the right hall. You hear the glass. Either way, in the right hall <em>the light sends her back to the ' +
         'Front Yard</em> — she never breathes, so a light on the right is safe when it is her.<br><br>' +
         'Take the long way and get ignored for eight seconds and <em>she is in the closet</em>, where the light ' +
         'does nothing. <em>Weakness there: shut the closet doors.</em> Twenty-two seconds in an open closet and ' +
         'she takes you. The window route never goes to the closet — it waits in the hall for the light or the door.' },

  { name: 'Nightmarionne', img: 'images/library/nightmarionne.webp',
    how: 'Rare, late, and built to punish every habit this house teaches. A whisper, and she is in one of four ' +
         'places:<br><br>' +
         '<em>On the bed:</em> a five-second countdown that only the light pauses. Ten flashes send her away.<br>' +
         '<em>Left hall:</em> ten flashes, the light pausing her clock — but <em>shut the left door on her and you ' +
         'die</em>. The one time the door is the wrong answer.<br>' +
         '<em>Right hall:</em> the reverse. <em>The second flash of light kills you.</em> Shut the right door and ' +
         'she goes; do nothing and she takes fourteen seconds to come in.<br>' +
         '<em>Closet:</em> only shutting the closet doors moves her. Twenty-two seconds open and she is out.<br><br>' +
         '<em>Weakness: knowing which side she is on.</em> Left hall, light. Right hall, door. Never the other ' +
         'way round.' },

  { name: 'Nightmare Fredbear', img: 'images/library/n-fredbear.webp',
    how: 'He arrives late in the night, and takes the short way: <em>Back Yard &rarr; Living Room &rarr; Basement ' +
         '&rarr; Second Floor</em>. He owns the yard, the basement and the landing — nobody else walks into a room ' +
         'he is standing in. Then he can turn up <em>anywhere</em>: either hall, the closet, or the bed behind ' +
         'you.<br><br>' +
         '<em>In a hall: shut the door.</em> It is the only thing that moves him, and you have seven seconds ' +
         'before he comes in. No breathing — he is not Bonnie or Chica.<br><br>' +
         '<em>In the closet or on the bed: ten flashes.</em> Tap the light on him ten times and he is gone. In ' +
         'the closet, shutting its doors on him counts too. Leave him twenty-two seconds and he takes you. He ' +
         'is the one who makes you check the bed for something bigger than a Freddle.' },

  { name: 'Freddles', img: 'images/library/freddles.webp',
    how: 'The little ones. They belong to Nightmare Freddy and they gather <em>on the bed behind you</em>, one at ' +
         'a time, with a whisper for each. They only gather while Freddy is awake that hour.<br><br>' +
         '<em>When the third one lands you have under two seconds.</em> That is the whole rule: one or two on the ' +
         'bed are a warning, three are a clock.<br><br>' +
         '<em>Weakness: the flashlight, held.</em> Face the bed and keep the light on them for <em>two full ' +
         'seconds</em> and they burn off — you hear them go. A tap does nothing; it has to be held. Looking away ' +
         'pauses the burn rather than losing it, so a glance at a door does not cost you the whole two seconds, ' +
         'and the kill clock only runs while the light is NOT on them. Check the bed on every pass; a bed you ' +
         'never look at is a bed that fills up.' }
];

/* The Extras chapter: the bonus characters. Same shape as LIBRARY_CHARS, its
   own list so the page counter and the arrows count only these. Today that is
   the two Custom Night exclusives (custom.js), in the order the pages turn. */
const LIBRARY_EXTRAS = [
  { name: 'Endo 01', img: 'images/library/x-endo.webp',
    how: 'The bare endoskeleton — the frame that goes inside every suit, walking around without one. ' +
         '<em>Custom Night only.</em> He has no place on the stage: turn his dial up and he simply <em>appears</em> ' +
         'in Backstage (<em>CAM 3</em>), up off the table. His path is the left side: ' +
         '<em>Backstage &rarr; West Hall &rarr; West Hall Corner</em>, one room at a time on the same clock as the ' +
         'walkers, and every step is an anonymous footstep like everyone else&#39;s.<br><br>' +
         '<em>He does not kill you. He takes your doors.</em> At the West Hall Corner (<em>CAM 2B</em>) he stands ' +
         'for eight seconds and then the left door decides. Shut, and he is gone — not back to Backstage, gone from ' +
         'the building entirely, and he has to appear all over again from the start. Open, and he walks into the ' +
         'office for good: both button panels vanish, the doors roll up, the lights die, and A, D, Q and E answer ' +
         'nothing for the rest of the night. Everyone else still comes.<br><br>' +
         '<em>He never stands in a doorway</em>, so the hall light will not find him — the cameras are the only ' +
         'warning. While he is loose the Backstage table sits bare on CAM 3: an empty table is the tell that he is ' +
         'already in the halls. He will not step into a corner someone else is holding, and nobody steps into his.' },

  { name: 'Sparky the Dog', img: 'images/library/x-sparky.webp',
    how: 'The fourth animatronic nobody was supposed to find. For years he was a story — a dog in the back room ' +
         'that a few people swore they had seen. <em>Custom Night only</em>, and here he is real.<br><br>' +
         'Like Endo 01 he has no start: on his dial he <em>appears</em> in Backstage (<em>CAM 3</em>) and then picks ' +
         'a side at random. <em>West Hall &rarr; West Hall Corner</em> or <em>East Hall &rarr; East Hall Corner</em> ' +
         '— he can strike from either door, so a footstep from him tells you nothing about which. The cameras do.<br><br>' +
         'At a corner (<em>CAM 2B</em> or <em>CAM 4B</em>) he stands for ten seconds, then that side&#39;s door ' +
         'decides. Shut, and it sends him home to Backstage to try again. Open, and he walks into the office and ' +
         '<em>stands there with you</em>. Nothing sends him out — no door, no light, no jammer. Forty-five seconds ' +
         'later he takes you.<br><br>' +
         '<em>He never stands in a doorway</em>, so the hall lights will not show him. His picture wins every camera ' +
         'he is in; the others walk through the room he is standing in unseen and carry on. Find him on the cameras, ' +
         'work out which hall, and have that door shut before his ten seconds are up.' }
];

let libChapter = 'chars';
// One page index per paged chapter, so flipping through Extras does not lose
// your place in Characters.
const libIdx = { chars: 0, extras: 0 };

/* The two paged chapters, and the element ids each one renders into. */
const LIB_PAGED = {
  chars:  { list: LIBRARY_CHARS,  p: 'char'  },
  extras: { list: LIBRARY_EXTRAS, p: 'extra' }
};

/* ---- opening ------------------------------------------------------------ */

// The Library button plays the intro first; the book comes up when the clip
// ends. Click, SPACE, ENTER or ESC on the clip cuts straight to the book, and
// so does a clip that fails to load or is refused autoplay — the video must
// never be able to strand the player on a black screen.
function openLibraryIntro() {
  Sound.ctx(); Sound.blip();
  show('library-intro');
  document.body.classList.add('clip');       // lighter CRT overlays (style.css)
  const v = $('#libraryVideo');
  v.onended = v.onerror = () => openLibrary();
  try { v.currentTime = 0; } catch (e) {}
  const p = v.play();
  if (p && p.catch) p.catch(() => { if (isLibraryIntro()) openLibrary(); });
}

function openLibrary() {
  document.body.classList.remove('clip');
  const v = $('#libraryVideo');
  v.onended = v.onerror = null;
  try { v.pause(); } catch (e) {}
  for (const k in LIB_PAGED) libIdx[k] = Math.min(libIdx[k], Math.max(0, LIB_PAGED[k].list.length - 1));
  setChapter(libChapter);
  show('library');
}

const isLibraryIntro = () => $('#screen-library-intro').classList.contains('active');
const isLibrary      = () => $('#screen-library').classList.contains('active');

/* ---- chapters ----------------------------------------------------------- */

function setChapter(name) {
  libChapter = name;
  $$('#libraryTabs .tab').forEach(t => t.classList.toggle('on', t.dataset.chapter === name));
  $$('#screen-library .page').forEach(p => p.classList.toggle('on', p.id === 'chapter-' + name));
  if (LIB_PAGED[name]) renderPaged(name);
}

/* ---- the paged chapters (Characters, Extras) ---------------------------- */

function renderPaged(name) {
  const { list, p } = LIB_PAGED[name];
  const n = list.length, i = libIdx[name];
  const entry = $('#' + p + 'Entry'), empty = $('#' + p + 'Empty');
  entry.style.display = n ? '' : 'none';
  empty.style.display = n ? 'none' : '';
  $('#' + p + 'Page').textContent = n ? (i + 1) + ' / ' + n : '';
  $('#' + p + 'Prev').disabled = $('#' + p + 'Next').disabled = n < 2;
  if (!n) return;
  const c = list[i];
  $('#' + p + 'Name').textContent = c.name || '';
  $('#' + p + 'How').innerHTML = c.how || '';
  const im = $('#' + p + 'Img');
  im.style.backgroundImage = c.img ? "url('" + c.img + "')" : 'none';
}

// Turn the page of the chapter that is open; a chapter with no pages ignores it.
function libStep(d) {
  const ch = LIB_PAGED[libChapter];
  if (!ch) return;
  const n = ch.list.length;
  if (n < 2) return;
  libIdx[libChapter] = (libIdx[libChapter] + d + n) % n;
  Sound.blip();
  renderPaged(libChapter);
}
const renderChar = () => renderPaged('chars');   // the old names, for anything still calling them
const charStep   = libStep;

/* ---- wiring ------------------------------------------------------------- */

$('#libraryBtn').addEventListener('click', openLibraryIntro);
$('#libraryVideo').addEventListener('click', () => { if (isLibraryIntro()) openLibrary(); });
$$('#libraryTabs .tab').forEach(t => t.addEventListener('click', () => {
  Sound.blip(); setChapter(t.dataset.chapter);
}));
$('#charPrev').addEventListener('click',  () => libStep(-1));
$('#charNext').addEventListener('click',  () => libStep(1));
$('#extraPrev').addEventListener('click', () => libStep(-1));
$('#extraNext').addEventListener('click', () => libStep(1));

// The game's own keydown handler (game1.js) ignores everything while no night
// is running, so the book's keys live here and only answer on its screens.
window.addEventListener('keydown', e => {
  const k = e.key;
  if (isLibraryIntro()) {
    if (k === ' ' || k === 'Enter' || k === 'Escape') { e.preventDefault(); openLibrary(); }
    return;
  }
  if (!isLibrary()) return;
  if (k === 'ArrowLeft'  || k === 'ArrowUp')   { e.preventDefault(); libStep(-1); }
  if (k === 'ArrowRight' || k === 'ArrowDown') { e.preventDefault(); libStep(1); }
  if (k === 'Escape') { Sound.blip(); show('main'); }
});
