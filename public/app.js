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
