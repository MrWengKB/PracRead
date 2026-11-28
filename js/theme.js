// ---------- 样式切换：黑 / 白 / 多彩 ----------
// 老师页（index.html）和学生页（practice.html）分开记住，老师选的样式不会影响学生看到的。
// 本文件放在 <head> 里尽早执行，避免页面先闪一下默认样式。
(function(){
  const THEMES = ["dark", "light", "color"];
  const key = "pracread.theme." + (/practice\.html$/.test(location.pathname) ? "student" : "teacher");
  function get(){ try{ return localStorage.getItem(key) || "dark"; }catch(_){ return "dark"; } }
  function apply(t){
    if (!THEMES.includes(t)) t = "dark";
    if (t === "dark") document.documentElement.removeAttribute("data-theme");
    else document.documentElement.setAttribute("data-theme", t);
    const m = document.querySelector('meta[name="color-scheme"]');
    if (m) m.setAttribute("content", t === "dark" ? "dark" : "light");
    return t;
  }
  apply(get());
  document.addEventListener("DOMContentLoaded", () => {
    const sel = document.getElementById("themeSel");
    if (!sel) return;
    sel.value = apply(get());
    sel.addEventListener("change", () => {
      const t = apply(sel.value);
      try{ localStorage.setItem(key, t); }catch(_){}
    });
  });
})();
