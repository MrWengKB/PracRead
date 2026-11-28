// ---------- 多音字：核查与读音标注 ----------
// 老师核查后改过的读音，用「字[pinyin]」的形式存进篇章，例如「银行[háng]」。
// 允许示范朗读的作业，篇章开头加一行「【允许示范】」。
// 学生端加载时去掉标注，得到干净的篇章和 { 字的位置: 读音 }。

const PY_MARK_RE = /([㐀-䶿一-鿿])\[([a-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜüê]+)\]/g;

const DEMO_MARK = "【允许示范】";

function parseMarkedText(raw){
  raw = String(raw || "");
  let demo = false;
  if (raw.startsWith(DEMO_MARK)){ demo = true; raw = raw.slice(DEMO_MARK.length).replace(/^\n/, ""); }
  const overrides = {};
  let text = "";
  let count = 0; // code-point index in the clean text
  let last = 0;
  String(raw || "").replace(PY_MARK_RE, (m, ch, py, off) => {
    const before = raw.slice(last, off);
    text += before;
    count += Array.from(before).length;
    overrides[count] = py;
    text += ch;
    count += 1;
    last = off + m.length;
    return m;
  });
  text += String(raw || "").slice(last);
  return { text, overrides, demo };
}

function buildMarkedText(text, overrides, demo){
  const chars = Array.from(text);
  return (demo ? DEMO_MARK + "\n" : "") + chars.map((ch, i) => overrides && overrides[i] ? ch + "[" + overrides[i] + "]" : ch).join("");
}

// Context-aware reading for every character (one entry per code point).
function contextReadings(text){
  const { pinyin } = window.pinyinPro || {};
  const chars = Array.from(text || "");
  if (!pinyin) return chars.map(() => "");
  try{
    const all = pinyin(text, { type: "all", toneType: "symbol" });
    if (Array.isArray(all) && all.length === chars.length) return all.map(o => (o && o.pinyin) || "");
  }catch(e){}
  return chars.map(ch => isChineseChar(ch) ? pinyin(ch, { toneType: "symbol" }) : "");
}

// Every polyphonic character in the text: { i, ch, auto, options }.
function findPolyphones(text){
  const { pinyin } = window.pinyinPro || {};
  if (!pinyin) return [];
  const chars = Array.from(text || "");
  const auto = contextReadings(text);
  const out = [];
  chars.forEach((ch, i) => {
    if (!isChineseChar(ch)) return;
    const opts = pinyin(ch, { multiple: true, type: "array", toneType: "symbol" });
    if (opts.length > 1){
      const a = auto[i] || opts[0];
      out.push({ i, ch, auto: a, options: opts.includes(a) ? opts : [a, ...opts] });
    }
  });
  return out;
}
