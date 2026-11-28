// 朗读练习 · Azure 语音服务（Google Apps Script）
// 保管 Azure 密钥，替网页调用 Azure 的发音评分（assess）和示范朗读（tts）。
// 网站默认用作者部署的这一份；老师也可以自己部署一份，在网页「设置 → 3. 语音服务」里填上网址，用自己的额度。
//
// 部署：
//   1. 打开 script.google.com → 新建项目，把本文件全部内容粘贴进去，保存。
//   2. 左侧齿轮「项目设置」→ 最下面「脚本属性」→ 添加：
//        AZURE_SPEECH_KEY     Azure 语音服务的 KEY 1
//        AZURE_SPEECH_REGION  southeastasia
//        AZURE_TTS_VOICE      （可选）示范朗读的声音，默认 zh-CN-XiaoxiaoNeural
//   3. 右上角「部署 → 新建部署」，类型选「网页应用」，执行身份「我」，谁可以访问「任何人」，部署并授权。
//   4. 复制网页应用网址（…/exec），填到网页「设置 → 3. 语音服务」（或网站 js/config.js 的 AZURE_GAS_URL）。
//   自检：在浏览器打开 网址?action=ping ，应看到 "ok": true。

const MAX_AUDIO_BYTES = 2500000;   // 约 60 秒 16kHz 单声道 WAV
const MAX_TTS_CHARS = 300;         // 每句最多字数
const MAX_CALLS_PER_MINUTE = 120;  // 防刷：全站每分钟最多调用次数

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.action === "ping") {
    const pr = PropertiesService.getScriptProperties();
    return json_({ ok: !!pr.getProperty("AZURE_SPEECH_KEY") && !!pr.getProperty("AZURE_SPEECH_REGION"),
      service: "pracread-azure-gas", hasKey: !!pr.getProperty("AZURE_SPEECH_KEY"),
      region: pr.getProperty("AZURE_SPEECH_REGION") || null, tts: true });
  }
  return json_({ ok: false, error: "Not found" });
}

function doPost(e) {
  let req = {};
  try { req = JSON.parse((e && e.postData && e.postData.contents) || "{}"); } catch (_) {}
  try {
    rateLimit_();
    if (req.action === "assess") return json_(assess_(req));
    if (req.action === "tts") return json_(tts_(req));
    throw new Error("未知操作");
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function cfg_() {
  const pr = PropertiesService.getScriptProperties();
  const key = pr.getProperty("AZURE_SPEECH_KEY"), region = pr.getProperty("AZURE_SPEECH_REGION");
  if (!key || !region) throw new Error("Apps Script 还没设置 AZURE_SPEECH_KEY / AZURE_SPEECH_REGION");
  return { key, region, voice: pr.getProperty("AZURE_TTS_VOICE") || "zh-CN-XiaoxiaoNeural" };
}

function rateLimit_() {
  const cache = CacheService.getScriptCache();
  const k = "rl" + Math.floor(Date.now() / 60000);
  const n = Number(cache.get(k) || 0) + 1;
  cache.put(k, String(n), 120);
  if (n > MAX_CALLS_PER_MINUTE) throw new Error("服务繁忙，请稍后再试。");
}

// ---------- 发音评分 ----------
function assess_(req) {
  const c = cfg_();
  const ref = String(req.ref || "").trim();
  if (!ref || ref.length > 600) throw new Error("缺少原文或原文过长（最多 600 字）");
  const bytes = Utilities.base64Decode(String(req.wav || ""));
  if (bytes.length < 1000) throw new Error("录音为空");
  if (bytes.length > MAX_AUDIO_BYTES) throw new Error("录音过长（最多约 60 秒）");

  const pa = { ReferenceText: ref, GradingSystem: "HundredMark", Granularity: "Phoneme",
    Dimension: "Comprehensive", EnableMiscue: true };
  const resp = UrlFetchApp.fetch(
    "https://" + c.region + ".stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=zh-CN&format=detailed", {
    method: "post",
    contentType: "audio/wav; codecs=audio/pcm; samplerate=16000",
    headers: {
      "Ocp-Apim-Subscription-Key": c.key,
      "Accept": "application/json",
      "Pronunciation-Assessment": Utilities.base64Encode(JSON.stringify(pa), Utilities.Charset.UTF_8)
    },
    payload: bytes,
    muteHttpExceptions: true
  });
  const code = resp.getResponseCode(), body = resp.getContentText();
  if (code !== 200) throw new Error("Azure 返回 " + code + (code === 401 ? "（密钥或区域不对）" : "") + "：" + body.slice(0, 300));
  return { ok: true, result: JSON.parse(body) };
}

// ---------- 示范朗读 ----------
function xml_(s) {
  return String(s).replace(/[<>&"']/g, function (ch) {
    return { "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" }[ch];
  });
}

function tts_(req) {
  const c = cfg_();
  const items = req.items;
  if (!Array.isArray(items) || !items.length) throw new Error("缺少要朗读的文字");
  let body = "", total = 0;
  items.forEach(function (it) {
    if (!Array.isArray(it) || typeof it[0] !== "string") throw new Error("格式不对");
    total += it[0].length;
    const ph = typeof it[1] === "string" && /^[a-z]{1,6} [1-5]$/.test(it[1]) ? it[1] : "";
    body += ph ? '<phoneme alphabet="sapi" ph="' + ph + '">' + xml_(it[0]) + "</phoneme>" : xml_(it[0]);
  });
  if (!total || total > MAX_TTS_CHARS) throw new Error("文字为空或太长（每句最多 " + MAX_TTS_CHARS + " 字）");

  const ssml = '<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="zh-CN">' +
    '<voice name="' + xml_(c.voice) + '"><prosody rate="-10%">' + body + "</prosody></voice></speak>";

  // 同一句话合成一次后缓存 6 小时，不同学生听同一句不重复计费
  const cache = CacheService.getScriptCache();
  const hash = Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, ssml, Utilities.Charset.UTF_8));
  const hit = cache.get("tts" + hash);
  if (hit) return { ok: true, mp3: hit };

  const resp = UrlFetchApp.fetch("https://" + c.region + ".tts.speech.microsoft.com/cognitiveservices/v1", {
    method: "post",
    contentType: "application/ssml+xml",
    headers: { "Ocp-Apim-Subscription-Key": c.key, "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3" },
    payload: Utilities.newBlob(ssml, "application/ssml+xml").getBytes(),
    muteHttpExceptions: true
  });
  const code = resp.getResponseCode();
  if (code !== 200) throw new Error("Azure 语音合成返回 " + code + (code === 401 ? "（密钥或区域不对）" : "") + "：" + resp.getContentText().slice(0, 300));
  const mp3 = Utilities.base64Encode(resp.getContent());
  if (mp3.length < 95000) cache.put("tts" + hash, mp3, 21600);
  return { ok: true, mp3: mp3 };
}
