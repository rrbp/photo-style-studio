const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { loadPlanningRules, resolveCanvas } = require("../planner");

const root = path.resolve(__dirname, "..");

test("pencil memory planning uses current rules without importing archived small-subject instructions", () => {
  const resources = path.join(root, "resources");
  const directory = path.join(resources, "skills/pencil-memory-postcard");
  const runtimeFile = path.join(directory, "RUNTIME_PROMPT.md");
  const rules = loadPlanningRules({ directory, prompt: fs.readFileSync(runtimeFile, "utf8") }, resources);
  assert.deepEqual(rules.files, [path.join(directory, "SKILL.md")]);
  assert.ok(rules.text.includes(fs.readFileSync(runtimeFile, "utf8").trim()));
  const original = fs.readFileSync(path.join(directory, "references/user-prompt.zh-CN.md"), "utf8");
  assert.ok(!rules.text.includes(original.trim()));
  const backup = path.join(directory, "backups/2026-10-13-small-subject");
  assert.equal(fs.readFileSync(path.join(backup, "references/user-prompt.zh-CN.md"), "utf8"), original);
  assert.ok(!rules.files.some((file) => file.includes("backups")));
});

test("pencil memory output controls do not overwrite the shared format preference", () => {
  const app = fs.readFileSync(path.join(root, "public/app.js"), "utf8");
  const functionSource = app.slice(app.indexOf("function updateFormatButtons()"), app.indexOf("function updateActionAvailability()"));
  const buttons = ["skill", "portrait", "landscape", "square", "original"].map((format) => ({
    dataset: { format }, disabled: false, hidden: false, active: false,
    classList: { toggle(name, selected) { buttons.find((item) => item.dataset.format === format).active = selected; } }
  }));
  const labels = { "#formatLabel": {}, "#formatHint": {} };
  const context = { state: { mode: "skill", skill: "pencil-memory-postcard", format: "landscape", generating: false }, $$: () => buttons, $: (selector) => labels[selector] };
  vm.createContext(context);
  vm.runInContext(functionSource + "\nupdateFormatButtons();", context);
  assert.equal(context.state.format, "landscape");
  assert.ok(buttons.find((button) => button.dataset.format === "landscape").active);
  assert.ok(buttons.every((button) => !button.disabled));
  assert.equal(buttons.find((button) => button.dataset.format === "skill").hidden, false);
  context.state.mode = "filter";
  vm.runInContext("updateFormatButtons();", context);
  assert.ok(buttons.every((button) => !button.disabled));
  assert.equal(buttons.find((button) => button.dataset.format === "skill").hidden, true);
  context.state.mode = "skill";
  context.state.skill = "postcard-prompt";
  vm.runInContext("updateFormatButtons();", context);
  assert.ok(buttons.every((button) => !button.disabled));
  assert.equal(buttons.find((button) => button.dataset.format === "skill").hidden, false);
  assert.ok(buttons.find((button) => button.dataset.format === "landscape").active);
  context.state.generating = true;
  vm.runInContext("updateFormatButtons();", context);
  assert.ok(buttons.every((button) => button.disabled));
});


for (const skill of ["pencil-memory-postcard"]) {
test(skill + " adapts default canvas to source but honors explicit output choices", () => {
  for (const [sourceW, sourceH] of [[6000,4000],[6000,3000],[6000,2000],[4000,6000]]) {
    const canvas = resolveCanvas("skill", skill, sourceW, sourceH, "high");
    const target = Math.max(1/3, Math.min(3, sourceW/sourceH/2));
    assert.ok(Math.abs(canvas.width/canvas.height - target) < 0.02);
    assert.equal(canvas.width % 16, 0);
    assert.equal(canvas.height % 16, 0);
  }
  assert.equal(resolveCanvas("landscape", skill, 6000,4000,"high").size, "1536x1152");
  assert.equal(resolveCanvas("portrait", skill, 6000,4000,"high").size, "1152x1536");
  assert.equal(resolveCanvas("square", skill, 6000,4000,"high").size, "1024x1024");
  const original = resolveCanvas("original", skill, 6000,3000,"high");
  assert.equal(original.width / original.height, 2);
});
}

test("memory 2 runtime exactly matches earliest backup and planning loads original reference", () => {
  const resources = path.join(root, "resources");
  const directory = path.join(resources, "skills/pencil-memory-postcard-2");
  const backup = path.join(resources, "skills/pencil-memory-postcard/backups/2026-10-13-small-subject");
  const runtime = fs.readFileSync(path.join(directory, "RUNTIME_PROMPT.md"), "utf8");
  assert.equal(runtime, fs.readFileSync(path.join(backup, "RUNTIME_PROMPT.md"), "utf8"));
  const rules = loadPlanningRules({ directory, prompt: runtime }, resources);
  assert.deepEqual(rules.files, [path.join(directory, "SKILL.md"), path.join(directory, "references/user-prompt.zh-CN.md")]);
  assert.ok(rules.text.includes(runtime.trim()));
  assert.ok(!rules.text.includes("MANDATORY TEXT-FREE OUTPUT OVERRIDE"));
  assert.ok(!rules.text.includes("30–40%"));
  assert.equal(fs.readFileSync(path.join(directory, "references/user-prompt.zh-CN.md"), "utf8"), fs.readFileSync(path.join(backup, "references/user-prompt.zh-CN.md"), "utf8"));
});

test("memory 2 defaults to original 3:4 without forcing source preview or manual choices", () => {
  for (const shape of [[6000,4000],[6000,2000],[4000,6000]]) {
    assert.equal(resolveCanvas("skill", "pencil-memory-postcard-2", ...shape).size, "768x1024");
    assert.equal(resolveCanvas("skill", "pencil-memory-postcard-2", ...shape, "high").size, "1152x1536");
  }
  assert.equal(resolveCanvas("landscape", "pencil-memory-postcard-2", 6000,4000,"high").size, "1536x1152");
  const html = fs.readFileSync(path.join(root,"public/index.html"), "utf8");
  assert.ok(!html.includes('id="preserveSourceText"'));
});
