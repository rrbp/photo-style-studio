const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { execFile } = require("child_process");
const { initializeNetwork, networkErrorDetails, networkErrorMessage, fetchGeneratedImage } = require("./network");
const NETWORK_STATUS = initializeNetwork();
const { resolveCanvas, loadPlanningRules, buildPlanningPayload, buildDirectImagePrompt, validatePlan, buildReviewPayload, validateReview } = require("./planner");

const { resolveImageProfiles, publicImageProfiles, PROVIDERS } = require("./ai-config");
const { imageDimensions } = require("./image-dimensions");

const PORT = Number(process.env.PORT || 4173);
const AI_WORKFLOW = "optional-photo-plan-generate-review";
const HOST = "127.0.0.1";
const PUBLIC_DIR = path.join(__dirname, "public");
const RESOURCE_DIR = path.join(__dirname, "resources");
const DATA_DIR = path.resolve(process.env.PHOTO_STYLE_DATA_DIR || path.join(__dirname, "..", "PhotoStyleStudioData"));
const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
const OUTPUT_DIR = path.join(DATA_DIR, "outputs");
const PROJECT_DIR = path.join(DATA_DIR, "projects");
const PLAN_DIR = path.join(DATA_DIR, "plans");
const CACHE_DIR = path.join(DATA_DIR, "cache");
const MODEL_DIR = path.join(DATA_DIR, "models");
const CONFIG_DIR = path.join(DATA_DIR, "config");
const LOG_DIR = path.join(DATA_DIR, "logs");
const SKILL_DIR = path.join(DATA_DIR, "skills");
const SKILL_PREVIEW_DIR = path.join(DATA_DIR, "skill-previews");
const AI_LOG_FILE = path.join(LOG_DIR, "ai-generation.log");
const RELAY_ENV_FILE = path.join(CONFIG_DIR, "relay.env");
const IMAGE_PROVIDER_FILES = { original: path.join(CONFIG_DIR, "image-original.env"), moyuu: path.join(CONFIG_DIR, "image-moyuu.env") };
const LEGACY_OPENAI_ENV_FILE = path.join(CONFIG_DIR, "openai.env");
const PYTHON_PATH = process.env.PHOTO_STYLE_PYTHON || path.join(__dirname, ".venv", "Scripts", "python.exe");
const SEGMENT_SCRIPT = path.join(__dirname, "segment.py");
const OPENAI_REQUEST_SCRIPT = path.join(__dirname, "openai-request.ps1");
const MAX_REQUEST_BYTES = 320 * 1024 * 1024;

for (const dir of [UPLOAD_DIR, OUTPUT_DIR, PROJECT_DIR, PLAN_DIR, CACHE_DIR, MODEL_DIR, CONFIG_DIR, LOG_DIR, SKILL_DIR, SKILL_PREVIEW_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

function copyMissingResourceFiles(sourceDirectory, targetDirectory) {
  fs.mkdirSync(targetDirectory, { recursive: true });
  for (const entry of fs.readdirSync(sourceDirectory, { withFileTypes: true })) {
    const source = path.join(sourceDirectory, entry.name);
    const target = path.join(targetDirectory, entry.name);
    if (entry.isDirectory()) copyMissingResourceFiles(source, target);
    else if (entry.isFile() && !fs.existsSync(target)) fs.copyFileSync(source, target);
  }
}

function seedPortableResources() {
  const sourceSkills = path.join(RESOURCE_DIR, "skills");
  if (fs.existsSync(sourceSkills)) {
    for (const entry of fs.readdirSync(sourceSkills, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      copyMissingResourceFiles(path.join(sourceSkills, entry.name), path.join(SKILL_DIR, entry.name));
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
  "make-photo-stamp-archive": "Create a flat archival direct splice: faithful photograph on the left at 55%, clean warm-white paper on the right at 45%, one straight seam. Leave 70% of the paper blank. Place one compact subject-specific hand-pressed ink seal with a short typewriter caption in a balancing corner, occupying about 30% of the paper. Preserve original hue relationships with a dominant spot color and muted supporting inks. Show dry ink, worn halftone and slight registration error, never raised embossing or a pasted miniature photo. Use a complete four-sided ink border for square seals. No torn main seam, gradients, book mockup, heavy aging, stickers or invented content.",
  "mono-color": "Create a high-end one- or two-ink editorial print with strong typography-free hierarchy, halftone dots, light misregistration, paper grain, bold negative space and a restrained screen-print palette.",
  "postcard-prompt": "Create a vertical 3:4 artistic travel postcard. Keep the original photograph and meaningful scenery intact in the upper 55%, separated by a natural irregular torn-paper edge. Reinterpret the recognizable scene below as an airy borderless colored-pencil and silkscreen illustration, retaining the main subject, significant surroundings, important objects, relative scale and foreground/background relationships. Simplify texture, not meaningful scenery; do not reduce the scene to a tiny isolated cutout or erase context to maximize blank space. Use 2–4 muted source colors on warm old paper. Add exactly one small worn circular postmark near the right side of the photo-paper boundary, avoiding important content and using ink coordinated with the photograph's dominant color mood, not fixed navy. Put only the supplied photo date inside the postmark, preserving its year/month/day; do not repeat it at the bottom or invent a date when missing. A supplied place may appear once as a quiet bottom label. Do not force a subject-name label, add absent scenery, invented postal wording, postage stamps, extra seals, coordinates, frames, mockups, curled corners, watermarks or repeated text.",
  "pencil-memory-postcard": "# Website runtime prompt: 彩铅记忆\n\nCreate exactly one finished flat artwork, with refined photography above and an enlarged handmade visual poem below, like an independent art publication, never an advertisement or generic poster.\n\n## Adaptive composition and source geometry\n- Use the explicitly requested output canvas; 3:4 is no longer mandatory. Start near an equal-height photo/paper split, but adjust seam position, panel heights or white margins to preserve the source geometry. Natural proportions take priority over exact 50/50 or illustration area targets.\n- Preserve the complete source photograph with UNIFORM scaling: identical horizontal and vertical scale factors. Retain its original aspect ratio, wide field of view, horizon span, relative distances, subject identity, faces, body proportions, poses, clothing, meaningful objects, viewpoint, natural texture, light and atmosphere.\n- Allow only restrained photographic grading; do not redraw the photograph. Never horizontally squeeze, vertically flatten, widen, tightly recrop, reconstruct or invent extended sky/scenery to fill a preset panel. Adapt the layout or add clean white margins instead.\n- Unify the color mood and narrative across photo and illustration without tinting the paper. No required torn seam, postmark, postage stamp or graphic label.\n\n## Lower panel: enlarged illustration, not distorted scenery\n- Reinterpret the recognizable core scene: retain key subjects, outlines, actions, important objects and subject-object-environment relationships.\n- Simplify surface detail, NOT spatial proportions. Preserve the source-derived scene's height-to-width ratio and relative scales: a broad aurora, skyline or mountain range remains naturally wide with its original vertical rise and horizon relationships. Do not compress an aurora into a low dome, squeeze a panorama into an upright icon or rearrange scenery to fit a box.\n- Keep the coherent illustrated scene centered, enlarged and readable, with breathing room. A 30–40% bounding footprint of LOWER PANEL AREA is a loose starting point, not a mandatory box. For wide scenery, a span around 70–85% of paper width is reasonable; determine height from the source scene's natural aspect ratio, never from a separate height percentage.\n- Scale the motif uniformly in both axes. Adapt the seam or margins if needed; never flatten, stretch or crop it to satisfy an area target. Do not use scattered decorations to inflate the footprint. These rules override the original tiny-subject, fixed 3:4 and strict equal-halves brief.\n- Use delicate slightly irregular hand-drawn lines with a FEW crisp-edged flat acrylic shapes, dry brush marks, organic edges and restrained handmade imperfections, not a second photorealistic scene.\n\n## White paper and restrained color\n- Paper must read clean WHITE: neutral-white or only very slightly warm white near #FAFAF7 or #FFFFFF. Retain fine low-contrast fibers and subtle grain, not a yellow, beige, ivory, sepia or visibly aged substrate.\n- Keep source colors localized to the illustration; never wash the entire paper with scene colors. Extract no more than four main illustration colors, coordinated with the photograph, using controlled flat shapes and dry strokes.\n- Preserve photographic tonal detail; do not posterize the photograph into four colors.\n- Despite the name “彩铅记忆”, colored-pencil and crayon textures are excluded. Combine linework with restrained flat acrylic shapes, not pure line art.\n\n## Optional quiet typography\n- Add very little small, accurate text only when useful: a verified place/year/number, descriptive subject name or short title. Naturally integrate it in the white space.\n- Supplied date/place are optional, never automatic labels. Omit uncertain wording. No meaningless characters, false facts, brand marks, signatures, watermarks or forced captions.\n\n## Avoid\nColored pencils, crayons, bleeding watercolor, pure line art, complex realistic illustration, heavy oil paint, smooth digital painting, 3D, commercial cartoons, mascots, e-commerce styling, elaborate decoration, crowded layouts, excessive text, mockups and glossy effects.\n\nReturn one quiet poetic artwork, maintaining the source's natural geometry in both photographic and illustrated regions.\n",
  "pencil-memory-postcard-2": "# Website runtime prompt: 彩铅记忆\n\nCreate exactly one finished, flat, portrait 3:4 artwork with the quiet, poetic, refined, natural and relaxed quality of an independent art publication or photography-book cover, never a commercial advertisement or generic poster.\n\n## Composition\n- Strictly use a portrait 3:4 canvas. The upper photographic section and lower illustrated paper section each occupy exactly 50% of the total height, meeting at the horizontal midpoint.\n- Unify the color mood and narrative across the two halves, while maintaining a clear contrast between real photography above and a tiny restrained handmade visual poem below.\n- Do not import a torn-paper seam, postmark, postage stamp or extra graphic label from another postcard style; this composition does not require them.\n\n## Upper half: faithful photography\n- Preserve the actual source subject and identity, faces, body proportions, pose, expression, clothing, meaningful objects, original composition, spatial relationships, viewpoint, real textures, natural light, atmosphere and color mood.\n- Permit only slight, restrained photographic color grading. Do not redraw the photographed subject or make this panel look illustrated.\n- Fit the important photographic content without stretching, distortion, replacing or changing the subject, or cutting off important content. Only when necessary for the upper panel's aspect ratio, seamlessly extend the peripheral environment realistically and coherently; never invent or extend the principal subject.\n\n## Lower half: one very small subject surrounded by blank paper\n- Identify the source's most recognizable elements and reinterpret them as one compact, centered narrative motif: preserve the core subject and outline, key pose/action, important objects and principal subject-object-environment relationships.\n- Simplify everything except the information required to immediately recognize the source scene. Suggest the environment with only a few lines or color shapes, not a second detailed full-scene image.\n- The compact illustrated motif occupies approximately 10–20% of the LOWER PANEL AREA, not of the entire canvas. Choose definite width/height proportions and a centered position during planning, preserving broad empty margins on every side.\n- Use rough warm ivory or natural-white paper, visible fibers and grain, delicate slightly irregular hand-drawn lines, and a FEW crisp-edged flat acrylic color shapes. Show dry brush marks, organic slightly irregular edges and restrained convincing handmade imperfections.\n- Do not confuse the display name “彩铅记忆” with a colored-pencil style: colored-pencil and crayon textures are explicitly excluded. Linework must be combined with restrained flat acrylic shapes, not pure line art.\n\n## Color\n- Extract the source's principal colors and compress the ILLUSTRATION palette to no more than four main colors. Keep colors coordinated, distinctive and restrained; use bold but controlled flat shapes with paper grain and dry handmade strokes.\n- Harmonize these illustration colors with the real photograph. Preserve photographic tonal detail and do not posterize the upper photograph into four colors.\n\n## Optional typography\n- Include very little small, quiet text only when the image genuinely benefits from it: a verified place/year/number, a recognizable object's descriptive name, or a concise title. Naturally integrate any text into the negative space.\n- Use supplied date/place only if compositionally appropriate; do not automatically add labels. If the exact wording or factual identification cannot be confirmed, omit it.\n- Never generate meaningless characters, unverified or false text, brand marks, signatures or watermarks. No forced title, caption or postmark.\n\n## Avoid\nColored pencils, crayons, bleeding watercolor washes, pure line art, complex realistic illustration, heavy oil paint, excessively smooth digital painting, 3D rendering, commercial cartoons, cute mascots, e-commerce styling, elaborate decoration, crowded composition, excessive text, mockup scenes and glossy effects.\n\nReturn one finished artwork: real refined photography above, and a small restrained source-derived handmade visual poem below.\n",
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
  } catch { /* Try the portable source before the last-resort built-in prompt. */ }
  const bundledPromptFile = path.join(RESOURCE_DIR, "skills", skill, "RUNTIME_PROMPT.md");
  try {
    const prompt = fs.readFileSync(bundledPromptFile, "utf8").trim();
    if (prompt) return { prompt, source: "bundled-file", ...files, runtimePromptFile: bundledPromptFile };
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
  const baseUrl = String(process.env.TEXT_BASE_URL || relay.TEXT_BASE_URL || process.env.RELAY_BASE_URL || relay.RELAY_BASE_URL || "https://usa0.top/v1").trim().replace(/\/+$/, "");
  const providerState = resolveImageProfiles(relay, readEnvFile(IMAGE_PROVIDER_FILES.original), readEnvFile(IMAGE_PROVIDER_FILES.moyuu), process.env);
  const active = providerState.profiles[providerState.activeId];
  return {
    baseUrl,
    textApiKey: String(process.env.TEXT_API_KEY || relay.TEXT_API_KEY || fallbackKey).trim(),
    textModel: String(process.env.TEXT_MODEL || relay.TEXT_MODEL || "gpt-5.6-sol").trim(),
    textReasoning: ["low","medium","high"].includes(process.env.TEXT_REASONING || relay.TEXT_REASONING) ? (process.env.TEXT_REASONING || relay.TEXT_REASONING) : "medium",
    imageApiKey: String(active.apiKey || (active.id === "original" ? fallbackKey : "")).trim(),
    imageBaseUrl: active.baseUrl.trim().replace(/\/+$/, ""),
    imageModel: active.model.trim(), imageQuality: active.quality,
    imageProvider: active.id, imageProfiles: providerState.profiles
  };
}

function publicAIConfig(config) {
  return { ok: true, apiConfigured: Boolean(config.imageApiKey), textApiConfigured: Boolean(config.textApiKey), imageApiConfigured: Boolean(config.imageApiKey),
    baseUrl: config.baseUrl, model: config.textModel, reasoning: config.textReasoning, textReasoning: config.textReasoning, workflow: AI_WORKFLOW,
    imageProvider: config.imageProvider, imageBaseUrl: config.imageBaseUrl, imageModel: config.imageModel, imageQuality: config.imageQuality,
    imageProfiles: publicImageProfiles(config.imageProfiles), configFile: RELAY_ENV_FILE, imageConfigFile: IMAGE_PROVIDER_FILES[config.imageProvider], dataDirectory: DATA_DIR };
}

async function checkImageAPI(res) {
  const config = readAIConfig();
  try {
    const response = await fetch(config.imageBaseUrl + "/models", { headers: { Authorization: "Bearer " + config.imageApiKey }, signal: AbortSignal.timeout(20000) });
    const body = await response.json().catch(() => null);
    if (!response.ok) return json(res, 200, { ok: false, status: response.status, message: apiErrorMessage(response.status, {}, "图片") });
    if (!Array.isArray(body?.data)) return json(res, 200, { ok: false, message: "接口未返回标准模型列表，请确认接口地址（不是密钥管理网页地址）" });
    const available = body.data.some(model => model.id === config.imageModel);
    return json(res, 200, { ok: available, model: config.imageModel, provider: config.imageProvider,
      message: available ? "密钥认证通过，列表包含所选图片模型；尚未生成图片、不能证明完整生图链路可用" : "密钥认证通过，但可用列表没有所选图片模型，请确认生图分组与模型权限" });
  } catch (error) { return json(res, 200, { ok: false, message: "图片接口连通检查失败，请检查网络、系统代理和接口地址" }); }
}

function selectedImageQuality(config) {
  const quality = config.imageQuality === "model" ? imageQualityForModel(config.imageModel) : config.imageQuality;
  if (["max", "xhigh"].includes(quality) && !/^gpt-image-2\.5-(sunburst|flare)/.test(config.imageModel)) throw new Error("此图片模型不支持 xhigh / max，请选择 high、medium、low 或 auto");
  return quality;
}

function imageQualityForModel(model) {
  if (/^gpt-image-2\.5-(?:sunburst|flare)(?:-\d{4}-\d{2}-\d{2})?$/.test(model)) return "max";
  if (/^gpt-image-(?:1(?:\.5|-mini)?|2(?:-high|-\d{4}-\d{2}-\d{2})?)$/.test(model)) return "high";
  return "auto";
}

function cleanConfigValue(value, name, maxLength = 512) {
  const result = String(value ?? "").trim();
  if (result.length > maxLength) throw new Error(`${name} 过长`);
  if (/[\r\n\0]/.test(result)) throw new Error(`${name} 包含非法换行`);
  return result;
}

function configBaseUrl(value, name) {
  const url = cleanConfigValue(value, name, 400).replace(/\/+$/, "");
  let parsed; try { parsed = new URL(url); } catch { throw new Error(name + "格式不正确"); }
  if (!/^https?:$/.test(parsed.protocol) || parsed.username || parsed.password || parsed.search || parsed.hash) throw new Error(name + "必须是无用户名、密码、查询参数的 http/https 基地址");
  return url;
}

function writeEnvConfig(file, values) {
  const contents = Object.entries(values).map(([key, value]) => key + "=" + cleanConfigValue(value, key, 1000)).join("\n") + "\n";
  fs.writeFileSync(file, contents, "utf8");
}

function saveAIConfig(body) {
  const current = readEnvFile(RELAY_ENV_FILE);
  const config = readAIConfig();
  const provider = body.imageProvider || config.imageProvider;
  if (!Object.hasOwn(PROVIDERS, provider)) throw new Error("请选择有效的图片 API 配置");
  const active = config.imageProfiles[provider];
  const baseUrl = configBaseUrl(body.baseUrl || config.baseUrl, "文字接口地址");
  const imageBaseUrl = configBaseUrl(body.imageBaseUrl || active.baseUrl, "图片接口地址");
  if (imageBaseUrl !== active.baseUrl && !body.imageApiKey) throw new Error("修改图片接口地址时需重新填写对应站点的 Key，避免把旧 Key 发到新站");
  const imageApiKey = cleanConfigValue(body.imageApiKey || active.apiKey || "", "图片 Key", 1000);
  const imageModel = cleanConfigValue(body.imageModel || active.model, "图片模型", 120);
  const imageQuality = cleanConfigValue(body.imageQuality || active.quality, "图片质量", 12);
  if (!["model","auto","low","medium","high","xhigh","max"].includes(imageQuality)) throw new Error("图片质量选项不正确");
  selectedImageQuality({ imageQuality, imageModel });
  const textApiKey = cleanConfigValue(body.textApiKey || current.TEXT_API_KEY || "", "文字 Key", 1000);
  const textModel = cleanConfigValue(body.textModel || config.textModel, "文字模型", 120);
  const textReasoning = cleanConfigValue(body.textReasoning || config.textReasoning, "思考档位", 12);
  if (!["low","medium","high"].includes(textReasoning)) throw new Error("策划思考档位必须是 low、medium 或 high");
  // Snapshot the original image settings before selecting or editing another provider.
  if (!fs.existsSync(IMAGE_PROVIDER_FILES.original)) {
    const old = config.imageProfiles.original;
    writeEnvConfig(IMAGE_PROVIDER_FILES.original, { IMAGE_BASE_URL: old.baseUrl, IMAGE_API_KEY: old.apiKey, IMAGE_MODEL: old.model, IMAGE_QUALITY: old.quality });
  }
  writeEnvConfig(IMAGE_PROVIDER_FILES[provider], { IMAGE_BASE_URL: imageBaseUrl, IMAGE_API_KEY: imageApiKey, IMAGE_MODEL: imageModel, IMAGE_QUALITY: imageQuality });
  writeEnvConfig(RELAY_ENV_FILE, { ...current, RELAY_BASE_URL: current.RELAY_BASE_URL || config.baseUrl, TEXT_BASE_URL: baseUrl,
    TEXT_API_KEY: textApiKey, TEXT_MODEL: textModel, TEXT_REASONING: textReasoning, IMAGE_PROVIDER: provider });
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
      aiJobId: /^ai-\d+-[a-f0-9]+$/.test(String(body.aiJobId || "")) ? body.aiJobId : null,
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
  if (status === 524) return `${stage}接口在中转站等待超时（HTTP 524），当前请求未拿到结果，请稍后重试`;
  if (status === 502 || status === 503 || status === 504) return `中转站${stage}通道暂时不可用（HTTP ${status}），请稍后重试或切换可用模型；这通常不是 Key 配置问题`;
  const message = responseBody?.error?.message;
  return typeof message === "string" ? message.slice(0, 300) : `${stage}调用失败，请稍后重试`;
}

async function callRelay(apiKey, url, payload, timeoutMs = 180000) {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Authorization": `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs)
    });
    const body = await response.json().catch(() => ({ error: { message: `文字接口返回了无法解析的响应（HTTP ${response.status}）` } }));
    return { status: response.status, body };
}

async function callRelayImageEdit(apiKey, url, model, prompt, imageDataUrl, size, quality = imageQualityForModel(model)) {
  const source = decodeDataUrl(imageDataUrl);
  const contentType = source.extension === "jpg" ? "image/jpeg" : `image/${source.extension}`;
  const form = new FormData();
  form.append("model", model);
  form.append("prompt", prompt);
  form.append("image", new Blob([source.buffer], { type: contentType }), `reference.${source.extension}`);
  form.append("size", size);
  form.append("quality", quality);
  form.append("n", "1");
  form.append("output_format", "png");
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
  if (Array.isArray(body?.output)) return body.output.filter((item) => item?.type === "message")
    .flatMap((item) => item.content || []).filter((part) => part.type === "output_text")
    .map((part) => part.text || "").join("\n").trim();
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

async function localizeImage(reference, job) {
  if (reference.startsWith("data:image/")) return reference;
  return fetchGeneratedImage(reference, (attempt, details) => {
    updateAIJob(job, "processing", `图片下载连接失败，正在重试下载（${attempt}/2）`, {
      logDetails: { phase: "image_download", downloadHost: new URL(reference).hostname, ...details }
    });
  });
}

function savePlanningRecord(job) {
  try {
    fs.writeFileSync(path.join(PLAN_DIR, `${job.id}.json`), JSON.stringify({
      jobId: job.id, skill: job.skill, createdAt: job.createdAt, status: job.status, message: job.message, error: job.error || null,
      textModel: job.textModel, reasoning: job.textReasoning, canvas: job.canvas,
      planningEnabled: job.planningEnabled, reviewEnabled: job.reviewEnabled, reviewModel: job.reviewModel || null,
      promptSource: job.promptSource, promptFile: job.promptFile, ruleFiles: job.ruleFiles,
      plan: job.plan, review: job.review || null, imageModel: job.imageModel || null, imageQuality: job.imageQuality || null, imageProvider: job.imageProvider, actualSize: job.actualSize || null, resolutionWarning: job.resolutionWarning || null
    }, null, 2), "utf8");
    job.planFile = path.join(PLAN_DIR, `${job.id}.json`);
  } catch (error) {
    logAIJob(job, "record_warning", "创作方案记录写入失败，流程继续", { filesystemCode: error.code });
  }
}

async function runAIGenerationJob(job, config, loadedSkill, image, canvas, metadata, planningImage = image) {
  try {
    if (job.planningEnabled) {
      updateAIJob(job, "planning", `正在用 ${config.textModel} 分析照片并策划创作方案（${config.textReasoning}）`, { textModel: config.textModel, textReasoning: config.textReasoning, logDetails: { model: config.textModel, reasoning: config.textReasoning, phase: "photo_analysis_and_planning" } });
      const rules = loadPlanningRules(loadedSkill, RESOURCE_DIR);
      job.ruleFiles = rules.files;
      const planningCall = await callRelay(config.textApiKey, `${config.baseUrl}/responses`, buildPlanningPayload(config, job.skill, rules, planningImage, canvas, metadata));
      if (planningCall.status < 200 || planningCall.status >= 300) {
        const message = `照片分析与方案策划失败：${apiErrorMessage(planningCall.status, planningCall.body, "文字模型")}`;
        updateAIJob(job, "failed", message, { error: message, logDetails: { phase: "planning", upstreamStatus: planningCall.status } });
        return;
      }
      job.plan = validatePlan(messageText(planningCall.body));
      job.plan.prompt = `Use case: compositing or style transfer according to the selected Skill. Create exactly one finished artwork on a ${canvas.aspectRatio} canvas (${canvas.size}).\n\n${job.plan.prompt}\n\nRespect the exact requested canvas ratio and the chosen design decisions. Preserve the photographic region faithfully only where the selected Skill calls for it. Do not add unrequested text, logos, watermarks, mockup scenes, or before-and-after comparisons.`;
      updateAIJob(job, "prompt_ready", "照片分析完成，专属提示词已生成", { logDetails: { promptCharacters: job.plan.prompt.length, ruleFiles: rules.files.length, canvas: canvas.size } });
    } else {
      job.ruleFiles = [];
      job.plan = {
        mode: "direct", summary: "直接生图：已加载 Skill 运行规则，未调用文字模型分析照片或重写提示词。",
        subject: "由图片模型依据原照片与 Skill 规则识别", motif: "直接应用所选 Skill", palette: [],
        layout: `${canvas.aspectRatio} · ${canvas.size}`, prompt: buildDirectImagePrompt(loadedSkill.prompt, canvas, metadata)
      };
      updateAIJob(job, "prompt_ready", "Skill 提示词已加载，跳过文字分析，准备直接生图", { logDetails: { phase: "direct_prompt", planningEnabled: false, promptCharacters: job.plan.prompt.length, canvas: canvas.size } });
    }
    savePlanningRecord(job);
    const quality = selectedImageQuality(config);
    const size = canvas.size;
    const prompt = job.plan.prompt;
    job.imageModel = config.imageModel;
    job.imageQuality = quality;
    updateAIJob(job, "generating", `正在请求 ${config.imageModel} 生成图片（质量：${quality}）`, { logDetails: { model: config.imageModel, quality, outputFormat: "png", size } });
    const imageCall = await callRelayImageEdit(
      config.imageApiKey,
      `${config.imageBaseUrl}/images/edits`,
      config.imageModel,
      prompt,
      image,
      size,
      quality
    );
    if (imageCall.status < 200 || imageCall.status >= 300) {
      const error = apiErrorMessage(imageCall.status, imageCall.body, "生图模型");
      updateAIJob(job, "failed", error, { error, logDetails: { upstreamStatus: imageCall.status } });
      savePlanningRecord(job);
      return;
    }
    updateAIJob(job, "processing", "图片已生成，正在解析结果");
    const reference = findImageReference(imageCall.body);
    if (!reference) {
      const error = "生图模型已响应，但没有返回可读取的图片";
      updateAIJob(job, "failed", error, { error });
      savePlanningRecord(job);
      return;
    }
    if (!reference.startsWith("data:image/")) {
      logAIJob(job, "processing", "已收到图片地址，开始下载", {
        phase: "image_download", downloadHost: new URL(reference).hostname
      });
    }
    const generatedImage = await localizeImage(reference, job);
    job.image = generatedImage;
    job.actualSize = imageDimensions(decodeDataUrl(generatedImage).buffer);
    job.resolutionWarning = job.actualSize && (job.actualSize.width !== canvas.width || job.actualSize.height !== canvas.height)
      ? `请求 ${canvas.size}，实际返回 ${job.actualSize.width}×${job.actualSize.height}；已保留原始返回图片，未插值放大` : null;
    if (job.resolutionWarning) logAIJob(job, "resolution_warning", job.resolutionWarning, { requestedSize: canvas.size, actualSize: job.actualSize });
    job.imageModel = config.imageModel;
    job.imageQuality = quality;
    if (job.reviewEnabled) {
      job.reviewModel = config.textModel;
      updateAIJob(job, "reviewing", "图片已生成，可先预览；正在检查主体、版式、配色与文字");
      try {
        const reviewCall = await callRelay(config.textApiKey, `${config.baseUrl}/responses`, buildReviewPayload(config, job.plan, planningImage, generatedImage), 90000);
        if (reviewCall.status < 200 || reviewCall.status >= 300) throw new Error(apiErrorMessage(reviewCall.status, reviewCall.body, "检查模型"));
        job.review = validateReview(messageText(reviewCall.body));
        logAIJob(job, "review_result", job.review.summary, { passed: job.review.passed, issues: job.review.issues });
      } catch (error) {
        job.review = { passed: null, summary: "成图已生成，但自动检查未完成；请手动检查效果", issues: [] };
        logAIJob(job, "review_warning", job.review.summary, { ...networkErrorDetails(error) });
      }
    }
    const message = job.resolutionWarning || (job.review?.passed === false ? "图片已生成，检查发现偏差；请查看创作方案后确认效果" : "图片生成成功，已发送到网页预览");
    updateAIJob(job, "completed", message, {
      image: generatedImage,
      completedAt: new Date().toISOString(),
      logDetails: { imageBytes: Math.round(generatedImage.length * 0.75) }
    });
    savePlanningRecord(job);
  } catch (error) {
    const planning = job.status === "planning";
    const phase = planning ? "photo_analysis_and_planning" : job.status === "processing" ? "image_download_or_parse" : "generation_request";
    const message = planning && (error.name === "TimeoutError" || error.name === "AbortError")
      ? "文字模型策划超过 3 分钟，本次尚未调用图片模型"
      : planning && error.message === "fetch failed"
        ? `连接文字模型失败（${error.cause?.code || "网络错误"}），本次尚未调用图片模型`
        : networkErrorMessage(error, job.status);
    updateAIJob(job, "failed", message, { error: message, logDetails: { phase, ...NETWORK_STATUS, ...networkErrorDetails(error) } });
    if (job.plan) savePlanningRecord(job);
  }
}

async function handleAIGenerate(req, res) {
  try {
    const config = readAIConfig();
    if (!config.imageApiKey) return json(res, 503, { ok: false, error: "请先配置生图 Key" });
    const body = await readJson(req);
    for (const option of ["planning", "review", "preserveSourceText"]) {
      if (body[option] !== undefined && typeof body[option] !== "boolean") return json(res, 400, { ok: false, error: `${option} 必须是 true 或 false` });
    }
    const planningEnabled = body.planning === true;
    const reviewEnabled = body.review === true;
    if ((planningEnabled || reviewEnabled) && !config.textApiKey) return json(res, 503, { ok: false, error: "已勾选文字分析或生成后检查，请补充文字模型 Key，或取消这两项以直接生图" });
    const loadedSkill = loadSkillPrompt(body.skill);
    if (!loadedSkill) return json(res, 400, { ok: false, error: "这个 Skill 尚未配置 AI 提示词" });
    const source = decodeDataUrl(body.image);
    if (body.planningImage) decodeDataUrl(body.planningImage);
    selectedImageQuality(config);
    if (body.aiResolution && !["standard","high","2k","4k"].includes(body.aiResolution)) return json(res, 400, { ok: false, error: "AI 输出尺寸选项无效" });
    const canvas = resolveCanvas(body.format || "skill", body.skill, body.sourceWidth, body.sourceHeight, body.aiResolution);
    const metadata = { date: body.date, place: body.place, brief: body.brief };
    const id = `ai-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    const job = {
      id,
      status: "skill_loaded",
      message: planningEnabled ? "Skill 规则加载成功，准备分析照片" : "Skill 规则加载成功，准备直接生图",
      canvas,
      imageProvider: config.imageProvider,
      planningEnabled,
      reviewEnabled,
      skill: body.skill,
      promptSource: loadedSkill.source,
      promptFile: loadedSkill.runtimePromptFile,
      startedAt: Date.now(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    aiJobs.set(id, job);
    cleanupAIJobs();
    logAIJob(job, "skill_loaded", job.message, { skill: body.skill, planningEnabled, reviewEnabled, promptSource: loadedSkill.source, promptFile: loadedSkill.runtimePromptFile, inputBytes: source.buffer.length, size: canvas.size });
    json(res, 202, { ok: true, jobId: id, status: job.status, message: job.message, planningEnabled, reviewEnabled, logFile: AI_LOG_FILE });
    setImmediate(() => runAIGenerationJob(job, config, loadedSkill, body.image, canvas, metadata, body.planningImage || body.image));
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
    imageQuality: job.imageQuality || null,
    imageProvider: job.imageProvider,
    actualSize: job.actualSize || null,
    resolutionWarning: job.resolutionWarning || null,
    textModel: job.textModel || null,
    textReasoning: job.textReasoning || null,
    planningEnabled: job.planningEnabled,
    reviewEnabled: job.reviewEnabled,
    reviewModel: job.reviewModel || null,
    plan: job.plan || null,
    planFile: job.planFile || null,
    review: job.review || null,
    canvas: job.canvas || null,
    promptSource: job.promptSource || null,
    promptFile: job.promptFile || null,
    elapsedMs: Date.now() - job.startedAt,
    logFile: AI_LOG_FILE
  };
  if (job.status === "completed" || job.status === "reviewing") response.image = job.image;
  json(res, 200, response);
}

function getPlanningRecord(res, id) {
  if (!/^ai-\d+-[a-f0-9]+$/.test(id)) return json(res, 400, { ok: false, error: "方案编号格式不正确" });
  try {
    const planFile = path.join(PLAN_DIR, `${id}.json`);
    const record = JSON.parse(fs.readFileSync(planFile, "utf8"));
    return json(res, 200, { ok: true, ...record, planFile });
  } catch { return json(res, 404, { ok: false, error: "找不到已保存的创作方案" }); }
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
  if (req.method === "GET" && url.pathname === "/api/config/check-image") return checkImageAPI(res);
  if (req.method === "GET" && url.pathname === "/api/config") {
    const config = readAIConfig();
    return json(res, 200, publicAIConfig(config));
  }
  if (req.method === "POST" && url.pathname === "/api/config") {
    try {
      const config = saveAIConfig(await readJson(req));
      return json(res, 200, publicAIConfig(config));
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
  if (req.method === "GET" && url.pathname.startsWith("/api/ai-plan/")) {
    return getPlanningRecord(res, decodeURIComponent(url.pathname.slice("/api/ai-plan/".length)));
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
  logAIJob({ id: "system", startedAt: Date.now() }, "server_started", "Photo Style Studio server is ready", { port: PORT, ...NETWORK_STATUS });
});
