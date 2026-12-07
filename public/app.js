const $ = (id) => document.getElementById(id);
const track = (name, params) => { try { window.gtag && gtag("event", name, params || {}); } catch {} };
const dream = $("dream"), err = $("err"), go = $("go"), mic = $("mic"), speak = $("speak");

// Voice input
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let usedVoice = false, rec = null, listening = false, base = "";
if (!SR) { mic.hidden = true; } else {
  rec = new SR(); rec.continuous = true; rec.interimResults = true; rec.lang = navigator.language || "en-US";
  rec.onresult = (e) => {
    usedVoice = true;
    let t = ""; for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript;
    dream.value = (base ? base + " " : "") + t;
  };
  rec.onend = () => { listening = false; mic.classList.remove("on"); };
  rec.onerror = () => { err.textContent = "Couldn't access the microphone. You can type instead."; };
  mic.onclick = () => {
    if (listening) { rec.stop(); return; }
    base = dream.value.trim(); err.textContent = "";
    try { rec.start(); listening = true; mic.classList.add("on"); track("voice_input_used"); } catch {}
  };
}

// Interpret
go.onclick = async () => {
  err.textContent = ""; speechSynthesis.cancel();
  if (listening) rec.stop();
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

// Dream counter: shown only once 10+ dreams have been analysed, animated on load
(async () => {
  try {
    const { count } = await (await fetch("/api/count")).json();
    if (!(count >= 10)) return;
    $("counter").hidden = false;
    const el = $("count"), fmt = new Intl.NumberFormat();
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { el.textContent = fmt.format(count); return; }
    const t0 = performance.now(), dur = 1500;
    const tick = (t) => {
      const p = Math.min((t - t0) / dur, 1), e = 1 - Math.pow(1 - p, 3);
      el.textContent = fmt.format(Math.round(count * e));
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  } catch {}
})();

// Accuracy rating (1-10)
$("rating").oninput = () => { $("rv").textContent = $("rating").value; };
$("rsend").onclick = () => {
  track("interpretation_rating", { value: Number($("rating").value) });
  $("rsend").hidden = true; $("rthanks").hidden = false;
};

// Example chips and theme cards fill the dream box
document.querySelectorAll("[data-d]").forEach((b) => b.addEventListener("click", () => {
  dream.value = b.dataset.d; dream.focus();
  $("try").scrollIntoView({ behavior: "smooth", block: "center" });
  track("example_selected", { label: b.textContent.trim().slice(0, 30) });
}));
// Scroll reveal
const io = "IntersectionObserver" in window ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: 0.12 }) : null;
document.querySelectorAll(".reveal").forEach((el) => io ? io.observe(el) : el.classList.add("in"));
// Starfield
(() => {
  const c = $("stars"), x = c.getContext("2d"); let w, h, st = [];
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const size = () => { w = c.width = innerWidth; h = c.height = innerHeight; st = Array.from({ length: Math.round(w * h / 9000) }, () => ({ x: Math.random() * w, y: Math.random() * h, r: Math.random() * 1.4 + .3, p: Math.random() * 6.3 })); };
  const draw = (t) => { x.clearRect(0, 0, w, h); for (const s of st) { x.globalAlpha = .35 + .65 * Math.abs(Math.sin(s.p + t / 1600)); x.fillStyle = "#fff"; x.beginPath(); x.arc(s.x, s.y, s.r, 0, 6.3); x.fill(); } if (!calm) requestAnimationFrame(draw); };
  addEventListener("resize", size); size(); requestAnimationFrame(draw);
})();

// Looping demo: types a dream, shows shimmer, then the reading
(() => {
  const dt = $("dtype"), res = $("dres"), tx = $("dtext"), lines = res.querySelector(".lines");
  if (!dt) return;
  const dream = "I was flying over a dark ocean, chased by a huge wave, but I wasn't scared.";
  const read = "Flying points to freedom and a wider view of something weighing on you. The wave can stand for emotions that feel bigger than you, and your calm suggests growing confidence in handling them. What feels big in your life right now?";
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (calm) { dt.textContent = dream; lines.style.display = "none"; tx.textContent = read; return; }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  let seen = false; new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { seen = true; o.disconnect(); } }).observe(res);
  (async () => { for (;;) {
    while (!seen) await wait(300);
    dt.textContent = ""; tx.textContent = ""; lines.style.display = "none";
    for (const ch of dream) { dt.textContent += ch; await wait(28); }
    lines.style.display = "grid"; await wait(1300); lines.style.display = "none";
    for (const w of read.split(" ")) { tx.textContent += (tx.textContent ? " " : "") + w; await wait(55); }
    await wait(4500);
  } })();
})();
