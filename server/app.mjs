import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { loadConfig } from "./config.mjs";
import { createStore } from "./db.mjs";
import { createAiService } from "./ai.mjs";
import {
  extractMultipartFileBuffer,
  resolveImageRef,
  resolveMediaFile,
  saveImageBuffer,
} from "./media.mjs";
import {
  buildExportLookbookHtml,
  buildExportPromptTxt,
  buildZipBuffer,
  sanitizeZipSegment,
} from "./zip-writer.mjs";

const SESSION_COOKIE = "jj_session";
const GUEST_COOKIE = "jj_guest_id";
const GUEST_COOKIE_RE = /^[a-f0-9]{24,64}$/;
const GUEST_LIKE_WINDOW_MS = 10 * 60 * 1000;
const GUEST_LIKE_MAX_PER_IP = 30;
const GUEST_LIKE_IP_ENTRY_WINDOW_MS = 24 * 60 * 60 * 1000;
const GUEST_LIKE_MAX_COOKIES_PER_IP_ENTRY = 3;
const MAX_JSON_BYTES = 2 * 1024 * 1024;
const MAX_UPLOAD_BYTES = 16 * 1024 * 1024;

const MIME_MAP = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".mp4": "video/mp4",
};

const REGISTRATION_RULES = {
  version: "2026-12",
  title: { zh: "使用声明与安全合规规范", en: "Usage Declaration & Safety Rules" },
  sections: [
    {
      key: "free-service",
      important: true,
      title: { zh: "1. 公开精选免费查阅与站内无交易说明", en: "1. Free Public Showcase & No On-Site Billing" },
      summary: {
        zh: "本站公开区长期免登录免费开放 100+ 精选设定，且每期更新内容都会同步免费上架；完整词库与提示词工作台面向登录成员开放。本站不提供任何站内在线充值、交易结算、积分购买或付费订阅功能。",
        en: "100+ curated presets and every new update are free to browse without login; the full catalog and Prompt Studio are open to signed-in members. This site offers no on-site top-ups, checkout, or subscriptions.",
      },
      details: {
        zh: "未登录游客可直接浏览公开精选、点赞互动、切换版式与一键复制完整提示词；登录成员可查阅完整词库、收藏并使用提示词工作台。",
        en: "Guests can freely browse, like, switch layouts, and copy prompts in the public showcase; signed-in members unlock the full library, favorites, and Prompt Studio.",
      },
    },
    {
      key: "email-otp",
      important: true,
      title: { zh: "2. 邮箱验证码免密登录与设备上限", en: "2. Passwordless Email Login & Device Limit" },
      summary: {
        zh: "使用 6 位邮箱验证码登录，首次验证成功后自动创建账号，同一邮箱最多同时保持 2 台设备在线。",
        en: "Sign in with a 6-digit email code. Your first sign-in creates your account (up to 2 concurrent devices).",
      },
      details: {
        zh: "验证码仅限本人登录使用，请勿转发或用于自动化批量抓取。",
        en: "Keep your email verification code private; scraping or reselling access is prohibited.",
      },
    },
    {
      key: "sfw-original",
      important: false,
      title: { zh: "3. 原创与全年龄安全合规（SFW）", en: "3. Original & Strictly SFW Policy" },
      summary: {
        zh: "本站仅收录原创全年龄合规设定，无公开社区发帖与评论功能。请勿将站内内容打包倒卖或用于违法违规、低俗不当及侵权用途。",
        en: "All curated entries are original and strictly SFW with no public community posting. Do not scrape, resell, or use prompts for unlawful or unsafe material.",
      },
      details: {
        zh: "如发现恶意抓取或违规滥用行为，管理员有权停用对应账号并失效关联会话。",
        en: "Accounts engaged in scraping or abuse may be disabled by the administrator.",
      },
    },
  ],
};

function buildGuestShowcase() {
  const mk = (id, title, category, theme, style, model, modelVersion, imgAsset, summary, extraMeta = {}) => ({
    id,
    redacted: true,
    title,
    category,
    body: "",
    summary,
    meta: { theme, style, model, modelVersion, summary, aspectRatio: "16:9", ...extraMeta },
    images: [resolveImageRef(imgAsset)].filter(Boolean),
    moderationStatus: "approved",
    published: true,
    likesCount: 0,
    likedByMe: false,
    favoritedByMe: false,
    authorUsername: "studio",
    revision: 1,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
  return [
    mk("guest-01", "青岚剑宗 · 冰蓝仙门少年", "character", "古风仙侠", "半写实国漫", "GPT", "GPT Image 2.5", "asset:multiview-character-sheet.webp", "月白与浅冰蓝交领劲装，银边窄纹，清俊克制的剑门少年四视图角色设定。", { gender: "男", age: 16 }),
    mk("guest-02", "玄鳞霜角兽 · 山海四足异兽", "monster", "山海志怪", "东方神话厚涂", "GPT", "GPT Image 2.6", "asset:multiview-monster-four.webp", "墨青玄鳞覆背、冰晶分叉古角的大型四足灵兽四视图解剖设定。", { bodyType: "四足猛兽", sizeTier: "大型巨兽" }),
    mk("guest-03", "复古学院风 · 材质拆解设定板", "character", "现代都市", "真人写实", "NanoBanana", "Nano Banana 2", "asset:multiview-character-breakdown.webp", "米白粗针织开衫与深棕百褶裙，含衣料局部与配饰拆解的写实定妆设定板。", { gender: "女", age: 21 }),
    mk("guest-04", "赤岩骨甲魔 · 细节拆解怪物设定", "monster", "暗黑奇幻", "电影写实生物", "NanoBanana", "Nano Banana Pro", "asset:multiview-monster-breakdown.webp", "火山玄武岩外骨骼与熔岩裂隙微光，附头骨、利爪、背甲局部拆解的影视级怪物卡。", { bodyType: "人形重甲魔物", sizeTier: "重型领主" }),
    mk("guest-05", "七视图高精度角色脸模设定", "character", "古风仙侠", "半写实国漫", "GPT", "GPT Image 2.5", "asset:multiview-character-seven.webp", "四视角面部特写与全身三视图联动，适合高精度角色脸模一致性定妆。", { gender: "女" }),
    mk("guest-06", "异兽头部三视角 + 全身比例设定", "monster", "暗黑奇幻", "电影写实生物", "GPT", "GPT Image 2.6", "asset:multiview-monster-head-three.webp", "正侧斜三角度头雕特写配标准全身比例，直观展示生物骨相与体态结构。", { bodyType: "四足猛兽" }),
  ];
}

function parseCookies(header = "") {
  const out = {};
  for (const part of String(header || "").split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function makeCookieHeader(name, value, { maxAgeSec, secure, httpOnly = true } = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`, "Path=/", "SameSite=Lax"];
  if (httpOnly) parts.push("HttpOnly");
  if (secure) parts.push("Secure");
  if (typeof maxAgeSec === "number") parts.push(`Max-Age=${Math.max(0, Math.floor(maxAgeSec))}`);
  return parts.join("; ");
}

function readRawBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        const err = new Error("请求内容过大");
        err.status = 413;
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

async function readJsonBody(req) {
  const buf = await readRawBody(req, MAX_JSON_BYTES);
  if (!buf.length) return {};
  try {
    return JSON.parse(buf.toString("utf8"));
  } catch {
    const err = new Error("请求 JSON 格式无效");
    err.status = 400;
    throw err;
  }
}

function extractBearerToken(req) {
  const authHeader = String(req?.headers?.authorization || "").trim();
  if (!authHeader) return "";
  const m = authHeader.match(/^Bearer\s+([A-Za-z0-9._~+/=-]{16,256})$/i);
  return m ? m[1] : "";
}

function isLoopbackHost(hostHeader = "") {
  const raw = String(hostHeader || "").trim().toLowerCase();
  if (!raw) return true;
  if (raw === "localhost" || raw.startsWith("localhost:")) return true;
  if (raw === "127.0.0.1" || raw.startsWith("127.0.0.1:")) return true;
  if (raw === "[::1]" || raw.startsWith("[::1]:")) return true;
  return false;
}

function parseEmbeddedAssetsBundle(buf) {
  if (!buf || buf.byteLength < 8) return null;
  const view = Buffer.isBuffer(buf) ? buf : Buffer.from(buf);
  const headerLen = view.readUInt32BE(0);
  if (!headerLen || 4 + headerLen > view.byteLength) return null;
  const manifest = JSON.parse(view.subarray(4, 4 + headerLen).toString("utf8"));
  const dataStart = 4 + headerLen;
  const map = new Map();
  for (const [routePath, meta] of Object.entries(manifest || {})) {
    const start = dataStart + Number(meta.offset || 0);
    const len = Number(meta.length || 0);
    if (start < dataStart || start + len > view.byteLength) continue;
    map.set(routePath, {
      mime: String(meta.mime || "application/octet-stream"),
      body: view.subarray(start, start + len),
    });
  }
  return map.size > 0 ? map : null;
}

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "SAMEORIGIN",
    "Referrer-Policy": "same-origin",
    ...extraHeaders,
  });
  res.end(body);
}

export async function createApp(overrides = {}) {
  const config = loadConfig(overrides);
  const store = createStore(config.dbPath, { mode: config.mode });
  const ai = createAiService(store, config, { fetchImpl: overrides.fetchImpl || fetch });
  const embeddedAssets =
    overrides.embeddedAssets instanceof Map
      ? overrides.embeddedAssets
      : overrides.embeddedAssetsBundle
        ? parseEmbeddedAssetsBundle(overrides.embeddedAssetsBundle)
        : null;

  let auth = null;
  let analytics = null;
  let validClientAnalyticsEvents = null;
  const analyticsEventIpHits = new Map();
  /* ONLINE_ONLY_START */
  if (config.mode === "online") {
    const { createAuthService } = await import("./auth.mjs");
    auth = createAuthService(store, config, {
      mailTransport: overrides.mailTransport || null,
      fetchImpl: overrides.fetchImpl || fetch,
    });
    const analyticsMod = await import("./analytics.mjs");
    analytics = analyticsMod.createAnalyticsService(store.db, config);
    validClientAnalyticsEvents = analyticsMod.VALID_CLIENT_EVENTS;
  }
  /* ONLINE_ONLY_END */

  let desktopAuth = null;
  /* DESKTOP_ONLY_START */
  if (config.mode === "desktop") {
    if (typeof overrides.desktopAuthFactory === "function") {
      desktopAuth = overrides.desktopAuthFactory(config, { fetchImpl: overrides.fetchImpl || fetch });
    } else {
      const { createDesktopAuthService } = await import("./desktop-auth.mjs");
      desktopAuth = createDesktopAuthService(config, { fetchImpl: overrides.fetchImpl || fetch });
    }
  }
  /* DESKTOP_ONLY_END */

  const guestLikeIpHits = new Map();
  const guestLikeIpEntryMap = new Map();

  function getClientIp(req) {
    return (
      String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "")
        .split(",")[0]
        .trim() || "unknown"
    );
  }

  function hashGuestUserKey(guestId) {
    return `guest:${crypto.createHash("sha256").update(String(guestId)).digest("hex").slice(0, 32)}`;
  }

  function resolveGuestUserKey(req) {
    if (config.mode !== "online") return "";
    const cookies = parseCookies(req.headers.cookie);
    const raw = String(cookies[GUEST_COOKIE] || "").trim().toLowerCase();
    if (!GUEST_COOKIE_RE.test(raw)) return "";
    return hashGuestUserKey(raw);
  }

  function enforceGuestLikeGuard(req, entryId, guestUserKey, active) {
    const originHeader = String(req.headers.origin || "").trim();
    if (originHeader) {
      let originHost = "";
      try {
        originHost = new URL(originHeader).host;
      } catch {
        originHost = "";
      }
      const reqHost = String(req.headers.host || "").trim();
      if (!originHost || (reqHost && originHost !== reqHost)) {
        const err = new Error("跨站请求已被拦截，请在站内页面操作");
        err.status = 403;
        err.code = "CSRF_INVALID";
        throw err;
      }
    }

    const now = Date.now();
    const ip = getClientIp(req);

    // 1. Sliding window per-IP toggle rate limit
    if (guestLikeIpHits.size > 4000) {
      for (const [k, arr] of guestLikeIpHits) {
        const fresh = arr.filter((t) => now - t < GUEST_LIKE_WINDOW_MS);
        if (fresh.length) guestLikeIpHits.set(k, fresh);
        else guestLikeIpHits.delete(k);
      }
    }
    const recent = (guestLikeIpHits.get(ip) || []).filter((t) => now - t < GUEST_LIKE_WINDOW_MS);
    if (recent.length >= GUEST_LIKE_MAX_PER_IP) {
      const err = new Error("点赞操作过于频繁，请稍后再试或登录后继续");
      err.status = 429;
      err.code = "RATE_LIMITED";
      throw err;
    }
    recent.push(now);
    guestLikeIpHits.set(ip, recent);

    // 2. Per-(IP, entry) cap on distinct anonymous cookies to block cookie-clearing spam
    if (active) {
      if (guestLikeIpEntryMap.size > 8000) {
        for (const [k, m] of guestLikeIpEntryMap) {
          for (const [gk, ts] of m) {
            if (now - ts >= GUEST_LIKE_IP_ENTRY_WINDOW_MS) m.delete(gk);
          }
          if (m.size === 0) guestLikeIpEntryMap.delete(k);
        }
      }
      const pairKey = `${ip}|${entryId}`;
      let seen = guestLikeIpEntryMap.get(pairKey);
      if (!seen) {
        seen = new Map();
        guestLikeIpEntryMap.set(pairKey, seen);
      }
      for (const [gk, ts] of seen) {
        if (now - ts >= GUEST_LIKE_IP_ENTRY_WINDOW_MS) seen.delete(gk);
      }
      if (!seen.has(guestUserKey) && seen.size >= GUEST_LIKE_MAX_COOKIES_PER_IP_ENTRY) {
        const err = new Error("当前网络对该卡片的游客点赞已达上限，登录后可继续互动");
        err.status = 429;
        err.code = "RATE_LIMITED";
        throw err;
      }
      seen.set(guestUserKey, now);
    }
  }

  const guestDetailIpHits = new Map();
  const guestMediaIpHits = new Map();
  const GUEST_READ_WINDOW_MS = 5 * 60 * 1000;
  const GUEST_DETAIL_MAX_PER_IP = 90;
  const GUEST_ORIG_MEDIA_MAX_PER_IP = 120;

  function enforceGuestReadRateLimit(req, bucket, maxHits, message) {
    const now = Date.now();
    const ip = getClientIp(req);
    if (bucket.size > 4000) {
      for (const [k, arr] of bucket) {
        const fresh = arr.filter((t) => now - t < GUEST_READ_WINDOW_MS);
        if (fresh.length) bucket.set(k, fresh);
        else bucket.delete(k);
      }
    }
    const recent = (bucket.get(ip) || []).filter((t) => now - t < GUEST_READ_WINDOW_MS);
    if (recent.length >= maxHits) {
      const err = new Error(message);
      err.status = 429;
      err.code = "RATE_LIMITED";
      throw err;
    }
    recent.push(now);
    bucket.set(ip, recent);
  }

  function enrichEntry(entry) {
    if (!entry) return null;
    const images = (entry.imageIds || []).map((id) => resolveImageRef(id, store)).filter(Boolean);
    return { ...entry, images };
  }

  function enrichTask(task) {
    if (!task) return null;
    const output = { ...(task.output || {}) };
    const imgId = task.imageId || output.imageId || "";
    if (imgId) {
      output.image = resolveImageRef(imgId, store);
    }
    return { ...task, output };
  }

  const recipePreviewStates = new Map();

  function queueRecipePreviewRender(
    rec,
    { modelKey = "gpt-2", resolution = "1K", previewGender = "", previewAgeBand = "", previewSubjectNote = "" } = {}
  ) {
    const isChar = (rec?.subjectType || "character") === "character";
    const genderRuns =
      isChar && String(previewGender || "").trim() === "both"
        ? ["女", "男"]
        : [isChar ? String(previewGender || "").trim() : ""];

    const items = genderRuns.map((g) => {
      const previewBuilt = ai.buildRecipePreviewPrompt(rec, {
        previewGender: g,
        previewAgeBand,
        previewSubjectNote,
      });
      const tags = [g, isChar ? String(previewAgeBand || "").trim() : ""].filter(Boolean);
      const suffix = tags.length ? `（${tags.join("·")}）` : "";
      return {
        prompt: previewBuilt.prompt,
        title: `配方预览 · ${rec.labelZh}${suffix}`,
        aspectRatio: previewBuilt.aspectRatio || "16:9",
        resolution: String(resolution || "1K").toUpperCase(),
        layoutKey: previewBuilt.layoutId || "",
      };
    });

    const batch = ai.submitImageBatch({
      modelKey: String(modelKey || "gpt-2"),
      items,
    });
    const job = batch.jobs[0] || null;
    recipePreviewStates.set(rec.id, {
      status: "running",
      error: "",
      taskId: job?.id || "",
      updatedAt: Date.now(),
    });
    let remaining = batch.completions.length;
    let succeededCount = 0;
    let lastError = "";
    const finishOne = (failedMsg = "", taskId = "") => {
      remaining -= 1;
      if (failedMsg) lastError = failedMsg;
      if (remaining <= 0) {
        if (succeededCount > 0) {
          recipePreviewStates.delete(rec.id);
        } else {
          recipePreviewStates.set(rec.id, {
            status: "failed",
            error: String(lastError || "样图生成失败").slice(0, 240),
            taskId: taskId || job?.id || "",
            updatedAt: Date.now(),
          });
        }
      }
    };
    const wrapped = batch.completions.map((p) =>
      p
        .then((done) => {
          if (done?.status === "succeeded" && done.imageId) {
            succeededCount += 1;
            const latest = store.getRecipe(rec.id);
            if (latest) {
              const ids = [done.imageId, ...(latest.previewImageIds || []).filter((x) => x !== done.imageId)];
              store.updateRecipe(rec.id, { previewImageId: done.imageId, previewImageIds: ids });
            }
            finishOne("", done?.id || "");
          } else {
            finishOne(String(done?.errorMessage || "样图生成失败"), done?.id || "");
          }
        })
        .catch((err) => {
          finishOne(String(err?.message || "样图生成失败"), job?.id || "");
        })
    );
    trackPromises(wrapped);
    return batch;
  }

  function enrichRecipe(rec) {
    if (!rec) return null;
    const ids = Array.isArray(rec.previewImageIds) && rec.previewImageIds.length
      ? rec.previewImageIds
      : rec.previewImageId
        ? [rec.previewImageId]
        : [];
    const previewImages = ids
      .map((imageId) => {
        const ref = resolveImageRef(imageId, store);
        return ref ? { imageId, url: ref.url, originalUrl: ref.url, thumbUrl: ref.thumbUrl } : null;
      })
      .filter(Boolean);
    const cover = previewImages[0] || null;
    const previewState = recipePreviewStates.get(rec.id) || null;
    return {
      ...rec,
      previewImages,
      previewImageUrl: cover?.url || "",
      previewOriginalUrl: cover?.url || "",
      previewThumbUrl: cover?.thumbUrl || "",
      previewStatus: previewState?.status || "",
      previewError: previewState?.error || "",
      previewTaskId: previewState?.taskId || "",
    };
  }

  function enrichPart(part) {
    if (!part) return null;
    const ref = part.sourceImageId ? resolveImageRef(part.sourceImageId, store) : null;
    return {
      ...part,
      sourceThumbUrl: ref?.thumbUrl || ref?.url || "",
      sourceImageUrl: ref?.url || "",
    };
  }

  function getRequestContext(req) {
    if (config.mode === "local") {
      return {
        authenticated: true,
        viaBearer: false,
        userKey: "local",
        user: {
          id: 0,
          username: "local",
          email: "local",
          emailVerified: true,
          nickname: "本地创作者",
          role: "admin",
        },
        csrfToken: "",
        capabilities: {
          canManage: true,
          canGenerate: true,
          canManageInvites: false,
        },
      };
    }
    /* DESKTOP_ONLY_START */
    if (config.mode === "desktop") {
      const snap = desktopAuth ? desktopAuth.getSnapshot() : { authenticated: false, user: null, offline: false, reason: "" };
      if (!snap.authenticated || !snap.user) {
        return {
          authenticated: false,
          viaBearer: false,
          userKey: "",
          user: null,
          csrfToken: "",
          desktopAuth: snap,
          capabilities: {
            canManage: false,
            canGenerate: false,
            canManageInvites: false,
          },
        };
      }
      return {
        authenticated: true,
        viaBearer: false,
        userKey: "local",
        user: snap.user,
        csrfToken: "",
        desktopAuth: snap,
        capabilities: {
          canManage: true,
          canGenerate: true,
          canManageInvites: false,
        },
      };
    }
    /* DESKTOP_ONLY_END */
    /* ONLINE_ONLY_START */
    const bearer = extractBearerToken(req);
    const cookies = bearer ? {} : parseCookies(req.headers.cookie);
    const rawToken = bearer || cookies[SESSION_COOKIE] || "";
    const session = auth ? auth.resolveSession(rawToken) : null;
    if (!session) {
      return {
        authenticated: false,
        viaBearer: Boolean(bearer),
        userKey: "",
        user: null,
        csrfToken: "",
        capabilities: {
          canManage: false,
          canGenerate: false,
          canManageInvites: false,
        },
      };
    }
    const isAdmin = session.user.role === "admin";
    const isTrial = session.user.role === "trial";
    return {
      authenticated: true,
      viaBearer: Boolean(bearer),
      userKey: String(session.user.id),
      user: session.user,
      csrfToken: session.csrfToken,
      capabilities: {
        canManage: isAdmin,
        canGenerate: isAdmin || isTrial,
        canManageInvites: false,
        isTrial,
        guestPublicCatalogOnly: isTrial,
      },
    };
    /* ONLINE_ONLY_END */
  }

  function requireAuth(ctx) {
    if (!ctx.authenticated) {
      const err = new Error("请先使用邮箱验证码登录");
      err.status = 401;
      err.code = "AUTH_REQUIRED";
      throw err;
    }
  }

  function requireManage(ctx) {
    requireAuth(ctx);
    if (!ctx.capabilities.canManage) {
      const err = new Error("仅站长管理员可执行此操作");
      err.status = 403;
      err.code = "FORBIDDEN";
      throw err;
    }
  }

  function requireGenerate(ctx) {
    requireAuth(ctx);
    if (!ctx.capabilities.canGenerate) {
      const err = new Error("当前账号仅支持查阅、点赞收藏与工作台拼词复制");
      err.status = 403;
      err.code = "FORBIDDEN";
      throw err;
    }
  }

  function requireCsrf(req, ctx) {
    if (config.mode !== "online" || !ctx.authenticated || ctx.viaBearer) return;
    const header = String(req.headers["x-csrf-token"] || "");
    if (!header || header !== ctx.csrfToken) {
      const err = new Error("安全校验未通过，请刷新页面后重试");
      err.status = 403;
      err.code = "CSRF_INVALID";
      throw err;
    }
  }

  function renderIndexHtml(rawBuf) {
    const initialShell = config.mode === "online" ? "online" : "local";
    const html = rawBuf.toString("utf8").replace(/data-shell="(?:local|online)"/, `data-shell="${initialShell}"`);
    return Buffer.from(html, "utf8");
  }

  function serveStatic(req, res, pathname) {
    let rel = pathname === "/" ? "/index.html" : pathname;
    try {
      rel = decodeURIComponent(rel);
    } catch {
      res.writeHead(400);
      res.end("Bad Request");
      return;
    }
    const cleanRel = rel.replace(/^\/+/, "");
    const normalizedRel = cleanRel.replace(/\\/g, "/");
    if (config.mode !== "online" && (normalizedRel === "assets/online" || normalizedRel.startsWith("assets/online/"))) {
      res.writeHead(404);
      res.end("Not Found");
      return;
    }
    if (embeddedAssets) {
      const key = `/${cleanRel}`;
      const isHit = embeddedAssets.has(key);
      const resolvedKey = isHit ? key : "/index.html";
      const hit = embeddedAssets.get(resolvedKey);
      if (!hit) {
        res.writeHead(404);
        res.end("Not Found");
        return;
      }
      const ext = path.extname(resolvedKey).toLowerCase();
      const body = resolvedKey === "/index.html" ? renderIndexHtml(hit.body) : hit.body;
      const cacheHeader = ext === ".webp" || ext === ".png" || ext === ".jpg" ? "public, max-age=86400" : "no-cache";
      res.writeHead(200, {
        "Content-Type": hit.mime,
        "Content-Length": body.byteLength,
        "Cache-Control": cacheHeader,
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "SAMEORIGIN",
        "Referrer-Policy": "same-origin",
      });
      res.end(body);
      return;
    }
    const target = path.resolve(config.publicDir, cleanRel);
    const root = path.resolve(config.publicDir);
    if (target !== root && !target.startsWith(root + path.sep)) {
      res.writeHead(403);
      res.end("Forbidden");
      return;
    }
    let filePath = target;
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      if (normalizedRel === "assets" || normalizedRel.startsWith("assets/")) {
        res.writeHead(404);
        res.end("Not Found");
        return;
      }
      filePath = path.join(root, "index.html");
    }
    const ext = path.extname(filePath).toLowerCase();
    const mime = MIME_MAP[ext] || "application/octet-stream";
    const cacheHeader =
      ext === ".webp" || ext === ".png" || ext === ".jpg" || ext === ".jpeg" || ext === ".mp4"
        ? "public, max-age=86400"
        : "no-cache";
    const isHead = (req.method || "GET").toUpperCase() === "HEAD";
    if (path.basename(filePath).toLowerCase() === "index.html") {
      const body = renderIndexHtml(fs.readFileSync(filePath));
      res.writeHead(200, {
        "Content-Type": mime,
        "Content-Length": body.byteLength,
        "Cache-Control": cacheHeader,
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "SAMEORIGIN",
        "Referrer-Policy": "same-origin",
      });
      res.end(isHead ? undefined : body);
      return;
    }
    const stat = fs.statSync(filePath);
    const totalSize = stat.size;
    const rangeHeader = String(req.headers.range || "");
    if (rangeHeader && /^bytes=\d*-\d*$/i.test(rangeHeader.trim())) {
      const [, startRaw, endRaw] = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim()) || [];
      let start = startRaw ? Number(startRaw) : 0;
      let end = endRaw ? Number(endRaw) : totalSize - 1;
      if (!startRaw && endRaw) {
        const suffixLen = Number(endRaw);
        start = Math.max(0, totalSize - suffixLen);
        end = totalSize - 1;
      }
      if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start || start >= totalSize) {
        res.writeHead(416, {
          "Content-Range": `bytes */${totalSize}`,
          "Accept-Ranges": "bytes",
        });
        res.end();
        return;
      }
      end = Math.min(end, totalSize - 1);
      res.writeHead(206, {
        "Content-Type": mime,
        "Content-Range": `bytes ${start}-${end}/${totalSize}`,
        "Accept-Ranges": "bytes",
        "Content-Length": end - start + 1,
        "Cache-Control": cacheHeader,
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "SAMEORIGIN",
        "Referrer-Policy": "same-origin",
      });
      if (isHead) {
        res.end();
        return;
      }
      fs.createReadStream(filePath, { start, end }).pipe(res);
      return;
    }
    res.writeHead(200, {
      "Content-Type": mime,
      "Content-Length": totalSize,
      "Accept-Ranges": "bytes",
      "Cache-Control": cacheHeader,
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "SAMEORIGIN",
      "Referrer-Policy": "same-origin",
    });
    if (isHead) {
      res.end();
      return;
    }
    fs.createReadStream(filePath).pipe(res);
  }

  const pendingTasks = new Set();

  function trackPromises(promises) {
    for (const p of promises || []) {
      pendingTasks.add(p);
      p.finally(() => pendingTasks.delete(p));
    }
  }

  async function handleApi(req, res, url) {
    const method = (req.method || "GET").toUpperCase();
    const pathname = url.pathname;
    const ctx = getRequestContext(req);
    const isMutating = method !== "GET" && method !== "HEAD";

    // Health check
    if (pathname === "/api/health" && method === "GET") {
      return sendJson(res, 200, { ok: true, mode: config.mode, siteName: config.siteName });
    }

    // Account session & registration rules (works across local, online & desktop modes)
    if (pathname === "/api/v1/account/session" && method === "GET") {
      /* DESKTOP_ONLY_START */
      if (config.mode === "desktop" && desktopAuth) {
        const forceVerify = url.searchParams.get("verify") === "1";
        await desktopAuth.verifyRemoteSession({ force: forceVerify });
        const freshCtx = getRequestContext(req);
        return sendJson(res, 200, {
          ok: true,
          data: {
            mode: config.mode,
            siteName: config.siteName,
            supportEmail: config.supportEmail,
            icpRecord: config.icpRecord,
            officialSiteUrl: freshCtx.desktopAuth?.officialSiteUrl || config.officialSiteUrl || "",
            desktopAuth: freshCtx.desktopAuth || null,
            capabilities: freshCtx.capabilities,
            user: freshCtx.user,
            csrf: "",
          },
        });
      }
      /* DESKTOP_ONLY_END */
      return sendJson(res, 200, {
        ok: true,
        data: {
          mode: config.mode,
          siteName: config.siteName,
          supportEmail: config.supportEmail,
          icpRecord: config.icpRecord,
          officialSiteUrl: config.officialSiteUrl || config.siteUrl || "",
          capabilities: ctx.capabilities,
          user: ctx.user,
          csrf: ctx.csrfToken,
        },
      });
    }

    if (pathname === "/api/v1/account/registration-rules" && method === "GET") {
      return sendJson(res, 200, { ok: true, data: REGISTRATION_RULES });
    }

    /* DESKTOP_ONLY_START */
    if (config.mode === "desktop" && desktopAuth) {
      if (pathname === "/api/v1/account/email-otp/request" && method === "POST") {
        const body = await readJsonBody(req);
        const result = await desktopAuth.requestOtp({ email: body.email, locale: body.locale });
        return sendJson(res, 200, { ok: true, data: result });
      }
      if (pathname === "/api/v1/account/email-otp/verify" && method === "POST") {
        const body = await readJsonBody(req);
        const result = await desktopAuth.verifyOtp({
          email: body.email,
          code: body.code,
          locale: body.locale,
        });
        return sendJson(res, 200, {
          ok: true,
          data: {
            user: result.user,
            csrf: "",
            isNewUser: result.isNewUser,
            officialSiteUrl: result.desktopAuth?.officialSiteUrl || config.officialSiteUrl || "",
            desktopAuth: result.desktopAuth,
            capabilities: {
              canManage: true,
              canGenerate: true,
              canManageInvites: false,
            },
          },
        });
      }
      if (pathname === "/api/v1/account/logout" && method === "POST") {
        const result = await desktopAuth.logout();
        return sendJson(res, 200, { ok: true, data: result });
      }
      if (pathname === "/api/v1/desktop/auth/recheck" && method === "POST") {
        const snap = await desktopAuth.verifyRemoteSession({ force: true });
        return sendJson(res, 200, {
          ok: true,
          data: {
            authenticated: snap.authenticated,
            user: snap.user,
            desktopAuth: snap,
            officialSiteUrl: snap.officialSiteUrl || config.officialSiteUrl || "",
            capabilities: snap.authenticated
              ? { canManage: true, canGenerate: true, canManageInvites: false }
              : { canManage: false, canGenerate: false, canManageInvites: false },
          },
        });
      }
    }
    /* DESKTOP_ONLY_END */

    /* ONLINE_ONLY_START */
    if (config.mode === "online") {
      if (pathname === "/api/v1/desktop/auth/status" && method === "GET") {
        if (!ctx.authenticated || !ctx.user || ctx.user.status !== "active") {
          return sendJson(res, 401, {
            ok: false,
            code: "SESSION_INVALID",
            message: "当前官网账号登录状态已失效或账号已停用，请重新登录",
            error: "当前官网账号登录状态已失效或账号已停用，请重新登录",
          });
        }
        return sendJson(res, 200, {
          ok: true,
          data: {
            active: true,
            user: ctx.user,
            serverTime: Date.now(),
            officialSiteUrl: config.officialSiteUrl || config.siteUrl || "",
          },
        });
      }
      if (pathname === "/api/v1/account/email-otp/request" && method === "POST") {
        const body = await readJsonBody(req);
        const result = await auth.sendOtp(body.email);
        return sendJson(res, 200, { ok: true, data: result });
      }
      if (pathname === "/api/v1/account/email-otp/verify" && method === "POST") {
        const body = await readJsonBody(req);
        const ip = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
        const result = auth.verifyOtpAndLogin({
          email: body.email,
          code: body.code,
          ip,
          userAgent: req.headers["user-agent"] || "",
        });
        const isAdmin = result.user.role === "admin";
        const isTrial = result.user.role === "trial";
        const isDesktopClient =
          String(req.headers["x-jingji-client"] || "").toLowerCase() === "desktop" || body.client === "desktop";
        const trialExpiresAt = isTrial && result.user.expiresAt > 0 ? result.user.expiresAt : 0;
        const effectiveExpiresAt = trialExpiresAt
          ? Math.min(Date.now() + config.sessionTtlMs, trialExpiresAt)
          : Date.now() + config.sessionTtlMs;
        const cookie = makeCookieHeader(SESSION_COOKIE, result.sessionToken, {
          maxAgeSec: Math.max(60, Math.round((effectiveExpiresAt - Date.now()) / 1000)),
          secure: config.cookieSecure,
        });
        const respData = {
          user: result.user,
          csrf: result.csrfToken,
          isNewUser: result.isNewUser,
          capabilities: {
            canManage: isAdmin,
            canGenerate: isAdmin || isTrial,
            canManageInvites: false,
            isTrial,
            guestPublicCatalogOnly: isTrial,
          },
        };
        if (isDesktopClient) {
          respData.sessionToken = result.sessionToken;
          respData.expiresAt = effectiveExpiresAt;
          respData.officialSiteUrl = config.officialSiteUrl || config.siteUrl || "";
        }
        if (analytics) {
          analytics.recordEvent({
            event: "login_success",
            ip,
            userAgent: req.headers["user-agent"] || "",
            userKey: String(result.user.id),
            isMember: true,
            siteHost: req.headers.host || config.siteUrl || "",
          });
        }
        return sendJson(
          res,
          200,
          {
            ok: true,
            data: respData,
          },
          isDesktopClient ? {} : { "Set-Cookie": cookie }
        );
      }
      if (pathname === "/api/v1/analytics/event" && method === "POST" && analytics) {
        const originHeader = String(req.headers.origin || "").trim();
        if (originHeader) {
          let originHost = "";
          try {
            originHost = new URL(originHeader).host;
          } catch {
            originHost = "";
          }
          const reqHost = String(req.headers.host || "").trim();
          if (!originHost || (reqHost && originHost !== reqHost)) {
            return sendJson(res, 403, { ok: false, code: "CSRF_INVALID", message: "跨站请求已拦截", error: "跨站请求已拦截" });
          }
        }
        const now = Date.now();
        const ip = getClientIp(req);
        if (analyticsEventIpHits.size > 4000) {
          for (const [k, arr] of analyticsEventIpHits) {
            const fresh = arr.filter((t) => now - t < 5 * 60 * 1000);
            if (fresh.length) analyticsEventIpHits.set(k, fresh);
            else analyticsEventIpHits.delete(k);
          }
        }
        const hits = (analyticsEventIpHits.get(ip) || []).filter((t) => now - t < 5 * 60 * 1000);
        if (hits.length >= 160) {
          return sendJson(res, 429, { ok: false, code: "RATE_LIMITED", message: "事件上报过于频繁", error: "事件上报过于频繁" });
        }
        hits.push(now);
        analyticsEventIpHits.set(ip, hits);

        const body = await readJsonBody(req);
        const ev = String(body.event || "").trim();
        if (!validClientAnalyticsEvents?.has(ev)) {
          return sendJson(res, 400, { ok: false, code: "INVALID_EVENT", message: "无效统计事件", error: "无效统计事件" });
        }
        const rec = analytics.recordEvent({
          event: ev,
          entryId: String(body.entryId || "").trim().slice(0, 80),
          fromParam: String(body.from || body.utmSource || "").trim().slice(0, 48),
          referrer: String(body.referrer || req.headers.referer || "").trim().slice(0, 500),
          userAgent: String(req.headers["user-agent"] || ""),
          ip,
          userKey: ctx.authenticated ? ctx.userKey : resolveGuestUserKey(req),
          isMember: Boolean(ctx.authenticated),
          siteHost: req.headers.host || config.siteUrl || "",
        });
        return sendJson(res, 200, { ok: true, data: rec });
      }
      if (pathname === "/api/v1/account/logout" && method === "POST") {
        requireCsrf(req, ctx);
        const bearer = extractBearerToken(req);
        const cookies = bearer ? {} : parseCookies(req.headers.cookie);
        auth.logout(bearer || cookies[SESSION_COOKIE]);
        const clearCookie = makeCookieHeader(SESSION_COOKIE, "", {
          maxAgeSec: 0,
          secure: config.cookieSecure,
        });
        return sendJson(
          res,
          200,
          { ok: true, data: { loggedOut: true } },
          bearer ? {} : { "Set-Cookie": clearCookie }
        );
      }
      if (pathname === "/api/v1/account/profile" && method === "PATCH") {
        requireAuth(ctx);
        requireCsrf(req, ctx);
        const body = await readJsonBody(req);
        const updated = auth.updateNickname(ctx.user.id, body.nickname);
        return sendJson(res, 200, { ok: true, data: { user: updated } });
      }
    }
    /* ONLINE_ONLY_END */

    if (isMutating) {
      requireCsrf(req, ctx);
    }

    // Media serving (protected in desktop mode; in online mode allows full members, or guest-public/own-task/published-recipe media for guests & trial users)
    if (pathname.startsWith("/api/media/") && method === "GET") {
      const id = decodeURIComponent(pathname.slice("/api/media/".length));
      if (!ctx.authenticated) {
        if (config.mode !== "online" || !store.isMediaGuestPublic(id)) {
          requireAuth(ctx);
        }
      } else if (config.mode === "online" && ctx.capabilities.guestPublicCatalogOnly) {
        const allowed =
          store.isMediaGuestPublic(id) ||
          store.isMediaOwnedByTaskUser(id, ctx.userKey) ||
          store.isMediaUsedByPublishedRecipe(id);
        if (!allowed) {
          return sendJson(res, 403, { ok: false, code: "TRIAL_CATALOG_RESTRICTED", message: "试用账号仅可查看公开精选与本人生成图，转为普通成员后可查看完整词库" });
        }
      }
      const variant = url.searchParams.get("variant") === "thumb" ? "thumb" : "original";
      if (!ctx.authenticated && config.mode === "online" && variant === "original") {
        enforceGuestReadRateLimit(
          req,
          guestMediaIpHits,
          GUEST_ORIG_MEDIA_MAX_PER_IP,
          "未登录高清原图请求过于频繁，请稍后再试或登录后浏览"
        );
      }
      const found = resolveMediaFile(store, config.mediaDir, id, { variant });
      if (!found) {
        return sendJson(res, 404, { ok: false, code: "NOT_FOUND", message: "图片不存在", error: "图片不存在" });
      }
      res.writeHead(200, {
        "Content-Type": found.mime,
        "Content-Length": found.sizeBytes,
        "Cache-Control": ctx.authenticated ? "private, max-age=604800" : "public, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      });
      fs.createReadStream(found.fullPath).pipe(res);
      return;
    }

    // ---------- PUBLIC / AUTHENTICATED PROMPTS CATALOG & STUDIO ----------

    /* DESKTOP_ONLY_START */
    if (config.mode === "desktop") {
      requireAuth(ctx);
    }
    /* DESKTOP_ONLY_END */

    if (pathname === "/api/v1/prompts/studio-config" && method === "GET") {
      const baseCfg = ai.getStudioConfig();
      const trialQuota = config.mode === "online" && ctx.capabilities.isTrial ? ctx.user?.trialQuota || null : null;
      return sendJson(res, 200, {
        ok: true,
        data: {
          ...baseCfg,
          trialQuota,
        },
      });
    }

    if (pathname === "/api/v1/prompts/yir/balance" && method === "GET") {
      requireManage(ctx);
      const forceRefresh = url.searchParams.get("refresh") === "1";
      const result = await ai.getYirBalance({ forceRefresh });
      return sendJson(res, 200, { ok: true, data: result });
    }

    if (pathname === "/api/v1/prompts/parts" && method === "GET") {
      if (config.mode === "online" && !ctx.authenticated) {
        return sendJson(res, 200, { ok: true, data: { character: {}, monster: {}, scene: {}, prop: {} } });
      }
      const grouped = store.getGroupedPublicParts({ includeDrafts: ctx.capabilities.canManage });
      const enrichGroup = (group) => {
        const out = {};
        for (const [slot, items] of Object.entries(group || {})) {
          out[slot] = (items || []).map(enrichPart);
        }
        return out;
      };
      return sendJson(res, 200, {
        ok: true,
        data: {
          character: enrichGroup(grouped.character),
          monster: enrichGroup(grouped.monster),
          scene: enrichGroup(grouped.scene),
          prop: enrichGroup(grouped.prop),
        },
      });
    }

    if (pathname === "/api/v1/prompts/recipes" && method === "GET") {
      if (config.mode === "online" && !ctx.authenticated) {
        return sendJson(res, 200, { ok: true, data: { items: [], managedSlugs: [] } });
      }
      const pub = store.listPublicRecipes();
      return sendJson(res, 200, {
        ok: true,
        data: {
          items: pub.items.map(enrichRecipe),
          managedSlugs: pub.managedSlugs,
        },
      });
    }

    if (pathname === "/api/v1/prompts/facets" && method === "GET") {
      if (!ctx.authenticated) {
        const gpCounts = store.countGuestPublicEntries();
        if (gpCounts.guestPublicCount > 0) {
          return sendJson(res, 200, {
            ok: true,
            data: store.getFacets({ includeDrafts: false, guestPublicOnly: true, userKey: "" }),
          });
        }
        return sendJson(res, 200, {
          ok: true,
          data: {
            categories: { character: 3, monster: 3 },
            favoritesCount: 0,
            guestPublicCount: 0,
            totalApprovedCount: gpCounts.totalApprovedCount,
            themes: ["古风仙侠", "现代都市", "山海志怪", "暗黑奇幻"],
            genders: ["男", "女"],
            ageBands: ["少年", "青年"],
            bodyTypes: ["四足猛兽", "人形重甲魔物"],
            sizeTiers: ["大型巨兽", "重型领主"],
            styles: ["半写实国漫", "真人写实", "东方神话厚涂", "电影写实生物"],
            models: ["GPT", "NanoBanana"],
            modelsByCategory: {
              character: ["GPT", "NanoBanana"],
              monster: ["GPT", "NanoBanana"],
            },
            modelVersions: ["GPT Image 2.5", "GPT Image 2.6", "Nano Banana 2", "Nano Banana Pro"],
            modelVersionsByModel: {
              GPT: ["GPT Image 2.5", "GPT Image 2.6"],
              NanoBanana: ["Nano Banana 2", "Nano Banana Pro"],
            },
            modelVersionsByCategoryModel: {
              character: { GPT: ["GPT Image 2.5"], NanoBanana: ["Nano Banana 2"] },
              monster: { GPT: ["GPT Image 2.6"], NanoBanana: ["Nano Banana Pro"] },
            },
          },
        });
      }
      return sendJson(res, 200, {
        ok: true,
        data: store.getFacets({
          includeDrafts: false,
          guestPublicOnly: Boolean(config.mode === "online" && ctx.capabilities.guestPublicCatalogOnly),
          userKey: ctx.userKey,
        }),
      });
    }

    if (pathname === "/api/v1/prompts/entries" && method === "GET") {
      if (!ctx.authenticated) {
        const gpCounts = store.countGuestPublicEntries();
        if (gpCounts.guestPublicCount > 0) {
          const params = Object.fromEntries(url.searchParams.entries());
          const guestUserKey = resolveGuestUserKey(req);
          const result = store.listEntries(params, guestUserKey, {
            includeDrafts: false,
            includePrompt: true,
            includePartStats: false,
            guestPublicOnly: true,
          });
          return sendJson(res, 200, {
            ok: true,
            data: {
              total: result.total,
              guestPublicCount: gpCounts.guestPublicCount,
              totalApprovedCount: gpCounts.totalApprovedCount,
              items: result.items.map(enrichEntry),
            },
          });
        }
        const showcase = buildGuestShowcase();
        const cat = url.searchParams.get("category") || "";
        const filtered = cat ? showcase.filter((x) => x.category === cat) : showcase;
        return sendJson(res, 200, { ok: true, data: { total: filtered.length, items: filtered } });
      }
      const params = Object.fromEntries(url.searchParams.entries());
      const includeDrafts = ctx.capabilities.canManage && params.moderationStatus === "pending";
      const trialPublicOnly = Boolean(config.mode === "online" && ctx.capabilities.guestPublicCatalogOnly);
      const result = store.listEntries(params, ctx.userKey, {
        includeDrafts,
        includePrompt: true,
        includePartStats: ctx.capabilities.canManage,
        guestPublicOnly: trialPublicOnly,
      });
      const gpCounts = trialPublicOnly ? store.countGuestPublicEntries() : null;
      return sendJson(res, 200, {
        ok: true,
        data: {
          total: result.total,
          ...(gpCounts ? { guestPublicCount: gpCounts.guestPublicCount, totalApprovedCount: gpCounts.totalApprovedCount } : {}),
          items: result.items.map(enrichEntry),
        },
      });
    }

    const reactMatch = pathname.match(/^\/api\/v1\/prompts\/entries\/([^/]+)\/reactions\/(like|favorite)$/);
    if (reactMatch && method === "PUT") {
      const entryId = decodeURIComponent(reactMatch[1]);
      const kind = reactMatch[2];
      if (!ctx.authenticated) {
        if (config.mode === "online" && kind === "like") {
          const pubItem = store.getEntry(entryId, "", { guestPublicOnly: true, includePrompt: false });
          if (pubItem) {
            const body = await readJsonBody(req);
            const active = Boolean(body.active);
            const cookies = parseCookies(req.headers.cookie);
            let rawGuestId = String(cookies[GUEST_COOKIE] || "").trim().toLowerCase();
            let setCookieHeader = "";
            if (!GUEST_COOKIE_RE.test(rawGuestId)) {
              rawGuestId = crypto.randomBytes(16).toString("hex");
              setCookieHeader = makeCookieHeader(GUEST_COOKIE, rawGuestId, {
                maxAgeSec: 180 * 86400,
                secure: config.cookieSecure,
              });
            }
            const guestUserKey = hashGuestUserKey(rawGuestId);
            enforceGuestLikeGuard(req, entryId, guestUserKey, active);
            const result = store.setReaction(entryId, guestUserKey, "like", active);
            if (active && analytics) {
              analytics.recordEvent({
                event: "guest_like",
                entryId,
                ip: getClientIp(req),
                userAgent: String(req.headers["user-agent"] || ""),
                userKey: guestUserKey,
                isMember: false,
                siteHost: req.headers.host || config.siteUrl || "",
              });
            }
            return sendJson(
              res,
              200,
              { ok: true, data: result },
              setCookieHeader ? { "Set-Cookie": setCookieHeader } : {}
            );
          }
        }
        requireAuth(ctx);
      }
      const body = await readJsonBody(req);
      const active = Boolean(body.active);
      const result = store.setReaction(entryId, ctx.userKey, kind, active);
      if (active && kind === "like" && analytics) {
        analytics.recordEvent({
          event: "member_like",
          entryId,
          ip: getClientIp(req),
          userAgent: String(req.headers["user-agent"] || ""),
          userKey: ctx.userKey,
          isMember: true,
          siteHost: req.headers.host || config.siteUrl || "",
        });
      }
      return sendJson(res, 200, { ok: true, data: result });
    }

    const singleEntryMatch = pathname.match(/^\/api\/v1\/prompts\/entries\/([^/]+)$/);
    if (singleEntryMatch && method === "GET") {
      const entryId = decodeURIComponent(singleEntryMatch[1]);
      if (!ctx.authenticated) {
        if (config.mode === "online") {
          enforceGuestReadRateLimit(
            req,
            guestDetailIpHits,
            GUEST_DETAIL_MAX_PER_IP,
            "未登录查看详情过于频繁，请稍后再试或登录后继续"
          );
          const pubItem = store.getEntry(entryId, resolveGuestUserKey(req), {
            guestPublicOnly: true,
            includePrompt: true,
          });
          if (pubItem) return sendJson(res, 200, { ok: true, data: enrichEntry(pubItem) });
        }
        requireAuth(ctx);
      }
      const item = store.getEntry(entryId, ctx.userKey, {
        includeDrafts: ctx.capabilities.canManage,
        includePartStats: ctx.capabilities.canManage,
        guestPublicOnly: Boolean(config.mode === "online" && ctx.capabilities.guestPublicCatalogOnly),
      });
      if (!item) return sendJson(res, 404, { ok: false, code: "NOT_FOUND", message: "条目不存在", error: "条目不存在" });
      return sendJson(res, 200, { ok: true, data: enrichEntry(item) });
    }

    // Online member posting is intentionally closed (admin curated catalog only)
    if (pathname === "/api/v1/prompts/member/entries" && method === "POST") {
      requireManage(ctx);
      const body = await readJsonBody(req);
      const safeBody = config.mode === "online" ? body : { ...body, published: true, guestPublic: false };
      const created = store.createEntry(safeBody, { authorUsername: ctx.user.username });
      return sendJson(res, 201, { ok: true, data: enrichEntry(created) });
    }

    // ---------- AI TASKS (Local user, Online Admin, OR Online Trial with strict quota & owner isolation) ----------

    const taskScopeOwner = config.mode === "online" && ctx.capabilities.isTrial ? ctx.userKey : "";
    const ensureTaskOwnerAccess = (taskRow) => {
      if (!taskRow) return null;
      if (taskScopeOwner && taskRow.ownerUserKey !== taskScopeOwner) return null;
      return taskRow;
    };

    if (pathname === "/api/v1/prompts/tasks" && method === "GET") {
      requireGenerate(ctx);
      const limit = Number(url.searchParams.get("limit") || 40);
      const offset = Number(url.searchParams.get("offset") || 0);
      const filter = String(url.searchParams.get("filter") || "all").trim();
      const result = store.listTasks({ limit, offset, filter, ownerUserKey: taskScopeOwner });
      return sendJson(res, 200, {
        ok: true,
        data: {
          total: result.total,
          allTotal: result.allTotal,
          hasActive: result.hasActive,
          items: result.items.map(enrichTask),
          ...(config.mode === "online" && ctx.capabilities.isTrial && auth
            ? { trialQuota: auth.getUserById(ctx.user.id)?.trialQuota || ctx.user.trialQuota }
            : {}),
        },
      });
    }

    if (pathname === "/api/v1/prompts/tasks/image" && method === "POST") {
      requireGenerate(ctx);
      const body = await readJsonBody(req);
      let items = Array.isArray(body.items) ? body.items : [];
      let updatedTrialQuota = null;
      let onTaskFailed = null;
      if (config.mode === "online" && ctx.capabilities.isTrial && auth) {
        // Trial accounts are locked to 1K resolution and billed atomically against their 10-image free quota
        items = items.slice(0, 10).map((it) => ({ ...it, resolution: "1K" }));
        const validCount = items.filter((it) => String(it?.prompt || "").trim()).length;
        const replayed = body.idempotencyKey
          ? store.findTasksByIdempotencyKey(body.idempotencyKey, taskScopeOwner)
          : [];
        if (!replayed.length && validCount > 0) {
          updatedTrialQuota = auth.reserveTrialImageQuota(ctx.user.id, validCount);
        } else {
          updatedTrialQuota = auth.getUserById(ctx.user.id)?.trialQuota || ctx.user.trialQuota;
        }
        onTaskFailed = () => auth.refundTrialImageQuota(ctx.user.id, 1);
      }
      const result = ai.submitImageBatch({
        idempotencyKey: body.idempotencyKey,
        modelKey: body.modelKey,
        items,
        ownerUserKey: taskScopeOwner,
        onTaskFailed,
      });
      trackPromises(result.completions);
      return sendJson(res, 202, {
        ok: true,
        data: {
          replayed: result.replayed,
          jobs: result.jobs.map(enrichTask),
          ...(updatedTrialQuota ? { trialQuota: updatedTrialQuota } : {}),
        },
      });
    }

    if (pathname === "/api/v1/prompts/export-bundle" && method === "POST") {
      requireManage(ctx);
      const body = await readJsonBody(req);
      const source = body?.source === "tasks" ? "tasks" : body?.source === "entries" ? "entries" : "";
      if (!source) {
        return sendJson(res, 400, { ok: false, code: "BAD_REQUEST", message: "导出源仅支持 tasks 或 entries" });
      }
      const rawIds = Array.isArray(body?.ids) ? body.ids : [];
      const ids = [...new Set(rawIds.map((x) => String(x || "").trim()).filter(Boolean))].slice(0, 200);
      if (!ids.length) {
        return sendJson(res, 400, { ok: false, code: "BAD_REQUEST", message: "请至少选择 1 条要导出的记录" });
      }

      const now = new Date();
      const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
      const defaultTitle = source === "tasks" ? `镜集导出-生成记录-${ymd}` : `镜集导出-设定库-${ymd}`;
      const bundleTitle = String(body?.bundleName || "").trim().slice(0, 60) || defaultTitle;
      const rootFolder = sanitizeZipSegment(bundleTitle, defaultTitle);

      const assetsRoot = path.resolve(config.publicDir, "assets");
      const readImageRefBytes = (ref) => {
        const s = String(ref || "").trim();
        if (!s) return null;
        if (s.startsWith("asset:")) {
          const name = s.slice(6).replace(/^\/+/, "");
          if (!/^[a-zA-Z0-9._-]+\.(webp|png|jpg|jpeg)$/i.test(name)) return null;
          const fullPath = path.resolve(assetsRoot, name);
          if (!fullPath.startsWith(assetsRoot + path.sep) || !fs.existsSync(fullPath)) return null;
          const ext = path.extname(name).slice(1).toLowerCase() || "webp";
          return { ext, buf: fs.readFileSync(fullPath) };
        }
        const found = resolveMediaFile(store, config.mediaDir, s, { variant: "original" });
        if (!found) return null;
        const ext = (path.extname(found.fullPath).slice(1) || found.mime.split("/")[1] || "png").toLowerCase().replace("jpeg", "jpg");
        return { ext, buf: fs.readFileSync(found.fullPath) };
      };

      const exportedItems = [];
      const zipEntries = [];
      let totalImages = 0;

      for (const id of ids) {
        let title = "";
        let prompt = "";
        let tags = [];
        let imageRefs = [];

        if (source === "tasks") {
          const t = ensureTaskOwnerAccess(store.getTask(id));
          if (!t) continue;
          const p = t.params || {};
          title = String(p.title || t.title || "").trim() || `生成任务_${t.id.slice(-6)}`;
          prompt = String(p.prompt || t.output?.text || "").trim();
          tags = [t.modelId || p.modelKey || "", p.aspectRatio || "", p.resolution || ""].filter(Boolean);
          const tImgId = t.imageId || t.output?.imageId || "";
          if (tImgId) imageRefs = [tImgId];
        } else {
          const e = store.getEntry(id);
          if (!e) continue;
          title = String(e.title || "").trim() || `设定_${e.id.slice(-6)}`;
          prompt = String(e.body || "").trim();
          tags = [e.category || "", e.theme || "", e.style || "", e.gender || "", e.modelVersion || e.model || ""].filter(Boolean);
          imageRefs = Array.isArray(e.imageIds) ? e.imageIds : Array.isArray(e.images) ? e.images : [];
        }

        if (!prompt && imageRefs.length === 0) continue;
        const no = String(exportedItems.length + 1).padStart(2, "0");
        const safeTitle = sanitizeZipSegment(title, `item_${no}`).slice(0, 32);
        const imageRelPaths = [];

        imageRefs.forEach((ref, imgIdx) => {
          const fileData = readImageRefBytes(ref);
          if (!fileData) return;
          const suffix = imgIdx === 0 ? "" : `_${imgIdx + 1}`;
          const relPath = `images/${no}_${safeTitle}${suffix}.${fileData.ext}`;
          imageRelPaths.push(relPath);
          zipEntries.push({ name: `${rootFolder}/${relPath}`, data: fileData.buf, compress: false });
          totalImages += 1;
        });

        exportedItems.push({ no, title, prompt, tags, imageRelPaths });
      }

      if (!exportedItems.length) {
        return sendJson(res, 404, { ok: false, code: "NOT_FOUND", message: "所选记录无可导出的提示词或图片" });
      }

      const txtContent = buildExportPromptTxt({ bundleTitle, items: exportedItems });
      const htmlContent = buildExportLookbookHtml({ bundleTitle, items: exportedItems });
      zipEntries.unshift(
        { name: `${rootFolder}/00-图文对照预览.html`, data: htmlContent, compress: true },
        { name: `${rootFolder}/00-提示词清单.txt`, data: txtContent, compress: true }
      );

      const zipBuf = buildZipBuffer(zipEntries);
      const encodedFileName = encodeURIComponent(`${rootFolder}.zip`);
      res.writeHead(200, {
        "Content-Type": "application/zip",
        "Content-Length": zipBuf.length,
        "Content-Disposition": `attachment; filename="jingji-export.zip"; filename*=UTF-8''${encodedFileName}`,
        "X-Export-Count": String(exportedItems.length),
        "X-Export-Images": String(totalImages),
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      });
      res.end(zipBuf);
      return;
    }

    if (pathname === "/api/v1/prompts/ai/plan-collection" && method === "POST") {
      requireGenerate(ctx);
      const body = await readJsonBody(req);
      let updatedTrialQuota = null;
      if (config.mode === "online" && ctx.capabilities.isTrial && auth) {
        updatedTrialQuota = auth.reserveTrialAiQuota(ctx.user.id, 1);
      }
      try {
        const result = await ai.planCollection({
          subjectType: body.subjectType,
          topic: body.topic,
          count: body.count,
          ratio: body.ratio,
          theme: body.theme,
          style: body.style,
          recipeLabels: body.recipeLabels,
          recipeSummary: body.recipeSummary,
          existingTitles: body.existingTitles,
          replaceIndex: body.replaceIndex,
          existingRows: body.existingRows,
        });
        return sendJson(res, 200, {
          ok: true,
          data: {
            ...result,
            ...(updatedTrialQuota ? { trialQuota: updatedTrialQuota } : {}),
          },
        });
      } catch (err) {
        if (config.mode === "online" && ctx.capabilities.isTrial && auth && updatedTrialQuota) {
          auth.refundTrialAiQuota(ctx.user.id, 1);
        }
        throw err;
      }
    }

    if (pathname === "/api/v1/prompts/tasks/agent" && method === "POST") {
      requireGenerate(ctx);
      const body = await readJsonBody(req);
      let updatedTrialQuota = null;
      let onTaskFailed = null;
      if (config.mode === "online" && ctx.capabilities.isTrial && auth) {
        const replayed = body.idempotencyKey
          ? store.findTasksByIdempotencyKey(body.idempotencyKey, taskScopeOwner)
          : [];
        if (!replayed.length) {
          updatedTrialQuota = auth.reserveTrialAiQuota(ctx.user.id, 1);
        } else {
          updatedTrialQuota = auth.getUserById(ctx.user.id)?.trialQuota || ctx.user.trialQuota;
        }
        onTaskFailed = () => auth.refundTrialAiQuota(ctx.user.id, 1);
      }
      const result = ai.submitAgentTask({
        idempotencyKey: body.idempotencyKey,
        mode: body.mode,
        prompt: body.prompt,
        goal: body.goal,
        count: body.count,
        ownerUserKey: taskScopeOwner,
        onTaskFailed,
      });
      trackPromises(result.completions);
      return sendJson(res, 202, {
        ok: true,
        data: {
          replayed: result.replayed,
          jobs: result.jobs.map(enrichTask),
          ...(updatedTrialQuota ? { trialQuota: updatedTrialQuota } : {}),
        },
      });
    }

    const taskRetryMatch = pathname.match(/^\/api\/v1\/prompts\/tasks\/([^/]+)\/retry$/);
    if (taskRetryMatch && method === "POST") {
      requireGenerate(ctx);
      const id = decodeURIComponent(taskRetryMatch[1]);
      const existingTask = ensureTaskOwnerAccess(store.getTask(id));
      if (!existingTask) return sendJson(res, 404, { ok: false, code: "NOT_FOUND", message: "任务不存在" });
      let updatedTrialQuota = null;
      let onTaskFailed = null;
      if (config.mode === "online" && ctx.capabilities.isTrial && auth && existingTask.status !== "queued" && existingTask.status !== "running" && existingTask.status !== "succeeded") {
        if (existingTask.mode === "image") {
          updatedTrialQuota = auth.reserveTrialImageQuota(ctx.user.id, 1);
          onTaskFailed = () => auth.refundTrialImageQuota(ctx.user.id, 1);
        } else {
          updatedTrialQuota = auth.reserveTrialAiQuota(ctx.user.id, 1);
          onTaskFailed = () => auth.refundTrialAiQuota(ctx.user.id, 1);
        }
      }
      const result = ai.retryTask(id, { onTaskFailed });
      trackPromises(result.completions);
      return sendJson(res, 202, {
        ok: true,
        data: {
          replayed: result.replayed,
          job: enrichTask(result.job),
          ...(updatedTrialQuota ? { trialQuota: updatedTrialQuota } : {}),
        },
      });
    }

    const taskCancelMatch = pathname.match(/^\/api\/v1\/prompts\/tasks\/([^/]+)\/cancel$/);
    if (taskCancelMatch && method === "POST") {
      requireGenerate(ctx);
      const id = decodeURIComponent(taskCancelMatch[1]);
      if (!ensureTaskOwnerAccess(store.getTask(id))) {
        return sendJson(res, 404, { ok: false, code: "NOT_FOUND", message: "任务不存在" });
      }
      const updated = store.cancelTask(id);
      if (!updated) return sendJson(res, 404, { ok: false, code: "NOT_FOUND", message: "任务不存在" });
      return sendJson(res, 200, { ok: true, data: enrichTask(updated) });
    }

    const singleTaskMatch = pathname.match(/^\/api\/v1\/prompts\/tasks\/([^/]+)$/);
    if (singleTaskMatch) {
      requireGenerate(ctx);
      const id = decodeURIComponent(singleTaskMatch[1]);
      if (!ensureTaskOwnerAccess(store.getTask(id))) {
        return sendJson(res, 404, { ok: false, code: "NOT_FOUND", message: "任务不存在" });
      }
      if (method === "GET") {
        const t = store.getTask(id);
        if (!t) return sendJson(res, 404, { ok: false, code: "NOT_FOUND", message: "任务不存在" });
        return sendJson(res, 200, { ok: true, data: enrichTask(t) });
      }
      if (method === "PATCH") {
        const body = await readJsonBody(req);
        const updated = store.renameTask(id, body.title);
        return sendJson(res, 200, { ok: true, data: enrichTask(updated) });
      }
      if (method === "DELETE") {
        const ok = store.deleteTask(id);
        if (!ok) return sendJson(res, 404, { ok: false, code: "NOT_FOUND", message: "任务不存在" });
        return sendJson(res, 200, { ok: true, data: { deleted: true } });
      }
    }

    // ---------- ADMIN CONSOLE ROUTES (Local owner OR Online Admin ONLY) ----------

    if (pathname === "/api/v1/prompts/admin/images" && method === "POST") {
      requireManage(ctx);
      const rawBuf = await readRawBody(req, MAX_UPLOAD_BYTES);
      const contentType = String(req.headers["content-type"] || "");
      const imgBuf = contentType.toLowerCase().includes("multipart/form-data")
        ? extractMultipartFileBuffer(rawBuf, contentType)
        : rawBuf;
      const saved = saveImageBuffer(store, config.mediaDir, imgBuf, "upload");
      const ref = resolveImageRef(saved.id, store);
      return sendJson(res, 200, { ok: true, data: ref });
    }

    if (pathname === "/api/v1/prompts/admin/entries" && method === "POST") {
      requireManage(ctx);
      const body = await readJsonBody(req);
      const isOnlineCharDefaultPublic =
        config.mode === "online" &&
        String(body?.category || "character").trim().toLowerCase() === "character" &&
        body?.guestPublic === undefined;
      const safeBody =
        config.mode === "online"
          ? isOnlineCharDefaultPublic
            ? { ...body, guestPublic: true }
            : body
          : { ...body, published: true, guestPublic: false };
      const created = store.createEntry(safeBody, { authorUsername: ctx.user.username });
      return sendJson(res, 201, { ok: true, data: enrichEntry(created) });
    }

    if (pathname === "/api/v1/prompts/admin/entries/guest-public" && method === "GET") {
      requireManage(ctx);
      const scope = String(url.searchParams.get("scope") || "public").trim();
      const params = {
        q: url.searchParams.get("q") || "",
        category: url.searchParams.get("category") || "",
        limit: Math.min(120, Math.max(1, Number(url.searchParams.get("limit") || 60))),
        offset: Math.max(0, Number(url.searchParams.get("offset") || 0)),
        moderationStatus: "approved",
      };
      if (scope === "public") params.guestPublic = "true";
      else if (scope === "private") params.guestPublic = "false";
      const list = store.listEntries(params, ctx.userKey, { includeDrafts: false, includePrompt: false });
      const counts = store.countGuestPublicEntries();
      return sendJson(res, 200, {
        ok: true,
        data: {
          ...counts,
          total: list.total,
          items: list.items.map(enrichEntry),
        },
      });
    }

    if (pathname === "/api/v1/prompts/admin/entries/guest-public/batch" && method === "POST") {
      requireManage(ctx);
      const body = await readJsonBody(req);
      const result = store.batchSetGuestPublic(body.entryIds, Boolean(body.guestPublic));
      return sendJson(res, 200, { ok: true, data: result });
    }

    if (pathname === "/api/v1/prompts/admin/entries/guest-public/recent" && method === "POST") {
      requireManage(ctx);
      const body = await readJsonBody(req);
      const result = store.setRecentGuestPublic(body.count, body.guestPublic !== false);
      return sendJson(res, 200, { ok: true, data: result });
    }

    if (pathname === "/api/v1/prompts/admin/entries/guest-public/category" && method === "POST") {
      requireManage(ctx);
      const body = await readJsonBody(req);
      const result = store.setCategoryGuestPublic(body.category || "character", body.guestPublic !== false);
      return sendJson(res, 200, { ok: true, data: result });
    }

    const modMatch = pathname.match(/^\/api\/v1\/prompts\/admin\/entries\/([^/]+)\/moderate$/);
    if (modMatch && method === "POST") {
      requireManage(ctx);
      const entryId = decodeURIComponent(modMatch[1]);
      const body = await readJsonBody(req);
      const updated = store.moderateEntry(entryId, body.decision, body.expectedRevision ?? null);
      return sendJson(res, 200, { ok: true, data: enrichEntry(updated) });
    }

    const adminEntryMatch = pathname.match(/^\/api\/v1\/prompts\/admin\/entries\/([^/]+)$/);
    if (adminEntryMatch) {
      requireManage(ctx);
      const entryId = decodeURIComponent(adminEntryMatch[1]);
      if (method === "PATCH") {
        const body = await readJsonBody(req);
        const updated = store.updateEntry(entryId, body, ctx.userKey, {
          includePartStats: ctx.capabilities.canManage,
        });
        return sendJson(res, 200, { ok: true, data: enrichEntry(updated) });
      }
      if (method === "DELETE") {
        const ok = store.deleteEntry(entryId);
        if (!ok) return sendJson(res, 404, { ok: false, code: "NOT_FOUND", message: "条目不存在", error: "条目不存在" });
        return sendJson(res, 200, { ok: true, data: { deleted: true, id: entryId } });
      }
    }

    if (pathname === "/api/v1/prompts/admin/ai-config" && method === "GET") {
      requireManage(ctx);
      return sendJson(res, 200, { ok: true, data: ai.getAdminAiConfig() });
    }

    if (pathname === "/api/v1/prompts/admin/ai-config" && method === "PUT") {
      requireManage(ctx);
      const body = await readJsonBody(req);
      return sendJson(res, 200, { ok: true, data: ai.saveAdminAiConfig(body) });
    }

    if (pathname === "/api/v1/prompts/admin/ai-config/test-key" && method === "POST") {
      requireManage(ctx);
      const body = await readJsonBody(req);
      const result = await ai.testKey({
        provider: body.provider,
        apiKey: body.apiKey,
        chatModelId: body.chatModelId,
      });
      return sendJson(res, 200, { ok: true, data: result });
    }

    if (pathname === "/api/v1/prompts/admin/ai-config/chat-models" && method === "GET") {
      requireManage(ctx);
      const result = await ai.fetchChatModels();
      return sendJson(res, 200, { ok: true, data: result });
    }

    if (pathname === "/api/v1/prompts/admin/ai-config/image-prices" && method === "GET") {
      requireManage(ctx);
      const forceRefresh = url.searchParams.get("forceRefresh") === "true" || url.searchParams.get("refresh") === "1";
      const result = await ai.fetchImagePresetPrices({ forceRefresh });
      return sendJson(res, 200, { ok: true, data: result });
    }

    if (pathname === "/api/v1/prompts/admin/config-health" && method === "GET") {
      requireManage(ctx);
      return sendJson(res, 200, { ok: true, data: ai.getConfigHealth() });
    }

    // Dynamic Parts Manager
    if (pathname === "/api/v1/prompts/admin/parts" && method === "GET") {
      requireManage(ctx);
      const result = store.listParts({
        subjectType: url.searchParams.get("subjectType") || "",
        slotKey: url.searchParams.get("slotKey") || "",
        q: url.searchParams.get("q") || "",
      });
      return sendJson(res, 200, {
        ok: true,
        data: {
          ...result,
          items: result.items.map(enrichPart),
        },
      });
    }
    if (pathname === "/api/v1/prompts/admin/parts/extract" && method === "POST") {
      requireManage(ctx);
      const body = await readJsonBody(req);
      const result = await ai.extractParts({
        subjectType: body.subjectType,
        promptText: body.promptText,
        sourceStyle: String(body.sourceStyle || "").trim(),
        sourceTheme: String(body.sourceTheme || "").trim(),
      });
      return sendJson(res, 200, { ok: true, data: result });
    }
    if (pathname === "/api/v1/prompts/admin/parts/batch" && method === "POST") {
      requireManage(ctx);
      const body = await readJsonBody(req);
      const result = store.insertPartsBatch({
        items: body.items,
        sourceType: body.sourceType,
        sourceRef: body.sourceRef,
      });
      return sendJson(res, 200, { ok: true, data: result });
    }
    const partItemMatch = pathname.match(/^\/api\/v1\/prompts\/admin\/parts\/([^/]+)$/);
    if (partItemMatch) {
      requireManage(ctx);
      const partId = decodeURIComponent(partItemMatch[1]);
      if (method === "PATCH") {
        const body = await readJsonBody(req);
        const updated = store.updatePart(partId, body);
        return sendJson(res, 200, { ok: true, data: enrichPart(updated) });
      }
      if (method === "DELETE") {
        const ok = store.deletePart(partId);
        if (!ok) return sendJson(res, 404, { ok: false, code: "NOT_FOUND", message: "配件不存在" });
        return sendJson(res, 200, { ok: true, data: { deleted: true } });
      }
    }

    // Master Recipes Manager
    if (pathname === "/api/v1/prompts/admin/recipes" && method === "GET") {
      requireManage(ctx);
      const resData = store.listRecipes({
        subjectType: url.searchParams.get("subjectType") || "",
        status: url.searchParams.get("status") || "",
        q: url.searchParams.get("q") || "",
      });
      return sendJson(res, 200, {
        ok: true,
        data: {
          ...resData,
          items: resData.items.map(enrichRecipe),
        },
      });
    }
    if (pathname === "/api/v1/prompts/admin/recipes" && method === "POST") {
      requireManage(ctx);
      const body = await readJsonBody(req);
      const created = store.createRecipe(body);
      return sendJson(res, 201, { ok: true, data: enrichRecipe(created) });
    }
    if (pathname === "/api/v1/prompts/admin/recipes/distill" && method === "POST") {
      requireManage(ctx);
      const body = await readJsonBody(req);
      const result = await ai.distillRecipe({
        subjectType: body.subjectType,
        promptText: body.promptText,
        sourceImageId: String(body.sourceImageId || "").trim(),
        enableVision: body.enableVision !== false,
        preferredStyle: String(body.preferredStyle || "").trim(),
        sourceStyleHint: String(body.sourceStyleHint || body.sourceStyle || "").trim(),
        preferredTheme: String(body.preferredTheme || body.sourceTheme || "").trim(),
      });
      return sendJson(res, 200, { ok: true, data: result });
    }
    if (pathname === "/api/v1/prompts/admin/recipes/batch-status" && method === "POST") {
      requireManage(ctx);
      const body = await readJsonBody(req);
      const { updated, skippedNoPreview } = store.batchUpdateRecipeStatus(body.recipeIds, body.status);
      if (body.status === "published" && updated === 0 && skippedNoPreview > 0) {
        return sendJson(res, 400, {
          ok: false,
          code: "PREVIEW_REQUIRED",
          message: "所选配方均未生成样图，请先在「大师配方库」生成样图后再上架",
          error: "所选配方均未生成样图，请先在「大师配方库」生成样图后再上架",
        });
      }
      return sendJson(res, 200, { ok: true, data: { updated, skippedNoPreview } });
    }
    if (pathname === "/api/v1/prompts/admin/recipes/preview-batch" && method === "POST") {
      requireManage(ctx);
      const body = await readJsonBody(req).catch(() => ({}));
      const requestedIds = Array.isArray(body?.recipeIds)
        ? new Set(body.recipeIds.map((x) => String(x || "").trim()).filter(Boolean))
        : null;
      const list = store
        .listRecipes({})
        .items.filter((r) => {
          if (requestedIds && requestedIds.size > 0 && !requestedIds.has(r.id)) return false;
          if (body?.onlyMissing !== false && r.previewImageId) return false;
          const st = recipePreviewStates.get(r.id)?.status;
          if (st === "running" || st === "queued") return false;
          return true;
        })
        .slice(0, 6);
      let queued = 0;
      for (const rec of list) {
        const batch = queueRecipePreviewRender(rec, {
          modelKey: body?.modelKey || "gpt-2",
          resolution: body?.resolution || "1K",
          previewGender: body?.previewGender ?? body?.gender ?? "",
          previewAgeBand: body?.previewAgeBand ?? body?.ageBand ?? "",
          previewSubjectNote: body?.previewSubjectNote ?? body?.subjectNote ?? "",
        });
        queued += batch.jobs.length;
      }
      return sendJson(res, 202, { ok: true, data: { queued } });
    }

    const recipePreviewMatch = pathname.match(/^\/api\/v1\/prompts\/admin\/recipes\/([^/]+)\/preview$/);
    if (recipePreviewMatch && method === "POST") {
      requireManage(ctx);
      const rec = store.getRecipe(decodeURIComponent(recipePreviewMatch[1]));
      if (!rec) return sendJson(res, 404, { ok: false, code: "NOT_FOUND", message: "配方不存在" });
      const body = await readJsonBody(req).catch(() => ({}));
      const batch = queueRecipePreviewRender(rec, {
        modelKey: body?.modelKey || "gpt-2",
        resolution: body?.resolution || "1K",
        previewGender: body?.previewGender ?? body?.gender ?? "",
        previewAgeBand: body?.previewAgeBand ?? body?.ageBand ?? "",
        previewSubjectNote: body?.previewSubjectNote ?? body?.subjectNote ?? "",
      });
      return sendJson(res, 202, {
        ok: true,
        data: { queued: batch.jobs.length, job: enrichTask(batch.jobs[0]), jobs: batch.jobs.map(enrichTask) },
      });
    }

    const singleRecipeMatch = pathname.match(/^\/api\/v1\/prompts\/admin\/recipes\/([^/]+)$/);
    if (singleRecipeMatch) {
      requireManage(ctx);
      const id = decodeURIComponent(singleRecipeMatch[1]);
      if (method === "PATCH") {
        const body = await readJsonBody(req);
        const updated = store.updateRecipe(id, body);
        return sendJson(res, 200, { ok: true, data: enrichRecipe(updated) });
      }
      if (method === "DELETE") {
        const ok = store.deleteRecipe(id);
        if (!ok) return sendJson(res, 404, { ok: false, code: "NOT_FOUND", message: "配方不存在" });
        recipePreviewStates.delete(id);
        return sendJson(res, 200, { ok: true, data: { deleted: true } });
      }
    }

    /* ONLINE_ONLY_START */
    if (config.mode === "online" && pathname === "/api/v1/prompts/admin/analytics" && method === "GET" && analytics) {
      requireManage(ctx);
      const days = Number(url.searchParams.get("days") || 7);
      const fallbackOrigin = req.headers.host ? `${config.cookieSecure ? "https" : "http"}://${req.headers.host}` : "";
      const data = analytics.getDashboard({
        days,
        siteUrl: config.siteUrl || fallbackOrigin,
      });
      return sendJson(res, 200, { ok: true, data });
    }
    // Online Admin-only Invites & Users Management
    if (config.mode === "online" && pathname.startsWith("/api/v1/admin/")) {
      requireManage(ctx);
      if (pathname === "/api/v1/admin/users" && method === "GET") {
        return sendJson(res, 200, { ok: true, data: { items: auth.listUsers(url.searchParams.get("limit") || 200) } });
      }
      const userPatchMatch = pathname.match(/^\/api\/v1\/admin\/users\/(\d+)$/);
      if (userPatchMatch && method === "PATCH") {
        const body = await readJsonBody(req);
        const uid = Number(userPatchMatch[1]);
        const updated =
          body.action === "upgrade"
            ? auth.upgradeTrialUser(uid)
            : body.action === "extend"
              ? auth.extendTrialUser(uid, body.extraHours || 24)
              : auth.setUserStatus(uid, body.status);
        return sendJson(res, 200, { ok: true, data: { user: updated } });
      }
    }
    /* ONLINE_ONLY_END */

    return sendJson(res, 404, { ok: false, code: "NOT_FOUND", message: "接口不存在", error: "接口不存在" });
  }

  const server = http.createServer(async (req, res) => {
    try {
      if (config.mode === "desktop" && !isLoopbackHost(req.headers.host)) {
        return sendJson(res, 403, { ok: false, code: "FORBIDDEN_HOST", message: "仅允许本机回环访问", error: "仅允许本机回环访问" });
      }
      const url = new URL(req.url || "/", `http://${req.headers.host || "127.0.0.1"}`);
      if (url.pathname.startsWith("/api/")) {
        await handleApi(req, res, url);
      } else {
        serveStatic(req, res, url.pathname);
      }
    } catch (err) {
      const status = Number(err?.status) || 500;
      if (status >= 500) {
        console.error("[server error]", err);
      }
      if (!res.headersSent) {
        const msg = err?.message || "服务处理失败";
        sendJson(res, status, {
          ok: false,
          code: err?.code || "ERROR",
          message: msg,
          error: msg,
        });
      }
    }
  });

  async function start() {
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(config.port, config.host, () => {
        server.off("error", reject);
        resolve();
      });
    });
    /* DESKTOP_ONLY_START */
    if (desktopAuth) {
      desktopAuth.startBackgroundChecks();
    }
    /* DESKTOP_ONLY_END */
    const addr = server.address();
    const actualPort = typeof addr === "object" && addr ? addr.port : config.port;
    return { host: config.host, port: actualPort, url: `http://${config.host}:${actualPort}` };
  }

  async function close() {
    /* DESKTOP_ONLY_START */
    if (desktopAuth) {
      desktopAuth.stopBackgroundChecks();
    }
    /* DESKTOP_ONLY_END */
    if (pendingTasks.size > 0) {
      await Promise.allSettled([...pendingTasks]);
    }
    await new Promise((resolve) => server.close(() => resolve()));
    store.close();
  }

  return { server, config, store, auth, desktopAuth, ai, analytics, start, close };
}
