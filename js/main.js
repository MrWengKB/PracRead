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
if(!azureEnabled()) $("#scoreHint").textContent = "未配置语音服务（js/config.js 中的 AZURE_GAS_URL，或「设置 → 3. 语音服务」），无法自动评分。";
showView("input");
setButtons({rec:true, stop:false, save:false});

// ---------- 示例短文 ----------
const SAMPLE_TEXT = `星期天，天气很好。早上，爸爸妈妈带我和弟弟去公园玩。

公园里有红花，有青草，还有一条小河。河水很干净，小鱼在水中游来游去。弟弟看见了，高兴地叫：“妈妈，你看，鱼！”天上的小鸟也一边飞，一边唱歌。

中午，我们坐在大石头上吃饭。妈妈拿出了面包、鸡蛋和西瓜。我吃了两个鸡蛋，弟弟吃了好多西瓜，小脸都红了。

下午，我和弟弟在草地上跑来跑去，还和一只小白狗玩球。小狗跑起来可快了，我们都在后面跑。爸爸妈妈坐在一边看我们玩。

晚上回到家，弟弟说：“今天我好开心！”我笑了，说：“下个星期天，我们再去公园玩，好吗？”`;
$("#btnSample").addEventListener("click", ()=>{
  const ta = $("#inputText");
  const cur = ta.value.trim();
  if(cur && cur !== SAMPLE_TEXT && !confirm("要用示例短文替换输入框里现在的文字吗？")) return;
  ta.value = SAMPLE_TEXT;
});
