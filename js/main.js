// ---------- View switching ----------
const VIEWS = { input: "#viewInput", practice: "#viewPractice", settings: "#viewSettings", publish: "#viewPublish" };
let currentView = "input";

function showView(name){
  currentView = name;
  for(const [k, sel] of Object.entries(VIEWS)){
    const el = $(sel);
    if(el) el.classList.toggle("hidden", k !== name);
  }
  $("#btnBack").classList.toggle("hidden", name === "input");
  const st = $("#btnSettings");
  if(st) st.classList.toggle("hidden", name === "settings");
}

// ---------- Events ----------
$("#btnGenerate").addEventListener("click", async ()=>{
  const text = $("#inputText").value || "";
  const cleaned = text.replace(/\r\n/g,"\n").trim();
  if(!cleaned){
    alert("请输入要朗读的文本。");
    return;
  }
  const parsed = parseMarkedText(cleaned);
  currentText = parsed.text;
  pyOverrides = parsed.overrides;
  demoAllowed = true;  // 老师自己的练习页总是可以听示范
  showView("practice");
  renderTextWithPinyin(currentText, showPinyin, pyOverrides);
  DemoReader.setup(demoAllowed);
  clearScore();
  await refreshAudioList();
});

$("#btnBack").addEventListener("click", ()=>{
  if(currentView !== "practice"){ showView("input"); return; }
  // stop recording if active
  try{
    if(mediaRecorder && mediaRecorder.state === "recording") mediaRecorder.stop();
  }catch(e){}
  try{
    if(mediaStream) mediaStream.getTracks().forEach(t=>t.stop());
  }catch(e){}
  mediaStream = null;
  mediaRecorder = null;
  scoringThisTake = false;
  lastBlob = null;
  clearScore();
  stopMeter();
  setButtons({rec:true, stop:false, save:false});
  setStatus("状态：未录音");

  DemoReader.setup(false);
  $("#inputText").value = currentText ? buildMarkedText(currentText, pyOverrides, parseMarkedText($("#inputText").value).demo) : $("#inputText").value;
  showView("input");
});

$("#togglePinyin").addEventListener("click", ()=>{
  showPinyin = !showPinyin;
  const sw = $("#togglePinyin");
  sw.classList.toggle("on", showPinyin);
  sw.setAttribute("aria-checked", String(showPinyin));
  renderTextWithPinyin(currentText, showPinyin, pyOverrides);
  DemoReader.refresh();
});

$("#btnRec").addEventListener("click", startRecording);
$("#btnStop").addEventListener("click", stopRecording);
$("#btnSave").addEventListener("click", saveRecording);
$("#btnAzure").addEventListener("click", runAzureScore);
$("#toggleScore").addEventListener("click", ()=> setAutoScore(!autoScore));

// Show supported format hint
$("#formatHint").textContent = MIME ? `优先编码：${MIME}` : "编码：由浏览器自动选择";

// initial state
setAutoScore(autoScore);
if(!azureEnabled()) $("#scoreHint").textContent = "未配置评分服务（js/config.js 中的 AZURE_PROXY_URL），无法自动评分。";
showView("input");
setButtons({rec:true, stop:false, save:false});

// ---------- 示例短文 ----------
const SAMPLE_TEXTS = [
  "春天来了，小草从地里钻出来，柳树长出了嫩绿的叶子。小朋友们在公园里放风筝，风筝飞得又高又远。大家都觉得很快乐。",
  "星期天，我和爸爸一起去银行办事。路上我们看见一位老奶奶提着很重的袋子，爸爸马上走过去帮她。老奶奶笑着说：“谢谢你们！”",
  "我的好朋友叫小明。他长得高高的，最喜欢音乐和画画。每天放学后，我们一起做作业，还常常互相帮助。我觉得有他做朋友真好。"
];
let sampleIdx = -1;
$("#btnSample").addEventListener("click", ()=>{
  const ta = $("#inputText");
  const cur = ta.value.trim();
  if(cur && !SAMPLE_TEXTS.includes(cur) && !confirm("要用示例短文替换输入框里现在的文字吗？")) return;
  sampleIdx = (sampleIdx + 1) % SAMPLE_TEXTS.length;
  ta.value = SAMPLE_TEXTS[sampleIdx];
});
