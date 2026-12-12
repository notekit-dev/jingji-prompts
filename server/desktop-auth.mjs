import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { decryptSecret, encryptSecret } from "./config.mjs";

const DESKTOP_USER_AGENT = `JingJiDesktop/2.0 (${
  process.platform === "win32" ? "Windows" : process.platform === "darwin" ? "macOS" : "Linux"
})`;
const REMOTE_TIMEOUT_MS = 10000;
const FRESH_RECHECK_WINDOW_MS = 30000;

let cachedMachineFingerprint = "";

function readWindowsMachineGuid() {
  if (process.platform !== "win32") return "";
  try {
    const out = execFileSync(
      "reg",
      ["query", "HKLM\\SOFTWARE\\Microsoft\\Cryptography", "/v", "MachineGuid"],
      { encoding: "utf8", windowsHide: true, timeout: 2500, stdio: ["ignore", "pipe", "ignore"] }
    );
    const m = out.match(/MachineGuid\s+REG_SZ\s+([A-Za-z0-9-]+)/i);
    return m ? m[1].trim().toLowerCase() : "";
  } catch {
    return "";
  }
}

function getMachineFingerprint() {
  if (cachedMachineFingerprint) return cachedMachineFingerprint;
  const parts = [
    readWindowsMachineGuid(),
    process.platform,
    process.arch,
    os.hostname(),
    (() => {
      try {
        return os.userInfo().username || "";
      } catch {
        return "";
      }
    })(),
    os.cpus()?.[0]?.model || "",
  ];
  cachedMachineFingerprint = crypto.createHash("sha256").update(parts.join("|")).digest("hex");
  return cachedMachineFingerprint;
}

function deriveDeviceSessionKey(appSecret) {
  return crypto
    .createHash("sha256")
    .update(Buffer.isBuffer(appSecret) ? appSecret : Buffer.from(String(appSecret || "")))
    .update(":desktop-session-v1:")
    .update(getMachineFingerprint())
    .digest();
}

export function createDesktopAuthService(config, { fetchImpl = fetch } = {}) {
  const sessionPath = path.join(config.dataDir, ".desktop-session");
  const sessionKey = deriveDeviceSessionKey(config.appSecret);

  let state = {
    token: "",
    user: null,
    verifiedAt: 0,
    expiresAt: 0,
    authOrigin: "",
    offline: false,
    reason: "",
    officialSiteUrl: config.officialSiteUrl || config.authServerUrl || "",
  };

  let inFlightVerify = null;
  let periodicTimer = null;

  function assertAuthOriginReady() {
    const origin = String(config.authServerUrl || "").trim().replace(/\/+$/, "");
    if (!origin) {
      const err = new Error("未配置官网认证服务器地址，无法完成邮箱登录");
      err.status = 503;
      err.code = "AUTH_ORIGIN_MISSING";
      throw err;
    }
    if (config.desktopBuild && !origin.startsWith("https://")) {
      const err = new Error("正式桌面版仅允许连接 HTTPS 官网认证服务");
      err.status = 500;
      err.code = "AUTH_ORIGIN_INSECURE";
      throw err;
    }
    return origin;
  }

  function loadPersistedSession() {
    if (!fs.existsSync(sessionPath)) return;
    try {
      const raw = fs.readFileSync(sessionPath, "utf8").trim();
      const plain = decryptSecret(raw, sessionKey);
      if (!plain) {
        clearLocalSession("检测到登录凭证已失效或设备变更，请重新使用官网邮箱登录");
        return;
      }
      const parsed = JSON.parse(plain);
      const expectedOrigin = String(config.authServerUrl || "").trim().replace(/\/+$/, "");
      if (!parsed?.token || !parsed?.user || (expectedOrigin && parsed.authOrigin && parsed.authOrigin !== expectedOrigin)) {
        clearLocalSession("官网服务配置变更，请重新登录");
        return;
      }
      state = {
        token: String(parsed.token),
        user: parsed.user,
        verifiedAt: Number(parsed.verifiedAt || 0),
        expiresAt: Number(parsed.expiresAt || 0),
        authOrigin: String(parsed.authOrigin || expectedOrigin),
        offline: false,
        reason: "",
        officialSiteUrl: String(parsed.officialSiteUrl || config.officialSiteUrl || expectedOrigin),
      };
    } catch {
      clearLocalSession("本地登录凭证损坏，请重新使用官网邮箱登录");
    }
  }

  function savePersistedSession() {
    if (!state.token || !state.user) return;
    fs.mkdirSync(path.dirname(sessionPath), { recursive: true });
    const payload = JSON.stringify({
      token: state.token,
      user: state.user,
      verifiedAt: state.verifiedAt,
      expiresAt: state.expiresAt,
      authOrigin: state.authOrigin,
      officialSiteUrl: state.officialSiteUrl,
    });
    const encrypted = encryptSecret(payload, sessionKey);
    fs.writeFileSync(sessionPath, encrypted + "\n", { mode: 0o600 });
  }

  function clearLocalSession(reason = "") {
    state = {
      token: "",
      user: null,
      verifiedAt: 0,
      expiresAt: 0,
      authOrigin: String(config.authServerUrl || ""),
      offline: false,
      reason: String(reason || ""),
      officialSiteUrl: config.officialSiteUrl || config.authServerUrl || "",
    };
    try {
      if (fs.existsSync(sessionPath)) fs.unlinkSync(sessionPath);
    } catch {
      // ignore
    }
  }

  async function remoteRequest(pathname, { method = "GET", body, token = "", extraHeaders = {} } = {}) {
    const origin = assertAuthOriginReady();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REMOTE_TIMEOUT_MS);
    try {
      const headers = {
        "User-Agent": DESKTOP_USER_AGENT,
        "X-JingJi-Client": "desktop",
        Accept: "application/json",
        ...extraHeaders,
      };
      if (token) headers.Authorization = `Bearer ${token}`;
      let payload;
      if (body !== undefined) {
        headers["Content-Type"] = "application/json";
        payload = JSON.stringify(body);
      }
      const res = await fetchImpl(`${origin}${pathname}`, {
        method,
        headers,
        body: payload,
        signal: controller.signal,
      });
      let json = null;
      try {
        json = await res.json();
      } catch {
        json = null;
      }
      return { ok: res.ok, status: res.status, json };
    } finally {
      clearTimeout(timer);
    }
  }

  function computeGraceRemainingMs(now = Date.now()) {
    if (!state.token || !state.verifiedAt) return 0;
    const byGrace = state.verifiedAt + config.desktopGraceMs - now;
    const byExpiry = state.expiresAt ? state.expiresAt - now : byGrace;
    return Math.max(0, Math.min(byGrace, byExpiry));
  }

  function isAuthenticated() {
    if (!state.token || !state.user) return false;
    const now = Date.now();
    if (state.expiresAt && now >= state.expiresAt) return false;
    if (state.offline) {
      return computeGraceRemainingMs(now) > 0;
    }
    return true;
  }

  function getSnapshot() {
    const now = Date.now();
    const authed = isAuthenticated();
    return {
      authenticated: authed,
      user: authed ? state.user : null,
      offline: Boolean(state.offline),
      reason: authed ? "" : state.reason || "",
      verifiedAt: state.verifiedAt || 0,
      graceRemainingMs: authed ? computeGraceRemainingMs(now) : 0,
      authServerUrl: config.authServerUrl || "",
      officialSiteUrl: state.officialSiteUrl || config.officialSiteUrl || config.authServerUrl || "",
    };
  }

  async function requestOtp({ email, locale = "zh-CN" }) {
    let resp;
    try {
      resp = await remoteRequest("/api/v1/account/email-otp/request", {
        method: "POST",
        body: { email, locale },
      });
    } catch (err) {
      const e = new Error("无法连接官网认证服务器，请检查网络连接后重试");
      e.status = 502;
      e.code = "AUTH_UPSTREAM_UNREACHABLE";
      throw e;
    }
    if (!resp.ok || resp.json?.ok === false) {
      const e = new Error(resp.json?.message || resp.json?.error || `发送验证码失败（HTTP ${resp.status}）`);
      e.status = resp.status >= 400 && resp.status < 600 ? resp.status : 502;
      e.code = resp.json?.code || "OTP_REQUEST_FAILED";
      throw e;
    }
    return resp.json?.data || {};
  }

  async function verifyOtp({ email, code, locale = "zh-CN" }) {
    const origin = assertAuthOriginReady();
    let resp;
    try {
      resp = await remoteRequest("/api/v1/account/email-otp/verify", {
        method: "POST",
        body: { email, code, locale, client: "desktop" },
      });
    } catch {
      const e = new Error("无法连接官网认证服务器，请检查网络连接后重试");
      e.status = 502;
      e.code = "AUTH_UPSTREAM_UNREACHABLE";
      throw e;
    }
    if (!resp.ok || resp.json?.ok === false) {
      const e = new Error(resp.json?.message || resp.json?.error || `验证登录失败（HTTP ${resp.status}）`);
      e.status = resp.status >= 400 && resp.status < 600 ? resp.status : 400;
      e.code = resp.json?.code || "OTP_VERIFY_FAILED";
      throw e;
    }
    const data = resp.json?.data || {};
    if (!data.sessionToken || !data.user) {
      const e = new Error("官网服务器尚未升级桌面端登录接口，请先更新官网服务端代码");
      e.status = 502;
      e.code = "DESKTOP_TOKEN_MISSING";
      throw e;
    }
    const now = Date.now();
    state = {
      token: String(data.sessionToken),
      user: data.user,
      verifiedAt: now,
      expiresAt: Number(data.expiresAt || now + config.sessionTtlMs),
      authOrigin: origin,
      offline: false,
      reason: "",
      officialSiteUrl: String(data.officialSiteUrl || config.officialSiteUrl || origin),
    };
    savePersistedSession();
    return {
      user: state.user,
      isNewUser: Boolean(data.isNewUser),
      desktopAuth: getSnapshot(),
    };
  }

  async function verifyRemoteSession({ force = false } = {}) {
    if (!state.token || !state.user) {
      return getSnapshot();
    }
    const now = Date.now();
    if (!force && !state.offline && state.verifiedAt && now - state.verifiedAt < FRESH_RECHECK_WINDOW_MS) {
      return getSnapshot();
    }
    if (inFlightVerify) return inFlightVerify;

    inFlightVerify = (async () => {
      try {
        const resp = await remoteRequest("/api/v1/desktop/auth/status", {
          method: "GET",
          token: state.token,
        });
        if (resp.ok && resp.json?.ok !== false && resp.json?.data?.active && resp.json?.data?.user) {
          const d = resp.json.data;
          state.user = d.user;
          state.verifiedAt = Date.now();
          state.offline = false;
          state.reason = "";
          if (d.officialSiteUrl) state.officialSiteUrl = String(d.officialSiteUrl);
          savePersistedSession();
          return getSnapshot();
        }
        if (resp.status === 401 || resp.status === 403) {
          const msg =
            resp.json?.message ||
            resp.json?.error ||
            "当前官网账号已停用、登录已过期或超出设备上限被下线，请重新登录";
          clearLocalSession(msg);
          return getSnapshot();
        }
        // Treat unexpected 5xx as transient upstream failure and evaluate offline grace
        throw new Error(`HTTP ${resp.status}`);
      } catch {
        const current = Date.now();
        const remaining = computeGraceRemainingMs(current);
        state.offline = true;
        if (remaining > 0) {
          state.reason = "";
        } else {
          state.reason = "无法连接官网且离线宽限期已过，请联网后重新验证账号";
        }
        return getSnapshot();
      } finally {
        inFlightVerify = null;
      }
    })();

    return inFlightVerify;
  }

  async function logout() {
    const token = state.token;
    clearLocalSession("");
    if (token && config.authServerUrl) {
      try {
        await remoteRequest("/api/v1/account/logout", {
          method: "POST",
          token,
        });
      } catch {
        // best-effort remote logout
      }
    }
    return { loggedOut: true };
  }

  function startBackgroundChecks() {
    if (periodicTimer) return;
    if (state.token) {
      verifyRemoteSession({ force: true }).catch(() => {});
    }
    periodicTimer = setInterval(() => {
      if (state.token) {
        verifyRemoteSession({ force: true }).catch(() => {});
      }
    }, config.desktopVerifyIntervalMs);
    periodicTimer.unref?.();
  }

  function stopBackgroundChecks() {
    if (periodicTimer) {
      clearInterval(periodicTimer);
      periodicTimer = null;
    }
  }

  loadPersistedSession();

  return {
    getSnapshot,
    isAuthenticated,
    requestOtp,
    verifyOtp,
    verifyRemoteSession,
    logout,
    startBackgroundChecks,
    stopBackgroundChecks,
  };
}
