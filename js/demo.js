// ---------- 示范朗读（Azure 语音合成，经 worker/azure-proxy.js 的 /tts，备用 apps-script/AzureProxy.gs） ----------
// 按句合成、按句播放并高亮。打开「示范朗读」后，点任意文字从那一句开始读。
const DemoReader = (() => {
  let on = false;
  let allowed = false;
  let sentences = [];   // [{ start, end }]，按字（code point）的位置
  let cur = -1;
  let token = 0;        // 每次重新开始播放时 +1，用来丢弃过时的回调
  const cache = new Map();  // 句子内容 -> Promise<objectURL>
  const audio = new Audio();
  audio.preload = "auto";
  const SILENT = "data:audio/mpeg;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4Ljc2LjEwMAAAAAAAAAAAAAAA//tQxAADB8AhSmxhIIEVCSiJrDCQBTcu3UrAIwUdkRgQbFAZC1CQEwTJ9mjRvBA4UOLD8nKVOWfh+UlK3z/177OXrfOdKl7pyn3Xf//WreyTRUoAWgBgkOAGbZHBgG1OF6zM82DWbZaUmMBptgQhGjsyYqc9ae9XFz280948NMBWInljyzsNRFLPWdnZGWrddDsjK1unuSrVN9jJsK8KuQtQCtMBjCEtImISdNKJOopIpBFpNSMbIHCSRpRR5iakjTiyzLhchUUBwCgyKiweBv/7UsQbg8isVNoMPMjAAAA0gAAABEVFGmgqK////9bP/6XCykxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq";

  let cfDead = false;   // Cloudflare 的 /tts 不通时，本次改用 Apps Script
  function available(){ return azureEnabled(); }

  const END = /[。！？!?；;…\n]/;
  const CLOSE = /[”’」』）)"'\s]/;
  function split(text){
    const chars = Array.from(text || "");
    const out = [];
    let s = 0;
    for (let i = 0; i < chars.length; i++){
      if (!END.test(chars[i])) continue;
      let e = i + 1;
      while (e < chars.length && (END.test(chars[e]) || CLOSE.test(chars[e]))) e++;
      out.push({ start: s, end: e });
      s = e; i = e - 1;
    }
    if (s < chars.length) out.push({ start: s, end: chars.length });
    // 只保留有字可读的句子
    return out.filter(x => chars.slice(x.start, x.end).some(c => isChineseChar(c) || /[\p{L}\p{N}]/u.test(c)));
  }

  // 一句 -> [["文字"], ["行", "hang 2"], ...]（老师核查过的字带上读音）
  function items(seg){
    const chars = Array.from(currentText);
    const out = [];
    let buf = "";
    for (let i = seg.start; i < seg.end; i++){
      const ov = pyOverrides && pyOverrides[i];
      if (ov && isChineseChar(chars[i])){
        if (buf) out.push([buf]), buf = "";
        const num = ReadScore.symbolToNum(ov);             // hang2 / le0
        const tone = num.slice(-1) === "0" ? "5" : num.slice(-1);
        out.push([chars[i], num.slice(0, -1) + " " + tone]);
      } else buf += chars[i] === "\n" ? " " : chars[i];
    }
    if (buf.trim()) out.push([buf.trim()]);
    return out;
  }

  async function fetchCf(its){
    const r = await fetch(cfProxyUrl() + "/tts?q=" + encodeURIComponent(JSON.stringify(its)));
    if (!r.ok) throw new Error((await r.text().catch(() => "")) || ("HTTP " + r.status));
    return URL.createObjectURL(await r.blob());
  }
  async function fetchGas(its){
    const d = await gasAzureCall({ action: "tts", items: its });
    const bin = atob(d.mp3), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return URL.createObjectURL(new Blob([bytes], { type: "audio/mpeg" }));
  }
  async function synth(its){
    if (cfProxyUrl() && !cfDead){
      try{ return await fetchCf(its); }
      catch(e){ if (!gasProxyUrl()) throw e; cfDead = true; }
    }
    return fetchGas(its);
  }

  function audioFor(k){
    const its = items(sentences[k]);
    const key = JSON.stringify(its);
    if (!cache.has(key)){
      const p = synth(its);
      p.catch(() => cache.delete(key));
      cache.set(key, p);
    }
    return cache.get(key);
  }

  function highlight(k){
    document.querySelectorAll("#display .zh.speaking").forEach(el => el.classList.remove("speaking"));
    if (k < 0 || !sentences[k]) return;
    const { start, end } = sentences[k];
    let first = null;
    document.querySelectorAll("#display .zh").forEach(el => {
      const i = +el.dataset.i;
      if (i >= start && i < end){ el.classList.add("speaking"); first = first || el; }
    });
    if (first && first.scrollIntoView) first.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  function setHint(msg){ const h = $("#demoHint"); if (h) h.textContent = msg; }
  const IDLE_HINT = "点任意一句，从那句开始读。";

  async function playFrom(k){
    if (!sentences.length) return;
    const my = ++token;
    cur = k;
    highlight(k);
    setHint("正在朗读…");
    try{
      const src = await audioFor(k);
      if (my !== token) return;
      if (k + 1 < sentences.length) audioFor(k + 1).catch(() => {});  // 预取下一句
      audio.src = src;
      await audio.play();
    }catch(e){
      if (my !== token) return;
      highlight(-1);
      setHint("示范朗读失败：" + (e && e.message ? e.message : e));
    }
  }

  audio.addEventListener("ended", () => {
    if (!on || cur < 0) return;
    if (cur + 1 < sentences.length) playFrom(cur + 1);
    else { cur = -1; highlight(-1); setHint("读完了。" + IDLE_HINT); }
  });

  function unlock(){
    // 在点击当下先播一段静音，iOS 之后才允许同一个 audio 自动播放
    try{ audio.src = SILENT; const p = audio.play(); if (p && p.catch) p.catch(() => {}); }catch(_){}
  }

  function stop(){
    token++;
    cur = -1;
    try{ audio.pause(); }catch(_){}
    highlight(-1);
  }

  function setOn(v){
    on = !!v;
    const sw = $("#toggleDemo");
    if (sw){ sw.classList.toggle("on", on); sw.setAttribute("aria-checked", String(on)); }
    if (on){ unlock(); sentences = split(currentText); playFrom(0); }
    else { stop(); setHint("打开后从头朗读，也可以点任意一句从那句开始。"); }
  }

  // 学生点了第 i 个字：示范打开时，从这个字所在的句子开始读
  function tapChar(i){
    if (!on) return false;
    unlock();
    const k = sentences.findIndex(s => i >= s.start && i < s.end);
    if (k >= 0) playFrom(k);
    return true;
  }

  // 每次重新显示篇章时调用（allow：这份作业是否允许示范）
  function setup(allow){
    allowed = !!allow && available();
    const bar = $("#demoBar");
    if (bar) bar.classList.toggle("hidden", !allowed);
    if (!allowed && on) setOn(false);
    sentences = split(currentText);
    if (on && cur >= 0) highlight(cur);
  }

  const sw = document.getElementById("toggleDemo");
  if (sw) sw.addEventListener("click", () => setOn(!on));

  return { setup, tapChar, stop, split, refresh: () => highlight(cur), isOn: () => on };
})();
