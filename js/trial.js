// Trial switches for hunting the static by ear (web 8.2.18).
//
// (Russell, 29 November 2026, on 8.2.17: "the static appeared within five seconds of me playing
// ... double tap when the voice reported everything. It did absolutely nothing. The only time it
// stopped was when it was paused.") Every guess at the cause since 6.1.1 has been wrong, and the
// static cannot be made to happen on a computer. But now that it shows within seconds on his
// phone, his ears can find the part that makes it: the game opened with one part of its sound
// left out, and a few seconds of play, says whether that part is where the static comes from.
//
// The play page's address chooses what is left out: play.html?without=limiter (several, with
// commas: ?without=limiter,echo). Without the word in the address nothing here does anything, so
// the game every player opens is unchanged. Nothing is said or shown about it (Russell's rule of
// 3 November 2026: no testing readouts in the game; he finds problems by ear).
//
//   limiter     the limiter at the end of the chain is left out (and the whole game is 6 dB
//               quieter, so that nothing can clip in its place)
//   echo        no room echo: every echo is silent, the sounds themselves play as always
//   hrtf        sounds are placed left and right the simple way, not round the head
//   recordings  every line of a run is said by the device's own voice, as before 6.1.0, and
//               none by Bella's recordings
//   renewal     no fresh sound engine during a run (as before 8.2.15)
//   lowdelay    the engine is asked for long slices of sound ('playback') instead of the
//               middling ones it has had since 5.1.0: a little more delay on every sound
//   ambient     the page does not tell the phone its sound is 'ambient' (js/audio.js unlock);
//               the phone decides for itself
//
// To be taken out again once the cause is found.

export const TRIALS = ['limiter', 'echo', 'hrtf', 'recordings', 'renewal', 'lowdelay', 'ambient'];

function read() {
  try {
    if (typeof location === 'undefined') return new Set();
    const said = new URLSearchParams(location.search).get('without') || '';
    return new Set(said.toLowerCase().split(/[,\s+]+/).filter((w) => TRIALS.includes(w)));
  } catch (e) {
    return new Set();
  }
}

export const WITHOUT = read();

// Whether this part is left out of the game on this page.
export const without = (part) => WITHOUT.has(part);

// A sound engine with the chosen parts left out of what it can make. (The limiter is left out
// where the chain is built: js/audio.js outChain.)
export function trialEngine(ctx) {
  if (without('echo')) {
    // An echo that is always silent: it takes a room's recording as a real one does, and
    // passes nothing on.
    ctx.createConvolver = () => {
      const g = ctx.createGain();
      g.gain.value = 0;
      return g;
    };
  }
  if (without('hrtf')) {
    const make = ctx.createPanner.bind(ctx);
    ctx.createPanner = () => {
      const p = make();
      try { p.panningModel = 'equalpower'; } catch (e) { /* its own default */ }
      // Asked for 'HRTF' later, it stays as it is.
      try { Object.defineProperty(p, 'panningModel', { get: () => 'equalpower', set: () => {}, configurable: true }); } catch (e) { /* as it is */ }
      return p;
    };
  }
  return ctx;
}
