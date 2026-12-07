const $ = (id) => document.getElementById(id);
const track = (name, params) => { try { window.gtag && gtag("event", name, params || {}); } catch {} };
const dream = $("dream"), err = $("err"), go = $("go"), mic = $("mic"), speak = $("speak");

// Voice input
// Desktop/Android: live browser speech recognition. iOS (every iOS browser is WebKit, and
// Chrome/Firefox there block speech recognition) or browsers without it: record audio with
// MediaRecorder and transcribe on the server.
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const CAN_REC = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
const DICTATE = IOS ? "Voice input isn't available in this browser. Tap the text box and use the mic on your keyboard to dictate instead."
  : "Voice input isn't available in this browser. You can type your dream, or use your keyboard's dictation.";
const BLOCKED = IOS ? "Microphone access was blocked. Allow it in Settings for this browser, or use the mic on your keyboard to dictate."
  : "Microphone access was blocked. Allow it in your browser settings, or type instead.";
let usedVoice = false, rec = null, listening = false, base = "";
let mode = SR && !IOS ? "sr" : CAN_REC ? "rec" : SR ? "sr" : null;
let mr = null, chunks = [], stream = null, stopTimer = null;
const setOn = (on) => { listening = on; mic.classList.toggle("on", on); mic.setAttribute("aria-pressed", on); mic.setAttribute("aria-label", on ? "Stop recording" : "Start recording your dream"); };
const addText = (t) => { t = (t || "").trim(); if (t) dream.value = (base ? base + " " : "") + t; };

function startSR() {
  rec = new SR(); rec.continuous = !IOS; rec.interimResults = true; rec.lang = navigator.language || "en-US";
  rec.onresult = (e) => { usedVoice = true; let t = ""; for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript; addText(t); };
  rec.onend = () => setOn(false);
  rec.onerror = (e) => {
    setOn(false);
    if (e.error === "no-speech" || e.error === "aborted") return;
    track("voice_input_error", { error: e.error || "unknown", mode: "sr" });
    if ((e.error === "service-not-allowed" || e.error === "network") && CAN_REC) { mode = "rec"; startRec(); return; }
    err.textContent = e.error === "not-allowed" ? BLOCKED : DICTATE;
  };
  try { rec.start(); setOn(true); track("voice_input_used", { mode: "sr" }); } catch { setOn(false); }
}

async function startRec() {
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch (e) {
    track("voice_input_error", { error: (e && e.name) || "unknown", mode: "rec" });
    err.textContent = e && e.name === "NotAllowedError" ? BLOCKED : DICTATE;
    return;
  }
  chunks = []; mr = new MediaRecorder(stream);
  mr.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  mr.onstop = transcribe;
  mr.start(); setOn(true); err.textContent = "Recording... tap the red button again to stop.";
  stopTimer = setTimeout(stopRec, 120000);
  track("voice_input_used", { mode: "rec" });
}
function stopRec() {
  clearTimeout(stopTimer);
  if (mr && mr.state !== "inactive") mr.stop();
  if (stream) stream.getTracks().forEach((t) => t.stop());
}

async function transcribe() {
  setOn(false);
  const blob = new Blob(chunks, { type: (mr && mr.mimeType) || "audio/mp4" });
  if (blob.size < 1000) { err.textContent = ""; return; }
  err.textContent = "Transcribing..."; mic.disabled = true;
  try {
    const r = await fetch("/api/transcribe", { method: "POST", headers: { "content-type": blob.type }, body: blob });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error);
    if (!d.text) throw new Error("I couldn't hear anything. Try again, or type your dream.");
    usedVoice = true; addText(d.text); err.textContent = "";
  } catch (e) {
    track("voice_input_error", { error: "transcribe_failed", mode: "rec" });
    err.textContent = (e && e.message) || DICTATE;
  }
  mic.disabled = false;
}

if (!mode) mic.hidden = true;
mic.onclick = () => {
  if (listening) { mode === "rec" ? stopRec() : rec && rec.stop(); return; }
  base = dream.value.trim(); err.textContent = "";
  mode === "rec" ? startRec() : startSR();
};

// Interpret
go.onclick = async () => {
  err.textContent = ""; speechSynthesis.cancel();
  if (listening) mode === "rec" ? stopRec() : rec && rec.stop();
  go.disabled = true; go.textContent = "Interpreting...";
  try {
    const r = await fetch("/api/interpret", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ dream: dream.value }) });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error || "Something went wrong.");
    $("text").textContent = d.analysis; $("result").hidden = false;
    $("rthanks").hidden = true; $("rsend").hidden = false; $("rating").value = 5; $("rv").textContent = 5;
    track("dream_interpreted", { used_voice_input: usedVoice });
    $("result").scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (e) { err.textContent = e.message; }
  go.disabled = false; go.textContent = "Interpret";
};

// Read aloud
if (!("speechSynthesis" in window)) speak.hidden = true;
speak.onclick = () => {
  if (speechSynthesis.speaking) { speechSynthesis.cancel(); speak.textContent = "▶ Read aloud"; return; }
  const u = new SpeechSynthesisUtterance($("text").textContent);
  u.onend = u.onerror = () => { speak.textContent = "▶ Read aloud"; };
  speak.textContent = "■ Stop"; speechSynthesis.speak(u); track("read_aloud_used");
};

// Dream counter: shown only once 10+ dreams have been analysed, counts up on load.
// The Worker injects the real number into the HTML (data-n) so the block is laid out at its final size.
// Preview for testing: add ?counter=preview (or ?counter=1234) to the URL.
(async () => {
  try {
    const box = $("counter"), el = $("count"), fmt = new Intl.NumberFormat();
    const q = new URLSearchParams(location.search).get("counter");
    let n = q ? (Number(q) || 1234) : Number(box.dataset.n);
    if (!q && !(n >= 0)) n = (await (await fetch("/api/count")).json()).count;
    if (!(n >= 10 || q)) return;
    el.textContent = fmt.format(n); box.hidden = false;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (document.fonts) await document.fonts.ready;
    el.style.minWidth = el.getBoundingClientRect().width + "px"; // hold final width while counting
    const t0 = performance.now(), dur = 1800;
    const tick = (t) => {
      const p = Math.min((t - t0) / dur, 1), e = 1 - Math.pow(1 - p, 3);
      el.textContent = fmt.format(Math.round(n * e));
      if (p < 1) requestAnimationFrame(tick);
    };
    el.textContent = "0"; el.classList.add("run"); requestAnimationFrame(tick);
  } catch {}
})();

// Accuracy rating (1-10)
$("rating").oninput = () => { $("rv").textContent = $("rating").value; };
$("rsend").onclick = () => {
  track("interpretation_rating", { value: Number($("rating").value) });
  $("rsend").hidden = true; $("rthanks").hidden = false;
};

// Demo video: muted autoplay loop, one-tap sound, no autoplay for reduced motion
(() => {
  const v = document.getElementById("demo"), b = document.getElementById("unmute");
  if (!v) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { v.removeAttribute("autoplay"); v.pause(); }
  const sync = () => { b.hidden = !v.muted; };
  b.addEventListener("click", () => { v.muted = false; v.currentTime = 0; v.play(); track("demo_unmute"); });
  v.addEventListener("volumechange", sync);
  v.addEventListener("play", () => track("demo_play"), { once: true });
})();

// Typewriter hero title (text stays in the HTML; no layout shift; skipped for reduced motion)
(() => {
  const h = document.getElementById("title");
  if (!h || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  window.twStarted = true;
  const text = h.textContent;
  h.setAttribute("aria-label", text);
  h.innerHTML = [...text].map(c => c === " " ? " " : `<span class="ch" aria-hidden="true">${c}</span>`).join("");
  const chars = [...h.querySelectorAll(".ch")];
  const cur = document.createElement("span"); cur.className = "cur"; cur.setAttribute("aria-hidden", "true");
  let i = 0;
  const step = () => {
    if (i >= chars.length) { setTimeout(() => cur.remove(), 2400); return; }
    const c = chars[i++]; c.classList.add("on"); c.appendChild(cur);
    setTimeout(step, /[.]/.test(c.textContent) ? 320 : 55 + Math.random() * 45);
  };
  if (!chars.length) return; chars[0].before(cur); setTimeout(step, 300);
})();

// Desktop parallax sunrise: the striped sun rises from behind the input card as you scroll.
(() => {
  const mq = matchMedia("(min-width: 960px) and (prefers-reduced-motion: no-preference)");
  const root = document.documentElement, sun = document.querySelector(".sun");
  if (!sun) return;
  let ticking = false;
  const update = () => {
    ticking = false;
    const vh = innerHeight, r = sun.getBoundingClientRect();
    const p = Math.min(1, Math.max(0, (vh - r.top) / (r.height + vh * 0.45)));
    root.style.setProperty("--sr", (1 - Math.pow(1 - p, 2)).toFixed(4));
    root.style.setProperty("--y", Math.round(scrollY) + "px");
  };
  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
  const apply = () => {
    if (mq.matches) {
      root.classList.add("px"); update();
      addEventListener("scroll", onScroll, { passive: true }); addEventListener("resize", onScroll);
    } else {
      root.classList.remove("px"); root.style.removeProperty("--sr"); root.style.removeProperty("--y");
      removeEventListener("scroll", onScroll); removeEventListener("resize", onScroll);
    }
  };
  mq.addEventListener("change", apply); apply();
})();
