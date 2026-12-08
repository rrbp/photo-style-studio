const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

const state = {
  image: null,
  sourceDataUrl: "",
  fileName: "",
  mode: "filter",
  skill: "photo-abstract-editorial",
  style: "fuji-classic-negative",
  intensity: 72,
  watermark: "classic",
  showDate: true,
  showPlace: true,
  watermarkText: "",
  format: "portrait",
  view: "result",
  renderTimer: null,
  outputDataUrl: "",
  apiReady: false,
  textApiReady: false,
  workflowReady: false,
  aiOutput: null,
  generating: false,
  activeJobId: null,
  aiPlan: null,
  aiReview: null,
  skillInventory: {},
  skillPreviews: {},
  dataDirectory: "",
  imageProfiles: [],
  quality: "ultra",
  frameStyle: "none",
  cameraBrand: "auto",
  detectedBrand: "generic",
  cameraModel: "",
  captureTime: "",
  captureParams: "",
  frameBrandScale: 100,
  frameDetailScale: 100,
  frameTextX: 0,
  frameTextY: 0,
  blurPhotoScale: 76
};

const styles = {
  ccd: { name: "CCD 2003", description: "冷绿色偏色、数码颗粒和轻微直闪，适合街拍与聚会。" },
  dusk: { name: "暮色胶片", description: "暖色高光与青蓝暗部，适合日落、城市和风景。" },
  "anime-warm": { name: "二次元暖阳", description: "金色高光、清透蓝青暗部与轻柔泛光，呈现明亮温暖的动画电影感。" },
  pencil: { name: "铅笔记忆", description: "抽取轮廓与明暗，生成安静的黑白纸上素描。" },
  "fuji-classic-negative": { name: "富士风格·经典负片", description: "适合街拍与旅行，保留暖色高光并加入青绿色阴影。" },
  "fuji-velvia": { name: "富士风格·鲜艳风景", description: "加强蓝天、绿意和暖色光线，适合自然与城市风景。" },
  "fuji-pro-neg": { name: "富士风格·柔和人像", description: "降低反差与饱和度，保留自然肤色和柔和高光。" },
  "fuji-eterna": { name: "富士风格·电影低饱和", description: "青灰暗部、暖色高光和低饱和层次，适合叙事画面。" }
};

const qualityLevels = {
  standard: { name: "标准", localLabel: "最长边最高 1800px" },
  high: { name: "高清", localLabel: "最长边最高 3600px" },
  ultra: { name: "原片级", localLabel: "尽量保留原始像素，最长边不超过 8192px" }
};

const skills = {
  "photo-abstract-editorial": { name: "纸间记忆", status: "已加入 · 待接 AI", description: "保留照片主体，并用抽象色块、排版与纸张肌理扩展画面。" },
  "gc-minimal-zine-poster-v0-3": { name: "极简纸刊", status: "已加入 · 待接 AI", description: "大面积留白、小型主体与旧纸打字机质感的杂志海报。" },
  "photo-to-monthly-zine-postcard": { name: "月刊明信片", status: "已安装到网站", description: "完整保留上方照片，下方生成月刊式水彩、文学短句与音乐氛围栏。" },
  "scenes-gathered-zine-v1-3": { name: "实景拼贴", status: "个人非商用 · 待接 AI", license: true, description: "保留真实照片作为视觉锚点，以撕纸纤维向外延展插画。" },
  "scene-distillation-zine-v1-3": { name: "影像蒸馏", status: "个人非商用 · 待接 AI", license: true, description: "从照片提取语义核心，用纸张、插画、色彩和文字重新创作。" },
  "make-tape-collage": { name: "胶带拼贴", status: "已加入 · 待接 AI", description: "以撕纸、胶带和手帐层次重新组织照片。" },
  "make-photo-stamp-archive": { name: "图章档案", status: "已安装到网站", description: "原版左右 55/45 直拼：忠实照片与暖白纸，小型油墨图章靠角落，纸面约 70% 留白。" },
  "mono-color": { name: "单色印刷", status: "已加入 · 待接 AI", description: "单色或双色油墨、网点、纸张留白与编辑设计。" },
  "postcard-prompt": { name: "旅行明信片", status: "提示词模板 · 待接 AI", prompt: true, description: "保留原照与更多场景关系，下方彩铅/丝网插画配主色调圆形邮戳，照片日期只写在戳内。" },
  "pencil-memory-postcard": { name: "彩铅记忆", status: "已加入网站 · 用户提示词", prompt: true, description: "白纸自适应版式：原片与下方插画保留自然宽高比，插画放大但不压扁；保留细微纸纹、手绘线条和平涂色块。" },
  "pencil-memory-postcard-2": { name: "彩铅记忆2", status: "已恢复 · 最初备份", prompt: true, description: "恢复最初提示词：3:4、上下各半，下方居中小主体约占下半区 10%–20%，暖白粗纸与手绘平涂色块；文字按原稿可选。" },
  "metal-badge-prompt": { name: "金属徽章", status: "提示词模板 · 待接 AI", prompt: true, description: "从照片提取主体，制作金色金属浮雕、微雕与珐琅填色效果。" }
};

const canvas = $("#previewCanvas");
const ctx = canvas.getContext("2d", { willReadFrequently: true });
const fileInput = $("#fileInput");
const dropZone = $("#dropZone");
const dateInput = $("#dateInput");
const placeInput = $("#placeInput");
const watermarkTextInput = $("#watermarkText");
const cameraBrandInput = $("#cameraBrand");
const cameraModelInput = $("#cameraModel");
const captureTimeInput = $("#captureTime");
const captureParamsInput = $("#captureParams");
const frameBrandScaleInput = $("#frameBrandScale");
const frameDetailScaleInput = $("#frameDetailScale");
const frameTextXInput = $("#frameTextX");
const frameTextYInput = $("#frameTextY");
const blurPhotoScaleInput = $("#blurPhotoScale");

dateInput.value = new Date().toISOString().slice(0, 10);

function toast(message, duration = 2400) {
  const el = $("#toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove("show"), duration);
}

function skillPreviewPane(label, fileName, url, skillName) {
  const media = url
    ? `<img src="${url}" alt="${skillName}${label}" draggable="false">`
    : `<div class="skill-preview-missing"><span>等待图片</span><strong>${fileName}</strong><small>支持 JPG / PNG / WEBP</small></div>`;
  return `<figure class="skill-preview-pane"><figcaption>${label}</figcaption><div class="skill-preview-media">${media}</div></figure>`;
}

function positionSkillPreview(button) {
  const popover = $("#skillPreviewPopover");
  const anchor = button.getBoundingClientRect();
  const panel = popover.getBoundingClientRect();
  const margin = 12;
  let left = anchor.right + margin;
  if (left + panel.width > window.innerWidth - margin) left = anchor.left - panel.width - margin;
  left = Math.max(margin, Math.min(left, window.innerWidth - panel.width - margin));
  const top = Math.max(margin, Math.min(anchor.top, window.innerHeight - panel.height - margin));
  popover.style.left = `${Math.round(left)}px`;
  popover.style.top = `${Math.round(top)}px`;
}

function showSkillPreview(button) {
  const skillId = button?.dataset.skill;
  const skill = skills[skillId];
  if (!skill) return;
  const preview = state.skillPreviews[skillId] || {};
  const popover = $("#skillPreviewPopover");
  $("#skillPreviewTitle").textContent = skill.name;
  $("#skillPreviewComparison").innerHTML = [
    skillPreviewPane("示例原图", "before.jpg", preview.before, skill.name),
    '<span class="skill-preview-arrow" aria-hidden="true">→</span>',
    skillPreviewPane("生成效果", "after.jpg", preview.after, skill.name)
  ].join("");
  $("#skillPreviewHint").textContent = preview.complete
    ? "示例已就绪；替换同名图片并刷新即可更新。"
    : `素材目录：${preview.folder || `${state.dataDirectory || "本机数据目录"}\\skill-previews\\${skillId}`}`;
  popover.hidden = false;
  popover.classList.add("visible");
  positionSkillPreview(button);
}

function hideSkillPreview() {
  const popover = $("#skillPreviewPopover");
  popover.classList.remove("visible");
  popover.hidden = true;
}

const CAMERA_BRANDS = {
  sony: "SONY", canon: "Canon", nikon: "Nikon", fujifilm: "FUJIFILM", leica: "LEICA",
  lumix: "LUMIX", hasselblad: "HASSELBLAD", mamiya: "Mamiya", ricoh: "RICOH", pentax: "PENTAX",
  olympus: "OLYMPUS", dji: "DJI", apple: "Apple", samsung: "SAMSUNG", huawei: "HUAWEI",
  xiaomi: "XIAOMI", oppo: "OPPO", vivo: "vivo", google: "Google", oneplus: "ONEPLUS",
  honor: "HONOR", generic: "CAMERA"
};

function editTimestamp(date = new Date()) {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

function cleanFilePart(value) {
  return String(value || "photo").normalize("NFKC").replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "photo";
}

function originalBaseName() {
  return cleanFilePart(state.fileName.replace(/\.[^.]+$/, "") || "photo");
}

function currentSelectionName() {
  return state.mode === "filter"
    ? `基础质感-${styles[state.style].name}`
    : `Skill-${skills[state.skill].name}`;
}

function outputFileName(date = new Date()) {
  return `${originalBaseName()}-${cleanFilePart(currentSelectionName())}-${editTimestamp(date)}.png`;
}

function detectCameraBrand(make, model) {
  const value = `${make || ""} ${model || ""}`.toLowerCase();
  const pairs = [
    ["oneplus", "oneplus"], ["iphone", "apple"], ["apple", "apple"], ["samsung", "samsung"],
    ["huawei", "huawei"], ["honor", "honor"], ["xiaomi", "xiaomi"], ["redmi", "xiaomi"],
    ["oppo", "oppo"], ["vivo", "vivo"], ["pixel", "google"], ["google", "google"],
    ["fujifilm", "fujifilm"], ["fuji", "fujifilm"], ["panasonic", "lumix"], ["lumix", "lumix"],
    ["hasselblad", "hasselblad"], ["mamiya", "mamiya"], ["olympus", "olympus"], ["om digital", "olympus"],
    ["pentax", "pentax"], ["ricoh", "ricoh"], ["leica", "leica"], ["canon", "canon"],
    ["nikon", "nikon"], ["sony", "sony"], ["dji", "dji"]
  ];
  return pairs.find(([needle]) => value.includes(needle))?.[1] || "generic";
}

function parseJpegExif(buffer) {
  const view = new DataView(buffer);
  if (view.byteLength < 12 || view.getUint16(0, false) !== 0xffd8) return null;
  let segment = 2;
  let tiff = -1;
  while (segment + 10 < view.byteLength) {
    if (view.getUint8(segment) !== 0xff) { segment += 1; continue; }
    const marker = view.getUint8(segment + 1);
    if (marker === 0xda || marker === 0xd9) break;
    const length = view.getUint16(segment + 2, false);
    if (length < 2 || segment + 2 + length > view.byteLength) break;
    if (marker === 0xe1 && view.getUint8(segment + 4) === 0x45 && view.getUint8(segment + 5) === 0x78 && view.getUint8(segment + 6) === 0x69 && view.getUint8(segment + 7) === 0x66) {
      tiff = segment + 10;
      break;
    }
    segment += 2 + length;
  }
  if (tiff < 0 || tiff + 8 > view.byteLength) return null;
  const byteOrder = view.getUint16(tiff, false);
  const little = byteOrder === 0x4949;
  if (!little && byteOrder !== 0x4d4d) return null;
  if (view.getUint16(tiff + 2, little) !== 42) return null;
  const typeSize = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };

  function readValue(entry) {
    if (entry + 12 > view.byteLength) return null;
    const type = view.getUint16(entry + 2, little);
    const count = view.getUint32(entry + 4, little);
    const bytes = (typeSize[type] || 0) * count;
    if (!bytes || count > 4096) return null;
    const start = bytes <= 4 ? entry + 8 : tiff + view.getUint32(entry + 8, little);
    if (start < 0 || start + bytes > view.byteLength) return null;
    if (type === 2) {
      let value = "";
      for (let i = 0; i < count && view.getUint8(start + i); i++) value += String.fromCharCode(view.getUint8(start + i));
      return value.trim();
    }
    if (type === 3) return view.getUint16(start, little);
    if (type === 4) return view.getUint32(start, little);
    if (type === 9) return view.getInt32(start, little);
    if (type === 5 || type === 10) {
      const signed = type === 10;
      const numerator = signed ? view.getInt32(start, little) : view.getUint32(start, little);
      const denominator = signed ? view.getInt32(start + 4, little) : view.getUint32(start + 4, little);
      return denominator ? numerator / denominator : null;
    }
    return view.getUint8(start);
  }

  function readIfd(relativeOffset) {
    const offset = tiff + Number(relativeOffset || 0);
    const values = {};
    if (offset < 0 || offset + 2 > view.byteLength) return values;
    const count = Math.min(view.getUint16(offset, little), 256);
    for (let i = 0; i < count; i++) {
      const entry = offset + 2 + i * 12;
      if (entry + 12 > view.byteLength) break;
      values[view.getUint16(entry, little)] = readValue(entry);
    }
    return values;
  }

  const ifd0 = readIfd(view.getUint32(tiff + 4, little));
  const exif = ifd0[0x8769] ? readIfd(ifd0[0x8769]) : {};
  return {
    make: ifd0[0x010f] || "",
    model: ifd0[0x0110] || "",
    dateTime: exif[0x9003] || exif[0x9004] || ifd0[0x0132] || "",
    exposure: exif[0x829a],
    aperture: exif[0x829d],
    iso: exif[0x8827],
    focalLength: exif[0x920a]
  };
}

function formatExifTime(value) {
  const match = String(value || "").match(/^(\d{4}):(\d{2}):(\d{2})\s+(\d{2}:\d{2}:\d{2})/);
  return match ? `${match[1]}-${match[2]}-${match[3]} ${match[4]}` : String(value || "").trim();
}

function formatExposure(value) {
  if (!Number.isFinite(value) || value <= 0) return "";
  if (value < 1) return `1/${Math.max(1, Math.round(1 / value))}s`;
  return `${Number(value.toFixed(1))}s`;
}

async function readPhotoMetadata(file) {
  if (file.type !== "image/jpeg") return null;
  try {
    const buffer = await file.slice(0, Math.min(file.size, 4 * 1024 * 1024)).arrayBuffer();
    return parseJpegExif(buffer);
  } catch { return null; }
}

function applyPhotoMetadata(metadata) {
  const meta = metadata || {};
  const parts = [meta.iso ? `ISO${meta.iso}` : "", formatExposure(meta.exposure), Number.isFinite(meta.aperture) ? `f/${Number(meta.aperture.toFixed(1))}` : "", Number.isFinite(meta.focalLength) ? `${Number(meta.focalLength.toFixed(1))}mm` : ""].filter(Boolean);
  state.detectedBrand = detectCameraBrand(meta.make, meta.model);
  state.cameraBrand = "auto";
  state.cameraModel = String(meta.model || "").trim();
  state.captureTime = formatExifTime(meta.dateTime);
  state.captureParams = parts.join(" · ");
  cameraBrandInput.value = "auto";
  cameraModelInput.value = state.cameraModel;
  captureTimeInput.value = state.captureTime;
  captureParamsInput.value = state.captureParams;
  if (state.captureTime && /^\d{4}-\d{2}-\d{2}/.test(state.captureTime)) dateInput.value = state.captureTime.slice(0, 10);
  $("#exifStatus").textContent = metadata && (meta.make || meta.model || parts.length)
    ? `已读取 ${CAMERA_BRANDS[state.detectedBrand]} EXIF`
    : "未读到 EXIF，可手动填写";
}

function updateFormatButtons() {
  const adaptiveMemory = state.mode === "skill" && state.skill === "pencil-memory-postcard";
  $$('[data-format]').forEach((button) => {
    button.hidden = button.dataset.format === "skill" && state.mode !== "skill";
    button.disabled = state.generating;
    button.classList.toggle("active", button.dataset.format === state.format);
    button.title = adaptiveMemory && button.dataset.format === "skill" ? "按原片宽高比安排上下版式，照片和插画不挤压" : "";
  });
  $("#formatLabel").textContent = state.mode === "skill" ? "成图比例" : "比例";
  $("#formatHint").textContent = state.mode !== "skill"
    ? "比例影响基础质感的效果与导出；点击“原图”可查看完整照片。"
    : adaptiveMemory
      ? "彩铅记忆系列不锁定 3:4；Skill 默认按原片比例安排上下版式，也可手动选比例，以调整分界和留白保留画面比例。"
      : state.mode === "skill" && state.skill === "pencil-memory-postcard-2"
        ? "彩铅记忆2 已恢复最初备份，Skill 默认 3:4；手动比例可覆盖默认，生成前原图仍完整显示。"
        : "这里只设置 AI 成图比例；生成前和“原图”视图保持原照片比例，不裁剪。";
}

function textToolsRequested() {
  return $("#planningEnabled").checked || $("#reviewEnabled").checked;
}

function creativeAPIReady() {
  return state.apiReady && (!textToolsRequested() || state.textApiReady);
}

function updateActionAvailability() {
  fileInput.disabled = state.generating;
  $("#creativeBrief").disabled = state.generating;
  $("#aiResolution").disabled = state.generating;
  $("#reviewEnabled").disabled = state.generating;
  $("#planningEnabled").disabled = state.generating;
  $$('[data-format], [data-skill], [data-style]').forEach((button) => { button.disabled = state.generating; });
  updateFormatButtons();
  const localFilter = state.mode === "filter";
  const canGenerate = Boolean(state.image && (localFilter || state.aiOutput || creativeAPIReady()) && !state.generating);
  $("#saveButton").disabled = !canGenerate;
  $("#downloadButton").disabled = !state.outputDataUrl || (!localFilter && !state.aiOutput);
  $("#saveButton span").textContent = state.generating
    ? "AI 正在生成…"
    : localFilter
      ? "保存到本地"
      : state.aiOutput
        ? "保存到本地"
        : creativeAPIReady() ? "AI 生成预览" : !state.workflowReady ? "重启服务后生成" : state.apiReady ? "配置文字 API 后生成" : "配置生图 API 后生成";
}

function skillStatus(skill, skillId) {
  const installed = state.skillInventory[skillId]?.runtimePromptInstalled;
  if (!state.workflowReady) return { label: "请重启本地服务加载可选分析流程", dot: "prompt", description: "先保存现有预览，再运行 restart-local.cmd。" };
  if (state.apiReady && textToolsRequested() && !state.textApiReady) return { label: "所选分析或检查功能需要文字模型 Key", dot: "prompt", description: "配置文字 Key，或取消两项勾选直接生图。" };
  if (creativeAPIReady()) return { label: installed ? "网站 Skill 与所需接口已就绪" : "AI 接口已就绪，正在使用备用风格规则", dot: "ready", description: `${skill.description} ${$("#planningEnabled").checked ? "先用文字模型分析与策划，再生图。" : "直接使用原照片与 Skill 规则生图，不做文字预分析。"}${$("#reviewEnabled").checked ? " 成图后再调用文字模型检查。" : ""}` };
  if (installed) return { label: "网站 Skill 已安装 · 请配置生图接口", dot: "prompt", description: skill.description };
  return { label: skill.status, dot: skill.license ? "license" : skill.prompt ? "prompt" : "", description: skill.description };
}

function selectSkill(skillId) {
  if (!skills[skillId]) return;
  if (state.skill !== skillId || state.mode !== "skill") {
    state.aiOutput = null;
    state.outputDataUrl = "";
    resetAIPlan();
  }
  if (state.mode !== "skill") state.format = "skill";
  state.mode = "skill";
  $("#creativeControls").hidden = false;
  state.skill = skillId;
  updateFormatButtons();
  $$('[data-style]').forEach((item) => { item.classList.remove("active"); item.setAttribute("aria-checked", "false"); });
  $$('[data-skill]').forEach((item) => {
    const selected = item.dataset.skill === skillId;
    item.classList.toggle("active", selected);
    item.setAttribute("aria-checked", String(selected));
  });
  const skill = skills[skillId];
  updateFrameControls();
  updateQualityHint();
  const status = skillStatus(skill, skillId);
  $("#skillNote").innerHTML = `<span class="status-dot ${status.dot}"></span><p><strong>${status.label}</strong><small>${status.description}</small></p>`;
  $("#styleDescription").innerHTML = `<strong>${skill.name}</strong><span>${skill.description}</span>`;
  $("#renderStatus").textContent = creativeAPIReady() ? `${skill.name}已就绪 · 等待生成` : `${skill.name}已选中 · 请检查接口配置或所选文字功能`;
  updateActionAvailability();
  if (!creativeAPIReady()) toast("请查看页面底部的接口设置；直接生图只需生图 Key");
  if (state.image) scheduleRender();
}

function selectStyle(styleId) {
  if (!styles[styleId]) return;
  state.mode = "filter";
  if (state.format === "skill") state.format = "original";
  $("#creativeControls").hidden = true;
  updateFormatButtons();
  resetAIPlan();
  state.style = styleId;
  state.aiOutput = null;
  state.outputDataUrl = "";
  $$('[data-skill]').forEach((item) => { item.classList.remove("active"); item.setAttribute("aria-checked", "false"); });
  $$('[data-style]').forEach((item) => {
    const selected = item.dataset.style === styleId;
    item.classList.toggle("active", selected);
    item.setAttribute("aria-checked", String(selected));
  });
  const info = styles[styleId];
  updateFrameControls();
  updateQualityHint();
  $("#skillNote").innerHTML = '<span class="status-dot ready"></span><p><strong>本地滤镜模式</strong><small>基础质感会立即在本机套用，不调用模型、不消耗 API。</small></p>';
  $("#styleDescription").innerHTML = `<strong>${info.name}</strong><span>${info.description}</span>`;
  $("#renderStatus").textContent = state.image ? `${info.name} · 正在本地预览` : "等待导入照片";
  updateActionAvailability();
  if (state.image) scheduleRender();
}

async function refreshApiStatus(showToast = false) {
  try {
    const [response, skillsResponse, previewsResponse] = await Promise.all([
      fetch("/api/config"),
      fetch("/api/skills"),
      fetch("/api/skill-previews")
    ]);
    const result = await response.json();
    const skillResult = skillsResponse.ok ? await skillsResponse.json() : { skills: [] };
    const previewResult = previewsResponse.ok ? await previewsResponse.json() : { previews: [] };
    state.skillInventory = Object.fromEntries((skillResult.skills || []).map((item) => [item.name, item]));
    state.skillPreviews = Object.fromEntries((previewResult.previews || []).map((item) => [item.name, item]));
    state.dataDirectory = result.dataDirectory || state.dataDirectory;
    state.workflowReady = result.workflow === "optional-photo-plan-generate-review";
    state.textApiReady = result.textApiConfigured === true;
    state.apiReady = result.imageApiConfigured === true && state.workflowReady;
    $("#apiStatusDot").className = state.apiReady ? "ready" : "missing";
    $("#apiStatusText").textContent = !state.workflowReady ? "请重启服务加载可选分析流程" : state.apiReady ? "生图 AI 已配置" : "请配置生图 API";
    $("#apiConfigDot").className = state.apiReady ? "ready" : "missing";
    $("#apiConfigState").textContent = !state.workflowReady ? "请双击 restart-local.cmd 加载新流程" : state.apiReady ? (state.textApiReady ? "生图接口已就绪，可选文字功能也已配置" : "可直接生图；开启分析或检查时再配置文字 Key") : "请配置生图 Key；文字 Key 可选";
    $("#imageKeyState").textContent = result.imageApiConfigured ? "已保存（未验证权限），留空不修改" : "尚未保存";
    $("#textKeyState").textContent = result.textApiConfigured ? "已保存，留空不修改" : "尚未保存";
    $("#imageApiKey").placeholder = result.imageApiConfigured ? "已保存；留空保持原值" : "粘贴新的生图 Key";
    $("#textApiKey").placeholder = result.textApiConfigured ? "已保存；留空保持原值" : "粘贴支持图片输入的文字模型 Key";
    state.imageProfiles = result.imageProfiles || [];
    $("#imageProvider").value = result.imageProvider || "original";
    $("#imageBaseUrl").value = result.imageBaseUrl || result.baseUrl || "https://usa0.top/v1";
    $("#imageQuality").value = result.imageQuality || "model";
    $("#relayBaseUrl").value = result.baseUrl || "https://usa0.top/v1";
    $("#imageModel").value = result.imageModel || "gpt-image-2-high";
    $("#textModel").value = result.model || "gpt-5.6-sol";
    $("#textReasoning").value = ["low", "medium", "high"].includes(result.textReasoning || result.reasoning) ? (result.textReasoning || result.reasoning) : "medium";
    $("#dataDirectoryLabel").textContent = state.dataDirectory || "本机数据目录";
    $("#apiConfigPath").textContent = result.imageConfigFile || result.configFile || "本机数据目录\\config\\relay.env";
    if (state.mode === "skill") selectSkill(state.skill);
    else selectStyle(state.style);
    if (showToast) toast(state.apiReady ? "配置已保存，可直接生图；文字分析与检查可选" : "请在页面底部配置生图 Key");
  } catch {
    state.apiReady = false;
    $("#apiStatusDot").className = "missing";
    $("#apiStatusText").textContent = "AI 状态异常";
    $("#apiConfigDot").className = "missing";
    $("#apiConfigState").textContent = "无法读取本机配置";
  }
}

function clamp(value) { return Math.max(0, Math.min(255, value)); }
function seededNoise(x, y) {
  const value = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function contain(sourceWidth, sourceHeight, targetWidth, targetHeight, cover = false) {
  const scale = cover
    ? Math.max(targetWidth / sourceWidth, targetHeight / sourceHeight)
    : Math.min(targetWidth / sourceWidth, targetHeight / sourceHeight);
  const width = sourceWidth * scale;
  const height = sourceHeight * scale;
  return { x: (targetWidth - width) / 2, y: (targetHeight - height) / 2, width, height };
}

function canvasSize() {
  if (state.mode === "skill" || state.view === "original") {
    return fitSizeWithin(state.image.naturalWidth, state.image.naturalHeight, 1800, 1800);
  }
  if (state.format === "portrait") return { width: 1200, height: 1600 };
  if (state.format === "landscape" || (state.format === "skill" && state.skill === "make-photo-stamp-archive")) return { width: 1600, height: 1200 };
  if (state.format === "square") return { width: 1400, height: 1400 };
  const max = 1800;
  const ratio = Math.min(1, max / Math.max(state.image.naturalWidth, state.image.naturalHeight));
  return { width: Math.round(state.image.naturalWidth * ratio), height: Math.round(state.image.naturalHeight * ratio) };
}

function sourcePixelsForFormat() {
  const sourceWidth = state.image.naturalWidth;
  const sourceHeight = state.image.naturalHeight;
  if (state.format === "original") return { width: sourceWidth, height: sourceHeight };
  if (state.format === "square") {
    const side = Math.min(sourceWidth, sourceHeight);
    return { width: side, height: side };
  }
  const targetRatio = state.format === "landscape" ? 4 / 3 : 3 / 4;
  if (sourceWidth / sourceHeight >= targetRatio) return { width: Math.round(sourceHeight * targetRatio), height: sourceHeight };
  return { width: sourceWidth, height: Math.round(sourceWidth / targetRatio) };
}

function fitSizeWithin(width, height, maxWidth, maxHeight, maxSide = Infinity) {
  const scale = Math.min(1, maxWidth / width, maxHeight / height, maxSide / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

function filterExportSize() {
  const sourceLimit = sourcePixelsForFormat();
  if (state.quality === "ultra") {
    return fitSizeWithin(sourceLimit.width, sourceLimit.height, sourceLimit.width, sourceLimit.height, 8192);
  }
  const desired = state.format === "portrait"
    ? (state.quality === "high" ? { width: 2400, height: 3200 } : { width: 1200, height: 1600 })
    : state.format === "square"
      ? (state.quality === "high" ? { width: 2800, height: 2800 } : { width: 1400, height: 1400 })
      : (() => {
          const maxSide = state.quality === "high" ? 3600 : 1800;
          const scale = Math.min(1, maxSide / Math.max(sourceLimit.width, sourceLimit.height));
          return { width: Math.round(sourceLimit.width * scale), height: Math.round(sourceLimit.height * scale) };
        })();
  return fitSizeWithin(desired.width, desired.height, sourceLimit.width, sourceLimit.height);
}

function updateQualityHint() {
  const level = qualityLevels[state.quality];
  const skillMode = state.mode === "skill";
  $("#qualityPicker").classList.toggle("mode-disabled", skillMode);
  $$('[data-quality]').forEach((button) => { button.disabled = skillMode; });
  if (skillMode) {
    $("#qualityHint").textContent = "仅用于基础质感";
    return;
  }
  if (!state.image) {
    $("#qualityHint").textContent = `${level.name} · ${level.localLabel}`;
    return;
  }
  const size = filterExportSize();
  $("#qualityHint").textContent = `${level.name} · 保存 ${size.width} × ${size.height} PNG`;
}

function drawSource(targetCtx, width, height, cover = true) {
  const box = contain(state.image.naturalWidth, state.image.naturalHeight, width, height, cover);
  targetCtx.drawImage(state.image, box.x, box.y, box.width, box.height);
}

function processPixels(targetCtx, width, height, processor) {
  const image = targetCtx.getImageData(0, 0, width, height);
  const d = image.data;
  for (let i = 0; i < d.length; i += 4) {
    const p = i / 4;
    const x = p % width;
    const y = Math.floor(p / width);
    const out = processor(d[i], d[i + 1], d[i + 2], x, y, d[i + 3]);
    d[i] = clamp(out[0]); d[i + 1] = clamp(out[1]); d[i + 2] = clamp(out[2]);
    if (out[3] !== undefined) d[i + 3] = clamp(out[3]);
  }
  targetCtx.putImageData(image, 0, 0);
}

function addPaperTexture(targetCtx, width, height, amount = 1) {
  targetCtx.save();
  targetCtx.globalCompositeOperation = "multiply";
  targetCtx.globalAlpha = .12 * amount;
  for (let y = 0; y < height; y += 3) {
    for (let x = 0; x < width; x += 3) {
      const n = seededNoise(x, y);
      if (n > .63) {
        targetCtx.fillStyle = n > .86 ? "#746e63" : "#aaa292";
        targetCtx.fillRect(x, y, n > .9 ? 2 : 1, 1);
      }
    }
  }
  targetCtx.restore();
}

function addWatermark(targetCtx, width, height, dark = false) {
  if (state.watermark === "none") return;
  const rawDate = dateInput.value || new Date().toISOString().slice(0, 10);
  const date = rawDate.replaceAll("-", ".");
  const place = (placeInput.value.trim() || "MEMORY").toUpperCase();
  const copy = watermarkTextInput.value.trim().toUpperCase();
  const size = Math.max(20, Math.round(width * .022));
  const lightInk = "rgba(248,235,205,.9)";
  const rustInk = "rgba(158,88,61,.86)";
  targetCtx.save();
  targetCtx.textBaseline = "alphabetic";
  targetCtx.fillStyle = dark ? lightInk : rustInk;
  targetCtx.font = `500 ${size}px ui-monospace, SFMono-Regular, Consolas, monospace`;
  if (state.watermark === "classic") {
    const baseY = copy ? .84 : .865;
    if (copy) {
      targetCtx.font = `600 ${Math.round(size * .72)}px ui-sans-serif, system-ui, sans-serif`;
      targetCtx.fillText(copy, width * .085, height * .805, width * .62);
    }
    targetCtx.font = `500 ${size}px ui-monospace, SFMono-Regular, Consolas, monospace`;
    if (state.showDate) targetCtx.fillText(date, width * .085, height * baseY);
    targetCtx.font = `500 ${Math.round(size * .82)}px ui-monospace, SFMono-Regular, Consolas, monospace`;
    if (state.showPlace) targetCtx.fillText(place, width * .085, height * (baseY + .035));
  } else if (state.watermark === "film") {
    const bandH = Math.max(58, height * .062);
    const y = height - bandH;
    targetCtx.fillStyle = "rgba(9,13,12,.78)";
    targetCtx.fillRect(0, y, width, bandH);
    targetCtx.fillStyle = "rgba(244,214,151,.94)";
    targetCtx.font = `600 ${Math.round(size * .7)}px ui-monospace, SFMono-Regular, Consolas, monospace`;
    targetCtx.fillText(copy || "PHOTO STYLE 400", width * .045, y + bandH * .62, width * .42);
    const right = [state.showDate ? date : "", state.showPlace ? place : ""].filter(Boolean).join("  ·  ");
    targetCtx.textAlign = "right";
    targetCtx.fillText(right || "FRAME 01", width * .955, y + bandH * .62, width * .46);
  } else if (state.watermark === "label") {
    const boxW = width * .54;
    const boxH = Math.max(100, height * .09);
    const x = width * .055;
    const y = height - boxH - height * .055;
    targetCtx.shadowColor = "rgba(18,27,23,.2)";
    targetCtx.shadowBlur = width * .012;
    targetCtx.shadowOffsetY = width * .005;
    targetCtx.fillStyle = "rgba(246,241,226,.92)";
    targetCtx.beginPath();
    targetCtx.roundRect(x, y, boxW, boxH, Math.max(12, width * .012));
    targetCtx.fill();
    targetCtx.shadowColor = "transparent";
    targetCtx.fillStyle = "rgba(55,67,60,.92)";
    targetCtx.font = `700 ${Math.round(size * .86)}px ui-sans-serif, system-ui, sans-serif`;
    targetCtx.fillText(copy || "TRAVEL NOTE", x + boxW * .07, y + boxH * .42, boxW * .85);
    targetCtx.font = `500 ${Math.round(size * .66)}px ui-monospace, SFMono-Regular, Consolas, monospace`;
    const details = [state.showPlace ? place : "", state.showDate ? date : ""].filter(Boolean).join("  /  ");
    targetCtx.fillText(details, x + boxW * .07, y + boxH * .72, boxW * .85);
  } else {
    targetCtx.font = `600 ${Math.round(size * .72)}px ui-sans-serif, system-ui, sans-serif`;
    targetCtx.fillText(copy || "A QUIET MOMENT", width * .055, height * .075, width * .55);
    targetCtx.font = `500 ${Math.round(size * .7)}px ui-monospace, SFMono-Regular, Consolas, monospace`;
    const details = [state.showDate ? date : "", state.showPlace ? place : ""].filter(Boolean).join("  ·  ");
    targetCtx.textAlign = "right";
    targetCtx.fillText(details, width * .945, height * .93, width * .58);
  }
  targetCtx.restore();
}

function drawCanvasInto(targetCtx, source, area, cover = true, radius = 0) {
  const box = contain(source.width, source.height, area.w, area.h, cover);
  targetCtx.save();
  if (radius > 0) {
    targetCtx.beginPath();
    targetCtx.roundRect(area.x, area.y, area.w, area.h, radius);
    targetCtx.clip();
  }
  targetCtx.drawImage(source, area.x + box.x, area.y + box.y, box.width, box.height);
  targetCtx.restore();
}

function frameMetadata() {
  const brandId = state.cameraBrand === "auto" ? state.detectedBrand : state.cameraBrand;
  return {
    brand: CAMERA_BRANDS[brandId] || CAMERA_BRANDS.generic,
    model: state.cameraModel.trim() || "MODEL NOT RECORDED",
    time: state.captureTime.trim() || dateInput.value || "TIME NOT RECORDED",
    params: state.captureParams.trim() || "PARAMETERS NOT RECORDED"
  };
}

function drawFrameMetadata(targetCtx, width, height, theme, centerY) {
  const info = frameMetadata();
  const light = theme !== "white";
  const ink = light ? "rgba(255,255,255,.94)" : "rgba(24,29,27,.92)";
  const muted = light ? "rgba(255,255,255,.7)" : "rgba(51,57,54,.67)";
  const brandSize = Math.max(16, Math.round(width * .034 * state.frameBrandScale / 100));
  const detailSize = Math.max(11, Math.round(width * .016 * state.frameDetailScale / 100));
  const parameterSize = Math.max(10, Math.round(detailSize * .86));
  const offsetX = width * state.frameTextX / 100;
  const requestedY = centerY + height * state.frameTextY / 100;
  const anchorY = Math.max(height * .825, Math.min(height * .945, requestedY));
  targetCtx.save();
  targetCtx.fillStyle = ink;
  targetCtx.textBaseline = "middle";
  if (theme === "blur") {
    const centerX = width / 2 + offsetX;
    targetCtx.textAlign = "center";
    targetCtx.font = `700 ${brandSize}px Georgia, 'Times New Roman', serif`;
    targetCtx.fillText(info.brand, centerX, anchorY - height * .032, width * .72);
    targetCtx.font = `500 ${detailSize}px ui-sans-serif, system-ui, sans-serif`;
    targetCtx.fillStyle = muted;
    targetCtx.fillText(`${info.model}  ·  ${info.time}`, centerX, anchorY + height * .006, width * .82);
    targetCtx.font = `500 ${parameterSize}px ui-monospace, Consolas, monospace`;
    targetCtx.fillText(info.params, centerX, anchorY + height * .038, width * .82);
  } else {
    const dividerX = width * .36 + offsetX;
    targetCtx.textAlign = "right";
    targetCtx.font = `700 ${brandSize}px Georgia, 'Times New Roman', serif`;
    targetCtx.fillText(info.brand, dividerX - width * .035, anchorY, width * .3);
    targetCtx.strokeStyle = light ? "rgba(255,255,255,.3)" : "rgba(25,30,28,.18)";
    targetCtx.lineWidth = Math.max(1, width * .0012);
    targetCtx.beginPath(); targetCtx.moveTo(dividerX, anchorY - height * .05); targetCtx.lineTo(dividerX, anchorY + height * .05); targetCtx.stroke();
    targetCtx.textAlign = "left";
    targetCtx.fillStyle = ink;
    targetCtx.font = `600 ${detailSize}px ui-sans-serif, system-ui, sans-serif`;
    targetCtx.fillText(info.model, dividerX + width * .035, anchorY - height * .021, width * .56);
    targetCtx.fillStyle = muted;
    targetCtx.font = `500 ${parameterSize}px ui-monospace, Consolas, monospace`;
    targetCtx.fillText(`${info.time}  ·  ${info.params}`, dividerX + width * .035, anchorY + height * .021, width * .56);
  }
  targetCtx.restore();
}

function applyCameraFrame(targetCtx, width, height) {
  if (state.frameStyle === "none" || state.mode !== "filter" || state.view === "original") return;
  const source = document.createElement("canvas");
  source.width = width; source.height = height;
  source.getContext("2d").drawImage(targetCtx.canvas, 0, 0);
  targetCtx.clearRect(0, 0, width, height);

  if (state.frameStyle === "blur") {
    targetCtx.save();
    targetCtx.filter = `blur(${Math.max(28, Math.round(width * .035))}px) brightness(.52) saturate(.82)`;
    targetCtx.drawImage(source, -width * .06, -height * .06, width * 1.12, height * 1.12);
    targetCtx.restore();
    const shade = targetCtx.createLinearGradient(0, 0, 0, height);
    shade.addColorStop(0, "rgba(5,9,8,.05)"); shade.addColorStop(.7, "rgba(5,9,8,.16)"); shade.addColorStop(1, "rgba(5,9,8,.48)");
    targetCtx.fillStyle = shade; targetCtx.fillRect(0, 0, width, height);
    const photoScale = state.blurPhotoScale / 100;
    const area = { x: width * (1 - photoScale) / 2, y: height * .045, w: width * photoScale, h: height * photoScale };
    targetCtx.save();
    targetCtx.shadowColor = "rgba(0,0,0,.42)"; targetCtx.shadowBlur = width * .025; targetCtx.shadowOffsetY = height * .012;
    targetCtx.fillStyle = "rgba(255,255,255,.06)"; targetCtx.beginPath(); targetCtx.roundRect(area.x, area.y, area.w, area.h, width * .018); targetCtx.fill();
    targetCtx.restore();
    drawCanvasInto(targetCtx, source, area, false, width * .018);
    drawFrameMetadata(targetCtx, width, height, "blur", Math.max(height * .865, area.y + area.h + height * .075));
  } else if (state.frameStyle === "white") {
    const footerTop = height * .8;
    targetCtx.fillStyle = "#f5f4f0"; targetCtx.fillRect(0, 0, width, height);
    drawCanvasInto(targetCtx, source, { x: 0, y: 0, w: width, h: footerTop }, true, 0);
    targetCtx.strokeStyle = "rgba(31,37,34,.11)"; targetCtx.lineWidth = Math.max(1, width * .001); targetCtx.beginPath(); targetCtx.moveTo(0, footerTop); targetCtx.lineTo(width, footerTop); targetCtx.stroke();
    drawFrameMetadata(targetCtx, width, height, "white", footerTop + (height - footerTop) * .5);
  } else {
    targetCtx.drawImage(source, 0, 0);
    const gradient = targetCtx.createLinearGradient(0, height * .7, 0, height);
    gradient.addColorStop(0, "rgba(4,7,7,0)"); gradient.addColorStop(1, "rgba(4,7,7,.82)");
    targetCtx.fillStyle = gradient; targetCtx.fillRect(0, height * .68, width, height * .32);
    drawFrameMetadata(targetCtx, width, height, "dark", height * .91);
  }
}

function renderPaper(width, height) {
  ctx.fillStyle = "#f3efe5";
  ctx.fillRect(0, 0, width, height);
  addPaperTexture(ctx, width, height, 1.2);

  const art = document.createElement("canvas");
  art.width = width; art.height = height;
  const a = art.getContext("2d", { willReadFrequently: true });
  const area = state.format === "original"
    ? { x: width * .07, y: height * .08, w: width * .86, h: height * .7 }
    : { x: width * .075, y: height * .16, w: width * .85, h: height * .56 };
  const box = contain(state.image.naturalWidth, state.image.naturalHeight, area.w, area.h, false);
  a.drawImage(state.image, area.x + box.x, area.y + box.y, box.width, box.height);

  const strength = state.intensity / 100;
  processPixels(a, width, height, (r, g, b, x, y, alphaIn) => {
    if (alphaIn === 0) return [0, 0, 0, 0];
    const lum = r * .299 + g * .587 + b * .114;
    const sat = Math.max(r, g, b) - Math.min(r, g, b);
    const levels = 5;
    const q = Math.round(lum / 255 * levels) / levels * 255;
    const wash = .2 + strength * .42;
    const rr = r * (1 - wash) + q * .88 * wash + 18;
    const gg = g * (1 - wash) + q * .92 * wash + 14;
    const bb = b * (1 - wash) + q * .96 * wash + 10;
    const grain = (seededNoise(x, y) - .5) * 18 * strength;
    const alpha = lum > 242 && sat < 18 ? Math.max(0, 255 - (lum - 232) * 15) : alphaIn;
    return [rr + grain, gg + grain, bb + grain, alpha];
  });

  a.save();
  a.globalCompositeOperation = "destination-in";
  const gradient = a.createRadialGradient(width / 2, area.y + area.h / 2, Math.min(area.w, area.h) * .16, width / 2, area.y + area.h / 2, Math.max(area.w, area.h) * .62);
  gradient.addColorStop(0, "rgba(0,0,0,1)");
  gradient.addColorStop(.72, "rgba(0,0,0,.98)");
  gradient.addColorStop(1, "rgba(0,0,0,0)");
  a.fillStyle = gradient;
  a.fillRect(0, 0, width, height);
  a.restore();

  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  ctx.globalAlpha = .94;
  ctx.drawImage(art, 0, 0);
  ctx.restore();

  const edge = document.createElement("canvas");
  edge.width = width; edge.height = height;
  const e = edge.getContext("2d", { willReadFrequently: true });
  e.drawImage(art, 0, 0);
  const src = e.getImageData(0, 0, width, height);
  const out = e.createImageData(width, height);
  const sd = src.data, od = out.data;
  for (let y = 1; y < height - 1; y += 2) {
    for (let x = 1; x < width - 1; x += 2) {
      const i = (y * width + x) * 4;
      const left = sd[i - 4] * .3 + sd[i - 3] * .59 + sd[i - 2] * .11;
      const right = sd[i + 4] * .3 + sd[i + 5] * .59 + sd[i + 6] * .11;
      const up = sd[i - width * 4] * .3 + sd[i - width * 4 + 1] * .59 + sd[i - width * 4 + 2] * .11;
      const down = sd[i + width * 4] * .3 + sd[i + width * 4 + 1] * .59 + sd[i + width * 4 + 2] * .11;
      const mag = Math.min(255, Math.abs(left - right) + Math.abs(up - down));
      if (mag > 28) {
        for (let yy = 0; yy < 2; yy++) for (let xx = 0; xx < 2; xx++) {
          const oi = ((y + yy) * width + x + xx) * 4;
          od[oi] = 39; od[oi + 1] = 54; od[oi + 2] = 56; od[oi + 3] = Math.min(175, mag * .8 * strength);
        }
      }
    }
  }
  e.putImageData(out, 0, 0);
  ctx.save(); ctx.globalCompositeOperation = "multiply"; ctx.drawImage(edge, 0, 0); ctx.restore();
  addWatermark(ctx, width, height, false);
}

function renderSubjectCollage(width, height) {
  ctx.fillStyle = "#f4f0e6";
  ctx.fillRect(0, 0, width, height);
  addPaperTexture(ctx, width, height, 1.35);
  const strength = state.intensity / 100;

  const scene = document.createElement("canvas");
  scene.width = width; scene.height = height;
  const s = scene.getContext("2d", { willReadFrequently: true });
  const sceneArea = state.format === "original"
    ? { x: width * .075, y: height * .18, w: width * .85, h: height * .52 }
    : { x: width * .07, y: height * .35, w: width * .86, h: height * .32 };
  const sceneBox = contain(state.image.naturalWidth, state.image.naturalHeight, sceneArea.w, sceneArea.h, false);
  s.drawImage(state.image, sceneArea.x + sceneBox.x, sceneArea.y + sceneBox.y, sceneBox.width, sceneBox.height);
  processPixels(s, width, height, (r, g, b, x, y, alpha) => {
    if (!alpha) return [0, 0, 0, 0];
    const lum = r * .299 + g * .587 + b * .114;
    const quant = (v) => Math.round(v / 38) * 38;
    const fade = .42 + strength * .18;
    const grain = (seededNoise(x, y) - .5) * 24;
    return [quant(r) * (1 - fade) + lum * fade + 20 + grain, quant(g) * (1 - fade) + lum * fade + 18 + grain, quant(b) * (1 - fade) + lum * fade + 15 + grain, alpha * .58];
  });
  s.save();
  s.globalCompositeOperation = "destination-in";
  const sceneFade = s.createRadialGradient(width / 2, sceneArea.y + sceneArea.h / 2, sceneArea.w * .22, width / 2, sceneArea.y + sceneArea.h / 2, sceneArea.w * .56);
  sceneFade.addColorStop(0, "rgba(0,0,0,1)");
  sceneFade.addColorStop(.72, "rgba(0,0,0,.9)");
  sceneFade.addColorStop(1, "rgba(0,0,0,0)");
  s.fillStyle = sceneFade; s.fillRect(0, 0, width, height); s.restore();
  ctx.save(); ctx.globalCompositeOperation = "multiply"; ctx.drawImage(scene, 0, 0); ctx.restore();

  const subject = document.createElement("canvas");
  subject.width = width; subject.height = height;
  const p = subject.getContext("2d", { willReadFrequently: true });
  const bounds = state.subjectBounds || { x: 0, y: 0, width: state.subjectImage.naturalWidth, height: state.subjectImage.naturalHeight };
  const aspect = bounds.width / Math.max(1, bounds.height);
  const maxW = width * (aspect > 1.55 ? .76 : .56);
  const maxH = height * (aspect > 1.55 ? .3 : .47);
  const scale = Math.min(maxW / bounds.width, maxH / bounds.height);
  const drawW = bounds.width * scale;
  const drawH = bounds.height * scale;
  const drawX = (width - drawW) / 2 + width * .015;
  const drawY = aspect > 1.55 ? height * .34 : height * .24;
  p.drawImage(state.subjectImage, bounds.x, bounds.y, bounds.width, bounds.height, drawX, drawY, drawW, drawH);
  processPixels(p, width, height, (r, g, b, x, y, alpha) => {
    if (!alpha) return [0, 0, 0, 0];
    const lum = r * .299 + g * .587 + b * .114;
    const q = (v) => Math.round(v / 28) * 28;
    const paperMix = .13 + strength * .2;
    const grain = (seededNoise(x * 1.7, y * 1.3) - .5) * 26 * strength;
    return [q(r) * (1 - paperMix) + lum * paperMix + 7 + grain, q(g) * (1 - paperMix) + lum * paperMix + 6 + grain, q(b) * (1 - paperMix) + lum * paperMix + 3 + grain, alpha];
  });
  p.save();
  p.globalCompositeOperation = "source-atop";
  p.globalAlpha = .13 * strength;
  p.strokeStyle = "#355968";
  p.lineWidth = Math.max(1, width / 900);
  for (let x = -height; x < width + height; x += 9) {
    p.beginPath(); p.moveTo(x, 0); p.lineTo(x - height * .38, height); p.stroke();
  }
  p.globalAlpha = .09 * strength;
  p.strokeStyle = "#a45d3a";
  for (let x = -height; x < width + height; x += 15) {
    p.beginPath(); p.moveTo(x, height); p.lineTo(x + height * .28, 0); p.stroke();
  }
  p.restore();
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  ctx.shadowColor = "rgba(53,66,61,.18)";
  ctx.shadowBlur = width * .012;
  ctx.shadowOffsetY = width * .006;
  ctx.drawImage(subject, 0, 0);
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = .32;
  ctx.strokeStyle = "#6f8078";
  ctx.lineWidth = Math.max(1, width / 800);
  ctx.beginPath();
  ctx.moveTo(width * .2, height * .735);
  ctx.bezierCurveTo(width * .36, height * .72, width * .64, height * .76, width * .82, height * .735);
  ctx.stroke();
  ctx.restore();
  addWatermark(ctx, width, height, false);
}

function renderFull(width, height, style, targetCtx = ctx) {
  drawSource(targetCtx, width, height, true);
  const strength = state.intensity / 100;
  processPixels(targetCtx, width, height, (r, g, b, x, y) => {
    const lum = r * .299 + g * .587 + b * .114;
    const noise = (seededNoise(x, y) - .5) * 18;
    const mix = (source, target) => source + (target - source) * strength;
    const contrast = (value, amount) => (value - 128) * amount + 128;
    const saturate = (value, amount) => lum + (value - lum) * amount;
    let targetR = r;
    let targetG = g;
    let targetB = b;
    if (style === "ccd") {
      targetR = contrast(r, 1.08) + 12 + noise;
      targetG = contrast(g, 1.1) + 15 + noise;
      targetB = contrast(b, 1.04) - 5 + noise;
    } else if (style === "dusk") {
      const shadow = Math.max(0, 1 - lum / 170);
      const high = Math.max(0, (lum - 95) / 160);
      targetR = contrast(r, 1.06) + 30 * high - 7 * shadow + noise * .35;
      targetG = contrast(g, 1.02) + 9 * high + 5 * shadow + noise * .35;
      targetB = contrast(b, 1.04) - 18 * high + 27 * shadow + noise * .35;
    } else if (style === "anime-warm") {
      const high = Math.max(0, (lum - 82) / 173);
      const shadow = Math.max(0, 1 - lum / 185);
      targetR = contrast(saturate(r, 1.22), 1.08) + 30 * high - 5 * shadow + 5;
      targetG = contrast(saturate(g, 1.16), 1.04) + 15 * high + 10 * shadow + 4;
      targetB = contrast(saturate(b, 1.2), 1.06) - 10 * high + 28 * shadow + 7;
    } else if (style === "fuji-classic-negative") {
      const high = Math.max(0, (lum - 105) / 150);
      const shadow = Math.max(0, 1 - lum / 165);
      targetR = contrast(saturate(r, .9), 1.09) + 15 * high - 6 * shadow + noise * .35;
      targetG = contrast(saturate(g, .94), 1.08) + 9 * shadow + noise * .28;
      targetB = contrast(saturate(b, .86), 1.05) + 13 * shadow - 8 * high + noise * .28;
    } else if (style === "fuji-velvia") {
      targetR = contrast(saturate(r, 1.28), 1.13) + 4 + noise * .2;
      targetG = contrast(saturate(g, 1.32), 1.15) + 3 + noise * .2;
      targetB = contrast(saturate(b, 1.36), 1.16) + 7 + noise * .2;
    } else if (style === "fuji-pro-neg") {
      const high = Math.max(0, (lum - 105) / 150);
      const shadow = Math.max(0, 1 - lum / 160);
      targetR = contrast(saturate(r, .82), .91) + 13 * high + 7;
      targetG = contrast(saturate(g, .8), .9) + 7 * high + 3;
      targetB = contrast(saturate(b, .78), .9) + 8 * shadow - 4;
    } else if (style === "fuji-eterna") {
      const high = Math.max(0, (lum - 110) / 145);
      const shadow = Math.max(0, 1 - lum / 175);
      targetR = contrast(saturate(r, .72), .88) + 12 * high - 7 * shadow;
      targetG = contrast(saturate(g, .76), .9) + 7 * shadow + 2;
      targetB = contrast(saturate(b, .78), .91) + 13 * shadow - 3 * high;
    } else {
      const edgeish = Math.abs(r - g) + Math.abs(g - b);
      const ink = lum > 225 ? 244 : Math.round(lum / 32) * 32;
      targetR = ink - edgeish * .08 + noise * .25;
      targetG = targetR;
      targetB = targetR;
    }
    return [mix(r, targetR), mix(g, targetG), mix(b, targetB)];
  });

  if (style === "pencil") {
    targetCtx.save(); targetCtx.globalCompositeOperation = "screen"; targetCtx.globalAlpha = .41 * strength; targetCtx.fillStyle = "#eee9dc"; targetCtx.fillRect(0,0,width,height); targetCtx.restore();
    targetCtx.save(); targetCtx.globalAlpha = strength; addPaperTexture(targetCtx, width, height, 1.3); targetCtx.restore();
  } else {
    if (style === "anime-warm" && strength > 0) {
      const glow = document.createElement("canvas");
      glow.width = width; glow.height = height;
      const glowCtx = glow.getContext("2d");
      glowCtx.filter = `blur(${Math.max(8, Math.round(width * .008))}px) brightness(1.12) saturate(1.08)`;
      glowCtx.drawImage(targetCtx.canvas, 0, 0);
      targetCtx.save();
      targetCtx.globalCompositeOperation = "screen";
      targetCtx.globalAlpha = .13 * strength;
      targetCtx.drawImage(glow, 0, 0);
      targetCtx.restore();
    }
    const vignette = targetCtx.createRadialGradient(width/2,height/2,Math.min(width,height)*.25,width/2,height/2,Math.max(width,height)*.72);
    const vignetteAlpha = style === "anime-warm" ? .1 : .26;
    vignette.addColorStop(.55,"rgba(0,0,0,0)"); vignette.addColorStop(1,`rgba(7,17,16,${vignetteAlpha*strength})`);
    targetCtx.fillStyle = vignette; targetCtx.fillRect(0,0,width,height);
    if (style === "ccd") {
      targetCtx.save(); targetCtx.globalAlpha = .1 * strength; targetCtx.fillStyle = "#d5f0d8"; targetCtx.fillRect(0,0,width,height); targetCtx.restore();
    }
  }
  addWatermark(targetCtx, width, height, style !== "pencil");
}

function buildFilterExport() {
  const size = filterExportSize();
  const exportCanvas = document.createElement("canvas");
  exportCanvas.width = size.width;
  exportCanvas.height = size.height;
  const exportCtx = exportCanvas.getContext("2d", { willReadFrequently: true });
  renderFull(size.width, size.height, state.style, exportCtx);
  applyCameraFrame(exportCtx, size.width, size.height);
  const dataUrl = exportCanvas.toDataURL("image/png");
  if (!dataUrl || dataUrl === "data:,") throw new Error("所选分辨率超出浏览器可处理范围，请改用高清档");
  return { dataUrl, ...size };
}

function fitPreviewCanvas() {
  if (canvas.hidden || !canvas.width || !canvas.height) return;
  const wrap = $("#canvasWrap");
  const padding = getComputedStyle(wrap);
  const horizontal = (parseFloat(padding.paddingLeft) || 0) + (parseFloat(padding.paddingRight) || 0);
  const vertical = (parseFloat(padding.paddingTop) || 0) + (parseFloat(padding.paddingBottom) || 0);
  const width = wrap.clientWidth - horizontal;
  const height = wrap.clientHeight - vertical;
  if (width <= 0 || height <= 0) return;
  const scale = Math.min(1, width / canvas.width, height / canvas.height);
  canvas.style.width = `${Math.floor(canvas.width * scale)}px`;
  canvas.style.height = `${Math.floor(canvas.height * scale)}px`;
  wrap.scrollTop = 0;
  wrap.scrollLeft = 0;
}

function render() {
  if (!state.image) return;
  if (state.mode === "skill" && state.aiOutput && state.view !== "original") {
    canvas.width = state.aiOutput.naturalWidth;
    canvas.height = state.aiOutput.naturalHeight;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(state.aiOutput, 0, 0);
    state.outputDataUrl = canvas.toDataURL("image/png");
    $("#renderStatus").textContent = `${canvas.width} × ${canvas.height} · AI 成图${state.aiReview?.passed === false ? " · 检查发现偏差" : ""} · 尚未保存`;
    updateQualityHint();
    updateActionAvailability();
    fitPreviewCanvas();
    return;
  }
  const { width, height } = canvasSize();
  canvas.width = width; canvas.height = height;
  ctx.clearRect(0, 0, width, height);
  if (state.mode === "skill" || state.view === "original") drawSource(ctx, width, height, false);
  else {
    renderFull(width, height, state.style);
    applyCameraFrame(ctx, width, height);
  }
  state.outputDataUrl = state.mode === "filter" ? canvas.toDataURL("image/png") : "";
  $("#renderStatus").textContent = state.mode === "skill"
    ? (creativeAPIReady() ? `${skills[state.skill].name} · 完整原图预览，等待 AI 生成` : `${skills[state.skill].name} · 完整原图预览，请检查所需接口配置`)
    : state.view === "original"
      ? `${width} × ${height} · 完整原图预览`
      : `${width} × ${height} · ${styles[state.style].name}${state.frameStyle !== "none" ? " · 相机相框" : ""} · 本地预览`;
  updateQualityHint();
  updateActionAvailability();
  fitPreviewCanvas();
}

function scheduleRender() {
  clearTimeout(state.renderTimer);
  if (!state.image) {
    $("#renderStatus").textContent = "等待导入照片";
    return;
  }
  $("#renderStatus").textContent = "正在处理…";
  state.renderTimer = setTimeout(render, 80);
}

function buildSegmentationImage() {
  const preview = document.createElement("canvas");
  const maxSide = 1280;
  const scale = Math.min(1, maxSide / Math.max(state.image.naturalWidth, state.image.naturalHeight));
  preview.width = Math.max(1, Math.round(state.image.naturalWidth * scale));
  preview.height = Math.max(1, Math.round(state.image.naturalHeight * scale));
  preview.getContext("2d").drawImage(state.image, 0, 0, preview.width, preview.height);
  return preview.toDataURL("image/jpeg", .9);
}

function buildAIImage(maxSide = 2048) {
  const work = document.createElement("canvas");
  const scale = Math.min(1, maxSide / Math.max(state.image.naturalWidth, state.image.naturalHeight));
  work.width = Math.max(1, Math.round(state.image.naturalWidth * scale));
  work.height = Math.max(1, Math.round(state.image.naturalHeight * scale));
  work.getContext("2d").drawImage(state.image, 0, 0, work.width, work.height);
  return work.toDataURL("image/jpeg", .9);
}

function findSubjectBounds(image) {
  const scan = document.createElement("canvas");
  scan.width = image.naturalWidth; scan.height = image.naturalHeight;
  const scanCtx = scan.getContext("2d", { willReadFrequently: true });
  scanCtx.drawImage(image, 0, 0);
  const data = scanCtx.getImageData(0, 0, scan.width, scan.height).data;
  let minX = scan.width, minY = scan.height, maxX = 0, maxY = 0;
  for (let y = 0; y < scan.height; y += 2) {
    for (let x = 0; x < scan.width; x += 2) {
      if (data[(y * scan.width + x) * 4 + 3] > 18) {
        minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
      }
    }
  }
  if (minX > maxX || minY > maxY) return { x: 0, y: 0, width: scan.width, height: scan.height };
  const pad = Math.max(4, Math.round(Math.max(maxX - minX, maxY - minY) * .025));
  return { x: Math.max(0, minX - pad), y: Math.max(0, minY - pad), width: Math.min(scan.width, maxX + pad) - Math.max(0, minX - pad), height: Math.min(scan.height, maxY + pad) - Math.max(0, minY - pad) };
}

function updateSubjectUI(mode, message) {
  const button = $("#subjectButton");
  button.classList.toggle("ready", mode === "ready");
  button.classList.toggle("selecting", mode === "selecting");
  button.disabled = mode === "working" || !state.image;
  button.querySelector("strong").textContent = mode === "working" ? "正在识别主体…" : mode === "ready" ? "点击画面重选主体" : mode === "selecting" ? "请在画面中点击主体" : "自动识别主体";
  $("#subjectStatus").textContent = message;
}

async function segmentPhoto(pointX = -1, pointY = -1) {
  if (!state.image || state.segmenting) return;
  state.segmenting = true;
  state.selectionMode = false;
  canvas.classList.remove("selecting");
  updateSubjectUI("working", "模型在本机运行，照片不会上传");
  $("#renderStatus").textContent = "正在分离主体…";
  try {
    const response = await fetch("/api/segment", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image: buildSegmentationImage(), pointX, pointY })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "主体识别失败");
    const subject = new Image();
    await new Promise((resolve, reject) => { subject.onload = resolve; subject.onerror = reject; subject.src = result.image; });
    state.subjectImage = subject;
    state.subjectBounds = findSubjectBounds(subject);
    state.view = "result";
    $$('[data-view]').forEach((item) => item.classList.toggle("active", item.dataset.view === "result"));
    updateSubjectUI("ready", pointX >= 0 ? "已保留你点选的主体" : "已自动提取主要人物或物体");
    $("#subjectAllButton").hidden = pointX < 0;
    scheduleRender();
  } catch (error) {
    updateSubjectUI("idle", "识别失败，可重试或继续使用整图效果");
    toast(error.message || "本地主体识别失败");
  } finally {
    state.segmenting = false;
  }
}

function loadFile(file) {
  if (!file || !/^image\/(jpeg|png|webp)$/.test(file.type)) return toast("请选择 JPG、PNG 或 WEBP 图片");
  if (file.size > 200 * 1024 * 1024) return toast("当前支持 200MB 以内的高像素原片");
  $("#exifStatus").textContent = "正在读取 EXIF…";
  const metadataPromise = readPhotoMetadata(file);
  const reader = new FileReader();
  reader.onload = () => {
    const image = new Image();
    image.onload = async () => {
      applyPhotoMetadata(await metadataPromise);
      state.image = image;
      state.sourceDataUrl = reader.result;
      state.fileName = file.name;
      state.aiOutput = null;
      resetAIPlan();
      state.outputDataUrl = "";
      $("#sourceThumb").src = reader.result;
      $("#sourceName").textContent = file.name;
      $("#sourceMeta").textContent = `${image.naturalWidth} × ${image.naturalHeight} · ${(file.size / 1024 / 1024).toFixed(1)}MB`;
      dropZone.hidden = true;
      $("#sourceChip").hidden = false;
      $("#emptyState").hidden = true;
      canvas.hidden = false;
      updateActionAvailability();
      scheduleRender();
    };
    image.onerror = () => toast("这张照片无法读取");
    image.src = reader.result;
  };
  reader.readAsDataURL(file);
}

fileInput.addEventListener("change", () => loadFile(fileInput.files[0]));
$("#replaceButton").addEventListener("click", () => fileInput.click());
$("#emptyImport").addEventListener("click", () => fileInput.click());
["dragenter", "dragover"].forEach((name) => dropZone.addEventListener(name, (event) => { event.preventDefault(); dropZone.classList.add("dragging"); }));
["dragleave", "drop"].forEach((name) => dropZone.addEventListener(name, (event) => { event.preventDefault(); dropZone.classList.remove("dragging"); }));
dropZone.addEventListener("drop", (event) => loadFile(event.dataTransfer.files[0]));

$("#styleGrid").addEventListener("click", (event) => {
  const button = event.target.closest("[data-style]");
  if (!button) return;
  selectStyle(button.dataset.style);
});

$("#skillGrid").addEventListener("click", (event) => {
  const button = event.target.closest("[data-skill]");
  if (button) selectSkill(button.dataset.skill);
});

$("#skillGrid").addEventListener("pointerover", (event) => {
  const button = event.target.closest("[data-skill]");
  if (!button || button.contains(event.relatedTarget)) return;
  showSkillPreview(button);
});

$("#skillGrid").addEventListener("pointerout", (event) => {
  const button = event.target.closest("[data-skill]");
  if (!button || button.contains(event.relatedTarget)) return;
  hideSkillPreview();
});

$("#skillGrid").addEventListener("focusin", (event) => {
  const button = event.target.closest("[data-skill]");
  if (button) showSkillPreview(button);
});

$("#skillGrid").addEventListener("focusout", hideSkillPreview);
window.addEventListener("resize", hideSkillPreview);
document.addEventListener("scroll", hideSkillPreview, true);

$("#intensity").addEventListener("input", (event) => {
  state.intensity = Number(event.target.value);
  $("#intensityValue").textContent = state.intensity;
  scheduleRender();
});

function updateFrameControls() {
  const skillMode = state.mode !== "filter";
  const frameDisabled = skillMode || state.frameStyle === "none";
  const blurScaleDisabled = frameDisabled || state.frameStyle !== "blur";
  $("#cameraFramePanel").classList.toggle("mode-disabled", skillMode);
  $$("[data-frame-style]").forEach((button) => { button.disabled = skillMode; });
  [cameraBrandInput, cameraModelInput, captureTimeInput, captureParamsInput, frameBrandScaleInput, frameDetailScaleInput, frameTextXInput, frameTextYInput].forEach((input) => { input.disabled = frameDisabled; });
  blurPhotoScaleInput.disabled = blurScaleDisabled;
  $("#blurPhotoScaleRow").classList.toggle("control-disabled", blurScaleDisabled);
}

$("#frameStyleGroup").addEventListener("click", (event) => {
  const button = event.target.closest("[data-frame-style]");
  if (!button || button.disabled) return;
  state.frameStyle = button.dataset.frameStyle;
  $$("[data-frame-style]").forEach((item) => {
    const selected = item === button;
    item.classList.toggle("active", selected);
    item.setAttribute("aria-checked", String(selected));
  });
  updateFrameControls();
  scheduleRender();
});

cameraBrandInput.addEventListener("change", () => { state.cameraBrand = cameraBrandInput.value; scheduleRender(); });
cameraModelInput.addEventListener("input", () => { state.cameraModel = cameraModelInput.value; scheduleRender(); });
captureTimeInput.addEventListener("input", () => { state.captureTime = captureTimeInput.value; scheduleRender(); });
captureParamsInput.addEventListener("input", () => { state.captureParams = captureParamsInput.value; scheduleRender(); });

function bindFrameRange(input, stateKey, outputId, signed = false) {
  input.addEventListener("input", () => {
    state[stateKey] = Number(input.value);
    const value = state[stateKey];
    $(outputId).textContent = `${signed && value > 0 ? "+" : ""}${value}%`;
    scheduleRender();
  });
}

bindFrameRange(frameBrandScaleInput, "frameBrandScale", "#frameBrandScaleValue");
bindFrameRange(frameDetailScaleInput, "frameDetailScale", "#frameDetailScaleValue");
bindFrameRange(frameTextXInput, "frameTextX", "#frameTextXValue", true);
bindFrameRange(frameTextYInput, "frameTextY", "#frameTextYValue", true);
bindFrameRange(blurPhotoScaleInput, "blurPhotoScale", "#blurPhotoScaleValue");

function updateWatermarkControls() {
  const off = state.watermark === "none";
  $("#showDate").disabled = off;
  $("#showPlace").disabled = off;
  dateInput.disabled = off || !state.showDate;
  placeInput.disabled = off || !state.showPlace;
  watermarkTextInput.disabled = off;
}

$("#watermarkGroup").addEventListener("click", (event) => {
  const button = event.target.closest("[data-watermark]");
  if (!button) return;
  state.watermark = button.dataset.watermark;
  $$('[data-watermark]').forEach((item) => {
    const selected = item === button;
    item.classList.toggle("active", selected);
    item.setAttribute("aria-checked", String(selected));
  });
  updateWatermarkControls();
  scheduleRender();
});

$("#showDate").addEventListener("change", (event) => {
  state.showDate = event.target.checked;
  updateWatermarkControls();
  scheduleRender();
});

$("#showPlace").addEventListener("change", (event) => {
  state.showPlace = event.target.checked;
  updateWatermarkControls();
  scheduleRender();
});

watermarkTextInput.addEventListener("input", () => {
  state.watermarkText = watermarkTextInput.value;
  scheduleRender();
});

[dateInput, placeInput].forEach((input) => input.addEventListener("input", () => {
  if (state.mode === "skill") { state.aiOutput = null; state.outputDataUrl = ""; resetAIPlan(); }
  scheduleRender();
}));
$("#aiResolution").addEventListener("change", () => {
  if (state.mode === "skill") { state.aiOutput = null; state.outputDataUrl = ""; resetAIPlan(); scheduleRender(); }
});
[$("#planningEnabled"), $("#reviewEnabled")].forEach((input) => input.addEventListener("change", () => {
  if (state.mode !== "skill") return;
  state.aiOutput = null;
  state.outputDataUrl = "";
  resetAIPlan();
  selectSkill(state.skill);
}));
$("#formatGroup").addEventListener("click", (event) => {
  const button = event.target.closest("[data-format]");
  if (!button || button.disabled) return;
  state.format = button.dataset.format;
  if (state.mode === "skill") { state.aiOutput = null; state.outputDataUrl = ""; resetAIPlan(); }
  $$("[data-format]").forEach((item) => item.classList.toggle("active", item === button));
  updateQualityHint();
  scheduleRender();
});

$("#qualityGroup").addEventListener("click", (event) => {
  const button = event.target.closest("[data-quality]");
  if (!button || button.disabled || !qualityLevels[button.dataset.quality]) return;
  state.quality = button.dataset.quality;
  $$('[data-quality]').forEach((item) => {
    const selected = item === button;
    item.classList.toggle("active", selected);
    item.setAttribute("aria-checked", String(selected));
  });
  updateQualityHint();
  updateActionAvailability();
});

$("#viewSwitch").addEventListener("click", (event) => {
  const button = event.target.closest("[data-view]");
  if (!button) return;
  state.view = button.dataset.view;
  $$("[data-view]").forEach((item) => item.classList.toggle("active", item === button));
  scheduleRender();
});

$("#fitButton").addEventListener("click", fitPreviewCanvas);
window.addEventListener("resize", fitPreviewCanvas);

function downloadOutput() {
  if (!state.outputDataUrl) return;
  try {
    const output = state.mode === "filter"
      ? buildFilterExport()
      : { dataUrl: state.outputDataUrl, width: state.aiOutput?.naturalWidth || canvas.width, height: state.aiOutput?.naturalHeight || canvas.height };
    const link = document.createElement("a");
    link.download = outputFileName();
    link.href = output.dataUrl;
    link.click();
    toast(`已准备 ${output.width} × ${output.height} 无损 PNG`);
  } catch (error) {
    toast(`导出失败：${error.message}`, 4600);
  }
}
$("#downloadButton").addEventListener("click", downloadOutput);

function wait(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function resetAIPlan() {
  state.aiPlan = null;
  state.aiReview = null;
  $("#aiPlanPanel").hidden = true;
  $("#aiPlanSummary").textContent = "";
  $("#aiPlanDecisions").textContent = "";
  $("#aiFinalPrompt").value = "";
  $("#aiReviewResult").textContent = "";
  $("#aiPlanPath").textContent = "";
}

function showAIPlan(job) {
  if (!job.plan) return;
  state.aiPlan = job.plan;
  state.aiReview = job.review;
  $("#aiPlanPanel").hidden = false;
  $("#aiPlanSummary").textContent = job.plan.summary;
  $("#aiPlanDecisions").textContent = job.plan.mode === "direct"
    ? `模式：直接生图（未调用文字预分析）\n画布：${job.plan.layout}\n主体与配色由图片模型依据原照片和 Skill 规则决定。`
    : `主体：${job.plan.subject}\n形式：${job.plan.motif}\n配色：${job.plan.palette.join("；")}\n布局：${job.plan.layout}`;
  $("#aiFinalPrompt").value = job.plan.prompt;
  $("#aiPlanPath").textContent = job.planFile ? `方案记录：${job.planFile}` : "";
  $("#aiReviewResult").className = job.review?.passed !== true ? "warning" : "";
  $("#aiReviewResult").textContent = job.review
    ? `${job.review.summary}${job.review.issues.length ? "\n" + job.review.issues.join("\n") : ""}`
    : job.status === "failed" ? `本次生成未完成：${job.error || job.message || "请查看生成日志"}。创作方案已保留。`
      : job.status === "reviewing" ? "正在检查生成效果…" : "";
}

async function restorePlanFromQuery() {
  const id = new URLSearchParams(location.search).get("plan");
  if (!id || !/^ai-\d+-[a-f0-9]+$/.test(id)) return;
  try {
    const response = await fetch(`/api/ai-plan/${encodeURIComponent(id)}`);
    const record = await response.json();
    if (!response.ok) throw new Error(record.error || "无法读取方案");
    selectSkill(record.skill);
    showAIPlan(record);
    $("#aiPlanPanel").open = true;
    $("#renderStatus").textContent = "已载入创作方案；可查看、复制提示词，导入原图后再生成";
  } catch (error) { toast(error.message, 5000); }
}

$("#copyFinalPrompt").addEventListener("click", async () => {
  const prompt = $("#aiFinalPrompt").value;
  if (!prompt) return;
  try { await navigator.clipboard.writeText(prompt); toast("最终提示词已复制"); }
  catch { $("#aiFinalPrompt").select(); toast("请按 Ctrl+C 复制选中的提示词"); }
});

async function generateAIOutput() {
  state.generating = true;
  state.activeJobId = null;
  state.aiOutput = null;
  state.outputDataUrl = "";
  resetAIPlan();
  $("#renderStatus").textContent = `正在加载 ${skills[state.skill].name} 提示词…`;
  updateActionAvailability();
  try {
    const startResponse = await fetch("/api/ai-generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        image: buildAIImage(),
        planningImage: textToolsRequested() ? buildAIImage(1024) : undefined,
        planning: $("#planningEnabled").checked,
        skill: state.skill,
        format: state.format,
        sourceWidth: state.image.naturalWidth,
        sourceHeight: state.image.naturalHeight,
        brief: $("#creativeBrief").value,
        review: $("#reviewEnabled").checked,
        aiResolution: $("#aiResolution").value,
        date: dateInput.value,
        place: placeInput.value
      })
    });
    const startedJob = await startResponse.json();
    if (!startResponse.ok) throw new Error(startedJob.error || "无法创建生成任务");
    state.activeJobId = startedJob.jobId;
    toast(startedJob.planningEnabled ? "Skill 规则加载成功，开始分析照片与策划" : "Skill 规则加载成功，跳过文字分析，直接生图", 3600);
    $("#renderStatus").textContent = startedJob.message;
    const startedAt = Date.now();

    while (true) {
      await wait(900);
      const statusResponse = await fetch(`/api/ai-generate/${encodeURIComponent(state.activeJobId)}`);
      const job = await statusResponse.json();
      if (!statusResponse.ok) throw new Error(job.error || "无法读取生成进度");
      const elapsed = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
      $("#renderStatus").textContent = `${job.message} · ${elapsed} 秒`;
      showAIPlan(job);

      if (job.status === "failed") throw new Error(`${job.error || job.message}（任务 ${job.jobId}）`);
      if (job.image && !state.aiOutput) {
        const image = new Image();
        await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = reject; image.src = job.image; });
        state.aiOutput = image;
        state.view = "result";
        $$('[data-view]').forEach((item) => item.classList.toggle("active", item.dataset.view === "result"));
        render();
        if (job.status === "reviewing") {
          $("#renderStatus").textContent = "图片已生成并显示，文字模型正在检查效果…";
          toast("图片已生成，可先查看；检查仍在进行", 3600);
        }
      }
      if (job.status === "completed") {
        render();
        const requested = job.canvas?.size || "未知";
        const actual = state.aiOutput ? `${state.aiOutput.naturalWidth}×${state.aiOutput.naturalHeight}` : "未知";
        $("#renderStatus").textContent = `${job.resolutionWarning || "生成完成"} · 请求 ${requested} · 实际 ${actual}`;
        toast(job.resolutionWarning || (job.review?.passed === false ? "图片已生成，检查发现偏差；请展开创作方案查看" : `图片已展示 · 实际 ${actual} · 满意后再保存`), 6000);
        return true;
      }
      if (Date.now() - startedAt > 18 * 60 * 1000) throw new Error(`网页等待超时（任务 ${job.jobId}，服务端日志仍会保留）`);
    }
  } finally {
    state.generating = false;
    updateActionAvailability();
  }
}

async function persistCurrentOutput(outputDataUrl = state.outputDataUrl) {
  if (!outputDataUrl) throw new Error("当前没有可保存的成图");
  const editedAt = new Date();
  const response = await fetch("/api/save", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: state.fileName,
      style: state.mode === "filter" ? state.style : state.skill,
      selectionName: currentSelectionName(),
      editedAt: editTimestamp(editedAt),
      date: dateInput.value,
      place: placeInput.value,
      source: state.sourceDataUrl,
      aiJobId: state.mode === "skill" ? state.activeJobId : null,
      output: outputDataUrl
    })
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "保存失败");
  await loadHistory();
  return result;
}

async function saveOutput() {
  const localFilter = state.mode === "filter";
  if (!state.image || (!localFilter && !state.aiOutput && !creativeAPIReady())) return;
  if (state.view === "original") {
    state.view = "result";
    $$("[data-view]").forEach((item) => item.classList.toggle("active", item.dataset.view === "result"));
    render();
  }
  const button = $("#saveButton");
  button.disabled = true;
  button.querySelector("span").textContent = localFilter || state.aiOutput ? "正在保存…" : "正在创建任务…";
  try {
    if (!localFilter && !state.aiOutput) {
      await generateAIOutput();
      return;
    }
    const output = localFilter
      ? buildFilterExport()
      : { dataUrl: state.outputDataUrl, width: state.aiOutput.naturalWidth, height: state.aiOutput.naturalHeight };
    if (localFilter) button.querySelector("span").textContent = "正在保存无损 PNG…";
    await persistCurrentOutput(output.dataUrl);
    toast(`${localFilter ? "滤镜" : "AI"}成图已保存 · ${output.width} × ${output.height} PNG`, 4200);
  } catch (error) {
    const message = error.message || "生成失败，请重试";
    $("#renderStatus").textContent = `生成失败：${message}`;
    toast(message, 6500);
  } finally {
    updateActionAvailability();
  }
}
$("#saveButton").addEventListener("click", saveOutput);
document.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && state.image && !event.target.matches("input")) saveOutput();
});

async function loadHistory() {
  try {
    const response = await fetch("/api/history");
    const result = await response.json();
    $("#historyCount").textContent = result.records.length;
    $("#historyList").innerHTML = result.records.length
      ? result.records.map((item) => `<figure class="history-item"><a href="${item.url}" download><img src="${item.url}" alt="${item.name}"></a><figcaption><strong>${styles[item.style]?.name || skills[item.style]?.name || item.style}</strong><small>${new Date(item.createdAt).toLocaleString("zh-CN", { month:"numeric", day:"numeric", hour:"2-digit", minute:"2-digit" })}</small></figcaption></figure>`).join("")
      : '<div class="history-empty">第一张作品会出现在这里。</div>';
  } catch { $("#historyList").innerHTML = '<div class="history-empty">暂时无法读取记录。</div>'; }
}

function toggleHistory(open) {
  $("#historyDrawer").classList.toggle("open", open);
  $("#historyDrawer").setAttribute("aria-hidden", String(!open));
  $("#historyToggle").setAttribute("aria-expanded", String(open));
}
$("#historyToggle").addEventListener("click", () => toggleHistory(!$("#historyDrawer").classList.contains("open")));
$("#historyClose").addEventListener("click", () => toggleHistory(false));

$("#apiStatusButton").addEventListener("click", () => {
  $("#apiSettingsSection").scrollIntoView({ behavior: "smooth", block: "start" });
  setTimeout(() => $("#relayBaseUrl").focus({ preventScroll: true }), 420);
});

$("#imageProvider").addEventListener("change", () => {
  const profile = state.imageProfiles.find(item => item.id === $("#imageProvider").value);
  if (!profile) return;
  $("#imageBaseUrl").value = profile.baseUrl;
  $("#imageModel").value = profile.model;
  $("#imageQuality").value = profile.quality;
  $("#imageApiKey").value = "";
  $("#imageKeyState").textContent = profile.configured ? "此配置已保存 Key，留空保留" : "此配置尚未保存 Key";
  $("#imageApiKey").placeholder = profile.configured ? "留空保留此站 Key；粘贴新 Key 可替换" : "粘贴此站生图 Key";
  $("#apiConfigMessage").textContent = "所选配置尚未启用，请点保存；文字接口不会跟随切换。";
});

$("#imageApiCheck").addEventListener("click", async () => {
  const button = $("#imageApiCheck");
  const message = $("#apiConfigMessage");
  button.disabled = true;
  message.textContent = "正在检查已保存配置的密钥和模型权限（不生成图片）…";
  try {
    const response = await fetch("/api/config/check-image");
    const result = await response.json();
    message.className = result.ok ? "success" : "error";
    message.textContent = result.message;
    toast(result.message, 6000);
  } catch { message.className = "error"; message.textContent = "检查失败，请确认本地服务正常"; }
  finally { button.disabled = false; }
});

$("#apiConfigForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = $("#apiConfigSave");
  const message = $("#apiConfigMessage");
  button.disabled = true;
  button.textContent = "正在保存…";
  message.className = "";
  message.textContent = "正在写入本机私有配置…";
  try {
    const response = await fetch("/api/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        baseUrl: $("#relayBaseUrl").value,
        imageProvider: $("#imageProvider").value,
        imageBaseUrl: $("#imageBaseUrl").value,
        imageQuality: $("#imageQuality").value,
        imageApiKey: $("#imageApiKey").value,
        imageModel: $("#imageModel").value,
        textApiKey: $("#textApiKey").value,
        textModel: $("#textModel").value,
        textReasoning: $("#textReasoning").value
      })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "配置保存失败");
    $("#imageApiKey").value = "";
    $("#textApiKey").value = "";
    await refreshApiStatus();
    message.className = "success";
    message.textContent = "配置已保存并立即生效，无需重启服务。";
    toast("API 配置已保存");
  } catch (error) {
    message.className = "error";
    message.textContent = `保存失败：${error.message}`;
    toast(`API 配置保存失败：${error.message}`, 5200);
  } finally {
    button.disabled = false;
    button.textContent = "保存 API 配置";
  }
});

function registerWebMCP() {
  const context = document.modelContext;
  if (!context?.registerTool) return;
  const tools = [
    {
      name: "choose_creation_skill",
      title: "选择创作 Skill",
      description: "选择网页中已收录的创作 Skill。默认直接使用照片和 Skill 生图；文字预分析与生成后检查可独立勾选。",
      inputSchema: { type: "object", properties: { skill: { type: "string", enum: Object.keys(skills) } }, required: ["skill"], additionalProperties: false },
      annotations: { readOnlyHint: false, untrustedContentHint: false },
      execute(input) {
        if (!skills[input.skill]) throw new Error("未知 Skill");
        selectSkill(input.skill);
        return { selected: input.skill, name: skills[input.skill].name, mode: "ai" };
      }
    },
    {
      name: "choose_photo_style",
      title: "选择照片风格",
      description: "为当前已导入的照片选择一种可用风格，并更新页面预览。",
      inputSchema: { type: "object", properties: { style: { type: "string", enum: Object.keys(styles) } }, required: ["style"], additionalProperties: false },
      annotations: { readOnlyHint: false, untrustedContentHint: false },
      execute(input) {
        if (!styles[input.style]) throw new Error("未知风格");
        document.querySelector(`[data-style="${input.style}"]`).click();
        return { selected: input.style, name: styles[input.style].name };
      }
    },
    {
      name: "save_styled_photo",
      title: "保存风格化照片",
      description: "将当前风格化结果保存到本机数据目录。需要页面中已经导入照片。",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      annotations: { readOnlyHint: false, untrustedContentHint: false },
      async execute() {
        if (!state.image) throw new Error("请先导入照片");
        await saveOutput();
        return { saved: true, directory: `${state.dataDirectory}\\outputs` };
      }
    }
  ];
  tools.forEach((tool) => Promise.resolve(context.registerTool(tool)).catch(() => {}));
}

loadHistory();
refreshApiStatus().then(restorePlanFromQuery);
registerWebMCP();
updateWatermarkControls();
updateFrameControls();
updateQualityHint();
