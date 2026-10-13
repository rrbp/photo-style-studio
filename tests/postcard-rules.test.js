const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { loadPlanningRules, buildPlanningPayload, resolveCanvas } = require("../planner");

const resources = path.resolve(__dirname, "../resources");
const directory = path.join(resources, "skills/postcard-prompt");
const prompt = fs.readFileSync(path.join(directory, "RUNTIME_PROMPT.md"), "utf8");

test("travel postcard carries scene-preservation and dated source-colored postmark rules into planning", () => {
  const rules = loadPlanningRules({ directory, prompt }, resources);
  const canvas = resolveCanvas("skill", "postcard-prompt");
  const payload = buildPlanningPayload(
    { textModel: "test-model", textReasoning: "medium" }, "postcard-prompt", rules,
    "data:image/png;base64,AQID", canvas, { date: "2026.10.12", place: "SHANGHAI" }
  );
  const text = payload.input[1].content[0].text;
  assert.equal(canvas.aspectRatio, "3:4");
  assert.ok(text.includes(prompt.trim()));
  assert.match(text, /significant surrounding environment/);
  assert.match(text, /not just a tiny isolated subject or cutout/);
  assert.match(text, /photograph's dominant color mood/);
  assert.match(text, /PHOTO DATE inside the postmark/);
  assert.match(text, /Render the date only once, inside the circle/);
  assert.doesNotMatch(text, /Add exactly one short subject-name label/);
  assert.doesNotMatch(text, /worn navy circular postmark/);
  assert.match(text, /2026\.10\.12/);
  assert.match(text, /SHANGHAI/);
  assert.ok(rules.files.includes(path.join(directory, "SKILL.md")));
});

test("last-resort postcard prompt preserves scenic context and puts the supplied date inside one postmark", () => {
  const source = fs.readFileSync(path.resolve(__dirname, "../server.js"), "utf8");
  const fallback = source.split(/\r?\n/).find((line) => line.startsWith('  "postcard-prompt":'));
  assert.ok(fallback);
  assert.match(fallback, /significant surroundings/);
  assert.match(fallback, /supplied photo date inside the postmark/);
  assert.match(fallback, /do not repeat it at the bottom/);
  assert.match(fallback, /photograph's dominant color mood/);
  assert.doesNotMatch(fallback, /worn navy circular postmark/);
});

test("travel postcard does not manufacture a date reference when metadata is absent", () => {
  const rules = loadPlanningRules({ directory, prompt }, resources);
  const payload = buildPlanningPayload({ textModel: "test-model" }, "postcard-prompt", rules,
    "data:image/png;base64,AQID", resolveCanvas("skill", "postcard-prompt"));
  const text = payload.input[1].content[0].text;
  assert.match(text, /Optional date reference: \n/);
  assert.match(text, /If no date is supplied, omit date text rather than inventing today's date/);
});
