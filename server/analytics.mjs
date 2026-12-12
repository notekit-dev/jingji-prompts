import crypto from "node:crypto";

const DAY_MS = 24 * 60 * 60 * 1000;
const SHANGHAI_OFFSET_MS = 8 * 60 * 60 * 1000;
const RETENTION_DAYS = 90;
const PRUNE_INTERVAL_MS = 6 * 60 * 60 * 1000;

const BOT_UA_RE =
  /baiduspider|googlebot|bingbot|bytespider|sogou|yandexbot|ahrefsbot|semrushbot|mj12bot|petalbot|dotbot|gptbot|claudebot|facebookexternalhit|twitterbot|slackbot|discordbot|telegrambot|whatsapp|applebot|curl\/|wget\/|python-requests|go-http-client|scrapy/i;

export const VALID_CLIENT_EVENTS = new Set([
  "page_view",
  "studio_visit",
  "entry_detail",
  "prompt_copy",
  "login_open",
]);

const ALL_ANALYTICS_EVENTS = new Set([
  ...VALID_CLIENT_EVENTS,
  "guest_like",
  "member_like",
  "login_success",
]);

const EXACT_CHANNEL_MAP = {
  xhs: { key: "xiaohongshu", label: "小红书" },
  xiaohongshu: { key: "xiaohongshu", label: "小红书" },
  red: { key: "xiaohongshu", label: "小红书" },
  rednote: { key: "xiaohongshu", label: "小红书" },
  dy: { key: "douyin", label: "抖音" },
  douyin: { key: "douyin", label: "抖音" },
  tiktok: { key: "douyin", label: "抖音" },
  wx: { key: "wechat", label: "微信" },
  weixin: { key: "wechat", label: "微信" },
  wechat: { key: "wechat", label: "微信" },
  mp: { key: "wechat", label: "微信" },
  bili: { key: "bilibili", label: "哔哩哔哩" },
  bilibili: { key: "bilibili", label: "哔哩哔哩" },
  ks: { key: "kuaishou", label: "快手" },
  kuaishou: { key: "kuaishou", label: "快手" },
  wb: { key: "weibo", label: "微博" },
  weibo: { key: "weibo", label: "微博" },
  zhihu: { key: "zhihu", label: "知乎" },
  qq: { key: "qq", label: "QQ" },
  github: { key: "github", label: "GitHub" },
  baidu: { key: "search", label: "搜索引擎" },
  bing: { key: "search", label: "搜索引擎" },
  google: { key: "search", label: "搜索引擎" },
  sogou: { key: "search", label: "搜索引擎" },
  so: { key: "search", label: "搜索引擎" },
  quark: { key: "search", label: "搜索引擎" },
  search: { key: "search", label: "搜索引擎" },
};

const PREFIX_CHANNEL_MAP = [
  { prefixes: ["xhs", "xiaohongshu", "rednote"], key: "xiaohongshu", label: "小红书" },
  { prefixes: ["dy", "douyin", "tiktok"], key: "douyin", label: "抖音" },
  { prefixes: ["wx", "weixin", "wechat"], key: "wechat", label: "微信" },
  { prefixes: ["bili", "bilibili"], key: "bilibili", label: "哔哩哔哩" },
  { prefixes: ["ks", "kuaishou"], key: "kuaishou", label: "快手" },
  { prefixes: ["wb", "weibo"], key: "weibo", label: "微博" },
  { prefixes: ["zhihu"], key: "zhihu", label: "知乎" },
];

export function formatDayShanghai(ts = Date.now()) {
  return new Date(Number(ts) + SHANGHAI_OFFSET_MS).toISOString().slice(0, 10);
}

function buildDateRange(days, nowTs = Date.now()) {
  const n = Math.max(1, Math.min(90, Math.floor(Number(days) || 7)));
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    out.push(formatDayShanghai(nowTs - i * DAY_MS));
  }
  return out;
}

function extractHost(rawUrl) {
  const s = String(rawUrl || "").trim();
  if (!s) return "";
  try {
    const parsed = new URL(s.includes("://") ? s : `https://${s}`);
    return String(parsed.hostname || "").toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

function sanitizeCampaignTag(raw) {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_\-\u4e00-\u9fa5]/gu, "")
    .slice(0, 32);
}

export function isBotUserAgent(ua = "") {
  const s = String(ua || "").trim();
  if (!s) return false;
  return BOT_UA_RE.test(s);
}

export function classifyTrafficSource({ fromParam = "", referrer = "", userAgent = "", siteHost = "" } = {}) {
  const tag = sanitizeCampaignTag(fromParam);
  if (tag) {
    if (EXACT_CHANNEL_MAP[tag]) {
      return { ...EXACT_CHANNEL_MAP[tag], refHost: "" };
    }
    for (const rule of PREFIX_CHANNEL_MAP) {
      if (rule.prefixes.some((p) => tag.startsWith(`${p}_`) || tag.startsWith(`${p}-`))) {
        return { key: `${rule.key}:${tag}`, label: `${rule.label} · ${tag}`, refHost: "" };
      }
    }
    return { key: `campaign:${tag}`, label: `推广 · ${tag}`, refHost: "" };
  }

  const refHost = extractHost(referrer);
  const cleanSiteHost = extractHost(siteHost);
  const isSameSite =
    refHost &&
    cleanSiteHost &&
    (refHost === cleanSiteHost || refHost.endsWith(`.${cleanSiteHost}`) || cleanSiteHost.endsWith(`.${refHost}`));

  if (refHost && !isSameSite) {
    if (refHost.includes("xiaohongshu.com") || refHost.includes("xhslink.com")) {
      return { key: "xiaohongshu", label: "小红书", refHost };
    }
    if (refHost.includes("douyin.com") || refHost.includes("iesdouyin.com") || refHost.includes("tiktok.com")) {
      return { key: "douyin", label: "抖音", refHost };
    }
    if (refHost.includes("weixin.qq.com") || refHost.includes("wechat.com") || refHost.includes("servicewechat.com")) {
      return { key: "wechat", label: "微信", refHost };
    }
    if (refHost.includes("bilibili.com") || refHost.includes("b23.tv")) {
      return { key: "bilibili", label: "哔哩哔哩", refHost };
    }
    if (refHost.includes("kuaishou.com")) {
      return { key: "kuaishou", label: "快手", refHost };
    }
    if (refHost.includes("weibo.com") || refHost.includes("weibo.cn")) {
      return { key: "weibo", label: "微博", refHost };
    }
    if (refHost.includes("zhihu.com")) {
      return { key: "zhihu", label: "知乎", refHost };
    }
    if (refHost.includes("github.com")) {
      return { key: "github", label: "GitHub", refHost };
    }
    if (
      refHost.includes("baidu.com") ||
      refHost.includes("bing.com") ||
      refHost.includes("google.") ||
      refHost.includes("sogou.com") ||
      refHost.includes("so.com") ||
      refHost.includes("quark.cn")
    ) {
      return { key: "search", label: "搜索引擎", refHost };
    }
    return { key: "referral", label: "其他外链", refHost: refHost.slice(0, 80) };
  }

  // Fallback: detect Chinese mobile app in-app WebViews that strip Referer
  const ua = String(userAgent || "");
  if (/MicroMessenger/i.test(ua)) return { key: "wechat", label: "微信", refHost: "" };
  if (/Aweme|ByteLocale|BytedanceWebview|musical_ly/i.test(ua)) return { key: "douyin", label: "抖音", refHost: "" };
  if (/XiaoHongShu|xhs|discover\//i.test(ua)) return { key: "xiaohongshu", label: "小红书", refHost: "" };
  if (/BiliApp/i.test(ua)) return { key: "bilibili", label: "哔哩哔哩", refHost: "" };
  if (/Weibo/i.test(ua)) return { key: "weibo", label: "微博", refHost: "" };
  if (/\bQQ\//i.test(ua)) return { key: "qq", label: "QQ", refHost: "" };

  return { key: "direct", label: "直接访问", refHost: "" };
}

function roundPct(num, den) {
  if (!den || den <= 0) return 0;
  return Math.round((num / den) * 1000) / 10;
}

export function createAnalyticsService(db, config = {}) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS analytics_daily (
      day TEXT PRIMARY KEY,
      pv INTEGER NOT NULL DEFAULT 0,
      uv INTEGER NOT NULL DEFAULT 0,
      guest_pv INTEGER NOT NULL DEFAULT 0,
      member_pv INTEGER NOT NULL DEFAULT 0,
      detail_views INTEGER NOT NULL DEFAULT 0,
      prompt_copies INTEGER NOT NULL DEFAULT 0,
      guest_likes INTEGER NOT NULL DEFAULT 0,
      member_likes INTEGER NOT NULL DEFAULT 0,
      login_opens INTEGER NOT NULL DEFAULT 0,
      login_successes INTEGER NOT NULL DEFAULT 0,
      studio_visits INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS analytics_daily_uv (
      day TEXT NOT NULL,
      visitor_hash TEXT NOT NULL,
      is_member INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (day, visitor_hash)
    );

    CREATE TABLE IF NOT EXISTS analytics_daily_sources (
      day TEXT NOT NULL,
      source_key TEXT NOT NULL,
      source_label TEXT NOT NULL,
      ref_host TEXT NOT NULL DEFAULT '',
      visits INTEGER NOT NULL DEFAULT 0,
      uv INTEGER NOT NULL DEFAULT 0,
      detail_views INTEGER NOT NULL DEFAULT 0,
      prompt_copies INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (day, source_key, ref_host)
    );
    CREATE INDEX IF NOT EXISTS idx_analytics_sources_day ON analytics_daily_sources(day, visits DESC);

    CREATE TABLE IF NOT EXISTS analytics_daily_source_uv (
      day TEXT NOT NULL,
      source_key TEXT NOT NULL,
      ref_host TEXT NOT NULL DEFAULT '',
      visitor_hash TEXT NOT NULL,
      PRIMARY KEY (day, source_key, ref_host, visitor_hash)
    );

    CREATE TABLE IF NOT EXISTS analytics_daily_entries (
      day TEXT NOT NULL,
      entry_id TEXT NOT NULL,
      detail_views INTEGER NOT NULL DEFAULT 0,
      prompt_copies INTEGER NOT NULL DEFAULT 0,
      likes INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (day, entry_id)
    );
    CREATE INDEX IF NOT EXISTS idx_analytics_entries_day ON analytics_daily_entries(day, detail_views DESC);
  `);

  // Persisted anonymous salt so UV hashing stays consistent across same-day restarts without ever storing raw IPs
  let baseSalt = "";
  try {
    const row = db.prepare("SELECT value_json FROM app_settings WHERE key = 'analytics_uv_salt'").get();
    if (row?.value_json) {
      const parsed = JSON.parse(row.value_json);
      if (typeof parsed === "string" && parsed.length >= 16) baseSalt = parsed;
    }
  } catch {
    // ignore
  }
  if (!baseSalt) {
    baseSalt = crypto.randomBytes(24).toString("hex");
    db.prepare(
      `INSERT INTO app_settings(key, value_json, updated_at)
       VALUES ('analytics_uv_salt', ?, ?)
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
    ).run(JSON.stringify(baseSalt), Date.now());
  }

  let lastPruneAt = 0;

  function maybePrune(nowTs) {
    if (nowTs - lastPruneAt < PRUNE_INTERVAL_MS) return;
    lastPruneAt = nowTs;
    const cutoffDay = formatDayShanghai(nowTs - RETENTION_DAYS * DAY_MS);
    try {
      db.prepare("DELETE FROM analytics_daily_uv WHERE day < ?").run(cutoffDay);
      db.prepare("DELETE FROM analytics_daily_source_uv WHERE day < ?").run(cutoffDay);
      db.prepare("DELETE FROM analytics_daily_sources WHERE day < ?").run(cutoffDay);
      db.prepare("DELETE FROM analytics_daily_entries WHERE day < ?").run(cutoffDay);
      db.prepare("DELETE FROM analytics_daily WHERE day < ?").run(cutoffDay);
    } catch {
      // non-fatal background cleanup
    }
  }

  function makeVisitorHash({ day, ip = "", userAgent = "", userKey = "" }) {
    const identity = userKey
      ? `u:${userKey}`
      : `v:${String(ip || "unknown")}|${String(userAgent || "").slice(0, 120)}`;
    return crypto
      .createHash("sha256")
      .update(`${baseSalt}|${day}|${identity}`)
      .digest("hex")
      .slice(0, 24);
  }

  function recordEvent({
    event,
    entryId = "",
    fromParam = "",
    referrer = "",
    userAgent = "",
    ip = "",
    userKey = "",
    isMember = false,
    siteHost = "",
    nowTs = Date.now(),
  } = {}) {
    const ev = String(event || "").trim();
    if (!ALL_ANALYTICS_EVENTS.has(ev)) return { recorded: false, reason: "invalid_event" };
    if (isBotUserAgent(userAgent)) return { recorded: false, reason: "bot" };

    const day = formatDayShanghai(nowTs);
    const visitorHash = makeVisitorHash({ day, ip, userAgent, userKey });
    const src = classifyTrafficSource({
      fromParam,
      referrer,
      userAgent,
      siteHost: siteHost || config.siteUrl || "",
    });
    const cleanEntryId = String(entryId || "").trim().slice(0, 80);

    maybePrune(nowTs);

    const uvRes = db
      .prepare(
        "INSERT OR IGNORE INTO analytics_daily_uv(day, visitor_hash, is_member, created_at) VALUES (?, ?, ?, ?)"
      )
      .run(day, visitorHash, isMember ? 1 : 0, nowTs);
    const uvDelta = Number(uvRes.changes || 0) > 0 ? 1 : 0;

    const deltas = {
      pv: ev === "page_view" ? 1 : 0,
      uv: uvDelta,
      guestPv: ev === "page_view" && !isMember ? 1 : 0,
      memberPv: ev === "page_view" && isMember ? 1 : 0,
      detailViews: ev === "entry_detail" ? 1 : 0,
      promptCopies: ev === "prompt_copy" ? 1 : 0,
      guestLikes: ev === "guest_like" ? 1 : 0,
      memberLikes: ev === "member_like" ? 1 : 0,
      loginOpens: ev === "login_open" ? 1 : 0,
      loginSuccesses: ev === "login_success" ? 1 : 0,
      studioVisits: ev === "studio_visit" ? 1 : 0,
    };

    db.prepare(`
      INSERT INTO analytics_daily(
        day, pv, uv, guest_pv, member_pv, detail_views, prompt_copies,
        guest_likes, member_likes, login_opens, login_successes, studio_visits, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(day) DO UPDATE SET
        pv = pv + excluded.pv,
        uv = uv + excluded.uv,
        guest_pv = guest_pv + excluded.guest_pv,
        member_pv = member_pv + excluded.member_pv,
        detail_views = detail_views + excluded.detail_views,
        prompt_copies = prompt_copies + excluded.prompt_copies,
        guest_likes = guest_likes + excluded.guest_likes,
        member_likes = member_likes + excluded.member_likes,
        login_opens = login_opens + excluded.login_opens,
        login_successes = login_successes + excluded.login_successes,
        studio_visits = studio_visits + excluded.studio_visits,
        updated_at = excluded.updated_at
    `).run(
      day,
      deltas.pv,
      deltas.uv,
      deltas.guestPv,
      deltas.memberPv,
      deltas.detailViews,
      deltas.promptCopies,
      deltas.guestLikes,
      deltas.memberLikes,
      deltas.loginOpens,
      deltas.loginSuccesses,
      deltas.studioVisits,
      nowTs
    );

    if (ev === "page_view" || ev === "entry_detail" || ev === "prompt_copy") {
      const srcUvRes = db
        .prepare(
          "INSERT OR IGNORE INTO analytics_daily_source_uv(day, source_key, ref_host, visitor_hash) VALUES (?, ?, ?, ?)"
        )
        .run(day, src.key, src.refHost || "", visitorHash);
      const srcUvDelta = Number(srcUvRes.changes || 0) > 0 ? 1 : 0;

      db.prepare(`
        INSERT INTO analytics_daily_sources(
          day, source_key, source_label, ref_host, visits, uv, detail_views, prompt_copies
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(day, source_key, ref_host) DO UPDATE SET
          source_label = excluded.source_label,
          visits = visits + excluded.visits,
          uv = uv + excluded.uv,
          detail_views = detail_views + excluded.detail_views,
          prompt_copies = prompt_copies + excluded.prompt_copies
      `).run(
        day,
        src.key,
        src.label,
        src.refHost || "",
        ev === "page_view" ? 1 : 0,
        srcUvDelta,
        ev === "entry_detail" ? 1 : 0,
        ev === "prompt_copy" ? 1 : 0
      );
    }

    if (cleanEntryId && (ev === "entry_detail" || ev === "prompt_copy" || ev === "guest_like" || ev === "member_like")) {
      db.prepare(`
        INSERT INTO analytics_daily_entries(day, entry_id, detail_views, prompt_copies, likes)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(day, entry_id) DO UPDATE SET
          detail_views = detail_views + excluded.detail_views,
          prompt_copies = prompt_copies + excluded.prompt_copies,
          likes = likes + excluded.likes
      `).run(
        day,
        cleanEntryId,
        ev === "entry_detail" ? 1 : 0,
        ev === "prompt_copy" ? 1 : 0,
        ev === "guest_like" || ev === "member_like" ? 1 : 0
      );
    }

    return { recorded: true, day, source: src };
  }

  function getDashboard({ days = 7, siteUrl = "" } = {}) {
    const clampedDays = Math.max(1, Math.min(90, Math.floor(Number(days) || 7)));
    const dates = buildDateRange(clampedDays);
    const rangeStart = dates[0];
    const rangeEnd = dates[dates.length - 1];

    const dailyRows = db
      .prepare("SELECT * FROM analytics_daily WHERE day >= ? AND day <= ? ORDER BY day ASC")
      .all(rangeStart, rangeEnd);
    const rowByDay = new Map(dailyRows.map((r) => [r.day, r]));

    const summary = {
      pv: 0,
      uv: 0,
      guestPv: 0,
      memberPv: 0,
      detailViews: 0,
      promptCopies: 0,
      guestLikes: 0,
      memberLikes: 0,
      totalLikes: 0,
      loginOpens: 0,
      loginSuccesses: 0,
      studioVisits: 0,
      clickRate: 0,
      copyRate: 0,
      loginRate: 0,
    };

    const daily = dates.map((day) => {
      const r = rowByDay.get(day);
      const pv = Number(r?.pv || 0);
      const uv = Number(r?.uv || 0);
      const guestPv = Number(r?.guest_pv || 0);
      const memberPv = Number(r?.member_pv || 0);
      const detailViews = Number(r?.detail_views || 0);
      const promptCopies = Number(r?.prompt_copies || 0);
      const guestLikes = Number(r?.guest_likes || 0);
      const memberLikes = Number(r?.member_likes || 0);
      const loginOpens = Number(r?.login_opens || 0);
      const loginSuccesses = Number(r?.login_successes || 0);
      const studioVisits = Number(r?.studio_visits || 0);

      summary.pv += pv;
      summary.guestPv += guestPv;
      summary.memberPv += memberPv;
      summary.detailViews += detailViews;
      summary.promptCopies += promptCopies;
      summary.guestLikes += guestLikes;
      summary.memberLikes += memberLikes;
      summary.loginOpens += loginOpens;
      summary.loginSuccesses += loginSuccesses;
      summary.studioVisits += studioVisits;

      return {
        day,
        pv,
        uv,
        guestPv,
        memberPv,
        detailViews,
        promptCopies,
        guestLikes,
        memberLikes,
        totalLikes: guestLikes + memberLikes,
        loginOpens,
        loginSuccesses,
        studioVisits,
        clickRate: roundPct(detailViews, pv),
        copyRate: roundPct(promptCopies, detailViews),
      };
    });

    // Compute accurate range-wide distinct UV from analytics_daily_uv
    const uvRangeRow = db
      .prepare("SELECT COUNT(DISTINCT visitor_hash) AS n FROM analytics_daily_uv WHERE day >= ? AND day <= ?")
      .get(rangeStart, rangeEnd);
    summary.uv = Number(uvRangeRow?.n || 0);
    summary.totalLikes = summary.guestLikes + summary.memberLikes;
    summary.clickRate = roundPct(summary.detailViews, summary.pv);
    summary.copyRate = roundPct(summary.promptCopies, summary.detailViews);
    summary.loginRate = roundPct(summary.loginSuccesses, summary.loginOpens);

    const sourceRows = db
      .prepare(`
        SELECT
          source_key,
          MAX(source_label) AS source_label,
          ref_host,
          SUM(visits) AS visits,
          SUM(uv) AS uv_sum,
          SUM(detail_views) AS detail_views,
          SUM(prompt_copies) AS prompt_copies
        FROM analytics_daily_sources
        WHERE day >= ? AND day <= ?
        GROUP BY source_key, ref_host
        ORDER BY visits DESC, detail_views DESC, uv_sum DESC
        LIMIT 30
      `)
      .all(rangeStart, rangeEnd);

    const totalSourceVisits = sourceRows.reduce((acc, r) => acc + Number(r.visits || 0), 0);
    const sources = sourceRows.map((r) => {
      const visits = Number(r.visits || 0);
      const detailViews = Number(r.detail_views || 0);
      const promptCopies = Number(r.prompt_copies || 0);
      return {
        sourceKey: r.source_key,
        sourceLabel: r.source_label || r.source_key,
        refHost: r.ref_host || "",
        visits,
        uv: Number(r.uv_sum || 0),
        detailViews,
        promptCopies,
        sharePct: roundPct(visits, totalSourceVisits || summary.pv),
      };
    });

    const entryRows = db
      .prepare(`
        SELECT
          a.entry_id,
          SUM(a.detail_views) AS detail_views,
          SUM(a.prompt_copies) AS prompt_copies,
          SUM(a.likes) AS period_likes,
          e.title,
          e.category,
          e.guest_public,
          e.likes_count
        FROM analytics_daily_entries a
        LEFT JOIN entries e ON e.id = a.entry_id
        WHERE a.day >= ? AND a.day <= ?
        GROUP BY a.entry_id
        ORDER BY detail_views DESC, prompt_copies DESC, period_likes DESC
        LIMIT 20
      `)
      .all(rangeStart, rangeEnd);

    const topEntries = entryRows.map((r) => {
      const detailViews = Number(r.detail_views || 0);
      const promptCopies = Number(r.prompt_copies || 0);
      return {
        entryId: r.entry_id,
        title: r.title || r.entry_id,
        category: r.category || "",
        guestPublic: Boolean(r.guest_public),
        detailViews,
        promptCopies,
        periodLikes: Number(r.period_likes || 0),
        totalLikes: Number(r.likes_count || 0),
        copyRate: roundPct(promptCopies, detailViews),
      };
    });

    const cleanBase = String(siteUrl || config.siteUrl || "").replace(/\/+$/, "");
    const trackingLinks = [
      { key: "xiaohongshu", label: "小红书", param: "from=xhs", url: cleanBase ? `${cleanBase}/?from=xhs` : "/?from=xhs" },
      { key: "douyin", label: "抖音", param: "from=dy", url: cleanBase ? `${cleanBase}/?from=dy` : "/?from=dy" },
      { key: "wechat", label: "微信", param: "from=wx", url: cleanBase ? `${cleanBase}/?from=wx` : "/?from=wx" },
      { key: "bilibili", label: "哔哩哔哩", param: "from=bili", url: cleanBase ? `${cleanBase}/?from=bili` : "/?from=bili" },
    ];

    return {
      days: clampedDays,
      today: rangeEnd,
      rangeStart,
      rangeEnd,
      summary,
      daily,
      sources,
      topEntries,
      trackingLinks,
    };
  }

  return {
    recordEvent,
    getDashboard,
  };
}
