const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { Readable } = require("node:stream");
const { resolveCanvas, validatePlan, validateReview } = require("../planner");

const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "server.js"), "utf8").split("const server = http.createServer")[0];
const plan = {
  summary: "仅提取钟塔，使用无边框的蓝金双色轮廓图章。", subject: "a tall clock tower", motif: "isolated subject silhouette, no frame",
  palette: ["muted blue outlines", "pale gold stone"], layout: "left photo 55%, right paper 45%, small lower-right motif",
  prompt: "Create one faithful photographic panel and one warm-white paper panel. Preserve the clock tower, spire and source perspective. Print only the isolated tower silhouette in the lower-right corner, using blue outlines with pale gold highlights, no enclosing frame. Leave most paper blank. ".repeat(4)
};

function harness(options = {}) {
  const directory = path.join(root, "test-memory-data");
  const files = new Map([[path.join(directory, "config", "relay.env"), `RELAY_BASE_URL=https://test.invalid/v1\nTEXT_API_KEY=${options.missingTextKey ? "" : "test-text"}\nIMAGE_API_KEY=${options.missingImageKey ? "" : "test-image"}\nTEXT_MODEL=gpt-5.6-sol\nIMAGE_MODEL=gpt-image-2-high\n`]]);
  const inMemory = (filename) => path.resolve(filename).startsWith(directory + path.sep) || path.resolve(filename) === directory;
  const virtualFS = {
    mkdirSync() {},
    existsSync(filename) { return inMemory(filename) ? files.has(path.resolve(filename)) : fs.existsSync(filename); },
    readFileSync(filename, encoding) {
      if (!inMemory(filename)) return fs.readFileSync(filename, encoding);
      if (!files.has(path.resolve(filename))) throw Object.assign(new Error("missing fixture"), { code: "ENOENT" });
      const value = files.get(path.resolve(filename));
      return encoding ? String(value) : Buffer.from(value);
    },
    writeFileSync(filename, value) { assert.ok(inMemory(filename)); files.set(path.resolve(filename), String(value)); },
    appendFileSync(filename, value) { files.set(path.resolve(filename), (files.get(path.resolve(filename)) || "") + value); },
    copyFileSync(from, to) { this.writeFileSync(to, fs.readFileSync(from, "utf8")); },
    readdirSync(filename, opts) { return inMemory(filename) ? [] : fs.readdirSync(filename, opts); },
    statSync(filename) { return { size: Buffer.byteLength(String(files.get(path.resolve(filename)))) }; }
  };
  const calls = [], callbacks = [];
  let pendingReview;
  const context = {
    require(name) {
      if (name === "fs") return virtualFS;
      if (name === "./planner") return require("../planner");
      if (name === "./network") return { initializeNetwork: () => ({}), networkErrorDetails: () => ({}), networkErrorMessage: (e) => e.message, fetchGeneratedImage: async () => "data:image/png;base64,AQID" };
      return require(name);
    },
    __dirname: root, process: { env: { PHOTO_STYLE_DATA_DIR: directory } }, Buffer, URL, Blob, FormData, AbortSignal,
    console: { log() {}, warn() {}, error() {} }, setImmediate: (callback) => callbacks.push(callback), setTimeout, module: { exports: {} },
    fetch: async (url, request) => {
      if (url.endsWith("/images/edits")) {
        calls.push("image");
        assert.equal(request.body.get("quality"), "high");
        assert.equal(request.body.get("size"), resolveCanvas(options.format || "skill", options.skill || "make-photo-stamp-archive", undefined, undefined, "high").size);
        if (options.planning === false || options.omitFlags) {
          const rule = [...files.entries()].find(([filename]) => filename.endsWith(`${options.skill || "make-photo-stamp-archive"}${path.sep}RUNTIME_PROMPT.md`));
          assert.ok(request.body.get("prompt").includes(String(rule[1]).trim()));
          assert.ok(request.body.get("prompt").includes("2026-10-12"));
          assert.ok(request.body.get("prompt").includes("SHANGHAI"));
        } else assert.ok(request.body.get("prompt").includes(plan.prompt.trim()));
        return { status: options.imageStatus || 200, json: async () => ({ data: [{ b64_json: "AQID" }] }) };
      }
      const payload = JSON.parse(request.body);
      assert.ok(url.endsWith("/responses"));
      const isPlanning = payload.input[1].content.filter((part) => part.type === "input_image").length === 1;
      calls.push(isPlanning ? "plan" : "review");
      assert.equal(payload.model, "gpt-5.6-sol");
      assert.equal(payload.reasoning.effort, isPlanning ? "medium" : "low");
      if (isPlanning) {
        assert.match(payload.input[1].content[0].text, /ORIGINAL SKILL/);
        if (options.planningStatus) return { status: options.planningStatus, json: async () => ({ error: { message: "planning blocked" } }) };
        return { status: 200, json: async () => ({ output: [{ type: "message", content: [{ type: "output_text", text: options.invalidPlan ? "not JSON" : JSON.stringify(plan) }] }] }) };
      }
      const reviewingJobId = [...files.keys()].find((filename) => filename.includes(`${path.sep}plans${path.sep}`))?.split(path.sep).at(-1).replace(/\.json$/, "");
      if (reviewingJobId) context.module.exports.getAIGenerationJob({ writeHead() {}, end(body) { pendingReview = JSON.parse(body); } }, reviewingJobId);
      if (options.reviewFailure) throw new Error("review connection failed");
      return { status: 200, json: async () => ({ output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify({ passed: !options.reviewIssues, summary: "检查完成", issues: options.reviewIssues ? ["图章尺寸偏大"] : [] }) }] }] }) };
    }
  };
  vm.createContext(context);
  vm.runInContext(source + "\nmodule.exports={handleAIGenerate,getAIGenerationJob,listSkills,listSkillPreviews,loadSkillPrompt};", context);
  return {
    calls, files,
    pendingReview() { return pendingReview; },
    inventory() {
      let result;
      context.module.exports.listSkills({ writeHead() {}, end(body) { result = JSON.parse(body); } });
      return result;
    },
    previews() {
      let result;
      context.module.exports.listSkillPreviews({ writeHead() {}, end(body) { result = JSON.parse(body); } });
      return result;
    },
    loadedSkill(skillId) { return context.module.exports.loadSkillPrompt(skillId); },
    async generate() {
      let created, httpStatus;
      const body = { image: "data:image/png;base64,AQID", skill: options.skill || "make-photo-stamp-archive", format: options.format || "skill", aiResolution: "high", planning: options.planning ?? true, review: options.review ?? true, date: "2026-10-12", place: "SHANGHAI" };
      if (options.omitFlags) { delete body.planning; delete body.review; }
      const req = Readable.from([Buffer.from(JSON.stringify(body))]);
      await context.module.exports.handleAIGenerate(req, { writeHead(code) { httpStatus = code; }, end(body) { created = JSON.parse(body); } });
      if (httpStatus !== 202) return { httpStatus, ...created };
      await callbacks[0]();
      let job;
      context.module.exports.getAIGenerationJob({ writeHead() {}, end(body) { job = JSON.parse(body); } }, created.jobId);
      return job;
    }
  };
}

test("canvas preserves explicit ratios and stamp default", () => {
  assert.equal(resolveCanvas("skill", "make-photo-stamp-archive").size, "1024x768");
  assert.equal(resolveCanvas("skill", "make-photo-stamp-archive", null, null, "high").size, "1536x1152");
  assert.equal(resolveCanvas("portrait", "make-photo-stamp-archive").aspectRatio, "3:4");
  assert.equal(resolveCanvas("original", "make-photo-stamp-archive", 4000, 6000, "high").size, "1024x1536");
  assert.equal(resolveCanvas("skill", "scene-distillation-zine-v1-3", 6000, 4000).aspectRatio, "5:3");
});
test("pencil memory is registered, has preview slots, and always generates a portrait 3:4 canvas", async () => {
  const skillId = "pencil-memory-postcard";
  for (const format of ["skill", "portrait", "landscape", "square", "original"]) {
    const canvas = resolveCanvas(format, skillId, 6000, 4000);
    assert.equal(canvas.aspectRatio, "3:4");
    assert.equal(canvas.size, "768x1024");
    assert.equal(resolveCanvas(format, skillId, 6000, 4000, "high").size, "1152x1536");
  }
  const run = harness({ skill: skillId, format: "landscape", review: false });
  assert.equal(run.inventory().skills.find((skill) => skill.name === skillId)?.installed, true);
  assert.ok(run.previews().previews.some((skill) => skill.name === skillId));
  const loaded = run.loadedSkill(skillId);
  assert.equal(loaded.source, "runtime-file");
  const job = await run.generate();
  const record = [...run.files.entries()].find(([filename]) => filename.includes(`${path.sep}plans${path.sep}`));
  assert.equal(JSON.parse(record[1]).skill, skillId);
  assert.equal(job.canvas.aspectRatio, "3:4");
  assert.equal(job.status, "completed");
  assert.deepEqual(run.calls, ["plan", "image"]);
});
test("plans must have specific design decisions and a complete prompt", () => {
  assert.equal(validatePlan(JSON.stringify(plan)).subject, plan.subject);
  assert.throws(() => validatePlan(JSON.stringify({ ...plan, prompt: "generic" })), /不完整/);
  assert.throws(() => validatePlan(JSON.stringify({ ...plan, palette: [] })), /配色/);
  assert.equal(validateReview('{"passed":true,"summary":"warning","issues":["wrong contour"]}').passed, false);
});
test("photo planning precedes generation and review; exact prompt is retained", async () => {
  const run = harness(); const job = await run.generate();
  assert.deepEqual(run.calls, ["plan", "image", "review"]);
  assert.equal(job.status, "completed");
  assert.equal(job.review.passed, true);
  assert.ok(job.plan.prompt.includes(plan.prompt.trim()));
  assert.ok([...run.files.values()].some((value) => String(value).includes('"status": "completed"')));
});
test("missing text key prevents all billable requests", async () => {
  const run = harness({ missingTextKey: true }); const job = await run.generate();
  assert.equal(job.httpStatus, 503); assert.equal(run.calls.length, 0);
});
test("invalid planning output prevents image generation", async () => {
  const run = harness({ invalidPlan: true }); const job = await run.generate();
  assert.equal(job.status, "failed"); assert.deepEqual(run.calls, ["plan"]);
});
test("text API authentication failure prevents image generation", async () => {
  const run = harness({ planningStatus: 401 }); const job = await run.generate();
  assert.equal(job.status, "failed"); assert.match(job.error, /文字模型/); assert.deepEqual(run.calls, ["plan"]);
});
test("review network failure preserves the image and reports incomplete review", async () => {
  const run = harness({ reviewFailure: true }); const job = await run.generate();
  assert.equal(job.status, "completed"); assert.ok(job.image); assert.equal(job.review.passed, null);
});
test("visible review issues preserve preview without automatic regeneration", async () => {
  const run = harness({ reviewIssues: true }); const job = await run.generate();
  assert.equal(job.status, "completed"); assert.equal(job.review.passed, false); assert.ok(job.image);
  assert.equal(run.calls.filter((call) => call === "image").length, 1);
});
test("review can be disabled without bypassing photo planning", async () => {
  const run = harness({ review: false }); const job = await run.generate();
  assert.equal(job.status, "completed"); assert.deepEqual(run.calls, ["plan", "image"]);
});

test("direct 1.5K generation needs only the image key and makes no text-model calls", async () => {
  const run = harness({ missingTextKey: true, planning: false, review: false, skill: "pencil-memory-postcard" });
  const job = await run.generate();
  assert.equal(job.status, "completed");
  assert.deepEqual(run.calls, ["image"]);
  assert.equal(job.canvas.size, "1152x1536");
  assert.equal(job.plan.mode, "direct");
  assert.equal(job.planningEnabled, false);
  assert.equal(job.reviewEnabled, false);
  assert.equal(job.textModel, null);
  assert.ok(job.image);
  const record = [...run.files.entries()].find(([filename]) => filename.includes(`${path.sep}plans${path.sep}`));
  assert.equal(JSON.parse(record[1]).planningEnabled, false);
});

test("omitting both flags defaults to direct generation without review", async () => {
  const run = harness({ missingTextKey: true, omitFlags: true });
  const job = await run.generate();
  assert.equal(job.status, "completed");
  assert.deepEqual(run.calls, ["image"]);
});

test("review alone can be enabled without planning and exposes the image before review finishes", async () => {
  const run = harness({ planning: false, review: true });
  const job = await run.generate();
  assert.equal(job.status, "completed");
  assert.deepEqual(run.calls, ["image", "review"]);
  assert.equal(run.pendingReview().status, "reviewing");
  assert.ok(run.pendingReview().image);
});

test("requested review without a text key is rejected before image charges", async () => {
  const run = harness({ planning: false, review: true, missingTextKey: true });
  const job = await run.generate();
  assert.equal(job.httpStatus, 503);
  assert.deepEqual(run.calls, []);
});

test("direct generation still requires an image key", async () => {
  const run = harness({ planning: false, review: false, missingImageKey: true });
  const job = await run.generate();
  assert.equal(job.httpStatus, 503);
  assert.deepEqual(run.calls, []);
});

test("flags must be boolean to avoid silently enabling or skipping billable text calls", async () => {
  const run = harness({ planning: "false", review: false });
  const job = await run.generate();
  assert.equal(job.httpStatus, 400);
  assert.deepEqual(run.calls, []);
});

test("direct image errors are reported without retrying the billable image request", async () => {
  const run = harness({ planning: false, review: false, imageStatus: 524 });
  const job = await run.generate();
  assert.equal(job.status, "failed");
  assert.deepEqual(run.calls, ["image"]);
  assert.match(job.error, /524/);
});
