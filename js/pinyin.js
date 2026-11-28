// ---------- Pinyin rendering ----------
function renderTextWithPinyin(text, show){
  // Prefer whole-text conversion (type:'all') so polyphonic characters get
  // context-aware readings; it returns one item per original character.
  // Fall back to per-character conversion if that is unavailable.
  const { pinyin } = window.pinyinPro || {};
  const chars = Array.from(text || "");
  let pys = null;
  if (pinyin){
    try{
      const all = pinyin(text, { type: "all", toneType: "symbol" });
      if (Array.isArray(all) && all.length === chars.length) pys = all.map(o => o && o.pinyin || "");
    }catch(e){ pys = null; }
  }

  const frag = document.createDocumentFragment();
  let i = 0;

  function makeChar(ch){
    const py = pys ? pys[i] : (pinyin ? pinyin(ch, { toneType: "symbol" }) : "");
    const span = document.createElement("span");
    span.className = "zh" + (show ? "" : " pyoff");
    span.setAttribute("role", "button");
    span.tabIndex = 0;
    span.dataset.py = (py || "").trim();

    const pyEl = document.createElement("span");
    pyEl.className = "py" + (show ? "" : " py-off");
    pyEl.textContent = (py || "").replace(/\s+/g," ");

    const hzEl = document.createElement("span");
    hzEl.className = "hz";
    hzEl.textContent = ch;

    span.appendChild(pyEl);
    span.appendChild(hzEl);
    return span;
  }

  for (const ch of chars){
    // keep punctuation / whitespace as-is
    frag.appendChild(isChineseChar(ch) ? makeChar(ch) : document.createTextNode(ch));
    i++;
  }

  const box = $("#display");
  box.innerHTML = "";
  box.appendChild(frag);
}

// ---------- Tap a character: reveal its pinyin + speak it ----------
const CharSpeech = (() => {
  const synth = window.speechSynthesis;
  let voice = null;

  function pickVoice(){
    if (!synth) return;
    const vs = synth.getVoices() || [];
    voice =
      vs.find(v => /^zh[-_]CN/i.test(v.lang)) ||
      vs.find(v => /^cmn/i.test(v.lang)) ||
      vs.find(v => /^zh/i.test(v.lang)) || null;
  }
  if (synth){
    pickVoice();
    if (typeof synth.addEventListener === "function") synth.addEventListener("voiceschanged", pickVoice);
    else synth.onvoiceschanged = pickVoice;
  }

  function speak(text){
    if (!synth || !window.SpeechSynthesisUtterance || !text) return;
    try{
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = (voice && voice.lang) || "zh-CN";
      if (voice) u.voice = voice;
      u.rate = 0.8;
      synth.speak(u);
    }catch(e){ console.warn("speech failed", e); }
  }
  return { speak, supported: !!synth };
})();

// A single character spoken alone gets its default reading. For a polyphonic
// character whose reading in context differs (e.g. 银行 → háng), speak a
// same-sounding common character that has only that one reading instead.
const SoundAlike = (() => {
  let index = null; // reading (tone marks) -> first single-reading common char
  function build(){
    index = new Map();
    const { pinyin } = window.pinyinPro || {};
    if (!pinyin || typeof COMMON_CHARS !== "string") return;
    for (const c of COMMON_CHARS){
      const all = pinyin(c, { multiple: true, type: "array", toneType: "symbol" });
      if (all.length === 1 && !index.has(all[0])) index.set(all[0], c);
    }
  }
  function forReading(ch, reading){
    const { pinyin } = window.pinyinPro || {};
    if (!pinyin || !reading) return ch;
    if (pinyin(ch, { toneType: "symbol" }) === reading) return ch; // default already right
    if (!index) build();
    return index.get(reading) || ch;
  }
  return { forReading };
})();

function onCharTap(zh){
  const pyEl = zh.querySelector(".py");
  const hzEl = zh.querySelector(".hz");
  // When pinyin display is off, tapping toggles this character's pinyin.
  if (pyEl && pyEl.classList.contains("py-off")){
    zh.classList.add("reveal");
    clearTimeout(zh._revealTimer);
    zh._revealTimer = setTimeout(() => zh.classList.remove("reveal"), 1500);
  }
  zh.classList.remove("tapped");
  void zh.offsetWidth; // restart flash animation
  zh.classList.add("tapped");
  const ch = hzEl ? hzEl.textContent : "";
  CharSpeech.speak(SoundAlike.forReading(ch, zh.dataset.py));
}

(function bindCharTap(){
  const box = document.getElementById("display");
  if (!box) return;
  box.addEventListener("click", (e) => {
    const zh = e.target.closest && e.target.closest(".zh");
    if (zh && box.contains(zh)) onCharTap(zh);
  });
  box.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const zh = e.target.closest && e.target.closest(".zh");
    if (zh){ e.preventDefault(); onCharTap(zh); }
  });
})();
