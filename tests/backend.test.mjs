import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createApp } from "../server/app.mjs";
import { buildRecipePreviewPrompt } from "../server/ai.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

// Minimal valid 1x1 PNG buffer
const TINY_PNG = Buffer.from(
  "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000000020001e221bc330000000049454e44ae426082",
  "hex"
);

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

async function reqJson(baseUrl, pathname, { method = "GET", body, cookie = "", csrf = "", headers = {} } = {}) {
  const hdrs = { ...headers };
  if (cookie) hdrs.Cookie = cookie;
  if (csrf) hdrs["X-CSRF-Token"] = csrf;
  let payload;
  if (Buffer.isBuffer(body) || (typeof FormData !== "undefined" && body instanceof FormData)) {
    payload = body;
    if (Buffer.isBuffer(body) && !hdrs["Content-Type"]) hdrs["Content-Type"] = "application/octet-stream";
  } else if (body !== undefined) {
    payload = JSON.stringify(body);
    hdrs["Content-Type"] = "application/json";
  }
  const res = await fetch(`${baseUrl}${pathname}`, { method, headers: hdrs, body: payload });
  const setCookie = res.headers.get("set-cookie") || "";
  const rawCookie = setCookie ? setCookie.split(";")[0] : "";
  const ct = res.headers.get("content-type") || "";
  const data = ct.includes("application/json") ? await res.json() : await res.arrayBuffer();
  return { status: res.status, data, cookie: rawCookie };
}

test("local mode: /api/v1 catalog, multipart upload, parts/recipes, Site AI config, agent & image tasks", async () => {
  const dataDir = makeTempDir("jingji-v2-local-");
  const yirTrace = {
    idemKey: "",
    allIdemKeys: [],
    fileAuth: "",
    failOncePrompt: "TRIGGER_FAIL_ONCE",
    sawVisionImageUrl: false,
    lastImagePrompt: "",
    rejectVisionOnce: false,
  };
  let failedOnceAlready = false;
  const mockFetch = async (url, init = {}) => {
    const target = String(url);
    if (target.endsWith("/chat/completions")) {
      const reqBody = JSON.parse(String(init?.body || "{}"));
      const sysTxt = String(reqBody?.messages?.[0]?.content || "");
      const rawUserContent = reqBody?.messages?.[1]?.content;
      const isVisionReq = Array.isArray(rawUserContent) && rawUserContent.some((p) => p?.type === "image_url");
      if (isVisionReq) {
        yirTrace.sawVisionImageUrl = true;
        if (yirTrace.rejectVisionOnce) {
          yirTrace.rejectVisionOnce = false;
          return new Response(
            JSON.stringify({ error: { message: "image_url multimodal content not supported by this route" } }),
            { status: 400, headers: { "Content-Type": "application/json" } }
          );
        }
      }
      const userTxt = Array.isArray(rawUserContent)
        ? rawUserContent.filter((p) => p?.type === "text").map((p) => p.text).join("\n")
        : String(rawUserContent || "");
      if (sysTxt.includes("五步大师风格配方蒸馏")) {
        const isMonster = sysTxt.includes("生物异兽");
        const recipeJson = isMonster
          ? {
              labelZh: "玄鳞霜角 · 寒雾神兽",
              labelEn: "Obsidian Frost Beast",
              badgeZh: "寒雾玄鳞",
              badgeEn: "Frost Scale",
              contrastFormula: "玄黑细密叠鳞 × 霜白冰晶兽角 × 冷青电影体积轮廓光",
              theme: "古风仙侠",
              style: "半写实国漫",
              layoutId: "monster-breakdown",
              backdropId: "dark-ink",
              backdropPrompt: "深墨寒雾典藏暗底，冷青侧逆轮廓光勾勒鳞甲边缘。",
              motifId: "",
              paletteId: "",
              flavorIds: [],
              customFlavors: [
                "山海异兽史诗概念美学",
                "玄黑细密金属感叠鳞肌理",
                "半透霜白冰晶分叉兽角",
                "飘逸银白冷雾鬃毛",
                "高反差冷青电影轮廓光",
              ],
              paletteSwatches: ["#141923", "#2D3D4E", "#DCEAF2", "#74B9D8", "#9AA5B1"],
              palettePrompt: "主辅色盘「玄鳞霜青」：60% 玄墨青灰鳞甲，25% 寒雾银白鬃毛，10% 冷青体积微光，5% 霜晶高光点睛。",
              bodyType: "四足走兽",
              sizeTier: "巨型BOSS",
              suitability: { level: "high", reason: "材质光影与色盘体系完整，极易迁移至任意异兽" },
            }
          : {
              labelZh: "青瓷金缮 · 破碎仙韵",
              labelEn: "Celadon Kintsugi Spirit",
              badgeZh: "青瓷金缮",
              badgeEn: "Kintsugi",
              contrastFormula: "天青冰裂纹开片瓷釉 × 熔金裂隙工艺 × 暗墨水墨电影轮廓光",
              theme: "古风仙侠",
              style: "半写实国漫",
              layoutId: "character-collector-bible",
              backdropId: "dark-ink",
              backdropPrompt: "深炭黑水墨烟岚暗底，冷白与暖金双色窄边轮廓光。",
              motifId: "celadon-camellia",
              paletteId: "",
              flavorIds: ["top-cg-render", "fine-skin-sss", "pbr-reflectivity-ladder", "cinematic-rim-light", "non-existent-id"],
              customFlavors: [
                "东方破碎神明概念美学",
                "汝窑天青冰裂开片瓷釉质感",
                "金缮熔金裂隙细窄镶边",
                "哑光真丝撞高光瓷釉PBR阶梯",
                "暗墨水墨烟岚电影轮廓光",
              ],
              paletteSwatches: ["#D9E4E3", "#56656A", "#171A1D", "#D4AF37", "#9CC5C0"],
              palettePrompt: "主辅色盘「青瓷金缮」：60% 天青瓷白与烟灰主面，25% 暗墨乌木压底，10% 熔金裂隙镶边，5% 浅玉透青点睛。",
              suitability: { level: "high", reason: "具备清晰的材质碰撞与五色比例公式" },
            };
        return new Response(
          JSON.stringify({ choices: [{ message: { content: JSON.stringify(recipeJson) } }] }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (sysTxt.includes("部件拆解专家") || userTxt.includes("LLM_SPLIT_CLOTHING_TEST")) {
        const splitPayload = userTxt.includes("LLM_SPLIT_CLOTHING_TEST") || userTxt.includes("紫灰渐变")
          ? JSON.stringify([
              { slotKey: "clothing", shortLabel: "上身短衫", description: "上身为立领暗纹广袖短衫，肩袖银丝刺绣", theme: "古风仙侠", gender: "女", ageBands: ["青年"], style: "半写实国漫" },
              { slotKey: "clothing", shortLabel: "下身长裙", description: "下身配高腰垂坠百褶长裙，足蹬云纹软靴", theme: "古风仙侠", gender: "女", ageBands: ["青年"], style: "半写实国漫" },
              { slotKey: "clothing", shortLabel: "整体色调", description: "整体服装主色为紫灰渐变，色调清冷雅致，兼具神秘与柔和的东方仙韵", theme: "古风仙侠", gender: "女", ageBands: ["青年"], style: "半写实国漫" },
              { slotKey: "hair", shortLabel: "玄玉发冠", description: "墨黑长发及腰，斜插素白玉簪", theme: "古风仙侠", gender: "女", ageBands: ["青年"], style: "半写实国漫" },
            ])
          : JSON.stringify([
              { slotKey: "demeanor", shortLabel: "清俊少年骨相", description: "清俊少年鹅蛋脸骨相，眉目明朗舒展", theme: "古风仙侠", gender: "男", ageBands: ["少年"], style: "半写实国漫" },
              { slotKey: "hair", shortLabel: "玄玉发冠", description: "墨黑长发束入玄玉发冠", theme: "古风仙侠", gender: "男", ageBands: ["少年"], style: "半写实国漫" },
              { slotKey: "clothing", shortLabel: "月白冰蓝短衫", description: "身穿月白交领短衫配浅冰蓝窄袖与深灰下装", theme: "古风仙侠", gender: "男", ageBands: ["少年"], style: "半写实国漫" },
              { slotKey: "surface", shortLabel: "柔和棚拍体积光", description: "柔和棚拍体积光与细腻织物肌理", theme: "古风仙侠", gender: "男", ageBands: ["少年"], style: "半写实国漫" },
            ]);
        return new Response(
          JSON.stringify({ choices: [{ message: { content: splitPayload } }] }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (userTxt.includes("SINGLE_MULTIPARA_TEST")) {
        // Single requested variant returned as several paragraphs without ===VARIANT=== or title line
        const multi =
          "标题：墨梅折伞仙姬\n\n参考配方：无\n\n半写实三维国漫渲染精度，东方动画清晰轮廓叠合顶级CG角色引擎光照体系。\n\n浓密墨黑长发高颅顶半盘古典流云发髻，斜簪做旧古铜鎏金红梅发钗。\n\n外披半透水墨山水与傲雪红梅刺绣广袖欧根纱外袍，手持乌木做旧古铜折梅伞。";
        return new Response(
          JSON.stringify({ choices: [{ message: { content: multi } }] }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (userTxt.includes("TRUNCATED_JSON_TEST")) {
        // Simulate an upstream model that wraps in JSON and truncates mid-string on item 3
        const truncated = '["16:9横版玄鳞冰狐单主体主立绘，银白蓬松九尾与冰晶角冠，冷青轮廓光。","16:9横版赤岩骨甲魔单主体主立绘，玄武岩硬甲与暗橘熔纹，电影棚拍光。","16:9横版苍雷独角巨虎单主体主立绘，深靛皮毛与雷电符文锁链，蓄势待发';
        return new Response(
          JSON.stringify({ choices: [{ message: { content: truncated } }] }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content:
                  "标题：霜角玄鳞兽\n参考配方：山海瑞兽 · 青铜鎏玉\n【M04·怪物详细设定板】16:9横版古风霜角异兽，冷青玄鳞与寒雾银鬃，棚拍体积光。\n===VARIANT===\n标题：赤岩骨甲魔\n参考配方：无\n16:9横版火山岩甲异兽，炭黑硬甲缝隙透出暗橘微光，电影写实质感。",
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    if (target.endsWith("/images/generations")) {
      yirTrace.idemKey = String(init?.headers?.["Idempotency-Key"] || "");
      yirTrace.allIdemKeys.push(yirTrace.idemKey);
      if (!yirTrace.idemKey) {
        return new Response(
          JSON.stringify({ error: { message: "Idempotency-Key is required." } }),
          { status: 400, headers: { "Content-Type": "application/json" } }
        );
      }
      const reqBody = JSON.parse(String(init?.body || "{}"));
      yirTrace.lastImagePrompt = String(reqBody?.input?.prompt || "");
      if (reqBody?.input?.prompt === yirTrace.failOncePrompt && !failedOnceAlready) {
        failedOnceAlready = true;
        return new Response(
          JSON.stringify({ error: { message: "Temporary upstream failure" } }),
          { status: 502, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({ id: "yir_job_async_01", status: "queued" }),
        { status: 202, headers: { "Content-Type": "application/json" } }
      );
    }
    if (target.endsWith("/jobs/yir_job_async_01")) {
      return new Response(
        JSON.stringify({
          id: "yir_job_async_01",
          status: "succeeded",
          result: { files: [{ url: "https://gateway.yir.ai/v1/files/f_01/content" }] },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    if (target === "https://gateway.yir.ai/v1/files/f_01/content") {
      yirTrace.fileAuth = String(init?.headers?.Authorization || "");
      if (yirTrace.fileAuth !== "Bearer sk-yir-secret-987654") {
        return new Response("Unauthorized", { status: 401 });
      }
      return new Response(TINY_PNG, { status: 200, headers: { "Content-Type": "image/png" } });
    }
    if (target.includes("/v1/models/")) {
      return new Response(
        JSON.stringify({
          id: target.split("/v1/models/")[1],
          specifications: [
            {
              operation: "generate_image",
              specification_label: "1K · 1:1",
              channels: [
                { provider_code: "apimart", provider_label: "APIMart", amount_micros: 8500, availability: "available" },
                { provider_code: "kie", provider_label: "KIE", amount_micros: 15000, availability: "available" },
              ],
            },
            {
              operation: "generate_image",
              specification_label: "2K · 1:1",
              channels: [
                { provider_code: "apimart", provider_label: "APIMart", amount_micros: 15000, availability: "available" },
              ],
            },
            {
              operation: "generate_image",
              specification_label: "4K · 1:1",
              channels: [
                { provider_code: "apimart", provider_label: "APIMart", amount_micros: 22000, availability: "available" },
              ],
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    if (target.endsWith("/balance") || target.endsWith("/models")) {
      return new Response(
        JSON.stringify({
          object: "balance",
          available_amount: "12.5",
          held_amount: "0",
          total_amount: "12.5",
          currency: "USD",
          data: [
            {
              id: "anthropic/claude-sonnet-5.5",
              capabilities: { chat: true, vision: true, reasoning: true },
              pricing: {
                discountRate: 0.8,
                input: { amount: 0.002, discountAmount: 0.0016, unit: "USD/1K" },
                output: { amount: 0.01, discountAmount: 0.008, unit: "USD/1K" },
              },
            },
            {
              id: "openai/gpt-6.2-sol-saver",
              capabilities: { chat: true, vision: true, reasoning: true },
              pricing: {
                discountRate: 0.35,
                input: { amount: 0.002, discountAmount: 0.0007, unit: "USD/1K" },
                output: { amount: 0.01, discountAmount: 0.0035, unit: "USD/1K" },
              },
            },
            {
              id: "deepseek/deepseek-v4-pro",
              capabilities: { chat: true, vision: false },
              pricing: {
                discountRate: 0.45,
                input: { amount: 0.001324, discountAmount: 0.0005958, unit: "USD/1K" },
                output: { amount: 0.003971, discountAmount: 0.00178695, unit: "USD/1K" },
              },
            },
            {
              id: "anthropic/claude-sonnet-4.6",
              capabilities: { chat: true, vision: false },
              pricing: {
                discountRate: 0.8,
                input: { amount: 0.003, discountAmount: 0.0024, unit: "USD/1K" },
                output: { amount: 0.015, discountAmount: 0.012, unit: "USD/1K" },
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    throw new Error(`Unexpected mockFetch URL: ${target}`);
  };

  const app = await createApp({
    mode: "local",
    port: 0,
    dataDir,
    skipDotEnv: true,
    fetchImpl: mockFetch,
  });

  try {
    const { url } = await app.start();

    // 1. Session & capabilities
    const sess = await reqJson(url, "/api/v1/account/session");
    // 1. Local shell HTML renders with data-shell="local" and auto-authenticated local owner session
    const localHtml = await (await fetch(`${url}/`)).text();
    assert.ok(localHtml.includes('data-shell="local"'), "Local mode HTML must carry initial data-shell=local");
    assert.equal(sess.status, 200);
    assert.equal(sess.data.data.mode, "local");
    assert.equal(sess.data.data.user.role, "admin");
    assert.equal(sess.data.data.capabilities.canGenerate, true);
    assert.equal(sess.data.data.capabilities.canManageInvites, false);

    // 2. Seeded catalog & facets
    const listRes = await reqJson(url, "/api/v1/prompts/entries?moderationStatus=approved&limit=40");
    assert.equal(listRes.status, 200);
    assert.ok(listRes.data.data.items.length >= 8);
    assert.ok(listRes.data.data.items.every((e) => typeof e.body === "string" && e.body.length > 20));

    const facets = await reqJson(url, "/api/v1/prompts/facets");
    assert.equal(facets.status, 200);
    assert.ok(facets.data.data.categories.character >= 2);
    assert.ok(facets.data.data.categories.monster >= 2);

    // 3. Multipart image upload + PNG dimension extraction
    const fd = new FormData();
    fd.append("file", new Blob([TINY_PNG], { type: "image/png" }), "sample.png");
    const uploadRes = await reqJson(url, "/api/v1/prompts/admin/images", { method: "POST", body: fd });
    assert.equal(uploadRes.status, 200);
    const imgId = uploadRes.data.data.id;
    assert.ok(imgId.startsWith("img_"));
    assert.equal(uploadRes.data.data.width, 1);
    assert.equal(uploadRes.data.data.height, 1);

    // Reject bad image bytes
    const badUpload = await reqJson(url, "/api/v1/prompts/admin/images", {
      method: "POST",
      body: Buffer.from("not-an-image"),
    });
    assert.equal(badUpload.status, 400);

    // 4. Create entry + reactions (like & favorite)
    const created = await reqJson(url, "/api/v1/prompts/admin/entries", {
      method: "POST",
      body: {
        title: "雷鸣苍龙 · 测试异兽",
        category: "monster",
        body: "16:9 横版东方巨龙四视图设定板，青鳞覆体，雷纹微光。",
        meta: { theme: "山海志怪", bodyType: "四足猛兽", sizeTier: "大型巨兽", style: "东方神话厚涂" },
        imageIds: [imgId],
        published: true,
      },
    });
    assert.equal(created.status, 201);
    const entryId = created.data.data.id;

    const likeRes = await reqJson(url, `/api/v1/prompts/entries/${entryId}/reactions/like`, {
      method: "PUT",
      body: { active: true },
    });
    assert.equal(likeRes.status, 200);
    assert.equal(likeRes.data.data.likesCount, 1);

    const favRes = await reqJson(url, `/api/v1/prompts/entries/${entryId}/reactions/favorite`, {
      method: "PUT",
      body: { active: true },
    });
    assert.equal(favRes.status, 200);

    const favList = await reqJson(url, "/api/v1/prompts/entries?favorites=true&moderationStatus=approved");
    assert.equal(favList.data.data.items.length, 1);
    assert.equal(favList.data.data.items[0].id, entryId);

    // 5. Pure-AI enforcement: parts/extract & recipes/distill MUST reject with 400 AI_KEY_MISSING when LLM Key is unconfigured (no local rule parser fallback!)
    const noKeyParts = await reqJson(url, "/api/v1/prompts/admin/parts/extract", {
      method: "POST",
      body: { subjectType: "character", promptText: "墨黑长发束入玄玉发冠，月白交领短衫。" },
    });
    assert.equal(noKeyParts.status, 400);
    assert.equal(noKeyParts.data.code, "AI_KEY_MISSING");

    const noKeyDistill = await reqJson(url, "/api/v1/prompts/admin/recipes/distill", {
      method: "POST",
      body: { subjectType: "monster", promptText: "山海异兽玄鳞霜角，寒雾银鬃，电影冷青轮廓光。" },
    });
    assert.equal(noKeyDistill.status, 400);
    assert.equal(noKeyDistill.data.code, "AI_KEY_MISSING");

    // 5b. Configure Site AI Settings (Yir + GPT-5.4 Vision LLM key encrypted, never leaked)
    const saveAi = await reqJson(url, "/api/v1/prompts/admin/ai-config", {
      method: "PUT",
      body: {
        chatModelId: "openai/gpt-5.4",
        apiKey: "sk-llm-secret-123456",
        yirApiKey: "sk-yir-secret-987654",
        yirRoutingStrategy: "lowest_price",
        yirMaxCostUsd: 0.05,
      },
    });
    assert.equal(saveAi.status, 200);
    assert.equal(saveAi.data.data.apiKeyConfigured, true);
    assert.equal(saveAi.data.data.yirApiKeyConfigured, true);
    assert.equal(saveAi.data.data.visionCapable, true);
    assert.ok(Array.isArray(saveAi.data.data.recommendedChatModels) && saveAi.data.data.recommendedChatModels.length >= 8);
    assert.ok(
      saveAi.data.data.recommendedChatModels.every(
        (m) => Number.isFinite(m.inputPer1M) && m.inputPer1M > 0 && Number.isFinite(m.outputPer1M) && m.outputPer1M > 0 && typeof m.vision === "boolean"
      ),
      "Every curated recommended LLM must expose reference USD/1M input/output pricing and vision capability"
    );
    const liveModelsRes = await reqJson(url, "/api/v1/prompts/admin/ai-config/chat-models");
    assert.equal(liveModelsRes.status, 200);
    const liveSonnet = (liveModelsRes.data.data.models || []).find((m) => m.id === "anthropic/claude-sonnet-5.5");
    const liveDeepseek = (liveModelsRes.data.data.models || []).find((m) => m.id === "deepseek/deepseek-v4-pro");
    assert.equal(liveSonnet?.inputPer1M, 1.6);
    assert.equal(liveSonnet?.outputPer1M, 8);
    assert.equal(liveSonnet?.discountRate, 0.8);
    assert.equal(liveSonnet?.vision, true);
    assert.equal(liveSonnet?.priceSource, "live");
    assert.equal(liveDeepseek?.vision, false);
    const liveSonnet46 = (liveModelsRes.data.data.models || []).find((m) => m.id === "anthropic/claude-sonnet-4.6");
    assert.equal(
      liveSonnet46?.vision,
      true,
      "Gateway mislabels claude-sonnet-4.6 as vision:false; badge must follow the vision decision distill actually uses"
    );
    assert.ok(Math.abs((liveDeepseek?.inputPer1M || 0) - 0.5958) < 0.001);
    assert.ok(!JSON.stringify(saveAi.data).includes("sk-llm-secret-123456"));
    assert.ok(!JSON.stringify(saveAi.data).includes("sk-yir-secret-987654"));

    // 5c. Pure-AI Dynamic parts learner (extract + multi-clause clothing merge + pure-tone reroute + ageBands + batch save + provenance)
    const multiClothExt = await reqJson(url, "/api/v1/prompts/admin/parts/extract", {
      method: "POST",
      body: {
        subjectType: "character",
        promptText:
          "墨黑长发束入玄玉发冠。上身为立领暗纹广袖短衫。下身配高腰垂坠百褶长裙，足蹬绣花软靴。整体服装主色为紫灰渐变，色调清冷雅致，兼具神秘与柔和的东方仙韵。",
      },
    });
    assert.equal(multiClothExt.status, 200);
    assert.equal(multiClothExt.data.data.engine, "llm");
    const multiClothItems = multiClothExt.data.data.items;
    const clothingRows = multiClothItems.filter((it) => it.slotKey === "clothing");
    const surfaceRows = multiClothItems.filter((it) => it.slotKey === "surface");
    assert.equal(clothingRows.length, 1, "Upper + lower + footwear clauses must merge into 1 complete clothing trait");
    assert.ok(clothingRows[0].description.includes("短衫") && clothingRows[0].description.includes("长裙"));
    assert.deepEqual(clothingRows[0].ageBands, ["青年"]);
    assert.equal(surfaceRows.length, 1, "Pure color/tone/mood clause must route to surface instead of clothing");
    assert.ok(surfaceRows[0].description.includes("紫灰渐变"));

    const extRes = await reqJson(url, "/api/v1/prompts/admin/parts/extract", {
      method: "POST",
      body: {
        subjectType: "character",
        promptText: "清俊少年鹅蛋脸骨相。墨黑长发束入玄玉发冠。身穿月白交领短衫配浅冰蓝窄袖。柔和棚拍体积光。",
      },
    });
    assert.equal(extRes.status, 200);
    assert.equal(extRes.data.data.engine, "llm");
    assert.ok(extRes.data.data.items.length >= 3);

    const saveParts = await reqJson(url, "/api/v1/prompts/admin/parts/batch", {
      method: "POST",
      body: {
        sourceType: "catalog_entry",
        sourceRef: "seed_char_jianzong",
        items: extRes.data.data.items,
      },
    });
    assert.equal(saveParts.status, 200);
    assert.ok(saveParts.data.data.insertedCount >= 3);

    // Catalog entries expose learnedPartsCount for local/admin & support partsFilter=extracted / unextracted
    const extractedEntries = await reqJson(url, "/api/v1/prompts/entries?partsFilter=extracted&moderationStatus=approved");
    assert.equal(extractedEntries.status, 200);
    assert.equal(extractedEntries.data.data.items.length, 1);
    assert.equal(extractedEntries.data.data.items[0].id, "seed_char_jianzong");
    assert.ok(extractedEntries.data.data.items[0].learnedPartsCount >= 3);

    const unextractedEntries = await reqJson(url, "/api/v1/prompts/entries?partsFilter=unextracted&moderationStatus=approved");
    assert.equal(unextractedEntries.status, 200);
    assert.ok(!unextractedEntries.data.data.items.some((e) => e.id === "seed_char_jianzong"));

    const pubParts = await reqJson(url, "/api/v1/prompts/parts");
    assert.equal(pubParts.status, 200);
    assert.ok(Object.keys(pubParts.data.data.character).length >= 3);
    const firstSlotArr = Object.values(pubParts.data.data.character)[0];
    assert.ok(firstSlotArr[0]?.short && firstSlotArr[0]?.title && firstSlotArr[0]?.description);
    assert.equal(firstSlotArr[0]?.sourceEntryId, "seed_char_jianzong");
    assert.ok(firstSlotArr[0]?.sourceThumbUrl, "Public parts must expose sourceThumbUrl when sourced from a card with images");

    const adminParts = await reqJson(url, "/api/v1/prompts/admin/parts?subjectType=character");
    assert.equal(adminParts.status, 200);
    assert.ok(adminParts.data.data.items.every((p) => p.shortLabel && p.short && p.title && !String(p.short).includes("undefined")));
    assert.ok(adminParts.data.data.slotCounts?.all >= 3);
    assert.equal(adminParts.data.data.items[0].sourceEntryId, "seed_char_jianzong");
    assert.ok(adminParts.data.data.items[0].sourceThumbUrl);

    const targetPart = adminParts.data.data.items[0];
    const slotFiltered = await reqJson(url, `/api/v1/prompts/admin/parts?subjectType=character&slotKey=${encodeURIComponent(targetPart.slotKey)}`);
    assert.equal(slotFiltered.status, 200);
    assert.ok(slotFiltered.data.data.items.every((p) => p.slotKey === targetPart.slotKey));
    assert.equal(slotFiltered.data.data.slotCounts.all, adminParts.data.data.slotCounts.all);

    const editedPart = await reqJson(url, `/api/v1/prompts/admin/parts/${encodeURIComponent(targetPart.id)}`, {
      method: "PATCH",
      body: {
        slotKey: targetPart.slotKey,
        shortLabel: "修订版部件标题",
        description: `${targetPart.description}（精修测试）`,
        theme: "古风仙侠",
      },
    });
    assert.equal(editedPart.status, 200);
    assert.equal(editedPart.data.data.shortLabel, "修订版部件标题");
    assert.equal(editedPart.data.data.sourceEntryId, "seed_char_jianzong");

    // Duplicate description edit in same slot returns 409
    if (adminParts.data.data.items.length >= 2) {
      const secondPart = adminParts.data.data.items[1];
      const dupEdit = await reqJson(url, `/api/v1/prompts/admin/parts/${encodeURIComponent(secondPart.id)}`, {
        method: "PATCH",
        body: {
          slotKey: editedPart.data.data.slotKey,
          description: editedPart.data.data.description,
        },
      });
      assert.equal(dupEdit.status, 409);
    }

    // 6. Pure-AI 5-step Master recipe distill (with Vision Cross-Check, whitelist filtering, duplicate detection, full-recipe preview prompt) + create + public recipes
    const distRes = await reqJson(url, "/api/v1/prompts/admin/recipes/distill", {
      method: "POST",
      body: {
        subjectType: "monster",
        promptText: "山海异兽玄鳞霜角，寒雾银鬃，电影冷青轮廓光。",
        sourceImageId: imgId,
      },
    });
    assert.equal(distRes.status, 200);
    assert.equal(distRes.data.data.engine, "llm");
    assert.equal(distRes.data.data.visionVerified, true, "GPT-5.4 with uploaded image must run vision cross-check");
    assert.equal(yirTrace.sawVisionImageUrl, true);
    assert.equal(distRes.data.data.recipe.labelZh, "玄鳞霜角 · 寒雾神兽");
    assert.equal(distRes.data.data.recipe.customFlavors.length, 5);
    assert.equal(distRes.data.data.recipe.paletteSwatches.length, 5);
    assert.ok(distRes.data.data.recipe.backdropPrompt.includes("冷青"));
    assert.equal(distRes.data.data.suitability.level, "high");

    // Vision modality-rejection fallback: retries pure-text LLM cleanly (never falls back to rules)
    yirTrace.rejectVisionOnce = true;
    const distCharFallback = await reqJson(url, "/api/v1/prompts/admin/recipes/distill", {
      method: "POST",
      body: {
        subjectType: "character",
        promptText: "青瓷开片冰裂纹金缮女剑修，暗墨轮廓光，极高细节。",
        sourceImageId: imgId,
      },
    });
    assert.equal(distCharFallback.status, 200);
    assert.equal(distCharFallback.data.data.engine, "llm");
    assert.equal(distCharFallback.data.data.visionVerified, false);
    assert.equal(distCharFallback.data.data.visionFallbackReason, "model_rejected_image");
    assert.ok(distCharFallback.data.data.recipe.flavorIds.includes("top-cg-render"));
    assert.ok(!distCharFallback.data.data.recipe.flavorIds.includes("non-existent-id"), "Hallucinated flavorIds must be stripped by whitelist");

    const recNoPreview = await reqJson(url, "/api/v1/prompts/admin/recipes", {
      method: "POST",
      body: { ...distRes.data.data.recipe, status: "published" },
    });
    assert.equal(recNoPreview.status, 400);
    assert.equal(recNoPreview.data.code, "PREVIEW_REQUIRED");

    const recCreated = await reqJson(url, "/api/v1/prompts/admin/recipes", {
      method: "POST",
      body: { ...distRes.data.data.recipe, previewImageId: "asset:multiview-monster-four.webp", status: "published" },
    });
    assert.equal(recCreated.status, 201);
    const pubRecipes = await reqJson(url, "/api/v1/prompts/recipes");
    assert.ok(pubRecipes.data.data.items.some((r) => r.id === recCreated.data.data.id));

    // Re-distilling the same monster concept now detects duplicate similarity
    const distDup = await reqJson(url, "/api/v1/prompts/admin/recipes/distill", {
      method: "POST",
      body: { subjectType: "monster", promptText: "山海异兽玄鳞霜角，寒雾银鬃，电影冷青轮廓光。" },
    });
    assert.equal(distDup.status, 200);
    assert.equal(distDup.data.data.alreadyExists, true);
    assert.ok(distDup.data.data.similarRecipes.length >= 1);

    // Recipe preview endpoint uses full recipe (customFlavors + palettePrompt + layout), not bare palettePrompt
    const previewReq = await reqJson(url, `/api/v1/prompts/admin/recipes/${encodeURIComponent(recCreated.data.data.id)}/preview`, {
      method: "POST",
      body: {},
    });
    assert.equal(previewReq.status, 202);
    await new Promise((r) => setTimeout(r, 120));
    assert.ok(yirTrace.lastImagePrompt.includes("玄黑细密金属感叠鳞肌理"), "Recipe preview must include customFlavors");
    assert.ok(yirTrace.lastImagePrompt.includes("主辅色盘"), "Recipe preview must include palettePrompt");

    // 7. Test Yir key & pure-AI LLM split-clothing safety net
    const testYir = await reqJson(url, "/api/v1/prompts/admin/ai-config/test-key", {
      method: "POST",
      body: { provider: "yir", apiKey: "" },
    });
    assert.equal(testYir.data.data.ok, true);

    // Test LLM key honors unsaved dropdown chatModelId override without mutating saved config
    const testLlmOverride = await reqJson(url, "/api/v1/prompts/admin/ai-config/test-key", {
      method: "POST",
      body: { provider: "runninghub_llm", apiKey: "", chatModelId: "google/gemini-3.1-pro" },
    });
    assert.equal(testLlmOverride.status, 200);
    assert.equal(testLlmOverride.data.data.ok, true);
    assert.equal(
      testLlmOverride.data.data.model,
      "google/gemini-3.1-pro",
      "LLM connectivity test must test the selected dropdown chatModelId rather than stale saved model"
    );

    // Gateway-declared vision model outside regex whitelist stays unified across admin/studio/health,
    // and clears when switching to a text-only model without explicit chatModelVision
    const saveGrokVision = await reqJson(url, "/api/v1/prompts/admin/ai-config", {
      method: "PUT",
      body: { chatModelId: "x-ai/grok-4", chatModelVision: true },
    });
    assert.equal(saveGrokVision.status, 200);
    assert.equal(saveGrokVision.data.data.visionCapable, true);
    const studioGrok = await reqJson(url, "/api/v1/prompts/studio-config");
    assert.equal(studioGrok.data.data.chatModelId, "x-ai/grok-4");
    assert.equal(studioGrok.data.data.visionCapable, true);
    const healthGrok = await reqJson(url, "/api/v1/prompts/admin/config-health");
    const healthLlmItem = (healthGrok.data.data.items || []).find((i) => i.id === "llm");
    assert.ok(healthLlmItem?.detailZh?.includes("x-ai/grok-4"), "Health report must reflect current chatModelId");
    assert.ok(healthLlmItem?.detailZh?.includes("支持视觉核验"), "Health report must reflect unified visionCapable");

    const saveTextOnly = await reqJson(url, "/api/v1/prompts/admin/ai-config", {
      method: "PUT",
      body: { chatModelId: "deepseek/deepseek-v4-pro" },
    });
    assert.equal(saveTextOnly.status, 200);
    assert.equal(saveTextOnly.data.data.visionCapable, false);
    const studioTextOnly = await reqJson(url, "/api/v1/prompts/studio-config");
    assert.equal(studioTextOnly.data.data.visionCapable, false);

    // Restore openai/gpt-5.4 for subsequent tests in this block
    const restoreGpt = await reqJson(url, "/api/v1/prompts/admin/ai-config", {
      method: "PUT",
      body: { chatModelId: "openai/gpt-5.4" },
    });
    assert.equal(restoreGpt.status, 200);
    assert.equal(restoreGpt.data.data.visionCapable, true);

    // LLM extractParts safety net: merges split upper/lower clothing items & reroutes pure tone item to surface
    const llmExtRes = await reqJson(url, "/api/v1/prompts/admin/parts/extract", {
      method: "POST",
      body: {
        subjectType: "character",
        promptText: "LLM_SPLIT_CLOTHING_TEST 仙侠少女紫灰渐变服饰拆解验证",
      },
    });
    assert.equal(llmExtRes.status, 200);
    assert.equal(llmExtRes.data.data.engine, "llm");
    const llmCloth = llmExtRes.data.data.items.filter((x) => x.slotKey === "clothing");
    const llmSurf = llmExtRes.data.data.items.filter((x) => x.slotKey === "surface");
    assert.equal(llmCloth.length, 1, "LLM split clothing fragments must be merged into 1 complete clothing item");
    assert.ok(llmCloth[0].description.includes("短衫") && llmCloth[0].description.includes("长裙"));
    assert.equal(llmSurf.length, 1, "LLM pure-tone clothing fragment must be rerouted to surface");
    assert.ok(llmSurf[0].description.includes("紫灰渐变"));

    const balRes = await reqJson(url, "/api/v1/prompts/yir/balance?refresh=1");
    assert.equal(balRes.status, 200);
    assert.equal(balRes.data.data.ok, true);
    assert.equal(balRes.data.data.balance, 12.5);
    assert.equal(balRes.data.data.formatted, "$12.50");

    // Custom per-model 1K/2K/4K reference pricing persists into studio-config
    const customPrices = saveAi.data.data.imagePresets.map((p) =>
      p.key === "gpt-2" ? { ...p, priceByResolution: { "1K": 0.015, "2K": 0.03, "4K": 0.06 } } : p
    );
    const savePrices = await reqJson(url, "/api/v1/prompts/admin/ai-config", {
      method: "PUT",
      body: { imagePresets: customPrices },
    });
    assert.equal(savePrices.status, 200);
    const studioCfg = await reqJson(url, "/api/v1/prompts/studio-config");
    const gpt2Preset = studioCfg.data.data.imagePresets.find((p) => p.key === "gpt-2");
    assert.equal(gpt2Preset?.priceByResolution?.["1K"], 0.015);
    assert.equal(gpt2Preset?.priceByResolution?.["2K"], 0.03);

    // Auto-fetch live Yir.ai image preset prices from /v1/models/{id} specifications and persist into studio-config
    const imgPriceSync = await reqJson(url, "/api/v1/prompts/admin/ai-config/image-prices?forceRefresh=true");
    assert.equal(imgPriceSync.status, 200);
    assert.equal(imgPriceSync.data.data.ok, true);
    assert.equal(imgPriceSync.data.data.liveCount, 5);
    const syncedGpt2 = imgPriceSync.data.data.imagePresets.find((p) => p.key === "gpt-2");
    assert.equal(syncedGpt2?.priceByResolution?.["1K"], 0.0085);
    assert.equal(syncedGpt2?.priceByResolution?.["2K"], 0.015);
    assert.equal(syncedGpt2?.priceByResolution?.["4K"], 0.022);
    assert.equal(syncedGpt2?.priceSource, "live");
    assert.equal(syncedGpt2?.priceProvider, "APIMart");
    const studioCfgAfterSync = await reqJson(url, "/api/v1/prompts/studio-config");
    assert.equal(studioCfgAfterSync.data.data.imagePresets.find((p) => p.key === "gpt-2")?.priceByResolution?.["2K"], 0.015);

    const agentRes = await reqJson(url, "/api/v1/prompts/tasks/agent", {
      method: "POST",
      body: { idempotencyKey: "agent-test-1", mode: "agent_goal_generate", prompt: "山海异兽两套", count: 2 },
    });
    assert.equal(agentRes.status, 202);
    const agentJobId = agentRes.data.data.jobs[0].id;

    let finalAgent = null;
    for (let i = 0; i < 30; i++) {
      const st = await reqJson(url, `/api/v1/prompts/tasks/${agentJobId}`);
      if (st.data.data.status !== "running") {
        finalAgent = st.data.data;
        break;
      }
      await new Promise((r) => setTimeout(r, 30));
    }
    assert.equal(finalAgent?.status, "succeeded");
    assert.equal(finalAgent?.output?.variants?.length, 2);
    assert.equal(finalAgent?.output?.variantItems?.[0]?.title, "霜角玄鳞兽");
    assert.equal(finalAgent?.output?.variantItems?.[1]?.title, "赤岩骨甲魔");
    assert.ok(!finalAgent.output.variants[0].includes("【M04"), "AI prompt body must strip accidental layout header tags");

    // Truncated JSON output from LLM must still recover cleanly into multiple variants with zero raw '["' leak
    const truncRes = await reqJson(url, "/api/v1/prompts/tasks/agent", {
      method: "POST",
      body: { idempotencyKey: "agent-trunc-1", mode: "agent_goal_generate", prompt: "TRUNCATED_JSON_TEST", count: 4 },
    });
    assert.equal(truncRes.status, 202);
    let finalTrunc = null;
    for (let i = 0; i < 30; i++) {
      const st = await reqJson(url, `/api/v1/prompts/tasks/${truncRes.data.data.jobs[0].id}`);
      if (st.data.data.status !== "running") {
        finalTrunc = st.data.data;
        break;
      }
      await new Promise((r) => setTimeout(r, 30));
    }
    assert.equal(finalTrunc?.status, "succeeded");
    assert.equal(finalTrunc?.output?.variants?.length, 3);
    assert.ok(finalTrunc.output.variants.every((v) => !v.startsWith("[") && !v.startsWith('"')));

    // count=1 multi-paragraph answer must keep ALL paragraphs (regression: only first paragraph survived)
    const singleRes = await reqJson(url, "/api/v1/prompts/tasks/agent", {
      method: "POST",
      body: { idempotencyKey: "agent-single-multipara-1", mode: "agent_goal_generate", prompt: "SINGLE_MULTIPARA_TEST", count: 1 },
    });
    assert.equal(singleRes.status, 202);
    let finalSingle = null;
    for (let i = 0; i < 30; i++) {
      const st = await reqJson(url, `/api/v1/prompts/tasks/${singleRes.data.data.jobs[0].id}`);
      if (st.data.data.status !== "running") {
        finalSingle = st.data.data;
        break;
      }
      await new Promise((r) => setTimeout(r, 30));
    }
    assert.equal(finalSingle?.status, "succeeded");
    assert.equal(finalSingle?.output?.variants?.length, 1);
    assert.ok(
      finalSingle.output.variants[0].includes("流云发髻") && finalSingle.output.variants[0].includes("折梅伞"),
      "Single-variant AI draft must keep every paragraph of the model answer"
    );
    assert.equal(finalSingle.output.variantItems?.[0]?.title, "墨梅折伞仙姬", "Title must be parsed even when followed by a blank line");
    assert.ok(!finalSingle.output.variants[0].includes("参考配方"), "Matched-recipe meta line must not leak into prompt body");

    const imgBatch = await reqJson(url, "/api/v1/prompts/tasks/image", {
      method: "POST",
      body: {
        idempotencyKey: "img-test-1",
        modelKey: "gpt-2",
        items: [{ prompt: "玄鳞霜角兽四视图", aspectRatio: "16:9", resolution: "1K", title: "玄鳞测试" }],
      },
    });
    assert.equal(imgBatch.status, 202);
    const imgJobId = imgBatch.data.data.jobs[0].id;
    let finalImg = null;
    for (let i = 0; i < 30; i++) {
      const st = await reqJson(url, `/api/v1/prompts/tasks/${imgJobId}`);
      if (st.data.data.status !== "running") {
        finalImg = st.data.data;
        break;
      }
      await new Promise((r) => setTimeout(r, 30));
    }
    assert.equal(finalImg?.status, "succeeded");
    assert.ok(finalImg?.output?.image?.url?.startsWith("/api/media/"));
    assert.ok(yirTrace.idemKey.startsWith("jj-tsk_"), "Yir.ai submit must send Idempotency-Key header");
    assert.equal(yirTrace.fileAuth, "Bearer sk-yir-secret-987654", "Same-origin Yir.ai file download must attach Bearer token");

    // 7b. Publish image task to catalog -> task API must accurately report catalogEntry.published = true (never false pending)
    // Also verify local mode forces published=true & guestPublic=false even if caller passes published:false / guestPublic:true
    const pubFromTask = await reqJson(url, "/api/v1/prompts/admin/entries", {
      method: "POST",
      body: {
        title: "玄鳞测试 · 已上架验证",
        category: "monster",
        body: "玄鳞霜角兽四视图设定板",
        meta: { sourceJobId: imgJobId, theme: "山海志怪" },
        published: false,
        guestPublic: true,
      },
    });
    assert.equal(pubFromTask.status, 201);
    assert.equal(pubFromTask.data.data.published, true, "Local mode entries must always publish immediately");
    assert.equal(pubFromTask.data.data.moderationStatus, "approved");
    assert.equal(pubFromTask.data.data.guestPublic, false, "Local mode entries must never acquire online guestPublic flag");
    const linkedTaskAfterPub = await reqJson(url, `/api/v1/prompts/tasks/${imgJobId}`);
    assert.equal(linkedTaskAfterPub.data.data.catalogEntry?.id, pubFromTask.data.data.id);
    assert.equal(linkedTaskAfterPub.data.data.catalogEntry?.published, true, "Published task must report catalogEntry.published=true");
    assert.equal(linkedTaskAfterPub.data.data.catalogEntry?.moderationStatus, "approved");

    // 8. In-place retry of a failed image task (keeps same task ID, increments attempt Idempotency-Key, no duplicate card)
    const failBatch = await reqJson(url, "/api/v1/prompts/tasks/image", {
      method: "POST",
      body: {
        idempotencyKey: "img-fail-retry-1",
        modelKey: "gpt-2",
        items: [{ prompt: yirTrace.failOncePrompt, aspectRatio: "16:9", resolution: "1K", title: "失败原地重试测试" }],
      },
    });
    assert.equal(failBatch.status, 202);
    const retryTaskId = failBatch.data.data.jobs[0].id;
    let failedJob = null;
    for (let i = 0; i < 30; i++) {
      const st = await reqJson(url, `/api/v1/prompts/tasks/${retryTaskId}`);
      if (st.data.data.status !== "running") {
        failedJob = st.data.data;
        break;
      }
      await new Promise((r) => setTimeout(r, 30));
    }
    assert.equal(failedJob?.status, "failed");
    const listBeforeRetry = await reqJson(url, "/api/v1/prompts/tasks?limit=40");
    const countBeforeRetry = listBeforeRetry.data.data.items.length;

    const retryRes = await reqJson(url, `/api/v1/prompts/tasks/${retryTaskId}/retry`, { method: "POST", body: {} });
    assert.equal(retryRes.status, 202);
    assert.equal(retryRes.data.data.job.id, retryTaskId, "Retry must update the same task in place");

    let retriedFinal = null;
    for (let i = 0; i < 30; i++) {
      const st = await reqJson(url, `/api/v1/prompts/tasks/${retryTaskId}`);
      if (st.data.data.status !== "running") {
        retriedFinal = st.data.data;
        break;
      }
      await new Promise((r) => setTimeout(r, 30));
    }
    assert.equal(retriedFinal?.status, "succeeded");
    assert.ok(retriedFinal?.output?.image?.url?.startsWith("/api/media/"));
    const listAfterRetry = await reqJson(url, "/api/v1/prompts/tasks?limit=40");
    assert.equal(listAfterRetry.data.data.items.length, countBeforeRetry, "In-place retry must NOT create a duplicate card");
    assert.ok(yirTrace.allIdemKeys.includes(`jj-${retryTaskId}-a2`), "In-place retry must use incremented Idempotency-Key");

    // 8b. Rename task & rename entry via PATCH APIs
    const renamedTask = await reqJson(url, `/api/v1/prompts/tasks/${encodeURIComponent(retryTaskId)}`, {
      method: "PATCH",
      body: { title: "玄霜测试精修名" },
    });
    assert.equal(renamedTask.status, 200);
    assert.equal(renamedTask.data.data.params.title, "玄霜测试精修名");

    const renamedEntry = await reqJson(url, `/api/v1/prompts/admin/entries/${encodeURIComponent(entryId)}`, {
      method: "PATCH",
      body: { title: "雷鸣苍龙 · 改名测试" },
    });
    assert.equal(renamedEntry.status, 200);
    assert.equal(renamedEntry.data.data.title, "雷鸣苍龙 · 改名测试");

    // 9. Delete catalog entry via admin API cleanly removes entry and unlocks linked task publish state
    const delEntry = await reqJson(url, `/api/v1/prompts/admin/entries/${encodeURIComponent(entryId)}`, {
      method: "DELETE",
    });
    assert.equal(delEntry.status, 200);
    assert.equal(delEntry.data.data.deleted, true);
    const afterDelGet = await reqJson(url, `/api/v1/prompts/entries/${encodeURIComponent(entryId)}`);
    assert.equal(afterDelGet.status, 404);
  } finally {
    await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
test("online mode: Email OTP registration, CSRF, max-2-device eviction, strict 403 admin gate", async () => {
  const dataDir = makeTempDir("jingji-v2-online-");
  const sentMails = [];

  const app = await createApp({
    mode: "online",
    port: 0,
    dataDir,
    skipDotEnv: true,
    adminEmails: "owner@example.cn",
    supportEmail: "help@example.cn",
    icpRecord: "京ICP备2026000001号",
    maxSessionsPerUser: 2,
    mailTransport: async (mail) => {
      sentMails.push(mail);
    },
  });

  try {
    const { url } = await app.start();

    // 1. Online mode HTML renders with data-shell="online" immediately (zero local sidebar flash on refresh)
    const onlineHtml = await (await fetch(`${url}/`)).text();
    assert.ok(onlineHtml.includes('data-shell="online"'), "Online mode HTML must render data-shell=online before JS loads");
    assert.ok(!onlineHtml.includes('data-shell="local"'), "Online mode HTML must NOT emit data-shell=local");

    // 1b. Guest sees redacted showcase & siteMeta
    const guestSess = await reqJson(url, "/api/v1/account/session");
    assert.equal(guestSess.data.data.mode, "online");
    assert.equal(guestSess.data.data.user, null);
    assert.equal(guestSess.data.data.supportEmail, "help@example.cn");
    assert.equal(guestSess.data.data.icpRecord, "京ICP备2026000001号");

    const guestEntries = await reqJson(url, "/api/v1/prompts/entries");
    assert.equal(guestEntries.status, 200);
    assert.ok(guestEntries.data.data.items.every((it) => it.redacted === true && it.body === ""));

    const guestDetail = await reqJson(url, "/api/v1/prompts/entries/seed_char_jianzong");
    assert.equal(guestDetail.status, 401);

    // 2. Admin OTP login without invite code
    const aReq = await reqJson(url, "/api/v1/account/email-otp/request", {
      method: "POST",
      body: { email: "owner@example.cn" },
    });
    assert.equal(aReq.status, 200);
    assert.equal(aReq.data.data.needsInvite, false);

    const aVer = await reqJson(url, "/api/v1/account/email-otp/verify", {
      method: "POST",
      body: { email: "owner@example.cn", code: sentMails.at(-1).code },
    });
    assert.equal(aVer.status, 200);
    const adminCookie = aVer.cookie;
    const adminCsrf = aVer.data.data.csrf;
    assert.equal(aVer.data.data.user.role, "admin");
    assert.equal(aVer.data.data.capabilities.canGenerate, true);

    // 3. CSRF enforcement
    const noCsrf = await reqJson(url, "/api/v1/admin/invites/batch", {
      method: "POST",
      cookie: adminCookie,
      body: { count: 2, note: "测试" },
    });
    assert.equal(noCsrf.status, 403);
    assert.equal(noCsrf.data.code, "CSRF_INVALID");

    // The retired issuance endpoint is unavailable even to an authenticated admin.
    assert.equal((await reqJson(url, "/api/v1/admin/invites/batch", { method: "POST", cookie: adminCookie, csrf: adminCsrf, body: {} })).status, 404);
    const buyerEmail = "member@example.cn";
    const bReq = await reqJson(url, "/api/v1/account/email-otp/request", {
      method: "POST",
      body: { email: buyerEmail },
    });
    assert.equal(bReq.status, 200);
    assert.equal(bReq.data.data.needsInvite, false);
    const bCode = sentMails.at(-1).code;

    const invalidOtp = await reqJson(url, "/api/v1/account/email-otp/verify", {
      method: "POST",
      body: { email: buyerEmail, code: bCode === "000000" ? "000001" : "000000" },
    });
    assert.equal(invalidOtp.status, 400);
    const dev1 = await reqJson(url, "/api/v1/account/email-otp/verify", {
      method: "POST",
      body: { email: buyerEmail, code: bCode },
    });
    assert.equal(dev1.status, 200);
    assert.equal(dev1.data.data.user.role, "member");
    assert.equal(dev1.data.data.capabilities.canGenerate, false);
    const buyerCookie1 = dev1.cookie;
    const buyerCsrf1 = dev1.data.data.csrf;

    // 6. Member can view full prompt, like & favorite
    const fullEntry = await reqJson(url, "/api/v1/prompts/entries/seed_monster_xuanlin", { cookie: buyerCookie1 });
    assert.equal(fullEntry.status, 200);
    assert.ok(fullEntry.data.data.body.length > 50);

    const like = await reqJson(url, "/api/v1/prompts/entries/seed_monster_xuanlin/reactions/like", {
      method: "PUT",
      cookie: buyerCookie1,
      csrf: buyerCsrf1,
      body: { active: true },
    });
    assert.equal(like.status, 200);
    assert.equal(like.data.data.likesCount, 1);

    // 7. Strict 403 boundary on AI generation, tasks, admin & member posting + zero internal part stats leaked to regular members
    const memberEntries = await reqJson(url, "/api/v1/prompts/entries?partsFilter=extracted&moderationStatus=approved", {
      cookie: buyerCookie1,
    });
    assert.equal(memberEntries.status, 200);
    assert.ok(memberEntries.data.data.items.length >= 1, "Regular member partsFilter param must be ignored");
    assert.ok(
      memberEntries.data.data.items.every((e) => e.learnedPartsCount === undefined),
      "Online regular members must NOT see internal learnedPartsCount"
    );

    for (const [method, endpoint, body] of [
      ["GET", "/api/v1/prompts/tasks", undefined],
      ["POST", "/api/v1/prompts/tasks/image", { modelKey: "gpt-2", items: [{ prompt: "test" }] }],
      ["POST", "/api/v1/prompts/tasks/agent", { mode: "agent_polish", prompt: "test" }],
      ["GET", "/api/v1/prompts/admin/ai-config", undefined],
      ["POST", "/api/v1/prompts/admin/entries", { title: "x", category: "character", body: "y" }],
      ["PATCH", "/api/v1/prompts/admin/entries/seed_char_jianzong", { title: "hack" }],
      ["DELETE", "/api/v1/prompts/admin/entries/seed_char_jianzong", undefined],
      ["PATCH", "/api/v1/prompts/tasks/tsk_fake", { title: "hack" }],
      ["PATCH", "/api/v1/prompts/admin/parts/prt_fake", { shortLabel: "hack" }],
      ["POST", "/api/v1/prompts/member/entries", { title: "x", category: "character", body: "y" }],
      ["GET", "/api/v1/admin/invites", undefined],
      ["GET", "/api/v1/admin/users", undefined],
    ]) {
      const r = await reqJson(url, endpoint, { method, cookie: buyerCookie1, csrf: buyerCsrf1, body });
      assert.equal(r.status, 403, `member must be 403-blocked on ${method} ${endpoint}`);
    }

    // 8. Max 2 concurrent devices (Device 3 evicts Device 1)
    app.store.db.prepare("UPDATE email_otps SET created_at = created_at - 120000 WHERE email = ?").run(buyerEmail);
    await reqJson(url, "/api/v1/account/email-otp/request", { method: "POST", body: { email: buyerEmail } });
    const dev2 = await reqJson(url, "/api/v1/account/email-otp/verify", {
      method: "POST",
      body: { email: buyerEmail, code: sentMails.at(-1).code },
    });
    assert.equal(dev2.status, 200);

    app.store.db.prepare("UPDATE email_otps SET created_at = created_at - 120000 WHERE email = ?").run(buyerEmail);
    await reqJson(url, "/api/v1/account/email-otp/request", { method: "POST", body: { email: buyerEmail } });
    const dev3 = await reqJson(url, "/api/v1/account/email-otp/verify", {
      method: "POST",
      body: { email: buyerEmail, code: sentMails.at(-1).code },
    });
    assert.equal(dev3.status, 200);

    const s1 = await reqJson(url, "/api/v1/account/session", { cookie: buyerCookie1 });
    assert.equal(s1.data.data.user, null, "Device 1 must be evicted");
    const s2 = await reqJson(url, "/api/v1/account/session", { cookie: dev2.cookie });
    assert.ok(s2.data.data.user, "Device 2 should remain active");
    const s3 = await reqJson(url, "/api/v1/account/session", { cookie: dev3.cookie });
    assert.ok(s3.data.data.user, "Device 3 should remain active");

    // 9. Admin disables user -> sessions immediately invalidated
    const users = await reqJson(url, "/api/v1/admin/users", { cookie: adminCookie });
    const member = users.data.data.items.find((u) => u.email === buyerEmail);
    assert.ok(member);
    const dis = await reqJson(url, `/api/v1/admin/users/${member.id}`, {
      method: "PATCH",
      cookie: adminCookie,
      csrf: adminCsrf,
      body: { status: "disabled" },
    });
    assert.equal(dis.status, 200);
    const s3After = await reqJson(url, "/api/v1/account/session", { cookie: dev3.cookie });
    assert.equal(s3After.data.data.user, null, "Disabled user sessions must be revoked");
  } finally {
    await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
test("online mode: Resend HTTPS API OTP delivery & config health check", async () => {
  const dataDir = makeTempDir("jingji-v2-resend-");
  const resendCalls = [];
  const mockFetch = async (url, init) => {
    if (String(url) === "https://api.resend.com/emails") {
      resendCalls.push({
        url: String(url),
        auth: init?.headers?.Authorization || "",
        body: JSON.parse(String(init?.body || "{}")),
      });
      return new Response(JSON.stringify({ id: "email_test_123" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    throw new Error(`Unexpected fetch URL: ${url}`);
  };

  const app = await createApp({
    mode: "online",
    port: 0,
    dataDir,
    skipDotEnv: true,
    adminEmails: "owner@example.cn",
    supportEmail: "support@example.cn",
    resendApiKey: "re_test_key_123456",
    resendFrom: "镜集提示词库 <noreply@example.cn>",
    fetchImpl: mockFetch,
  });

  try {
    const { url } = await app.start();
    const res = await reqJson(url, "/api/v1/account/email-otp/request", {
      method: "POST",
      body: { email: "owner@example.cn" },
    });
    assert.equal(res.status, 200);
    assert.equal(resendCalls.length, 1);
    assert.equal(resendCalls[0].auth, "Bearer re_test_key_123456");
    assert.equal(resendCalls[0].body.from, "镜集提示词库 <noreply@example.cn>");
    assert.equal(resendCalls[0].body.reply_to, "support@example.cn");
    assert.deepEqual(resendCalls[0].body.to, ["owner@example.cn"]);
    assert.match(resendCalls[0].body.text, /\d{6}/);
    assert.match(resendCalls[0].body.html, /\d{6}/);

    const code = resendCalls[0].body.text.match(/(\d{6})/)[1];
    const ver = await reqJson(url, "/api/v1/account/email-otp/verify", {
      method: "POST",
      body: { email: "owner@example.cn", code },
    });
    assert.equal(ver.status, 200);
    const health = await reqJson(url, "/api/v1/prompts/admin/config-health", { cookie: ver.cookie });
    const mailItem = health.data.data.items.find((i) => i.id === "mail");
    assert.equal(mailItem?.status, "ok");
    assert.ok(mailItem?.detailZh?.includes("Resend HTTPS API"));
  } finally {
    await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
test("layout switching cleanly strips stale layout codes, dividers, panel breakdowns & conflicting backdrops", async () => {
  const { applyCharacterLayout, characterLayouts } = await import("../public/data/character-layouts.js");
  const { applyMonsterLayout } = await import("../public/data/monster-layouts.js");
  const { buildDetailPromptForLayout, buildAiDraftBlueprint } = await import("../public/studio-logic.js");

  const r11Header = characterLayouts.find((l) => l.id === "character-collector-bible").instruction;
  const dirtyR11Prompt = `${r11Header}\n\n11·典藏全案设定集，2:3竖版画册，古风仙侠青年女性角色，半写实国漫，精雕BJD人偶感面部，冷白瓷肌，电影级伦勃朗主光+冷白边光，深墨黑典藏底色，墨烟暗纹流动，极细灰金分栏，克制中英双语注释，三视图设定页+材质工艺页；主色盘青瓷金缮，天青瓷白、烟灰釉、乌木黑、熔金、浅玉青；原创造型：人物为偏灵动的轻侠型女剑修；发型为双层编髻加高马尾；服装为短款交领战衣外罩不对称长摆斗篷；配饰为背后悬挂一柄细长古剑；妆容清淡，眼尾一笔冷青细线；版面中主视图突出动作姿态，三视图展示斗篷层次、护甲拼接、腰带结构，底部细节格展示织物经纬、金属窄边高反光、玉石半透与冰裂纹釉面，整体专业设定集质感，精确、克制、典藏级`;

  const switchedToR09 = buildDetailPromptForLayout({
    basePrompt: dirtyR11Prompt,
    originalLayoutId: "character-collector-bible",
    targetLayoutId: "character-seven",
    subjectType: "character",
  });
  const [headerPart, ...bodyParts] = switchedToR09.split("\n\n");
  const bodyPart = bodyParts.join("\n\n");
  assert.ok(headerPart.startsWith("制作一张横向 16:9 角色七视图"), "Target layout header must be R09 seven-view");
  for (const forbidden of [
    "11·典藏全案设定集",
    "2:3竖版画册",
    "深墨黑典藏底色",
    "墨烟暗纹流动",
    "极细灰金分栏",
    "克制中英双语注释",
    "三视图设定页",
    "版面中主视图",
    "底部细节格",
    "整体专业设定集质感",
  ]) {
    assert.ok(!bodyPart.includes(forbidden), `Switched body must NOT retain conflicting clause: ${forbidden}`);
  }
  for (const preserved of ["轻侠型女剑修", "双层编髻加高马尾", "短款交领战衣外罩不对称长摆斗篷", "背后悬挂一柄细长古剑", "眼尾一笔冷青细线", "青瓷金缮"]) {
    assert.ok(bodyPart.includes(preserved), `Switched body must preserve subject trait: ${preserved}`);
  }

  // Monster M05 breakdown -> M02 light-studio 3-view strips panel labels, right-column breakdown & dark cinema backdrop
  const dirtyMonster =
    "【M04·怪物详细设定板】真人写实电影级VFX生物定妆摄影。左主立体图：巨型飞翼龙禽BOSS「熔棘烬王」完整站姿，前额延伸出玄武岩黑曜独角，鳞缝透出炽橙熔岩裂光。右栏三视图：正视、俯视、侧视灰模线框解剖版，并设四格材质拆解特写——头骨与角鞘结构。背景为深炭靛暗夜映画，冷青侧逆轮廓光加暖琥珀补光。8K，微距级自然纹理。";
  const switchedMonster = applyMonsterLayout(dirtyMonster, "monster-three");
  const monBody = switchedMonster.split("\n\n").slice(1).join("\n\n");
  assert.ok(switchedMonster.startsWith("制作一张横向 16:9 怪物全身三视图"));
  assert.ok(!monBody.includes("M04·"));
  assert.ok(!monBody.includes("左主立体图"));
  assert.ok(!monBody.includes("右栏三视图"));
  assert.ok(!monBody.includes("深炭靛暗夜映画"));
  assert.ok(monBody.includes("熔棘烬王") && monBody.includes("玄武岩黑曜独角") && monBody.includes("炽橙熔岩裂光"));

  // Light-studio catalog entry -> R12 cinematic hero poster strips flat grey studio background
  const studioEntry =
    "制作一张横向 16:9 角色设定图（character design sheet）。以人物面部特写和同尺度的正面、侧面、背面全身像展示造型。在旁侧单列从本角色取出的服装材质、配饰局部及主要色样。各区域保持同一张脸、发型、体态和穿搭，完整呈现鞋履。\n\n暗黑学院风少女，穿黑色与深酒红拼接针织背心。浅灰无缝影棚背景，超高清，8K。";
  const heroSwitched = applyCharacterLayout(studioEntry, "character-hero-poster");
  const heroBody = heroSwitched.split("\n\n").slice(1).join("\n\n");
  assert.ok(heroSwitched.startsWith("制作一张竖版 2:3 电影级角色全身主立绘"));
  assert.ok(!heroBody.includes("浅灰无缝影棚背景"));
  assert.ok(heroBody.includes("暗黑学院风少女") && heroBody.includes("8K"));

  // AI Draft blueprint isolates layout/dividers from subject prose
  const bp = buildAiDraftBlueprint({
    subjectType: "character",
    layoutId: "character-collector-bible",
    backdropId: "dark-ink",
    theme: "古风仙侠",
    style: "半写实国漫",
  });
  assert.ok(!bp.includes("2:3 竖版画册"), "AI draft blueprint must not echo layout ratio summary into LLM prompt");
  assert.ok(!bp.includes("灰金分隔线"), "dark-ink backdrop must not inject layout divider lines");
  assert.ok(bp.includes("版面隔离要求"));
});

test("tasks API pagination (limit, offset, total, allTotal, hasActive) and server-side filtering", async () => {
  const dataDir = makeTempDir("jingji-v2-tasks-page-");
  const app = await createApp({ mode: "local", port: 0, dataDir });
  const { url } = await app.start();
  try {
    for (let i = 1; i <= 55; i++) {
      const status = i <= 2 ? "running" : i <= 5 ? "failed" : "succeeded";
      app.store.createTask({
        mode: "image",
        status,
        title: `生图测试卡片 ${i}`,
        prompt: `提示词内容 ${i}`,
        model: "gpt-2",
        params: { title: `生图测试卡片 ${i}`, prompt: `提示词内容 ${i}` },
      });
    }
    for (let i = 1; i <= 45; i++) {
      app.store.createTask({
        mode: "agent_goal_generate",
        status: "succeeded",
        title: `AI 起草记录 ${i}`,
        prompt: `起草需求 ${i}`,
        model: "anthropic/claude-sonnet-4.6",
        params: { title: `AI 起草记录 ${i}`, goal: `起草需求 ${i}` },
        output: { text: `AI 输出结果 ${i}` },
      });
    }

    // 1. Image filter pagination (55 total = 40 + 15)
    const imgP1 = await reqJson(url, "/api/v1/prompts/tasks?filter=image&limit=40&offset=0");
    assert.equal(imgP1.status, 200);
    assert.equal(imgP1.data.data.total, 55);
    assert.equal(imgP1.data.data.allTotal, 100);
    assert.equal(imgP1.data.data.hasActive, true);
    assert.equal(imgP1.data.data.items.length, 40);
    assert.ok(imgP1.data.data.items.every((x) => x.mode === "image"));

    const imgP2 = await reqJson(url, "/api/v1/prompts/tasks?filter=image&limit=40&offset=40");
    assert.equal(imgP2.status, 200);
    assert.equal(imgP2.data.data.total, 55);
    assert.equal(imgP2.data.data.items.length, 15);
    const imgIds = new Set([...imgP1.data.data.items, ...imgP2.data.data.items].map((x) => x.id));
    assert.equal(imgIds.size, 55, "Image pages must not duplicate or skip tasks even when created_at ties");

    // 2. Agent filter pagination (45 total = 40 + 5)
    const agP1 = await reqJson(url, "/api/v1/prompts/tasks?filter=agent&limit=40&offset=0");
    const agP2 = await reqJson(url, "/api/v1/prompts/tasks?filter=agent&limit=40&offset=40");
    assert.equal(agP1.data.data.total, 45);
    assert.equal(agP1.data.data.items.length, 40);
    assert.equal(agP2.data.data.items.length, 5);
    assert.ok([...agP1.data.data.items, ...agP2.data.data.items].every((x) => x.mode !== "image"));
    assert.equal(new Set([...agP1.data.data.items, ...agP2.data.data.items].map((x) => x.id)).size, 45);

    // 3. Active & done filters
    const actRes = await reqJson(url, "/api/v1/prompts/tasks?filter=active&limit=40&offset=0");
    assert.equal(actRes.data.data.total, 2);
    assert.equal(actRes.data.data.items.length, 2);
    assert.equal(actRes.data.data.hasActive, true);

    const doneP1 = await reqJson(url, "/api/v1/prompts/tasks?filter=done&limit=40&offset=0");
    const doneP2 = await reqJson(url, "/api/v1/prompts/tasks?filter=done&limit=40&offset=40");
    const doneP3 = await reqJson(url, "/api/v1/prompts/tasks?filter=done&limit=40&offset=80");
    assert.equal(doneP1.data.data.total, 95);
    assert.equal(doneP1.data.data.items.length, 40);
    assert.equal(doneP2.data.data.items.length, 40);
    assert.equal(doneP3.data.data.items.length, 15);
    assert.equal(
      new Set([...doneP1.data.data.items, ...doneP2.data.data.items, ...doneP3.data.data.items].map((x) => x.id)).size,
      95
    );

    // 4. All / default backward-compatible query (100 total = 40 + 40 + 20)
    const allP1 = await reqJson(url, "/api/v1/prompts/tasks?limit=40");
    const allP2 = await reqJson(url, "/api/v1/prompts/tasks?filter=all&limit=40&offset=40");
    const allP3 = await reqJson(url, "/api/v1/prompts/tasks?filter=all&limit=40&offset=80");
    assert.equal(allP1.data.data.total, 100);
    assert.equal(allP1.data.data.items.length, 40);
    assert.equal(allP2.data.data.items.length, 40);
    assert.equal(allP3.data.data.items.length, 20);
    assert.equal(
      new Set([...allP1.data.data.items, ...allP2.data.data.items, ...allP3.data.data.items].map((x) => x.id)).size,
      100
    );
  } finally {
    await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
test("desktop mode: online email OTP authentication, local private library isolation, 2-device eviction, admin ban, offline grace, and embedded assets", async () => {
  const onlineDir = makeTempDir("jingji-v2-desk-online-");
  const desktopDir = makeTempDir("jingji-v2-desk-local-");
  const sentMails = [];

  const onlineApp = await createApp({
    mode: "online",
    port: 0,
    dataDir: onlineDir,
    skipDotEnv: true,
    adminEmails: "boss@example.com",
    siteUrl: "https://official.example.cn",
    maxSessionsPerUser: 2,
    mailTransport: async (mail) => sentMails.push(mail),
  });

  let simulateOffline = false;
  let desktopApp = null;
  try {
    const { url: onlineUrl } = await onlineApp.start();

    // Admin issues a one-time invite code on the official online server

    // Build an in-memory embedded assets bundle to verify SEA memory static serving too
    const sampleHtml = Buffer.from("<!doctype html><html><body>EMBEDDED_DESKTOP_OK</body></html>", "utf8");
    const sampleManifest = Buffer.from(
      JSON.stringify({ "/index.html": { offset: 0, length: sampleHtml.byteLength, mime: "text/html; charset=utf-8" } }),
      "utf8"
    );
    const lenPrefix = Buffer.alloc(4);
    lenPrefix.writeUInt32BE(sampleManifest.byteLength, 0);
    const embeddedBundle = Buffer.concat([lenPrefix, sampleManifest, sampleHtml]);

    desktopApp = await createApp({
      mode: "desktop",
      port: 0,
      dataDir: desktopDir,
      skipDotEnv: true,
      authServerUrl: onlineUrl,
      officialSiteUrl: "https://official.example.cn",
      desktopGraceMs: 60 * 1000,
      desktopVerifyIntervalMs: 60 * 60 * 1000,
      embeddedAssetsBundle: embeddedBundle,
      fetchImpl: async (target, init) => {
        if (simulateOffline) {
          throw new Error("ENOTFOUND offline");
        }
        return fetch(target, init);
      },
    });
    const { url: desktopUrl } = await desktopApp.start();

    // 1. Embedded assets served from RAM cleanly
    const htmlRes = await fetch(`${desktopUrl}/`);
    assert.equal(htmlRes.status, 200);
    assert.equal(await htmlRes.text(), "<!doctype html><html><body>EMBEDDED_DESKTOP_OK</body></html>");

    // 2. DNS rebinding protection rejects non-loopback Host header (raw http.request since fetch forbids Host spoofing)
    const badHost = await new Promise((resolve, reject) => {
      const u = new URL(desktopUrl);
      const req = http.request(
        {
          hostname: u.hostname,
          port: Number(u.port),
          path: "/api/health",
          method: "GET",
          headers: { Host: "evil.attacker.test" },
        },
        (res) => {
          const chunks = [];
          res.on("data", (c) => chunks.push(c));
          res.on("end", () => {
            resolve({ status: res.statusCode, data: JSON.parse(Buffer.concat(chunks).toString("utf8")) });
          });
        }
      );
      req.on("error", reject);
      req.end();
    });
    assert.equal(badHost.status, 403);
    assert.equal(badHost.data.code, "FORBIDDEN_HOST");

    // 3. Unauthenticated desktop blocks all local catalog/studio/tasks APIs with 401
    const unauthSess = await reqJson(desktopUrl, "/api/v1/account/session");
    assert.equal(unauthSess.status, 200);
    assert.equal(unauthSess.data.data.mode, "desktop");
    assert.equal(unauthSess.data.data.user, null);
    assert.equal(unauthSess.data.data.officialSiteUrl, "https://official.example.cn");
    assert.equal(unauthSess.data.data.capabilities.canManage, false);
    assert.equal((await reqJson(desktopUrl, "/api/v1/prompts/entries")).status, 401);
    assert.equal((await reqJson(desktopUrl, "/api/v1/prompts/facets")).status, 401);
    assert.equal((await reqJson(desktopUrl, "/api/v1/prompts/studio-config")).status, 401);
    assert.equal((await reqJson(desktopUrl, "/api/v1/prompts/tasks")).status, 401);

    // 4. Desktop proxies email OTP request & invite activation to official online server
    const otpReq = await reqJson(desktopUrl, "/api/v1/account/email-otp/request", {
      method: "POST",
      body: { email: "creator@example.com" },
    });
    assert.equal(otpReq.status, 200);
    assert.equal(otpReq.data.data.needsInvite, false);
    const code1 = sentMails.at(-1).code;

    const loginRes = await reqJson(desktopUrl, "/api/v1/account/email-otp/verify", {
      method: "POST",
      body: { email: "creator@example.com", code: code1 },
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.data.data.user.email, "creator@example.com");
    assert.equal(loginRes.data.data.user.role, "member");
    // "一码通吃": ordinary online member gets full local private workspace capabilities on desktop
    assert.equal(loginRes.data.data.capabilities.canManage, true);
    assert.equal(loginRes.data.data.capabilities.canGenerate, true);
    assert.equal(loginRes.data.data.capabilities.canManageInvites, false);

    // Encrypted session file persisted locally without leaking plaintext email
    const sessFile = path.join(desktopDir, ".desktop-session");
    assert.ok(fs.existsSync(sessFile));
    const rawSessCipher = fs.readFileSync(sessFile, "utf8");
    assert.ok(rawSessCipher.startsWith("v1:"));
    assert.equal(rawSessCipher.includes("creator@example.com"), false);

    // Online server records desktop device label
    const onlineUsers = onlineApp.auth.listUsers(20);
    const creatorRow = onlineUsers.find((u) => u.email === "creator@example.com");
    assert.ok(creatorRow);
    assert.equal(creatorRow.activeSessions, 1);

    // 5. Private local library creation stays strictly on local desktop DB (never uploaded to online DB)
    const createdLocal = await reqJson(desktopUrl, "/api/v1/prompts/admin/entries", {
      method: "POST",
      body: {
        title: "桌面私有商业角色卡",
        category: "character",
        theme: "现代都市",
        style: "真人写实",
        prompt: "仅存于本地硬盘的私有商业设定提示词",
      },
    });
    assert.equal(createdLocal.status, 201);
    const localList = await reqJson(desktopUrl, "/api/v1/prompts/entries?q=%E6%A1%8C%E9%9D%A2%E7%A7%81%E6%9C%89");
    assert.equal(localList.status, 200);
    assert.equal(localList.data.data.total, 1);
    const onlineList = onlineApp.store.listEntries({ q: "桌面私有" }, "1");
    assert.equal(onlineList.total, 0, "Private desktop entries must never be uploaded to the official server");

    // 6. Offline grace keeps local private library working when official server is temporarily unreachable
    simulateOffline = true;
    const offlineCheck = await reqJson(desktopUrl, "/api/v1/desktop/auth/recheck", { method: "POST" });
    assert.equal(offlineCheck.status, 200);
    assert.equal(offlineCheck.data.data.authenticated, true);
    assert.equal(offlineCheck.data.data.desktopAuth.offline, true);
    assert.ok(offlineCheck.data.data.desktopAuth.graceRemainingMs > 0);
    assert.equal((await reqJson(desktopUrl, "/api/v1/prompts/entries")).status, 200);
    simulateOffline = false;

    // 7. Max-2-device eviction on official online server automatically kicks out the desktop session
    onlineApp.store.db.prepare("DELETE FROM email_otps").run();
    await onlineApp.auth.sendOtp("creator@example.com");
    onlineApp.auth.verifyOtpAndLogin({ email: "creator@example.com", code: sentMails.at(-1).code, userAgent: "Windows Chrome 2" });
    onlineApp.store.db.prepare("DELETE FROM email_otps").run();
    await onlineApp.auth.sendOtp("creator@example.com");
    onlineApp.auth.verifyOtpAndLogin({ email: "creator@example.com", code: sentMails.at(-1).code, userAgent: "Windows Chrome 3" });

    const evictedCheck = await reqJson(desktopUrl, "/api/v1/desktop/auth/recheck", { method: "POST" });
    assert.equal(evictedCheck.status, 200);
    assert.equal(evictedCheck.data.data.authenticated, false);
    assert.equal(fs.existsSync(sessFile), false, "Evicted desktop session file must be cleared");
    assert.equal((await reqJson(desktopUrl, "/api/v1/prompts/entries")).status, 401);

    // 8. Re-login on desktop, then admin disables user on online server -> immediate desktop lock
    onlineApp.store.db.prepare("DELETE FROM email_otps").run();
    const otpReq2 = await reqJson(desktopUrl, "/api/v1/account/email-otp/request", {
      method: "POST",
      body: { email: "creator@example.com" },
    });
    assert.equal(otpReq2.status, 200);
    assert.equal(otpReq2.data.data.needsInvite, false, "Returning activated user no longer needs invite code");
    const loginRes2 = await reqJson(desktopUrl, "/api/v1/account/email-otp/verify", {
      method: "POST",
      body: { email: "creator@example.com", code: sentMails.at(-1).code },
    });
    assert.equal(loginRes2.status, 200);

    onlineApp.auth.setUserStatus(creatorRow.id, "disabled");
    const bannedCheck = await reqJson(desktopUrl, "/api/v1/desktop/auth/recheck", { method: "POST" });
    assert.equal(bannedCheck.status, 200);
    assert.equal(bannedCheck.data.data.authenticated, false);
    assert.equal((await reqJson(desktopUrl, "/api/v1/prompts/entries")).status, 401);

    // 9. Re-enable, login, and verify clean logout revokes session
    onlineApp.auth.setUserStatus(creatorRow.id, "active");
    onlineApp.store.db.prepare("DELETE FROM email_otps").run();
    await reqJson(desktopUrl, "/api/v1/account/email-otp/request", { method: "POST", body: { email: "creator@example.com" } });
    await reqJson(desktopUrl, "/api/v1/account/email-otp/verify", {
      method: "POST",
      body: { email: "creator@example.com", code: sentMails.at(-1).code },
    });
    const logoutRes = await reqJson(desktopUrl, "/api/v1/account/logout", { method: "POST" });
    assert.equal(logoutRes.status, 200);
    assert.equal(fs.existsSync(sessFile), false);
    assert.equal((await reqJson(desktopUrl, "/api/v1/prompts/entries")).status, 401);
  } finally {
    if (desktopApp) await desktopApp.close();
    await onlineApp.close();
    fs.rmSync(onlineDir, { recursive: true, force: true });
    fs.rmSync(desktopDir, { recursive: true, force: true });
  }
});

test("online mode: guest_public free showcase, protected media isolation & admin single/batch/recent toggles", async () => {
  const dataDir = makeTempDir("jingji-v2-guest-public-");
  const sentMails = [];
  const app = await createApp({
    mode: "online",
    port: 0,
    dataDir,
    skipDotEnv: true,
    adminEmails: "boss@example.cn",
    icpRecord: "粤ICP备2026110561号",
    mailTransport: async (mail) => sentMails.push(mail),
  });

  try {
    const { url } = await app.start();

    // Admin signs in via email OTP
    await reqJson(url, "/api/v1/account/email-otp/request", { method: "POST", body: { email: "boss@example.cn" } });
    const adminLogin = await reqJson(url, "/api/v1/account/email-otp/verify", {
      method: "POST",
      body: { email: "boss@example.cn", code: sentMails.at(-1).code },
    });
    assert.equal(adminLogin.status, 200);
    const adminCookie = adminLogin.cookie;
    const adminCsrf = adminLogin.data.data.csrf;

    // Seed two media files: one for a guest-public entry, one for a private member-only entry
    const pubImgBuf = Buffer.concat([TINY_PNG, Buffer.from("PUB_IMG")]);
    const privImgBuf = Buffer.concat([TINY_PNG, Buffer.from("PRIV_IMG")]);
    fs.mkdirSync(path.join(dataDir, "media"), { recursive: true });
    fs.writeFileSync(path.join(dataDir, "media", "img_gp_pub01.png"), pubImgBuf);
    fs.writeFileSync(path.join(dataDir, "media", "img_gp_priv01.png"), privImgBuf);
    app.store.upsertMedia({
      id: "img_gp_pub01",
      filename: "img_gp_pub01.png",
      mime: "image/png",
      sizeBytes: pubImgBuf.length,
      width: 1,
      height: 1,
      sha256: "b".repeat(64),
      source: "test",
    });
    app.store.upsertMedia({
      id: "img_gp_priv01",
      filename: "img_gp_priv01.png",
      mime: "image/png",
      sizeBytes: privImgBuf.length,
      width: 1,
      height: 1,
      sha256: "c".repeat(64),
      source: "test",
    });

    // Create 1 guest-public entry and 1 private entry
    const pubCreate = await reqJson(url, "/api/v1/prompts/admin/entries", {
      method: "POST",
      cookie: adminCookie,
      csrf: adminCsrf,
      body: {
        title: "【抖音同款】游客免费展示卡",
        category: "character",
        theme: "古风仙侠",
        style: "真人写实",
        body: "这是面向未登录游客免费公开的完整提示词内容，长度足够测试展示。",
        imageIds: ["img_gp_pub01"],
        published: true,
        guestPublic: true,
      },
    });
    assert.equal(pubCreate.status, 201);
    const pubId = pubCreate.data.data.id;
    assert.equal(pubCreate.data.data.guestPublic, true);

    const privCreate = await reqJson(url, "/api/v1/prompts/admin/entries", {
      method: "POST",
      cookie: adminCookie,
      csrf: adminCsrf,
      body: {
        title: "会员专属隐藏卡",
        category: "character",
        theme: "西方奇幻",
        body: "这是仅登录后才可见的会员专属提示词，未登录游客严禁读取。",
        imageIds: ["img_gp_priv01"],
        published: true,
        guestPublic: false,
      },
    });
    assert.equal(privCreate.status, 201);
    const privId = privCreate.data.data.id;
    assert.equal(privCreate.data.data.guestPublic, false);

    // 1. Unauthenticated guest sees ONLY guest-public entries with full prompt + accessible media
    const guestFacets = await reqJson(url, "/api/v1/prompts/facets");
    assert.equal(guestFacets.status, 200);
    assert.equal(guestFacets.data.data.guestPublicCount, 1);
    assert.ok(guestFacets.data.data.totalApprovedCount >= 2);

    const guestList = await reqJson(url, "/api/v1/prompts/entries");
    assert.equal(guestList.status, 200);
    assert.equal(guestList.data.data.total, 1);
    assert.equal(guestList.data.data.items[0].id, pubId);
    assert.ok(guestList.data.data.items[0].body.includes("面向未登录游客免费公开"));
    assert.equal(guestList.data.data.items[0].guestPublic, true);

    // Single entry detail: public -> 200 with full prompt; private -> 401
    const guestPubDetail = await reqJson(url, `/api/v1/prompts/entries/${pubId}`);
    assert.equal(guestPubDetail.status, 200);
    assert.ok(guestPubDetail.data.data.body.includes("面向未登录游客免费公开"));
    const guestPrivDetail = await reqJson(url, `/api/v1/prompts/entries/${privId}`);
    assert.equal(guestPrivDetail.status, 401);

    // Media isolation: public media -> 200; private media -> 401
    const guestPubMedia = await reqJson(url, "/api/media/img_gp_pub01");
    assert.equal(guestPubMedia.status, 200);
    const guestPrivMedia = await reqJson(url, "/api/media/img_gp_priv01");
    assert.equal(guestPrivMedia.status, 401);

    // 1b. Guest like on public card works without login (persists via HttpOnly jj_guest_id), while private/favorite stay 401 & cookie-rotation is capped
    const gLike1 = await reqJson(url, `/api/v1/prompts/entries/${pubId}/reactions/like`, {
      method: "PUT",
      body: { active: true },
    });
    assert.equal(gLike1.status, 200);
    assert.equal(gLike1.data.data.active, true);
    assert.equal(gLike1.data.data.likesCount, 1);
    assert.ok(gLike1.cookie.startsWith("jj_guest_id="), "Guest like must issue HttpOnly jj_guest_id cookie");

    const gListAfterLike = await reqJson(url, "/api/v1/prompts/entries", { cookie: gLike1.cookie });
    assert.equal(gListAfterLike.data.data.items[0].likedByMe, true);
    assert.equal(gListAfterLike.data.data.items[0].likesCount, 1);

    const gDetailAfterLike = await reqJson(url, `/api/v1/prompts/entries/${pubId}`, { cookie: gLike1.cookie });
    assert.equal(gDetailAfterLike.data.data.likedByMe, true);

    // Guest favorite & liking non-public entry must remain strictly 401
    const gFavDenied = await reqJson(url, `/api/v1/prompts/entries/${pubId}/reactions/favorite`, {
      method: "PUT",
      cookie: gLike1.cookie,
      body: { active: true },
    });
    assert.equal(gFavDenied.status, 401, "Favorites must remain login-only");
    const gPrivLikeDenied = await reqJson(url, `/api/v1/prompts/entries/${privId}/reactions/like`, {
      method: "PUT",
      cookie: gLike1.cookie,
      body: { active: true },
    });
    assert.equal(gPrivLikeDenied.status, 401, "Guest must NOT be able to like non-public entries");

    // Cross-origin forged guest like must be rejected with 403
    const gCrossOrigin = await reqJson(url, `/api/v1/prompts/entries/${pubId}/reactions/like`, {
      method: "PUT",
      headers: { Origin: "https://evil.attacker.test" },
      body: { active: true },
    });
    assert.equal(gCrossOrigin.status, 403);

    // Anti-spam: 2nd & 3rd anonymous cookies from same IP succeed (shared NAT), 4th distinct cookie is 429 capped
    const gLike2 = await reqJson(url, `/api/v1/prompts/entries/${pubId}/reactions/like`, {
      method: "PUT",
      body: { active: true },
    });
    assert.equal(gLike2.status, 200);
    assert.equal(gLike2.data.data.likesCount, 2);
    const gLike3 = await reqJson(url, `/api/v1/prompts/entries/${pubId}/reactions/like`, {
      method: "PUT",
      body: { active: true },
    });
    assert.equal(gLike3.status, 200);
    assert.equal(gLike3.data.data.likesCount, 3);
    const gLike4 = await reqJson(url, `/api/v1/prompts/entries/${pubId}/reactions/like`, {
      method: "PUT",
      body: { active: true },
    });
    assert.equal(gLike4.status, 429, "4th distinct anonymous cookie from same IP on same entry must be rate-capped");

    // Original guest can toggle unlike cleanly
    const gUnlike1 = await reqJson(url, `/api/v1/prompts/entries/${pubId}/reactions/like`, {
      method: "PUT",
      cookie: gLike1.cookie,
      body: { active: false },
    });
    assert.equal(gUnlike1.status, 200);
    assert.equal(gUnlike1.data.data.active, false);
    assert.equal(gUnlike1.data.data.likesCount, 2);

    // 2. Non-admin member is 403-blocked from guest-public admin endpoints
    await reqJson(url, "/api/v1/account/email-otp/request", { method: "POST", body: { email: "mem@example.cn" } });
    const memLogin = await reqJson(url, "/api/v1/account/email-otp/verify", {
      method: "POST",
      body: { email: "mem@example.cn", code: sentMails.at(-1).code },
    });
    assert.equal(memLogin.status, 200);
    for (const [method, ep, body] of [
      ["GET", "/api/v1/prompts/admin/entries/guest-public?scope=all", undefined],
      ["POST", "/api/v1/prompts/admin/entries/guest-public/batch", { entryIds: [privId], guestPublic: true }],
      ["POST", "/api/v1/prompts/admin/entries/guest-public/recent", { count: 2, guestPublic: true }],
    ]) {
      const r = await reqJson(url, ep, { method, cookie: memLogin.cookie, csrf: memLogin.data.data.csrf, body });
      assert.equal(r.status, 403, `Member must be 403 on ${method} ${ep}`);
    }

    // 3. Admin batch toggle opens private entry -> guest can now read both entry & media
    const batchOn = await reqJson(url, "/api/v1/prompts/admin/entries/guest-public/batch", {
      method: "POST",
      cookie: adminCookie,
      csrf: adminCsrf,
      body: { entryIds: [privId], guestPublic: true },
    });
    assert.equal(batchOn.status, 200);
    assert.equal(batchOn.data.data.guestPublicCount, 2);
    assert.equal((await reqJson(url, "/api/media/img_gp_priv01")).status, 200);

    // 4. Admin single PATCH revokes private entry -> guest immediately gets 401 again
    const singleOff = await reqJson(url, `/api/v1/prompts/admin/entries/${privId}`, {
      method: "PATCH",
      cookie: adminCookie,
      csrf: adminCsrf,
      body: { guestPublic: false },
    });
    assert.equal(singleOff.status, 200);
    assert.equal(singleOff.data.data.guestPublic, false);
    assert.equal((await reqJson(url, "/api/media/img_gp_priv01")).status, 401);

    // 5. Admin recent-N endpoint opens top 3 newest entries
    const recentOn = await reqJson(url, "/api/v1/prompts/admin/entries/guest-public/recent", {
      method: "POST",
      cookie: adminCookie,
      csrf: adminCsrf,
      body: { count: 3, guestPublic: true },
    });
    assert.equal(recentOn.status, 200);
    assert.ok(recentOn.data.data.guestPublicCount >= 3);

    // 6. Admin list endpoint filters by scope=public / private
    const gpAdminList = await reqJson(url, "/api/v1/prompts/admin/entries/guest-public?scope=public", {
      cookie: adminCookie,
    });
    assert.equal(gpAdminList.status, 200);
    assert.ok(gpAdminList.data.data.items.length >= 3);
    assert.ok(gpAdminList.data.data.items.every((x) => x.guestPublic === true));

    // 7. New online character entries default to guestPublic=true when omitted, and category batch opens all characters
    const autoChar = await reqJson(url, "/api/v1/prompts/admin/entries", {
      method: "POST",
      cookie: adminCookie,
      csrf: adminCsrf,
      body: { title: "默认公开角色测试", category: "character", body: "高清角色三视图设定提示词测试" },
    });
    assert.equal(autoChar.status, 201);
    assert.equal(autoChar.data.data.guestPublic, true, "Online character entries should default to guestPublic=true");

    const catOpen = await reqJson(url, "/api/v1/prompts/admin/entries/guest-public/category", {
      method: "POST",
      cookie: adminCookie,
      csrf: adminCsrf,
      body: { category: "character", guestPublic: true },
    });
    assert.equal(catOpen.status, 200);
    assert.equal(catOpen.data.data.category, "character");
    assert.equal(catOpen.data.data.guestPublic, true);
  } finally {
    await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
test("jingji CLI: loopback/auth guards, runtime.json discovery, compose, show layout switch, generate+download+publish & curation", async () => {
  const { runCli } = await import("../server/cli-core.mjs");
  const { writeRuntimeInfo, removeRuntimeInfo } = await import("../server/runtime-file.mjs");

  const runCap = async (argv) => {
    let out = "";
    let err = "";
    const code = await runCli(argv, {
      stdout: { write: (s) => { out += String(s); } },
      stderr: { write: (s) => { err += String(s); } },
    });
    let json = null;
    try {
      json = JSON.parse(out.trim());
    } catch {}
    return { code, out, err, json };
  };

  // 1. Strict loopback-only rejection
  const badUrl = await runCap(["status", "--url", "https://example.com", "--json"]);
  assert.equal(badUrl.code, 2);
  assert.equal(badUrl.json?.code, "LOOPBACK_ONLY");

  // 2. Layouts command works completely offline
  const layoutsRes = await runCap(["layouts", "--json"]);
  assert.equal(layoutsRes.code, 0);
  assert.ok(layoutsRes.json?.data?.total >= 16, "Must list 12 character + 5 monster layouts");

  // 3. Online server rejected by CLI (anti-scraping boundary)
  const onlineDir = makeTempDir("jingji-cli-online-");
  const onlineApp = await createApp({ mode: "online", port: 0, dataDir: onlineDir, skipDotEnv: true });
  try {
    const { url: onlineUrl } = await onlineApp.start();
    const onlineBlocked = await runCap(["search", "--url", onlineUrl, "--json"]);
    assert.equal(onlineBlocked.code, 2);
    assert.equal(onlineBlocked.json?.code, "MODE_NOT_ALLOWED");
  } finally {
    await onlineApp.close();
    fs.rmSync(onlineDir, { recursive: true, force: true });
  }

  // 4. Desktop mode unauthenticated -> CLI enforces AUTH_REQUIRED (never bypasses login)
  const deskDir = makeTempDir("jingji-cli-desk-");
  const deskApp = await createApp({
    mode: "desktop",
    port: 0,
    dataDir: deskDir,
    skipDotEnv: true,
    authServerUrl: "http://127.0.0.1:1",
  });
  try {
    const { url: deskUrl } = await deskApp.start();
    const deskStatus = await runCap(["status", "--url", deskUrl, "--json"]);
    assert.equal(deskStatus.code, 0);
    assert.equal(deskStatus.json?.data?.authenticated, false);
    assert.equal(deskStatus.json?.data?.ai, null);

    const deskSearch = await runCap(["search", "--url", deskUrl, "--json"]);
    assert.equal(deskSearch.code, 2);
    assert.equal(deskSearch.json?.code, "AUTH_REQUIRED");
  } finally {
    await deskApp.close();
    fs.rmSync(deskDir, { recursive: true, force: true });
  }

  // 5. Full local private library workflow + runtime.json auto-discovery
  const localDir = makeTempDir("jingji-cli-local-");
  const tmpWork = makeTempDir("jingji-cli-work-");
  const prevRtEnv = process.env.JINGJI_RUNTIME_FILE;
  process.env.JINGJI_RUNTIME_FILE = path.join(tmpWork, "runtime.json");

  const localApp = await createApp({
    mode: "local",
    port: 0,
    dataDir: localDir,
    skipDotEnv: true,
    fetchImpl: async (u, init = {}) => {
      const target = String(u);
      if (target.endsWith("/images/generations")) {
        return new Response(JSON.stringify({ id: "yir_cli_job_01", status: "queued" }), {
          status: 202,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (target.endsWith("/jobs/yir_cli_job_01")) {
        return new Response(
          JSON.stringify({
            id: "yir_cli_job_01",
            status: "succeeded",
            result: { files: [{ url: "https://gateway.yir.ai/v1/files/cli_f1/content" }] },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (target === "https://gateway.yir.ai/v1/files/cli_f1/content") {
        return new Response(TINY_PNG, { status: 200, headers: { "Content-Type": "image/png" } });
      }
      if (target.endsWith("/balance")) {
        return new Response(
          JSON.stringify({ object: "balance", available_amount: "9.88", currency: "USD" }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (target.endsWith("/chat/completions")) {
        const reqBody = JSON.parse(String(init?.body || "{}"));
        const sysTxt = String(reqBody?.messages?.[0]?.content || "");
        if (sysTxt.includes("五步大师风格配方蒸馏")) {
          return new Response(
            JSON.stringify({
              choices: [
                {
                  message: {
                    content: JSON.stringify({
                      labelZh: "青瓷剑韵 · 暗墨典藏",
                      labelEn: "Celadon Ink Collector",
                      badgeZh: "青瓷剑韵",
                      badgeEn: "Celadon",
                      contrastFormula: "天青冰裂瓷釉 × 熔金裂隙 × 暗墨轮廓光",
                      theme: "古风仙侠",
                      style: "半写实国漫",
                      layoutId: "character-collector-bible",
                      backdropId: "dark-ink",
                      backdropPrompt: "暗墨水墨烟岚低明度背景。",
                      flavorIds: ["top-cg-render", "fine-skin-sss"],
                      customFlavors: ["天青冰裂瓷釉质感", "熔金裂隙镶边", "暗墨电影轮廓光", "哑光真丝垂褶", "四档PBR反光"],
                      paletteSwatches: ["#D9E4E3", "#56656A", "#171A1D", "#D4AF37", "#9CC5C0"],
                      palettePrompt: "主辅色盘「青瓷墨金」：60% 天青瓷白，25% 暗墨深底，10% 熔金裂隙，5% 浅玉点睛。",
                      suitability: { level: "high", reason: "风格完整可迁移" },
                    }),
                  },
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify([
                    { slotKey: "hair", shortLabel: "墨黑长发玉簪", description: "墨黑长发高束配天青冰裂玉簪", theme: "古风仙侠", gender: "女", ageBands: ["青年"], style: "半写实国漫" },
                    { slotKey: "clothing", shortLabel: "天青云锦劲装", description: "天青云锦窄袖劲装配熔金暗纹腰封与软靴", theme: "古风仙侠", gender: "女", ageBands: ["青年"], style: "半写实国漫" },
                  ]),
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      throw new Error(`Unexpected fetch: ${target}`);
    },
  });

  try {
    const { url: localUrl, port: localPort } = await localApp.start();
    localApp.ai.saveAdminAiConfig({
      chatModelId: "openai/gpt-5.4",
      apiKey: "sk-cli-llm-test-123456",
      yirApiKey: "yir_sk_cli_test_123456",
    });
    writeRuntimeInfo({ url: localUrl, host: "127.0.0.1", port: localPort, mode: "local", dataDir: localDir });

    // Auto-discovery via runtime.json (no --url passed!) + zero secret leakage
    const statusRes = await runCap(["status", "--json"]);
    assert.equal(statusRes.code, 0);
    assert.equal(statusRes.json?.data?.discoverySource, "runtime.json");
    assert.equal(statusRes.json?.data?.authenticated, true);
    assert.equal(statusRes.json?.data?.ai?.yirConfigured, true);
    assert.equal(statusRes.json?.data?.ai?.chatModel, "openai/gpt-5.4");
    assert.ok(!JSON.stringify(statusRes.json).includes("yir_sk_cli_test_123456"), "CLI status must never leak raw API keys");

    // Recipes list & offline free compose
    const recList = await runCap(["recipes", "list", "--subject", "character", "--json"]);
    assert.equal(recList.code, 0);
    assert.ok(recList.json?.data?.total >= 1);

    const comp = await runCap([
      "compose",
      "--subject",
      "character",
      "--layout",
      "character-collector-bible",
      "--theme",
      "古风仙侠",
      "--gender",
      "女",
      "--goal",
      "霜雪剑修女主",
      "--count",
      "2",
      "--json",
    ]);
    assert.equal(comp.code, 0);
    assert.equal(comp.json?.data?.engine, "offline_mixer");
    assert.equal(comp.json?.data?.candidates?.length, 2);
    assert.ok(comp.json.data.candidates[0].prompt.includes("2:3"));

    // Entry add using --prompt-file + --image, then search + show with --layout switch & --download-image
    const promptPath = path.join(tmpWork, "p.txt");
    const imgPath = path.join(tmpWork, "ref.png");
    const dlPath = path.join(tmpWork, "downloaded.png");
    fs.writeFileSync(
      promptPath,
      "制作一张竖版 2:3 电影级游戏角色典藏全案设定集（AAA Collector Character Design Sheet）。\n\n古风仙侠青年女性角色，半写实国漫，发型：银白高马尾配青玉发簪；服装：天青交领宽袖长袍配玄黑护腕；配饰：腰挂冰裂青瓷长剑。",
      "utf8"
    );
    fs.writeFileSync(imgPath, TINY_PNG);

    const addRes = await runCap([
      "entry",
      "add",
      "--title",
      "CLI自动入库青瓷女剑修",
      "--category",
      "character",
      "--theme",
      "古风仙侠",
      "--gender",
      "女",
      "--style",
      "半写实国漫",
      "--prompt-file",
      promptPath,
      "--image",
      imgPath,
      "--json",
    ]);
    assert.equal(addRes.code, 0);
    const addedId = addRes.json?.data?.id;
    assert.ok(addedId);
    assert.equal(addRes.json.data.imageIds.length, 1);

    const searchRes = await runCap(["search", "CLI自动入库青瓷", "--json"]);
    assert.equal(searchRes.code, 0);
    assert.equal(searchRes.json?.data?.items?.[0]?.id, addedId);

    const showRes = await runCap([
      "show",
      addedId,
      "--layout",
      "character-seven",
      "--download-image",
      dlPath,
      "--json",
    ]);
    assert.equal(showRes.code, 0);
    assert.equal(showRes.json?.data?.layoutSwitched, true);
    assert.ok(showRes.json.data.prompt.startsWith("制作一张横向 16:9 角色七视图"));
    assert.equal(fs.existsSync(dlPath), true);

    // Parts extract (pure AI --save) & recipe distill (pure AI --save)
    const partsEx = await runCap([
      "parts",
      "extract",
      "--subject",
      "character",
      "--prompt-file",
      promptPath,
      "--save",
      "--source-entry",
      addedId,
      "--json",
    ]);
    assert.equal(partsEx.code, 0);
    assert.equal(partsEx.json?.data?.engine, "llm");
    assert.ok(partsEx.json?.data?.extractedCount >= 1);

    const recDis = await runCap([
      "recipe",
      "distill",
      "--subject",
      "character",
      "--prompt-file",
      promptPath,
      "--save",
      "--json",
    ]);
    assert.equal(recDis.code, 0);
    assert.equal(recDis.json?.data?.engine, "llm");
    assert.equal(recDis.json?.data?.savedRecipe?.status, "pending");

    // Generate image (dev preview mode without API key) + --out + --publish
    const genOutPath = path.join(tmpWork, "gen-out.png");
    const genRes = await runCap([
      "generate",
      "--prompt-file",
      promptPath,
      "--title",
      "CLI生图直发卡",
      "--aspect",
      "16:9",
      "--res",
      "1K",
      "--out",
      genOutPath,
      "--publish",
      "--json",
    ]);
    assert.equal(genRes.code, 0, `generate failed: ${genRes.out} ${genRes.err}`);
    assert.equal(genRes.json?.data?.jobs?.[0]?.status, "succeeded");
    assert.equal(fs.existsSync(genOutPath), true);
    assert.ok(genRes.json.data.jobs[0].publishedEntryId);

    // Entry delete requires --yes
    const delNoYes = await runCap(["entry", "delete", addedId, "--json"]);
    assert.equal(delNoYes.code, 2);
    assert.equal(delNoYes.json?.code, "CONFIRM_REQUIRED");

    const delOk = await runCap(["entry", "delete", addedId, "--yes", "--json"]);
    assert.equal(delOk.code, 0);
    assert.equal(delOk.json?.data?.deleted, true);
  } finally {
    removeRuntimeInfo();
    if (prevRtEnv === undefined) delete process.env.JINGJI_RUNTIME_FILE;
    else process.env.JINGJI_RUNTIME_FILE = prevRtEnv;
    await localApp.close();
    fs.rmSync(localDir, { recursive: true, force: true });
    fs.rmSync(tmpWork, { recursive: true, force: true });
  }
});

test("pack-merge: losslessly merges optional official catalog data pack while preserving private entries & API keys", async () => {
  const { mergeDataPack } = await import("../server/pack-merge.mjs");
  const packDataDir = makeTempDir("jingji-pack-src-");
  const userDataDir = makeTempDir("jingji-pack-user-");

  try {
    // 1. Seed a simulated optional official catalog data pack (1 entry + 1 recipe + 1 media)
    const packApp = await createApp({ mode: "local", port: 0, dataDir: packDataDir, skipDotEnv: true });
    try {
      const mDir = path.join(packDataDir, "media");
      const tDir = path.join(mDir, "thumbs");
      fs.mkdirSync(tDir, { recursive: true });
      fs.writeFileSync(path.join(mDir, "img_pack0001.png"), TINY_PNG);
      fs.writeFileSync(path.join(tDir, "img_pack0001.png"), TINY_PNG);
      packApp.store.upsertMedia({
        id: "img_pack0001",
        filename: "img_pack0001.png",
        mime: "image/png",
        sizeBytes: TINY_PNG.length,
        width: 1,
        height: 1,
        thumbFilename: "thumbs/img_pack0001.png",
        thumbMime: "image/png",
        thumbSizeBytes: TINY_PNG.length,
        sha256: "d".repeat(64),
        source: "pack",
      });
      packApp.store.createEntry({
        title: "官方可选包角色设定",
        category: "character",
        body: "官方可选设定库数据包内的角色设定提示词。",
        imageIds: ["img_pack0001"],
        published: true,
      });
      packApp.store.createRecipe({
        slug: "pack-recipe-01",
        subjectType: "character",
        labelZh: "数据包专属配方",
        status: "published",
        previewImageId: "img_pack0001",
      });
    } finally {
      await packApp.close();
    }

    // 2. Seed a user's existing private desktop DB (1 private entry + saved API key)
    const userApp = await createApp({ mode: "local", port: 0, dataDir: userDataDir, skipDotEnv: true });
    try {
      userApp.store.createEntry({
        title: "用户自己的商业私有角色",
        category: "character",
        body: "用户本机新建的私有商业设定，合并绝不能覆盖。",
        published: true,
      });
      userApp.ai.saveAdminAiConfig({ yirApiKey: "yir_sk_user_keep_999" });
    } finally {
      await userApp.close();
    }

    // 3. Run lossless merge twice (verify idempotency + zero loss)
    const res1 = mergeDataPack({ packDataDir, targetDataDir: userDataDir });
    assert.equal(res1.mode, "merged");
    assert.ok(res1.entriesAdded >= 1);
    assert.equal(res1.recipesAdded, 1);
    assert.equal(res1.mediaFilesCopied, 2);
    assert.equal(fs.existsSync(path.join(userDataDir, "media", "img_pack0001.png")), true);
    assert.equal(fs.existsSync(path.join(userDataDir, "media", "thumbs", "img_pack0001.png")), true);

    const res2 = mergeDataPack({ packDataDir, targetDataDir: userDataDir });
    assert.equal(res2.entriesAdded, 0, "Second merge must be idempotent");
    assert.equal(res2.mediaFilesCopied, 0);

    // 4. Re-open user DB and verify both private entry + pack entry + preserved API key coexist
    const verifyApp = await createApp({ mode: "local", port: 0, dataDir: userDataDir, skipDotEnv: true });
    try {
      const priv = verifyApp.store.listEntries({ q: "商业私有角色" }, "local");
      const official = verifyApp.store.listEntries({ q: "官方可选包角色设定" }, "local");
      assert.equal(priv.total, 1, "User private entry must be preserved");
      assert.equal(official.total, 1, "Pack official entry must be merged");
      const cfg = verifyApp.ai.getAdminAiConfig();
      assert.equal(cfg.yirApiKeyConfigured, true, "User saved Yir API key must be preserved");
    } finally {
      await verifyApp.close();
    }
  } finally {
    fs.rmSync(packDataDir, { recursive: true, force: true });
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }
});

test("4-subject support: scene S01-S04 & prop P01-P04 layout switching, parts extract/batch, and master recipes", async () => {
  const sl = await import(pathToFileURL(path.join(ROOT, "public", "studio-logic.js")).href);

  // 1. Scene S01 -> S02 -> S03 -> S04 switching without stacking headers
  const baseScene = "云海悬崖白玉石阶通向青瓦飞檐剑宗主殿，清晨暖金丁达尔光束刺破层云，青石板与包浆原木质感细腻。";
  const s01 = sl.applySceneLayout(baseScene, "scene-hero-wide");
  assert.equal(sl.detectSceneLayout(s01)?.order, "S01");
  const s02 = sl.applySceneLayout(s01, "scene-four-angles");
  assert.equal(sl.detectSceneLayout(s02)?.order, "S02");
  assert.ok(!s02.includes("单一连续广角构图"), "Switching S01->S02 must strip S01 prefix cleanly");
  assert.ok(s02.includes("云海悬崖白玉石阶"), "Scene body must remain intact across layout switches");
  const s03 = sl.applySceneLayout(s02, "scene-lighting-moods");
  assert.equal(sl.detectSceneLayout(s03)?.order, "S03");
  const s04 = sl.applySceneLayout(s03, "scene-breakdown");
  assert.equal(sl.detectSceneLayout(s04)?.order, "S04");
  const dScene = sl.resolveDetailLayoutState({ prompt: s02, category: "scene" });
  assert.equal(dScene.supportsMultiview, true);
  assert.equal(dScene.subjectType, "scene");
  assert.equal(dScene.originalLayoutId, "scene-four-angles");

  // 2. Prop P01 -> P02 -> P03 -> P04 switching without stacking headers
  const baseProp = "天青冰裂釉青瓷剑鞘配金缮熔金裂脉与百炼寒纹精钢长剑，出鞘与入鞘双态展示，哑光乌银云纹护手。";
  const p01 = sl.applyPropLayout(baseProp, "prop-hero-closeup");
  assert.equal(sl.detectPropLayout(p01)?.order, "P01");
  const p02 = sl.applyPropLayout(p01, "prop-three");
  assert.equal(sl.detectPropLayout(p02)?.order, "P02");
  assert.ok(!p02.includes("Hero Prop Key Art"), "Switching P01->P02 must strip P01 prefix cleanly");
  assert.ok(p02.includes("天青冰裂釉青瓷剑鞘"), "Prop body must remain intact");
  const p04 = sl.applyPropLayout(p02, "prop-breakdown");
  assert.equal(sl.detectPropLayout(p04)?.order, "P04");
  const dProp = sl.resolveDetailLayoutState({ prompt: p04, category: "prop" });
  assert.equal(dProp.supportsMultiview, true);
  assert.equal(dProp.subjectType, "prop");
  assert.equal(dProp.originalLayoutId, "prop-breakdown");

  // 3. Backend API: Scene & Prop pure-AI parts extraction/batch/public + Master Recipes CRUD & subjectCounts
  const dataDir = makeTempDir("jingji-v2-4subj-");
  const mock4SubjFetch = async (targetUrl, init = {}) => {
    if (String(targetUrl).endsWith("/chat/completions")) {
      const reqBody = JSON.parse(String(init?.body || "{}"));
      const sysTxt = String(reqBody?.messages?.[0]?.content || "");
      const isScene = sysTxt.includes("无人环境场景") || sysTxt.includes("architecture");
      if (sysTxt.includes("五步大师风格配方蒸馏")) {
        const rec = isScene
          ? {
              labelZh: "云海飞檐 · 仙宗晨雾",
              labelEn: "Cloud Pavilion Dawn",
              badgeZh: "云海仙宗",
              badgeEn: "Cloud Dawn",
              contrastFormula: "冷青云海孤峰 × 暖金破云晨光 × 青瓦白玉飞檐",
              theme: "古风仙侠",
              style: "半写实国漫",
              layoutId: "scene-hero-wide",
              backdropId: "",
              backdropPrompt: "高海拔晨雾空气透视与丁达尔破云暖光。",
              flavorIds: [],
              customFlavors: ["翻涌云海空气透视", "破云丁达尔晨光", "东方仙宗白玉飞檐", "高精度3D国漫场景", "完全无人宏大纵深"],
              paletteSwatches: ["#CBDCE5", "#5B7888", "#223440", "#E3C17A", "#364C3F"],
              palettePrompt: "主辅色盘「云海晨金」：60% 冷青云雾山岩，25% 青瓦白玉殿宇，10% 深松墨绿，5% 破云暖金光束。",
              suitability: { level: "high", reason: "场景大气光影与色盘完整" },
            }
          : {
              labelZh: "青瓷金缮 · 古器微光",
              labelEn: "Celadon Kintsugi Relic",
              badgeZh: "青瓷金缮",
              badgeEn: "Relic",
              contrastFormula: "天青冰裂釉面 × 熔金裂脉镶口 × 寒铁折叠锻纹",
              theme: "古风仙侠",
              style: "半写实国漫",
              layoutId: "prop-hero-closeup",
              backdropId: "light-studio",
              backdropPrompt: "纯净浅灰棚拍柔光，突出釉面与精钢三阶反光。",
              flavorIds: [],
              customFlavors: ["汝窑天青冰裂釉面", "金缮细窄熔金裂脉", "百炼寒铁折叠锻纹", "温润羊脂白玉嵌件", "三阶PBR光学反光"],
              paletteSwatches: ["#CFE0DF", "#64767B", "#22292E", "#D6AF49", "#98BEB9"],
              palettePrompt: "主辅色盘「青瓷寒铁」：60% 天青瓷白与冷铁银灰，25% 哑光乌木暗底，10% 熔金裂脉，5% 浅玉柔光。",
              suitability: { level: "high", reason: "器物材质碰撞与色盘清晰" },
            };
        return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(rec) } }] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      const parts = isScene
        ? [
            { slotKey: "architecture", shortLabel: "悬崖飞檐仙宗大殿", description: "悬崖孤峰之上的青瓦白玉飞檐大殿与石阶回廊", theme: "古风仙侠", sceneType: "建筑殿堂", sceneTime: "清晨微光", style: "半写实国漫" },
            { slotKey: "lighting", shortLabel: "破云暖金丁达尔光", description: "清晨云海翻涌间的暖金色斜射丁达尔体积光", theme: "古风仙侠", sceneType: "建筑殿堂", sceneTime: "清晨微光", style: "半写实国漫" },
          ]
        : [
            { slotKey: "form", shortLabel: "修长青瓷长剑轮廓", description: "修长清雅的东方古剑比例，剑鞘与剑身结构利落", theme: "古风仙侠", propType: "冷兵法器", propMaterial: "玉石青瓷", style: "半写实国漫" },
            { slotKey: "craft", shortLabel: "金缮裂脉云纹浮雕", description: "汝窑开片金缮细脉配护手镂空卷云浮雕", theme: "古风仙侠", propType: "冷兵法器", propMaterial: "玉石青瓷", style: "半写实国漫" },
          ];
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(parts) } }] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    throw new Error(`Unexpected fetch in 4subj test: ${targetUrl}`);
  };
  const app = await createApp({ mode: "local", port: 0, dataDir, skipDotEnv: true, fetchImpl: mock4SubjFetch });
  try {
    const { url } = await app.start();
    app.ai.saveAdminAiConfig({ chatModelId: "openai/gpt-5.4", apiKey: "sk-4subj-llm-test" });

    const exScene = await reqJson(url, "/api/v1/prompts/admin/parts/extract", {
      method: "POST",
      body: { subjectType: "scene", promptText: baseScene },
    });
    assert.equal(exScene.status, 200);
    assert.equal(exScene.data.data.engine, "llm");
    assert.ok(exScene.data.data.items.length >= 1);
    assert.ok(exScene.data.data.items.every((it) => it.subjectType === "scene"));

    const savedSceneParts = await reqJson(url, "/api/v1/prompts/admin/parts/batch", {
      method: "POST",
      body: { items: exScene.data.data.items, sourceType: "catalog_entry", sourceRef: "seed_scene_rainroof" },
    });
    assert.equal(savedSceneParts.status, 200);
    assert.ok(savedSceneParts.data.data.insertedCount >= 1);

    const exProp = await reqJson(url, "/api/v1/prompts/admin/parts/extract", {
      method: "POST",
      body: { subjectType: "prop", promptText: baseProp },
    });
    assert.equal(exProp.status, 200);
    assert.equal(exProp.data.data.engine, "llm");
    assert.ok(exProp.data.data.items.length >= 1);
    assert.ok(exProp.data.data.items.every((it) => it.subjectType === "prop"));

    const savedPropParts = await reqJson(url, "/api/v1/prompts/admin/parts/batch", {
      method: "POST",
      body: { items: exProp.data.data.items, sourceType: "catalog_entry", sourceRef: "seed_prop_sword" },
    });
    assert.equal(savedPropParts.status, 200);
    assert.ok(savedPropParts.data.data.insertedCount >= 1);

    const pubParts = await reqJson(url, "/api/v1/prompts/parts");
    assert.equal(pubParts.status, 200);
    const scList = Object.values(pubParts.data.data.scene || {}).flat();
    const prList = Object.values(pubParts.data.data.prop || {}).flat();
    assert.ok(scList.length >= 1, "GET /api/v1/prompts/parts must return scene parts");
    assert.ok(prList.length >= 1, "GET /api/v1/prompts/parts must return prop parts");
    assert.equal(scList[0].sourceEntryId, "seed_scene_rainroof");
    assert.equal(prList[0].sourceEntryId, "seed_prop_sword");

    const distScene = await reqJson(url, "/api/v1/prompts/admin/recipes/distill", {
      method: "POST",
      body: { subjectType: "scene", promptText: baseScene },
    });
    assert.equal(distScene.status, 200);
    assert.equal(distScene.data.data.engine, "llm");
    assert.equal(distScene.data.data.recipe.subjectType, "scene");
    assert.equal(distScene.data.data.recipe.layoutId, "scene-hero-wide");

    const distProp = await reqJson(url, "/api/v1/prompts/admin/recipes/distill", {
      method: "POST",
      body: { subjectType: "prop", promptText: baseProp },
    });
    assert.equal(distProp.status, 200);
    assert.equal(distProp.data.data.engine, "llm");
    assert.equal(distProp.data.data.recipe.subjectType, "prop");
    assert.equal(distProp.data.data.recipe.layoutId, "prop-hero-closeup");

    const crScene = await reqJson(url, "/api/v1/prompts/admin/recipes", {
      method: "POST",
      body: {
        slug: "test-scene-rcp",
        subjectType: "scene",
        labelZh: "测试云海场景配方",
        layoutId: "scene-four-angles",
        previewImageId: "asset:multiview-scene-four-angles.webp",
        status: "published",
      },
    });
    assert.equal(crScene.status, 201);
    assert.equal(crScene.data.data.subjectType, "scene");

    const crProp = await reqJson(url, "/api/v1/prompts/admin/recipes", {
      method: "POST",
      body: {
        slug: "test-prop-rcp",
        subjectType: "prop",
        labelZh: "测试青瓷道具配方",
        layoutId: "prop-dual-state",
        previewImageId: "asset:multiview-prop-dual.webp",
        status: "published",
      },
    });
    assert.equal(crProp.status, 201);
    assert.equal(crProp.data.data.subjectType, "prop");

    const listAll = await reqJson(url, "/api/v1/prompts/admin/recipes");
    assert.equal(listAll.data.data.subjectCounts.scene, 1);
    assert.equal(listAll.data.data.subjectCounts.prop, 1);

    const listScene = await reqJson(url, "/api/v1/prompts/admin/recipes?subjectType=scene");
    assert.equal(listScene.data.data.items.length, 1);
    assert.equal(listScene.data.data.items[0].slug, "test-scene-rcp");

    const pubRecipes = await reqJson(url, "/api/v1/prompts/recipes");
    assert.ok(pubRecipes.data.data.items.some((r) => r.subjectType === "scene"));
    assert.ok(pubRecipes.data.data.items.some((r) => r.subjectType === "prop"));
  } finally {
    await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
test("online mode: traffic & click-through analytics (sources, UV dedup, bot filter, CTR/copy rate, admin 403 gate)", async () => {
  const { classifyTrafficSource } = await import("../server/analytics.mjs");
  assert.equal(classifyTrafficSource({ fromParam: "xhs" }).label, "小红书");
  assert.equal(classifyTrafficSource({ fromParam: "dy_post01" }).label, "抖音 · dy_post01");
  assert.equal(classifyTrafficSource({ referrer: "https://www.xiaohongshu.com/explore/abc" }).label, "小红书");
  assert.equal(classifyTrafficSource({ userAgent: "Mozilla/5.0 MicroMessenger/8.0" }).label, "微信");
  assert.equal(classifyTrafficSource({ referrer: "https://prompt.example.cn/#catalog", siteHost: "prompt.example.cn" }).key, "direct");

  const dataDir = makeTempDir("jingji-v2-analytics-");
  const sentMails = [];
  const app = await createApp({
    mode: "online",
    port: 0,
    dataDir,
    skipDotEnv: true,
    adminEmails: "boss@example.cn",
    siteUrl: "https://prompt.example.cn",
    mailTransport: async (m) => sentMails.push(m),
  });
  try {
    const { url } = await app.start();
    const firstEntry = app.store.listEntries({ limit: 5 }, "", { includeDrafts: false }).items[0];
    app.store.batchSetGuestPublic([firstEntry.id], true);

    // 1. Visitor A from Xiaohongshu (?from=xhs): page_view -> entry_detail -> prompt_copy -> login_open -> guest_like
    const ev1 = await reqJson(url, "/api/v1/analytics/event", {
      method: "POST",
      headers: { "X-Forwarded-For": "10.0.0.11", "User-Agent": "Mozilla/5.0 Chrome/130.0" },
      body: { event: "page_view", from: "xhs" },
    });
    assert.equal(ev1.status, 200);
    assert.equal(ev1.data.data.recorded, true);
    await reqJson(url, "/api/v1/analytics/event", {
      method: "POST",
      headers: { "X-Forwarded-For": "10.0.0.11", "User-Agent": "Mozilla/5.0 Chrome/130.0" },
      body: { event: "entry_detail", entryId: firstEntry.id, from: "xhs" },
    });
    await reqJson(url, "/api/v1/analytics/event", {
      method: "POST",
      headers: { "X-Forwarded-For": "10.0.0.11", "User-Agent": "Mozilla/5.0 Chrome/130.0" },
      body: { event: "prompt_copy", entryId: firstEntry.id, from: "xhs" },
    });
    await reqJson(url, "/api/v1/analytics/event", {
      method: "POST",
      headers: { "X-Forwarded-For": "10.0.0.11", "User-Agent": "Mozilla/5.0 Chrome/130.0" },
      body: { event: "login_open", from: "xhs" },
    });
    const gLike = await reqJson(url, `/api/v1/prompts/entries/${firstEntry.id}/reactions/like`, {
      method: "PUT",
      headers: { "X-Forwarded-For": "10.0.0.11", "User-Agent": "Mozilla/5.0 Chrome/130.0" },
      body: { active: true },
    });
    assert.equal(gLike.status, 200);

    // 2. Visitor B from Douyin Referer: page_view only
    await reqJson(url, "/api/v1/analytics/event", {
      method: "POST",
      headers: { "X-Forwarded-For": "10.0.0.22", "User-Agent": "Mozilla/5.0 Safari/605.1" },
      body: { event: "page_view", referrer: "https://www.douyin.com/video/123" },
    });

    // 3. Search crawler must be ignored cleanly
    const botEv = await reqJson(url, "/api/v1/analytics/event", {
      method: "POST",
      headers: { "X-Forwarded-For": "10.0.0.99", "User-Agent": "Mozilla/5.0 (compatible; Baiduspider/2.0)" },
      body: { event: "page_view" },
    });
    assert.equal(botEv.status, 200);
    assert.equal(botEv.data.data.recorded, false);

    // 4. Cross-origin & invalid event guards
    const badOrigin = await reqJson(url, "/api/v1/analytics/event", {
      method: "POST",
      headers: { Origin: "https://evil.test" },
      body: { event: "page_view" },
    });
    assert.equal(badOrigin.status, 403);
    const badEvent = await reqJson(url, "/api/v1/analytics/event", {
      method: "POST",
      body: { event: "fake_event" },
    });
    assert.equal(badEvent.status, 400);

    // 5. Guest gets 401 & regular member gets 403 on admin analytics endpoint
    assert.equal((await reqJson(url, "/api/v1/prompts/admin/analytics?days=7")).status, 401);
    await reqJson(url, "/api/v1/account/email-otp/request", { method: "POST", body: { email: "user@example.cn" } });
    const memLogin = await reqJson(url, "/api/v1/account/email-otp/verify", {
      method: "POST",
      body: { email: "user@example.cn", code: sentMails.at(-1).code },
    });
    assert.equal(memLogin.status, 200);
    assert.equal(
      (await reqJson(url, "/api/v1/prompts/admin/analytics?days=7", { cookie: memLogin.cookie })).status,
      403
    );

    // 6. Admin reads dashboard and verifies exact aggregation, CTR/copyRate, sources, topEntries & promo links
    await reqJson(url, "/api/v1/account/email-otp/request", { method: "POST", body: { email: "boss@example.cn" } });
    const adminLogin = await reqJson(url, "/api/v1/account/email-otp/verify", {
      method: "POST",
      body: { email: "boss@example.cn", code: sentMails.at(-1).code },
    });
    const dashRes = await reqJson(url, "/api/v1/prompts/admin/analytics?days=7", { cookie: adminLogin.cookie });
    assert.equal(dashRes.status, 200);
    const d = dashRes.data.data;
    assert.equal(d.days, 7);
    assert.equal(d.daily.length, 7);
    assert.equal(d.summary.pv, 2);
    assert.equal(d.summary.detailViews, 1);
    assert.equal(d.summary.promptCopies, 1);
    assert.equal(d.summary.guestLikes, 1);
    assert.equal(d.summary.loginOpens, 1);
    assert.equal(d.summary.loginSuccesses, 2);
    assert.equal(d.summary.clickRate, 50);
    assert.equal(d.summary.copyRate, 100);
    assert.ok(d.sources.some((s) => s.sourceLabel === "小红书" && s.visits === 1 && s.detailViews === 1 && s.promptCopies === 1));
    assert.ok(d.sources.some((s) => s.sourceLabel === "抖音" && s.visits === 1));
    assert.equal(d.topEntries[0].entryId, firstEntry.id);
    assert.equal(d.topEntries[0].detailViews, 1);
    assert.equal(d.topEntries[0].promptCopies, 1);
    assert.equal(d.topEntries[0].periodLikes, 1);
    assert.ok(d.trackingLinks.some((l) => l.url === "https://prompt.example.cn/?from=xhs"));
    assert.ok(d.trackingLinks.some((l) => l.url === "https://prompt.example.cn/?from=dy"));
  } finally {
    await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
test("master recipe preview gate: requires sample image before publishing, skips imageless in batch, demotes when last sample removed", async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "jingji-recipe-gate-api-"));
  let releasePreview = null;
  const mockFetch = async (targetUrl) => {
    if (String(targetUrl).includes("/images/generations")) {
      await new Promise((r) => {
        releasePreview = r;
      });
      return new Response(JSON.stringify({ data: [{ b64_json: TINY_PNG.toString("base64") }] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response("not found", { status: 404 });
  };
  const app = await createApp({ mode: "local", port: 0, dataDir, skipDotEnv: true, fetchImpl: mockFetch });
  try {
    const { url } = await app.start();
    await reqJson(url, "/api/v1/prompts/admin/ai-config", {
      method: "PUT",
      body: { yirApiKey: "yir-test-preview-status" },
    });

    // 1. Default status on create without preview must be pending (draft)
    const createdA = await reqJson(url, "/api/v1/prompts/admin/recipes", {
      method: "POST",
      body: { subjectType: "character", labelZh: "无图草稿A" },
    });
    assert.equal(createdA.status, 201);
    assert.equal(createdA.data.data.status, "pending");

    // 2. PATCH to published without preview is blocked with 400 PREVIEW_REQUIRED
    const blockedPatch = await reqJson(url, `/api/v1/prompts/admin/recipes/${createdA.data.data.id}`, {
      method: "PATCH",
      body: { status: "published" },
    });
    assert.equal(blockedPatch.status, 400);
    assert.equal(blockedPatch.data.code, "PREVIEW_REQUIRED");

    // 3. Batch publish when all selected lack previews returns 400 PREVIEW_REQUIRED
    const blockedBatch = await reqJson(url, "/api/v1/prompts/admin/recipes/batch-status", {
      method: "POST",
      body: { recipeIds: [createdA.data.data.id], status: "published" },
    });
    assert.equal(blockedBatch.status, 400);
    assert.equal(blockedBatch.data.code, "PREVIEW_REQUIRED");

    // 4. Create a second pending recipe with preview attached, then run mixed batch-status -> only sampled one publishes
    const createdB = await reqJson(url, "/api/v1/prompts/admin/recipes", {
      method: "POST",
      body: {
        subjectType: "prop",
        labelZh: "有图待上架B",
        previewImageId: "asset:multiview-prop-hero.webp",
        status: "pending",
      },
    });
    assert.equal(createdB.status, 201);
    assert.equal(createdB.data.data.status, "pending");

    const mixedBatch = await reqJson(url, "/api/v1/prompts/admin/recipes/batch-status", {
      method: "POST",
      body: { recipeIds: [createdA.data.data.id, createdB.data.data.id], status: "published" },
    });
    assert.equal(mixedBatch.status, 200);
    assert.equal(mixedBatch.data.data.updated, 1);
    assert.equal(mixedBatch.data.data.skippedNoPreview, 1);

    const pubList = await reqJson(url, "/api/v1/prompts/recipes");
    assert.equal(pubList.data.data.items.some((r) => r.id === createdB.data.data.id), true);
    assert.equal(pubList.data.data.items.some((r) => r.id === createdA.data.data.id), false);

    // 5. Removing the last preview image from a published recipe automatically demotes it back to pending
    const demotedB = await reqJson(url, `/api/v1/prompts/admin/recipes/${createdB.data.data.id}`, {
      method: "PATCH",
      body: { previewImageId: "", previewImageIds: [] },
    });
    assert.equal(demotedB.status, 200);
    assert.equal(demotedB.data.data.status, "pending");

    // 6. Queuing preview render exposes previewStatus='running' for UI polling, then attaches previewImageId & clears status
    const qPreview = await reqJson(url, `/api/v1/prompts/admin/recipes/${createdA.data.data.id}/preview`, {
      method: "POST",
      body: { modelKey: "gpt-2", resolution: "1K" },
    });
    assert.equal(qPreview.status, 202);
    const duringList = await reqJson(url, "/api/v1/prompts/admin/recipes?status=pending");
    const duringA = duringList.data.data.items.find((r) => r.id === createdA.data.data.id);
    assert.equal(duringA?.previewStatus, "running", "Enriched recipe must expose previewStatus=running so UI polls automatically");
    releasePreview?.();
    let afterA = null;
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 40));
      const check = await reqJson(url, "/api/v1/prompts/admin/recipes?status=pending");
      afterA = check.data.data.items.find((r) => r.id === createdA.data.data.id);
      if (afterA?.previewImageId && !afterA.previewStatus) break;
    }
    assert.ok(afterA?.previewImageId, "Completed preview render must attach previewImageId to recipe");
    assert.equal(afterA?.previewStatus, "", "Completed preview render must clear previewStatus");
  } finally {
    await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
test("studio-logic: multi-recipe blending budget caps, AI auto-match shortlist & matchedRecipeLabel parsing", async () => {
  const {
    blendMasterRecipes,
    buildAiDraftBlueprint,
    extractAgentDraftVariantItems,
    MAX_COMBO_CUSTOM_FLAVORS,
    MAX_COMBO_FLAVOR_IDS,
    MAX_COMBO_RECIPES,
    shortlistRecipesForAiDraft,
  } = await import("../public/studio-logic.js");

  const r1 = {
    id: "r1",
    subjectType: "character",
    labelZh: "墨韵仙侠 · 典藏 CG",
    contrastFormula: "水墨透纱 × 做旧古铜",
    theme: "古风仙侠",
    style: "半写实国漫",
    layoutId: "character-collector-bible",
    backdropId: "dark-ink",
    palettePrompt: "主辅色盘「墨白」：60% 宣白，25% 墨黑，10% 古铜，5% 朱砂。",
    flavorIds: ["oriental-xianxia-beauty", "gongbi-aesthetics", "bjd-features", "top-cg-render", "fine-skin-sss", "glass-iris", "strand-hair-3d", "cinematic-rim-light"],
    customFlavors: ["水墨透纱", "做旧古铜浮雕", "瓷肌微光", "东方宫廷规制", "暗墨电影轮廓光", "朱砂花钿"],
  };
  const r2 = {
    id: "r2",
    subjectType: "character",
    labelZh: "青瓷金缮 · 破碎神明",
    contrastFormula: "汝窑青瓷开片 × 熔金裂隙",
    theme: "古风仙侠",
    style: "真人写实",
    layoutId: "character-sheet",
    backdropId: "parchment-ink",
    palettePrompt: "主辅色盘「青瓷」：60% 天青，25% 乌木，10% 熔金，5% 浅玉。",
    flavorIds: ["top-cg-render", "pbr-reflectivity-ladder", "jade-and-tassel", "brocade-gold-thread", "aged-bronze-carving", "ink-petals-atmosphere"],
    customFlavors: ["汝窑青瓷冰裂纹", "金缮熔金裂隙", "哑光乌木撞高光瓷釉", "清冷疏离气韵", "冷青轮廓逆光", "温润玉佩"],
  };
  const r3 = {
    id: "r3",
    subjectType: "character",
    labelZh: "赛博机能 · 3A 硬核",
    contrastFormula: "磨砂碳纤 × 霓虹导光",
    theme: "赛博科幻",
    style: "半写实国漫",
    layoutId: "character-breakdown",
    backdropId: "neon-noir",
    flavorIds: ["cyber-industrial", "epic-fantasy-concept"],
    customFlavors: ["磨砂碳纤维", "拉丝钛合金", "霓虹青导光条"],
  };
  const r4 = { id: "r4", subjectType: "character", labelZh: "第四套不应计入", customFlavors: ["不应加入"] };

  const blended = blendMasterRecipes([r1, r2, r3, r4], "character");
  assert.equal(blended.recipeIds.length, MAX_COMBO_RECIPES, "Max 3 recipes allowed in combo");
  assert.deepEqual(blended.recipeIds, ["r1", "r2", "r3"]);
  assert.equal(blended.style, "半写实国漫", "Primary recipe must win style");
  assert.equal(blended.backdropId, "dark-ink", "Primary recipe must win backdrop");
  assert.ok(blended.palettePrompt.includes("墨白"), "Primary recipe must win 60/25/10/5 palette");
  assert.equal(blended.flavorIds.length, MAX_COMBO_FLAVOR_IDS, "flavorIds capped at 12");
  assert.ok(blended.truncatedFlavorIds > 0);
  assert.equal(blended.customFlavors.length, MAX_COMBO_CUSTOM_FLAVORS, "customFlavors capped at 12");
  assert.ok(blended.truncatedCustomFlavors > 0);
  assert.ok(!blended.customFlavors.includes("不应加入"));

  const multiBp = buildAiDraftBlueprint({
    subjectType: "character",
    layoutId: "character-collector-bible",
    theme: "古风仙侠",
    style: "半写实国漫",
    selectedRecipes: [r1, r2],
    goal: "清冷女剑修",
    count: 2,
  });
  assert.ok(multiBp.includes("多套大师配方组合"), "Blueprint must include multi-recipe fusion instructions");
  assert.ok(multiBp.includes("【主配方】墨韵仙侠"));
  assert.ok(multiBp.includes("【融合辅配方 2】青瓷金缮"));

  const shortlistAuto = shortlistRecipesForAiDraft({
    recipes: [r3, r1, r2],
    subjectType: "character",
    theme: "古风仙侠",
    style: "",
    goal: "青瓷金缮破碎感剑修",
    limit: 2,
  });
  assert.equal(shortlistAuto.length, 2);
  assert.equal(shortlistAuto[0].id, "r2", "Keyword match must rank 青瓷金缮 #1 when style is Auto");

  const shortlistGuoman = shortlistRecipesForAiDraft({
    recipes: [r3, r1, r2],
    subjectType: "character",
    theme: "古风仙侠",
    style: "半写实国漫",
    goal: "青瓷金缮破碎感剑修",
    limit: 3,
  });
  assert.ok(shortlistGuoman.every((item) => item.style === "半写实国漫"), "Explicit style must strictly exclude conflicting styles");
  assert.ok(!shortlistGuoman.some((item) => item.id === "r2"), "真人写实 recipe must not leak into 半写实国漫 shortlist");

  const shortlistReal = shortlistRecipesForAiDraft({
    recipes: [r3, r1, r2],
    subjectType: "character",
    theme: "古风仙侠",
    style: "真人写实",
    goal: "仙侠剑修",
    limit: 3,
  });
  assert.deepEqual(shortlistReal.map((x) => x.id), ["r2"], "真人写实 shortlist must strictly keep only 真人写实 recipes");

  const autoBp = buildAiDraftBlueprint({
    subjectType: "character",
    layoutId: "character-collector-bible",
    theme: "古风仙侠",
    style: "半写实国漫",
    autoCandidateRecipes: shortlistGuoman,
    goal: "青瓷女剑修",
    count: 2,
  });
  assert.ok(autoBp.includes("智能候选配方"), "Blueprint must include smart candidate shortlist when no recipe selected");
  assert.ok(autoBp.includes("若用户已明确指定库外画风，严禁硬套"));

  const parsedVariants = extractAgentDraftVariantItems(
    {
      text: "标题：青瓷碎玉剑女\n参考配方：青瓷金缮 · 破碎神明 · [古风仙侠/半写实国漫] · 汝窑青瓷开片 × 熔金裂隙\n冷白瓷肌与天青开片劲装，暗墨轮廓光。\n\n---\n\n标题：水彩少女\n参考配方：无（用户指定了库外吉卜力手绘水彩风）\n吉卜力手绘水彩质感与柔和日光。",
    },
    2
  );
  assert.equal(parsedVariants.length, 2);
  assert.equal(parsedVariants[0].title, "青瓷碎玉剑女");
  assert.equal(parsedVariants[0].matchedRecipeLabel, "青瓷金缮 · 破碎神明");
  assert.ok(!parsedVariants[0].prompt.includes("参考配方"), "Matched recipe metadata line must not leak into prompt");
  assert.equal(parsedVariants[1].title, "水彩少女");
  assert.equal(parsedVariants[1].matchedRecipeLabel, "");

  const parsedStructured = extractAgentDraftVariantItems(
    {
      variantItems: [
        {
          title: "墨玉剑修",
          matchedRecipeLabel: "「墨韵仙侠 · 典藏 CG」（古风仙侠/半写实国漫）：水墨透纱 × 做旧古铜",
          prompt: "墨玉剑修正面全身定妆。",
        },
      ],
    },
    1
  );
  assert.equal(parsedStructured[0].matchedRecipeLabel, "墨韵仙侠 · 典藏 CG");
});

test("recipe preview prompt & API: ephemeral gender/age/subjectNote render without locking recipe", async () => {
  const charRec = {
    subjectType: "character",
    labelZh: "白茶森系 · 测试配方",
    theme: "现代都市",
    style: "半写实国漫",
    layoutId: "character-sheet",
    backdropId: "light-studio",
    contrastFormula: "浅象牙瓷肌 × 粗针织撞蕾丝 × 浅暖灰日光",
  };
  const autoBuilt = buildRecipePreviewPrompt(charRec);
  assert.ok(autoBuilt.prompt.includes("青年代表性主角"));
  assert.ok(!autoBuilt.prompt.includes("男性"));
  assert.ok(!autoBuilt.prompt.includes("女性"));

  const maleBuilt = buildRecipePreviewPrompt(charRec, {
    previewGender: "男",
    previewAgeBand: "少年",
    previewSubjectNote: "银发高马尾",
  });
  assert.ok(maleBuilt.prompt.includes("少年男性代表性主角"));
  assert.ok(maleBuilt.prompt.includes("样图试跑主体设定（仅用于本次效果展示，不改变配方通用性）：银发高马尾。"));

  const monsterBuilt = buildRecipePreviewPrompt(
    { subjectType: "monster", theme: "山海志怪", bodyType: "四足走兽", sizeTier: "巨型BOSS", style: "东方神话厚涂" },
    { previewGender: "女", previewAgeBand: "少年", previewSubjectNote: "冰晶双翼" }
  );
  assert.ok(!monsterBuilt.prompt.includes("女性"), "Monster preview must ignore character gender option");
  assert.ok(monsterBuilt.prompt.includes("冰晶双翼"), "Monster preview should still honor subjectNote");

  const dataDir = makeTempDir("jingji-preview-opts-");
  const capturedPrompts = [];
  const TINY_PNG_2 = Buffer.from(
    "89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de0000000c4944415408d763f8cf0000000301010018dd8db00000000049454e44ae426082",
    "hex"
  );
  let callNum = 0;
  const fakeFetch = async (url, init) => {
    const u = String(url);
    if (u.includes("/images/generations")) {
      const parsed = JSON.parse(String(init?.body || "{}"));
      capturedPrompts.push(String(parsed?.input?.prompt || parsed?.prompt || ""));
      const png = callNum++ % 2 === 0 ? TINY_PNG : TINY_PNG_2;
      return new Response(
        JSON.stringify({ data: [{ b64_json: png.toString("base64") }] }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    return new Response("not found", { status: 404 });
  };
  const app = await createApp({ mode: "local", port: 0, dataDir, skipDotEnv: true, fetchImpl: fakeFetch });
  try {
    const { url: baseUrl } = await app.start();
    await reqJson(baseUrl, "/api/v1/prompts/admin/ai-config", {
      method: "PUT",
      body: { yirApiKey: "sk-test-key" },
    });
    const created = await reqJson(baseUrl, "/api/v1/prompts/admin/recipes", {
      method: "POST",
      body: { ...charRec, status: "pending" },
    });
    assert.equal(created.status, 201);
    const recId = created.data.data.id;

    const prev = await reqJson(baseUrl, `/api/v1/prompts/admin/recipes/${recId}/preview`, {
      method: "POST",
      body: { modelKey: "gpt-2", resolution: "1K", previewGender: "both", previewAgeBand: "少年", previewSubjectNote: "微卷发" },
    });
    assert.equal(prev.status, 202);
    assert.equal(prev.data.data.queued, 2, "previewGender=both must queue 2 jobs (female + male)");

    const deadline = Date.now() + 5000;
    while (Date.now() < deadline) {
      const latest = app.store.getRecipe(recId);
      if ((latest?.previewImageIds || []).length >= 2) break;
      await new Promise((r) => setTimeout(r, 40));
    }
    assert.equal(capturedPrompts.length, 2);
    assert.ok(capturedPrompts.some((p) => p.includes("少年女性代表性主角") && p.includes("微卷发")));
    assert.ok(capturedPrompts.some((p) => p.includes("少年男性代表性主角") && p.includes("微卷发")));

    const reloaded = app.store.getRecipe(recId);
    assert.equal(reloaded.previewImageIds.length, 2, "Both generated preview images should attach to recipe");
    assert.equal(reloaded.gender, undefined, "Recipe itself must remain gender-free");
  } finally {
    await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
test("36-emotion library: preset lookup, idempotent switching, lossless detail prompt, rotate candidates & CLI", async () => {
  const {
    EMOTION_GROUPS,
    EMOTION_PRESETS,
    NO_EXPRESSION_PRESET,
    QUICK_EMOTION_IDS,
    findEmotion,
    detectCharacterEmotion,
    applyCharacterEmotion,
    applyCharacterLayout,
    formatEmotionPromptLine,
    resolveEmotionLayoutScope,
    stripCharacterEmotionDirective,
    stripConflictingInlineExpression,
    clearCharacterEmotionCompletely,
    resolveDetailLayoutState,
    buildDetailPromptForLayout,
    createInitialSlotState,
    generateStudioCandidates,
    buildAiDraftBlueprint,
    buildCandidateHeadline,
  } = await import("../public/studio-logic.js");
  const { runCli } = await import("../server/cli-core.mjs");

  // 1. Catalog shape, E01-E36 codes & lookup (ID / Code / ZH / EN)
  assert.equal(EMOTION_GROUPS.length, 6);
  assert.equal(EMOTION_PRESETS.length, 36);
  assert.ok(QUICK_EMOTION_IDS.length >= 6);
  assert.equal(NO_EXPRESSION_PRESET.order, "E00");
  assert.equal(NO_EXPRESSION_PRESET.id, "no-expression");
  assert.equal(findEmotion("E00")?.id, "no-expression");
  assert.equal(findEmotion("e00")?.order, "E00");
  assert.equal(findEmotion("无表情")?.id, "no-expression");
  assert.equal(EMOTION_PRESETS[0].order, "E01");
  assert.equal(EMOTION_PRESETS[6].order, "E07");
  assert.equal(EMOTION_PRESETS[35].order, "E36");
  assert.equal(findEmotion("E01")?.id, "smile");
  assert.equal(findEmotion("e07")?.id, "blush");
  assert.equal(findEmotion("E36")?.id, "cool");
  assert.equal(findEmotion("blush")?.labelZh, "羞涩脸红");
  assert.equal(findEmotion("羞涩脸红")?.id, "blush");
  assert.equal(findEmotion("Shy Blush")?.id, "blush");
  assert.equal(findEmotion("unknown-mood"), null);

  // 2. Idempotent apply / replace / clear (never stacks duplicate emotion directives)
  const baseCharPrompt =
    "角色全身立绘加面部特写设定图，16:9 横版展示。古风仙侠，青年女性剑修，浅象牙瓷肌，青白素纱长裙，浅灰无缝影棚背景，无文字水印。";
  const withSmile = applyCharacterEmotion(baseCharPrompt, "smile");
  assert.ok(withSmile.includes("面部表情与情绪（温柔微笑）："));
  const switchedBlush = applyCharacterEmotion(withSmile, "blush");
  assert.ok(switchedBlush.includes("面部表情与情绪（羞涩脸红）："));
  assert.ok(!switchedBlush.includes("温柔微笑"), "Switching emotion must replace previous directive without stacking");
  const cleared = applyCharacterEmotion(switchedBlush, "");
  assert.equal(cleared, baseCharPrompt);
  assert.equal(stripCharacterEmotionDirective(switchedBlush), baseCharPrompt);

  // 3. Lossless detail prompt switching (layout + emotion combined, exact restore, non-character guard)
  const detailBlush = buildDetailPromptForLayout({
    basePrompt: baseCharPrompt,
    targetLayoutId: "character-sheet",
    originalLayoutId: "character-sheet",
    subjectType: "character",
    targetEmotionId: "blush",
  });
  assert.ok(detailBlush.includes("面部表情与情绪（羞涩脸红）："));

  const detailLayoutAndEmotion = buildDetailPromptForLayout({
    basePrompt: baseCharPrompt,
    targetLayoutId: "character-three",
    originalLayoutId: "character-sheet",
    subjectType: "character",
    targetEmotionId: "blush",
  });
  assert.ok(detailLayoutAndEmotion.includes("三视图"), "Target layout should apply cleanly");
  assert.ok(detailLayoutAndEmotion.includes("面部表情与情绪（羞涩脸红）："), "Emotion directive must survive layout switching");

  const detailRestored = buildDetailPromptForLayout({
    basePrompt: baseCharPrompt,
    targetLayoutId: "character-sheet",
    originalLayoutId: "character-sheet",
    subjectType: "character",
    targetEmotionId: "",
  });
  assert.equal(detailRestored, baseCharPrompt, "Restoring original layout + empty emotion must be byte-for-byte lossless");

  // 3b. Real multi-paragraph V2 prompt: auto-detect legacy long-paren emotion, place new emotion RIGHT AFTER view layout, strip old emotion & conflicting poker-face
  const realV2Prompt = [
    "制作一张横向 16:9 角色四视图。左侧约三分之一为面部特写，右侧按正面、标准侧面、背面并排放置三个全身像。整张图只呈现这四个视图。",
    "",
    "人物身份：现代都市18至22岁少女主角定妆展示。",
    "美学与质感：冷白瓷肌，面无表情空洞疏离平视镜头，眼神微蒙清冷发呆、双唇轻合微启绝不微笑，蓬松空气碎发。",
    "面部神情与情绪（请清晰自然地呈现在左侧面部大特写与右侧正面像中）：表情情绪为【认真思索】：眉头极轻拧起、目光沉静专注。",
    "发型与穿搭设定：冷灰棕蓬松低丸子头，燕麦灰大衣。",
  ].join("\n");

  assert.equal(detectCharacterEmotion(realV2Prompt)?.id, "thoughtful", "Must auto-detect legacy V2 面部神情与情绪（...）：表情情绪为【认真思索】");
  const resolvedV2 = resolveDetailLayoutState({ prompt: realV2Prompt, category: "character" });
  assert.equal(resolvedV2.originalEmotionId, "thoughtful");

  const switchedToLaugh = buildDetailPromptForLayout({
    basePrompt: realV2Prompt,
    targetLayoutId: resolvedV2.originalLayoutId,
    originalLayoutId: resolvedV2.originalLayoutId,
    subjectType: "character",
    targetEmotionId: "laugh",
    originalEmotionId: resolvedV2.originalEmotionId,
  });
  assert.ok(!switchedToLaugh.includes("认真思索"), "Old legacy emotion line MUST be stripped completely");
  assert.ok(!switchedToLaugh.includes("面无表情"), "Conflicting poker-face wording must be cleaned when switching emotion");
  assert.ok(!switchedToLaugh.includes("绝不微笑"), "Conflicting 绝不微笑 wording must be cleaned when switching to laugh");
  const laughLines = switchedToLaugh.split("\n");
  assert.ok(laughLines[0].includes("角色四视图"), "Line 0 stays view layout");
  assert.equal(laughLines[1], "", "Blank separator after view layout");
  assert.ok(laughLines[2].startsWith("面部表情与情绪（开怀大笑）："), "Emotion directive MUST be placed immediately after view layout paragraph");
  assert.equal(detectCharacterEmotion(switchedToLaugh)?.id, "laugh");

  const restoredV2 = buildDetailPromptForLayout({
    basePrompt: realV2Prompt,
    targetLayoutId: resolvedV2.originalLayoutId,
    originalLayoutId: resolvedV2.originalLayoutId,
    subjectType: "character",
    targetEmotionId: "thoughtful",
    originalEmotionId: "thoughtful",
  });
  assert.equal(restoredV2, realV2Prompt, "Returning to originalEmotionId must restore exact byte-for-byte original prompt");

  const clearedV2 = buildDetailPromptForLayout({
    basePrompt: realV2Prompt,
    targetLayoutId: resolvedV2.originalLayoutId,
    originalLayoutId: resolvedV2.originalLayoutId,
    subjectType: "character",
    targetEmotionId: "__clear__",
    originalEmotionId: "thoughtful",
  });
  assert.ok(!clearedV2.includes("认真思索") && !clearedV2.includes("面部神情与情绪"));

  // Older prompt with both legacy thoughtful AND trailing laugh -> bottom-to-top detects latest active emotion (laugh)
  const doubleEmotionLegacy = `${realV2Prompt}\n面部表情与情绪（开怀大笑）：眼睛弯起，嘴巴张开。`;
  assert.equal(detectCharacterEmotion(doubleEmotionLegacy)?.id, "laugh");

  // 3c. Layout-scoped emotion directives across R01-R12 + automatic scope rewrite on layout switch
  const blushPreset = findEmotion("E07");
  for (const rId of ["character-sheet", "character-face-three-quarter", "character-bust", "character-bust-three-quarter"]) {
    const line = formatEmotionPromptLine(blushPreset, { layoutId: rId });
    assert.ok(line.includes("仅应用于左侧放大特写人物的面部表情"), `${rId} must restrict emotion to left close-up`);
    assert.ok(line.includes("右侧正面、侧面与背面全身三视图保持平静自然的中性神情"), `${rId} must keep right turnaround neutral`);
  }
  const r10Line = formatEmotionPromptLine(blushPreset, { layoutId: "character-breakdown" });
  assert.ok(r10Line.includes("仅应用于人物面部特写视图") && r10Line.includes("保持平静自然的中性神情"));
  for (const rId of ["character-five-profile", "character-six", "character-seven"]) {
    const line = formatEmotionPromptLine(blushPreset, { layoutId: rId });
    assert.ok(line.includes("仅应用于各面部特写视图") && !line.includes("全身正面视图"), `${rId} must target close-ups without headless front conflict`);
  }
  const r11Line = formatEmotionPromptLine(blushPreset, { layoutId: "character-collector-bible" });
  assert.ok(r11Line.includes("仅应用于左栏氛围主立绘") && r11Line.includes("三种表情特写"));
  const r12Line = formatEmotionPromptLine(blushPreset, { layoutId: "character-hero-poster" });
  assert.ok(r12Line.includes("应用于单人全身主立绘") && !r12Line.includes("面部特写"));
  for (const rId of ["character-three", "meshy-four"]) {
    const line = formatEmotionPromptLine(blushPreset, { layoutId: rId });
    assert.ok(line.includes("应用于全身正面视图") && !line.includes("面部特写"), `${rId} must target full-body front without mentioning close-up`);
  }
  assert.equal(resolveEmotionLayoutScope("four").key, "left-closeup-only");

  // Switching layouts on a prompt carrying an emotion must automatically rewrite the scope clause
  const r02WithBlush = applyCharacterEmotion(applyCharacterLayout("古风仙侠青年女剑修，月白素纱长裙。", "character-sheet"), "E07");
  assert.ok(r02WithBlush.includes("仅应用于左侧放大特写人物的面部表情"));
  const switchedToR12 = applyCharacterLayout(r02WithBlush, "character-hero-poster");
  assert.ok(switchedToR12.includes("面部表情与情绪（羞涩脸红）："));
  assert.ok(switchedToR12.includes("应用于单人全身主立绘"), "Switching R02 -> R12 must rewrite emotion scope to single hero");
  assert.ok(!switchedToR12.includes("左侧放大特写"), "Old R02 left-closeup clause must not leak into R12");
  const switchedToR07 = applyCharacterLayout(switchedToR12, "character-five-profile");
  assert.ok(switchedToR07.includes("仅应用于各面部特写视图") && !switchedToR07.includes("单人全身主立绘"));
  const switchedToR01 = applyCharacterLayout(switchedToR07, "character-three");
  assert.ok(switchedToR01.includes("应用于全身正面视图") && !switchedToR01.includes("面部特写"));

  // Detail modal: switching layout while keeping original detected emotion must rewrite scope too
  const v2SwitchedToR12 = buildDetailPromptForLayout({
    basePrompt: realV2Prompt,
    targetLayoutId: "character-hero-poster",
    originalLayoutId: resolvedV2.originalLayoutId,
    subjectType: "character",
    targetEmotionId: "thoughtful",
    originalEmotionId: "thoughtful",
  });
  assert.ok(v2SwitchedToR12.includes("面部表情与情绪（认真思索）：") && v2SwitchedToR12.includes("应用于单人全身主立绘"));
  assert.ok(!v2SwitchedToR12.includes("左侧面部大特写"), "Legacy R02 scope wording must not leak into R12");

  // 3d. E00 No Expression neutral baseline + deep inline expression stripping (e.g. legacy AI-drafted 暗黑学院折梅姬)
  const zhemeiLegacyPrompt = [
    "制作一张横向 16:9 角色五视图。左列上下叠放同倍率面部特写：左上为平视正脸，左下为标准侧脸，清晰呈现鼻唇轮廓。右侧从左到右为正面穿搭、左侧面穿搭和完整背面。先排好三个等高全身视图，分别对齐肩线、手腕、衣摆和脚底，再仅对前两幅隐去头颈、头发与头饰，领口上方留白，身体保持原比例；背面保留完整头部和发型，长发按实际长度垂落。各视图保持同一人物的身份、五官、发型、服装与配饰一致，统一浅色背景与柔光，画面干净，无文字或分隔线。",
    "",
    "真人演员棚拍定妆摄影质感，黑褐瞳仁带清澈眼神光。她正俏皮眨眼：轻闭左眼，右眼明亮有神，唇边噙着俏皮笑意，野生毛流感眉毛，低饱和豆沙玫瑰哑光润唇，冷白精致厌世脸与红酒暗调领结，眼眶微红却强忍泪意，眉心点一粒朱砂梅蕊。",
  ].join("\n");
  assert.equal(detectCharacterEmotion(zhemeiLegacyPrompt)?.id, "wink", "Must auto-detect legacy inline 她正俏皮眨眼");
  const zhemeiToE00 = applyCharacterEmotion(zhemeiLegacyPrompt, "E00");
  assert.ok(zhemeiToE00.includes("面部表情与情绪（无表情）："), "E00 must inject neutral baseline directive");
  assert.ok(zhemeiToE00.includes("各面部特写视图统一保持平静自然的中性基准神情"), "E00 on R07 must keep headless body guard");
  assert.ok(!zhemeiToE00.includes("俏皮眨眼") && !zhemeiToE00.includes("轻闭左眼") && !zhemeiToE00.includes("唇边噙着俏皮笑意"), "E00 must strip inline wink clauses");
  assert.ok(!zhemeiToE00.includes("厌世脸") && !zhemeiToE00.includes("强忍泪意"), "E00 must neutralize recipe 厌世脸 and tear clauses");
  assert.ok(zhemeiToE00.includes("野生毛流感眉毛") && zhemeiToE00.includes("红酒暗调领结") && zhemeiToE00.includes("眉心点一粒朱砂梅蕊"), "Cleaning expressions must preserve brows, outfit ties, and makeup ornaments");
  const zhemeiCleared = clearCharacterEmotionCompletely(zhemeiLegacyPrompt);
  assert.ok(!zhemeiCleared.includes("俏皮眨眼") && !zhemeiCleared.includes("厌世脸") && zhemeiCleared.includes("野生毛流感眉毛"));
  assert.equal(stripConflictingInlineExpression("冷白精致厌世脸与红酒暗调领结"), "冷白精致面容与红酒暗调领结");
  assert.equal(stripConflictingInlineExpression("灰琥珀色杏仁眼，眼神清冷孤傲。"), "灰琥珀色杏仁眼，眼神清澈。");
  // Library-scan regressions: no dangling "嘴角。" and frozen-mouth guards removed without eating commas
  assert.equal(stripConflictingInlineExpression("杏眼大而灵动，鼻梁短挺，嘴角带狡黠笑意。"), "杏眼大而灵动，鼻梁短挺。");
  assert.equal(
    stripConflictingInlineExpression("面无表情安静清冷但不呆滞，双唇自然轻闭绝不张嘴露缝，大而清澈有神的瞳孔。"),
    "安静清冷但不呆滞，双唇自然轻闭，大而清澈有神的瞳孔。"
  );
  assert.equal(stripConflictingInlineExpression("嘴角一颗小痣，唇边垂珠。"), "嘴角一颗小痣，唇边垂珠。", "Non-expression mouth details must be preserved");
  // Fallback headline must skip standalone emotion directive line when explicit title is missing
  const noTitleHeadline = buildCandidateHeadline({ prompt: zhemeiToE00, title: "" });
  assert.ok(!noTitleHeadline.startsWith("面部表情与情绪"), `Fallback headline must skip emotion line, got: ${noTitleHeadline}`);
  assert.ok(noTitleHeadline.includes("真人演员棚拍"), `Fallback headline should come from body prose, got: ${noTitleHeadline}`);

  const monsterPrompt = "异兽概念设定图，三视图加局部拆解。玄黑细密叠鳞，霜白冰晶兽角，深灰无缝影棚底，无文字。";
  const monsterUnchanged = buildDetailPromptForLayout({
    basePrompt: monsterPrompt,
    targetLayoutId: "monster-breakdown",
    originalLayoutId: "monster-breakdown",
    subjectType: "monster",
    targetEmotionId: "blush",
  });
  assert.equal(monsterUnchanged, monsterPrompt, "Non-character subjects must ignore character emotion");

  // 4. Batch rotate in generateStudioCandidates & AI blueprint
  const rotatedCards = generateStudioCandidates({
    subjectType: "character",
    layoutId: "character-sheet",
    slotState: createInitialSlotState(),
    theme: "古风仙侠",
    gender: "女",
    style: "半写实国漫",
    emotionId: "rotate",
    count: 4,
  });
  assert.equal(rotatedCards.length, 4);
  const rotatedIds = new Set(rotatedCards.map((c) => c.emotionId));
  assert.equal(rotatedIds.size, 4, "Rotate mode must assign 4 distinct emotions across 4 cards");
  for (const c of rotatedCards) {
    assert.ok(c.emotionId && c.emotionLabel);
    assert.ok(c.prompt.includes(`面部表情与情绪（${c.emotionLabel}）：`), "Card prompt must embed resolved emotion");
    const cLines = c.prompt.split("\n");
    assert.ok(
      cLines[2]?.startsWith(`面部表情与情绪（${c.emotionLabel}）：`),
      "Studio-assembled prompt must place emotion directive right after opening view-layout paragraph"
    );
  }

  const bpSingle = buildAiDraftBlueprint({
    subjectType: "character",
    layoutId: "character-sheet",
    emotionId: "bashful",
    customFlavors: ["冷白精致厌世脸与红酒暗调领结"],
    count: 2,
  });
  assert.ok(bpSingle.includes("表情隔离要求") && bpSingle.includes("低眸害羞") && bpSingle.includes("仅在左侧放大特写"));
  assert.ok(!bpSingle.includes("冷白精致厌世脸"), "AI draft blueprint must sanitize 厌世脸 when emotion isolation is active");
  const bpE00 = buildAiDraftBlueprint({ subjectType: "character", layoutId: "character-sheet", emotionId: "no-expression", count: 1 });
  assert.ok(bpE00.includes("表情隔离要求") && bpE00.includes("E00 无表情"));
  const bpHero = buildAiDraftBlueprint({ subjectType: "character", layoutId: "character-hero-poster", emotionId: "E09", count: 1 });
  assert.ok(bpHero.includes("低眸害羞") && bpHero.includes("单人全身主立绘") && !bpHero.includes("左侧放大特写"));
  const bpRotate = buildAiDraftBlueprint({ subjectType: "character", layoutId: "character-sheet", emotionId: "rotate", count: 4 });
  assert.ok(bpRotate.includes("表情隔离要求") && bpRotate.includes("批量自动轮换") && bpRotate.includes("仅在左侧放大特写"));

  // 5. CLI tests: emotions (offline), compose --emotion rotate/invalid, show --emotion
  const runCap = async (argv) => {
    let out = "";
    let err = "";
    const code = await runCli(argv, {
      stdout: { write: (s) => { out += String(s); } },
      stderr: { write: (s) => { err += String(s); } },
    });
    let json = null;
    try {
      json = JSON.parse(out.trim());
    } catch {}
    return { code, out, err, json };
  };

  const listAll = await runCap(["emotions", "--json"]);
  assert.equal(listAll.code, 0);
  assert.equal(listAll.json?.data?.total, 36);
  assert.equal(listAll.json?.data?.groups, 6);
  assert.equal(listAll.json?.data?.base?.order, "E00");
  assert.equal(listAll.json?.data?.base?.id, "no-expression");
  assert.equal(listAll.json?.data?.items?.[0]?.order, "E01");
  assert.equal(listAll.json?.data?.items?.[35]?.order, "E36");

  const listQuery = await runCap(["emotions", "--q", "害羞", "--json"]);
  assert.equal(listQuery.code, 0);
  assert.ok(listQuery.json?.data?.total >= 1);
  assert.ok(listQuery.json?.data?.items?.some((it) => it.id === "bashful"));

  const dataDir = makeTempDir("jingji-cli-emotion-");
  const app = await createApp({ mode: "local", port: 0, dataDir, skipDotEnv: true });
  try {
    const { url } = await app.start();
    const charEntryRes = await reqJson(url, "/api/v1/prompts/admin/entries", {
      method: "POST",
      body: {
        title: "青纱女剑修",
        category: "character",
        body: baseCharPrompt,
        tags: ["古风"],
        meta: { theme: "古风仙侠", gender: "女", style: "半写实国漫" },
      },
    });
    assert.equal(charEntryRes.status, 201);
    const charEntryId = charEntryRes.data.data.id;

    const monsterEntryRes = await reqJson(url, "/api/v1/prompts/admin/entries", {
      method: "POST",
      body: {
        title: "寒雾玄鳞兽",
        category: "monster",
        body: monsterPrompt,
        tags: ["异兽"],
        meta: { theme: "山海志怪", style: "东方神话厚涂" },
      },
    });
    assert.equal(monsterEntryRes.status, 201);
    const monsterEntryId = monsterEntryRes.data.data.id;

    const composeRot = await runCap([
      "compose",
      "--subject",
      "character",
      "--emotion",
      "rotate",
      "--count",
      "4",
      "--url",
      url,
      "--json",
    ]);
    assert.equal(composeRot.code, 0, `compose rotate failed: ${composeRot.out} ${composeRot.err}`);
    assert.equal(composeRot.json?.data?.candidates?.length, 4);
    const cliEmoIds = new Set(composeRot.json.data.candidates.map((c) => c.emotionId));
    assert.equal(cliEmoIds.size, 4, "CLI compose --emotion rotate must produce 4 distinct emotions");

    const composeBad = await runCap([
      "compose",
      "--subject",
      "character",
      "--emotion",
      "nonexistent-mood",
      "--url",
      url,
      "--json",
    ]);
    assert.equal(composeBad.code, 2);
    assert.equal(composeBad.json?.code, "INVALID_EMOTION");

    const showSwitched = await runCap([
      "show",
      charEntryId,
      "--layout",
      "character-three",
      "--emotion",
      "E07",
      "--url",
      url,
      "--json",
    ]);
    assert.equal(showSwitched.code, 0);
    assert.equal(showSwitched.json?.data?.emotionSwitched, true);
    assert.equal(showSwitched.json?.data?.emotionId, "blush");
    assert.equal(showSwitched.json?.data?.emotionOrder, "E07");
    assert.equal(showSwitched.json?.data?.emotionLabel, "羞涩脸红");
    assert.ok(showSwitched.json?.data?.prompt?.includes("羞涩脸红"));
    assert.ok(showSwitched.json?.data?.prompt?.includes("应用于全身正面视图") && !showSwitched.json?.data?.prompt?.includes("左侧放大特写"));
    assert.ok(showSwitched.json?.data?.prompt?.includes("三视图"));
    assert.equal(showSwitched.json?.data?.originalPrompt, baseCharPrompt);

    const showE00 = await runCap([
      "show",
      charEntryId,
      "--emotion",
      "E00",
      "--url",
      url,
      "--json",
    ]);
    assert.equal(showE00.code, 0);
    assert.equal(showE00.json?.data?.emotionSwitched, true);
    assert.equal(showE00.json?.data?.emotionId, "no-expression");
    assert.equal(showE00.json?.data?.emotionOrder, "E00");
    assert.ok(showE00.json?.data?.prompt?.includes("面部表情与情绪（无表情）："));

    const showMonster = await runCap([
      "show",
      monsterEntryId,
      "--emotion",
      "羞涩脸红",
      "--url",
      url,
      "--json",
    ]);
    assert.equal(showMonster.code, 0);
    assert.equal(showMonster.json?.data?.emotionSwitched, false);
    assert.equal(showMonster.json?.data?.prompt, monsterPrompt);
  } finally {
    await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
test("style-strict realism: canonical normalization, flavor/part/recipe isolation, AI blueprint guard & DB normalization", async () => {
  const {
    assembleStudioPrompt,
    buildAiDraftBlueprint,
    filterFlavorIdsForStyle,
    filterMasterRecipes,
    generateStudioCandidates,
    getPoolForSlot,
    getScenePoolForSlot,
    isFlavorCompatibleWithStyle,
    mergeMasterRecipes,
    normalizeCanonicalStyle,
    randomizeUnlockedSlots,
    sanitizeCustomFlavorsForStyle,
    setDynamicStudioParts,
    slotSpecs,
  } = await import("../public/studio-logic.js");
  const { buildRecipePreviewPrompt } = await import("../server/ai.mjs");

  // 1. Canonical style normalization
  assert.equal(normalizeCanonicalStyle("电影写实"), "真人写实");
  assert.equal(normalizeCanonicalStyle("真人写实电影级VFX"), "真人写实");
  assert.equal(normalizeCanonicalStyle("真人写实"), "真人写实");
  assert.equal(normalizeCanonicalStyle("半写实国漫"), "半写实国漫");
  assert.equal(normalizeCanonicalStyle("3D 卡通"), "3D 卡通");

  // 2. Flavor compatibility & sanitization for 真人写实
  assert.equal(isFlavorCompatibleWithStyle("photoreal-85mm", "真人写实"), true);
  assert.equal(isFlavorCompatibleWithStyle("photoreal-skin", "真人写实"), true);
  assert.equal(isFlavorCompatibleWithStyle("photoreal-fabric-light", "真人写实"), true);
  assert.equal(isFlavorCompatibleWithStyle("bjd-features", "真人写实"), false);
  assert.equal(isFlavorCompatibleWithStyle("fine-skin-sss", "真人写实"), false);
  assert.equal(isFlavorCompatibleWithStyle("pbr-reflectivity-ladder", "真人写实"), false);
  assert.equal(isFlavorCompatibleWithStyle("top-cg-render", "真人写实"), false);
  assert.deepEqual(
    filterFlavorIdsForStyle(["bjd-features", "fine-skin-sss", "photoreal-85mm", "photoreal-skin", "cinematic-rim-light"], "真人写实"),
    ["photoreal-85mm", "photoreal-skin", "cinematic-rim-light"]
  );
  assert.deepEqual(
    sanitizeCustomFlavorsForStyle(["冷白瓷肌柔焦磨皮", "伪BJD高折叠脸模", "85mm 院线实拍肌理", "严禁冷白瓷肌磨皮"], "真人写实"),
    ["85mm 院线实拍肌理", "严禁冷白瓷肌磨皮"]
  );

  // 3. Master recipe strict style & theme filtering (including legacy 电影写实 normalization)
  const mergedScenes = mergeMasterRecipes(
    [
      { id: "s1", slug: "s1", subjectType: "scene", labelZh: "江南烟雨实拍", theme: "古风仙侠", style: "电影写实" },
      { id: "s2", slug: "s2", subjectType: "scene", labelZh: "港风霓虹雨巷", theme: "现代都市", style: "真人写实" },
      { id: "s3", slug: "s3", subjectType: "scene", labelZh: "云海仙宗国漫", theme: "古风仙侠", style: "半写实国漫" },
    ],
    [],
    { subjectType: "scene" }
  );
  assert.equal(mergedScenes.find((r) => r.id === "s1").style, "真人写实");
  const realOnly = filterMasterRecipes(mergedScenes, { style: "真人写实" });
  assert.deepEqual(realOnly.items.map((r) => r.id), ["s1", "s2"]);
  const exactRealXianxia = filterMasterRecipes(mergedScenes, { theme: "古风仙侠", style: "真人写实", showAllThemes: false });
  assert.deepEqual(exactRealXianxia.items.map((r) => r.id), ["s1"]);
  assert.equal(exactRealXianxia.styleMatchedCount, 2);
  const allThemesReal = filterMasterRecipes(mergedScenes, { theme: "古风仙侠", style: "真人写实", showAllThemes: true });
  assert.deepEqual(allThemesReal.items.map((r) => r.id), ["s1", "s2"]);

  // 4. Parts pool isolation when BJD / CG custom_parts are loaded at index 0
  setDynamicStudioParts({
    character: {
      surface: [
        {
          id: "bad_surf",
          title: "冷白柔焦瓷肌",
          description: "透亮冷白象牙瓷肌奶油柔焦磨皮质感，营造高级的BJD收藏质感",
          theme: "",
          gender: "",
          style: "半写实国漫",
        },
      ],
      demeanor: [
        {
          id: "bad_dem",
          title: "伪BJD高折叠脸模",
          description: "伪BJD高折叠度短下庭精致脸模，玻璃感杏眼",
          theme: "",
          gender: "",
          style: "半写实国漫",
        },
      ],
      makeup: [
        {
          id: "bad_mk",
          title: "珍珠光妆",
          description: "BJD式细腻分层妆感，淡蓝色玻璃感双眸",
          theme: "古风仙侠",
          gender: "女",
          style: "半写实国漫",
        },
      ],
      build: [
        {
          id: "bad_bld",
          title: "BJD修长体态",
          description: "比例带有BJD收藏娃娃的精密关节感与高定人偶般的精致体态",
          theme: "古风仙侠",
          gender: "女",
          style: "半写实国漫",
        },
      ],
    },
  });
  try {
    const cgLeakRe = /(?:BJD|冷白瓷肌|次表面散射|玻璃感双眸|玻璃感杏眼|BJD收藏质感|九头身|四档 PBR)/iu;
    for (const spec of slotSpecs) {
      const pool = getPoolForSlot(spec.key, { theme: "古风仙侠", gender: "女", ageBand: "青年", style: "真人写实" });
      assert.ok(pool.length > 0, `Realistic pool for ${spec.key} must not be empty`);
      for (const item of pool) {
        const cleanText = `${item.title || ""} ${item.description || ""}`.replace(/(?:严禁|拒绝|绝非|不是|不要|避免|无|亦非|不夸大成|绝不)[^，,。；;（(）)\n]{0,28}/gu, "");
        assert.ok(!cgLeakRe.test(cleanText), `Slot ${spec.key} leaked non-realistic part into 真人写实: ${item.title}`);
      }
    }
    const topSurface = getPoolForSlot("surface", { theme: "古风仙侠", style: "真人写实" })[0];
    assert.equal(topSurface.style, "真人写实", "Dedicated 真人写实 surface part must rank first");

    const rolled = randomizeUnlockedSlots({}, { theme: "古风仙侠", gender: "女", ageBand: "青年", style: "真人写实" });
    const assembled = assembleStudioPrompt(
      "character-sheet",
      rolled,
      "清冷古装女侠",
      "真人写实",
      { theme: "古风仙侠", gender: "女", ageBand: "青年" },
      {
        flavorIds: ["bjd-features", "fine-skin-sss", "pbr-reflectivity-ladder", "photoreal-85mm", "photoreal-skin"],
        customFlavors: ["伪BJD高折叠脸模", "85mm 实拍电影感"],
      }
    );
    assert.ok(assembled.includes("美术风格（真人写实）"));
    assert.ok(assembled.includes("真实演员实拍自然肤质"));
    const assembledAffirm = assembled.replace(/(?:严禁|拒绝|绝非|不是|不要|避免|无|亦非|不夸大成|绝不)[^，,。；;（(）)\n]{0,40}/gu, "");
    assert.ok(!/(?:BJD|次表面散射|四档 PBR|冷白瓷肌)/iu.test(assembledAffirm), "Assembled 真人写实 prompt must strip CG/BJD flavors");

    const cands = generateStudioCandidates({
      subjectType: "character",
      layoutId: "character-sheet",
      slotState: rolled,
      theme: "古风仙侠",
      gender: "女",
      ageBand: "青年",
      style: "真人写实",
      count: 4,
    });
    assert.equal(cands.length, 4);
    for (const c of cands) {
      assert.ok(c.prompt.includes("美术风格（真人写实）"));
      const affirm = c.prompt.replace(/(?:严禁|拒绝|绝非|不是|不要|避免|无|亦非|不夸大成|绝不)[^，,。；;（(）)\n]{0,40}/gu, "");
      assert.ok(!/(?:BJD|次表面散射|四档 PBR|冷白瓷肌)/iu.test(affirm));
    }

    // Scene pool excludes 漫剧 palette when style is 真人写实
    const realScenePal = getScenePoolForSlot("palette", { theme: "现代都市", style: "真人写实" });
    assert.ok(!realScenePal.some((p) => p.description.includes("漫剧")), "Scene 真人写实 palette pool must exclude 漫剧");
    assert.equal(realScenePal[0].style, "真人写实");

    // AI blueprint realism guard
    const bp = buildAiDraftBlueprint({
      subjectType: "character",
      layoutId: "character-sheet",
      theme: "现代都市",
      gender: "女",
      style: "真人写实",
      flavorIds: ["bjd-features", "photoreal-85mm"],
      customFlavors: ["冷白瓷肌柔焦磨皮", "电影级棚拍实拍"],
      goal: "都市职场女主",
      count: 2,
    });
    assert.ok(bp.includes("写实材质铁律"), "AI draft blueprint must include realism enforcement rule");
    const bpAffirm = bp.replace(/(?:严禁|拒绝|绝非|不是|不要|避免)[^。\n]+/gu, "");
    assert.ok(!bpAffirm.includes("BJD 人偶") && !bpAffirm.includes("冷白瓷肌柔焦磨皮"));

    // Preview prompt strips CG flavorIds for 真人写实 recipe
    const prev = buildRecipePreviewPrompt({
      subjectType: "character",
      theme: "古风仙侠",
      style: "电影写实",
      flavorIds: ["fine-skin-sss", "photoreal-85mm", "photoreal-skin"],
      customFlavors: ["冷白瓷肌柔焦磨皮", "真实电影实拍质感"],
    });
    assert.ok(prev.prompt.includes("美术风格（真人写实）"));
    assert.ok(!prev.prompt.includes("次表面散射（SSS）"));
  } finally {
    setDynamicStudioParts(null);
  }

  // 5. DB normalization on recipe & part creation
  const dataDir = makeTempDir("jingji-realism-");
  const app = await createApp({ mode: "local", port: 0, dataDir, skipDotEnv: true });
  try {
    const { url } = await app.start();
    const recRes = await reqJson(url, "/api/v1/prompts/admin/recipes", {
      method: "POST",
      body: {
        subjectType: "scene",
        labelZh: "测试电影写实场景",
        theme: "现代都市",
        style: "电影写实",
        previewImageId: "asset:multiview-scene-hero.webp",
        status: "published",
      },
    });
    assert.equal(recRes.status, 201);
    assert.equal(recRes.data.data.style, "真人写实", "DB createRecipe must normalize 电影写实 -> 真人写实");

    const prtRes = await reqJson(url, "/api/v1/prompts/admin/parts/batch", {
      method: "POST",
      body: {
        items: [
          {
            subjectType: "monster",
            slotKey: "surface",
            shortLabel: "实拍龙鳞测试",
            description: "真实粗糙玄武岩黑曜龙鳞与物理接触影",
            theme: "西方奇幻",
            style: "真人写实电影级VFX",
          },
        ],
      },
    });
    assert.equal(prtRes.status, 200);
    const listParts = await reqJson(url, "/api/v1/prompts/parts");
    const savedMonsterPart = listParts.data.data.monster?.surface?.find((p) => p.shortLabel === "实拍龙鳞测试");
    assert.equal(savedMonsterPart?.style, "真人写实", "DB insertPartsBatch must normalize 真人写实电影级VFX -> 真人写实");
  } finally {
    await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
test("AI cross-style master recipe translation & automatic realism compliance audit", async () => {
  const {
    auditPromptStyleCompliance,
    sanitizePromptForRealismFallback,
    filterMasterRecipes,
    shortlistRecipesForAiDraft,
    buildAiDraftBlueprint,
  } = await import("../public/studio-logic.js");

  // 1. auditPromptStyleCompliance detects affirmative CG/BJD leaks & ignores negations
  const dirtyText = "古风仙侠女性角色，冷白瓷肌柔焦磨皮，伪BJD高折叠脸模，次表面散射 SSS 与四档 PBR 反光阶梯，青瓷金缮玉佩。";
  const dirtyAudit = auditPromptStyleCompliance(dirtyText, "真人写实");
  assert.equal(dirtyAudit.ok, false);
  assert.ok(dirtyAudit.violations.length >= 3, "Must flag BJD/冷白瓷肌/SSS/PBR violations");
  assert.equal(dirtyAudit.missingAnchor, true, "Must flag missing live-action photography anchor");

  const cleanText =
    "真人实拍摄影定妆照，85mm 中画幅人像定焦镜头，真实演员自然肤质毛孔与真实发丝光泽，绝非BJD人偶或冷白瓷肌磨皮，素青真丝交领长衫配手工金缮青瓷玉佩，自然柔光。";
  const cleanAudit = auditPromptStyleCompliance(cleanText, "真人写实");
  assert.equal(cleanAudit.ok, true, "Negated guard wording + photoreal anchor must pass compliance audit");
  assert.deepEqual(cleanAudit.violations, []);

  // 2. Deterministic sanitizer cleans dirty prompt so re-audit passes
  const sanitized = sanitizePromptForRealismFallback(dirtyText);
  const reAudit = auditPromptStyleCompliance(sanitized, "真人写实");
  assert.equal(reAudit.ok, true, `Sanitized prompt must pass realism audit, got: ${JSON.stringify(reAudit)}`);
  assert.deepEqual(reAudit.violations, []);

  // 3. filterMasterRecipes & shortlistRecipesForAiDraft with allowCrossStyle=true
  const recipes = [
    {
      id: "r-guoman",
      slug: "r-guoman",
      subjectType: "character",
      labelZh: "青瓷金缮 · 雾瓷国漫",
      theme: "古风仙侠",
      style: "半写实国漫",
      contrastFormula: "冷白青瓷 × 暖金金缮漆艺",
      palettePrompt: "60%月白青瓷 25%烟灰 10%金缮 5%朱砂",
      backdropPrompt: "低饱和烟青虚空影棚",
      customFlavors: ["冷白瓷肌柔焦磨皮", "手工金缮裂纹工艺"],
    },
    {
      id: "r-real",
      slug: "r-real",
      subjectType: "character",
      labelZh: "青竹实拍 · 电影定妆",
      theme: "古风仙侠",
      style: "真人写实",
      contrastFormula: "粗麻竹青 × 哑光乌铁",
      palettePrompt: "60%竹青 25%深墨 10%旧铜 5%霜白",
      backdropPrompt: "自然雨雾山林棚拍光",
      customFlavors: ["85mm 中画幅电影实拍"],
    },
  ];
  const filteredCross = filterMasterRecipes(recipes, {
    theme: "古风仙侠",
    style: "真人写实",
    allowCrossStyle: true,
  });
  assert.equal(filteredCross.items.length, 2, "allowCrossStyle=true must keep cross-style recipes accessible");
  assert.equal(filteredCross.items[0].id, "r-real", "Native 真人写实 recipe must rank first");
  assert.equal(filteredCross.items[1].id, "r-guoman", "Cross-style recipe must rank after native recipes");
  assert.equal(filteredCross.exactNativeCount, 1);
  assert.equal(filteredCross.crossStyleCount, 1);

  const shortlisted = shortlistRecipesForAiDraft({
    recipes,
    subjectType: "character",
    theme: "古风仙侠",
    style: "真人写实",
    goal: "青瓷金缮剑女",
    limit: 4,
    allowCrossStyle: true,
  });
  assert.equal(shortlisted.length, 2);
  assert.equal(shortlisted[0].id, "r-real", "Native style must rank first in AI shortlist");
  assert.equal(shortlisted[1].id, "r-guoman");
  assert.equal(shortlisted[1].crossStyle, true, "Cross-style shortlist candidate must be marked crossStyle=true");

  // 4. buildAiDraftBlueprint injects cross-style translation directive for 1 or multiple recipes
  const crossBp = buildAiDraftBlueprint({
    subjectType: "character",
    layoutId: "character-sheet",
    theme: "古风仙侠",
    gender: "女",
    style: "真人写实",
    selectedRecipes: [recipes[0]],
    goal: "清冷女剑修",
    count: 2,
  });
  assert.ok(crossBp.includes("跨画风强制转译指令（最高优先级）"), "Blueprint must inject cross-style directive");
  assert.ok(crossBp.includes("青瓷金缮 · 雾瓷国漫") && crossBp.includes("冷白青瓷 × 暖金金缮漆艺"));
  assert.ok(crossBp.includes("写实材质铁律"), "Blueprint must retain realism enforcement rule");

  // 5. End-to-end backend agent_goal_generate compliance audit + auto-rewrite + deterministic fallback
  const dataDir = makeTempDir("jingji-cross-audit-");
  let llmCalls = 0;
  const fakeFetch = async (url, init) => {
    const u = String(url);
    if (u.endsWith("/chat/completions")) {
      llmCalls += 1;
      const body = JSON.parse(String(init?.body || "{}"));
      const sysTxt = String(body?.messages?.[0]?.content || "");
      if (sysTxt.includes("画风材质纠偏")) {
        // First rewrite succeeds cleanly; second intentionally fails rewrite to prove deterministic safety fallback!
        const userTxt = String(body?.messages?.[1]?.content || "");
        const content = userTxt.includes("方案乙")
          ? "方案乙古风女侠，仍残留BJD人偶与冷白瓷肌柔焦磨皮，青瓷金缮玉佩。"
          : "真人实拍摄影定妆照，85mm 电影镜头捕捉真实演员自然肤质毛孔与发丝，素青真丝交领长衫搭配手工金缮青瓷玉佩，真实柔光物理阴影。";
        return new Response(
          JSON.stringify({ choices: [{ message: { content } }] }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      // Initial draft returns 2 dirty variants violating 真人写实
      const draftReply = [
        "标题：青瓷金缮女侠",
        "方案甲古风女侠，冷白瓷肌柔焦磨皮，伪BJD高折叠脸模，次表面散射 SSS 与四档 PBR 反光阶梯，青瓷金缮玉佩。",
        "===VARIANT===",
        "标题：烟雨金缮剑客",
        "方案乙古风女侠，BJD人偶五官，冷白瓷肌与国漫3D渲染质感，青瓷金缮长衫。",
      ].join("\n");
      return new Response(
        JSON.stringify({ choices: [{ message: { content: draftReply } }] }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    return new Response("not found", { status: 404 });
  };

  const app = await createApp({ mode: "local", port: 0, dataDir, skipDotEnv: true, fetchImpl: fakeFetch });
  try {
    const { url } = await app.start();
    const saveAi = await reqJson(url, "/api/v1/prompts/admin/ai-config", {
      method: "PUT",
      body: { apiKey: "sk-test-cross-audit-key", chatModelId: "gpt-5.4" },
    });
    assert.equal(saveAi.status, 200);

    const submitRes = await reqJson(url, "/api/v1/prompts/tasks/agent", {
      method: "POST",
      body: {
        idempotencyKey: "cross-style-audit-test-1",
        mode: "agent_goal_generate",
        prompt: crossBp,
        goal: "清冷女剑修",
        count: 2,
        autoRun: true,
      },
    });
    assert.equal(submitRes.status, 202);
    const jobId = submitRes.data.data.jobs[0].id;

    let finalJob = submitRes.data.data.jobs[0];
    const deadline = Date.now() + 8000;
    while (finalJob.status !== "succeeded" && finalJob.status !== "failed" && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 40));
      const poll = await reqJson(url, `/api/v1/prompts/tasks/${jobId}`);
      finalJob = poll.data.data || poll.data.job || finalJob;
    }
    assert.equal(finalJob.status, "succeeded", `Agent task failed: ${JSON.stringify(finalJob.error)}`);
    assert.ok(llmCalls >= 3, `Expected 1 draft call + 2 rewrite audit calls, got ${llmCalls}`);
    assert.equal(finalJob.output?.styleAudit?.targetStyle, "真人写实");
    assert.equal(finalJob.output?.styleAudit?.checked, true);
    assert.equal(finalJob.output?.styleAudit?.autoFixedCount, 2, "Both dirty variants must be auto-fixed");
    assert.deepEqual(finalJob.output?.styleAudit?.remainingViolations, [], "Zero violations may remain after audit+fallback");
    assert.equal(finalJob.output?.variantItems?.length, 2);
    for (const v of finalJob.output.variantItems) {
      const check = auditPromptStyleCompliance(v.prompt, "真人写实");
      assert.equal(check.ok, true, `Final variant must pass compliance audit: ${v.prompt}`);
    }

    // 6. distillRecipe must NOT misclassify a photorealistic prompt (like 黛金凤仪) as 半写实国漫
    const distillCaptured = [];
    const distillFetch = async (u, init) => {
      if (String(u).endsWith("/chat/completions")) {
        const body = JSON.parse(String(init?.body || "{}"));
        distillCaptured.push(String(body?.messages?.[0]?.content || ""));
        // Simulate an LLM mistakenly guessing 半写实国漫 + CG flavorIds because of "古风仙侠"
        const fakeRecipeJson = JSON.stringify({
          labelZh: "绛金凤缎 · 宫仪华章",
          labelEn: "Crimson Gold Phoenix Silk",
          badgeZh: "宫仪实拍",
          badgeEn: "Imperial Real",
          contrastFormula: "深黛紫织金缎面 × 四档PBR反光阶梯 × 柔光棚拍氛围",
          theme: "古风仙侠",
          style: "半写实国漫",
          layoutId: "character-sheet",
          backdropId: "light-studio",
          backdropPrompt: "柔和均匀棚拍柔光，无杂物背景",
          motifId: "",
          paletteId: "",
          flavorIds: ["oriental-xianxia-beauty", "top-cg-render", "fine-skin-sss", "pbr-reflectivity-ladder"],
          customFlavors: ["深黛紫缎面暗金凤纹", "冷白细腻皮肤毛孔可见", "四档PBR反光阶梯"],
          paletteSwatches: ["#2F1F3A", "#C7A45C", "#1E1626", "#9E3A47", "#E6D5B8"],
          palettePrompt: "主辅色盘「绛金凤仪」：60%深黛紫，25%薄纱烟紫，10%暗金织纹，5%点翠鎏金",
          suitability: { level: "high", reason: "材质色盘体系完整" },
        });
        return new Response(
          JSON.stringify({ choices: [{ message: { content: fakeRecipeJson } }] }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("not found", { status: 404 });
    };
    const dataDir2 = makeTempDir("jingji-distill-real-");
    const app2 = await createApp({ mode: "local", port: 0, dataDir: dataDir2, skipDotEnv: true, fetchImpl: distillFetch });
    try {
      const { url: url2 } = await app2.start();
      await reqJson(url2, "/api/v1/prompts/admin/ai-config", {
        method: "PUT",
        body: { apiKey: "sk-distill-real-key", chatModelId: "gpt-5.4" },
      });

      // 6a. Auto-detect mode on 黛金凤仪 prompt (mentions 保留真实毛孔与细微绒感, no preferredStyle) -> MUST override to 真人写实 & upgrade flavorIds!
      const autoRes = await reqJson(url2, "/api/v1/prompts/admin/recipes/distill", {
        method: "POST",
        body: {
          subjectType: "character",
          promptText: "深黛紫宫廷礼服，暗金凤纹，青年女子骨相清秀，肤色冷白且保留真实毛孔与细微绒感，仙侠贵胄感，柔和均匀棚拍柔光。",
          enableVision: false,
        },
      });
      assert.equal(autoRes.status, 200);
      const rAuto = autoRes.data.data.recipe;
      assert.equal(rAuto.style, "真人写实", "Photorealistic prompt with 真实毛孔 must override LLM 半写实国漫 misclassification");
      assert.ok(rAuto.flavorIds.includes("photoreal-85mm") && rAuto.flavorIds.includes("photoreal-skin") && rAuto.flavorIds.includes("photoreal-fabric-light"));
      assert.ok(!rAuto.flavorIds.includes("top-cg-render") && !rAuto.flavorIds.includes("fine-skin-sss") && !rAuto.flavorIds.includes("pbr-reflectivity-ladder"));
      assert.ok(!rAuto.customFlavors.some((f) => /PBR/i.test(f)), "PBR custom flavor must be stripped for 真人写实");
      assert.ok(!/PBR/i.test(rAuto.contrastFormula), "PBR wording in contrastFormula must be sanitized for 真人写实");

      // 6b. Explicit preferredStyle="真人写实" (from catalog entry metadata) -> MUST lock 真人写实 even without pore wording
      const prefRes = await reqJson(url2, "/api/v1/prompts/admin/recipes/distill", {
        method: "POST",
        body: {
          subjectType: "character",
          preferredStyle: "真人写实",
          preferredTheme: "古风仙侠",
          promptText: "深黛紫宫廷礼服，暗金凤纹，仙侠贵胄感，柔和均匀棚拍柔光。",
          enableVision: false,
        },
      });
      assert.equal(prefRes.status, 200);
      assert.equal(prefRes.data.data.recipe.style, "真人写实", "preferredStyle must lock distilled recipe style");
      assert.ok(distillCaptured[1].includes("画风锁定指令"), "preferredStyle must inject style lock instruction into LLM prompt");

      // 6c. DB updateRecipe switching style 半写实国漫 -> 真人写实 must automatically harmonize CG flavorIds & customFlavors
      const created = await reqJson(url2, "/api/v1/prompts/admin/recipes", {
        method: "POST",
        body: {
          subjectType: "character",
          labelZh: "待切画风配方",
          theme: "古风仙侠",
          style: "半写实国漫",
          flavorIds: ["top-cg-render", "fine-skin-sss", "pbr-reflectivity-ladder", "bjd-features"],
          customFlavors: ["深黛紫织金缎面", "冷白瓷肌柔焦磨皮"],
          status: "pending",
        },
      });
      assert.equal(created.status, 201);
      const patched = await reqJson(url2, `/api/v1/prompts/admin/recipes/${created.data.data.id}`, {
        method: "PATCH",
        body: { style: "真人写实" },
      });
      assert.equal(patched.status, 200);
      assert.equal(patched.data.data.style, "真人写实");
      assert.deepEqual(
        patched.data.data.flavorIds.sort(),
        ["photoreal-85mm", "photoreal-fabric-light", "photoreal-skin"],
        "Switching recipe style to 真人写实 must upgrade CG flavorIds and drop bjd-features"
      );
      assert.deepEqual(patched.data.data.customFlavors, ["深黛紫织金缎面"], "Switching recipe style to 真人写实 must strip 冷白瓷肌柔焦磨皮");

      // 6d. Monster 灵体机关 preview prompt must NOT force devil wings/horns or human pretty-boy face
      const { buildRecipePreviewPrompt } = await import("../server/ai.mjs");
      const tvPrev = buildRecipePreviewPrompt({
        subjectType: "monster",
        labelZh: "裂屏幽芯",
        theme: "现代怪谈",
        style: "半写实国漫",
        bodyType: "灵体机关",
        sizeTier: "普通小怪",
        layoutId: "monster-three",
        customFlavors: ["裂纹故障屏面浮现模糊人脸残影", "半透明黑釉叠磨砂金属表皮"],
      });
      assert.ok(tvPrev.prompt.includes("灵体机关"));
      assert.ok(tvPrev.prompt.includes("绝不凭空添加恶魔双翼与龙角"), "灵体机关 preview must guard against forced wings/horns");
      assert.ok(!tvPrev.prompt.includes("双翼微张不遮挡躯干轮廓，尾巴自然舒展"), "monster-three layout must keep wings/tails conditional");
    } finally {
      await app2.close();
      fs.rmSync(dataDir2, { recursive: true, force: true });
    }

    // 7. extractParts style safeguards: 国漫 3D never becomes 3D 卡通; 噪纹电视灵 keeps sourceStyle 半写实国漫; 黛金凤仪 keeps 真人写实 & strips PBR
    const extractFetch = async (u, init) => {
      if (String(u).endsWith("/chat/completions")) {
        const body = JSON.parse(String(init?.body || "{}"));
        const userTxt = String(body?.messages?.[1]?.content || "");
        if (userTxt.includes("国漫 3D")) {
          return new Response(
            JSON.stringify({
              choices: [
                {
                  message: {
                    content: JSON.stringify([
                      { slotKey: "architecture", shortLabel: "云崖仙庭", description: "倚在云端崖壁上的蓝瓦回廊仙门庭院", theme: "古风仙侠", sceneType: "建筑殿堂", sceneTime: "晴朗日间", style: "3D 卡通" },
                    ]),
                  },
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        if (userTxt.includes("黑曜石般的方形头颅")) {
          return new Response(
            JSON.stringify({
              choices: [
                {
                  message: {
                    content: JSON.stringify([
                      { slotKey: "head", shortLabel: "裂纹屏面头", description: "黑曜石方形头颅裂缝中溢出失真霓虹噪点，屏面浮着模糊人脸残影", theme: "现代怪谈", bodyType: "灵体机关", sizeTier: "普通小怪", style: "真人写实" },
                    ]),
                  },
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify([
                    { slotKey: "surface", shortLabel: "深黛紫缎面", description: "深黛紫真丝缎面配四档 PBR 反光阶梯", theme: "古风仙侠", gender: "女", style: "半写实国漫" },
                  ]),
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("not found", { status: 404 });
    };
    const dataDir3 = makeTempDir("jingji-extract-style-");
    const app3 = await createApp({ mode: "local", port: 0, dataDir: dataDir3, skipDotEnv: true, fetchImpl: extractFetch });
    try {
      const { url: url3 } = await app3.start();
      await reqJson(url3, "/api/v1/prompts/admin/ai-config", {
        method: "PUT",
        body: { apiKey: "sk-extract-style-key", chatModelId: "gpt-5.4" },
      });
      const rScene = await reqJson(url3, "/api/v1/prompts/admin/parts/extract", {
        method: "POST",
        body: { subjectType: "scene", promptText: "国漫 3D 仙侠建筑空镜，蓝瓦回廊围住翠水池。", sourceStyle: "半写实国漫" },
      });
      assert.equal(rScene.status, 200);
      assert.equal(rScene.data.data.items[0].style, "半写实国漫", "Explicit 国漫 3D scene must never be misclassified as 3D 卡通");

      const rMonster = await reqJson(url3, "/api/v1/prompts/admin/parts/extract", {
        method: "POST",
        body: { subjectType: "monster", promptText: "黑曜石般的方形头颅裂缝中溢出失真霓虹噪点，柔和均匀棚拍光。", sourceStyle: "半写实国漫" },
      });
      assert.equal(rMonster.status, 200);
      assert.equal(rMonster.data.data.items[0].style, "半写实国漫", "Monster without photoreal cues must preserve sourceStyle 半写实国漫");
      assert.equal(rMonster.data.data.items[0].slotKey, "head");
      assert.equal(rMonster.data.data.items[0].bodyType, "灵体机关");

      const rReal = await reqJson(url3, "/api/v1/prompts/admin/parts/extract", {
        method: "POST",
        body: { subjectType: "character", promptText: "深黛紫宫廷礼服，青年女子保留真实毛孔与细微绒感。", sourceStyle: "真人写实" },
      });
      assert.equal(rReal.status, 200);
      assert.equal(rReal.data.data.items[0].style, "真人写实", "Photorealistic character extract must enforce 真人写实");
      assert.ok(!/PBR/i.test(rReal.data.data.items[0].description), "PBR hallucination in 真人写实 extracted part must be sanitized");
    } finally {
      await app3.close();
      fs.rmSync(dataDir3, { recursive: true, force: true });
    }

    // 8. Stress-test regression guards: callLlm empty-response retry, monster bodyType beast-vs-humanoid guard, and CG customFlavor photoreal leak cleanup
    let emptyOnceRemaining = 1;
    const guardFetch = async (u, init) => {
      if (String(u).endsWith("/chat/completions")) {
        if (emptyOnceRemaining > 0) {
          emptyOnceRemaining -= 1;
          return new Response(JSON.stringify({ choices: [{ message: { content: "" } }] }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    labelZh: "冰晶雕翎 · 寒祇奇幻",
                    labelEn: "Frost Griffin",
                    badgeZh: "冰晶雕翎",
                    badgeEn: "Frost",
                    contrastFormula: "冰晶多棱折射 × 霜羽鳞甲层叠 × 极地天光冷辉",
                    theme: "西方奇幻",
                    style: "半写实国漫",
                    layoutId: "monster-hero-keyart",
                    backdropId: "dark-ink",
                    backdropPrompt: "极地冰穹冷青雾光底调。",
                    flavorIds: [],
                    customFlavors: [
                      "冰晶多棱折射通透质感",
                      "电影实拍摄影光学景深与真实物理材质反光，霜羽边缘冷白勾边",
                      "四档PBR反光阶梯区分晶羽与深灰鳞甲",
                    ],
                    paletteSwatches: ["#D8ECFA", "#6BA5D8", "#182436", "#F4F9FC", "#3D5A80"],
                    palettePrompt: "主辅色盘「冰霜雕翎」：60% 冰蓝霜白，25% 深灰鳞甲，10% 极光青，5% 冰晶高光。",
                    bodyType: "人形妖魔",
                    sizeTier: "巨型BOSS",
                    suitability: { level: "high", reason: "材质光影完整" },
                  }),
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("not found", { status: 404 });
    };
    const dataDir4 = makeTempDir("jingji-distill-guards-");
    const app4 = await createApp({ mode: "local", port: 0, dataDir: dataDir4, skipDotEnv: true, fetchImpl: guardFetch });
    try {
      const { url: url4 } = await app4.start();
      await reqJson(url4, "/api/v1/prompts/admin/ai-config", {
        method: "PUT",
        body: { apiKey: "sk-guard-key", chatModelId: "anthropic/claude-sonnet-5.5" },
      });
      const griffinDistill = await reqJson(url4, "/api/v1/prompts/admin/recipes/distill", {
        method: "POST",
        body: {
          subjectType: "monster",
          promptText: "狮身鹰首的异兽，头生多支冰晶角，蓝白羽毛如霜雪飘逸，双翼展开如冰刃，躯干覆深灰鳞甲，姿态威严如神祇。",
          sourceStyleHint: "半写实国漫",
        },
      });
      assert.equal(griffinDistill.status, 200, "callLlm must automatically retry once on transient empty response");
      assert.equal(emptyOnceRemaining, 0, "Retry path must have consumed the simulated empty response");
      assert.equal(
        griffinDistill.data.data.recipe.bodyType,
        "飞翼龙禽",
        "Winged griffin misclassified by LLM as 人形妖魔 must be auto-corrected to 飞翼龙禽"
      );
      assert.ok(
        !griffinDistill.data.data.recipe.customFlavors.some((f) => /电影实拍摄影|实拍摄影光学|85mm\s*棚拍/.test(f)),
        "半写实国漫 customFlavors must rewrite leaked photoreal optical boilerplate"
      );

      // 8b. Truncated reasoning response (finish_reason=length) auto-retries with higher max_tokens, plus text-only 国漫 3D & mantis/lamp bodyType guards
      let truncRemaining = 1;
      let retryMaxTokensSeen = 0;
      const edgeGuardFetch = async (u, init) => {
        if (String(u).endsWith("/chat/completions")) {
          const body = JSON.parse(String(init?.body || "{}"));
          const userTxt = String(body?.messages?.[1]?.content || "");
          if (userTxt.includes("TRUNCATE_ME")) {
            if (truncRemaining > 0) {
              truncRemaining -= 1;
              return new Response(
                JSON.stringify({ choices: [{ finish_reason: "length", message: { content: "[{\"slotKey\":\"hair\",\"shortLabel\":\"未完" } }] }),
                { status: 200, headers: { "Content-Type": "application/json" } }
              );
            }
            retryMaxTokensSeen = Number(body.max_tokens || 0);
            return new Response(
              JSON.stringify({
                choices: [
                  {
                    finish_reason: "stop",
                    message: {
                      content: JSON.stringify([
                        { slotKey: "hair", shortLabel: "金发精灵编发", description: "香槟浅金色直发垂至腰际，双侧耳际编出极细精灵小辫。", theme: "西方奇幻", gender: "女", ageBands: ["青年"], style: "半写实国漫" },
                      ]),
                    },
                  },
                ],
              }),
              { status: 200, headers: { "Content-Type": "application/json" } }
            );
          }
          if (userTxt.includes("横版国漫 3D")) {
            return new Response(
              JSON.stringify({
                choices: [
                  {
                    finish_reason: "stop",
                    message: {
                      content: JSON.stringify({
                        labelZh: "寒岩悬阁 · 阴天云海",
                        labelEn: "Cloud Sanctum",
                        badgeZh: "悬阁云海",
                        badgeEn: "Sanctum",
                        contrastFormula: "冷灰岩壁 × 层叠灰瓦飞檐 × 阴天云海散射光",
                        theme: "古风仙侠",
                        style: "真人写实",
                        layoutId: "scene-wide-hero",
                        backdropId: "dark-ink",
                        backdropPrompt: "阴天云海漫射冷灰光。",
                        flavorIds: [],
                        customFlavors: ["冷灰岩层风蚀肌理", "深灰瓦顶层叠飞檐剪影", "阴天云海高空漫射低反差"],
                        paletteSwatches: ["#5C6A79", "#2F3842", "#C7D2DC", "#8FA1B3", "#1A2027"],
                        palettePrompt: "主辅色盘「寒岩云灰」：60% 冷蓝灰岩，25% 深灰瓦顶，10% 云雾灰白，5% 暗墨压底。",
                      }),
                    },
                  },
                ],
              }),
              { status: 200, headers: { "Content-Type": "application/json" } }
            );
          }
          const isLamp = userTxt.includes("路灯柱");
          return new Response(
            JSON.stringify({
              choices: [
                {
                  finish_reason: "stop",
                  message: {
                    content: JSON.stringify({
                      labelZh: isLamp ? "铸铁雾灯 · 锈械夜巡" : "锈甲晶翼 · 械生异兽",
                      labelEn: "Automaton",
                      badgeZh: "机关怪谈",
                      badgeEn: "Mecha",
                      contrastFormula: "氧化铸铁 × 铆接齿轮结构 × 昏黄冷灰光",
                      theme: isLamp ? "现代怪谈" : "科幻废土",
                      style: "半写实国漫",
                      layoutId: "monster-three",
                      backdropId: "neutral-gray",
                      backdropPrompt: "浅灰影棚漫射光。",
                      flavorIds: [],
                      customFlavors: ["斑驳铸铁与烟垢肌理", "铆接齿轮外翻关节结构", "冷灰漫射柔光层次"],
                      paletteSwatches: ["#3B3E42", "#6C5B4B", "#D9A441", "#A8B0B8", "#1B1D20"],
                      palettePrompt: "主辅色盘「锈铁雾灯」：60% 铸铁深灰，25% 锈褐，10% 浅灰，5% 昏黄灯芯。",
                      bodyType: "人形妖魔",
                      sizeTier: "精英坐骑",
                    }),
                  },
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        return new Response("not found", { status: 404 });
      };
      const dataDir5 = makeTempDir("jingji-edge-guards-");
      const app5 = await createApp({ mode: "local", port: 0, dataDir: dataDir5, skipDotEnv: true, fetchImpl: edgeGuardFetch });
      try {
        const { url: url5 } = await app5.start();
        await reqJson(url5, "/api/v1/prompts/admin/ai-config", {
          method: "PUT",
          body: { apiKey: "sk-edge-key", chatModelId: "anthropic/claude-sonnet-5.5" },
        });
        const truncRes = await reqJson(url5, "/api/v1/prompts/admin/parts/extract", {
          method: "POST",
          body: { subjectType: "character", promptText: "TRUNCATE_ME 香槟金长发精灵秘术法师超长典藏设定集。" },
        });
        assert.equal(truncRes.status, 200, "finish_reason=length must auto-retry with larger max_tokens and succeed");
        assert.equal(truncRemaining, 0);
        assert.equal(retryMaxTokensSeen, 16384, "Retry on length truncation must expand max_tokens to 16384");

        const sceneTextOnly = await reqJson(url5, "/api/v1/prompts/admin/recipes/distill", {
          method: "POST",
          body: {
            subjectType: "scene",
            promptText: "横版国漫 3D 仙侠空镜。云海中最高的一座浮峰承托宗门主殿，深灰瓦顶与层叠飞檐在阴天中有清晰剪影。",
            enableVision: false,
            sourceStyleHint: "半写实国漫",
          },
        });
        assert.equal(sceneTextOnly.status, 200);
        assert.equal(sceneTextOnly.data.data.recipe.style, "半写实国漫", "Text-only 国漫 3D scene must never drift to 真人写实");

        const mantisRes = await reqJson(url5, "/api/v1/prompts/admin/recipes/distill", {
          method: "POST",
          body: {
            subjectType: "monster",
            promptText: "金属共生的外星巨型镰刀螳螂，复眼深琥珀色，前肢镰刃异常巨大，胸腹甲壳与活体肌群无缝融合。",
            enableVision: false,
          },
        });
        assert.equal(mantisRes.data.data.recipe.bodyType, "水族蛇虫", "Mantis insect monster misclassified as 人形妖魔 must auto-correct to 水族蛇虫");

        const lampRes = await reqJson(url5, "/api/v1/prompts/admin/recipes/distill", {
          method: "POST",
          body: {
            subjectType: "monster",
            promptText: "身躯由老旧路灯柱与浓稠黑雾凝成，头部是倾斜的灯罩状骨腔，内部是一团缓慢旋转的昏黄核心。",
            enableVision: false,
          },
        });
        assert.equal(lampRes.data.data.recipe.bodyType, "灵体机关", "Streetlamp automaton misclassified as 人形妖魔 must auto-correct to 灵体机关");
      } finally {
        await app5.close();
        fs.rmSync(dataDir5, { recursive: true, force: true });
      }
    } finally {
      await app4.close();
      fs.rmSync(dataDir4, { recursive: true, force: true });
    }
  } finally {
    await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test("online-only product intro assets, HTTP Range 206 streaming, contact session payload & local mode isolation", async () => {
  const onlineDir = makeTempDir("jingji-v2-online-intro-");
  const localDir = makeTempDir("jingji-v2-local-intro-");
  const onlineApp = await createApp({
    mode: "online",
    port: 0,
    dataDir: onlineDir,
    skipDotEnv: true,
    supportEmail: "help@demo.cn",
  });
  const localApp = await createApp({
    mode: "local",
    port: 0,
    dataDir: localDir,
    skipDotEnv: true,
  });

  try {
    const { url: onlineUrl } = await onlineApp.start();
    const { url: localUrl } = await localApp.start();

    // 1. Removed contact metadata and QR asset are unavailable
    const onlineSess = await reqJson(onlineUrl, "/api/v1/account/session");
    assert.equal(onlineSess.status, 200);
    assert.equal(onlineSess.data.data.mode, "online");
    assert.equal(onlineSess.data.data.contact, undefined);
    assert.equal((await fetch(`${onlineUrl}/assets/online/contact-qq.png`)).status, 404);

    // 2. Online mode serves MP4 with Accept-Ranges and HTTP 206 Partial Content
    const headRes = await fetch(`${onlineUrl}/assets/online/jingji-demo.mp4`, { method: "HEAD" });
    assert.equal(headRes.status, 200);
    assert.equal(headRes.headers.get("content-type"), "video/mp4");
    assert.equal(headRes.headers.get("accept-ranges"), "bytes");
    const totalLen = Number(headRes.headers.get("content-length") || 0);
    assert.ok(totalLen > 1024 * 1024, `Demo MP4 must be served with valid size, got ${totalLen}`);

    const rangeRes = await fetch(`${onlineUrl}/assets/online/jingji-demo.mp4`, {
      headers: { Range: "bytes=0-1023" },
    });
    assert.equal(rangeRes.status, 206);
    assert.equal(rangeRes.headers.get("content-range"), `bytes 0-1023/${totalLen}`);
    assert.equal(rangeRes.headers.get("content-length"), "1024");
    const chunk = Buffer.from(await rangeRes.arrayBuffer());
    assert.equal(chunk.byteLength, 1024);

    const badRangeRes = await fetch(`${onlineUrl}/assets/online/jingji-demo.mp4`, {
      headers: { Range: `bytes=${totalLen + 100}-${totalLen + 200}` },
    });
    assert.equal(badRangeRes.status, 416);

    for (const assetPath of [
      "/assets/online/jingji-demo-poster.webp",
    ]) {
      const r = await fetch(`${onlineUrl}${assetPath}`);
      assert.equal(r.status, 200, `${assetPath} must return 200 in online mode`);
      const buf = Buffer.from(await r.arrayBuffer());
      assert.ok(buf.byteLength > 1000, `${assetPath} must be non-empty`);
    }
    const removedWechatQr = await fetch(`${onlineUrl}/assets/online/contact-wechat.png`);
    assert.equal(removedWechatQr.status, 404, "Removed WeChat QR must return 404 in online mode");

    // 3. Local mode hides contact payload and returns 404 for online-only assets
    const localSess = await reqJson(localUrl, "/api/v1/account/session");
    assert.equal(localSess.status, 200);
    assert.equal(localSess.data.data.mode, "local");
    assert.equal(localSess.data.data.contact, undefined);

    const localMp4 = await fetch(`${localUrl}/assets/online/jingji-demo.mp4`);
    assert.equal(localMp4.status, 404, "Local mode must not serve online-only demo MP4");
    const localQr = await fetch(`${localUrl}/assets/online/contact-qq.png`);
    assert.equal(localQr.status, 404, "Local mode must not serve online-only contact QR");
  } finally {
    await onlineApp.close();
    await localApp.close();
    fs.rmSync(onlineDir, { recursive: true, force: true });
    fs.rmSync(localDir, { recursive: true, force: true });
  }
});

test("online mode: legacy trials, 10-image/1K & 20-AI quota, failure auto-refund, catalog/task isolation, 1-device cap & upgrade", async () => {
  const dataDir = makeTempDir("jingji-v2-trial-");
  const sentMails = [];
  const trace = {
    imageRequests: [],
    failNextImage: false,
    failNextLlm: false,
  };

  const mockFetch = async (url, init = {}) => {
    const target = String(url);
    if (target.endsWith("/chat/completions")) {
      if (trace.failNextLlm) {
        return new Response(JSON.stringify({ error: { message: "Mock upstream LLM failure" } }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: "精修后的测试提示词：白衣剑客立于云海古亭，高清电影质感。" } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    if (target.endsWith("/images/generations")) {
      const reqBody = JSON.parse(String(init?.body || "{}"));
      trace.imageRequests.push(reqBody);
      if (trace.failNextImage) {
        trace.failNextImage = false;
        return new Response(JSON.stringify({ error: { message: "Mock upstream image failure" } }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(
        JSON.stringify({
          id: "yir_job_trial_01",
          status: "succeeded",
          result: { files: [{ url: "https://gateway.yir.ai/v1/files/f_trial/content" }] },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    if (target.endsWith("/jobs/yir_job_trial_01")) {
      return new Response(
        JSON.stringify({
          id: "yir_job_trial_01",
          status: "succeeded",
          result: { files: [{ url: "https://gateway.yir.ai/v1/files/f_trial/content" }] },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    if (target.endsWith("/files/f_trial/content")) {
      return new Response(TINY_PNG, { status: 200, headers: { "Content-Type": "image/png" } });
    }
    return new Response("Not Found", { status: 404 });
  };

  const app = await createApp({
    mode: "online",
    port: 0,
    dataDir,
    skipDotEnv: true,
    adminEmails: "owner@example.cn",
    maxSessionsPerUser: 2,
    fetchImpl: mockFetch,
    mailTransport: async (mail) => {
      sentMails.push(mail);
    },
  });

  async function waitTaskDone(baseUrl, taskId, cookie) {
    for (let i = 0; i < 120; i++) {
      const r = await reqJson(baseUrl, `/api/v1/prompts/tasks/${encodeURIComponent(taskId)}`, { cookie });
      const job = r.data?.data;
      const st = job?.status;
      if (st && st !== "queued" && st !== "running") return job;
      await new Promise((res) => setTimeout(res, 50));
    }
    throw new Error(`Task ${taskId} did not finish in time`);
  }

  try {
    const { url } = await app.start();

    // 1. Admin logs in & configures Yir.ai key
    await reqJson(url, "/api/v1/account/email-otp/request", { method: "POST", body: { email: "owner@example.cn" } });
    const adminLogin = await reqJson(url, "/api/v1/account/email-otp/verify", {
      method: "POST",
      body: { email: "owner@example.cn", code: sentMails.at(-1).code },
    });
    assert.equal(adminLogin.status, 200);
    const adminCookie = adminLogin.cookie;
    const adminCsrf = adminLogin.data.data.csrf;

    const saveAi = await reqJson(url, "/api/v1/prompts/admin/ai-config", {
      method: "PUT",
      cookie: adminCookie,
      csrf: adminCsrf,
      body: {
        yirApiKey: "sk-test-admin-key",
        yirBaseUrl: "https://gateway.yir.ai/v1",
        apiKey: "sk-test-chat-key",
        baseUrl: "https://gateway.yir.ai/v1",
        chatModel: "gpt-4.1-mini",
      },
    });
    assert.equal(saveAi.status, 200);

    // Mark 1 seed entry guest_public and keep another private
    const allEntriesRes = await reqJson(url, "/api/v1/prompts/entries", { cookie: adminCookie });
    const allItems = allEntriesRes.data.data.items;
    assert.ok(allItems.length >= 2);
    const publicEntry = allItems[0];
    const privateEntry = allItems[1];
    await reqJson(url, "/api/v1/prompts/admin/entries/guest-public/batch", {
      method: "POST",
      cookie: adminCookie,
      csrf: adminCsrf,
      body: { entryIds: [publicEntry.id], guestPublic: true },
    });
    await reqJson(url, "/api/v1/prompts/admin/entries/guest-public/batch", {
      method: "POST",
      cookie: adminCookie,
      csrf: adminCsrf,
      body: { entryIds: [privateEntry.id], guestPublic: false },
    });

    // Admin creates an image task (trial user must NOT see this)
    const adminImg = await reqJson(url, "/api/v1/prompts/tasks/image", {
      method: "POST",
      cookie: adminCookie,
      csrf: adminCsrf,
      body: {
        idempotencyKey: "admin-task-1",
        modelKey: "gpt-2",
        items: [{ prompt: "管理员私有测试图", aspectRatio: "1:1", resolution: "2K" }],
        autoRun: true,
      },
    });
    assert.equal(adminImg.status, 202);
    const adminTaskId = adminImg.data.data.jobs[0].id;
    await waitTaskDone(url, adminTaskId, adminCookie);

    // An existing trial retains its remaining quota until expiry.
    const trialEmail = "prospect@example.cn";
    app.store.db.prepare(`INSERT INTO users(email, role, created_at, expires_at, trial_image_limit, trial_ai_limit)
                          VALUES (?, 'trial', ?, ?, ?, ?)`).run(trialEmail, Date.now(), Date.now() + 72 * 3600000, 2, 2);
    const tReq1 = await reqJson(url, "/api/v1/account/email-otp/request", {
      method: "POST",
      body: { email: trialEmail },
    });
    assert.equal(tReq1.data.data.needsInvite, false);
    const tVer1 = await reqJson(url, "/api/v1/account/email-otp/verify", {
      method: "POST",
      body: { email: trialEmail, code: sentMails.at(-1).code },
    });
    assert.equal(tVer1.status, 200);
    const trialCookie1 = tVer1.cookie;
    assert.equal(tVer1.data.data.user.role, "trial");
    assert.equal(tVer1.data.data.capabilities.canGenerate, true);
    assert.equal(tVer1.data.data.capabilities.canManage, false);
    assert.equal(tVer1.data.data.capabilities.isTrial, true);
    assert.equal(tVer1.data.data.capabilities.guestPublicCatalogOnly, true);
    assert.equal(tVer1.data.data.user.trialQuota.imageLimit, 2);
    assert.equal(tVer1.data.data.user.trialQuota.imagesRemaining, 2);
    assert.equal(tVer1.data.data.user.trialQuota.aiLimit, 2);
    const trialUserId = tVer1.data.data.user.id;

    // 4. Max-1-device eviction for trial user
    app.store.db.prepare("UPDATE email_otps SET created_at = created_at - 120000 WHERE email = ?").run(trialEmail);
    await reqJson(url, "/api/v1/account/email-otp/request", { method: "POST", body: { email: trialEmail } });
    const tVer2 = await reqJson(url, "/api/v1/account/email-otp/verify", {
      method: "POST",
      body: { email: trialEmail, code: sentMails.at(-1).code },
    });
    assert.equal(tVer2.status, 200);
    const trialCookie = tVer2.cookie;
    const trialCsrf = tVer2.data.data.csrf;
    const evictedCheck = await reqJson(url, "/api/v1/account/session", { cookie: trialCookie1 });
    assert.equal(evictedCheck.data.data.user, null, "Trial user device 1 must be evicted on device 2 login");

    // 5. Catalog, Yir balance, and task isolation
    const trialEntries = await reqJson(url, "/api/v1/prompts/entries", { cookie: trialCookie });
    assert.equal(trialEntries.status, 200);
    assert.ok(trialEntries.data.data.items.some((x) => x.id === publicEntry.id));
    assert.ok(!trialEntries.data.data.items.some((x) => x.id === privateEntry.id), "Private entry must be hidden from trial user");

    const privDetail = await reqJson(url, `/api/v1/prompts/entries/${encodeURIComponent(privateEntry.id)}`, {
      cookie: trialCookie,
    });
    assert.ok(privDetail.status === 403 || privDetail.status === 404, `Expected 403/404 for private entry, got ${privDetail.status}`);

    const balRes = await reqJson(url, "/api/v1/prompts/yir/balance", { cookie: trialCookie });
    assert.equal(balRes.status, 403, "Trial user must not see admin Yir balance");

    const trialTasksBefore = await reqJson(url, "/api/v1/prompts/tasks", { cookie: trialCookie });
    assert.equal(trialTasksBefore.data.data.items.length, 0, "Trial user must not see admin tasks");

    // 5b. Published Master Recipe preview media must be accessible (HTTP 200) to trial user
    const recipeMedia = app.store.upsertMedia({
      id: "med_trial_recipe_preview_01",
      filename: "med_trial_recipe_preview_01.png",
      thumbFilename: "med_trial_recipe_preview_01.png",
      mime: "image/png",
      sizeBytes: TINY_PNG.length,
      sha256: "trial_recipe_preview_sha_01",
      source: "upload",
    });
    fs.writeFileSync(path.join(dataDir, "media", "med_trial_recipe_preview_01.png"), TINY_PNG);
    app.store.createRecipe({
      subjectType: "character",
      labelZh: "试用可见大师配方",
      labelEn: "Trial Visible Recipe",
      theme: "古风仙侠",
      style: "半写实国漫",
      status: "published",
      previewImageId: recipeMedia.id,
      previewImageIds: [recipeMedia.id],
    });
    const recipeImgRes = await fetch(`${url}/api/media/${recipeMedia.id}`, { headers: { Cookie: trialCookie } });
    assert.equal(recipeImgRes.status, 200, "Trial user must be able to load published Master Recipe preview images");

    // 6. Image generation: 4K requested -> forced to 1K; quota decrements; generated media accessible
    const tImg1 = await reqJson(url, "/api/v1/prompts/tasks/image", {
      method: "POST",
      cookie: trialCookie,
      csrf: trialCsrf,
      body: {
        idempotencyKey: "trial-img-1",
        modelKey: "gpt-2",
        items: [{ prompt: "试用体验测试角色设定图", aspectRatio: "1:1", resolution: "4K" }],
        autoRun: true,
      },
    });
    assert.equal(tImg1.status, 202);
    assert.equal(tImg1.data.data.trialQuota.imagesUsed, 1);
    assert.equal(tImg1.data.data.trialQuota.imagesRemaining, 1);
    const tJob1 = await waitTaskDone(url, tImg1.data.data.jobs[0].id, trialCookie);
    assert.equal(tJob1.status, "succeeded");
    assert.equal(tJob1.params.resolution, "1K", "Trial image resolution must be locked to 1K");
    const mediaUrl = tJob1.output?.image?.url;
    assert.ok(mediaUrl);
    const mediaRes = await fetch(`${url}${mediaUrl}`, { headers: { Cookie: trialCookie } });
    assert.equal(mediaRes.status, 200, "Trial user must be able to view their own generated media");

    // 7. Failed image task auto-refunds quota
    trace.failNextImage = true;
    const tImgFail = await reqJson(url, "/api/v1/prompts/tasks/image", {
      method: "POST",
      cookie: trialCookie,
      csrf: trialCsrf,
      body: {
        idempotencyKey: "trial-img-fail",
        modelKey: "gpt-2",
        items: [{ prompt: "触发失败自动退还额度", aspectRatio: "1:1", resolution: "1K" }],
        autoRun: true,
      },
    });
    assert.equal(tImgFail.status, 202);
    assert.equal(tImgFail.data.data.trialQuota.imagesRemaining, 0);
    const failedJob = await waitTaskDone(url, tImgFail.data.data.jobs[0].id, trialCookie);
    assert.equal(failedJob.status, "failed");
    const afterRefundSess = await reqJson(url, "/api/v1/account/session", { cookie: trialCookie });
    assert.equal(afterRefundSess.data.data.user.trialQuota.imagesRemaining, 1, "Failed image task must auto-refund 1 quota");

    // 8. Exceeding remaining quota returns 403 TRIAL_QUOTA_EXCEEDED
    const overQuota = await reqJson(url, "/api/v1/prompts/tasks/image", {
      method: "POST",
      cookie: trialCookie,
      csrf: trialCsrf,
      body: {
        idempotencyKey: "trial-img-over",
        modelKey: "gpt-2",
        items: [
          { prompt: "超额图1", aspectRatio: "1:1", resolution: "1K" },
          { prompt: "超额图2", aspectRatio: "1:1", resolution: "1K" },
        ],
        autoRun: true,
      },
    });
    assert.equal(overQuota.status, 403);
    assert.equal(overQuota.data.code, "TRIAL_QUOTA_EXCEEDED");

    // 9. AI polish quota & failure auto-refund
    const tAi1 = await reqJson(url, "/api/v1/prompts/tasks/agent", {
      method: "POST",
      cookie: trialCookie,
      csrf: trialCsrf,
      body: { idempotencyKey: "trial-ai-1", mode: "agent_polish", prompt: "古风白衣剑客", autoRun: true },
    });
    assert.equal(tAi1.status, 202);
    assert.equal(tAi1.data.data.trialQuota.aiUsed, 1);
    const aiJob1 = await waitTaskDone(url, tAi1.data.data.jobs[0].id, trialCookie);
    assert.equal(aiJob1.status, "succeeded", `Expected aiJob1 succeeded, got ${aiJob1.status}: ${aiJob1.errorMessage}`);

    trace.failNextLlm = true;
    const tAiFail = await reqJson(url, "/api/v1/prompts/tasks/agent", {
      method: "POST",
      cookie: trialCookie,
      csrf: trialCsrf,
      body: { idempotencyKey: "trial-ai-fail", mode: "agent_polish", prompt: "失败退还AI额度", autoRun: true },
    });
    assert.equal(tAiFail.status, 202);
    const aiFailJob = await waitTaskDone(url, tAiFail.data.data.jobs[0].id, trialCookie);
    trace.failNextLlm = false;
    assert.equal(aiFailJob.status, "failed");
    const afterAiRefund = await reqJson(url, "/api/v1/account/session", { cookie: trialCookie });
    assert.equal(afterAiRefund.data.data.user.trialQuota.aiRemaining, 1, "Failed AI task must auto-refund 1 AI quota");

    // 11. Admin extends trial by +24h
    const beforeExp = afterAiRefund.data.data.user.expiresAt;
    const extRes = await reqJson(url, `/api/v1/admin/users/${encodeURIComponent(trialUserId)}`, {
      method: "PATCH",
      cookie: adminCookie,
      csrf: adminCsrf,
      body: { action: "extend", extraHours: 24 },
    });
    assert.equal(extRes.status, 200);
    assert.ok(extRes.data.data.user.expiresAt >= beforeExp + 23 * 3600 * 1000);

    // After the trial expires the same account can sign in as a regular member.
    app.store.db.prepare("UPDATE users SET expires_at = ? WHERE id = ?").run(Date.now() - 1000, trialUserId);
    app.store.db.prepare("UPDATE email_otps SET created_at = created_at - 120000 WHERE email = ?").run(trialEmail);
    await reqJson(url, "/api/v1/account/email-otp/request", { method: "POST", body: { email: trialEmail } });
    const upgraded = await reqJson(url, "/api/v1/account/email-otp/verify", {
      method: "POST",
      body: { email: trialEmail, code: sentMails.at(-1).code },
    });
    assert.equal(upgraded.status, 200);
    assert.equal(upgraded.data.data.user.role, "member");
    assert.equal(upgraded.data.data.user.expiresAt, 0);
    assert.equal(upgraded.data.data.capabilities.guestPublicCatalogOnly, false);
    const fullEntriesAfter = await reqJson(url, "/api/v1/prompts/entries", { cookie: upgraded.cookie });
    assert.ok(fullEntriesAfter.data.data.items.some((x) => x.id === privateEntry.id), "Upgraded member must see full catalog");
  } finally {
    await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test("collection planner API & cross-round avoidItems / plannedSlots blueprint", async () => {
  const { buildAiDraftBlueprint, buildCollectionAvoidList } = await import("../public/studio-logic.js");

  // 1. Unit assertions on buildCollectionAvoidList & buildAiDraftBlueprint
  const avoid = buildCollectionAvoidList(
    [{ title: "冰灰珍珠人鱼公主" }, { title: "樱雾琉璃花嫁" }, { title: "冰灰珍珠人鱼公主" }],
    ["黑金荆棘玫瑰"]
  );
  assert.deepEqual(avoid, ["黑金荆棘玫瑰", "冰灰珍珠人鱼公主", "樱雾琉璃花嫁"]);

  const bpAvoid = buildAiDraftBlueprint({
    subjectType: "character",
    layoutId: "character-breakdown",
    style: "半写实国漫",
    motifId: "rotate",
    paletteId: "rotate",
    count: 4,
    avoidItems: avoid,
  });
  assert.ok(bpAvoid.includes("跨轮防重约束"), "Normal 4-slot blueprint must include avoidItems constraint");
  assert.ok(bpAvoid.includes("冰灰珍珠人鱼公主"), "Blueprint must list existing titles to avoid");

  const bpPlanned = buildAiDraftBlueprint({
    subjectType: "character",
    layoutId: "character-breakdown",
    gender: "女",
    style: "半写实国漫",
    motifId: "rotate",
    paletteId: "rotate",
    count: 4,
    plannedSlots: [
      { title: "月光鸢尾花仙子", gender: "女", track: "梦幻高定", paletteName: "雾紫×银白", anchor: "吹制玻璃鸢尾花冠" },
      { title: "白狐雪衣谪仙公子", gender: "男", track: "东方瓷韵", paletteName: "月白×浅银", anchor: "雪狐轻绒领广袖道袍" },
    ],
  });
  assert.ok(bpPlanned.includes("指定合集企划逐条扩写清单"), "Planned blueprint must include ordered slot plan");
  assert.ok(bpPlanned.includes("月光鸢尾花仙子") && bpPlanned.includes("白狐雪衣谪仙公子"));
  assert.ok(!bpPlanned.includes("核心意象母题（批量自动轮换）"), "Planned slots must suppress generic rotate motif");
  assert.ok(!bpPlanned.includes("筛选条件：性别：女"), "Per-row mixed gender must override single Step 2 gender filter");

  // 2. Live HTTP /api/v1/prompts/ai/plan-collection tests (full plan + replace_one + bad JSON 502)
  const dataDir = makeTempDir("jingji-planner-api-");
  let llmMode = "ok";
  const llmPromptsSeen = [];
  const mockFetch = async (targetUrl, init = {}) => {
    if (String(targetUrl).endsWith("/chat/completions")) {
      const reqBody = JSON.parse(String(init?.body || "{}"));
      const userTxt = String(reqBody?.messages?.[1]?.content || "");
      llmPromptsSeen.push(userTxt);
      if (llmMode === "bad_json") {
        return new Response(
          JSON.stringify({ choices: [{ message: { content: "not valid json at all" } }] }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (userTxt.includes("被替换的原条目")) {
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    item: {
                      title: "青瓷釉色宋风少女",
                      gender: "女",
                      track: "东方瓷韵",
                      paletteName: "天青×月白",
                      paletteSwatches: ["#B9D3CE", "#F2F4F2", "#476A64"],
                      anchor: "天青罗纱宋制褙子配温润白玉细簪",
                    },
                  }),
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  collectionTitle: "收藏级 BJD · 8套高定企划",
                  items: [
                    { title: "冰灰珍珠人鱼公主", gender: "女", track: "重复应被滤除", paletteName: "冰灰", paletteSwatches: ["#DDE2EB", "#9EB0C7"], anchor: "重复标题过滤验证" },
                    { title: "月光鸢尾花仙子", gender: "女", track: "梦幻高定", paletteName: "雾紫×银白", paletteSwatches: ["#D7D4EC", "#8B84B8", "#3F3A61"], anchor: "透明玻璃鸢尾花冠配层叠雾紫轻纱" },
                    { title: "焦糖茶会洛可可", gender: "女", track: "梦幻高定", paletteName: "象牙白×焦糖", paletteSwatches: ["#F2E6D8", "#B98B63", "#5E422E"], anchor: "法式细折边蕾丝配焦糖丝带小茶帽" },
                    { title: "朱砂鎏金新中式花嫁", gender: "女", track: "东方瓷韵", paletteName: "暗朱红×鎏金", paletteSwatches: ["#B83B3B", "#C8A054", "#F0DDD6"], anchor: "暗朱红织金轻纱霞帔配微缩流苏发冠" },
                    { title: "白狐雪衣谪仙公子", gender: "男", track: "东方瓷韵", paletteName: "月白×霜银", paletteSwatches: ["#EEF1F6", "#B7C2D1", "#444C5C"], anchor: "雪狐轻绒领月白银纹广袖道袍露球形关节手腕" },
                  ],
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    throw new Error(`Unexpected fetch: ${targetUrl}`);
  };

  const app = await createApp({
    mode: "local",
    port: 0,
    dataDir,
    skipDotEnv: true,
    fetchImpl: mockFetch,
  });
  const { url: baseUrl } = await app.start();

  try {
    await reqJson(baseUrl, "/api/v1/prompts/admin/ai-config", {
      method: "PUT",
      body: { apiKey: "sk-llm-test-key", chatModelId: "openai/gpt-5.4" },
    });

    const fullRes = await reqJson(baseUrl, "/api/v1/prompts/ai/plan-collection", {
      method: "POST",
      body: {
        subjectType: "character",
        topic: "收藏级 BJD 娃娃高定",
        count: 8,
        ratio: "female_3_1",
        theme: "西方奇幻",
        style: "半写实国漫",
        recipeLabels: ["收藏级 BJD · 批量官图高定"],
        existingTitles: ["冰灰珍珠人鱼公主"],
      },
    });
    assert.equal(fullRes.status, 200);
    assert.equal(fullRes.data.data.mode, "full");
    assert.equal(fullRes.data.data.collectionTitle, "收藏级 BJD · 8套高定企划");
    assert.equal(fullRes.data.data.items.length, 4, "Duplicate existing title must be filtered out");
    assert.ok(!fullRes.data.data.items.some((x) => x.title === "冰灰珍珠人鱼公主"));
    assert.equal(fullRes.data.data.items[3].gender, "男");

    const swapRes = await reqJson(baseUrl, "/api/v1/prompts/ai/plan-collection", {
      method: "POST",
      body: {
        subjectType: "character",
        topic: "收藏级 BJD 娃娃高定",
        replaceIndex: 1,
        existingRows: fullRes.data.data.items,
        existingTitles: ["冰灰珍珠人鱼公主"],
      },
    });
    assert.equal(swapRes.status, 200);
    assert.equal(swapRes.data.data.mode, "replace_one");
    assert.equal(swapRes.data.data.replaceIndex, 1);
    assert.equal(swapRes.data.data.item.title, "青瓷釉色宋风少女");

    llmMode = "bad_json";
    const errRes = await reqJson(baseUrl, "/api/v1/prompts/ai/plan-collection", {
      method: "POST",
      body: { subjectType: "character", topic: "测试坏格式", count: 8 },
    });
    assert.equal(errRes.status, 502);
    assert.equal(errRes.data.code, "AI_PARSE_ERROR");
  } finally {
    await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test("export-bundle ZIP API: entries & tasks UTF-8 ZIP integrity, original image parity & online 401 guard", async () => {
  const zlib = await import("node:zlib");
  function parseZipEntries(buf) {
    const out = new Map();
    let off = 0;
    while (off + 30 <= buf.length && buf.readUInt32LE(off) === 0x04034b50) {
      const flags = buf.readUInt16LE(off + 6);
      const method = buf.readUInt16LE(off + 8);
      const compSize = buf.readUInt32LE(off + 18);
      const nameLen = buf.readUInt16LE(off + 26);
      const extraLen = buf.readUInt16LE(off + 28);
      const name = buf.subarray(off + 30, off + 30 + nameLen).toString("utf8");
      const dataStart = off + 30 + nameLen + extraLen;
      const compData = buf.subarray(dataStart, dataStart + compSize);
      const rawData = method === 8 ? zlib.inflateRawSync(compData) : compData;
      out.set(name, { flags, method, data: rawData });
      off = dataStart + compSize;
    }
    return out;
  }

  const dataDir = makeTempDir("jingji-export-zip-");
  const app = await createApp({ mode: "local", port: 0, dataDir, skipDotEnv: true });
  const { url } = await app.start();
  try {
    // Save a real media image & create 1 catalog entry + 1 succeeded image task
    const mediaDir = path.join(dataDir, "media");
    fs.mkdirSync(mediaDir, { recursive: true });
    const imgBuf = Buffer.concat([TINY_PNG, Buffer.from("EXPORT_PNG_MARKER")]);
    fs.writeFileSync(path.join(mediaDir, "img_exp0001.png"), imgBuf);
    app.store.upsertMedia({
      id: "img_exp0001",
      filename: "img_exp0001.png",
      mime: "image/png",
      sizeBytes: imgBuf.length,
      width: 1,
      height: 1,
      sha256: "exp_sha_0001",
      source: "generated",
    });

    const createdEntry = app.store.createEntry({
      title: "樱雾琉璃花嫁",
      category: "character",
      theme: "西方奇幻",
      style: "半写实国漫",
      body: "收藏级BJD樱雾琉璃花嫁四视图提示词全文。",
      images: ["img_exp0001"],
      published: true,
    });

    const createdTask = app.store.createTask({
      mode: "image",
      status: "succeeded",
      modelId: "gpt-2",
      ownerUserKey: "local",
      params: { title: "黑金荆棘玫瑰", prompt: "收藏级BJD黑金荆棘玫瑰四视图提示词全文。", aspectRatio: "16:9", resolution: "1K" },
      imageId: "img_exp0001",
    });

    // 1. Export catalog entry
    const eRes = await fetch(`${url}/api/v1/prompts/export-bundle`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source: "entries", ids: [createdEntry.id], bundleName: "BJD精选测试包" }),
    });
    assert.equal(eRes.status, 200);
    assert.equal(eRes.headers.get("content-type"), "application/zip");
    assert.equal(eRes.headers.get("x-export-count"), "1");
    assert.equal(eRes.headers.get("x-export-images"), "1");
    const eZipBuf = Buffer.from(await eRes.arrayBuffer());
    const eFiles = parseZipEntries(eZipBuf);
    assert.ok(eFiles.has("BJD精选测试包/00-提示词清单.txt"));
    assert.ok(eFiles.has("BJD精选测试包/00-图文对照预览.html"));
    assert.ok(eFiles.has("BJD精选测试包/images/01_樱雾琉璃花嫁.png"));
    assert.ok((eFiles.get("BJD精选测试包/images/01_樱雾琉璃花嫁.png").flags & 0x0800) !== 0, "UTF-8 flag must be set");
    assert.ok(eFiles.get("BJD精选测试包/00-提示词清单.txt").data.toString("utf8").includes("收藏级BJD樱雾琉璃花嫁四视图提示词全文"));
    assert.ok(eFiles.get("BJD精选测试包/images/01_樱雾琉璃花嫁.png").data.equals(imgBuf), "Exported image bytes must match original exactly");

    // 2. Export succeeded image task
    const tRes = await fetch(`${url}/api/v1/prompts/export-bundle`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source: "tasks", ids: [createdTask.id], bundleName: "任务导出包" }),
    });
    assert.equal(tRes.status, 200);
    assert.equal(tRes.headers.get("x-export-count"), "1");
    assert.equal(tRes.headers.get("x-export-images"), "1");
    const tFiles = parseZipEntries(Buffer.from(await tRes.arrayBuffer()));
    assert.ok(tFiles.has("任务导出包/images/01_黑金荆棘玫瑰.png"));
    assert.ok(tFiles.get("任务导出包/00-图文对照预览.html").data.toString("utf8").includes("黑金荆棘玫瑰"));

    // 3. Validation failures
    const badSrc = await reqJson(url, "/api/v1/prompts/export-bundle", { method: "POST", body: { source: "invalid", ids: ["x"] } });
    assert.equal(badSrc.status, 400);
    const emptyIds = await reqJson(url, "/api/v1/prompts/export-bundle", { method: "POST", body: { source: "entries", ids: [] } });
    assert.equal(emptyIds.status, 400);
    const missing = await reqJson(url, "/api/v1/prompts/export-bundle", { method: "POST", body: { source: "entries", ids: ["nonexistent_id"] } });
    assert.equal(missing.status, 404);
  } finally {
    await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }

  // 4. Online mode strict permission boundary (unauthenticated guest rejected with 401)
  const onlineDir = makeTempDir("jingji-export-online-");
  const onlineApp = await createApp({
    mode: "online",
    port: 0,
    dataDir: onlineDir,
    skipDotEnv: true,
    adminEmails: "owner@example.cn",
  });
  const { url: onlineUrl } = await onlineApp.start();
  try {
    const guestAttempt = await reqJson(onlineUrl, "/api/v1/prompts/export-bundle", {
      method: "POST",
      body: { source: "entries", ids: ["any_id"] },
    });
    assert.equal(guestAttempt.status, 401, "Online guest must be blocked from export-bundle");
  } finally {
    await onlineApp.close();
    fs.rmSync(onlineDir, { recursive: true, force: true });
  }
});
