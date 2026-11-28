// 逐字对照：把识别出的文字按拼音与原文对齐，标出读对 / 声调可疑 / 读错 / 漏读
// 纯函数部分（alignAndScore）不依赖浏览器，可在 Node 里测试。
(function (root) {
  const isZh = (ch) => /[㐀-鿿豈-﫿]/.test(ch);

  // 带声调符号的拼音 -> 数字声调（与 pinyin-pro 的 toneType:"num", v:true 一致），如 háng -> hang2
  const TONE = { "ā":"a1","á":"a2","ǎ":"a3","à":"a4","ē":"e1","é":"e2","ě":"e3","è":"e4","ī":"i1","í":"i2","ǐ":"i3","ì":"i4",
    "ō":"o1","ó":"o2","ǒ":"o3","ò":"o4","ū":"u1","ú":"u2","ǔ":"u3","ù":"u4","ǖ":"v1","ǘ":"v2","ǚ":"v3","ǜ":"v4" };
  function symbolToNum(py) {
    let tone = "0";
    const base = String(py || "").toLowerCase().replace(/[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/g, (c) => { tone = TONE[c][1]; return TONE[c][0]; }).replace(/ü/g, "v");
    return base + tone;
  }

  // 文本 -> [{ch, py, base}]，py 带声调数字，base 去掉声调。整句转换以便多音字按上下文取音。
  // overrides：老师核查过的读音 { 字在全文中的位置: 带声调符号的拼音 }，优先使用。
  function toSyllables(text, pinyinFn, overrides) {
    const all = Array.from(text);
    const idx = [];
    all.forEach((ch, k) => { if (isZh(ch)) idx.push(k); });
    const chars = idx.map((k) => all[k]);
    if (!chars.length) return [];
    const pys = pinyinFn(chars.join(""), { type: "array", toneType: "num", v: true });
    return chars.map((ch, i) => {
      const ov = overrides && overrides[idx[i]];
      const py = ov ? symbolToNum(ov) : (pys[i] || "").toLowerCase();
      return { ch, py, base: py.replace(/[0-9]/g, "") };
    });
  }

  // 编辑距离对齐。同字或同音同调 = 0；同音不同调 = 0.5；其他替换 = 1；漏读/多读 = 1。
  function cost(a, b) {
    if (a.ch === b.ch || a.py === b.py) return 0;
    if (a.base === b.base) return 0.5;
    return 1;
  }

  function alignAndScore(targetText, heardText, pinyinFn, overrides) {
    const T = toSyllables(targetText, pinyinFn, overrides);
    const H = toSyllables(heardText, pinyinFn);
    const n = T.length, m = H.length;
    const d = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
    for (let i = 1; i <= n; i++) d[i][0] = i;
    for (let j = 1; j <= m; j++) d[0][j] = j;
    for (let i = 1; i <= n; i++)
      for (let j = 1; j <= m; j++)
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost(T[i - 1], H[j - 1]));

    // 回溯
    const perChar = new Array(n);
    let extra = 0, i = n, j = m;
    while (i > 0 || j > 0) {
      if (i > 0 && j > 0 && d[i][j] === d[i - 1][j - 1] + cost(T[i - 1], H[j - 1])) {
        const c = cost(T[i - 1], H[j - 1]);
        perChar[i - 1] = { ...T[i - 1], heard: H[j - 1].ch, heardPy: H[j - 1].py,
          status: c === 0 ? "ok" : c === 0.5 ? "tone" : "wrong" };
        i--; j--;
      } else if (i > 0 && d[i][j] === d[i - 1][j] + 1) {
        perChar[i - 1] = { ...T[i - 1], heard: "", heardPy: "", status: "missing" };
        i--;
      } else { extra++; j--; }
    }

    const count = (s) => perChar.filter((p) => p.status === s).length;
    const ok = count("ok"), tone = count("tone"), wrong = count("wrong"), missing = count("missing");
    const accuracy = n ? Math.max(0, Math.round(100 * (ok + 0.5 * tone - 0.5 * extra) / n)) : 0;
    const completeness = n ? Math.round(100 * (n - missing) / n) : 0;
    return { perChar, ok, tone, wrong, missing, extra, total: n, accuracy, completeness };
  }

  root.ReadScore = { alignAndScore, toSyllables, symbolToNum, isZh };
  if (typeof module !== "undefined") module.exports = root.ReadScore;
})(typeof window !== "undefined" ? window : globalThis);
