// ---------- Config ----------
// Azure 语音服务（发音评分、示范朗读）：apps-script/AzureProxy.gs 部署成的网页应用网址（…/exec）。
// 这是网站默认的额度；老师可以在「设置 → 3. 语音服务」里换成自己的。留空则不能评分和示范朗读。
const AZURE_GAS_URL = "https://script.google.com/macros/s/AKfycbwXPnmvBY_CdD-KBEt6K_rihCp1UJn0sc2dL_qbdJaivzsCKSl5hxmLx2mIGh8uOFc/exec";

// 成绩表（Google Apps Script 网页应用）网址，形如 "https://script.google.com/macros/s/xxxx/exec"。
// 填在这里后，学生链接会更短；老师也可以只在网页「设置」里填。留空则只能发布“不记成绩”的链接。
const SHEET_API_URL = "";
