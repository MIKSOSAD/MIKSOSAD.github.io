import { createScene, track, counts, before, COLS, ROWS } from "./scene.js?v=30";
import { calm, sound, ring, isLoud, setLoud } from "./fx.js?v=30";

const KEY_PAGE = "";   // the key request page (Google Apps Script web app link), when there is one
const $ = (id) => document.getElementById(id), all = (q) => [...document.querySelectorAll(q)];
const clamp = (x, a = 0, b = 1) => Math.min(Math.max(x, a), b), ease = (x) => x * x * (3 - 2 * x), part = (p, a, b) => ease(clamp((p - a) / (b - a)));
const mix = (a, b, k) => a + (b - a) * k;

// ---- links, sounds ----
const away = (a) => { a.target = "_blank"; a.rel = "noopener"; };
all("[data-fb]").forEach(away);
if (KEY_PAGE.startsWith("https://")) {
  all("[data-key]").forEach((a) => { a.href = KEY_PAGE; away(a); a.hidden = false; });
  $("askStep").innerHTML = "<b>กดขอคีย์ในเว็บ</b>วางรหัสเครื่อง ใส่ชื่อและเบอร์โทร ได้คีย์ทันที ขอได้คนละ 1 ครั้ง และเครื่องละ 1 ครั้ง";
}
const showSound = () => { $("snd").setAttribute("aria-pressed", isLoud()); $("snd").title = isLoud() ? "ปิดเสียงคลิก" : "เปิดเสียงคลิก"; };
$("snd").onclick = () => { setLoud(!isLoud()); showSound(); };
showSound();
document.addEventListener("click", (e) => {
  if (e.target.closest("video")) return;
  const s = e.target.closest("summary"), gear = e.target.closest("[data-i]");
  sound(gear ? "gear" : s ? (s.parentNode.open ? "shut" : "open") : e.target.closest(".btn.go") ? "go" : "tick", gear ? Number(gear.dataset.i) : 0);
  ring(e);
  const jump = e.target.closest('a[href^="#"]');
  if (jump && !calm) { const to = document.querySelector(jump.getAttribute("href")); if (to) { e.preventDefault(); scrollTo({ top: to.id === "home" ? 0 : to.offsetTop - (to.id === "key" ? 0 : 60), behavior: "smooth" }); history.replaceState(null, "", jump.getAttribute("href")); } }
});

// ---- the cockpit ----
const SCREENS = [
  ["ai", "ออโต้จูน", "ทุกช่องบอกว่าควรเพิ่ม ลด หรือพอดีแล้ว พร้อมกราฟจาก log การขี่ในจอเดียวกัน", "ตารางน้ำมันพร้อมเครื่องหมายเพิ่ม ลด และพอดี"],
  ["live", "ค่าสดจากรถ", "ต่อสาย K-Line แล้วเห็นว่าเครื่องกำลังใช้ช่องไหน พร้อมเกจและเซ็นเซอร์ทั้งหมด อ่านอย่างเดียว ไม่เขียนแมพลงกล่อง", "หน้าเรียลไทม์ที่มีจุดบอกช่องที่ใช้งานและเกจ"],
  ["dtc", "เช็คโค้ด", "อ่านโค้ดปัญหาพร้อมความหมายภาษาไทยและสิ่งที่ควรตรวจ ลบแล้วโปรแกรมอ่านซ้ำให้ดูว่าหายจริง", "หน้าเช็คโค้ดพร้อมคำอธิบายภาษาไทย"],
  ["layout", "จัดจอเอง", "เลือกตำแหน่งแถบเครื่องมือได้หลายแบบ มีเทียบไฟล์ BIN กราฟ 3D ตรวจ checksum และเครื่องคิดเลข AFR", "โปรแกรมแบบแถบเครื่องมืออยู่ด้านล่าง"],
  ["helper", "ผู้ช่วย", "ทำทีละขั้น เลือกข้อมูลการขี่ ตั้ง AFR ที่อยากได้ แล้วดูผลเป็นคำพูด", "หน้าต่างผู้ช่วยออโต้จูน 3 ขั้น"],
];
$("desk").innerHTML = SCREENS.map(([k, t, , alt], i) => `<button type="button" data-i="${i}" tabindex="-1" aria-label="${t}"><div class="frame"><img src="${k}.jpg" srcset="${k}_800.jpg 800w, ${k}.jpg 1600w" sizes="(max-width:860px) 86vw, 860px" width="1600" height="900" loading="lazy" alt="${alt}"></div></button>`).join("");
$("tabs").innerHTML = SCREENS.map(([, t], i) => `<button type="button" role="tab" data-i="${i}">${t}</button>`).join("");
const screens = [...$("desk").children], tabs = [...$("tabs").children], n = SCREENS.length;
let shown = 0;
function turn(i, focus) {
  shown = (i + n) % n;
  screens.forEach((s, j) => {
    let d = (j - shown + n) % n; if (d > n / 2) d -= n;
    s.style.setProperty("--d", d); s.style.setProperty("--a", Math.abs(d)); s.style.zIndex = 5 - Math.abs(d);
    s.style.opacity = Math.abs(d) > 1 ? 0 : 1; s.style.filter = d ? "brightness(.42)" : "none"; s.style.pointerEvents = Math.abs(d) > 1 ? "none" : "auto"; s.setAttribute("aria-hidden", d !== 0);
  });
  tabs.forEach((t, j) => { t.setAttribute("aria-selected", j === shown); t.tabIndex = j === shown ? 0 : -1; });
  $("say").textContent = SCREENS[shown][2];
  if (focus) tabs[shown].focus();
  const bar = $("tabs"); if (bar.scrollWidth > bar.clientWidth) bar.scrollTo({ left: tabs[shown].offsetLeft - 60, behavior: "smooth" });
}
let from = null, slid = false;
$("desk").onpointerdown = (e) => { from = e.clientX; slid = false; };
addEventListener("pointerup", (e) => { if (from === null) return; const d = e.clientX - from; from = null; if (Math.abs(d) > 45) { slid = true; turn(shown + (d < 0 ? 1 : -1)); sound("gear", shown); setTimeout(() => { slid = false; }, 50); } });
for (const b of [...screens, ...tabs]) b.addEventListener("click", () => { if (!slid) turn(Number(b.dataset.i)); });
$("tabs").onkeydown = (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); turn(shown + d, true); sound("gear", shown); } };
turn(0);

// ---- shift lights: they fill through each stretch of the page, then the gear goes up ----
const tint = (k) => { const s = [[95, 243, 255], [47, 123, 255], [138, 92, 255], [255, 95, 210]], x = Math.min(k, .999) * 3, i = x | 0; return s[i].map((v, c) => v + (s[i + 1][c] - v) * (x - i) | 0); };
$("lights").innerHTML = Array.from({ length: 28 }, (_, i) => `<i style="--c:rgb(${tint(i / 27)})"></i>`).join("");
const bulbs = [...$("lights").children], stretches = [];
for (const s of all("[data-gear]")) { const last = stretches.at(-1); if (last && last.g === s.dataset.gear) last.els.push(s); else stretches.push({ g: s.dataset.gear, els: [s] }); }
let lit = -1, gear = "N";
function lights(y) {
  const end = document.documentElement.scrollHeight - innerHeight;
  let i = stretches.findLastIndex((s) => y + innerHeight * .45 >= s.els[0].offsetTop); if (i < 0) i = 0;
  const a = i ? stretches[i].els[0].offsetTop - innerHeight * .45 : 0, b = i + 1 < stretches.length ? stretches[i + 1].els[0].offsetTop - innerHeight * .45 : end;
  const k = Math.round(clamp((y - a) / Math.max(b - a, 1)) * bulbs.length);
  if (k !== lit) { lit = k; bulbs.forEach((x, j) => x.classList.toggle("on", j < k)); }
  if (stretches[i].g !== gear) { gear = stretches[i].g; $("gear").lastElementChild.textContent = gear; $("gear").classList.remove("shift"); void $("gear").offsetWidth; $("gear").classList.add("shift"); }
}
const dialSeen = new IntersectionObserver(([e]) => { if (e.isIntersecting) { $("dial").classList.add("go"); dialSeen.disconnect(); } }, { threshold: .4 });
dialSeen.observe($("dial"));
$("tally").innerHTML = `<span><b class="up">${counts.up}</b>ช่องเพิ่ม</span><span><b class="down">${counts.down}</b>ช่องลด</span><span><b class="ok">${counts.good}</b>ช่องพอดี</span>`;

// ---- the ride through the map ----
const root = document.documentElement, canvas = $("map"), hero = $("home"), flat = $("flat"), ai = $("ai"), end = $("key"), shot = $("shot"), frame = shot.firstElementChild;
const caps = { flat: all("#flat .cap"), ai: all("#ai .cap") };
const facts = document.querySelector(".facts");
let scene = null;
try { scene = createScene(canvas); } catch (e) { console.warn("map:", e.message); }
if (!scene) root.classList.add("nogl", "still");
if (calm) root.classList.add("still");
let y = scrollY, ball = [12, 17], hand = null, handAt = -9e9, born = performance.now(), before_ = 0, state = null, phone = false, asked = true;
const through = (el) => clamp((y - el.offsetTop) / Math.max(el.offsetHeight - innerHeight, 1));
function caption(el, p, a, b, c, d) {                            // in from a to b, out from c to d
  const k = part(p, a, b) * (1 - part(p, c, d)), side = p < (a + d) / 2 ? 1 : -1;
  el.style.opacity = k.toFixed(3); el.style.visibility = k < .01 ? "hidden" : "visible";
  const base = el.closest("#ai") && !phone ? "translateY(-50%) " : ""; el.style.transform = `${base}translateY(${((1 - k) * 34 * side).toFixed(1)}px)`;
}
function plan(ms) {
  const t = ms / 1000, tall = innerWidth / innerHeight < 1, far = tall ? 1.62 : Math.max(1, 1.5 / (innerWidth / innerHeight));
  phone = innerWidth <= 860;
  const s = { x: 0, y: 2, z: 0, yaw: -.68, pitch: .5, dist: 58 * far, ox: 0, oy: 0, sx: 1.3, lift: 1, grow: 1, power: 1, fix: 0, fill: .84, time: calm ? 0 : t, num: 0, ride: -1, marks: 0, dim: 0, flatness: 0, fog: [82 * far, 118 * far], ball, show: 1 };
  const inEnd = y + innerHeight > end.offsetTop, inAi = !inEnd && y + innerHeight > ai.offsetTop && !root.classList.contains("still");
  if (inEnd) {                                                  // the last stretch: down between the columns, towards the light
    const p = calm ? .5 : clamp((y + innerHeight - end.offsetTop) / (end.offsetHeight + innerHeight * .1));
    Object.assign(s, { yaw: .02 + .05 * Math.sin(t * .2), pitch: .17, dist: 34, y: 2, z: mix(12, -4, p), x: 0, sx: 2.1, ox: 0, oy: phone ? -.55 : -.56, power: .5, fog: [20, 60], fill: .62, lift: .85, dim: .55, grow: part(p, 0, .35) });
  } else if (inAi) {
    const p = through(ai), come = part(y + innerHeight, ai.offsetTop + innerHeight * .25, ai.offsetTop + innerHeight);
    const at = clamp(p / .36);
    Object.assign(s, { yaw: mix(.95, .42, ease(p)), pitch: mix(.60, .52, p), dist: 68 * far, ox: phone ? 0 : -.47, oy: phone ? .16 : -.08, fill: .74, grow: come, dim: part(p, .02, .10), ride: p < .02 ? -1 : at * 1.03, marks: part(p, .38, .48), fix: part(p, .68, .84), power: 1 - part(p, .36, .44) * .9 });
    if (p > .01) s.lead = track(at);
  } else {
    const a = calm ? 0 : clamp(y / Math.max(flat.offsetTop, 1)), p = root.classList.contains("still") ? 0 : through(flat), low = part(p, .26, .52), down = part(p, .22, .52), rise = calm ? 1 : part(ms - born, 0, 2400);
    const rect = shot.getBoundingClientRect(), w = rect.width, h = rect.height, top = shot.offsetTop - h / 2;   // where the picture's table will be
    const c = scene.cover({ left: (innerWidth - w) / 2 + w * .241, width: w * .7515, top: top + h * .272, height: h * .678 });
    const e = ease(a);
    s.ox = mix(phone ? 0 : .46, 0, e); s.oy = mix(phone ? -.58 : -.10, phone ? .10 : .12, e);
    s.yaw = mix(-.68, -.30, e) + (calm ? 0 : .05 * Math.sin(t * .17)) * (1 - down); s.pitch = mix(.5, .56, e); s.dist = mix(phone ? 74 : 66, 70, e) * far;
    s.yaw = mix(s.yaw + (1 - rise) * .9, 0, down); s.pitch = mix(s.pitch - (1 - rise) * .36, Math.PI / 2, down); s.dist = mix(s.dist * mix(.55, 1, rise), c.dist, down);
    s.ox = mix(s.ox, c.ox, down); s.oy = mix(s.oy, c.oy, down); s.sx = mix(1.3, c.sx, down); s.y = mix(2, 0, down); s.fill = mix(.72, .95, down);
    s.lift = 1 - low * .995; s.power = 1 - part(p, .16, .32); s.num = part(p, .42, .54) * (1 - part(p, .69, .76)); s.flatness = part(p, .34, .54); s.grow = rise * 1.0;
    s.fog = [mix(82 * far, 3000, down), mix(118 * far, 6000, down)]; s.show = 1 - part(p, .80, .86);
    const inn = part(p, .68, .80); frame.style.opacity = calm ? 1 : inn; frame.style.transform = `scale(${mix(1.0, 1, inn)})`;
    if (!calm) { caption(caps.flat[0], p, 0, .05, .18, .25); caption(caps.flat[1], p, .50, .57, .66, .71); caption(caps.flat[2], p, .74, .82, 1.5, 2); }
  }
  if (inAi || y > ai.offsetTop) { const p = through(ai); if (!calm) { caption(caps.ai[0], p, -.02, .02, .32, .38); caption(caps.ai[1], p, .42, .48, .62, .68); caption(caps.ai[2], p, .72, .78, 1.5, 2); } }
  return s;
}
function drawAll(ms) {
  lights(y);
  const seen = y < ai.offsetTop + ai.offsetHeight || y + innerHeight > end.offsetTop;
  canvas.style.visibility = seen && scene ? "visible" : "hidden";
  if (!scene || !seen) { $("read").style.opacity = 0; return false; }
  const s = plan(ms), t = ms / 1000, held = hand && ms - handAt < 3500 && y < flat.offsetTop * .8;
  let goal = [12 + 10 * Math.sin(t * .5) * Math.cos(t * .19), 17 + 14 * Math.sin(t * .34 + 1)];
  if (s.lead) goal = s.lead; else if (held) goal = scene.pick(hand[0], hand[1], s) || goal;
  const pull = s.lead ? .35 : held ? .2 : .05; ball = calm && !held ? [17, 21] : ball.map((v, i) => v + (goal[i] - v) * pull); s.ball = ball;
  canvas.style.opacity = s.show;
  if (s.show > 0) scene.draw(s);
  // the reading beside the light, only in the opening picture and clear of the words
  const box = $("read"), c = Math.round(ball[0]), r = Math.round(ball[1]), [px, py] = scene.place(ball[0], ball[1], s), wide = px + 210 < innerWidth;
  const bx = wide ? px + 34 : px - 192, by = clamp(py - 104, phone ? facts.getBoundingClientRect().bottom + 6 : 84, innerHeight - 100), on = y < innerHeight * .35 && s.grow > .9 && (phone || bx > innerWidth * .52);
  box.style.opacity = on ? 1 : 0; box.style.transform = `translate(${bx.toFixed(1)}px,${by.toFixed(1)}px)`;
  if (on) { box.firstElementChild.textContent = `${before[r * COLS + c].toFixed(2)} ms`; box.lastElementChild.textContent = `${(1000 + r * 300).toLocaleString("en-US")} rpm\nคันเร่ง ${Math.round((c / (COLS - 1)) ** 1.7 * 100)}%`; }
  return true;
}
let last = 0, pace = 16, frames = 0, quality = 1, rest = 30;
function measure(ms) {                                           // on a slow machine: fewer dots first, then fewer pictures
  const d = ms - last; last = ms;
  if (d > 250 || canvas.style.visibility === "hidden") { frames = 0; return; }
  pace += (d - pace) * .06;
  if (++frames < 50 || pace < 30) return;
  frames = 0; pace = 16;
  if (quality > .5) { quality *= .75; scene?.size(quality); } else rest = 90;
}
function loop(ms) {
  measure(ms);
  const go = scrollY - y; y = Math.abs(go) < .4 || Math.abs(go) > innerHeight * 3 ? scrollY : y + go * .2;        // the camera has a little weight
  const moving = y !== scrollY || asked;
  if (moving || ms - before_ >= rest) { before_ = ms; asked = false; drawAll(ms); }        // full speed while scrolling, 30 a second otherwise
  requestAnimationFrame(loop);
}
const resize = () => { scene?.size(); asked = true; if (calm) { y = scrollY; drawAll(performance.now()); } };
addEventListener("resize", resize); scene?.size();
const point = (e) => { hand = [e.clientX, e.clientY]; handAt = performance.now(); if (calm) { y = scrollY; drawAll(handAt); } };
hero.addEventListener("pointermove", point, { passive: true }); hero.addEventListener("pointerdown", point, { passive: true });
canvas.addEventListener("webglcontextlost", () => { scene = null; root.classList.add("nogl", "still"); });
if (calm) { const still = () => { y = scrollY; drawAll(9000); }; addEventListener("scroll", () => requestAnimationFrame(still), { passive: true }); still(); }
else requestAnimationFrame(loop);
