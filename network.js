const http = require("node:http");
const { execFileSync } = require("node:child_process");

function initializeNetwork() {
  let httpProxy = process.env.http_proxy || process.env.HTTP_PROXY;
  let httpsProxy = process.env.https_proxy || process.env.HTTPS_PROXY;
  let source = httpProxy || httpsProxy ? "environment" : "direct";
  if (!httpProxy && !httpsProxy && process.platform === "win32") {
    try {
      const raw = execFileSync("powershell.exe", ["-NoProfile", "-Command",
        "$p = Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings'; @{enabled=$p.ProxyEnable;server=$p.ProxyServer} | ConvertTo-Json -Compress"
      ], { encoding: "utf8", windowsHide: true, timeout: 5000 });
      const settings = JSON.parse(raw.trim());
      if (settings.enabled === 1 && settings.server) {
        const entries = String(settings.server).split(";");
        const shared = entries.find((entry) => !entry.includes("="));
        const find = (scheme) => entries.find((entry) => entry.startsWith(`${scheme}=`))?.slice(scheme.length + 1) || shared;
        const normalize = (value) => value ? (/^https?:\/\//i.test(value) ? value : `http://${value}`) : undefined;
        httpProxy = normalize(find("http"));
        httpsProxy = normalize(find("https"));
        source = httpProxy || httpsProxy ? "windows-system" : "direct";
      }
    } catch {
      // Windows proxy detection is optional; explicit environment settings still work.
    }
  }
  if (httpProxy || httpsProxy) {
    if (typeof http.setGlobalProxyFromEnv !== "function") {
      throw new Error("使用系统代理需要 Node.js 24.14 或更高版本，请更新 Node.js 后启动。");
    }
    const bypass = [process.env.no_proxy || process.env.NO_PROXY, "localhost", "127.0.0.1", "::1"].filter(Boolean).join(",");
    http.setGlobalProxyFromEnv({ http_proxy: httpProxy, https_proxy: httpsProxy, no_proxy: bypass });
  }
  // Do not log proxy credentials or complete proxy URLs.
  return { proxySource: source, proxyEnabled: Boolean(httpProxy || httpsProxy) };
}

function networkErrorDetails(error) {
  const cause = error.cause;
  return {
    errorName: error.name,
    networkCode: cause?.code || error.code || null,
    networkCodes: Array.isArray(cause?.errors) ? cause.errors.map((item) => item.code).filter(Boolean) : undefined
  };
}

function networkErrorMessage(error, stage) {
  const details = networkErrorDetails(error);
  const download = stage === "processing";
  const prefix = download ? "AI 已返回结果，但下载生成图片失败" : "连接生图接口失败";
  const code = details.networkCode;
  if (error.name === "TimeoutError" || error.name === "AbortError") {
    return download ? "AI 已返回结果，但下载图片超过 2 分钟" : "生图接口等待超过 10 分钟";
  }
  if (error.message === "fetch failed" || code) {
    return `${prefix}${code ? `（${code}）` : ""}，请检查网络与系统代理；无需因网络错误重新配置 API Key`;
  }
  return error.message || prefix;
}

async function fetchGeneratedImage(url, onRetry = () => {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(120000) });
      if (!response.ok) throw new Error(`AI 已返回结果，但下载图片失败（HTTP ${response.status}）`);
      const type = String(response.headers.get("content-type") || "image/png").split(";")[0];
      if (!/^image\/(png|jpeg|webp)$/.test(type)) throw new Error("中转站返回的不是可识别图片");
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length > 80 * 1024 * 1024) throw new Error("中转站返回的图片文件异常过大");
      return `data:${type};base64,${bytes.toString("base64")}`;
    } catch (error) {
      // Retry GET only. Never automatically repeat the billable generation POST.
      const transient = error.message === "fetch failed" || /^(UND_ERR_|ECONN|ETIMEDOUT|EAI_AGAIN)/.test(error.cause?.code || error.code || "");
      if (!transient || attempt >= 3) throw error;
      onRetry(attempt, networkErrorDetails(error));
      await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
    }
  }
}

module.exports = { initializeNetwork, networkErrorDetails, networkErrorMessage, fetchGeneratedImage };
