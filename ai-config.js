const PROVIDERS = { original: "原 API（USA0）", moyuu: "Moyuu" };

function resolveImageProfiles(relay, original = {}, moyuu = {}, env = {}) {
  const profiles = {
    original: {
      id: "original", name: PROVIDERS.original,
      baseUrl: original.IMAGE_BASE_URL || relay.RELAY_BASE_URL || "https://usa0.top/v1",
      apiKey: original.IMAGE_API_KEY || relay.IMAGE_API_KEY || "",
      model: original.IMAGE_MODEL || relay.IMAGE_MODEL || "gpt-image-2-high",
      quality: original.IMAGE_QUALITY || "model"
    },
    moyuu: {
      id: "moyuu", name: PROVIDERS.moyuu,
      baseUrl: moyuu.IMAGE_BASE_URL || "https://moyuu.cc/v1",
      apiKey: moyuu.IMAGE_API_KEY || "",
      model: moyuu.IMAGE_MODEL || "gpt-image-2",
      quality: moyuu.IMAGE_QUALITY || "high"
    }
  };
  const selected = env.IMAGE_PROVIDER || relay.IMAGE_PROVIDER || "original";
  const activeId = Object.hasOwn(profiles, selected) ? selected : "original";
  if (activeId === "original") {
    profiles.original.apiKey = env.IMAGE_API_KEY || profiles.original.apiKey;
    profiles.original.model = env.IMAGE_MODEL || profiles.original.model;
  }
  return { activeId, profiles };
}

function publicImageProfiles(profiles) {
  return Object.values(profiles).map(({ id, name, baseUrl, model, quality, apiKey }) =>
    ({ id, name, baseUrl, model, quality, configured: Boolean(apiKey) }));
}
module.exports = { PROVIDERS, resolveImageProfiles, publicImageProfiles };
