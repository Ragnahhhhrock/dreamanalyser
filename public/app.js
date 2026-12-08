const $ = (id) => document.getElementById(id);
const track = (name, params) => { try { window.gtag && gtag("event", name, params || {}); } catch {} };
const dream = $("dream"), err = $("err"), note = $("note"), go = $("go"), mic = $("mic"), speak = $("speak");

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
  mr.start(); setOn(true); err.textContent = ""; note.textContent = "Recording... tap the red button again to stop.";
  stopTimer = setTimeout(stopRec, 120000);
  track("voice_input_used", { mode: "rec" });
}
function stopRec() {
  clearTimeout(stopTimer); if (note.textContent.startsWith("Recording")) note.textContent = "";
  if (mr && mr.state !== "inactive") mr.stop();
  if (stream) stream.getTracks().forEach((t) => t.stop());
}

async function transcribe() {
  setOn(false);
  const blob = new Blob(chunks, { type: (mr && mr.mimeType) || "audio/mp4" });
  if (blob.size < 1000) { err.textContent = ""; return; }
  err.textContent = ""; note.textContent = "Turning your voice into text. This takes a few seconds."; mic.disabled = true; go.disabled = true;
  try {
    const r = await fetch("/api/transcribe", { method: "POST", headers: { "content-type": blob.type }, body: blob });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error);
    if (!d.text) throw new Error("I couldn't hear anything. Try again, or type your dream.");
    usedVoice = true; addText(d.text); err.textContent = ""; note.textContent = "";
  } catch (e) {
    track("voice_input_error", { error: "transcribe_failed", mode: "rec" });
    note.textContent = ""; err.textContent = (e && e.message) || DICTATE;
  }
  mic.disabled = false; go.disabled = false;
}

if (!mode) mic.hidden = true;
mic.onclick = () => {
  if (listening) { mode === "rec" ? stopRec() : rec && rec.stop(); return; }
  base = dream.value.trim(); err.textContent = "";
  mode === "rec" ? startRec() : startSR();
};

// Interpret, with a progress state on the button so people know what is happening and how long it takes.
// The answer streams from the Worker, so the bar follows real progress (characters received against a
// typical ~1,600 character answer), with a slow time-based creep so it never stalls, capped at 95% until done.
const golabel = $("golabel");
const GO = "What does it mean?", TYPICAL = 10, EXPECT = 1600, ERR_MARK = "\u0000ERR";
const STAGES = [[0, "Reading your dream"], [0.22, "Looking for symbols"], [0.5, "Finding the meaning"], [0.78, "Writing it up"]];
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
let prog = null;
function progStart() {
  const t0 = performance.now(), st = { p: 0, chars: 0, stage: -1, slow: false, t0 };
  prog = st;
  go.disabled = true; go.classList.remove("done"); go.classList.add("busy"); go.setAttribute("aria-busy", "true");
  note.textContent = "This usually takes 5 to 10 seconds.";
  const tick = () => {
    if (prog !== st) return;
    const s = (performance.now() - t0) / 1000;
    const time = 0.6 * (1 - Math.exp(-s / 14)); // creeps toward 60% if nothing arrives
    const real = st.chars ? 0.15 + 0.8 * Math.min(1, st.chars / EXPECT) : 0;
    st.p = Math.min(0.95, Math.max(st.p, time, real));
    go.style.setProperty("--pr", st.p.toFixed(3));
    let k = 0; while (k < STAGES.length - 1 && st.p >= STAGES[k + 1][0]) k++;
    if (k !== st.stage) { st.stage = k; golabel.textContent = STAGES[k][1] + "…"; }
    if (!st.slow && s > TYPICAL * 2) { st.slow = true; note.textContent = "Still working. Longer dreams can take a little more time."; }
    st.timer = setTimeout(tick, still() ? 1000 : 250);
  };
  tick();
}
function progEnd(ok) {
  const st = prog; prog = null; if (st) clearTimeout(st.timer);
  go.classList.remove("busy"); go.removeAttribute("aria-busy");
  if (ok) { go.classList.add("done"); go.style.setProperty("--pr", 1); track("interpret_time", { seconds: Math.round((performance.now() - st.t0) / 1000) }); }
  else go.style.setProperty("--pr", 0);
  note.textContent = ok ? "Done. Your interpretation is below." : "";
  golabel.textContent = GO; go.disabled = false;
  if (ok) setTimeout(() => { go.classList.remove("done"); go.style.setProperty("--pr", 0); if (note.textContent.startsWith("Done")) note.textContent = ""; }, 4000);
}

go.onclick = async () => {
  err.textContent = ""; stopRead();
  if (listening) mode === "rec" ? stopRec() : rec && rec.stop();
  progStart();
  const ac = new AbortController(), kill = setTimeout(() => ac.abort(), 90000);
  try {
    const r = await fetch("/api/interpret", { method: "POST", signal: ac.signal, headers: { "content-type": "application/json" }, body: JSON.stringify({ dream: dream.value, stream: true }) });
    let text = "";
    if ((r.headers.get("content-type") || "").includes("application/json")) {
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Something went wrong.");
      text = d.analysis || "";
    } else if (r.body && r.body.getReader) {
      const rd = r.body.getReader(), dec = new TextDecoder();
      for (;;) {
        const { done, value } = await rd.read(); if (done) break;
        text += dec.decode(value, { stream: true }); if (prog) prog.chars = text.length;
      }
    } else text = await r.text();
    if (!r.ok || text.includes(ERR_MARK) || !text.trim()) throw new Error("The interpreter stopped part way. Please try again.");
    $("text").textContent = text.trim(); $("result").hidden = false;
    $("rthanks").hidden = true; $("rsend").hidden = false; $("rating").value = 5; $("rv").textContent = 5;
    progEnd(true);
    track("dream_interpreted", { used_voice_input: usedVoice });
    $("result").scrollIntoView({ behavior: still() ? "auto" : "smooth", block: "start" });
  } catch (e) {
    progEnd(false);
    err.textContent = e.name === "AbortError" ? "This is taking much longer than usual. Please try again in a moment."
      : e instanceof TypeError ? "Couldn't reach the interpreter. Check your connection and try again." : e.message;
  }
  clearTimeout(kill);
};

// Read aloud with a word-by-word highlight and equaliser bars on the button.
// Mobile fixes: iOS/Android often never fire "boundary" events, so a timer estimates word
// timing per sentence; Android Chrome cuts off long utterances, so text is spoken a sentence at a time.
// iOS (Safari and Chrome, both WebKit) gets server audio played through an <audio> element instead.
if (!("speechSynthesis" in window) && !IOS) speak.hidden = true;
const aud = new Audio(); aud.preload = "auto"; aud.setAttribute("playsinline", "");
const LABEL = "▶ Read aloud";
// Voices load asynchronously on mobile; pick a local English voice when available.
let voice = null;
const pickVoice = () => {
  const vs = speechSynthesis.getVoices(); if (!vs.length) return;
  const lang = (navigator.language || "en-US").toLowerCase();
  const en = vs.filter(v => /^en/i.test(v.lang));
  voice = en.find(v => v.lang.toLowerCase().replace("_", "-") === lang && v.localService)
    || en.find(v => v.localService && v.default) || en.find(v => v.localService) || en[0] || vs.find(v => v.default) || vs[0];
};
if ("speechSynthesis" in window) { pickVoice(); speechSynthesis.addEventListener?.("voiceschanged", pickVoice); }
let ra = null; // current read-aloud run
const stopRead = () => {
  if (ra) { ra.dead = true; clearTimeout(ra.timer); clearTimeout(ra.watch); cancelAnimationFrame(ra.raf); ra = null; }
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  if (!aud.paused) aud.pause();
  $("text").querySelectorAll(".rw.on").forEach(w => w.classList.remove("on"));
  $("text").classList.remove("reading");
  speak.classList.remove("talking"); speak.textContent = LABEL;
  if (note.textContent.startsWith("Preparing")) note.textContent = "";
};
speak.onclick = () => {
  if (ra) { stopRead(); return; }
  const box = $("text"), text = box.textContent;
  // Wrap words in spans (text content unchanged), remembering each word's char offset.
  const parts = text.split(/(\s+)/); let off = 0; const words = [];
  box.textContent = "";
  for (const p of parts) {
    if (p && !/^\s+$/.test(p)) { const w = document.createElement("span"); w.className = "rw"; w.textContent = p; box.append(w); words.push({ el: w, at: off, len: p.length }); }
    else if (p) box.append(p);
    off += p.length;
  }
  // Sentence chunks: [start, end) char offsets.
  const chunks = []; const re = /[^.!?\n]+[.!?]*["')\]]*\s*/g; let m;
  while ((m = re.exec(text))) if (m[0].trim()) chunks.push([m.index, m.index + m[0].length]);
  if (!chunks.length) return;
  const run = ra = { dead: false, timer: 0, cur: null };
  const mark = (w) => { if (run.cur) run.cur.el.classList.remove("on"); run.cur = w; if (w) { w.el.classList.add("on"); } };
  if (IOS) { readAudio(run, text, words, mark); track("read_aloud_used", { engine: "server" }); return; }
  const wordAt = (i) => { for (let k = words.length - 1; k >= 0; k--) if (words[k].at <= i) return words[k]; return null; };
  // Only cancel if something is queued: Chrome on Android drops a speak() made right after cancel().
  if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel();
  speechSynthesis.resume(); // un-stick a paused engine (Chrome/iOS)
  if (!voice) pickVoice();
  box.classList.add("reading");
  speak.innerHTML = '<span class="eq" aria-hidden="true"><i></i><i></i><i></i></span>■ Stop';
  speak.classList.add("talking");
  const say = (ci) => {
    if (run.dead) return;
    if (ci >= chunks.length) { stopRead(); return; }
    const [a, b] = chunks[ci], cw = words.filter(w => w.at >= a && w.at < b);
    const u = new SpeechSynthesisUtterance(text.slice(a, b));
    if (voice) { u.voice = voice; u.lang = voice.lang; } else u.lang = navigator.language || "en-US";
    u.volume = 1; u.rate = 1; u.pitch = 1;
    let gotBoundary = false;
    u.onboundary = (e) => {
      if (run.dead || (e.name && e.name !== "word")) return;
      gotBoundary = true; clearTimeout(run.timer); mark(wordAt(a + e.charIndex));
    };
    u.onstart = () => {
      if (run.dead) return;
      run.started = true; clearTimeout(run.watch);
      mark(cw[0]);
      // Fallback: about 170 wpm, longer words take longer, small pause after punctuation.
      let k = 0;
      const next = () => {
        if (run.dead || gotBoundary || ++k >= cw.length) return;
        mark(cw[k]); run.timer = setTimeout(next, dur(cw[k]));
      };
      const dur = (w) => 140 + w.len * 45 + (/[,;:]$/.test(w.el.textContent) ? 180 : 0);
      run.timer = setTimeout(next, dur(cw[0]));
    };
    u.onend = () => { clearTimeout(run.timer); say(ci + 1); };
    u.onerror = (e) => { if (e.error !== "interrupted" && e.error !== "canceled") stopRead(); };
    speechSynthesis.speak(u);
  };
  say(0); track("read_aloud_used");
  // If nothing starts, retry once, then tell the user why it may be silent.
  run.watch = setTimeout(() => {
    if (run.dead || run.started) return;
    speechSynthesis.cancel(); speechSynthesis.resume(); say(0);
    run.watch = setTimeout(() => {
      if (run.dead || run.started) return;
      stopRead(); err.textContent = "No sound? Turn off silent mode, check your volume, then tap Read aloud again.";
    }, 2500);
  }, 1500);
};

// iOS: src set and play() called synchronously inside the tap, so WebKit allows the sound.
// <audio> ignores the silent switch. Highlight follows playback time, weighted by word length.
function readAudio(run, text, words, mark) {
  $("text").classList.add("reading");
  speak.innerHTML = '<span class="eq" aria-hidden="true"><i></i><i></i><i></i></span>■ Stop';
  speak.classList.add("talking");
  const wt = (w) => w.len + 2 + (/[.!?]$/.test(w.el.textContent) ? 6 : /[,;:]$/.test(w.el.textContent) ? 3 : 0);
  const total = words.reduce((t, w) => t + wt(w), 0);
  const url = "/api/tts?t=" + encodeURIComponent(text.slice(0, 3000));
  if (aud.dataset.src !== url) { aud.src = url; aud.dataset.src = url; } else aud.currentTime = 0;
  const tick = () => {
    if (run.dead) return;
    if (aud.duration > 0 && !aud.paused) {
      let at = (aud.currentTime / aud.duration) * total, k = 0;
      while (k < words.length - 1 && (at -= wt(words[k])) > 0) k++;
      if (run.cur !== words[k]) mark(words[k]);
    }
    run.raf = requestAnimationFrame(tick);
  };
  if (aud.readyState < 3) { speak.innerHTML = '<span class="spin" aria-hidden="true"></span>Preparing audio…'; note.textContent = "Preparing audio. This takes a few seconds."; }
  aud.onplaying = () => { if (run.dead) return; speak.innerHTML = '<span class="eq" aria-hidden="true"><i></i><i></i><i></i></span>■ Stop'; if (note.textContent.startsWith("Preparing")) note.textContent = ""; };
  aud.onended = () => { if (!run.dead) stopRead(); };
  aud.onerror = () => { if (run.dead) return; stopRead(); aud.removeAttribute("src"); delete aud.dataset.src; err.textContent = "Read aloud couldn't load. Please try again."; };
  const p = aud.play();
  if (p && p.catch) p.catch((e) => { if (run.dead || e.name === "AbortError") return; stopRead(); err.textContent = "Tap Read aloud again to play."; });
  run.raf = requestAnimationFrame(tick);
}

// Dream counter: shown only once 10+ dreams have been analysed, counts up from 0 when it comes into view
// (straight away on load if it is on screen, otherwise when scrolled to).
// The Worker injects the real number into the HTML (data-n). A hidden copy of the final number (::before, data-f)
// holds the box at its final width, so counting never shifts layout, even before the web font loads.
// Preview for testing: add ?counter=preview (or ?counter=1234) to the URL.
(async () => {
  try {
    const box = $("counter"), el = $("count"), fmt = new Intl.NumberFormat("en-US");
    const q = new URLSearchParams(location.search).get("counter");
    let n = q ? (Number(q) || 1234) : Number(box.dataset.n);
    if (!q && !(n >= 0)) n = (await (await fetch("/api/count")).json()).count;
    if (!(n >= 10 || q)) return;
    const final = fmt.format(n);
    el.dataset.f = final; el.setAttribute("aria-label", final); el.textContent = final; box.hidden = false;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.textContent = "0"; el.classList.add("run");
    const go = () => {
      const t0 = performance.now(), dur = 2400;
      const tick = (t) => {
        const p = Math.min((t - t0) / dur, 1), e = 1 - Math.pow(1 - p, 4); // ease-out quart
        el.textContent = fmt.format(Math.round(n * e));
        if (p < 1) requestAnimationFrame(tick); else box.classList.add("done");
      };
      requestAnimationFrame(tick);
    };
    if (!("IntersectionObserver" in window)) return go();
    const io = new IntersectionObserver((es) => {
      if (es.some((x) => x.isIntersecting)) { io.disconnect(); go(); }
    }, { threshold: 0.6 });
    io.observe(box);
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

// Hero headline: six animated headlines play in turn on a loop (text stays in the HTML for SEO;
// min-height is set to the tallest variant so the hero never jumps; reduced motion keeps the static headline)
(() => {
  const h = document.getElementById("title");
  if (!h || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  window.twStarted = true;
  const base = h.textContent.trim();
  h.setAttribute("aria-label", base);
  const esc = s => s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const letters = (s, cls) => s.split(" ").map(w => `<span class="hw">${[...w].map(c => `<span class="${cls}">${esc(c)}</span>`).join("")}</span>`).join(" ");
  const HOLD = 3200;
  let timers = [];
  const at = (f, ms) => timers.push(setTimeout(f, ms));
  const V = [
    { cls: "hx-tw", html: () => letters(base, "ch"), run(next) {
      const chars = [...h.querySelectorAll(".ch")], cur = document.createElement("span");
      cur.className = "cur"; let t = 300;
      chars.forEach(c => { at(() => { c.classList.add("on"); c.appendChild(cur); }, t); t += /[.]/.test(c.textContent) ? 320 : 55 + Math.random() * 45; });
      at(() => cur.remove(), t + 1800); at(next, t + HOLD);
    } },
    { cls: "hx-rise", html: () => ["Wake up.", "Write it down.", "Work it out."].map((t, i) => `<span class="mask"><span style="animation-delay:${0.15 + i * 0.45}s">${esc(t)}</span></span>`).join(""), run(next) { at(next, 1600 + HOLD); } },
    { cls: "hx-wipe", html: () => esc("Every dream has a morning after."), run(next) { at(next, 1600 + HOLD); } },
    { cls: "hx-drop", html: () => letters("What was that dream about?", "lt"), run(next) {
      const L = h.querySelectorAll(".lt"); L.forEach((l, i) => { l.style.animationDelay = (0.1 + i * 0.045) + "s"; });
      at(next, L.length * 45 + 700 + HOLD);
    } },
    { cls: "hx-never", html: () => `It was <span class="ins"></span><span class="cur" hidden></span>just a dream.`, run(next) {
      const ins = h.querySelector(".ins"), cur = h.querySelector(".cur");
      at(() => { cur.hidden = false; }, 900);
      [..."never "].forEach((c, i) => at(() => { ins.textContent += c; }, 1500 + i * 110));
      at(() => { cur.hidden = true; }, 3000); at(next, 2300 + HOLD);
    } },
    { cls: "hx-stamp", html: () => ["Dreamt", "it?", "Decode", "it."].map((w, i) => `<span class="hw" style="animation-delay:${0.15 + i * 0.32}s;--r:${[-2, 1.5, -1, 2][i]}deg">${esc(w)}</span>`).join(" "), run(next) { at(next, 1600 + HOLD); } }
  ];
  // Reserve the tallest variant's height so the page below never moves.
  const measure = () => {
    const m = h.cloneNode(false); m.removeAttribute("id"); m.removeAttribute("aria-label");
    m.setAttribute("aria-hidden", "true");
    m.style.cssText = `position:absolute;visibility:hidden;left:0;top:0;width:${h.clientWidth}px;min-height:0`;
    h.parentNode.appendChild(m);
    let max = 0;
    V.forEach(v => { m.className = "hx-final " + v.cls; m.innerHTML = v.html(); max = Math.max(max, m.offsetHeight); });
    m.remove(); h.style.minHeight = max + "px";
  };
  let i = 0;
  const show = () => {
    timers.forEach(clearTimeout); timers = [];
    const v = V[i];
    h.className = v.cls; h.innerHTML = `<span class="hx" aria-hidden="true">${v.html()}</span>`;
    document.documentElement.classList.remove("tw");
    v.run(() => { h.classList.add("hx-out"); at(() => { i = (i + 1) % V.length; show(); }, 380); });
  };
  measure(); show();
  if (document.fonts) document.fonts.ready.then(measure);
  let rz; addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(measure, 150); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) { timers.forEach(clearTimeout); timers = []; } else show(); });
})();

// Scroll sunrise (all widths): one solid round sun rises from behind the cloud bank on the horizon
// (the middle of the demo video) as you scroll, and settles near the top of the screen.
// The sky's blue bands on .top end at the same horizon. Reduced motion: shown risen.
(() => {
  const top = document.querySelector(".top"), hero = document.querySelector(".hero"), sun = document.querySelector(".sun");
  const title = document.getElementById("title"), video = document.querySelector(".demo video");
  if (!top || !hero || !sun || !title || !video) return;
  const still = matchMedia("(prefers-reduced-motion: reduce)"), wide = matchMedia("(min-width: 760px)");
  let range = 300, start = 0, heroY = 0, night = 0, ticking = false;
  const set = () => {
    ticking = false;
    const x = still.matches ? 1 : Math.min(1, Math.max(0, scrollY / range));
    const p = 1 - Math.pow(1 - x, 2);
    // risen: the sun's top sits just under the top of the screen; reduced motion parks it behind the headline
    const goal = (still.matches ? title.offsetTop : Math.max(scrollY - heroY, 0) + innerHeight * (wide.matches ? 0.04 : 0.02));
    hero.style.setProperty("--p", p.toFixed(4));
    hero.style.setProperty("--sy", Math.round(start + (goal - start) * p) + "px");
    // night to day: the moon starts high in the sky and sinks behind the cloud bank as the sun rises
    hero.style.setProperty("--my", Math.round(night + (start - night) * Math.min(1, p * 1.15)) + "px");
    sky(still.matches ? 1 : p);
  };
  // sky bands for night, dawn and day (top band first): night -> dawn over the first half of the rise, dawn -> day over the second
  const NIGHT = ["#0a1838", "#0f2148", "#152b59", "#1c376b"], DAWN = ["#17407f", "#2f62ad", "#7fa3d6", "#ffc58a"], DAY = ["#1f6fd1", "#3a8ae0", "#5fa5ec", "#8ec4f6"];
  const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const mix = (a, b, k) => "rgb(" + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * k)).join(",") + ")";
  const sky = (p) => {
    const k = p < 0.5 ? p * 2 : (p - 0.5) * 2, from = p < 0.5 ? NIGHT : DAWN, to = p < 0.5 ? DAWN : DAY;
    for (let i = 0; i < 4; i++) top.style.setProperty("--s" + (i + 1), mix(from[i], to[i], k));
    top.style.setProperty("--nt", (1 - p).toFixed(3));
    if (meta) meta.content = p < 0.5 ? NIGHT[0] : DAY[0];
  };
  const meta = document.querySelector('meta[name="theme-color"]');
  // stars: a fixed scatter of cream dots and a few saffron twinkles in the upper sky
  const stars = document.querySelector(".stars");
  if (stars && !stars.children.length) {
    let seed = 7; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
    for (let i = 0; i < 46; i++) {
      const s = document.createElement("i"), big = i % 6 === 0;
      if (big) s.className = "big";
      s.style.cssText = "--x:" + (rnd() * 98).toFixed(1) + "%;--y:" + (rnd() * 70).toFixed(1) + "%;--z:" + (big ? 14 + rnd() * 10 : 2 + rnd() * 3).toFixed(1) + "px;--t:" + (2 + rnd() * 3).toFixed(1) + "s;--o:-" + (rnd() * 4).toFixed(1) + "s";
      stars.appendChild(s);
    }
  }
  const measure = () => {
    const tr = top.getBoundingClientRect(), h = hero.getBoundingClientRect(), v = video.getBoundingClientRect();
    heroY = h.top + scrollY;
    const hz = v.top + v.height / 2 - h.top;
    hero.style.setProperty("--hz", Math.round(hz) + "px");
    top.style.setProperty("--hzt", Math.round(v.top + v.height / 2 - tr.top) + "px");
    // .sun spans the full viewport width: desktop sun sits right of centre, mobile sun is centred
    const w = document.documentElement.clientWidth, sz = wide.matches ? Math.min(470, w * 0.42) : Math.min(320, w * 0.82);
    const sx = wide.matches ? w / 2 + Math.min(w * 0.06, 80) : (w - sz) / 2;
    hero.style.setProperty("--sz", Math.round(sz) + "px");
    hero.style.setProperty("--sx", Math.round(sx) + "px");
    start = hz + 8;
    // the moon: desktop 60% of the sun on the sun's path; phone a small moon in the gap right of "Wake up."
    const mz = Math.round(wide.matches ? sz * 0.6 : Math.min(118, w * 0.3));
    hero.style.setProperty("--mz", mz + "px");
    hero.style.setProperty("--mx", Math.round(wide.matches ? sx + (sz - mz) / 2 : w - mz - 12) + "px");
    night = wide.matches ? innerHeight * 0.04 + mz * 0.1 : title.offsetTop - mz * 0.45;
    range = Math.max(200, innerHeight * 0.45);
    hero.classList.add("sr"); set();
  };
  addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(set); } }, { passive: true });
  new ResizeObserver(measure).observe(hero);
  addEventListener("resize", measure);
  still.addEventListener("change", set);
  if (document.fonts) document.fonts.ready.then(measure);
  measure();
})();
