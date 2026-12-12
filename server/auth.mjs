import crypto from "node:crypto";
import { hmacHex } from "./config.mjs";
import { sendResendMail, sendSmtpMail } from "./smtp.mjs";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_COOLDOWN_MS = 60 * 1000;
const OTP_HOURLY_LIMIT = 12;
const OTP_MAX_ATTEMPTS = 5;

export function normalizeEmail(raw) {
  return String(raw || "").trim().toLowerCase();
}

function safeEqualHex(a, b) {
  const ba = Buffer.from(String(a || ""), "hex");
  const bb = Buffer.from(String(b || ""), "hex");
  if (ba.length === 0 || ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

function parseDeviceLabel(ua = "") {
  const s = String(ua || "");
  if (/JingJiDesktop/i.test(s)) {
    if (/Windows/i.test(s)) return "镜集桌面版 (Windows)";
    if (/macOS|Darwin/i.test(s)) return "镜集桌面版 (macOS)";
    if (/Linux/i.test(s)) return "镜集桌面版 (Linux)";
    return "镜集桌面版";
  }
  if (/iPhone|iPad|iOS/i.test(s)) return "iOS 设备";
  if (/Android/i.test(s)) return "Android 设备";
  if (/Mac OS X|Macintosh/i.test(s)) return "macOS 浏览器";
  if (/Windows/i.test(s)) return "Windows 浏览器";
  if (/Linux/i.test(s)) return "Linux 浏览器";
  return "网页浏览器";
}

export function createAuthService(store, config, { mailTransport = null, fetchImpl = fetch } = {}) {
  const { db } = store;

  function isAdminEmail(email) {
    return config.adminEmails.has(normalizeEmail(email));
  }

  function findUserByEmail(email) {
    return db.prepare("SELECT * FROM users WHERE email = ?").get(normalizeEmail(email)) || null;
  }

  function formatUser(row) {
    if (!row) return null;
    const role = isAdminEmail(row.email)
      ? "admin"
      : row.role === "admin"
        ? "admin"
        : row.role === "trial"
          ? "trial"
          : "member";
    const username = String(row.email || "").split("@")[0] || `user_${row.id}`;
    const isTrial = role === "trial";
    const expiresAt = isTrial ? Number(row.expires_at || 0) : 0;
    const expired = Boolean(isTrial && expiresAt > 0 && Date.now() >= expiresAt);
    const imageLimit = isTrial ? Number(row.trial_image_limit || 0) : 0;
    const imagesUsed = isTrial ? Number(row.trial_images_used || 0) : 0;
    const aiLimit = isTrial ? Number(row.trial_ai_limit || 0) : 0;
    const aiUsed = isTrial ? Number(row.trial_ai_used || 0) : 0;
    return {
      id: Number(row.id),
      username,
      email: row.email,
      emailVerified: true,
      nickname: row.nickname || username,
      role,
      isTrial,
      status: row.status,
      expiresAt,
      trialQuota: isTrial
        ? {
            expiresAt,
            expired,
            imageLimit,
            imagesUsed,
            imagesRemaining: Math.max(0, imageLimit - imagesUsed),
            aiLimit,
            aiUsed,
            aiRemaining: Math.max(0, aiLimit - aiUsed),
            maxResolution: "1K",
          }
        : null,
      createdAt: Number(row.created_at || 0),
      lastLoginAt: Number(row.last_login_at || 0),
    };
  }

  async function sendOtp(rawEmail) {
    const email = normalizeEmail(rawEmail);
    if (!EMAIL_RE.test(email) || email.length > 160) {
      const err = new Error("请输入有效的邮箱地址");
      err.status = 400;
      throw err;
    }

    const existing = findUserByEmail(email);
    if (existing && existing.status !== "active") {
      const err = new Error("该邮箱账号已被停用，如有疑问请联系站长");
      err.status = 403;
      throw err;
    }

    const now = Date.now();
    const latest = db
      .prepare("SELECT created_at FROM email_otps WHERE email = ? ORDER BY created_at DESC LIMIT 1")
      .get(email);
    if (latest && now - Number(latest.created_at) < OTP_COOLDOWN_MS) {
      const waitSec = Math.max(1, Math.ceil((OTP_COOLDOWN_MS - (now - Number(latest.created_at))) / 1000));
      const err = new Error(`验证码发送过于频繁，请 ${waitSec} 秒后再试`);
      err.status = 429;
      err.retryAfter = waitSec;
      throw err;
    }

    const hourCount = db
      .prepare("SELECT COUNT(*) AS n FROM email_otps WHERE email = ? AND created_at > ?")
      .get(email, now - 60 * 60 * 1000);
    if (Number(hourCount?.n || 0) >= OTP_HOURLY_LIMIT) {
      const err = new Error("该邮箱本小时发送次数已达上限，请稍后再试");
      err.status = 429;
      throw err;
    }

    const code = String(crypto.randomInt(0, 1000000)).padStart(6, "0");
    const codeHash = hmacHex(`${email}:${code}`, config.appSecret, "otp");
    db.prepare(
      "INSERT INTO email_otps(email, code_hash, expires_at, attempts, used_at, created_at) VALUES (?, ?, ?, 0, 0, ?)"
    ).run(email, codeHash, now + OTP_TTL_MS, now);

    // Opportunistic cleanup of old OTP rows (> 24h)
    db.prepare("DELETE FROM email_otps WHERE created_at < ?").run(now - 24 * 60 * 60 * 1000);

    const subject = `【${config.siteName}】登录验证码：${code}`;
    const text = [
      `您好，您正在登录 ${config.siteName}。`,
      "",
      `本次 6 位邮箱验证码为：${code}`,
      "验证码 10 分钟内有效，请勿向他人泄露。",
      config.siteUrl ? `访问地址：${config.siteUrl}` : "",
      "",
      "如非本人操作，请忽略此邮件。",
    ]
      .filter((line) => line !== null)
      .join("\n");

    const html = [
      `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'PingFang SC','Microsoft YaHei',sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#1f2330;">`,
      `<h2 style="margin:0 0 12px;font-size:18px;">${config.siteName}</h2>`,
      `<p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#4f566b;">您好，您正在使用邮箱验证码登录本站（10 分钟内有效，请勿泄露给他人）：</p>`,
      `<div style="font-size:30px;font-weight:700;letter-spacing:8px;padding:14px 20px;background:#f4f2fc;border:1px solid #ddd6fe;border-radius:12px;text-align:center;color:#5538c8;font-family:ui-monospace,Consolas,monospace;">${code}</div>`,
      config.siteUrl ? `<p style="margin:16px 0 0;font-size:12px;color:#7b8299;">访问地址：${config.siteUrl}</p>` : "",
      `<p style="margin:12px 0 0;font-size:12px;color:#7b8299;">如非本人操作，请忽略此邮件。</p>`,
      `</div>`,
    ].join("");

    const replyToAddr = config.resend?.replyTo || config.supportEmail || "";
    if (typeof mailTransport === "function") {
      await mailTransport({ to: email, subject, text, html, code, replyTo: replyToAddr });
    } else if (config.resend?.apiKey) {
      await sendResendMail(
        config.resend,
        { to: email, subject, text, html, replyTo: replyToAddr },
        fetchImpl
      );
    } else if (config.smtp?.host) {
      await sendSmtpMail(config.smtp, { to: email, subject, text });
    } else if (config.devLogOtp) {
      console.log(`[DEV_OTP] ${email} => ${code}`);
    } else {
      const err = new Error("站点尚未配置发信服务（RESEND_API_KEY 或 SMTP_HOST），请联系站长完成配置");
      err.status = 503;
      throw err;
    }

    const out = {
      email,
      needsInvite: false,
      cooldownSeconds: Math.round(OTP_COOLDOWN_MS / 1000),
      cooldownSec: Math.round(OTP_COOLDOWN_MS / 1000),
      expiresInSec: Math.round(OTP_TTL_MS / 1000),
    };
    if (config.devLogOtp) {
      out.devCode = code;
    }
    return out;
  }

  function verifyOtpAndLogin({ email: rawEmail, code: rawCode, ip = "", userAgent = "" }) {
    const email = normalizeEmail(rawEmail);
    const code = String(rawCode || "").trim();

    if (!EMAIL_RE.test(email)) {
      const err = new Error("请输入有效的邮箱地址");
      err.status = 400;
      throw err;
    }
    if (!/^\d{6}$/.test(code)) {
      const err = new Error("请输入 6 位数字验证码");
      err.status = 400;
      throw err;
    }

    const now = Date.now();
    const otpRow = db
      .prepare(
        "SELECT * FROM email_otps WHERE email = ? AND used_at = 0 ORDER BY created_at DESC LIMIT 1"
      )
      .get(email);

    if (!otpRow || Number(otpRow.expires_at) < now) {
      const err = new Error("验证码不存在或已过期，请重新发送");
      err.status = 400;
      throw err;
    }
    if (Number(otpRow.attempts || 0) >= OTP_MAX_ATTEMPTS) {
      const err = new Error("验证码错误次数过多，请重新获取");
      err.status = 400;
      throw err;
    }

    const expectedHash = hmacHex(`${email}:${code}`, config.appSecret, "otp");
    if (!safeEqualHex(otpRow.code_hash, expectedHash)) {
      db.prepare("UPDATE email_otps SET attempts = attempts + 1 WHERE id = ?").run(otpRow.id);
      const err = new Error("邮箱验证码不正确，请核对后重试");
      err.status = 400;
      throw err;
    }

    db.exec("BEGIN IMMEDIATE");
    try {
      // Re-check OTP unused inside transaction
      const lockedOtp = db.prepare("SELECT * FROM email_otps WHERE id = ? AND used_at = 0").get(otpRow.id);
      if (!lockedOtp) {
        const err = new Error("验证码已被使用，请重新获取");
        err.status = 400;
        throw err;
      }

      let userRow = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
      const admin = isAdminEmail(email);
      let isNewUser = false;

      if (userRow) {
        if (userRow.status !== "active") {
          const err = new Error("该账号已被停用，请联系站长");
          err.status = 403;
          throw err;
        }
        const trialEnded = userRow.role === "trial" && userRow.expires_at > 0 && userRow.expires_at <= now;
        const role = admin ? "admin" : trialEnded ? "member" : userRow.role;
        const expiresAt = role === "trial" ? userRow.expires_at : 0;
        db.prepare("UPDATE users SET role = ?, expires_at = ?, last_login_at = ? WHERE id = ?")
          .run(role, expiresAt, now, userRow.id);
      } else {
        isNewUser = true;
        db.prepare(`INSERT INTO users(email, nickname, role, status, created_at, last_login_at)
                    VALUES (?, ?, ?, 'active', ?, ?)`)
          .run(email, email.split("@")[0].slice(0, 32), admin ? "admin" : "member", now, now);
      }
      userRow = findUserByEmail(email);

      // Mark OTP consumed only after user validation succeeds
      db.prepare("UPDATE email_otps SET used_at = ? WHERE id = ?").run(now, otpRow.id);

      // Enforce max concurrent sessions per user (trial users: max 1 device; permanent: config.maxSessionsPerUser)
      db.prepare("DELETE FROM sessions WHERE user_id = ? AND expires_at <= ?").run(userRow.id, now);
      const maxDevices = userRow.role === "trial" ? 1 : config.maxSessionsPerUser;
      const keepExisting = Math.max(0, maxDevices - 1);
      const activeSessions = db
        .prepare("SELECT token_hash FROM sessions WHERE user_id = ? ORDER BY last_seen_at DESC, created_at DESC")
        .all(userRow.id);
      if (activeSessions.length > keepExisting) {
        const toDrop = activeSessions.slice(keepExisting);
        const delStmt = db.prepare("DELETE FROM sessions WHERE token_hash = ?");
        for (const s of toDrop) delStmt.run(s.token_hash);
      }

      const rawToken = crypto.randomBytes(32).toString("hex");
      const tokenHash = hmacHex(rawToken, config.appSecret, "session");
      const csrfToken = crypto.randomBytes(24).toString("hex");
      const userExpiresAt = userRow.role === "trial" && Number(userRow.expires_at || 0) > 0 ? Number(userRow.expires_at) : 0;
      const sessionExpiresAt = userExpiresAt ? Math.min(now + config.sessionTtlMs, userExpiresAt) : now + config.sessionTtlMs;
      db.prepare(`
        INSERT INTO sessions(token_hash, user_id, csrf_token, device_label, ip, created_at, last_seen_at, expires_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        tokenHash,
        userRow.id,
        csrfToken,
        parseDeviceLabel(userAgent),
        String(ip || "").slice(0, 64),
        now,
        now,
        sessionExpiresAt
      );

      db.exec("COMMIT");
      return {
        sessionToken: rawToken,
        csrfToken,
        isNewUser,
        user: formatUser(userRow),
      };
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
  }

  function resolveSession(rawToken) {
    if (!rawToken) return null;
    const tokenHash = hmacHex(rawToken, config.appSecret, "session");
    const now = Date.now();
    const row = db
      .prepare(
        `SELECT s.token_hash, s.csrf_token, s.expires_at AS session_expires_at, s.device_label, u.*
         FROM sessions s
         INNER JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ?`
      )
      .get(tokenHash);
    if (!row) return null;
    const trialExpired = Boolean(row.role === "trial" && Number(row.expires_at || 0) > 0 && Number(row.expires_at) <= now);
    if (Number(row.session_expires_at) <= now || row.status !== "active" || trialExpired) {
      db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
      return null;
    }
    db.prepare("UPDATE sessions SET last_seen_at = ? WHERE token_hash = ?").run(now, tokenHash);
    return {
      tokenHash,
      csrfToken: row.csrf_token,
      deviceLabel: row.device_label,
      user: formatUser(row),
    };
  }

  function logout(rawToken) {
    if (!rawToken) return;
    const tokenHash = hmacHex(rawToken, config.appSecret, "session");
    db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
  }

  function updateNickname(userId, nickname) {
    const clean = String(nickname || "").trim().slice(0, 32);
    db.prepare("UPDATE users SET nickname = ? WHERE id = ?").run(clean, userId);
    const row = db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
    return formatUser(row);
  }

  function listUsers(limit = 100) {
    const now = Date.now();
    const rows = db
      .prepare(
        `SELECT u.*,
          (SELECT COUNT(*) FROM sessions s WHERE s.user_id = u.id AND s.expires_at > ?) AS active_sessions
         FROM users u
         ORDER BY u.id DESC
         LIMIT ?`
      )
      .all(now, Math.max(1, Math.min(500, Number(limit || 100))));
    return rows.map((r) => ({
      ...formatUser(r),
      activeSessions: Number(r.active_sessions || 0),
    }));
  }

  function setUserStatus(userId, status) {
    const next = status === "disabled" ? "disabled" : "active";
    const row = db.prepare("SELECT * FROM users WHERE id = ?").get(Number(userId));
    if (!row) {
      const err = new Error("用户不存在");
      err.status = 404;
      throw err;
    }
    if (isAdminEmail(row.email) && next === "disabled") {
      const err = new Error("不能停用环境变量中配置的管理员邮箱");
      err.status = 400;
      throw err;
    }
    db.prepare("UPDATE users SET status = ? WHERE id = ?").run(next, row.id);
    if (next === "disabled") {
      db.prepare("DELETE FROM sessions WHERE user_id = ?").run(row.id);
    }
    return formatUser(db.prepare("SELECT * FROM users WHERE id = ?").get(row.id));
  }

  function getUserById(userId) {
    return formatUser(db.prepare("SELECT * FROM users WHERE id = ?").get(Number(userId)));
  }

  function reserveTrialImageQuota(userId, count = 1) {
    const n = Math.max(1, Math.round(Number(count) || 1));
    const now = Date.now();
    const res = db
      .prepare(
        `UPDATE users
         SET trial_images_used = trial_images_used + ?
         WHERE id = ? AND role = 'trial' AND status = 'active'
           AND (expires_at = 0 OR expires_at > ?)
           AND trial_images_used + ? <= trial_image_limit`
      )
      .run(n, Number(userId), now, n);
    if (Number(res.changes || 0) !== 1) {
      const row = db.prepare("SELECT * FROM users WHERE id = ?").get(Number(userId));
      const rem = Math.max(0, Number(row?.trial_image_limit || 0) - Number(row?.trial_images_used || 0));
      const expired = Boolean(row && Number(row.expires_at || 0) > 0 && now >= Number(row.expires_at));
      const err = new Error(
        expired
          ? "试用账号已到期，请使用邮箱验证码重新登录"
          : rem > 0
            ? `试用免费生图仅剩 ${rem} 张，本次提交 ${n} 张超出额度，请减少勾选数量`
            : "试用免费生图额度（10 张）已用完"
      );
      err.status = 403;
      err.code = expired ? "TRIAL_EXPIRED" : "TRIAL_QUOTA_EXCEEDED";
      throw err;
    }
    return getUserById(userId)?.trialQuota || null;
  }

  function refundTrialImageQuota(userId, count = 1) {
    const n = Math.max(1, Math.round(Number(count) || 1));
    db.prepare(
      "UPDATE users SET trial_images_used = MAX(0, trial_images_used - ?) WHERE id = ? AND role = 'trial'"
    ).run(n, Number(userId));
    return getUserById(userId)?.trialQuota || null;
  }

  function reserveTrialAiQuota(userId, count = 1) {
    const n = Math.max(1, Math.round(Number(count) || 1));
    const now = Date.now();
    const res = db
      .prepare(
        `UPDATE users
         SET trial_ai_used = trial_ai_used + ?
         WHERE id = ? AND role = 'trial' AND status = 'active'
           AND (expires_at = 0 OR expires_at > ?)
           AND trial_ai_used + ? <= trial_ai_limit`
      )
      .run(n, Number(userId), now, n);
    if (Number(res.changes || 0) !== 1) {
      const row = db.prepare("SELECT * FROM users WHERE id = ?").get(Number(userId));
      const expired = Boolean(row && Number(row.expires_at || 0) > 0 && now >= Number(row.expires_at));
      const err = new Error(
        expired
          ? "试用账号已到期，请使用邮箱验证码重新登录"
          : `试用免费 AI 写词额度（${Number(row?.trial_ai_limit || 20)} 次）已用完`
      );
      err.status = 403;
      err.code = expired ? "TRIAL_EXPIRED" : "TRIAL_QUOTA_EXCEEDED";
      throw err;
    }
    return getUserById(userId)?.trialQuota || null;
  }

  function refundTrialAiQuota(userId, count = 1) {
    const n = Math.max(1, Math.round(Number(count) || 1));
    db.prepare(
      "UPDATE users SET trial_ai_used = MAX(0, trial_ai_used - ?) WHERE id = ? AND role = 'trial'"
    ).run(n, Number(userId));
    return getUserById(userId)?.trialQuota || null;
  }

  function upgradeTrialUser(userId) {
    const row = db.prepare("SELECT * FROM users WHERE id = ?").get(Number(userId));
    if (!row) {
      const err = new Error("用户不存在");
      err.status = 404;
      throw err;
    }
    if (row.role === "trial") {
      db.prepare("UPDATE users SET role = 'member', expires_at = 0 WHERE id = ?").run(row.id);
    }
    return getUserById(row.id);
  }

  function extendTrialUser(userId, extraHours = 24) {
    const row = db.prepare("SELECT * FROM users WHERE id = ?").get(Number(userId));
    if (!row) {
      const err = new Error("用户不存在");
      err.status = 404;
      throw err;
    }
    if (row.role !== "trial") {
      const err = new Error("仅试用账号可延长有效期");
      err.status = 400;
      throw err;
    }
    const hrs = Math.max(1, Math.min(720, Math.round(Number(extraHours) || 24)));
    const base = Math.max(Date.now(), Number(row.expires_at || 0));
    const nextExp = base + hrs * 60 * 60 * 1000;
    db.prepare("UPDATE users SET expires_at = ? WHERE id = ?").run(nextExp, row.id);
    return getUserById(row.id);
  }

  return {
    isAdminEmail,
    sendOtp,
    verifyOtpAndLogin,
    resolveSession,
    logout,
    updateNickname,
    listUsers,
    getUserById,
    setUserStatus,
    reserveTrialImageQuota,
    refundTrialImageQuota,
    reserveTrialAiQuota,
    refundTrialAiQuota,
    upgradeTrialUser,
    extendTrialUser,
  };
}
