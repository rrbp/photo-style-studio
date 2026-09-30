const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { execFile } = require("child_process");

const PORT = Number(process.env.PORT || 4173);
const HOST = "127.0.0.1";
const PUBLIC_DIR = path.join(__dirname, "public");
const RESOURCE_DIR = path.join(__dirname, "resources");
const DATA_DIR = path.resolve(process.env.PHOTO_STYLE_DATA_DIR || path.join(__dirname, "..", "PhotoStyleStudioData"));
const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
const OUTPUT_DIR = path.join(DATA_DIR, "outputs");
const PROJECT_DIR = path.join(DATA_DIR, "projects");
const CACHE_DIR = path.join(DATA_DIR, "cache");
const MODEL_DIR = path.join(DATA_DIR, "models");
const CONFIG_DIR = path.join(DATA_DIR, "config");
const LOG_DIR = path.join(DATA_DIR, "logs");
const SKILL_DIR = path.join(DATA_DIR, "skills");
const SKILL_PREVIEW_DIR = path.join(DATA_DIR, "skill-previews");
const AI_LOG_FILE = path.join(LOG_DIR, "ai-generation.log");
const RELAY_ENV_FILE = path.join(CONFIG_DIR, "relay.env");
const LEGACY_OPENAI_ENV_FILE = path.join(CONFIG_DIR, "openai.env");
const PYTHON_PATH = process.env.PHOTO_STYLE_PYTHON || path.join(__dirname, ".venv", "Scripts", "python.exe");
const SEGMENT_SCRIPT = path.join(__dirname, "segment.py");
const OPENAI_REQUEST_SCRIPT = path.join(__dirname, "openai-request.ps1");
const MAX_REQUEST_BYTES = 320 * 1024 * 1024;

for (const dir of [UPLOAD_DIR, OUTPUT_DIR, PROJECT_DIR, CACHE_DIR, MODEL_DIR, CONFIG_DIR, LOG_DIR, SKILL_DIR, SKILL_PREVIEW_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

function seedPortableResources() {
  const sourceSkills = path.join(RESOURCE_DIR, "skills");
  if (fs.existsSync(sourceSkills)) {
    for (const entry of fs.readdirSync(sourceSkills, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const sourcePrompt = path.join(sourceSkills, entry.name, "RUNTIME_PROMPT.md");
      const targetPrompt = path.join(SKILL_DIR, entry.name, "RUNTIME_PROMPT.md");
      if (!fs.existsSync(sourcePrompt) || fs.existsSync(targetPrompt)) continue;
      fs.mkdirSync(path.dirname(targetPrompt), { recursive: true });
      fs.copyFileSync(sourcePrompt, targetPrompt);
    }
  }
  const previewReadme = path.join(RESOURCE_DIR, "skill-previews", "README.md");
  const targetReadme = path.join(SKILL_PREVIEW_DIR, "README.md");
  if (fs.existsSync(previewReadme) && !fs.existsSync(targetReadme)) fs.copyFileSync(previewReadme, targetReadme);
  const guideSource = path.join(__dirname, "docs", "USER_GUIDE.md");
  const guideTarget = path.join(DATA_DIR, "纸间实验室-使用说明书.md");
  if (fs.existsSync(guideSource) && !fs.existsSync(guideTarget)) fs.copyFileSync(guideSource, guideTarget);
}

seedPortableResources();

const aiJobs = new Map();

function logAIJob(job, stage, message, details = {}) {
  const entry = {
    time: new Date().toISOString(),
    jobId: job.id,
    stage,
    message,
    elapsedMs: Date.now() - job.startedAt,
    ...details
  };
  const line = `${JSON.stringify(entry)}\n`;
  try {
    fs.appendFileSync(AI_LOG_FILE, line, { encoding: "utf8", flag: "a" });
  } catch (primaryError) {
    const date = new Date().toISOString().slice(0, 10);
    const fallbackFile = path.join(LOG_DIR, `ai-generation-${date}.log`);
    try {
      fs.appendFileSync(fallbackFile, line, { encoding: "utf8", flag: "a" });
      console.warn(`[AI ${job.id}] Primary log unavailable (${primaryError.code || primaryError.message}); wrote ${fallbackFile}`);
    } catch (fallbackError) {
      console.warn(`[AI ${job.id}] Log write skipped: ${fallbackError.code || fallbackError.message}`);
    }
  }
  console.log(`[AI ${job.id}] ${stage}: ${message}`);
}

function updateAIJob(job, status, message, details = {}) {
  const logDetails = details.logDetails || {};
  delete details.logDetails;
  job.status = status;
  job.message = message;
  job.updatedAt = new Date().toISOString();
  Object.assign(job, details);
  logAIJob(job, status, message, logDetails);
}

function cleanupAIJobs() {
  const expiry = Date.now() - 30 * 60 * 1000;
  for (const [id, job] of aiJobs) {
    if (job.startedAt < expiry) aiJobs.delete(id);
  }
  while (aiJobs.size > 12) aiJobs.delete(aiJobs.keys().next().value);
}

const FALLBACK_SKILL_PROMPTS = {
  "photo-abstract-editorial": "Keep the photographed subject recognizable and grounded in the original image. Extend the composition with bold abstract editorial panels, restrained typography-free graphic shapes, refined paper texture, and an art-directed magazine layout.",
  "gc-minimal-zine-poster-v0-3": "Create a minimalist independent zine poster with 70–90% negative space, a small carefully placed focal subject, aged paper, subtle halftone and typewriter-like editorial rhythm. Do not render readable words.",
  "photo-to-monthly-zine-postcard": "Create a portrait monthly zine postcard. Preserve the complete source photograph in the upper section without alteration, then build a compact warm-paper monthly page below with a source-derived watercolor vignette, restrained month typography, a short original literary line, and a small music-mood note. Do not invent quotations or attributions.",
  "scenes-gathered-zine-v1-3": "Preserve an unmistakable portion of the real photograph as the visual anchor. Extend outward with torn fibrous paper edges, single-elevation sketching, restrained editorial collage and tactile print texture.",
  "scene-distillation-zine-v1-3": "Do not simply filter the whole photograph. Extract its semantic core, recognizable people or landmark, and rebuild it as a new editorial artwork using illustration, paper, selective color and spacious composition.",
  "make-tape-collage": "Recompose the photograph as a sophisticated handmade tape collage with torn paper, translucent masking tape, layered scrapbook depth and clean intentional spacing. Preserve faces and key scene identity.",
  "make-photo-stamp-archive": "Faithfully preserve the photograph while presenting it as a refined archival print with a customizable embossed stamp impression, subtle ink transfer, paper wear and museum-like spacing. Do not add random text.",
  "mono-color": "Create a high-end one- or two-ink editorial print with strong typography-free hierarchy, halftone dots, light misregistration, paper grain, bold negative space and a restrained screen-print palette.",
  "postcard-prompt": "Create a vertical 3:4 artistic travel postcard. Keep the original photograph intact in the upper 55%. Separate it with a natural irregular torn-paper edge. In the lower half, redraw the photographed subject as a small borderless colored-pencil and silkscreen-style illustration using 2–4 muted colors, generous warm old-paper negative space, and a subtle worn navy circular postmark near the boundary. Do not add postage stamps, coordinates, frames, mockups, curled corners, watermarks or repeated text.",
  "metal-badge-prompt": "Extract the most recognizable subject and transform it into an exquisite three-dimensional metal badge: polished gold outline, engraved micro-details, enamel color fills sampled from the photo, upper-left highlight, lower-right soft shadow, clean premium product presentation, no stickers and no added words."
};

const PREVIEW_IMAGE_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp"];
for (const skillName of Object.keys(FALLBACK_SKILL_PROMPTS)) {
  fs.mkdirSync(path.join(SKILL_PREVIEW_DIR, skillName), { recursive: true });
}

function resolveSkillPreviewImage(skill, kind) {
  if (!Object.prototype.hasOwnProperty.call(FALLBACK_SKILL_PROMPTS, skill)) return null;
  if (kind !== "before" && kind !== "after") return null;
  const directory = path.join(SKILL_PREVIEW_DIR, skill);
  for (const extension of PREVIEW_IMAGE_EXTENSIONS) {
    const file = path.join(directory, `${kind}${extension}`);
    if (fs.existsSync(file) && fs.statSync(file).isFile()) return file;
  }
  return null;
}

function listSkillPreviews(res) {
  const previews = Object.keys(FALLBACK_SKILL_PROMPTS).map((name) => {
    const before = resolveSkillPreviewImage(name, "before");
    const after = resolveSkillPreviewImage(name, "after");
    return {
      name,
      folder: path.join(SKILL_PREVIEW_DIR, name),
      before: before ? `/api/skill-preview/${encodeURIComponent(name)}/before` : null,
      after: after ? `/api/skill-preview/${encodeURIComponent(name)}/after` : null,
      complete: Boolean(before && after)
    };
  });
  json(res, 200, {
    ok: true,
    directory: SKILL_PREVIEW_DIR,
    acceptedNames: ["before.jpg", "before.jpeg", "before.png", "before.webp", "after.jpg", "after.jpeg", "after.png", "after.webp"],
    previews
  });
}

function serveSkillPreview(res, skill, kind) {
  const file = resolveSkillPreviewImage(path.basename(String(skill || "")), kind);
  if (!file) return reply(res, 404, "Preview image not found", "text/plain; charset=utf-8");
  return serveFile(res, file);
}

function getSkillFiles(skill) {
  const safeName = path.basename(String(skill || ""));
  const directory = path.join(SKILL_DIR, safeName);
  return {
    directory,
    skillFile: path.join(directory, "SKILL.md"),
    runtimePromptFile: path.join(directory, "RUNTIME_PROMPT.md")
  };
}

function loadSkillPrompt(skill) {
  if (!Object.prototype.hasOwnProperty.call(FALLBACK_SKILL_PROMPTS, skill)) return null;
  const files = getSkillFiles(skill);
  try {
    const prompt = fs.readFileSync(files.runtimePromptFile, "utf8").trim();
    if (prompt) return { prompt, source: "runtime-file", ...files };
  } catch { /* Fall back to the built-in prompt so the site remains usable. */ }
  return { prompt: FALLBACK_SKILL_PROMPTS[skill], source: "built-in-fallback", ...files };
}

function listSkills(res) {
  const skills = Object.keys(FALLBACK_SKILL_PROMPTS).map((name) => {
    const files = getSkillFiles(name);
    let runtimeBytes = 0;
    try { runtimeBytes = fs.statSync(files.runtimePromptFile).size; } catch { /* not installed */ }
    return {
      name,
      installed: fs.existsSync(files.skillFile) || runtimeBytes > 0,
      originalSkillInstalled: fs.existsSync(files.skillFile),
      runtimePromptInstalled: runtimeBytes > 0,
      runtimePromptBytes: runtimeBytes,
      skillFile: files.skillFile,
      runtimePromptFile: files.runtimePromptFile
    };
  });
  json(res, 200, { ok: true, directory: SKILL_DIR, skills });
}

function readEnvFile(filePath) {
  try {
    return Object.fromEntries(fs.readFileSync(filePath, "utf8")
      .split(/\r?\n/)
      .map((line) => line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/))
      .filter(Boolean)
      .map((match) => [match[1], match[2].replace(/^['"]|['"]$/g, "")]));
  } catch { return {}; }
}

function readAIConfig() {
  const relay = readEnvFile(RELAY_ENV_FILE);
  const legacy = readEnvFile(LEGACY_OPENAI_ENV_FILE);
  const legacyKey = String(process.env.OPENAI_API_KEY || legacy.OPENAI_API_KEY || "").trim();
  const fallbackKey = fs.existsSync(RELAY_ENV_FILE) ? "" : legacyKey;
  const baseUrl = String(process.env.RELAY_BASE_URL || relay.RELAY_BASE_URL || "https://usa0.top/v1")
    .trim().replace(/\/+$/, "");
  return {
    baseUrl,
    textApiKey: String(process.env.TEXT_API_KEY || relay.TEXT_API_KEY || fallbackKey).trim(),
    imageApiKey: String(process.env.IMAGE_API_KEY || relay.IMAGE_API_KEY || fallbackKey).trim(),
    textModel: String(process.env.TEXT_MODEL || relay.TEXT_MODEL || "gpt-5.6-sol").trim(),
    imageModel: String(process.env.IMAGE_MODEL || relay.IMAGE_MODEL || "gpt-image-2.5-sunburst").trim()
  };
}

function cleanConfigValue(value, name, maxLength = 512) {
  const result = String(value ?? "").trim();
  if (result.length > maxLength) throw new Error(`${name} 过长`);
  if (/[\r\n\0]/.test(result)) throw new Error(`${name} 包含非法换行`);
  return result;
}

function saveAIConfig(body) {
  const current = readEnvFile(RELAY_ENV_FILE);
  const baseUrl = cleanConfigValue(body.baseUrl || current.RELAY_BASE_URL || "https://usa0.top/v1", "接口地址", 400).replace(/\/+$/, "");
  let parsedUrl;
  try { parsedUrl = new URL(baseUrl); } catch { throw new Error("接口地址格式不正确"); }
  if (!/^https?:$/.test(parsedUrl.protocol)) throw new Error("接口地址必须使用 http 或 https");
  const textApiKey = cleanConfigValue(body.textApiKey || current.TEXT_API_KEY || "", "文字模型 Key", 1000);
  const imageApiKey = cleanConfigValue(body.imageApiKey || current.IMAGE_API_KEY || "", "图片模型 Key", 1000);
  const textModel = cleanConfigValue(body.textModel || current.TEXT_MODEL || "gpt-5.6-sol", "文字模型", 120);
  const imageModel = cleanConfigValue(body.imageModel || current.IMAGE_MODEL || "gpt-image-2.5-sunburst", "图片模型", 120);
  const contents = [
    `RELAY_BASE_URL=${baseUrl}`,
    `TEXT_API_KEY=${textApiKey}`,
    `IMAGE_API_KEY=${imageApiKey}`,
    `TEXT_MODEL=${textModel}`,
    `IMAGE_MODEL=${imageModel}`,
    ""
  ].join("\n");
  fs.writeFileSync(RELAY_ENV_FILE, contents, "utf8");
  return readAIConfig();
}

function runFile(executable, args, options) {
  return new Promise((resolve, reject) => {
    execFile(executable, args, options, (error, stdout, stderr) => {
      if (error) {
        error.details = String(stderr || stdout || "").slice(-1200);
        reject(error);
      } else resolve({ stdout, stderr });
    });
  });
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp"
};

function reply(res, status, body, contentType = "application/json; charset=utf-8") {
  res.writeHead(status, {
    "Content-Type": contentType,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });
  res.end(body);
}

function json(res, status, value) {
  reply(res, status, JSON.stringify(value), "application/json; charset=utf-8");
}

function safeName(value) {
  return String(value || "photo")
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}._-]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "photo";
}

function editStamp(date = new Date()) {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

function decodeDataUrl(dataUrl) {
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl || "");
  if (!match) throw new Error("图片格式不受支持");
  const extension = match[1] === "image/jpeg" ? "jpg" : match[1].split("/")[1];
  return { extension, buffer: Buffer.from(match[2], "base64") };
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_REQUEST_BYTES) {
        reject(new Error("这张原片超过了本地保存容量，请使用 200MB 以内的照片"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8"))); }
      catch { reject(new Error("请求内容无法读取")); }
    });
    req.on("error", reject);
  });
}

async function handleSave(req, res) {
  try {
    const body = await readJson(req);
    const output = decodeDataUrl(body.output);
    const source = body.source ? decodeDataUrl(body.source) : null;
    const id = `${new Date().toISOString().replace(/[:.]/g, "-")}-${crypto.randomBytes(3).toString("hex")}`;
    const originalName = safeName(body.name).replace(/\.[^.]+$/, "") || "photo";
    const selectionName = safeName(body.selectionName || body.style || "style");
    const editedAt = /^\d{8}-\d{6}$/.test(String(body.editedAt || "")) ? String(body.editedAt) : editStamp();
    const outputName = `${originalName}-${selectionName}-${editedAt}.png`;
    const sourceName = source ? `${originalName}-原图-${editedAt}.${source.extension}` : null;
    fs.writeFileSync(path.join(OUTPUT_DIR, outputName), output.buffer);
    if (source) fs.writeFileSync(path.join(UPLOAD_DIR, sourceName), source.buffer);

    const record = {
      id,
      createdAt: new Date().toISOString(),
      name: safeName(body.name),
      style: safeName(body.style),
      selectionName,
      editedAt,
      date: String(body.date || "").slice(0, 20),
      place: String(body.place || "").slice(0, 80),
      output: outputName,
      source: sourceName,
      dataDirectory: DATA_DIR
    };
    fs.writeFileSync(path.join(PROJECT_DIR, `${id}.json`), JSON.stringify(record, null, 2), "utf8");
    json(res, 201, { ok: true, record, url: `/data/outputs/${encodeURIComponent(outputName)}` });
  } catch (error) {
    json(res, 400, { ok: false, error: error.message || "保存失败" });
  }
}

async function handleSegment(req, res) {
  const id = `segment-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
  let inputPath = null;
  let outputPath = null;
  try {
    const body = await readJson(req);
    const source = decodeDataUrl(body.image);
    inputPath = path.join(CACHE_DIR, `${id}.${source.extension}`);
    outputPath = path.join(CACHE_DIR, `${id}.png`);
    fs.writeFileSync(inputPath, source.buffer);
    const pointX = Number.isFinite(Number(body.pointX)) ? String(Number(body.pointX)) : "-1";
    const pointY = Number.isFinite(Number(body.pointY)) ? String(Number(body.pointY)) : "-1";
    await runFile(PYTHON_PATH, [SEGMENT_SCRIPT, inputPath, outputPath, MODEL_DIR, pointX, pointY], {
      windowsHide: true,
      timeout: 180000,
      maxBuffer: 2 * 1024 * 1024,
      env: { ...process.env, U2NET_HOME: MODEL_DIR }
    });
    const output = fs.readFileSync(outputPath);
    json(res, 200, { ok: true, image: `data:image/png;base64,${output.toString("base64")}` });
  } catch (error) {
    console.error("Subject segmentation failed:", error.details || error.message);
    json(res, 500, { ok: false, error: "本地主体识别失败，请重试或继续使用整图效果" });
  } finally {
    for (const filePath of [inputPath, outputPath]) {
      if (filePath) {
        try { fs.unlinkSync(filePath); } catch {}
      }
    }
  }
}

function apiErrorMessage(status, responseBody, stage = "AI") {
  if (status === 401) return `${stage} API 密钥无效，请检查是否复制完整`;
  if (status === 429) {
    const code = String(responseBody?.error?.code || responseBody?.error?.type || "").toLowerCase();
    if (/quota|billing|credit/.test(code)) return "中转站账户余额不足，请充值后再试";
    return `${stage}请求频率受限，请稍等一分钟后重试`;
  }
  if (status === 403) return `${stage} Key 所在分组没有使用该模型的权限`;
  const message = responseBody?.error?.message;
  return typeof message === "string" ? message.slice(0, 300) : `${stage}调用失败，请稍后重试`;
}

async function callRelay(apiKey, url, payload) {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Authorization": `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(600000)
    });
    const body = await response.json().catch(() => ({}));
    return { status: response.status, body };
  } catch (networkError) {
    const id = `openai-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    const requestPath = path.join(CACHE_DIR, `${id}-request.json`);
    const responsePath = path.join(CACHE_DIR, `${id}-response.json`);
    const statusPath = path.join(CACHE_DIR, `${id}-status.txt`);
    try {
      fs.writeFileSync(requestPath, JSON.stringify(payload), "utf8");
      await runFile("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", OPENAI_REQUEST_SCRIPT, requestPath, responsePath, statusPath, url], {
        windowsHide: true,
        timeout: 620000,
        maxBuffer: 1024 * 1024,
        env: { ...process.env, RELAY_API_KEY: apiKey }
      });
      const status = Number(fs.readFileSync(statusPath, "utf8").trim()) || 500;
      const raw = fs.readFileSync(responsePath, "utf8");
      let body;
      try { body = JSON.parse(raw); } catch { body = { error: { message: raw.slice(0, 300) } }; }
      return { status, body };
    } finally {
      for (const filePath of [requestPath, responsePath, statusPath]) {
        try { fs.unlinkSync(filePath); } catch {}
      }
    }
  }
}

async function callRelayImageEdit(apiKey, url, model, prompt, imageDataUrl, size) {
  const source = decodeDataUrl(imageDataUrl);
  const contentType = source.extension === "jpg" ? "image/jpeg" : `image/${source.extension}`;
  const form = new FormData();
  form.append("model", model);
  form.append("prompt", prompt);
  form.append("image", new Blob([source.buffer], { type: contentType }), `reference.${source.extension}`);
  form.append("size", size);
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
    signal: AbortSignal.timeout(600000)
  });
  const body = await response.json().catch(() => ({}));
  return { status: response.status, body };
}

function messageText(body) {
  const content = body?.choices?.[0]?.message?.content;
  if (typeof content === "string") return content.trim();
  if (Array.isArray(content)) return content.map((part) => part?.text || part?.content || "").join("\n").trim();
  if (typeof body?.output_text === "string") return body.output_text.trim();
  return "";
}

function findImageReference(value, depth = 0) {
  if (depth > 8 || value == null) return "";
  if (typeof value === "string") {
    const data = value.match(/data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+/i);
    if (data) return data[0];
    const markdown = value.match(/!\[[^\]]*\]\((https?:\/\/[^)\s]+)\)/i);
    if (markdown) return markdown[1];
    if (/^https?:\/\/\S+$/i.test(value.trim())) return value.trim();
    return "";
  }
  if (Array.isArray(value)) {
    for (const item of value) { const found = findImageReference(item, depth + 1); if (found) return found; }
    return "";
  }
  if (typeof value === "object") {
    for (const key of ["b64_json", "result", "url", "image_url", "images", "data", "content", "message", "output", "choices"]) {
      if (!(key in value)) continue;
      if (key === "b64_json" && typeof value[key] === "string") return `data:image/png;base64,${value[key]}`;
      if (key === "result" && typeof value[key] === "string" && /^[A-Za-z0-9+/=]+$/.test(value[key])) return `data:image/png;base64,${value[key]}`;
      const found = findImageReference(value[key], depth + 1);
      if (found) return found;
    }
  }
  return "";
}

async function localizeImage(reference) {
  if (reference.startsWith("data:image/")) return reference;
  const response = await fetch(reference, { signal: AbortSignal.timeout(120000) });
  if (!response.ok) throw new Error("中转站返回了图片地址，但本地下载失败");
  const type = String(response.headers.get("content-type") || "image/png").split(";")[0];
  if (!/^image\/(png|jpeg|webp)$/.test(type)) throw new Error("中转站返回的不是可识别图片");
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > 80 * 1024 * 1024) throw new Error("中转站返回的图片文件异常过大");
  return `data:${type};base64,${bytes.toString("base64")}`;
}

async function runAIGenerationJob(job, config, prompt, image, size) {
  try {
    updateAIJob(job, "generating", `正在请求 ${config.imageModel} 生成图片`, { logDetails: { model: config.imageModel, size } });
    const imageCall = await callRelayImageEdit(
      config.imageApiKey,
      `${config.baseUrl}/images/edits`,
      config.imageModel,
      prompt,
      image,
      size
    );
    if (imageCall.status < 200 || imageCall.status >= 300) {
      const error = apiErrorMessage(imageCall.status, imageCall.body, "生图模型");
      updateAIJob(job, "failed", error, { error, logDetails: { upstreamStatus: imageCall.status } });
      return;
    }
    updateAIJob(job, "processing", "图片已生成，正在解析结果");
    const reference = findImageReference(imageCall.body);
    if (!reference) {
      const error = "生图模型已响应，但没有返回可读取的图片";
      updateAIJob(job, "failed", error, { error });
      return;
    }
    const generatedImage = await localizeImage(reference);
    updateAIJob(job, "completed", "图片生成成功，已发送到网页预览", {
      image: generatedImage,
      imageModel: config.imageModel,
      completedAt: new Date().toISOString(),
      logDetails: { imageBytes: Math.round(generatedImage.length * 0.75) }
    });
  } catch (error) {
    const timeout = error.name === "TimeoutError" || error.name === "AbortError" || /timed out/i.test(error.message);
    const message = timeout ? "生成时间超过 10 分钟" : (error.message || "无法连接中转站");
    updateAIJob(job, "failed", message, { error: message });
  }
}

async function handleAIGenerate(req, res) {
  try {
    const config = readAIConfig();
    if (!config.imageApiKey) return json(res, 503, { ok: false, error: "请先配置生图 Key" });
    const body = await readJson(req);
    const loadedSkill = loadSkillPrompt(body.skill);
    if (!loadedSkill) return json(res, 400, { ok: false, error: "这个 Skill 尚未配置 AI 提示词" });
    const source = decodeDataUrl(body.image);
    const size = body.format === "square" ? "1024x1024" : body.format === "original" ? "1536x1024" : "1024x1536";
    const metadata = [body.place && `Place reference: ${String(body.place).slice(0, 60)}`, body.date && `Date reference: ${String(body.date).slice(0, 20)}`].filter(Boolean).join(". ");
    const prompt = [
      "Use the supplied photograph as the primary visual reference. Follow the selected specification exactly: preserve the photo faithfully where requested, and retain recognizable identity and scene relationships when reinterpretation is requested. Create exactly one polished final image, not a before-and-after comparison and not an interface mockup.",
      loadedSkill.prompt,
      metadata,
      "Render only the short text explicitly required by the selected specification. Do not invent logos, false quotations, false attributions, watermarks, or extra garbled text."
    ].filter(Boolean).join("\n\n");
    const id = `ai-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    const job = {
      id,
      status: "prompt_ready",
      message: "提示词加载成功，准备生成图片",
      skill: body.skill,
      promptSource: loadedSkill.source,
      promptFile: loadedSkill.runtimePromptFile,
      startedAt: Date.now(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    aiJobs.set(id, job);
    cleanupAIJobs();
    logAIJob(job, "prompt_ready", job.message, { skill: body.skill, promptSource: loadedSkill.source, promptFile: loadedSkill.runtimePromptFile, inputBytes: source.buffer.length, size });
    json(res, 202, { ok: true, jobId: id, status: job.status, message: job.message, logFile: AI_LOG_FILE });
    setImmediate(() => runAIGenerationJob(job, config, prompt, body.image, size));
  } catch (error) {
    json(res, 400, { ok: false, error: error.message || "无法创建生成任务" });
  }
}

function getAIGenerationJob(res, id) {
  const job = aiJobs.get(id);
  if (!job) return json(res, 404, { ok: false, error: "找不到这个生成任务，服务可能已重启" });
  const response = {
    ok: true,
    jobId: job.id,
    status: job.status,
    message: job.message,
    error: job.error || null,
    imageModel: job.imageModel || null,
    promptSource: job.promptSource || null,
    promptFile: job.promptFile || null,
    elapsedMs: Date.now() - job.startedAt,
    logFile: AI_LOG_FILE
  };
  if (job.status === "completed") response.image = job.image;
  json(res, 200, response);
}

function listHistory(res) {
  const records = fs.readdirSync(PROJECT_DIR)
    .filter((name) => name.endsWith(".json"))
    .map((name) => {
      try { return JSON.parse(fs.readFileSync(path.join(PROJECT_DIR, name), "utf8")); }
      catch { return null; }
    })
    .filter(Boolean)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    .slice(0, 12)
    .map((item) => ({ ...item, url: `/data/outputs/${encodeURIComponent(item.output)}` }));
  json(res, 200, { ok: true, records, dataDirectory: DATA_DIR });
}

function serveFile(res, filePath) {
  fs.readFile(filePath, (error, data) => {
    if (error) return reply(res, 404, "Not found", "text/plain; charset=utf-8");
    reply(res, 200, data, MIME[path.extname(filePath).toLowerCase()] || "application/octet-stream");
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || HOST}`);
  if (req.method === "GET" && url.pathname === "/api/health") {
    return json(res, 200, { ok: true, local: true, dataDirectory: DATA_DIR });
  }
  if (req.method === "GET" && url.pathname === "/api/config") {
    const config = readAIConfig();
    return json(res, 200, { ok: true, apiConfigured: Boolean(config.imageApiKey), textApiConfigured: Boolean(config.textApiKey), imageApiConfigured: Boolean(config.imageApiKey), baseUrl: config.baseUrl, model: config.textModel, reasoning: "disabled-for-presets", imageModel: config.imageModel, configFile: RELAY_ENV_FILE, dataDirectory: DATA_DIR });
  }
  if (req.method === "POST" && url.pathname === "/api/config") {
    try {
      const config = saveAIConfig(await readJson(req));
      return json(res, 200, { ok: true, apiConfigured: Boolean(config.imageApiKey), textApiConfigured: Boolean(config.textApiKey), imageApiConfigured: Boolean(config.imageApiKey), baseUrl: config.baseUrl, model: config.textModel, imageModel: config.imageModel, configFile: RELAY_ENV_FILE, dataDirectory: DATA_DIR });
    } catch (error) {
      return json(res, 400, { ok: false, error: error.message || "API 配置保存失败" });
    }
  }
  if (req.method === "GET" && url.pathname === "/api/skills") return listSkills(res);
  if (req.method === "GET" && url.pathname === "/api/skill-previews") return listSkillPreviews(res);
  if (req.method === "GET" && url.pathname.startsWith("/api/skill-preview/")) {
    const parts = url.pathname.slice("/api/skill-preview/".length).split("/").map(decodeURIComponent);
    if (parts.length === 2) return serveSkillPreview(res, parts[0], parts[1]);
    return reply(res, 404, "Preview image not found", "text/plain; charset=utf-8");
  }
  if (req.method === "GET" && url.pathname === "/api/history") return listHistory(res);
  if (req.method === "POST" && url.pathname === "/api/save") return handleSave(req, res);
  if (req.method === "POST" && url.pathname === "/api/segment") return handleSegment(req, res);
  if (req.method === "POST" && url.pathname === "/api/ai-generate") return handleAIGenerate(req, res);
  if (req.method === "GET" && url.pathname.startsWith("/api/ai-generate/")) {
    return getAIGenerationJob(res, decodeURIComponent(url.pathname.slice("/api/ai-generate/".length)));
  }

  if (req.method === "GET" && url.pathname.startsWith("/data/outputs/")) {
    const name = path.basename(decodeURIComponent(url.pathname.slice("/data/outputs/".length)));
    return serveFile(res, path.join(OUTPUT_DIR, name));
  }

  if (req.method !== "GET") return reply(res, 405, "Method not allowed", "text/plain; charset=utf-8");
  const relative = url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname.slice(1));
  const requested = path.resolve(PUBLIC_DIR, relative);
  if (!requested.startsWith(path.resolve(PUBLIC_DIR))) return reply(res, 403, "Forbidden", "text/plain; charset=utf-8");
  serveFile(res, requested);
});

server.listen(PORT, HOST, () => {
  console.log(`Photo Style Studio is running at http://${HOST}:${PORT}`);
  console.log(`Data directory: ${DATA_DIR}`);
  logAIJob({ id: "system", startedAt: Date.now() }, "server_started", "Photo Style Studio server is ready", { port: PORT });
});
