const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { loadPlanningRules } = require("../planner");

const root = path.resolve(__dirname, "..");

test("pencil memory planning loads the user-supplied reference with the runtime adaptation", () => {
  const resources = path.join(root, "resources");
  const directory = path.join(resources, "skills/pencil-memory-postcard");
  const runtimeFile = path.join(directory, "RUNTIME_PROMPT.md");
  const rules = loadPlanningRules({ directory, prompt: fs.readFileSync(runtimeFile, "utf8") }, resources);
  assert.deepEqual(rules.files, [path.join(directory, "SKILL.md"), path.join(directory, "references/user-prompt.zh-CN.md")]);
  assert.ok(rules.text.includes(fs.readFileSync(runtimeFile, "utf8").trim()));
  assert.ok(rules.text.includes(fs.readFileSync(rules.files[1], "utf8").trim()));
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
  assert.ok(buttons.find((button) => button.dataset.format === "portrait").active);
  assert.ok(buttons.filter((button) => button.dataset.format !== "portrait").every((button) => button.disabled));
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
