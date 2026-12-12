import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export function getRuntimeFilePath() {
  const override = String(process.env.JINGJI_RUNTIME_FILE || "").trim();
  if (override) return path.resolve(override);
  if (process.platform === "win32") {
    const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
    return path.join(localAppData, "JingJiPrompts", "runtime.json");
  }
  return path.join(os.homedir(), ".jingji-prompts", "runtime.json");
}

export function isLoopbackUrl(rawUrl) {
  try {
    const u = new URL(String(rawUrl || "").trim());
    if (u.protocol !== "http:") return false;
    const h = u.hostname.toLowerCase();
    return h === "127.0.0.1" || h === "localhost" || h === "::1" || h === "[::1]";
  } catch {
    return false;
  }
}

export function writeRuntimeInfo({ url, host = "127.0.0.1", port, mode = "local", dataDir = "" }) {
  if (mode === "online") return null;
  if (!isLoopbackUrl(url)) return null;
  const filePath = getRuntimeFilePath();
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const payload = {
      url: String(url).replace(/\/+$/, ""),
      host: String(host || "127.0.0.1"),
      port: Number(port || 0),
      mode: String(mode || "local"),
      pid: process.pid,
      dataDir: String(dataDir || ""),
      startedAt: new Date().toISOString(),
    };
    const tmpPath = `${filePath}.${process.pid}.tmp`;
    fs.writeFileSync(tmpPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
    fs.renameSync(tmpPath, filePath);
    return filePath;
  } catch {
    return null;
  }
}

export function readRuntimeInfo() {
  const filePath = getRuntimeFilePath();
  try {
    if (!fs.existsSync(filePath)) return null;
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
    if (!parsed || typeof parsed !== "object" || !isLoopbackUrl(parsed.url)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function removeRuntimeInfo() {
  const filePath = getRuntimeFilePath();
  try {
    if (!fs.existsSync(filePath)) return;
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
    if (parsed && Number(parsed.pid) === process.pid) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // ignore cleanup errors
  }
}
