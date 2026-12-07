const $ = (id) => document.getElementById(id);
const dream = $("dream"), err = $("err"), go = $("go"), mic = $("mic"), speak = $("speak");

// Voice input
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null, listening = false, base = "";
if (!SR) { mic.hidden = true; } else {
  rec = new SR(); rec.continuous = true; rec.interimResults = true; rec.lang = navigator.language || "en-US";
  rec.onresult = (e) => {
    let t = ""; for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript;
    dream.value = (base ? base + " " : "") + t;
  };
  rec.onend = () => { listening = false; mic.classList.remove("on"); };
  rec.onerror = () => { err.textContent = "Couldn't access the microphone. You can type instead."; };
  mic.onclick = () => {
    if (listening) { rec.stop(); return; }
    base = dream.value.trim(); err.textContent = "";
    try { rec.start(); listening = true; mic.classList.add("on"); } catch {}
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
  speak.textContent = "■ Stop"; speechSynthesis.speak(u);
};
