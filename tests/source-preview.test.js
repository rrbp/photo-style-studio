const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const app = fs.readFileSync(path.resolve(__dirname, "../public/app.js"), "utf8");
const functions = [
  ["contain", "canvasSize"], ["canvasSize", "sourcePixelsForFormat"],
  ["fitSizeWithin", "filterExportSize"], ["drawSource", "processPixels"], ["render", "scheduleRender"]
].map(([first, next]) => app.slice(app.indexOf(`function ${first}(`), app.indexOf(`function ${next}(`))).join("\n");

function previewHarness(state) {
  const draws = [];
  const canvas = { toDataURL: () => "data:image/png;base64,fixture" };
  const elements = { "#renderStatus": {} };
  const context = {
    state: { apiReady: true, frameStyle: "none", style: "test-filter", aiOutput: null, ...state },
    canvas, ctx: { clearRect() {}, drawImage(...args) { draws.push(args); } },
    $: (selector) => elements[selector],
    skills: Object.fromEntries(["postcard-prompt", "pencil-memory-postcard", "make-photo-stamp-archive"].map((skill) => [skill, { name: skill }])),
    styles: { "test-filter": { name: "test-filter" } },
    updateQualityHint() {}, updateActionAvailability() {},
    creativeAPIReady() { return true; },
    fitPreviewCanvas() {},
    renderFull() { draws.push(["filter"]); }, applyCameraFrame() {}
  };
  vm.createContext(context);
  vm.runInContext(functions, context);
  return { context, draws, canvas, render() { vm.runInContext("render();", context); } };
}

test("every Skill source preview retains all of a landscape or portrait photo regardless of output format", () => {
  for (const skill of ["postcard-prompt", "pencil-memory-postcard", "make-photo-stamp-archive"]) {
    for (const format of ["skill", "portrait", "landscape", "square", "original"]) {
      for (const [naturalWidth, naturalHeight] of [[6000, 4000], [4000, 6000], [6000, 1000]]) {
        const run = previewHarness({ mode: "skill", view: "result", skill, format, image: { naturalWidth, naturalHeight } });
        run.render();
        assert.equal(run.canvas.width / run.canvas.height, naturalWidth / naturalHeight);
        const [, x, y, width, height] = run.draws[0];
        assert.equal(x, 0); assert.equal(y, 0);
        assert.equal(width, run.canvas.width); assert.equal(height, run.canvas.height);
        assert.equal(run.context.state.outputDataUrl, "");
      }
    }
  }
});

test("after generation the result uses its own pixels, while Original shows the full source", () => {
  const run = previewHarness({ mode: "skill", view: "result", skill: "pencil-memory-postcard", format: "portrait",
    image: { naturalWidth: 6000, naturalHeight: 4000 }, aiOutput: { naturalWidth: 768, naturalHeight: 1024 } });
  run.render();
  assert.equal(run.canvas.width, 768); assert.equal(run.canvas.height, 1024);
  assert.equal(run.draws[0][0], run.context.state.aiOutput);
  run.context.state.view = "original";
  run.render();
  assert.equal(run.canvas.width, 1800); assert.equal(run.canvas.height, 1200);
  assert.equal(run.draws[1][0], run.context.state.image);
});

test("filter result keeps its crop, but filter Original shows the complete source", () => {
  const run = previewHarness({ mode: "filter", view: "result", format: "portrait", image: { naturalWidth: 6000, naturalHeight: 4000 } });
  run.render();
  assert.equal(run.canvas.width, 1200); assert.equal(run.canvas.height, 1600);
  assert.equal(run.draws[0][0], "filter");
  run.context.state.view = "original";
  run.render();
  assert.equal(run.canvas.width, 1800); assert.equal(run.canvas.height, 1200);
  assert.equal(run.draws[1][0], run.context.state.image);
});

test("Fit Canvas respects both viewport dimensions without changing image pixels", () => {
  const source = app.slice(app.indexOf("function fitPreviewCanvas()"), app.indexOf("function render()"));
  const canvas = { hidden: false, width: 1800, height: 1200, style: {} };
  const wrap = { clientWidth: 940, clientHeight: 544, scrollTop: 100, scrollLeft: 20 };
  const context = { canvas, $: () => wrap, getComputedStyle: () => ({ paddingLeft: "16px", paddingRight: "16px", paddingTop: "16px", paddingBottom: "16px" }) };
  vm.createContext(context);
  vm.runInContext(source + "\nfitPreviewCanvas();", context);
  assert.equal(canvas.style.width, "768px");
  assert.equal(canvas.style.height, "512px");
  assert.equal(canvas.width, 1800); assert.equal(canvas.height, 1200);
  assert.equal(wrap.scrollTop, 0); assert.equal(wrap.scrollLeft, 0);
  canvas.width = 1200; canvas.height = 1800;
  vm.runInContext("fitPreviewCanvas();", context);
  assert.ok(parseFloat(canvas.style.height) <= wrap.clientHeight - 32);
  assert.ok(parseFloat(canvas.style.width) <= wrap.clientWidth - 32);
});
