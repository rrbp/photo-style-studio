const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { buildDirectImagePrompt, resolveCanvas } = require("../planner");

test("image-only setup can generate, while either selected text tool requires a text key", () => {
  const source = fs.readFileSync(path.resolve(__dirname, "../public/app.js"), "utf8");
  const helpers = source.slice(source.indexOf("function textToolsRequested()"), source.indexOf("function updateActionAvailability()"));
  const controls = { "#planningEnabled": { checked: false }, "#reviewEnabled": { checked: false } };
  const context = { state: { apiReady: true, textApiReady: false }, $: (selector) => controls[selector] };
  vm.createContext(context);
  vm.runInContext(helpers, context);
  assert.equal(vm.runInContext("creativeAPIReady()", context), true);
  controls["#planningEnabled"].checked = true;
  assert.equal(vm.runInContext("creativeAPIReady()", context), false);
  controls["#planningEnabled"].checked = false;
  controls["#reviewEnabled"].checked = true;
  assert.equal(vm.runInContext("creativeAPIReady()", context), false);
  context.state.textApiReady = true;
  assert.equal(vm.runInContext("creativeAPIReady()", context), true);
  context.state.apiReady = false;
  assert.equal(vm.runInContext("creativeAPIReady()", context), false);
});

test("direct prompt preserves rules and metadata, including 1.5K output, without planning placeholders", () => {
  const rules = "Preserve the complete photographic scene; render a small worn postmark.";
  const canvas = resolveCanvas("portrait", "postcard-prompt", 6000, 4000, "high");
  const prompt = buildDirectImagePrompt(rules, canvas, { date: "2026-10-12", place: "SHANGHAI", brief: "Use muted green ink." });
  assert.equal(canvas.size, "1152x1536");
  assert.ok(prompt.includes(rules));
  assert.ok(prompt.includes(canvas.size));
  assert.ok(prompt.includes('"date":"2026-10-12"'));
  assert.ok(prompt.includes('"place":"SHANGHAI"'));
  assert.ok(prompt.includes("Use muted green ink."));
  assert.throws(() => buildDirectImagePrompt("x".repeat(32000), canvas), /32000/);
});
