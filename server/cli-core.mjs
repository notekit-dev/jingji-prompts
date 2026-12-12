import fs from "node:fs";
import path from "node:path";
import {
  applyCharacterEmotion,
  applySubjectLayout,
  buildAiDraftBlueprint,
  buildDetailPromptForLayout,
  characterLayouts,
  createInitialMonsterSlotState,
  createInitialPropSlotState,
  createInitialSceneSlotState,
  createInitialSlotState,
  EMOTION_GROUPS,
  EMOTION_PRESETS,
  extractAgentDraftVariantItems,
  filterFlavorIdsForStyle,
  filterMasterRecipes,
  findAnyLayout,
  findEmotion,
  generateStudioCandidates,
  getDefaultLayoutId,
  MASTER_STYLE_RECIPES,
  mergeMasterRecipes,
  monsterLayouts,
  NO_EXPRESSION_PRESET,
  normalizeCanonicalStyle,
  normalizeStudioSubject,
  parseCustomFlavorInput,
  propLayouts,
  randomizeUnlockedMonsterSlots,
  randomizeUnlockedPropSlots,
  randomizeUnlockedSceneSlots,
  randomizeUnlockedSlots,
  resolveDetailLayoutState,
  resolveEffectiveAspectRatio,
  resolveEmotionForCard,
  sanitizeCustomFlavorsForStyle,
  sceneLayouts,
  setDynamicStudioParts,
} from "../public/studio-logic.js";
import { getRuntimeFilePath, isLoopbackUrl, readRuntimeInfo } from "./runtime-file.mjs";

const CLI_VERSION = "1.0.0";
const TERMINAL_TASK_STATUSES = new Set([
  "succeeded",
  "failed",
  "timeout",
  "cancelled",
  "blocked_by_safety",
]);

class CliError extends Error {
  constructor(message, { code = "CLI_ERROR", exitCode = 1, details = undefined } = {}) {
    super(message);
    this.code = code;
    this.exitCode = exitCode;
    this.details = details;
  }
}

const VALUE_FLAGS = new Set([
  "url",
  "category",
  "cat",
  "theme",
  "gender",
  "age",
  "age-band",
  "body-type",
  "size-tier",
  "style",
  "model",
  "model-version",
  "sort",
  "limit",
  "offset",
  "layout",
  "subject",
  "status",
  "slot",
  "q",
  "recipe",
  "backdrop",
  "motif",
  "palette",
  "emotion",
  "flavors",
  "goal",
  "goal-file",
  "prompt",
  "prompt-file",
  "title",
  "summary",
  "notes",
  "aspect",
  "res",
  "resolution",
  "count",
  "timeout",
  "out",
  "download-image",
  "filter",
  "source-entry",
  "image",
]);

const MULTI_FLAGS = new Set(["image"]);

function parseArgv(argv) {
  const positionals = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = String(argv[i] ?? "");
    if (arg === "--") {
      for (let j = i + 1; j < argv.length; j++) positionals.push(String(argv[j] ?? ""));
      break;
    }
    if (arg === "-h" || arg === "--help") {
      flags.help = true;
      continue;
    }
    if (arg === "-v" || arg === "--version") {
      flags.version = true;
      continue;
    }
    if (arg.startsWith("--")) {
      const eqIdx = arg.indexOf("=");
      if (eqIdx !== -1) {
        const k = arg.slice(2, eqIdx);
        const v = arg.slice(eqIdx + 1);
        if (MULTI_FLAGS.has(k)) {
          if (!Array.isArray(flags[k])) flags[k] = [];
          flags[k].push(v);
        } else {
          flags[k] = v;
        }
      } else {
        const k = arg.slice(2);
        if (k.startsWith("no-")) {
          flags[k.slice(3)] = false;
        } else if (VALUE_FLAGS.has(k) && i + 1 < argv.length && !String(argv[i + 1]).startsWith("--")) {
          const v = String(argv[++i]);
          if (MULTI_FLAGS.has(k)) {
            if (!Array.isArray(flags[k])) flags[k] = [];
            flags[k].push(v);
          } else {
            flags[k] = v;
          }
        } else {
          flags[k] = true;
        }
      }
      continue;
    }
    positionals.push(arg);
  }
  return { positionals, flags };
}

function readUtf8FileTrimmed(filePath) {
  const abs = path.resolve(String(filePath));
  if (!fs.existsSync(abs)) {
    throw new CliError(`找不到文件：${abs}`, { code: "FILE_NOT_FOUND", exitCode: 2 });
  }
  return fs.readFileSync(abs, "utf8").replace(/^\uFEFF/, "").trim();
}

function readStdinText() {
  try {
    return fs.readFileSync(0, "utf8").replace(/^\uFEFF/, "").trim();
  } catch {
    return "";
  }
}

function resolveTextFlag(flags, textKey, fileKey) {
  if (flags[fileKey]) return readUtf8FileTrimmed(flags[fileKey]);
  const raw = flags[textKey];
  if (raw === "-") return readStdinText();
  return typeof raw === "string" ? raw.trim() : "";
}

async function probeHealth(baseUrl, fetchImpl = fetch) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 2500);
  try {
    const res = await fetchImpl(`${baseUrl}/api/health`, {
      headers: { Connection: "close" },
      signal: ctrl.signal,
    });
    if (!res.ok) return null;
    const json = await res.json();
    return json?.ok ? json : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function resolveTargetServer(flags, fetchImpl = fetch) {
  const explicit = String(flags.url || process.env.JINGJI_BASE_URL || "").trim().replace(/\/+$/, "");
  if (explicit) {
    if (!isLoopbackUrl(explicit)) {
      throw new CliError(
        `安全限制：jingji CLI 仅允许连接本机回环地址（http://127.0.0.1 或 http://localhost），已拒绝：${explicit}`,
        { code: "LOOPBACK_ONLY", exitCode: 2 }
      );
    }
    const health = await probeHealth(explicit, fetchImpl);
    if (!health) {
      throw new CliError(`无法连接到本机镜集服务：${explicit}（请确认镜集桌面版或本地服务正在运行）`, {
        code: "SERVER_UNREACHABLE",
        exitCode: 2,
      });
    }
    if (health.mode === "online") {
      throw new CliError("jingji CLI 仅支持连接本地单机版或独立桌面版私库，不支持连接线上服务。", {
        code: "MODE_NOT_ALLOWED",
        exitCode: 2,
      });
    }
    return { baseUrl: explicit, health, source: flags.url ? "flag" : "env" };
  }

  const candidates = [];
  const rt = readRuntimeInfo();
  if (rt?.url && isLoopbackUrl(rt.url)) {
    candidates.push({ url: rt.url.replace(/\/+$/, ""), source: "runtime.json" });
  }
  const fallback = "http://127.0.0.1:8787";
  if (!candidates.some((c) => c.url === fallback)) {
    candidates.push({ url: fallback, source: "default" });
  }

  for (const cand of candidates) {
    const health = await probeHealth(cand.url, fetchImpl);
    if (health && health.mode !== "online") {
      return { baseUrl: cand.url, health, source: cand.source };
    }
  }

  throw new CliError(
    `未检测到运行中的镜集桌面版或本地服务（已检查 ${getRuntimeFilePath()} 与 http://127.0.0.1:8787）。请先启动「镜集.exe」或运行本地服务。`,
    { code: "SERVER_UNREACHABLE", exitCode: 2 }
  );
}

async function apiJson(baseUrl, pathname, { method = "GET", body = undefined, fetchImpl = fetch } = {}) {
  const headers = { Connection: "close" };
  let payload;
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const res = await fetchImpl(`${baseUrl}${pathname}`, { method, headers, body: payload });
  let parsed = null;
  try {
    parsed = await res.json();
  } catch {
    parsed = null;
  }
  if (!res.ok || !parsed?.ok) {
    const status = res.status;
    const code =
      status === 401
        ? "AUTH_REQUIRED"
        : status === 403
          ? "FORBIDDEN"
          : parsed?.code || `HTTP_${status}`;
    const msg =
      status === 401
        ? "镜集桌面版尚未完成官网邮箱登录授权（或登录态已过期/被下线），请先打开「镜集.exe」完成登录后再执行 CLI。"
        : parsed?.message || parsed?.error || `请求失败（HTTP ${status}）`;
    throw new CliError(msg, { code, exitCode: status === 401 || status === 403 ? 2 : 1 });
  }
  return parsed.data;
}

function guessImageMime(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".webp") return "image/webp";
  return "application/octet-stream";
}

function extFromMime(mime) {
  const m = String(mime || "").toLowerCase();
  if (m.includes("png")) return ".png";
  if (m.includes("jpeg") || m.includes("jpg")) return ".jpg";
  if (m.includes("webp")) return ".webp";
  return ".bin";
}

async function uploadLocalImage(baseUrl, filePath, fetchImpl = fetch) {
  const abs = path.resolve(String(filePath));
  if (!fs.existsSync(abs)) {
    throw new CliError(`找不到图片文件：${abs}`, { code: "FILE_NOT_FOUND", exitCode: 2 });
  }
  const buf = fs.readFileSync(abs);
  const res = await fetchImpl(`${baseUrl}/api/v1/prompts/admin/images`, {
    method: "POST",
    headers: { "Content-Type": guessImageMime(abs), Connection: "close" },
    body: buf,
  });
  let parsed = null;
  try {
    parsed = await res.json();
  } catch {
    parsed = null;
  }
  if (!res.ok || !parsed?.ok) {
    throw new CliError(parsed?.message || `图片上传失败（HTTP ${res.status}）`, {
      code: res.status === 401 ? "AUTH_REQUIRED" : parsed?.code || "UPLOAD_FAILED",
      exitCode: res.status === 401 ? 2 : 1,
    });
  }
  return parsed.data;
}

async function downloadMediaToFile(baseUrl, mediaId, outPath, { fetchImpl = fetch, index = 0, total = 1 } = {}) {
  const res = await fetchImpl(`${baseUrl}/api/media/${encodeURIComponent(mediaId)}`, {
    headers: { Connection: "close" },
  });
  if (!res.ok) {
    throw new CliError(`下载图片失败（${mediaId}, HTTP ${res.status}）`, {
      code: res.status === 401 ? "AUTH_REQUIRED" : "DOWNLOAD_FAILED",
      exitCode: res.status === 401 ? 2 : 1,
    });
  }
  const mime = res.headers.get("content-type") || "image/webp";
  const ext = extFromMime(mime);
  const buf = Buffer.from(await res.arrayBuffer());

  let targetPath = path.resolve(String(outPath));
  const looksLikeDir =
    outPath.endsWith("/") ||
    outPath.endsWith("\\") ||
    (fs.existsSync(targetPath) && fs.statSync(targetPath).isDirectory()) ||
    !path.extname(targetPath);

  if (looksLikeDir) {
    fs.mkdirSync(targetPath, { recursive: true });
    targetPath = path.join(targetPath, `${mediaId}${total > 1 ? `-${index + 1}` : ""}${ext}`);
  } else {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    if (total > 1) {
      const parsed = path.parse(targetPath);
      targetPath = path.join(parsed.dir, `${parsed.name}-${index + 1}${parsed.ext || ext}`);
    }
  }
  fs.writeFileSync(targetPath, buf);
  return { path: targetPath, bytes: buf.length, mime };
}

async function waitForTasks(baseUrl, taskIds, { timeoutSec = 240, pollMs = 1500, fetchImpl = fetch } = {}) {
  const deadline = Date.now() + Math.max(5, Number(timeoutSec) || 240) * 1000;
  const results = new Map();
  while (Date.now() < deadline) {
    let pendingCount = 0;
    for (const id of taskIds) {
      if (results.has(id)) continue;
      const task = await apiJson(baseUrl, `/api/v1/prompts/tasks/${encodeURIComponent(id)}`, { fetchImpl });
      if (TERMINAL_TASK_STATUSES.has(task.status)) {
        results.set(id, task);
      } else {
        pendingCount++;
      }
    }
    if (pendingCount === 0) break;
    await new Promise((r) => setTimeout(r, pollMs));
  }
  const ordered = [];
  for (const id of taskIds) {
    if (results.has(id)) {
      ordered.push(results.get(id));
    } else {
      const latest = await apiJson(baseUrl, `/api/v1/prompts/tasks/${encodeURIComponent(id)}`, { fetchImpl });
      ordered.push(latest);
    }
  }
  return ordered;
}

function formatHelp() {
  return `镜集 · 本地私库与 Agent 命令行工具 (jingji CLI v${CLI_VERSION})

用法：
  jingji <命令> [子命令] [选项]

全局选项：
  --json                 输出结构化 JSON（强烈推荐 Agent / 脚本使用）
  --url <url>            指定本机服务地址（仅限 127.0.0.1 / localhost，默认自动发现运行中的镜集）
  --help, -h             查看帮助

命令列表：
  1. 状态体检
     jingji status [--refresh-balance] [--json]

  2. 检索、看详情与切换多视图版面
     jingji search [关键词] [--category character|monster|scene|prop|short_style|voice]
                   [--theme 题材] [--gender 女|男] [--style 画风] [--model GPT|NanoBanana]
                   [--sort newest|popular] [--favorites] [--limit 10] [--offset 0] [--with-prompt] [--json]
     jingji show <entryId> [--layout <layoutId>] [--emotion <E00..E36|情绪ID|中文名|clear>] [--download-image <保存路径>] [--json]
     jingji layouts [--subject character|monster|scene|prop] [--json]
     jingji emotions [--q 情绪分组] [--json]
     jingji recipes list [--subject character|monster|scene|prop] [--style 真人写实|半写实国漫|3D 卡通] [--theme 题材] [--status published|pending|all] [--q 关键词] [--json]
     jingji parts list [--subject character|monster|scene|prop] [--slot hair|clothing|architecture|form|...] [--q 关键词] [--json]

  3. 提示词拼装与 AI 润色
     jingji compose [--subject character|monster|scene|prop] [--layout <layoutId>] [--recipe <slug或中文名>]
                    [--theme 题材] [--gender 女|男] [--age 青年] [--body-type ...] [--size-tier ...]
                    [--style 画风] [--backdrop dark-ink|light-studio|...] [--motif ...] [--palette ...]
                    [--emotion <E00..E36|情绪ID|中文名|rotate>] [--flavors "形容词1,形容词2"] [--goal "方向" | --goal-file ./g.txt]
                    [--count 1..4] [--ai] [--no-wait] [--timeout 180] [--json]
     jingji polish  [--prompt "..." | --prompt-file ./p.txt] [--goal "润色方向"]
                    [--no-wait] [--timeout 180] [--json]

  4. 调用本机 API Key 生图与任务管理
     jingji generate [--prompt "..." | --prompt-file ./p.txt] [--title "标题"]
                     [--model gpt-2|...] [--aspect 16:9|2:3|1:1|3:4|9:16|auto] [--res 1K|2K|4K]
                     [--count 1..4] [--wait] [--timeout 300] [--out <文件或目录>]
                     [--publish] [--category character] [--theme 题材] [--style 画风] [--json]
     jingji task list [--filter all|image|agent|active|done] [--limit 20] [--json]
     jingji task status <taskId> [--wait] [--timeout 300] [--out <文件或目录>] [--json]
     jingji task cancel <taskId> [--json]

  5. 自动化养库与提炼
     jingji entry add --title "标题" [--prompt "..." | --prompt-file ./p.txt]
                      [--category character|monster|scene|prop|short_style|voice]
                      [--theme 题材] [--gender 女|男] [--age-band 青年] [--style 画风]
                      [--model GPT] [--model-version "GPT Image 2"] [--layout <layoutId>]
                      [--summary "摘要"] [--notes "备注"] [--image ./a.png ...] [--draft] [--json]
     jingji entry update <entryId> [--title "新标题"] [--prompt "..." | --prompt-file ./p.txt]
                         [--theme 题材] [--style 画风] [--json]
     jingji entry delete <entryId> --yes [--json]
     jingji parts extract [--prompt "..." | --prompt-file ./p.txt] [--subject character|monster|scene|prop]
                          [--save] [--source-entry <entryId>] [--json]
     jingji recipe distill [--prompt "..." | --prompt-file ./p.txt] [--subject character|monster|scene|prop]
                           [--source-image <imageId>] [--no-vision] [--save] [--publish] [--json]
`;
}

function summarizeHuman(cmd, data) {
  if (cmd === "status") {
    const lines = [
      `镜集服务：${data.serverUrl}（模式：${data.mode}，来源：${data.discoverySource}）`,
      `账号授权：${data.authenticated ? `已授权（${data.user?.email || data.user?.username || "local"}）` : "未登录（请先在镜集.exe 登录）"}`,
    ];
    if (data.catalog) {
      lines.push(`本地私库：共 ${data.catalog.totalApprovedCount} 条设定`);
    }
    if (data.ai) {
      lines.push(
        `生图网关：${data.ai.yirConfigured ? `已配置 (${data.ai.yirMask || "****"})` : "未配置"} | 文本大模型：${data.ai.llmConfigured ? `已配置 (${data.ai.llmMask || "****"})` : "未配置"}`
      );
      if (data.ai.yirBalance?.ok) {
        lines.push(`Yir 余额：${data.ai.yirBalance.remainMoney} ${data.ai.yirBalance.currency || "USD"}`);
      }
    }
    return lines.join("\n");
  }
  if (cmd === "search") {
    const lines = [`匹配 ${data.total} 条，当前显示 ${data.items.length} 条：`];
    for (const it of data.items) {
      const tags = [it.category, it.meta?.theme, it.meta?.style].filter(Boolean).join(" · ");
      lines.push(`  - [${it.id}] ${it.title}${tags ? ` (${tags})` : ""}`);
    }
    return lines.join("\n");
  }
  if (cmd === "show") {
    const lines = [
      `[${data.id}] ${data.title} (${data.category})`,
      data.layoutSwitched ? `版面：已切换为 ${data.layoutId}` : "",
      data.emotionSwitched
        ? `情绪：已切换为 ${data.emotionOrder ? `${data.emotionOrder} · ` : ""}${data.emotionLabel} (${data.emotionId})`
        : "",
      data.downloadedImage ? `已保存图片：${data.downloadedImage.path}` : "",
      "--- 提示词 ---",
      data.prompt || data.body || "",
    ].filter(Boolean);
    return lines.join("\n");
  }
  if (cmd === "emotions" || cmd === "emotion") {
    const lines = [`共 ${data.total} 种人物表情与情绪（${data.groups} 组）+ 基准 E00：`];
    if (data.base) {
      lines.push(`  - [${data.base.order}] [${data.base.id}] ${data.base.groupLabelZh} · ${data.base.labelZh}：${data.base.summaryZh || data.base.description}`);
    }
    for (const it of data.items) {
      lines.push(`  - [${it.order || ""}] [${it.id}] ${it.groupLabelZh} · ${it.labelZh}：${it.description}`);
    }
    return lines.join("\n");
  }
  if (cmd === "layouts") {
    const lines = [];
    for (const l of data.items) {
      lines.push(`  - ${l.id}  [${l.order}] ${l.label} (${l.recommendedAspect || "16:9"})`);
    }
    return lines.join("\n");
  }
  if (cmd === "compose") {
    const lines = [`已生成 ${data.candidates.length} 组提示词（引擎：${data.engine}，版面：${data.layoutId}）：`];
    data.candidates.forEach((c, idx) => {
      lines.push(`\n=== 方案 ${idx + 1}: ${c.headline || ""} ===\n${c.prompt}`);
    });
    return lines.join("\n");
  }
  if (cmd === "polish") {
    if (data.polishedPrompt) return data.polishedPrompt;
    return `润色任务已提交：${data.task?.id}（状态：${data.task?.status}）`;
  }
  if (cmd === "generate") {
    const lines = [`已提交 ${data.jobs.length} 个生图任务：`];
    for (const j of data.jobs) {
      const extra = [];
      if (j.downloadedImage?.path) extra.push(`文件=${j.downloadedImage.path}`);
      if (j.publishedEntryId) extra.push(`词库=${j.publishedEntryId}`);
      if (j.errorMessage) extra.push(`错误=${j.errorMessage}`);
      lines.push(`  - [${j.id}] ${j.status}${extra.length ? ` (${extra.join(", ")})` : ""}`);
    }
    return lines.join("\n");
  }
  return JSON.stringify(data, null, 2);
}

async function handleStatus(baseUrl, discoverySource, flags, fetchImpl) {
  const session = await apiJson(baseUrl, "/api/v1/account/session", { fetchImpl });
  const authenticated = Boolean(session?.user);
  const out = {
    serverUrl: baseUrl,
    discoverySource,
    mode: session?.mode || "local",
    siteName: session?.siteName || "",
    authenticated,
    user: session?.user
      ? {
          username: session.user.username,
          email: session.user.email || "",
          role: session.user.role,
        }
      : null,
    desktopAuth: session?.desktopAuth
      ? {
          offline: Boolean(session.desktopAuth.offline),
          graceRemainingMs: Number(session.desktopAuth.graceRemainingMs || 0),
          officialSiteUrl: session.desktopAuth.officialSiteUrl || "",
        }
      : null,
    capabilities: session?.capabilities || {},
    catalog: null,
    ai: null,
  };

  if (authenticated) {
    const [facets, aiCfg] = await Promise.all([
      apiJson(baseUrl, "/api/v1/prompts/facets", { fetchImpl }).catch(() => null),
      apiJson(baseUrl, "/api/v1/prompts/admin/ai-config", { fetchImpl }).catch(() => null),
    ]);
    if (facets) {
      out.catalog = {
        totalApprovedCount: Number(facets.totalApprovedCount ?? 0),
        categories: facets.categories || {},
        favoritesCount: Number(facets.favoritesCount || 0),
      };
    }
    if (aiCfg) {
      let yirBalance = null;
      if (aiCfg.yirApiKeyConfigured || aiCfg.yirEnvKeyConfigured) {
        const refreshQ = flags["refresh-balance"] ? "?refresh=1" : "";
        yirBalance = await apiJson(baseUrl, `/api/v1/prompts/yir/balance${refreshQ}`, { fetchImpl }).catch(() => null);
      }
      out.ai = {
        yirConfigured: Boolean(aiCfg.yirApiKeyConfigured || aiCfg.yirEnvKeyConfigured),
        yirMask: aiCfg.yirApiKeyMask || "",
        llmConfigured: Boolean(aiCfg.apiKeyConfigured || aiCfg.envKeyConfigured),
        llmMask: aiCfg.apiKeyMask || "",
        chatModel: aiCfg.chatModelId || aiCfg.chatModel || "",
        enabledModels: (aiCfg.imagePresets || [])
          .filter((p) => p.enabled !== false)
          .map((p) => ({ key: p.key, label: p.label, isDefault: Boolean(p.isDefault) })),
        yirBalance: yirBalance
          ? {
              ok: Boolean(yirBalance.ok),
              remainMoney: yirBalance.remainMoney ?? null,
              currency: yirBalance.currency || "USD",
            }
          : null,
      };
    }
  }
  return out;
}

async function handleSearch(baseUrl, rest, flags, fetchImpl) {
  const qText = String(flags.q || rest.join(" ") || "").trim();
  const qs = new URLSearchParams();
  if (qText) qs.set("q", qText);
  if (flags.category || flags.cat) qs.set("category", String(flags.category || flags.cat));
  if (flags.theme) qs.set("theme", String(flags.theme));
  if (flags.gender) qs.set("gender", String(flags.gender));
  if (flags.style) qs.set("style", String(flags.style));
  if (flags.model) qs.set("model", String(flags.model));
  if (flags["age-band"] || flags.age) qs.set("ageBand", String(flags["age-band"] || flags.age));
  if (flags["body-type"]) qs.set("bodyType", String(flags["body-type"]));
  if (flags["size-tier"]) qs.set("sizeTier", String(flags["size-tier"]));
  if (flags.sort) qs.set("sort", String(flags.sort));
  if (flags.favorites) qs.set("favorites", "true");
  qs.set("moderationStatus", "approved");
  qs.set("limit", String(Math.min(50, Math.max(1, Number(flags.limit || 10)))));
  qs.set("offset", String(Math.max(0, Number(flags.offset || 0))));

  const data = await apiJson(baseUrl, `/api/v1/prompts/entries?${qs.toString()}`, { fetchImpl });
  const includePrompt = Boolean(flags["with-prompt"]);
  return {
    total: Number(data.total || 0),
    items: (data.items || []).map((it) => ({
      id: it.id,
      title: it.title,
      category: it.category,
      summary: it.summary || it.meta?.summary || "",
      meta: it.meta || {},
      images: (it.images || []).map((im) => ({ id: im.id, width: im.width, height: im.height })),
      likesCount: it.likesCount || 0,
      updatedAt: it.updatedAt,
      ...(includePrompt ? { prompt: it.body || it.prompt || "" } : {}),
    })),
  };
}

async function handleShow(baseUrl, rest, flags, fetchImpl) {
  const entryId = String(rest[0] || "").trim();
  if (!entryId) {
    throw new CliError("请提供条目 ID，例如：jingji show ent_xxxx", { code: "MISSING_ARG", exitCode: 2 });
  }
  const entry = await apiJson(baseUrl, `/api/v1/prompts/entries/${encodeURIComponent(entryId)}`, { fetchImpl });
  const basePrompt = String(entry.body || entry.prompt || "").trim();
  let finalPrompt = basePrompt;
  let layoutSwitched = false;
  let emotionSwitched = false;
  const targetLayoutId = String(flags.layout || "").trim();
  const rawEmotion = String(flags.emotion || "").trim();
  let emotionPreset = null;

  const layoutState = resolveDetailLayoutState({
    prompt: basePrompt,
    category: entry.category,
    explicitLayoutId: entry.meta?.layoutId || "",
  });

  if (targetLayoutId) {
    const foundLayout = findAnyLayout(targetLayoutId);
    if (!foundLayout) {
      throw new CliError(`未知的版面 ID：${targetLayoutId}（请运行 jingji layouts 查看可用 ID）`, {
        code: "INVALID_LAYOUT",
        exitCode: 2,
      });
    }
    layoutSwitched = targetLayoutId !== layoutState.originalLayoutId;
  }

  let targetEmotionId = "";
  if (rawEmotion) {
    if (["clear", "auto", "清除"].includes(rawEmotion.toLowerCase())) {
      targetEmotionId = "__clear__";
      if (layoutState.subjectType === "character" && layoutState.originalEmotionId) {
        emotionSwitched = true;
      }
    } else {
      emotionPreset = findEmotion(rawEmotion);
      if (!emotionPreset) {
        throw new CliError(`未知的表情情绪：${rawEmotion}（请运行 jingji emotions 查看 E00 及全部 36 种情绪）`, {
          code: "INVALID_EMOTION",
          exitCode: 2,
        });
      }
      targetEmotionId = emotionPreset.id;
      if (layoutState.subjectType === "character" && emotionPreset.id !== layoutState.originalEmotionId) {
        emotionSwitched = true;
      }
    }
  }

  if (targetLayoutId || emotionSwitched) {
    finalPrompt = buildDetailPromptForLayout({
      basePrompt,
      targetLayoutId,
      originalLayoutId: layoutState.originalLayoutId,
      subjectType: layoutState.subjectType,
      targetEmotionId,
      originalEmotionId: layoutState.originalEmotionId,
    });
  }

  let downloadedImage = null;
  if (flags["download-image"] && entry.images?.[0]?.id) {
    downloadedImage = await downloadMediaToFile(baseUrl, entry.images[0].id, String(flags["download-image"]), {
      fetchImpl,
    });
  }

  const activeEmotionId =
    layoutState.subjectType !== "character"
      ? ""
      : targetEmotionId === "__clear__"
        ? ""
        : emotionPreset?.id || layoutState.originalEmotionId || "";
  const activeEmotionObj = activeEmotionId ? findEmotion(activeEmotionId) : null;

  return {
    id: entry.id,
    title: entry.title,
    category: entry.category,
    summary: entry.summary || entry.meta?.summary || "",
    meta: entry.meta || {},
    originalLayoutId: layoutState.originalLayoutId || "",
    layoutId: targetLayoutId || layoutState.originalLayoutId || "",
    layoutSwitched,
    originalEmotionId: layoutState.originalEmotionId || "",
    emotionId: activeEmotionId,
    emotionOrder: activeEmotionObj?.order || "",
    emotionLabel: activeEmotionObj?.labelZh || "",
    emotionSwitched,
    prompt: finalPrompt,
    ...(layoutSwitched || emotionSwitched ? { originalPrompt: basePrompt } : {}),
    images: (entry.images || []).map((im) => ({ id: im.id, width: im.width, height: im.height })),
    downloadedImage,
    updatedAt: entry.updatedAt,
  };
}

function handleEmotions(flags) {
  const groupFilter = String(flags.q || flags.group || "").trim().toLowerCase();
  const groups = EMOTION_GROUPS.filter(
    (g) => !groupFilter || g.id.toLowerCase() === groupFilter || g.labelZh.toLowerCase().includes(groupFilter)
  );
  const items = groups.flatMap((g) =>
    g.items.map((it) => ({
      id: it.id,
      order: it.order,
      labelZh: it.labelZh,
      labelEn: it.labelEn,
      groupId: g.id,
      groupLabelZh: g.labelZh,
      description: it.description,
    }))
  );
  return {
    total: items.length,
    groups: groups.length,
    base: {
      id: NO_EXPRESSION_PRESET.id,
      order: NO_EXPRESSION_PRESET.order,
      labelZh: NO_EXPRESSION_PRESET.labelZh,
      labelEn: NO_EXPRESSION_PRESET.labelEn,
      groupId: NO_EXPRESSION_PRESET.groupId,
      groupLabelZh: NO_EXPRESSION_PRESET.groupLabelZh,
      summaryZh: NO_EXPRESSION_PRESET.summaryZh,
      description: NO_EXPRESSION_PRESET.description,
    },
    items,
  };
}

function handleLayouts(flags) {
  const subj = String(flags.subject || "").trim().toLowerCase();
  const list = [];
  const pushGroup = (subjectType, layouts) => {
    for (const l of layouts) {
      list.push({
        subjectType,
        id: l.id,
        order: l.order,
        label: l.label,
        recommendedAspect: l.recommendedAspect || "16:9",
        summary: l.summary || "",
      });
    }
  };
  if (!subj || subj === "character") pushGroup("character", characterLayouts);
  if (!subj || subj === "monster") pushGroup("monster", monsterLayouts);
  if (!subj || subj === "scene") pushGroup("scene", sceneLayouts);
  if (!subj || subj === "prop") pushGroup("prop", propLayouts);
  return { total: list.length, items: list };
}

async function handleRecipes(baseUrl, rest, flags, fetchImpl) {
  const sub = String(rest[0] || "list").toLowerCase();
  if (sub === "distill") {
    return handleRecipeDistill(baseUrl, flags, fetchImpl);
  }
  if (sub !== "list") {
    throw new CliError(`未知的 recipes 子命令：${sub}（支持 list / distill）`, { code: "INVALID_SUBCOMMAND", exitCode: 2 });
  }
  const status = String(flags.status || "published").trim();
  const subjectType = String(flags.subject || "").trim();
  const styleFilter = normalizeCanonicalStyle(flags.style || "");
  const themeFilter = String(flags.theme || "").trim();
  const q = String(flags.q || "").trim();

  if (status === "published") {
    const pub = await apiJson(baseUrl, "/api/v1/prompts/recipes", { fetchImpl });
    let merged = mergeMasterRecipes(pub?.items || [], pub?.managedSlugs || [], {
      subjectType: subjectType || "all",
    });
    if (styleFilter || themeFilter) {
      merged = filterMasterRecipes(merged, { theme: themeFilter, style: styleFilter }).items;
    }
    if (q) {
      const ql = q.toLowerCase();
      merged = merged.filter((r) =>
        `${r.id || ""} ${r.slug || ""} ${r.labelZh || ""} ${r.labelEn || ""} ${r.theme || ""} ${r.contrastFormula || ""}`
          .toLowerCase()
          .includes(ql)
      );
    }
    return {
      total: merged.length,
      items: merged.map((r) => ({
        slug: r.slug || r.id,
        labelZh: r.labelZh,
        labelEn: r.labelEn || "",
        subjectType: r.subjectType || "character",
        theme: r.theme || "",
        style: r.style || "",
        layoutId: r.layoutId || "",
        backdropId: r.backdropId || "",
        contrastFormula: r.contrastFormula || "",
        customFlavors: r.customFlavors || [],
        swatches: r.swatches || [],
      })),
    };
  }

  const qs = new URLSearchParams();
  if (subjectType) qs.set("subjectType", subjectType);
  if (status && status !== "all") qs.set("status", status);
  if (q) qs.set("q", q);
  const res = await apiJson(baseUrl, `/api/v1/prompts/admin/recipes?${qs.toString()}`, { fetchImpl });
  return {
    total: (res.items || []).length,
    counts: res.counts || {},
    items: (res.items || []).map((r) => ({
      id: r.id,
      slug: r.slug,
      status: r.status,
      labelZh: r.labelZh,
      subjectType: r.subjectType || "character",
      theme: r.theme || "",
      style: r.style || "",
      layoutId: r.layoutId || "",
      contrastFormula: r.contrastFormula || "",
      customFlavors: r.customFlavors || [],
    })),
  };
}

async function handleParts(baseUrl, rest, flags, fetchImpl) {
  const sub = String(rest[0] || "list").toLowerCase();
  if (sub === "extract") {
    return handlePartsExtract(baseUrl, flags, fetchImpl);
  }
  if (sub !== "list") {
    throw new CliError(`未知的 parts 子命令：${sub}（支持 list / extract）`, { code: "INVALID_SUBCOMMAND", exitCode: 2 });
  }
  const qs = new URLSearchParams();
  if (flags.subject) qs.set("subjectType", String(flags.subject));
  if (flags.slot) qs.set("slotKey", String(flags.slot));
  if (flags.q) qs.set("q", String(flags.q));
  const res = await apiJson(baseUrl, `/api/v1/prompts/admin/parts?${qs.toString()}`, { fetchImpl });
  return {
    total: Number(res.total || (res.items || []).length),
    items: (res.items || []).map((p) => ({
      id: p.id,
      subjectType: p.subjectType,
      slotKey: p.slotKey,
      shortLabel: p.shortLabel,
      description: p.description,
      theme: p.theme || "",
      gender: p.gender || "",
      style: p.style || "",
      sourceEntryId: p.sourceEntryId || "",
    })),
  };
}

async function handleCompose(baseUrl, flags, fetchImpl) {
  const subjectType = normalizeStudioSubject(flags.subject || "character");
  const count = Math.max(1, Math.min(4, Number(flags.count || 1)));
  const goal = resolveTextFlag(flags, "goal", "goal-file");

  // Load live dynamic parts & recipes from running JingJi server
  const [partsPayload, recipesPayload] = await Promise.all([
    apiJson(baseUrl, "/api/v1/prompts/parts", { fetchImpl }).catch(() => null),
    apiJson(baseUrl, "/api/v1/prompts/recipes", { fetchImpl }).catch(() => null),
  ]);
  if (partsPayload) setDynamicStudioParts(partsPayload);
  const allRecipes = mergeMasterRecipes(recipesPayload?.items || [], recipesPayload?.managedSlugs || [], {
    subjectType,
  });

  // Optional Master Style Recipe resolution
  let matchedRecipe = null;
  if (flags.recipe) {
    const q = String(flags.recipe).trim().toLowerCase();
    matchedRecipe =
      allRecipes.find(
        (r) =>
          String(r.slug || r.id || "").toLowerCase() === q ||
          String(r.labelZh || "").toLowerCase() === q ||
          String(r.labelZh || "").toLowerCase().includes(q)
      ) || null;
    if (!matchedRecipe) {
      throw new CliError(`未找到大师配方：${flags.recipe}（请运行 jingji recipes list 查看可用配方）`, {
        code: "RECIPE_NOT_FOUND",
        exitCode: 2,
      });
    }
  }

  const layoutId =
    String(flags.layout || "").trim() ||
    String(matchedRecipe?.layoutId || "").trim() ||
    getDefaultLayoutId(subjectType);

  if (!findAnyLayout(layoutId)) {
    throw new CliError(`未知的版面 ID：${layoutId}（请运行 jingji layouts 查看可用 ID）`, {
      code: "INVALID_LAYOUT",
      exitCode: 2,
    });
  }

  const theme = String(flags.theme || matchedRecipe?.theme || "").trim();
  const gender = String(flags.gender || "").trim();
  const ageBand = String(flags["age-band"] || flags.age || "").trim();
  const bodyType = String(flags["body-type"] || matchedRecipe?.bodyType || "").trim();
  const sizeTier = String(flags["size-tier"] || matchedRecipe?.sizeTier || "").trim();
  const style = normalizeCanonicalStyle(flags.style || matchedRecipe?.style || "");
  const backdropId = String(flags.backdrop || matchedRecipe?.backdropId || "").trim();
  const motifId = String(flags.motif || matchedRecipe?.motifId || "").trim();
  const paletteId = String(flags.palette || matchedRecipe?.paletteId || "").trim();
  const rawEmotionFlag = String(flags.emotion || "").trim();
  let emotionId = "";
  if (rawEmotionFlag && subjectType === "character") {
    if (rawEmotionFlag.toLowerCase() === "rotate") {
      emotionId = "rotate";
    } else {
      const matchedEmotion = findEmotion(rawEmotionFlag);
      if (!matchedEmotion) {
        throw new CliError(`未知的表情情绪：${rawEmotionFlag}（请运行 jingji emotions 查看可用表情，或传 rotate 自动轮换）`, {
          code: "INVALID_EMOTION",
          exitCode: 2,
        });
      }
      emotionId = matchedEmotion.id;
    }
  }
  const flavorIds = filterFlavorIdsForStyle(
    Array.isArray(matchedRecipe?.flavorIds) ? [...matchedRecipe.flavorIds] : [],
    style
  );
  const customFlavors = sanitizeCustomFlavorsForStyle(
    [
      ...(Array.isArray(matchedRecipe?.customFlavors) ? matchedRecipe.customFlavors : []),
      ...(flags.flavors ? parseCustomFlavorInput(String(flags.flavors)) : []),
    ],
    style
  );
  const customPalettePrompt = String(matchedRecipe?.palettePrompt || "").trim();
  const customBackdropPrompt = String(matchedRecipe?.backdropPrompt || matchedRecipe?.customBackdropPrompt || "").trim();

  const slotState =
    subjectType === "monster"
      ? randomizeUnlockedMonsterSlots(createInitialMonsterSlotState(), { theme, bodyType, sizeTier, style })
      : subjectType === "scene"
        ? randomizeUnlockedSceneSlots(createInitialSceneSlotState(), { theme, style })
        : subjectType === "prop"
          ? randomizeUnlockedPropSlots(createInitialPropSlotState(), { theme, style })
          : randomizeUnlockedSlots(createInitialSlotState(), { theme, gender, ageBand, style });

  const recommendedAspect = resolveEffectiveAspectRatio("auto", layoutId);

  if (flags.ai) {
    const blueprint = buildAiDraftBlueprint({
      subjectType,
      layoutId,
      slotState,
      theme,
      gender,
      ageBand,
      bodyType,
      sizeTier,
      style,
      backdropId,
      flavorIds,
      customFlavors,
      motifId,
      paletteId,
      emotionId,
      customPalettePrompt,
      customBackdropPrompt,
      selectedRecipes: matchedRecipe ? [matchedRecipe] : [],
      goal,
      count,
    });
    const res = await apiJson(baseUrl, "/api/v1/prompts/tasks/agent", {
      method: "POST",
      body: { mode: "agent_goal_generate", prompt: blueprint, goal, count },
      fetchImpl,
    });
    const job = res.jobs?.[0];
    if (!job?.id) {
      throw new CliError("AI 起草任务提交失败", { code: "TASK_SUBMIT_FAILED" });
    }
    if (flags.wait === false) {
      return {
        engine: "ai_queued",
        subjectType,
        layoutId,
        recommendedAspect,
        recipe: matchedRecipe?.labelZh || "",
        task: job,
        candidates: [],
      };
    }
    const [done] = await waitForTasks(baseUrl, [job.id], {
      timeoutSec: Number(flags.timeout || 180),
      fetchImpl,
    });
    if (done.status !== "succeeded") {
      throw new CliError(done.errorMessage || `AI 起草任务未成功（状态：${done.status}）`, {
        code: "AI_TASK_FAILED",
        details: { taskId: done.id, status: done.status },
      });
    }
    const rawText = String(done.resultText || done.output?.text || "").trim();
    const variants = extractAgentDraftVariantItems(
      Array.isArray(done.output?.variantItems) && done.output.variantItems.length ? done.output : rawText,
      count
    );
    const applyPostAiPrompt = (rawPrompt, idx) => {
      let nextPrompt = applySubjectLayout(rawPrompt, layoutId, subjectType);
      let resolvedEm = null;
      if (subjectType === "character" && emotionId) {
        resolvedEm = resolveEmotionForCard({ emotionId, index: idx });
        if (resolvedEm) {
          nextPrompt = applyCharacterEmotion(nextPrompt, resolvedEm.id, { layoutId });
        }
      }
      return {
        prompt: nextPrompt,
        emotionId: resolvedEm?.id || "",
        emotionOrder: resolvedEm?.order || "",
        emotionLabel: resolvedEm?.labelZh || "",
      };
    };
    const items = variants.length
      ? variants.slice(0, count).map((v, idx) => ({
          headline: v.title || "",
          ...applyPostAiPrompt(v.prompt, idx),
        }))
      : [{ headline: "", ...applyPostAiPrompt(rawText, 0) }];

    return {
      engine: "ai",
      subjectType,
      layoutId,
      recommendedAspect,
      recipe: matchedRecipe?.labelZh || "",
      emotion: emotionId,
      taskId: done.id,
      candidates: items,
    };
  }

  const generated = generateStudioCandidates({
    subjectType,
    layoutId,
    slotState,
    goal,
    theme,
    gender,
    ageBand,
    bodyType,
    sizeTier,
    style,
    backdropId,
    flavorIds,
    customFlavors,
    motifId,
    paletteId,
    emotionId,
    customPalettePrompt,
    customBackdropPrompt,
    count,
  });

  return {
    engine: "offline_mixer",
    subjectType,
    layoutId,
    recommendedAspect,
    recipe: matchedRecipe?.labelZh || "",
    emotion: emotionId,
    candidates: generated.map((c) => ({
      headline: c.headline || "",
      emotionId: c.emotionId || "",
      emotionLabel: c.emotionLabel || "",
      prompt: c.prompt,
      slots: c.slots || {},
    })),
  };
}

async function handlePolish(baseUrl, flags, fetchImpl) {
  const prompt = resolveTextFlag(flags, "prompt", "prompt-file");
  const goal = resolveTextFlag(flags, "goal", "goal-file");
  if (!prompt && !goal) {
    throw new CliError("请提供 --prompt / --prompt-file 或 --goal 润色指令", {
      code: "MISSING_ARG",
      exitCode: 2,
    });
  }
  const res = await apiJson(baseUrl, "/api/v1/prompts/tasks/agent", {
    method: "POST",
    body: { mode: "agent_polish", prompt, goal, count: 1 },
    fetchImpl,
  });
  const job = res.jobs?.[0];
  if (!job?.id) throw new CliError("AI 润色任务提交失败", { code: "TASK_SUBMIT_FAILED" });
  if (flags.wait === false) {
    return { task: job, polishedPrompt: "" };
  }
  const [done] = await waitForTasks(baseUrl, [job.id], {
    timeoutSec: Number(flags.timeout || 180),
    fetchImpl,
  });
  if (done.status !== "succeeded") {
    throw new CliError(done.errorMessage || `AI 润色失败（状态：${done.status}）`, {
      code: "AI_TASK_FAILED",
      details: { taskId: done.id, status: done.status },
    });
  }
  return {
    taskId: done.id,
    status: done.status,
    polishedPrompt: String(done.resultText || done.output?.text || "").trim(),
  };
}

async function handleGenerate(baseUrl, flags, fetchImpl) {
  const prompt = resolveTextFlag(flags, "prompt", "prompt-file");
  if (!prompt) {
    throw new CliError("请通过 --prompt 或 --prompt-file 提供生图提示词", {
      code: "MISSING_ARG",
      exitCode: 2,
    });
  }
  const count = Math.max(1, Math.min(4, Number(flags.count || 1)));
  const title = String(flags.title || "").trim();
  const aspectRaw = String(flags.aspect || "auto").trim();
  const layoutId = String(flags.layout || "").trim();
  const aspectRatio = resolveEffectiveAspectRatio(aspectRaw, layoutId);
  const resolution = String(flags.res || flags.resolution || "1K").trim().toUpperCase();
  const modelKey = String(flags.model || "").trim() || undefined;

  const items = Array.from({ length: count }, (_, idx) => ({
    prompt,
    title: title ? (count > 1 ? `${title} #${idx + 1}` : title) : "",
    aspectRatio,
    resolution,
    layoutId,
  }));

  const submitRes = await apiJson(baseUrl, "/api/v1/prompts/tasks/image", {
    method: "POST",
    body: { modelKey, items },
    fetchImpl,
  });

  const jobs = submitRes.jobs || [];
  const shouldWait = Boolean(flags.wait || flags.out || flags.publish);
  if (!shouldWait) {
    return {
      waited: false,
      jobs: jobs.map((j) => ({ id: j.id, status: j.status, model: j.model, title: j.title })),
    };
  }

  const finished = await waitForTasks(
    baseUrl,
    jobs.map((j) => j.id),
    { timeoutSec: Number(flags.timeout || 300), fetchImpl }
  );

  const outJobs = [];
  let failedCount = 0;
  for (let i = 0; i < finished.length; i++) {
    const task = finished[i];
    let downloadedImage = null;
    let publishedEntryId = "";
    if (task.status === "succeeded" && task.imageId) {
      if (flags.out) {
        downloadedImage = await downloadMediaToFile(baseUrl, task.imageId, String(flags.out), {
          fetchImpl,
          index: i,
          total: finished.length,
        });
      }
      if (flags.publish) {
        const created = await apiJson(baseUrl, "/api/v1/prompts/admin/entries", {
          method: "POST",
          body: {
            title: title || task.title || `生成设定 ${task.id.slice(-6)}`,
            category: String(flags.category || flags.cat || "character"),
            body: prompt,
            theme: String(flags.theme || ""),
            gender: String(flags.gender || ""),
            ageBand: String(flags["age-band"] || flags.age || ""),
            style: String(flags.style || ""),
            layoutId,
            imageIds: [task.imageId],
            published: true,
            meta: {
              aspectRatio,
              resolution,
              sourceJobId: task.id,
            },
          },
          fetchImpl,
        });
        publishedEntryId = created?.id || "";
      }
    } else if (task.status !== "succeeded") {
      failedCount++;
    }
    outJobs.push({
      id: task.id,
      status: task.status,
      model: task.model,
      imageId: task.imageId || "",
      errorMessage: task.errorMessage || "",
      downloadedImage,
      publishedEntryId,
    });
  }

  if (failedCount === outJobs.length && outJobs.length > 0) {
    throw new CliError(outJobs[0].errorMessage || `生图任务失败（状态：${outJobs[0].status}）`, {
      code: "IMAGE_TASK_FAILED",
      details: { jobs: outJobs },
    });
  }

  return { waited: true, jobs: outJobs };
}

async function handleTask(baseUrl, rest, flags, fetchImpl) {
  const sub = String(rest[0] || "list").toLowerCase();
  if (sub === "list") {
    const qs = new URLSearchParams();
    if (flags.filter) qs.set("filter", String(flags.filter));
    qs.set("limit", String(Math.min(50, Math.max(1, Number(flags.limit || 20)))));
    const res = await apiJson(baseUrl, `/api/v1/prompts/tasks?${qs.toString()}`, { fetchImpl });
    return {
      total: Number(res.total || 0),
      hasActive: Boolean(res.hasActive),
      items: (res.items || []).map((t) => ({
        id: t.id,
        mode: t.mode,
        status: t.status,
        title: t.title || "",
        model: t.model || "",
        imageId: t.imageId || "",
        errorMessage: t.errorMessage || "",
        createdAt: t.createdAt,
      })),
    };
  }
  const taskId = String(rest[1] || "").trim();
  if (!taskId) {
    throw new CliError(`请提供任务 ID，例如：jingji task ${sub} tsk_xxxx`, { code: "MISSING_ARG", exitCode: 2 });
  }
  if (sub === "status") {
    const task = flags.wait
      ? (await waitForTasks(baseUrl, [taskId], { timeoutSec: Number(flags.timeout || 300), fetchImpl }))[0]
      : await apiJson(baseUrl, `/api/v1/prompts/tasks/${encodeURIComponent(taskId)}`, { fetchImpl });
    let downloadedImage = null;
    if (flags.out && task.status === "succeeded" && task.imageId) {
      downloadedImage = await downloadMediaToFile(baseUrl, task.imageId, String(flags.out), { fetchImpl });
    }
    return {
      id: task.id,
      mode: task.mode,
      status: task.status,
      title: task.title || "",
      model: task.model || "",
      imageId: task.imageId || "",
      resultText: task.resultText || task.output?.text || "",
      errorMessage: task.errorMessage || "",
      downloadedImage,
      createdAt: task.createdAt,
      updatedAt: task.updatedAt,
    };
  }
  if (sub === "cancel") {
    const res = await apiJson(baseUrl, `/api/v1/prompts/tasks/${encodeURIComponent(taskId)}/cancel`, {
      method: "POST",
      fetchImpl,
    });
    return { id: res.id, status: res.status };
  }
  throw new CliError(`未知的 task 子命令：${sub}（支持 list / status / cancel）`, {
    code: "INVALID_SUBCOMMAND",
    exitCode: 2,
  });
}

async function handleEntry(baseUrl, rest, flags, fetchImpl) {
  const sub = String(rest[0] || "").toLowerCase();
  if (sub === "add") {
    const title = String(flags.title || "").trim();
    const body = resolveTextFlag(flags, "prompt", "prompt-file");
    if (!title || !body) {
      throw new CliError("入库至少需要 --title 以及 --prompt / --prompt-file", {
        code: "MISSING_ARG",
        exitCode: 2,
      });
    }
    const imagePaths = Array.isArray(flags.image) ? flags.image : flags.image ? [flags.image] : [];
    const imageIds = [];
    for (const imgPath of imagePaths) {
      const uploaded = await uploadLocalImage(baseUrl, imgPath, fetchImpl);
      if (uploaded?.id) imageIds.push(uploaded.id);
    }
    const meta = {};
    if (flags["body-type"]) meta.bodyType = String(flags["body-type"]);
    if (flags["size-tier"]) meta.sizeTier = String(flags["size-tier"]);
    if (flags.aspect) meta.aspectRatio = String(flags.aspect);
    if (flags.res || flags.resolution) meta.resolution = String(flags.res || flags.resolution).toUpperCase();

    const created = await apiJson(baseUrl, "/api/v1/prompts/admin/entries", {
      method: "POST",
      body: {
        title,
        category: String(flags.category || flags.cat || "character"),
        body,
        summary: String(flags.summary || ""),
        notes: String(flags.notes || ""),
        theme: String(flags.theme || ""),
        gender: String(flags.gender || ""),
        ageBand: String(flags["age-band"] || flags.age || ""),
        style: String(flags.style || ""),
        model: String(flags.model || ""),
        modelVersion: String(flags["model-version"] || ""),
        layoutId: String(flags.layout || ""),
        imageIds,
        meta,
        published: !flags.draft,
      },
      fetchImpl,
    });
    return {
      id: created.id,
      title: created.title,
      category: created.category,
      published: created.published,
      imageIds: created.imageIds || [],
    };
  }

  const entryId = String(rest[1] || "").trim();
  if (!entryId) {
    throw new CliError(`请提供条目 ID，例如：jingji entry ${sub || "update"} ent_xxxx`, {
      code: "MISSING_ARG",
      exitCode: 2,
    });
  }

  if (sub === "update") {
    const patch = {};
    if (flags.title) patch.title = String(flags.title);
    const body = resolveTextFlag(flags, "prompt", "prompt-file");
    if (body) patch.body = body;
    if (flags.theme) patch.theme = String(flags.theme);
    if (flags.style) patch.style = String(flags.style);
    if (flags.gender) patch.gender = String(flags.gender);
    if (flags["age-band"] || flags.age) patch.ageBand = String(flags["age-band"] || flags.age);
    if (flags.summary) patch.summary = String(flags.summary);
    if (flags.notes) patch.notes = String(flags.notes);
    if (Object.keys(patch).length === 0) {
      throw new CliError("请至少提供一个要修改的字段（如 --title / --prompt / --theme / --style）", {
        code: "MISSING_ARG",
        exitCode: 2,
      });
    }
    const updated = await apiJson(baseUrl, `/api/v1/prompts/admin/entries/${encodeURIComponent(entryId)}`, {
      method: "PATCH",
      body: patch,
      fetchImpl,
    });
    return { id: updated.id, title: updated.title, revision: updated.revision };
  }

  if (sub === "delete") {
    if (!flags.yes) {
      throw new CliError("删除操作不可逆，请显式传入 --yes 确认删除。", {
        code: "CONFIRM_REQUIRED",
        exitCode: 2,
      });
    }
    const res = await apiJson(baseUrl, `/api/v1/prompts/admin/entries/${encodeURIComponent(entryId)}`, {
      method: "DELETE",
      fetchImpl,
    });
    return res;
  }

  throw new CliError(`未知的 entry 子命令：${sub}（支持 add / update / delete）`, {
    code: "INVALID_SUBCOMMAND",
    exitCode: 2,
  });
}

async function handlePartsExtract(baseUrl, flags, fetchImpl) {
  const promptText = resolveTextFlag(flags, "prompt", "prompt-file");
  if (!promptText) {
    throw new CliError("请通过 --prompt 或 --prompt-file 提供待拆解的提示词", {
      code: "MISSING_ARG",
      exitCode: 2,
    });
  }
  const subjectType = normalizeStudioSubject(flags.subject || "character");
  const extracted = await apiJson(baseUrl, "/api/v1/prompts/admin/parts/extract", {
    method: "POST",
    body: { subjectType, promptText },
    fetchImpl,
  });
  let saved = null;
  if (flags.save) {
    const freshItems = (extracted.items || []).filter((x) => !x.alreadyExists);
    if (freshItems.length > 0) {
      const sourceRef = String(flags["source-entry"] || "").trim();
      saved = await apiJson(baseUrl, "/api/v1/prompts/admin/parts/batch", {
        method: "POST",
        body: {
          sourceType: sourceRef ? "catalog_entry" : "external_prompt",
          sourceRef,
          items: freshItems,
        },
        fetchImpl,
      });
    } else {
      saved = { inserted: 0, skipped: (extracted.items || []).length };
    }
  }
  return {
    engine: extracted.engine || "",
    subjectType,
    extractedCount: (extracted.items || []).length,
    items: extracted.items || [],
    saved,
  };
}

async function handleRecipeDistill(baseUrl, flags, fetchImpl) {
  const promptText = resolveTextFlag(flags, "prompt", "prompt-file");
  if (!promptText) {
    throw new CliError("请通过 --prompt 或 --prompt-file 提供待提炼的风格提示词", {
      code: "MISSING_ARG",
      exitCode: 2,
    });
  }
  const subjectType = normalizeStudioSubject(flags.subject || "character");
  const sourceImageId = String(flags["source-image"] || "").trim();
  const enableVision = flags.vision !== false;
  const preferredStyle = String(flags.style || "").trim();
  const preferredTheme = String(flags.theme || "").trim();
  const distilled = await apiJson(baseUrl, "/api/v1/prompts/admin/recipes/distill", {
    method: "POST",
    body: { subjectType, promptText, sourceImageId, enableVision, preferredStyle, preferredTheme },
    fetchImpl,
  });
  const draft = distilled?.recipe || distilled?.draft || null;
  let savedRecipe = null;
  if (flags.save && draft) {
    const status = flags.publish ? "published" : "pending";
    savedRecipe = await apiJson(baseUrl, "/api/v1/prompts/admin/recipes", {
      method: "POST",
      body: { ...draft, status },
      fetchImpl,
    });
  }
  return {
    engine: distilled.engine || "llm",
    visionVerified: Boolean(distilled.visionVerified),
    suitability: distilled.suitability || null,
    duplicateWarning: Boolean(distilled.alreadyExists || distilled.duplicateWarning),
    similarRecipes: Array.isArray(distilled.similarRecipes) ? distilled.similarRecipes : [],
    draft,
    savedRecipe: savedRecipe
      ? { id: savedRecipe.id, slug: savedRecipe.slug, status: savedRecipe.status, labelZh: savedRecipe.labelZh }
      : null,
  };
}

export async function runCli(argv = [], { stdout = process.stdout, stderr = process.stderr, fetchImpl = fetch } = {}) {
  const { positionals, flags } = parseArgv(argv);
  const asJson = Boolean(flags.json);
  const cmd = String(positionals[0] || "").toLowerCase();
  const rest = positionals.slice(1);

  if (flags.version) {
    if (asJson) stdout.write(`${JSON.stringify({ ok: true, data: { version: CLI_VERSION } })}\n`);
    else stdout.write(`jingji v${CLI_VERSION}\n`);
    return 0;
  }

  if (!cmd || cmd === "help" || flags.help) {
    if (asJson) {
      stdout.write(`${JSON.stringify({ ok: true, data: { version: CLI_VERSION, help: formatHelp() } })}\n`);
    } else {
      stdout.write(formatHelp());
    }
    return 0;
  }

  try {
    let data;
    if (cmd === "layouts") {
      data = handleLayouts(flags);
    } else if (cmd === "emotions" || cmd === "emotion") {
      data = handleEmotions(flags);
    } else {
      const { baseUrl, source } = await resolveTargetServer(flags, fetchImpl);
      if (cmd === "status") {
        data = await handleStatus(baseUrl, source, flags, fetchImpl);
      } else if (cmd === "search") {
        data = await handleSearch(baseUrl, rest, flags, fetchImpl);
      } else if (cmd === "show") {
        data = await handleShow(baseUrl, rest, flags, fetchImpl);
      } else if (cmd === "recipes" || cmd === "recipe") {
        data = await handleRecipes(baseUrl, rest, flags, fetchImpl);
      } else if (cmd === "parts" || cmd === "part") {
        data = await handleParts(baseUrl, rest, flags, fetchImpl);
      } else if (cmd === "compose") {
        data = await handleCompose(baseUrl, flags, fetchImpl);
      } else if (cmd === "polish") {
        data = await handlePolish(baseUrl, flags, fetchImpl);
      } else if (cmd === "generate" || cmd === "gen") {
        data = await handleGenerate(baseUrl, flags, fetchImpl);
      } else if (cmd === "task" || cmd === "tasks") {
        data = await handleTask(baseUrl, rest, flags, fetchImpl);
      } else if (cmd === "entry" || cmd === "entries") {
        data = await handleEntry(baseUrl, rest, flags, fetchImpl);
      } else {
        throw new CliError(`未知命令：${cmd}（运行 jingji --help 查看全部命令）`, {
          code: "UNKNOWN_COMMAND",
          exitCode: 2,
        });
      }
    }

    if (asJson) {
      stdout.write(`${JSON.stringify({ ok: true, data })}\n`);
    } else {
      stdout.write(`${summarizeHuman(cmd, data)}\n`);
    }
    return 0;
  } catch (err) {
    const code = err?.code || "CLI_ERROR";
    const message = err?.message || String(err);
    const exitCode = Number(err?.exitCode) || 1;
    if (asJson) {
      stdout.write(
        `${JSON.stringify({ ok: false, code, message, ...(err?.details ? { details: err.details } : {}) })}\n`
      );
    } else {
      stderr.write(`[${code}] ${message}\n`);
    }
    return exitCode;
  }
}
