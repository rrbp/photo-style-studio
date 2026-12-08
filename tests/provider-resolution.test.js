const test = require("node:test");
const assert = require("node:assert/strict");
const { resolveCanvas } = require("../planner");
const { imageDimensions } = require("../image-dimensions");
const { resolveImageProfiles, publicImageProfiles } = require("../ai-config");

test("2K and 4K selections obey edge, area, alignment and aspect bounds", () => {
  for (const resolution of ["2k","4k"]) {
    for (const format of ["portrait","landscape","square","original","skill"]) {
      for (const shape of [[6000,4000],[2000,6000],[9000,1000],[1000,9000]]) {
        const c = resolveCanvas(format, "pencil-memory-postcard-2", ...shape, resolution);
        assert.equal(c.width % 16, 0); assert.equal(c.height % 16, 0);
        assert.ok(Math.max(c.width,c.height) <= (resolution === "2k" ? 2048 : 3840));
        assert.ok(c.width * c.height <= 8294400);
        assert.ok(c.width * c.height >= 655360);
        assert.ok(Math.max(c.width,c.height) / Math.min(c.width,c.height) <= 3);
      }
    }
  }
  assert.equal(resolveCanvas("square", "postcard-prompt", 1,1,"2k").size, "2048x2048");
  assert.equal(resolveCanvas("square", "postcard-prompt", 1,1,"4k").size, "2880x2880");
  assert.equal(resolveCanvas("original", "postcard-prompt", 1920,1080,"4k").size, "3840x2160");
});

test("public provider metadata never includes keys, and old env key cannot replace a new station key", () => {
  const state = resolveImageProfiles({ RELAY_BASE_URL: "https://old.invalid/v1", IMAGE_API_KEY: "old-secret", IMAGE_PROVIDER: "moyuu" }, {}, { IMAGE_API_KEY: "new-secret" }, { IMAGE_API_KEY: "env-old-secret" });
  assert.equal(state.profiles.moyuu.apiKey, "new-secret");
  assert.equal(state.profiles.original.apiKey, "old-secret");
  assert.ok(!JSON.stringify(publicImageProfiles(state.profiles)).includes("secret"));
});

test("dimension parser safely reads PNG/JPEG/WebP headers and handles unsupported bytes", () => {
  const png = Buffer.alloc(24);
  Buffer.from([137,80,78,71,13,10,26,10]).copy(png);
  png.writeUInt32BE(2048,16); png.writeUInt32BE(1536,20);
  assert.deepEqual(imageDimensions(png), { width: 2048, height: 1536 });
  const jpg = Buffer.from([255,216,255,192,0,9,8,3,0,4,0,1,0,255,217]);
  assert.deepEqual(imageDimensions(jpg), { width:1024,height:768 });
  const webp = Buffer.alloc(30);
  webp.write("RIFF",0); webp.write("WEBP",8); webp.write("VP8X",12);
  webp.writeUIntLE(2047,24,3); webp.writeUIntLE(1151,27,3);
  assert.deepEqual(imageDimensions(webp), { width:2048,height:1152 });
  assert.equal(imageDimensions(Buffer.from([1,2,3])), null);
  assert.equal(imageDimensions(jpg.subarray(0,8)), null);
});
