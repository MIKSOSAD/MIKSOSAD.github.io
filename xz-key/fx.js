// Click sounds made in the browser, and the ring of light where one clicks.
const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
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
export function sound(kind, step = 0) {
  if (!loud) return;
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === "suspended") audio.resume();
    const at = audio.currentTime + .005;
    if (kind === "digit") { const n = 523 * 2 ** (step / 12); tone(at, "square", n, n, .05, .04, 2600); tone(at, "triangle", n * 2, n * 2, .09, .06); }
    else if (kind === "good") [523, 659, 784, 1047].forEach((n, i) => tone(at + i * .07, "triangle", n, n * 1.01, .2, .09));
    else if (kind === "bad") { tone(at, "sawtooth", 190, 120, .16, .10, 1400); tone(at + .13, "sawtooth", 140, 80, .22, .10, 1200); }
    else if (kind === "go") { tone(at, "sawtooth", 110, 660, .26, .10, 2200); tone(at + .03, "triangle", 440, 1760, .22, .09); tone(at + .2, "sine", 1760, 1740, .22, .06); }
    else tone(at, "triangle", 1250, 620, .05, .07);
  } catch {}
}
export function ring(e) {
  if (calm || !e.detail) return;
  const i = document.createElement("i");
  i.className = "pulse"; i.style.left = e.clientX + "px"; i.style.top = e.clientY + "px";
  i.onanimationend = () => i.remove();
  document.body.append(i);
}
