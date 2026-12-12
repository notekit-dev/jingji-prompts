import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const PROJECT_ROOT = path.resolve(__dirname, "..");

export function parseDotEnv(filePath) {
  const out = {};
  if (!fs.existsSync(filePath)) return out;
  const raw = fs.readFileSync(filePath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

export function ensureAppSecret(secretPath) {
  fs.mkdirSync(path.dirname(secretPath), { recursive: true });
  if (fs.existsSync(secretPath)) {
    const raw = fs.readFileSync(secretPath, "utf8").trim();
    if (/^[0-9a-f]{64}$/i.test(raw)) return Buffer.from(raw, "hex");
  }
  const buf = crypto.randomBytes(32);
  fs.writeFileSync(secretPath, buf.toString("hex") + "\n", { mode: 0o600 });
  return buf;
}

function normalizeOrigin(raw) {
  const s = String(raw || "").trim().replace(/\/+$/, "");
  if (!s) return "";
  try {
    const u = new URL(s);
    if (u.protocol !== "http:" && u.protocol !== "https:") return "";
    return `${u.protocol}//${u.host}${u.pathname === "/" ? "" : u.pathname.replace(/\/+$/, "")}`;
  } catch {
    return "";
  }
}

export function loadConfig(overrides = {}) {
  const lockedMode = typeof __JINGJI_LOCKED_MODE__ !== "undefined" ? String(__JINGJI_LOCKED_MODE__ || "").trim().toLowerCase() : "";
  const lockedAuthOrigin =
    typeof __JINGJI_LOCKED_AUTH_ORIGIN__ !== "undefined" ? normalizeOrigin(__JINGJI_LOCKED_AUTH_ORIGIN__) : "";
  const lockedOfficialSiteUrl =
    typeof __JINGJI_OFFICIAL_SITE_URL__ !== "undefined" ? normalizeOrigin(__JINGJI_OFFICIAL_SITE_URL__) : "";
  const desktopBuild = typeof __JINGJI_DESKTOP_BUILD__ !== "undefined" ? Boolean(__JINGJI_DESKTOP_BUILD__) : false;

  const rootDir = overrides.rootDir ? path.resolve(overrides.rootDir) : PROJECT_ROOT;
  const fileEnv = overrides.skipDotEnv || desktopBuild ? {} : parseDotEnv(path.join(rootDir, ".env"));
  const env = { ...fileEnv, ...process.env, ...(overrides.env || {}) };

  const modeRaw = lockedMode || String(overrides.mode ?? env.APP_MODE ?? "local").trim().toLowerCase();
  const mode = modeRaw === "online" ? "online" : modeRaw === "desktop" ? "desktop" : "local";

  const host = mode === "desktop" && desktopBuild ? "127.0.0.1" : String(overrides.host ?? env.HOST ?? "127.0.0.1").trim() || "127.0.0.1";
  const portNum = Number(overrides.port ?? env.PORT ?? 8787);
  const port = Number.isInteger(portNum) && portNum >= 0 && portNum <= 65535 ? portNum : 8787;

  const dataDirRaw = String(overrides.dataDir ?? env.DATA_DIR ?? "./data").trim() || "./data";
  const dataDir = path.isAbsolute(dataDirRaw) ? dataDirRaw : path.resolve(rootDir, dataDirRaw);
  const mediaDir = path.join(dataDir, "media");
  const dbPath = path.join(dataDir, "jingji.sqlite");
  const secretPath = path.join(dataDir, ".secret");

  fs.mkdirSync(mediaDir, { recursive: true });
  const appSecret = overrides.appSecret
    ? Buffer.from(overrides.appSecret)
    : ensureAppSecret(secretPath);

  const adminRaw = String(overrides.adminEmails ?? env.ADMIN_EMAILS ?? "");
  const adminEmails = new Set(
    adminRaw
      .split(/[,;\s]+/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );

  const maxSessionsRaw = Number(overrides.maxSessionsPerUser ?? env.MAX_SESSIONS_PER_USER ?? 2);
  const maxSessionsPerUser = Number.isInteger(maxSessionsRaw) && maxSessionsRaw >= 1 && maxSessionsRaw <= 20 ? maxSessionsRaw : 2;

  const ttlDaysRaw = Number(overrides.sessionTtlDays ?? env.SESSION_TTL_DAYS ?? 30);
  const sessionTtlDays = Number.isFinite(ttlDaysRaw) && ttlDaysRaw >= 1 && ttlDaysRaw <= 365 ? ttlDaysRaw : 30;

  const authServerUrl = lockedAuthOrigin || normalizeOrigin(overrides.authServerUrl ?? env.AUTH_SERVER_URL ?? "");
  const siteUrl = String(overrides.siteUrl ?? env.SITE_URL ?? "").trim();
  const officialSiteUrl =
    lockedOfficialSiteUrl ||
    normalizeOrigin(overrides.officialSiteUrl ?? env.OFFICIAL_SITE_URL ?? "") ||
    authServerUrl ||
    normalizeOrigin(siteUrl);

  const graceHoursRaw = desktopBuild ? 72 : Number(overrides.desktopGraceHours ?? env.DESKTOP_OFFLINE_GRACE_HOURS ?? 72);
  const desktopGraceHours = Number.isFinite(graceHoursRaw) && graceHoursRaw >= 0 && graceHoursRaw <= 168 ? graceHoursRaw : 72;
  const desktopGraceMs =
    !desktopBuild && Number.isFinite(Number(overrides.desktopGraceMs))
      ? Math.max(0, Number(overrides.desktopGraceMs))
      : Math.round(desktopGraceHours * 60 * 60 * 1000);

  const verifyIntervalRaw = desktopBuild ? 15 * 60 * 1000 : Number(overrides.desktopVerifyIntervalMs ?? 15 * 60 * 1000);
  const desktopVerifyIntervalMs =
    Number.isFinite(verifyIntervalRaw) && verifyIntervalRaw >= 5000 ? Math.round(verifyIntervalRaw) : 15 * 60 * 1000;

  return {
    rootDir,
    publicDir: overrides.publicDir ? path.resolve(overrides.publicDir) : path.join(rootDir, "public"),
    mode,
    desktopBuild,
    authOriginLocked: Boolean(lockedAuthOrigin),
    authServerUrl,
    officialSiteUrl,
    desktopGraceMs,
    desktopVerifyIntervalMs,
    host,
    port,
    dataDir,
    mediaDir,
    dbPath,
    appSecret,
    adminEmails,
    maxSessionsPerUser,
    sessionTtlMs: Math.round(sessionTtlDays * 24 * 60 * 60 * 1000),
    siteName: String(overrides.siteName ?? env.SITE_NAME ?? "镜集 · 提示词设定库").trim(),
    siteUrl,
    supportEmail: String(overrides.supportEmail ?? env.SUPPORT_EMAIL ?? "support@example.cn").trim(),
    icpRecord: String(overrides.icpRecord ?? env.ICP_RECORD ?? "").trim(),
    yirEnvApiKey: String(overrides.yirApiKey ?? env.YIR_API_KEY ?? "").trim(),
    yirBaseUrl: String(overrides.yirBaseUrl ?? env.YIR_BASE_URL ?? "https://gateway.yir.ai/v1").trim(),
    llmEnvApiKey: String(overrides.llmApiKey ?? env.RUNNINGHUB_API_KEY ?? env.LLM_API_KEY ?? "").trim(),
    llmBaseUrl: String(overrides.llmBaseUrl ?? env.LLM_BASE_URL ?? "https://llm.runninghub.ai/v1").trim(),
    cookieSecure: String(overrides.cookieSecure ?? env.COOKIE_SECURE ?? "0") === "1",
    devLogOtp: desktopBuild ? false : String(overrides.devLogOtp ?? env.DEV_LOG_OTP ?? "0") === "1",
    resend: {
      apiKey: String(overrides.resendApiKey ?? env.RESEND_API_KEY ?? "").trim(),
      from: String(overrides.resendFrom ?? env.RESEND_FROM ?? env.SMTP_FROM ?? "").trim(),
      replyTo: String(overrides.resendReplyTo ?? env.RESEND_REPLY_TO ?? "").trim(),
    },
    smtp: {
      host: String(overrides.smtpHost ?? env.SMTP_HOST ?? "").trim(),
      port: Number(overrides.smtpPort ?? env.SMTP_PORT ?? 465) || 465,
      secure: String(overrides.smtpSecure ?? env.SMTP_SECURE ?? "1") !== "0",
      user: String(overrides.smtpUser ?? env.SMTP_USER ?? "").trim(),
      pass: String(overrides.smtpPass ?? env.SMTP_PASS ?? "").trim(),
      from: String(overrides.smtpFrom ?? env.SMTP_FROM ?? "").trim(),
    },
  };
}

export function encryptSecret(plainText, secretKey) {
  const text = String(plainText || "");
  if (!text) return "";
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", secretKey, iv);
  const enc = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("base64")}:${tag.toString("base64")}:${enc.toString("base64")}`;
}

export function decryptSecret(cipherText, secretKey) {
  const raw = String(cipherText || "");
  if (!raw) return "";
  const parts = raw.split(":");
  if (parts.length !== 4 || parts[0] !== "v1") return "";
  try {
    const iv = Buffer.from(parts[1], "base64");
    const tag = Buffer.from(parts[2], "base64");
    const enc = Buffer.from(parts[3], "base64");
    const decipher = crypto.createDecipheriv("aes-256-gcm", secretKey, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(enc), decipher.final()]).toString("utf8");
  } catch {
    return "";
  }
}

export function hmacHex(value, secretKey, purpose = "") {
  return crypto
    .createHmac("sha256", secretKey)
    .update(`${purpose}:${String(value || "")}`)
    .digest("hex");
}

export function maskApiKey(key) {
  const s = String(key || "").trim();
  if (!s) return "";
  if (s.length <= 8) return "****";
  return `${s.slice(0, 4)}****${s.slice(-4)}`;
}
