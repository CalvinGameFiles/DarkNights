"use strict";
/* ----------------------------------------------------------------- audio */

const Sound = (function () {
  let ac = null, master = null;
  const loops = {};

  function ctx() {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ac = new AC();
      master = ac.createGain();
      master.gain.value = 0.85;
      master.connect(ac.destination);
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }

  let noiseBuf = null;
  function noise() {
    const c = ctx(); if (!c) return null;
    if (!noiseBuf) {
      noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return noiseBuf;
  }

  function tone(freq, dur, type, vol, slideTo) {
    const c = ctx(); if (!c) return;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, c.currentTime);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), c.currentTime + dur);
    g.gain.setValueAtTime(0.0001, c.currentTime);
    g.gain.exponentialRampToValueAtTime(vol || 0.2, c.currentTime + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
    o.connect(g); g.connect(master);
    o.start(); o.stop(c.currentTime + dur + 0.05);
  }

  function burst(dur, cut, vol, type) {
    const c = ctx(); if (!c) return;
    const b = noise(); if (!b) return;
    const s = c.createBufferSource(); s.buffer = b;
    const f = c.createBiquadFilter(); f.type = type || 'lowpass'; f.frequency.value = cut;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(); s.stop(c.currentTime + dur + 0.05);
  }

  // Named continuous loops so callers can just say on/off.
  function loopOn(name, build) {
    if (loops[name]) return;
    const c = ctx(); if (!c) return;
    loops[name] = build(c, master);
  }
  function loopOff(name) {
    const L = loops[name]; if (!L) return;
    delete loops[name];
    try {
      L.gain.gain.cancelScheduledValues(ac.currentTime);
      L.gain.gain.setValueAtTime(L.gain.gain.value, ac.currentTime);
      L.gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.14);
      L.nodes.forEach(n => { try { n.stop(ac.currentTime + 0.2); } catch (e) {} });
    } catch (e) {}
  }

  function fanOn() {
    loopOn('fan', (c, out) => {
      const s = c.createBufferSource(); s.buffer = noise(); s.loop = true;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 340; f.Q.value = 0.8;
      const g = c.createGain(); g.gain.value = 0.055;
      const lfo = c.createOscillator(); lfo.frequency.value = 11;
      const lg = c.createGain(); lg.gain.value = 0.020;
      lfo.connect(lg); lg.connect(g.gain);
      s.connect(f); f.connect(g); g.connect(out);
      s.start(); lfo.start();
      return { gain: g, nodes: [s, lfo] };
    });
    loopOn('room', (c, out) => {
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = 47;
      const g = c.createGain(); g.gain.value = 0.075;
      o.connect(g); g.connect(out); o.start();
      return { gain: g, nodes: [o] };
    });
  }
  function fanOff() { loopOff('fan'); loopOff('room'); }

  function staticOn() {
    loopOn('static', (c, out) => {
      const s = c.createBufferSource(); s.buffer = noise(); s.loop = true;
      const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1600;
      const g = c.createGain(); g.gain.value = 0.045;
      s.connect(f); f.connect(g); g.connect(out); s.start();
      return { gain: g, nodes: [s] };
    });
  }
  function staticOff() { loopOff('static'); }

  function lightOn() {
    loopOn('light', (c, out) => {
      const o = c.createOscillator(); o.type = 'square'; o.frequency.value = 118;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 800;
      const g = c.createGain(); g.gain.value = 0.030;
      o.connect(f); f.connect(g); g.connect(out); o.start();
      return { gain: g, nodes: [o] };
    });
  }
  function lightOff() { loopOff('light'); }

  function jamOn() {
    loopOn('jam', (c, out) => {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 92;
      const o2 = c.createOscillator(); o2.type = 'square'; o2.frequency.value = 61;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1100;
      const g = c.createGain(); g.gain.value = 0.085;
      const lfo = c.createOscillator(); lfo.frequency.value = 26;
      const lg = c.createGain(); lg.gain.value = 0.05;
      lfo.connect(lg); lg.connect(g.gain);
      o.connect(f); o2.connect(f); f.connect(g); g.connect(out);
      o.start(); o2.start(); lfo.start();
      return { gain: g, nodes: [o, o2, lfo] };
    });
  }
  function jamOff() { loopOff('jam'); }

  function allOff() { ['fan','room','static','light','jam'].forEach(loopOff); }

  // one-shots
  const doorMove = () => { burst(0.32, 420, 0.55); tone(70, 0.30, 'square', 0.28, 40); };
  const blip     = () => { burst(0.09, 5200, 0.30, 'highpass'); tone(880, 0.05, 'square', 0.05); };
  const bang     = () => { burst(0.5, 260, 0.75); tone(52, 0.45, 'square', 0.35, 32); };
  const step     = () => { burst(0.16, 300, 0.28); };
  const powerOut = () => { tone(300, 1.5, 'sawtooth', 0.30, 34); burst(1.2, 500, 0.30); };
  const whisper  = () => { burst(1.1, 2400, 0.10, 'bandpass'); };
  const chime = () => {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
      setTimeout(() => tone(f, 0.85, 'triangle', 0.22), i * 150));
  };

  // The screams and the long power-out cues are real files on disk; keep one
  // <audio> per file and rewind on reuse.
  const cache = {};
  const held = new Set();          // paused by the pause menu, waiting to resume
  function el(f) {
    let a = cache[f];
    if (!a) { a = cache[f] = new Audio(f); a.preload = 'auto'; a.volume = 1.0; }
    return a;
  }
  function play(f, onEnd) {
    try {
      const a = el(f);
      a.onended = onEnd || null;   // one handler per file, replaced every play
      a.currentTime = 0;
      const p = a.play();
      // A blocked play never fires 'ended', so callers that time against a file
      // keep their own backstop rather than stalling here.
      if (p && p.catch) p.catch(() => {});
      return a;
    } catch (e) { return null; }
  }
  const scream = f => play(f);

  // How long a file REALLY is, decoded rather than reported. A VBR ogg's
  // .duration is a bitrate guess until the file has been played through, and
  // the <audio> element inherits that lie in a second, less obvious form: it
  // goes on reporting itself as playing well after the sound has stopped,
  // because it does not know where the stream ends until it gets there. On the
  // scream that gap is over a second, which is a second of a jumpscare plate
  // held up in silence. Decoding the buffer once at load time settles it before
  // anything needs to time against it; until that resolves this reads 0 and
  // callers fall back to whatever the element says.
  const realLen = {};
  function measure(f) {
    if (f in realLen) return;
    realLen[f] = 0;                                  // in flight
    const c = ctx(); if (!c) { delete realLen[f]; return; }
    fetch(f).then(r => r.arrayBuffer()).then(b => c.decodeAudioData(b))
      .then(buf => { realLen[f] = buf.duration; })
      .catch(() => { delete realLen[f]; });          // let a later load retry
  }
  const trueSecs = f => realLen[f] || 0;
  const load = f => { measure(f); return el(f); };
  /* Per-file mix. el() opens everything at 1.0, which is only right while no two
     files have to be heard at the same time — the moment one is a bed under
     another, whichever was mastered louder wins by accident rather than by
     choice. Set once at load and it sticks: the same cached <audio> is reused
     for the life of the page, and neither stopFiles nor holdFiles touches volume.
     Sound is what the file is; level is what it is worth. */
  const level = (f, v) => { el(f).volume = Math.max(0, Math.min(1, v)); };
  // Room ambience: the same cached <audio>, but looping and driven by a plain
  // boolean so a caller can just say "she is in there and I am watching". Living
  // in `cache` means stopFiles/holdFiles/resumeFiles pick it up for free.
  function fileLoop(f, on) {
    try {
      const a = el(f);
      a.loop = true;
      if (on) {
        if (a.paused) { const p = a.play(); if (p && p.catch) p.catch(() => {}); }
      } else if (!a.paused) {
        a.pause(); a.currentTime = 0;
      }
    } catch (e) {}
  }
  function secs(f) { const d = el(f).duration; return (d > 0 && isFinite(d)) ? d : 0; }
  // "Is this file still running?" — the only trustworthy way to wait for a cue
  // to finish, since a VBR ogg reports an estimated duration until it has been
  // played through (s1-musicbox.ogg claims 38s and actually runs 62).
  function playing(f) {
    const a = cache[f];
    return !!a && !a.paused && !a.ended && !a.error;
  }
  function fileStop(f) {
    const a = cache[f]; if (!a) return;
    held.delete(f);
    try { a.onended = null; a.pause(); a.currentTime = 0; } catch (e) {}
  }
  function stopFiles() {
    held.clear();
    for (const k in cache) {
      try { cache[k].onended = null; cache[k].pause(); cache[k].currentTime = 0; } catch (e) {}
    }
  }
  function holdFiles() {
    for (const k in cache) {
      const a = cache[k];
      if (!a.paused && !a.ended) { held.add(k); try { a.pause(); } catch (e) {} }
    }
  }
  function resumeFiles() {
    held.forEach(k => {
      try { const p = cache[k].play(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
    });
    held.clear();
  }

  return { ctx, fanOn, fanOff, staticOn, staticOff, lightOn, lightOff,
           jamOn, jamOff, allOff, doorMove, blip, bang, step, powerOut,
           whisper, chime, scream, tone, burst,
           play, load, level, secs, trueSecs, playing, fileLoop, fileStop, stopFiles,
           holdFiles, resumeFiles };
})();

// Preload the jumpscare art so the reveal is instant.
Object.values(SCARE).forEach(s => loadImg(s.img));
// ...and any scare that ships as a clip (SCARE.sparky.vid): fetching it now
// puts it in the cache, so the first death does not open on a black frame.
Object.values(SCARE).forEach(s => {
  if (!s.vid) return;
  const v = document.createElement('video');
  v.preload = 'auto'; v.muted = true; v.src = s.vid;
});
// Same for the power-out cues: they are long files and the sequence waits on
// the music box, so both want to be decoded before the lights ever go out.
[POWEROUT_SFX, MUSICBOX_SFX, GOLDEN_SFX, FOXY_SFX, SIXAM_SFX,
 // Decoded up front like the rest: it fires on the frame Freddy takes a step,
 // and a first play that was still fetching would land after the move it is
 // announcing — the same reason Game 2's vent scrape is loaded here.
 FREDDY_LAUGH].forEach(f => Sound.load(f));
// The screams too — Golden Freddy's scare is timed against hers, so it must not
// still be fetching the file when the scare goes up.
Object.values(SCARE).forEach(s => Sound.load(s.sfx));

