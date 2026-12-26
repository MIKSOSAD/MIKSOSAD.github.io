// The shop's key page. The page is public, so it holds no secret and no password: the shop's private
// key is brought in once from its file and kept only in this browser, encrypted with the password
// (PBKDF2 + AES-GCM). A password is right when it opens that box. Nothing is sent anywhere.
import * as K from "./xzkey.js";
import { sound, ring, isLoud, setLoud } from "./fx.js";

const $ = (id) => document.getElementById(id), LEN = 6, ROUNDS = 600000, IDLE = 10 * 60000;
const VAULT = "xz-key-vault", PAST = "xz-key-past", WRONG = "xz-key-wrong";
const CHIPS = [[1, "1 ชม."], [2, "2 ชม."], [5, "5 ชม."], [24, "24 ชม."], [72, "3 วัน"], [168, "7 วัน"], [720, "30 วัน"], [0, "ไม่จำกัด"]];
const day = new Intl.DateTimeFormat("th-TH-u-ca-gregory", { day: "numeric", month: "short", year: "numeric" });
const when = new Intl.DateTimeFormat("th-TH-u-ca-gregory", { day: "numeric", month: "short", year: "2-digit", hour: "2-digit", minute: "2-digit" });
const words = new TextEncoder(), get = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const put = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const b64 = (b) => btoa(Array.from(new Uint8Array(b), (x) => String.fromCharCode(x)).join("")), unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

// ---- the box ----
async function pinKey(pin, salt, rounds) {
  const raw = await crypto.subtle.importKey("raw", words.encode(pin), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: rounds }, raw, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
const close_ = async (key, bytes) => { const iv = crypto.getRandomValues(new Uint8Array(12)); return { iv: b64(iv), data: b64(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, bytes)) }; };
const open_ = async (key, box) => new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(box.iv) }, key, unb64(box.data)));
// the history is locked with a key made from the shop's key, so bringing the same file in again opens it
const pastKey = async (s) => crypto.subtle.importKey("raw", await K.sha("SHA-256", words.encode("XZ key history|"), s), "AES-GCM", false, ["encrypt", "decrypt"]);

let seed = null, lockPast = null, past = [], last = null, id9 = null, busy = false, used = Date.now();
let pin = "", first = "", fresh = null, stage = "open";      // stage: open / new / again

// ---- the gate ----
const TINT = ["#5ff3ff", "#49b6ff", "#2f7bff", "#8a5cff", "#c45ee9", "#ff5fd2"];
$("slots").innerHTML = TINT.map((c) => `<i style="--c:${c}"></i>`).join("");
$("pad").innerHTML = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button type="button" data-n="${n}">${n}</button>`).join("")
  + '<button type="button" class="word" data-n="clear">ล้าง</button><button type="button" data-n="0">0</button><button type="button" class="word" data-n="back" aria-label="ลบ 1 ตัว">ลบ</button>';
const say = (text, cls = "soft") => { $("gateMsg").textContent = text; $("gateMsg").className = cls; };
const dots = () => [...$("slots").children].forEach((d, i) => d.classList.toggle("on", i < pin.length));
function gate() {
  $("room").hidden = true; $("gate").hidden = false; pin = ""; dots();
  const has = !!get(VAULT), bring = !has && !fresh;
  $("bring").hidden = !bring; $("lock").hidden = bring; $("forgot").hidden = !has || !!fresh;
  stage = fresh ? "new" : "open"; first = "";
  $("gateTitle").textContent = bring ? "นำเข้ากุญแจ" : fresh ? "ตั้งรหัสผ่าน" : "ใส่รหัสผ่าน";
  say(fresh ? "ตั้งรหัสผ่าน 6 ตัว ใช้เปิดหน้านี้ทุกครั้ง" : "ใส่รหัสผ่าน 6 ตัวเพื่อออกคีย์");
}
async function bringIn(text) {
  $("bringMsg").textContent = "";
  try { fresh = await K.readSecret(text); } catch (e) { $("bringMsg").textContent = e.message; sound("bad"); return; }
  $("secret").value = ""; sound("good"); gate();
}
$("file").addEventListener("change", async (e) => { const f = e.target.files[0]; if (f) await bringIn(await f.text()); e.target.value = ""; });
$("useSecret").onclick = () => bringIn($("secret").value);
$("forgot").onclick = () => {
  if ($("forgot").dataset.sure) { localStorage.removeItem(VAULT); localStorage.removeItem(WRONG); delete $("forgot").dataset.sure; $("forgot").textContent = "ลืมรหัสผ่าน"; gate(); return; }
  $("forgot").dataset.sure = 1; $("forgot").textContent = "กดอีกครั้งเพื่อตั้งใหม่ด้วยไฟล์กุญแจ (ประวัติไม่หาย)";
};
function press(n) {
  if (busy || $("lock").hidden || $("gate").hidden) return;
  if (n === "clear") pin = ""; else if (n === "back") pin = pin.slice(0, -1);
  else if (pin.length < LEN) { pin += n; sound("digit", Number(n)); }
  dots();
  if (pin.length === LEN) setTimeout(enter, 120);
}
$("pad").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) press(b.dataset.n); });
addEventListener("keydown", (e) => {
  if ($("gate").hidden || e.ctrlKey || e.metaKey || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
  if (/^[0-9]$/.test(e.key)) press(e.key); else if (e.key === "Backspace") press("back");
});
function refuse(text) {
  pin = ""; sound("bad"); say(text, "bad"); dots();
  $("slots").classList.remove("no"); void $("slots").offsetWidth; $("slots").classList.add("no");
}
async function enter() {
  if (busy || pin.length !== LEN) return;
  const typed = pin;
  if (stage === "new") { first = typed; pin = ""; stage = "again"; dots(); say("ใส่รหัสผ่านเดิมอีกครั้งเพื่อยืนยัน"); return; }
  if (stage === "again" && typed !== first) { stage = "new"; first = ""; refuse("2 ครั้งไม่ตรงกัน ตั้งใหม่อีกครั้ง"); return; }
  const wrong = get(WRONG) || { n: 0, until: 0 };
  if (stage === "open" && Date.now() < wrong.until) { refuse(`ใส่ผิดหลายครั้ง รออีก ${Math.ceil((wrong.until - Date.now()) / 1000)} วินาที`); return; }
  busy = true; say("กำลังเปิด...");
  try {
    if (stage === "again") {
      const salt = crypto.getRandomValues(new Uint8Array(16));
      put(VAULT, { v: 1, rounds: ROUNDS, salt: b64(salt), ...await close_(await pinKey(typed, salt, ROUNDS), fresh) });
      seed = fresh; fresh = null;
      try { navigator.storage?.persist?.(); } catch {}
    } else {
      const v = get(VAULT);
      seed = await open_(await pinKey(typed, unb64(v.salt), v.rounds), v);
    }
    localStorage.removeItem(WRONG);
    await enterRoom();
  } catch {
    seed = null;
    if (stage === "open") {
      wrong.n++; wrong.until = wrong.n >= 5 ? Date.now() + 30000 * 2 ** Math.min(wrong.n - 5, 6) : 0; put(WRONG, wrong);
      refuse(wrong.until ? `รหัสผ่านไม่ถูกต้อง รอ ${Math.ceil((wrong.until - Date.now()) / 1000)} วินาทีแล้วลองใหม่` : `รหัสผ่านไม่ถูกต้อง เหลืออีก ${5 - wrong.n} ครั้งก่อนต้องรอ`);
    } else refuse("เก็บกุญแจในเบราว์เซอร์นี้ไม่ได้ ปิดโหมดไม่ระบุตัวตนแล้วลองใหม่");
  } finally { busy = false; }
}
async function enterRoom() {
  lockPast = await pastKey(seed); past = [];
  const box = get(PAST);
  if (box) try { past = JSON.parse(new TextDecoder().decode(await open_(lockPast, box))); } catch { $("toolMsg").textContent = "เปิดประวัติเดิมไม่ได้"; }
  $("gate").hidden = true; $("room").hidden = false; used = Date.now(); sound("good"); scrollTo(0, 0);
  showRows(); refresh();
}
function lock() {
  if (seed) seed.fill(0);
  seed = lockPast = last = id9 = null; past = [];
  $("form").reset(); $("rows").textContent = ""; $("key").textContent = ""; $("out").hidden = true; $("codeMsg").textContent = ""; $("toolMsg").textContent = "";
  gate();
}
$("lockNow").onclick = lock;
for (const n of ["pointerdown", "keydown"]) addEventListener(n, () => { used = Date.now(); });
const idle = () => { if (seed && Date.now() - used > IDLE) lock(); };
setInterval(idle, 15000); document.addEventListener("visibilitychange", idle);

// ---- the form ----
const span = (h) => h === 0 ? "ไม่จำกัดเวลา" : h >= 48 && h % 24 === 0 ? `${h / 24} วัน` : `${h} ชั่วโมง`;
const terms = (r) => r.hours ? `${span(r.hours)} ${r.clock ? "นับต่อเนื่องตั้งแต่ใส่คีย์" : "นับเฉพาะตอนเปิดโปรแกรม"}` : "ไม่จำกัดเวลา";
const hoursNow = () => { const h = Number($("hours").value); return $("hours").value !== "" && Number.isInteger(h) && h >= 0 && h <= 65535 ? h : null; };
$("chips").innerHTML = CHIPS.map(([h, t]) => `<button type="button" data-h="${h}">${t}</button>`).join("");
$("chips").onclick = (e) => { const b = e.target.closest("button"); if (b) { $("hours").value = b.dataset.h; refresh(); } };
function refresh() {
  const h = hoursNow(), run = document.querySelector("#dial .run");
  for (const b of $("chips").children) b.setAttribute("aria-pressed", Number(b.dataset.h) === h);
  const big = h === null ? "?" : h === 0 ? "∞" : h >= 48 && h % 24 === 0 ? h / 24 : h;
  $("dialBig").textContent = big; $("dialBig").setAttribute("font-size", String(big).length > 3 ? 70 : 96);
  $("dialSmall").textContent = !h ? (h === 0 ? "ไม่จำกัดเวลา" : "ใส่ตัวเลข") : h >= 48 && h % 24 === 0 ? "วัน" : "ชั่วโมง";
  run.style.strokeDashoffset = 100 - 100 * (h === null ? 0 : h === 0 ? 1 : Math.min(Math.log(h + 1) / Math.log(721), 1));
  $("make").disabled = !(seed && id9 && h !== null);
}
$("hours").oninput = refresh;
async function readTyped() {
  const raw = K.letters($("code").value), msg = $("codeMsg");
  id9 = null;
  if (raw.length <= 16 && raw.length) $("code").value = K.formatCode(raw);
  if (!raw) { msg.textContent = ""; }
  else if (raw.length !== 16) { msg.textContent = `มี ${raw.length} ตัว ต้องครบ 16 ตัว`; msg.className = "soft"; }
  else {
    id9 = await K.readCode(raw);
    const had = past.filter((r) => K.letters(r.code) === raw);
    msg.className = !id9 || had.length ? "bad" : "good";
    msg.textContent = !id9 ? "รหัสไม่ถูกต้อง ให้ลูกค้าคัดลอกมาใหม่"
      : had.length ? `เครื่องนี้เคยได้คีย์แล้ว ${had.length} ครั้ง ล่าสุด ${when.format(had[0].made)} (${span(had[0].hours)})` : "✓ รหัสถูกต้อง ยังไม่เคยได้คีย์";
  }
  refresh();
}
$("code").oninput = readTyped;
$("paste").onclick = async () => {
  try {
    const text = await navigator.clipboard.readText(), m = /[A-Z0-9]{4}([-\s][A-Z0-9]{4}){3}/i.exec(text);
    $("code").value = m ? m[0] : text.slice(0, 40); readTyped();
  } catch { $("code").focus(); $("codeMsg").textContent = "กดค้างในช่องแล้วเลือก วาง"; $("codeMsg").className = "soft"; }
};
$("form").onsubmit = async (e) => {
  e.preventDefault();
  if ($("make").disabled) return;
  $("make").disabled = true;
  const r = { hours: hoursNow(), clock: $("clock").checked, within: Number($("within").value), day: K.todayDay(),
    serial: crypto.getRandomValues(new Uint32Array(1))[0], code: K.formatCode($("code").value), who: $("who").value.trim(), made: Date.now() };
  r.key = await K.makeKey(seed, { ...r, machine: id9 });
  await K.readKey(r.key);                                    // read back as the program will
  past.unshift(r); await keep(); show(r); showRows(); refresh(); sound("good");
};
const message = (r) => `คีย์ XZ Performance\nใช้ได้ ${terms(r)}\nสำหรับเครื่อง ${r.code}${r.within ? `\nใส่คีย์ภายใน ${day.format(K.dayDate(r.day + r.within))}` : ""}\n\n${r.key}\n\nวิธีใส่: คัดลอกคีย์ เปิดโปรแกรม กด วางคีย์จากคลิปบอร์ด แล้วกด ใช้คีย์นี้`;
function show(r) {
  last = r; $("out").hidden = false; $("note").textContent = "";
  $("outWhat").textContent = `${r.who ? r.who + "  " : ""}${r.code}  ${terms(r)}`; $("key").textContent = r.key;
  $("share").hidden = !navigator.share;
  $("out").focus({ preventScroll: true }); $("out").scrollIntoView({ behavior: "smooth", block: "center" });
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); $("note").textContent = "คัดลอกแล้ว วางในแชตลูกค้าได้เลย"; }
  catch { getSelection().selectAllChildren($("key")); $("note").textContent = "คัดลอกเองไม่ได้ เลือกคีย์ไว้ให้แล้ว กดคัดลอกได้เลย"; }
}
$("copyMsg").onclick = () => last && copy(message(last));
$("copyKey").onclick = () => last && copy(last.key);
$("share").onclick = () => last && navigator.share({ text: message(last) }).catch(() => {});
$("next").onclick = () => { $("form").reset(); $("out").hidden = true; $("codeMsg").textContent = ""; id9 = null; refresh(); scrollTo({ top: 0, behavior: "smooth" }); };

// ---- history ----
async function keep() {
  try { put(PAST, await close_(lockPast, words.encode(JSON.stringify(past)))); }
  catch { $("toolMsg").textContent = "บันทึกประวัติไม่ได้ พื้นที่ในเบราว์เซอร์เต็ม คีย์ยังใช้ได้ตามปกติ"; }
}
function showRows() {
  const q = $("find").value.trim().toLowerCase(), hit = past.filter((r) => !q || `${r.who} ${r.code}`.toLowerCase().includes(q));
  $("rows").textContent = "";
  for (const r of hit.slice(0, 100)) {
    const li = document.createElement("li"), box = document.createElement("div"), b = document.createElement("b"), c = document.createElement("span"), s = document.createElement("small"), go = document.createElement("button");
    b.textContent = r.who || "ไม่ได้ใส่ชื่อ"; c.textContent = r.code; s.textContent = `${when.format(r.made)}  ${terms(r)}`; go.textContent = "ดูคีย์"; go.type = "button"; go.onclick = () => show(r);
    box.append(b, c, s); li.append(box, go); $("rows").append(li);
  }
  $("count").textContent = !past.length ? "ยังไม่มีคีย์ที่ออก" : q ? `พบ ${hit.length} จาก ${past.length} คีย์` : `ทั้งหมด ${past.length} คีย์` + (hit.length > 100 ? " แสดง 100 คีย์ล่าสุด" : "");
}
$("find").oninput = showRows;
$("save").onclick = () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ xzKeys: 1, past })], { type: "application/json" })); a.download = "XZ_ประวัติคีย์.json"; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};
$("load").onclick = () => $("loadFile").click();
$("loadFile").onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = "";
  if (!f) return;
  try {
    const more = JSON.parse(await f.text()).past, have = new Set(past.map((r) => r.serial)), good = [];
    for (const r of more) if (!have.has(r.serial)) { const k = await K.readKey(r.key); if (k.serial === r.serial) good.push({ hours: k.hours, clock: k.clock, within: k.within, day: k.day, serial: k.serial, code: k.machine ? await K.codeOf(k.machine) : "", who: String(r.who || "").slice(0, 80), made: Number(r.made) || 0, key: r.key }); }
    past = [...past, ...good].sort((a, b) => b.made - a.made); await keep(); showRows();
    $("toolMsg").textContent = `นำเข้า ${good.length} คีย์`;
  } catch { $("toolMsg").textContent = "ไฟล์นี้ไม่ใช่ไฟล์ประวัติคีย์"; }
};
$("wipe").onclick = () => {
  if (!$("wipe").dataset.sure) { $("wipe").dataset.sure = 1; $("wipe").textContent = "กดอีกครั้งเพื่อลบกุญแจ (ต้องมีไฟล์กุญแจไว้นำเข้าใหม่)"; return; }
  delete $("wipe").dataset.sure; $("wipe").textContent = "ลบกุญแจออกจากเครื่องนี้"; localStorage.removeItem(VAULT); lock();
};

// ---- sound and light ----
const showSound = () => { $("snd").textContent = isLoud() ? "เสียง: เปิด" : "เสียง: ปิด"; $("snd").setAttribute("aria-pressed", isLoud()); };
$("snd").onclick = () => { setLoud(!isLoud()); showSound(); };
document.addEventListener("click", (e) => { if (!e.target.closest("#pad,#make")) sound(e.target.closest(".go") ? "go" : "tick"); ring(e); });
showSound(); refresh(); gate();
