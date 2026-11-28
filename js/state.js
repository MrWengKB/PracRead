// ---------- App State ----------
let currentText = "";
let showPinyin = false;
let azureLinkUrl = "";    // 作业链接里带的语音服务网址（老师自己的额度）
let demoAllowed = false;  // 这份作业是否允许示范朗读
let pyOverrides = {};  // 老师核查后改过的多音字读音 { 字的位置: 读音 }

// Recorder state
let mediaStream = null;
let mediaRecorder = null;
let chunks = [];
let lastBlob = null;
let recStartAt = 0;
let meterTimer = null;

// Try to pick a supported mimeType
function pickMimeType(){
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",       // some Safari versions
    "audio/aac",
    "audio/ogg;codecs=opus",
    "audio/ogg"
  ];
  for (const t of candidates){
    if (window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) return t;
  }
  return ""; // let browser decide
}

const MIME = pickMimeType();
