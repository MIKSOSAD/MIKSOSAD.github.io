// Click sounds made in the browser: a relay tick, a gear step, a spool-up for the main buttons. And the ring of light.
export const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
let audio = null, loud = true;
try { loud = localStorage.getItem("xz-sound") !== "off"; } catch {}
export const isLoud = () => loud;
export function setLoud(on) { loud = on; try { localStorage.setItem("xz-sound", on ? "on" : "off"); } catch {} }
function tone(at, type, from, to, long, gain, cutoff = 6000) {
  const o = audio.createOscillator(), f = audio.createBiquadFilter(), v = audio.createGain();
  o.type = type; o.frequency.setValueAtTime(from, at); o.frequency.exponentialRampToValueAtTime(to, at + long);
  f.type = "lowpass"; f.frequency.value = cutoff;
  v.gain.setValueAtTime(.0001, at); v.gain.exponentialRampToValueAtTime(gain, at + .004); v.gain.exponentialRampToValueAtTime(.0001, at + long);
  o.connect(f).connect(v).connect(audio.destination); o.start(at); o.stop(at + long + .02);
}
function tick(at, gain) {
  const n = audio.sampleRate * .018 | 0, b = audio.createBuffer(1, n, audio.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 4;
  const s = audio.createBufferSource(), f = audio.createBiquadFilter(), v = audio.createGain();
  s.buffer = b; f.type = "bandpass"; f.frequency.value = 3400; f.Q.value = .8; v.gain.value = gain;
  s.connect(f).connect(v).connect(audio.destination); s.start(at);
}
export function sound(kind, step = 0) {
  if (!loud) return;
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === "suspended") audio.resume();
    const at = audio.currentTime + .005;
    tick(at, .5);
    if (kind === "go") { tone(at, "sawtooth", 110, 660, .26, .10, 2200); tone(at + .03, "triangle", 440, 1760, .22, .09); tone(at + .2, "sine", 1760, 1740, .22, .06); }
    else if (kind === "gear") { const n = 392 * 2 ** (step * 2 / 12); tone(at, "square", n * .5, n * .25, .07, .06, 1800); tone(at + .035, "triangle", n, n * 1.02, .13, .10); }
    else if (kind === "open") { tone(at, "triangle", 520, 540, .07, .08); tone(at + .06, "triangle", 780, 800, .1, .08); }
    else if (kind === "shut") { tone(at, "triangle", 780, 760, .07, .07); tone(at + .06, "triangle", 520, 500, .1, .07); }
    else tone(at, "triangle", 1250, 620, .05, .06);
  } catch {}
}
export function ring(e) {
  if (calm || !e.detail) return;
  const i = document.createElement("i");
  i.className = "pulse"; i.style.left = e.clientX + "px"; i.style.top = e.clientY + "px";
  i.onanimationend = () => i.remove();
  document.body.append(i);
}
