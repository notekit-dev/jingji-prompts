import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  ALL_AESTHETIC_FLAVORS,
  auditPromptStyleCompliance,
  buildAestheticPromptLines,
  COLOR_PALETTES,
  CORE_MOTIFS,
  filterFlavorIdsForStyle,
  harmonizeFlavorIdsForStyle,
  inferRealismSignalsFromText,
  normalizeCanonicalStyle,
  PRESENTATION_BACKDROPS,
  sanitizeCustomFlavorsForStyle,
  sanitizePromptForRealismFallback,
} from "../public/data/aesthetic-flavors.js";
import {
  applyCharacterLayout,
  characterLayouts,
  characterPromptBody,
  DEFAULT_CHARACTER_LAYOUT_ID,
  detectCharacterLayout,
  findCharacterLayout,
} from "../public/data/character-layouts.js";
import { sanitizeSubjectBodyForLayout } from "../public/data/layout-clean.js";
import {
  applyMonsterLayout,
  DEFAULT_MONSTER_LAYOUT_ID,
  detectMonsterLayout,
  findMonsterLayout,
  monsterLayouts,
  monsterPromptBody,
  monsterStyleWords,
} from "../public/data/monster-layouts.js";
import {
  applyPropLayout,
  DEFAULT_PROP_LAYOUT_ID,
  detectPropLayout,
  findPropLayout,
  propLayouts,
  propPromptBody,
  propStyleWords,
} from "../public/data/prop-layouts.js";
import {
  applySceneLayout,
  DEFAULT_SCENE_LAYOUT_ID,
  detectSceneLayout,
  findSceneLayout,
  sceneLayouts,
  scenePromptBody,
  sceneStyleWords,
} from "../public/data/scene-layouts.js";
import { decryptSecret, encryptSecret, maskApiKey } from "./config.mjs";
import { downloadAndSaveImage, resolveMediaFile, saveImageBuffer } from "./media.mjs";

export const DEFAULT_IMAGE_PRESETS = [
  {
    key: "gpt-2",
    brand: "GPT",
    label: "GPT Image 2",
    descZh: "综合首选 · 长中文语义与多视图分栏最稳，1K 性价比极高",
    descEn: "Balanced default · Best Chinese prompt adherence & clean multiview sheets",
    aspectRatio: "16:9",
    enabled: true,
    isDefault: true,
    yirModel: "openai/gpt-image-2",
    priceByResolution: { "1K": 0.0085, "2K": 0.015, "4K": 0.022 },
  },
  {
    key: "gpt-2.5",
    brand: "GPT",
    label: "GPT Image 2.5",
    descZh: "轻量迭代 · 出图明快、人像五官稳定，适合日常批量试稿",
    descEn: "Fast iteration · Clean lighting & consistent facial structure for batch drafts",
    aspectRatio: "16:9",
    enabled: true,
    isDefault: false,
    yirModel: "openai/gpt-image-2.5-flare",
    priceByResolution: { "1K": 0.0085, "2K": 0.03, "4K": 0.04 },
  },
  {
    key: "gpt-2.6",
    brand: "GPT",
    label: "GPT Image 2.6",
    descZh: "新代主力 · 复杂服饰层次、构图张力与长提示词细节更强",
    descEn: "Next-gen flagship · Richer outfit layering, composition & complex prompts",
    aspectRatio: "16:9",
    enabled: true,
    isDefault: false,
    yirModel: "openai/gpt-image-2.6-flare",
    priceByResolution: { "1K": 0.0085, "2K": 0.0491, "4K": 0.0772 },
  },
  {
    key: "banana-2",
    brand: "NanoBanana",
    label: "Nano Banana 2",
    descZh: "谷歌均衡 · 画面通透锐利，多画幅构图与色彩准确",
    descEn: "Google balanced · Crisp, vivid rendering with accurate multi-aspect framing",
    aspectRatio: "16:9",
    enabled: true,
    isDefault: false,
    yirModel: "google/nano-banana-2.1",
    priceByResolution: { "1K": 0.012, "2K": 0.014, "4K": 0.018 },
  },
  {
    key: "banana-pro",
    brand: "NanoBanana",
    label: "Nano Banana Pro",
    descZh: "谷歌旗舰 · 怪物解剖肌理、高密设定板与 4K 精雕能力极强",
    descEn: "Google pro · Excels at creature anatomy, dense sheets & native 4K detail",
    aspectRatio: "16:9",
    enabled: true,
    isDefault: false,
    yirModel: "google/nano-banana-pro",
    priceByResolution: { "1K": 0.02, "2K": 0.02, "4K": 0.03 },
  },
];

function normalizePriceByResolution(input, fallback = { "1K": 0.01, "2K": 0.02, "4K": 0.04 }) {
  const src = input && typeof input === "object" ? input : {};
  const fb = fallback && typeof fallback === "object" ? fallback : { "1K": 0.01, "2K": 0.02, "4K": 0.04 };
  const cleanNum = (v, d) => {
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0) return Number(d || 0);
    return Math.round(Math.min(10, n) * 10000) / 10000;
  };
  return {
    "1K": cleanNum(src["1K"] ?? src["1k"], fb["1K"]),
    "2K": cleanNum(src["2K"] ?? src["2k"], fb["2K"]),
    "4K": cleanNum(src["4K"] ?? src["4k"], fb["4K"]),
  };
}

export const RECOMMENDED_CHAT_MODELS = [
  {
    id: "anthropic/claude-sonnet-5.5",
    name: "Claude Sonnet 5.5",
    label: "Claude Sonnet 5.5（默认推荐 · 视觉＋美学文笔均衡 · 性价比优选）",
    descZh: "默认推荐 · 视觉＋美学文笔均衡 · 性价比优选",
    descEn: "Default · Balanced vision & aesthetic writing · Great value",
    inputPer1M: 1.6,
    outputPer1M: 8.0,
    listInputPer1M: 2.0,
    listOutputPer1M: 10.0,
    discountRate: 0.8,
    vision: true,
    reasoning: true,
    priceSource: "reference",
  },
  {
    id: "anthropic/claude-opus-5.5",
    name: "Claude Opus 5.5",
    label: "Claude Opus 5.5（高阶旗舰 · 复杂美学与精品配方精雕）",
    descZh: "高阶旗舰 · 复杂美学与精品配方精雕",
    descEn: "Flagship · Best for intricate aesthetics & master recipe crafting",
    inputPer1M: 4.0,
    outputPer1M: 20.0,
    listInputPer1M: 5.0,
    listOutputPer1M: 25.0,
    discountRate: 0.8,
    vision: true,
    reasoning: true,
    priceSource: "reference",
  },
  {
    id: "openai/gpt-6.2-sol-saver",
    name: "GPT-6.2 Sol Saver",
    label: "GPT-6.2 Sol Saver（超值旗舰 · 视觉＋抽象提炼极强 · 省费首选）",
    descZh: "超值旗舰 · 视觉＋抽象提炼极强 · 省费首选",
    descEn: "Best value · Strong vision & abstraction at low cost",
    inputPer1M: 0.7,
    outputPer1M: 3.5,
    listInputPer1M: 2.0,
    listOutputPer1M: 10.0,
    discountRate: 0.35,
    vision: true,
    reasoning: true,
    priceSource: "reference",
  },
  {
    id: "openai/gpt-6.2-sol",
    name: "GPT-6.2 Sol",
    label: "GPT-6.2 Sol（极速旗舰 · 结构严谨 · 契合 GPT 生图）",
    descZh: "极速旗舰 · 结构严谨 · 契合 GPT 生图",
    descEn: "Fast flagship · Strict structure · Ideal for GPT Image",
    inputPer1M: 2.0,
    outputPer1M: 10.0,
    listInputPer1M: 2.0,
    listOutputPer1M: 10.0,
    discountRate: 1,
    vision: true,
    reasoning: true,
    priceSource: "reference",
  },
  {
    id: "openai/gpt-6.2-astra-saver",
    name: "GPT-6.2 Astra Saver",
    label: "GPT-6.2 Astra Saver（顶配旗舰 · 复杂跨画风深度创作）",
    descZh: "顶配旗舰 · 复杂跨画风深度创作",
    descEn: "Top flagship · Deep reasoning for complex cross-style prompts",
    inputPer1M: 2.8,
    outputPer1M: 14.0,
    listInputPer1M: 8.0,
    listOutputPer1M: 40.0,
    discountRate: 0.35,
    vision: true,
    reasoning: true,
    priceSource: "reference",
  },
  {
    id: "google/gemini-4-neon",
    name: "Gemini 4 Neon",
    label: "Gemini 4 Neon（视觉旗舰 · 速度快 · 契合 Nano Banana）",
    descZh: "视觉旗舰 · 速度快 · 契合 Nano Banana",
    descEn: "Vision flagship · Fast · Ideal for Nano Banana",
    inputPer1M: 1.5,
    outputPer1M: 7.5,
    listInputPer1M: 3.0,
    listOutputPer1M: 15.0,
    discountRate: 0.5,
    vision: true,
    reasoning: true,
    priceSource: "reference",
  },
  {
    id: "bytedance/doubao-seed-2.1-pro",
    name: "Doubao Seed 2.1 Pro",
    label: "Doubao Seed 2.1 Pro（中文视觉 · 漫剧设定贴合）",
    descZh: "中文视觉 · 漫剧设定贴合",
    descEn: "Chinese vision · Tailored for donghua & drama sheets",
    inputPer1M: 0.62,
    outputPer1M: 3.09,
    listInputPer1M: 0.88,
    listOutputPer1M: 4.41,
    discountRate: 0.7,
    vision: true,
    reasoning: true,
    priceSource: "reference",
  },
  {
    id: "deepseek/deepseek-v4-pro",
    name: "DeepSeek V4 Pro",
    label: "DeepSeek V4 Pro（古风中文地道 · 纯文本写词）",
    descZh: "古风中文地道 · 纯文本写词",
    descEn: "Literary Chinese · Text-only prompt drafting",
    inputPer1M: 0.6,
    outputPer1M: 1.79,
    listInputPer1M: 1.32,
    listOutputPer1M: 3.97,
    discountRate: 0.45,
    vision: false,
    reasoning: false,
    priceSource: "reference",
  },
];

export const YIR_ROUTING_STRATEGIES = [
  { id: "lowest_price", labelZh: "最低价优先（自动比价省钱）", labelEn: "Lowest Price (Cheapest Route)" },
  { id: "auto", labelZh: "自动均衡（价格与稳定性平衡）", labelEn: "Auto Balanced" },
  { id: "fastest", labelZh: "速度优先（低延迟通道）", labelEn: "Fastest Latency" },
];

function defaultStoredConfig() {
  return {
    provider: "yir",
    chatModelId: "anthropic/claude-sonnet-5.5",
    llmBaseUrl: "",
    apiKeyEnc: "",
    yirBaseUrl: "",
    yirApiKeyEnc: "",
    yirRoutingStrategy: "lowest_price",
    yirMaxCostUsd: 0,
    imagePresets: DEFAULT_IMAGE_PRESETS.map((p) => ({ ...p })),
  };
}

function normalizeBaseUrl(raw, fallback) {
  const s = String(raw || fallback || "").trim().replace(/\/+$/, "");
  return s || fallback;
}

function aspectToSize(aspect = "16:9", resolution = "1K") {
  const isHi = String(resolution || "1K").toUpperCase() === "2K" || String(resolution || "").toUpperCase() === "4K";
  const base = {
    "16:9": isHi ? "1792x1024" : "1344x768",
    "9:16": isHi ? "1024x1792" : "768x1344",
    "3:2": isHi ? "1536x1024" : "1248x832",
    "2:3": isHi ? "1024x1536" : "832x1248",
    "3:4": isHi ? "1152x1536" : "864x1152",
    "1:1": isHi ? "1536x1536" : "1024x1024",
  };
  return base[aspect] || base["16:9"];
}

function parseJsonLoose(raw) {
  const s = String(raw || "").trim();
  const fenced = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : s;
  try {
    return JSON.parse(candidate);
  } catch {
    const startObj = candidate.indexOf("{");
    const startArr = candidate.indexOf("[");
    const start = startObj === -1 ? startArr : startArr === -1 ? startObj : Math.min(startObj, startArr);
    if (start >= 0) {
      const end = Math.max(candidate.lastIndexOf("}"), candidate.lastIndexOf("]"));
      if (end > start) {
        try {
          return JSON.parse(candidate.slice(start, end + 1));
        } catch {
          return null;
        }
      }
    }
    return null;
  }
}

const VALID_SUBJECT_TYPES = new Set(["character", "monster", "scene", "prop"]);
function normalizeSubjectType(raw) {
  const s = String(raw || "").trim().toLowerCase();
  return VALID_SUBJECT_TYPES.has(s) ? s : "character";
}

const CHAR_SLOT_KEYS = new Set(["hair", "clothing", "accessories", "makeup", "demeanor", "surface", "build", "prop"]);
const MONSTER_SLOT_KEYS = new Set(["species", "head", "limbs", "surface", "marks", "palette", "scale"]);
const SCENE_SLOT_KEYS = new Set(["architecture", "terrain", "lighting", "composition", "materials", "palette"]);
const PROP_SLOT_KEYS = new Set(["form", "structure", "material", "craft", "wear", "palette"]);

const CHAR_GARMENT_STRUCTURE_RE =
  /上衣|上装|外袍|长袍|道袍|袍|衬衫|短衫|长衫|罩衫|儒衫|开衫|交领|劲装|风衣|外套|夹克|大衣|毛衣|卫衣|背心|斗篷|披风|战甲|铠甲|盔甲|胸甲|护肩|广袖|长袖|束袖|衣领|衣摆|开衩|裙|长裙|半裙|百褶|下装|下身|裤|长裤|鞋|靴|长靴|绑腿|腰封|束腰|礼服|连衣裙|汉服|旗袍/;
const CHAR_PURE_TONE_OR_SURFACE_RE =
  /主色|色调|配色|渐变|色系|色彩|质感|肌理|织纹|面料|光泽|垂坠|丝绸|绸缎|缎面|哑光|消光|反光|通透|清冷|雅致|仙韵|韵味|光影|体积光|轮廓光|渲染|材质/;

function normalizePartSlotKey(subjectType, rawKey) {
  const subj = normalizeSubjectType(subjectType);
  const k = String(rawKey || "").trim().toLowerCase();
  if (subj === "monster") {
    if (MONSTER_SLOT_KEYS.has(k)) return k;
    const alias = { body: "species", skin: "surface", aura: "palette", lighting: "palette" };
    return alias[k] || "species";
  }
  if (subj === "scene") {
    if (SCENE_SLOT_KEYS.has(k)) return k;
    const alias = {
      arch: "architecture",
      building: "architecture",
      structure: "architecture",
      nature: "terrain",
      landscape: "terrain",
      environment: "terrain",
      light: "lighting",
      atmosphere: "lighting",
      time: "lighting",
      camera: "composition",
      angle: "composition",
      view: "composition",
      material: "materials",
      surface: "materials",
      props: "materials",
      decor: "materials",
      color: "palette",
      tone: "palette",
    };
    return alias[k] || "architecture";
  }
  if (subj === "prop") {
    if (PROP_SLOT_KEYS.has(k)) return k;
    const alias = {
      shape: "form",
      silhouette: "form",
      state: "structure",
      mechanism: "structure",
      parts: "structure",
      materials: "material",
      surface: "material",
      detail: "craft",
      engraving: "craft",
      ornament: "craft",
      patina: "wear",
      finish: "wear",
      gloss: "wear",
      color: "palette",
      lighting: "palette",
      effect: "palette",
    };
    return alias[k] || "form";
  }
  if (CHAR_SLOT_KEYS.has(k)) return k;
  const alias = { face: "demeanor", top: "clothing", bottom: "clothing", accessory: "accessories", body: "build", lighting: "surface", palette: "surface", color: "surface" };
  return alias[k] || "clothing";
}

function rerouteCharFragmentSlot(slotKey, description) {
  const desc = String(description || "").trim();
  if (slotKey === "clothing" && desc && !CHAR_GARMENT_STRUCTURE_RE.test(desc) && CHAR_PURE_TONE_OR_SURFACE_RE.test(desc)) {
    return "surface";
  }
  return slotKey;
}

function mergeSlotDescriptions(fragments) {
  const unique = [];
  for (const raw of fragments) {
    const clean = String(raw || "")
      .trim()
      .replace(/[。；;\s]+$/g, "");
    if (!clean) continue;
    const existingIdx = unique.findIndex((u) => u.includes(clean) || clean.includes(u));
    if (existingIdx >= 0) {
      if (clean.length > unique[existingIdx].length) unique[existingIdx] = clean;
      continue;
    }
    unique.push(clean);
  }
  return unique.join("；").slice(0, 600);
}

function buildMergedShortLabel(items, mergedDesc) {
  if (items.length === 1) {
    const raw = String(items[0].shortLabel || "").trim();
    if (raw) return raw.slice(0, 32);
  }
  const stems = [];
  for (const it of items) {
    const cleaned = String(it.shortLabel || it.description || "")
      .trim()
      .replace(/^(上身|上装|下身|下装|整体服装|整体|服饰|服装)[：:为着配是穿戴]*/u, "")
      .replace(/[，,。；;：:].*$/u, "")
      .trim()
      .slice(0, 8);
    if (cleaned && !stems.some((s) => s.includes(cleaned) || cleaned.includes(s))) {
      stems.push(cleaned);
    }
    if (stems.length >= 2) break;
  }
  if (stems.length >= 2) return stems.join("·").slice(0, 20);
  if (stems.length === 1) return stems[0].slice(0, 16);
  return String(mergedDesc || "")
    .replace(/^[^，,：:]{0,4}[：:]/, "")
    .slice(0, 14);
}

function mergeExtractedSlotItems(subjectType, rawItems, hasHashFn) {
  const subj = normalizeSubjectType(subjectType);
  const groups = new Map();
  for (const raw of rawItems || []) {
    if (!raw) continue;
    const desc = String(raw.description || "").trim();
    if (desc.length < 4) continue;
    let slotKey = normalizePartSlotKey(subj, raw.slotKey);
    if (subj === "character") slotKey = rerouteCharFragmentSlot(slotKey, desc);
    if (!groups.has(slotKey)) groups.set(slotKey, []);
    groups.get(slotKey).push({ ...raw, slotKey, description: desc });
  }

  const out = [];
  for (const [slotKey, list] of groups.entries()) {
    const mergedDesc = mergeSlotDescriptions(list.map((it) => it.description));
    if (mergedDesc.length < 4) continue;
    const first = list[0];
    const contentHash = crypto
      .createHash("sha256")
      .update(`${subj}:${slotKey}:${mergedDesc.toLowerCase()}`)
      .digest("hex")
      .slice(0, 32);
    const theme = list.map((it) => String(it.theme || "").trim()).find(Boolean) || "";
    const gender = subj === "character" ? list.map((it) => String(it.gender || "").trim()).find(Boolean) || "" : "";
    const ageBands = subj === "character" ? Array.from(new Set(list.flatMap((it) => (Array.isArray(it.ageBands) ? it.ageBands : [])).filter(Boolean))) : [];
    const bodyType =
      subj === "monster"
        ? list.map((it) => String(it.bodyType || "").trim()).find(Boolean) || ""
        : subj === "scene"
          ? list.map((it) => String(it.sceneType || it.bodyType || "").trim()).find(Boolean) || ""
          : subj === "prop"
            ? list.map((it) => String(it.propType || it.bodyType || "").trim()).find(Boolean) || ""
            : "";
    const sizeTier =
      subj === "monster"
        ? list.map((it) => String(it.sizeTier || "").trim()).find(Boolean) || ""
        : subj === "scene"
          ? list.map((it) => String(it.sceneTime || it.sizeTier || "").trim()).find(Boolean) || ""
          : subj === "prop"
            ? list.map((it) => String(it.propMaterial || it.sizeTier || "").trim()).find(Boolean) || ""
            : "";
    const style = list.map((it) => String(it.style || "").trim()).find(Boolean) || "";
    out.push({
      subjectType: subj,
      slotKey,
      shortLabel: buildMergedShortLabel(list, mergedDesc) || String(first.shortLabel || mergedDesc.slice(0, 14)).slice(0, 32),
      description: mergedDesc,
      theme,
      gender,
      ageBands,
      bodyType,
      sizeTier,
      sceneType: subj === "scene" ? bodyType : "",
      sceneTime: subj === "scene" ? sizeTier : "",
      propType: subj === "prop" ? bodyType : "",
      propMaterial: subj === "prop" ? sizeTier : "",
      style,
      contentHash,
      alreadyExists: hasHashFn ? hasHashFn(contentHash) : false,
    });
  }
  return out;
}

const ALLOWED_THEMES = new Set([
  "古风仙侠",
  "现代都市",
  "西方奇幻",
  "赛博科幻",
  "民国复古",
  "现代怪谈",
  "科幻废土",
  "其他",
]);
const ALLOWED_STYLES = new Set(["半写实国漫", "真人写实", "3D 卡通"]);
const ALLOWED_AGE_BANDS = new Set(["儿童", "少年", "青年", "中年", "老年"]);
const ALLOWED_MONSTER_BODY_TYPES = new Set(["四足走兽", "人形妖魔", "飞翼龙禽", "水族蛇虫", "灵体机关"]);
const MONSTER_HUMANOID_CUE_RE =
  /人形|双足直立|类人躯干|人面|人偶|偶人|傀儡人|魔神身躯|修女|武士|将军|妖女|魔女|少女|男子|双臂持|手持兵器/;
const MONSTER_SPIRIT_AUTOMATON_CUE_RE =
  /路灯|灯罩|电视|CRT|故障屏|纸偶|纸扎|纸鹤|座钟|古钟|无面|黑雾凝成|发条|机关偶|器灵/;
const MONSTER_AQUATIC_INSECT_CUE_RE =
  /螳螂|镰甲螳|蜘蛛|毒蛛|巨蝎|沙蝎|巨蟹|螃蟹|水母|章鱼|鱿鱼|毒蛇|巨蟒|蛟蛇|蜈蚣|甲虫|蝉|蛾|节肢/;
const MONSTER_WINGED_BEAST_CUE_RE = /狮鹫|鹰首|双翼|羽翼|翼刃|展翼|龙禽|玄鸟|凤凰|巨龙|飞翼|翼膜|骨翼|翅/;
const MONSTER_QUADRUPED_CUE_RE = /狮身|猎豹|豹|狼|狐|鹿|虎|熊|犬|马|猫形|四足|四蹄|四爪|巨兽躯干/;

function normalizeMonsterBodyType(rawBodyType, rawPrompt = "") {
  const clean = String(rawBodyType || "").trim();
  const aliased = clean === "飞禽翼兽" || clean === "有翼异兽" ? "飞翼龙禽" : clean;
  let bodyType = ALLOWED_MONSTER_BODY_TYPES.has(aliased) ? aliased : "";
  const subjectBody = monsterPromptBody(String(rawPrompt || ""));
  if (bodyType === "人形妖魔" && subjectBody) {
    if (MONSTER_SPIRIT_AUTOMATON_CUE_RE.test(subjectBody) && !/血肉|人面|少女|男子|武士|修女/.test(subjectBody)) {
      bodyType = "灵体机关";
    } else if (!MONSTER_HUMANOID_CUE_RE.test(subjectBody)) {
      if (MONSTER_AQUATIC_INSECT_CUE_RE.test(subjectBody)) {
        bodyType = "水族蛇虫";
      } else if (MONSTER_WINGED_BEAST_CUE_RE.test(subjectBody)) {
        bodyType = "飞翼龙禽";
      } else if (MONSTER_QUADRUPED_CUE_RE.test(subjectBody)) {
        bodyType = "四足走兽";
      }
    }
  }
  return bodyType;
}
const ALLOWED_MONSTER_SIZE_TIERS = new Set(["萌宠伴生", "普通小怪", "精英坐骑", "巨型BOSS"]);
const ALLOWED_BACKDROP_IDS = new Set(PRESENTATION_BACKDROPS.map((b) => b.id).filter(Boolean));
const ALLOWED_FLAVOR_IDS = new Set(ALL_AESTHETIC_FLAVORS.map((f) => f.id));
const ALLOWED_MOTIF_IDS = new Set(CORE_MOTIFS.map((m) => m.id).filter((id) => id && id !== "rotate"));
const ALLOWED_PALETTE_IDS = new Set(COLOR_PALETTES.map((p) => p.id).filter((id) => id && id !== "rotate"));
const CHARACTER_STYLE_WORDS = Object.freeze({
  "真人写实":
    "真人演员棚拍定妆摄影（Live-Action Photorealistic Portrait Photography），真实人类骨骼、头身比例与自然眼睑结构，皮肤保留细微毛孔、自然血色与光影过渡，真实单根发丝、物理布料织纹与落地接触阴影；严禁 3D 渲染、CG 游戏建模、BJD 人偶、冷白瓷肌磨皮或二次元插画质感。",
  "半写实国漫": "半写实三维国漫角色，东方动画的清晰轮廓与适度概括的五官，保留织物纹理、发束结构和柔和体积光。",
  "3D 卡通": "三维卡通角色，以清晰剪影、概括几何体、柔和色块和有表现力的五官呈现，保留标志性造型与配色。",
});

export function isVisionCapableChatModel(modelId = "") {
  const id = String(modelId || "").trim().toLowerCase();
  if (!id) return false;
  if (/deepseek|o1-mini/i.test(id) && !/vl|vision/i.test(id)) return false;
  return /(gpt-6|gpt-5|gpt-4\.1|gpt-4o|gpt-4-vision|o1|o3|o4|claude-|gemini-|doubao-seed|qwen.*(?:vl|omni)|glm-[45]v|vision)/i.test(id);
}

function getLayoutsForSubject(subj) {
  if (subj === "monster") return monsterLayouts;
  if (subj === "scene") return sceneLayouts;
  if (subj === "prop") return propLayouts;
  return characterLayouts;
}

function getDefaultLayoutIdForSubject(subj) {
  if (subj === "monster") return DEFAULT_MONSTER_LAYOUT_ID;
  if (subj === "scene") return DEFAULT_SCENE_LAYOUT_ID;
  if (subj === "prop") return DEFAULT_PROP_LAYOUT_ID;
  return DEFAULT_CHARACTER_LAYOUT_ID;
}

function findLayoutForSubject(layoutId, subj) {
  const id = String(layoutId || "").trim();
  if (!id) return null;
  if (subj === "monster") return findMonsterLayout(id);
  if (subj === "scene") return findSceneLayout(id);
  if (subj === "prop") return findPropLayout(id);
  return findCharacterLayout(id);
}

function detectLayoutIdForSubject(promptText, subj) {
  const text = String(promptText || "").trim();
  if (!text) return "";
  const hit =
    subj === "monster"
      ? detectMonsterLayout(text)
      : subj === "scene"
        ? detectSceneLayout(text)
        : subj === "prop"
          ? detectPropLayout(text)
          : detectCharacterLayout(text);
  return hit?.id || "";
}

function stripLayoutForSubject(promptText, subj) {
  const raw = String(promptText || "").trim();
  if (!raw) return "";
  const stripped =
    subj === "monster"
      ? monsterPromptBody(raw)
      : subj === "scene"
        ? scenePromptBody(raw)
        : subj === "prop"
          ? propPromptBody(raw)
          : characterPromptBody(raw);
  const cleaned = sanitizeSubjectBodyForLayout(stripped || raw, { targetBackdropMode: "flexible" }).trim();
  return cleaned || raw;
}

function sanitizeHexSwatches(list) {
  const out = [];
  const seen = new Set();
  for (const raw of Array.isArray(list) ? list : []) {
    const clean = String(raw || "").trim().toUpperCase();
    if (/^#[0-9A-F]{6}$/.test(clean) && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
    if (out.length >= 5) break;
  }
  return out;
}

function sanitizeCustomFlavors(list) {
  const out = [];
  const seen = new Set();
  for (const raw of Array.isArray(list) ? list : []) {
    const clean = String(raw || "").trim().replace(/[。；;]+$/u, "");
    if (clean.length < 2 || clean.length > 48 || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= 8) break;
  }
  return out;
}

function normalizeThemeValue(raw) {
  const s = String(raw || "").trim();
  if (ALLOWED_THEMES.has(s)) return s;
  if (/山海|仙侠|古风|国风|宋|唐|明|汉|武侠|玄幻/.test(s)) return "古风仙侠";
  if (/民国|洋房|旧上海|石库门/.test(s)) return "民国复古";
  if (/怪谈|民俗|志怪|悬疑/.test(s)) return "现代怪谈";
  if (/废土|末世|异星/.test(s)) return "科幻废土";
  if (/赛博|科幻|机甲|未来/.test(s)) return "赛博科幻";
  if (/奇幻|魔幻|哥特|暗黑|中世纪|西幻/.test(s)) return "西方奇幻";
  if (/都市|现代|校园|学院|街头|日常/.test(s)) return "现代都市";
  return "";
}

function normalizeStyleValue(raw) {
  const s = String(raw || "").trim();
  if (ALLOWED_STYLES.has(s)) return s;
  if (/真人|摄影|实拍|电影写实|VFX/i.test(s)) return "真人写实";
  if (/卡通|盲盒|皮克斯|Q版|三渲二/i.test(s)) return "3D 卡通";
  if (/国漫|半写实|CG|概念/i.test(s)) return "半写实国漫";
  return "半写实国漫";
}

function chineseBigrams(text) {
  const clean = String(text || "").replace(/[^\u4e00-\u9fa5a-z0-9]/gi, "").toLowerCase();
  const set = new Set();
  for (let i = 0; i < clean.length - 1; i += 1) {
    set.add(clean.slice(i, i + 2));
  }
  return set;
}

function jaccardSimilarity(setA, setB) {
  if (!setA.size || !setB.size) return 0;
  let inter = 0;
  for (const item of setA) {
    if (setB.has(item)) inter += 1;
  }
  return inter / (setA.size + setB.size - inter);
}

function findSimilarExistingRecipes(existingList, candidate) {
  const candLabel = String(candidate.labelZh || "").trim().toLowerCase().replace(/[\s·\-—_]+/g, "");
  const candBigrams = chineseBigrams(`${candidate.labelZh || ""}${candidate.contrastFormula || ""}${(candidate.customFlavors || []).join("")}`);
  const candFlavorSet = new Set((candidate.customFlavors || []).map((x) => x.toLowerCase()));
  const hits = [];
  for (const rec of Array.isArray(existingList) ? existingList : []) {
    const recLabel = String(rec.labelZh || "").trim().toLowerCase().replace(/[\s·\-—_]+/g, "");
    if (candLabel && recLabel && (candLabel === recLabel || (candLabel.length >= 4 && (recLabel.includes(candLabel) || candLabel.includes(recLabel))))) {
      hits.push({ id: rec.id, labelZh: rec.labelZh, score: 1 });
      continue;
    }
    const recFlavors = Array.isArray(rec.customFlavors) ? rec.customFlavors : [];
    let sharedFlavors = 0;
    for (const f of recFlavors) {
      if (candFlavorSet.has(String(f || "").toLowerCase())) sharedFlavors += 1;
    }
    const recBigrams = chineseBigrams(`${rec.labelZh || ""}${rec.contrastFormula || ""}${recFlavors.join("")}`);
    const sim = jaccardSimilarity(candBigrams, recBigrams);
    if (sharedFlavors >= 3 || sim >= 0.45) {
      hits.push({ id: rec.id, labelZh: rec.labelZh, score: Number(sim.toFixed(2)) });
    }
  }
  hits.sort((a, b) => b.score - a.score);
  return hits.slice(0, 3);
}

const VALID_PREVIEW_GENDERS = new Set(["女", "男"]);
const VALID_PREVIEW_AGE_BANDS = new Set(["儿童", "少年", "青年", "中年", "老年"]);

export function normalizeRecipePreviewOptions(opts = {}) {
  const rawGender = String(opts?.previewGender ?? opts?.gender ?? "").trim();
  const gender = rawGender === "both" ? "both" : VALID_PREVIEW_GENDERS.has(rawGender) ? rawGender : "";
  const rawAge = String(opts?.previewAgeBand ?? opts?.ageBand ?? "").trim();
  const ageBand = VALID_PREVIEW_AGE_BANDS.has(rawAge) ? rawAge : "";
  const subjectNote = String(opts?.previewSubjectNote ?? opts?.subjectNote ?? "")
    .replace(/[\r\n]+/g, " ")
    .trim()
    .slice(0, 80);
  return { gender, ageBand, subjectNote };
}

export function buildRecipePreviewPrompt(rec = {}, previewOptions = {}) {
  const subj = normalizeSubjectType(rec.subjectType);
  const styleName = normalizeCanonicalStyle(rec.style) || "半写实国漫";
  const opts = normalizeRecipePreviewOptions(previewOptions);
  const effectiveGender = subj === "character" && VALID_PREVIEW_GENDERS.has(opts.gender) ? opts.gender : "";
  const effectiveAgeBand = subj === "character" ? opts.ageBand || "青年" : "";
  const genderWord = effectiveGender === "男" ? "男性" : effectiveGender === "女" ? "女性" : "";
  const styleWordsMap =
    subj === "monster"
      ? monsterStyleWords
      : subj === "scene"
        ? sceneStyleWords
        : subj === "prop"
          ? propStyleWords
          : CHARACTER_STYLE_WORDS;
  const styleDesc = styleWordsMap[styleName] || "";
  const segments = [];
  if (rec.theme || genderWord || (subj === "character" && opts.ageBand)) {
    const identityPrefix =
      subj === "monster"
        ? `怪物身份：${[rec.theme, rec.bodyType, rec.sizeTier].filter(Boolean).join(" · ")}。`
        : subj === "scene"
          ? `场景身份：${rec.theme}无人环境空镜概念展示。`
          : subj === "prop"
            ? `道具身份：${rec.theme}独立代表性器物设定（无人物手持）。`
            : `人物身份：${rec.theme || ""}${effectiveAgeBand}${genderWord}代表性主角定妆展示。`;
    segments.push(identityPrefix);
  }
  if (styleName && styleDesc) {
    segments.push(`美术风格（${styleName}）：${styleDesc}`);
  }
  if (rec.contrastFormula) {
    segments.push(`核心美学反差公式：${rec.contrastFormula}`);
  }
  const built = buildAestheticPromptLines({
    flavorIds: subj === "character" && Array.isArray(rec.flavorIds) ? filterFlavorIdsForStyle(rec.flavorIds, styleName) : [],
    customFlavors: Array.isArray(rec.customFlavors) ? sanitizeCustomFlavorsForStyle(rec.customFlavors, styleName) : [],
    backdropId: rec.backdropId || rec.backdrop || "",
    motifId: subj === "character" ? rec.motifId || "" : "",
    paletteId: subj === "character" ? rec.paletteId || "" : "",
    customPalettePrompt: rec.palettePrompt || "",
    customBackdropPrompt: rec.backdropPrompt || "",
    cardIndex: 0,
    theme: rec.theme || "",
  });
  for (const line of built.lines) segments.push(line);
  if (subj === "character") {
    const subjectQualifier = `${opts.ageBand ? effectiveAgeBand : ""}${genderWord}`;
    segments.push(
      `展示主体：原创东方审美${subjectQualifier}主角完整造型与层叠衣饰工艺细节，五官清隽立体、体态舒展协调、双手五指自然完整，充分呈现本配方的布光、材质反光阶梯与主辅色盘。`
    );
  } else if (subj === "monster") {
    const bt = String(rec.bodyType || "").trim();
    if (bt === "灵体机关") {
      segments.push(
        "展示主体：原创非人灵体或器物化怪谈/机关造物完整躯干、异形头部/核心视觉焦点结构与高密度材质肌理（严禁画成普通人类美型俊男美女脸，绝不凭空添加恶魔双翼与龙角），充分呈现本配方的材料反差、异常光效与主辅色盘。"
      );
    } else if (bt === "人形妖魔") {
      segments.push(
        "展示主体：原创非人异形妖魔完整躯干骨架、标志性妖魔头面构造与高密度表皮肌理（避免流于普通网红美型人脸，不凭空添无设定双翼），充分呈现本配方的材质反差、氛围光效与主辅色盘。"
      );
    } else if (bt === "飞翼龙禽") {
      segments.push(
        "展示主体：原创飞翼龙禽异兽完整躯干骨架、头冠双翼与尾梢及高密度鳞羽肌理，充分呈现本配方的生物材质反差、氛围光效与主辅色盘。"
      );
    } else {
      segments.push(
        "展示主体：原创异兽完整躯干骨架、头部构造与高密度表皮肌理（不凭空添加设定之外的翼尾），充分呈现本配方的材质反差、氛围光效与主辅色盘。"
      );
    }
  } else if (subj === "scene") {
    segments.push("展示主体：完全无人的宏大纵深环境空间，兼顾前景、中景与远景建筑地形层次，充分呈现本配方的天时光影、材质肌理与主辅色盘。");
  } else {
    segments.push("展示主体：独立放置的代表性器物全貌与精密构件雕纹，无人物手持，充分呈现本配方的材料碰撞、氧化光泽与主辅色盘。");
  }
  if (opts.subjectNote) {
    segments.push(`样图试跑主体设定（仅用于本次效果展示，不改变配方通用性）：${opts.subjectNote}。`);
  }
  const body = segments.join("\n");
  const layout = findLayoutForSubject(rec.layoutId, subj) || findLayoutForSubject(getDefaultLayoutIdForSubject(subj), subj);
  const layoutId = layout?.id || getDefaultLayoutIdForSubject(subj);
  const aspectRatio = layout?.recommendedAspect || layout?.previewAspect || "16:9";
  const prompt =
    subj === "monster"
      ? applyMonsterLayout(body, layoutId)
      : subj === "scene"
        ? applySceneLayout(body, layoutId)
        : subj === "prop"
          ? applyPropLayout(body, layoutId)
          : applyCharacterLayout(body, layoutId);
  return { prompt, layoutId, aspectRatio };
}

export function createAiService(store, config, { fetchImpl = fetch } = {}) {
  let yirBalanceCache = { keyHash: "", expiresAt: 0, payload: null };

  function invalidateYirBalanceCache() {
    yirBalanceCache = { keyHash: "", expiresAt: 0, payload: null };
  }

  function formatBalanceText(balVal, cur) {
    if (balVal === undefined || balVal === null || balVal === "") return "";
    const num = Number(balVal);
    if (!Number.isFinite(num)) return `${balVal} ${cur}`.trim();
    const digits = Math.abs(num) > 0 && Math.abs(num) < 0.1 ? 4 : 2;
    if (cur === "USD") return `$${num.toFixed(digits)}`;
    if (cur === "CNY" || cur === "RMB") return `¥${num.toFixed(digits)}`;
    return `${num.toFixed(digits)} ${cur}`.trim();
  }

  function getRawConfig() {
    const saved = store.getSetting("site_ai_config_v2", null);
    const def = defaultStoredConfig();
    if (!saved || typeof saved !== "object") return def;
    const savedByKey = new Map(
      (Array.isArray(saved.imagePresets) ? saved.imagePresets : []).map((p) => [p.key, p])
    );
    const mergedPresets = DEFAULT_IMAGE_PRESETS.map((base) => {
      const prev = savedByKey.get(base.key);
      if (!prev) return { ...base, priceByResolution: { ...base.priceByResolution } };
      return {
        ...base,
        enabled: prev.enabled !== false,
        isDefault: Boolean(prev.isDefault),
        priceByResolution: normalizePriceByResolution(prev.priceByResolution, base.priceByResolution),
        ...(prev.priceSource ? { priceSource: String(prev.priceSource) } : {}),
        ...(prev.priceProvider ? { priceProvider: String(prev.priceProvider) } : {}),
        ...(prev.priceUpdatedAt ? { priceUpdatedAt: Number(prev.priceUpdatedAt) || 0 } : {}),
      };
    });
    if (!mergedPresets.some((p) => p.isDefault)) mergedPresets[0].isDefault = true;
    return {
      ...def,
      ...saved,
      imagePresets: mergedPresets,
    };
  }

  function resolveLlmKey(raw) {
    const dbKey = decryptSecret(raw.apiKeyEnc, config.appSecret);
    if (dbKey) return { key: dbKey, fromDb: true, fromEnv: Boolean(config.llmEnvApiKey) };
    if (config.llmEnvApiKey) return { key: config.llmEnvApiKey, fromDb: false, fromEnv: true };
    return { key: "", fromDb: false, fromEnv: false };
  }

  function resolveYirKey(raw) {
    const dbKey = decryptSecret(raw.yirApiKeyEnc, config.appSecret);
    if (dbKey) return { key: dbKey, fromDb: true, fromEnv: Boolean(config.yirEnvApiKey) };
    if (config.yirEnvApiKey) return { key: config.yirEnvApiKey, fromDb: false, fromEnv: true };
    return { key: "", fromDb: false, fromEnv: false };
  }

  function resolveChatModelId(raw) {
    return raw.chatModelId || RECOMMENDED_CHAT_MODELS[0].id;
  }

  function resolveChatModelVision(raw) {
    const chatModelId = resolveChatModelId(raw);
    return isVisionCapableChatModel(chatModelId) || raw.chatModelVision === true;
  }

  function getAdminAiConfig() {
    const raw = getRawConfig();
    const llm = resolveLlmKey(raw);
    const yir = resolveYirKey(raw);
    const chatModelId = resolveChatModelId(raw);
    return {
      provider: raw.provider || "yir",
      apiKeyConfigured: llm.fromDb,
      apiKeyMask: maskApiKey(llm.key),
      envKeyConfigured: llm.fromEnv,
      yirApiKeyConfigured: yir.fromDb,
      yirApiKeyMask: maskApiKey(yir.key),
      yirEnvKeyConfigured: yir.fromEnv,
      yirRoutingStrategy: raw.yirRoutingStrategy || "lowest_price",
      yirRoutingStrategies: YIR_ROUTING_STRATEGIES,
      yirMaxCostUsd: Number(raw.yirMaxCostUsd || 0),
      chatModelId,
      visionCapable: resolveChatModelVision(raw),
      recommendedChatModels: RECOMMENDED_CHAT_MODELS,
      imagePresets: raw.imagePresets,
    };
  }

  function getStudioConfig() {
    const raw = getRawConfig();
    const yir = resolveYirKey(raw);
    const llm = resolveLlmKey(raw);
    const chatModelId = resolveChatModelId(raw);
    return {
      yirConfigured: Boolean(yir.key),
      llmConfigured: Boolean(llm.key),
      chatModelId,
      visionCapable: resolveChatModelVision(raw),
      imagePresets: raw.imagePresets.map((p) => ({
        ...p,
        available: true,
      })),
    };
  }

  function saveAdminAiConfig(patch = {}) {
    const cur = getRawConfig();
    const prevChatModelId = cur.chatModelId;
    if (typeof patch.chatModelId === "string" && patch.chatModelId.trim()) {
      cur.chatModelId = patch.chatModelId.trim().slice(0, 140);
    }
    if (typeof patch.chatModelVision === "boolean") {
      cur.chatModelVision = patch.chatModelVision;
    } else if (cur.chatModelId !== prevChatModelId) {
      cur.chatModelVision = null;
    }
    if (typeof patch.yirRoutingStrategy === "string" && patch.yirRoutingStrategy.trim()) {
      cur.yirRoutingStrategy = patch.yirRoutingStrategy.trim().slice(0, 40);
    }
    if (patch.yirMaxCostUsd !== undefined) {
      cur.yirMaxCostUsd = Math.max(0, Math.min(10, Number(patch.yirMaxCostUsd) || 0));
    }
    if (patch.clearApiKey) {
      cur.apiKeyEnc = "";
    } else if (typeof patch.apiKey === "string" && patch.apiKey.trim()) {
      cur.apiKeyEnc = encryptSecret(patch.apiKey.trim(), config.appSecret);
    }
    if (patch.clearYirApiKey) {
      cur.yirApiKeyEnc = "";
    } else if (typeof patch.yirApiKey === "string" && patch.yirApiKey.trim()) {
      cur.yirApiKeyEnc = encryptSecret(patch.yirApiKey.trim(), config.appSecret);
    }
    if (Array.isArray(patch.imagePresets) && patch.imagePresets.length) {
      const existingByKey = new Map((cur.imagePresets || []).map((x) => [x.key, x]));
      cur.imagePresets = patch.imagePresets.map((p) => {
        const base = DEFAULT_IMAGE_PRESETS.find((d) => d.key === p.key) || {};
        const prev = existingByKey.get(p.key) || {};
        const fallbackPrices = prev.priceByResolution || base.priceByResolution;
        return {
          ...base,
          ...prev,
          key: String(p.key || base.key || "").trim(),
          brand: String(p.brand ?? base.brand ?? ""),
          label: String(p.label ?? base.label ?? p.key),
          aspectRatio: String(p.aspectRatio ?? base.aspectRatio ?? "16:9"),
          enabled: p.enabled !== false,
          isDefault: Boolean(p.isDefault),
          yirModel: String(p.yirModel ?? base.yirModel ?? p.key),
          priceByResolution: p.priceByResolution
            ? normalizePriceByResolution(p.priceByResolution, fallbackPrices)
            : normalizePriceByResolution(fallbackPrices, base.priceByResolution),
        };
      });
    }
    store.setSetting("site_ai_config_v2", cur);
    invalidateYirBalanceCache();
    return getAdminAiConfig();
  }

  function loadVisionImageDataUrl(imageRef = "") {
    const clean = String(imageRef || "").trim();
    if (!clean) return "";
    const MAX_VISION_BYTES = 6 * 1024 * 1024;
    if (clean.startsWith("asset:")) {
      const name = clean.slice(6).replace(/^\/+/, "");
      if (!/^[a-zA-Z0-9._-]+\.(webp|png|jpg|jpeg)$/i.test(name)) return "";
      const pubDir = config.publicDir ? path.resolve(config.publicDir) : "";
      if (!pubDir) return "";
      const full = path.resolve(pubDir, "assets", name);
      if (!full.startsWith(path.join(pubDir, "assets") + path.sep) || !fs.existsSync(full)) return "";
      const stat = fs.statSync(full);
      if (!stat.isFile() || stat.size === 0 || stat.size > MAX_VISION_BYTES) return "";
      const ext = path.extname(name).toLowerCase();
      const mime = ext === ".png" ? "image/png" : ext === ".jpg" || ext === ".jpeg" ? "image/jpeg" : "image/webp";
      return `data:${mime};base64,${fs.readFileSync(full).toString("base64")}`;
    }
    const found =
      resolveMediaFile(store, config.mediaDir, clean, { variant: "thumb" }) ||
      resolveMediaFile(store, config.mediaDir, clean, { variant: "original" });
    if (!found || !found.fullPath || found.sizeBytes > MAX_VISION_BYTES) return "";
    try {
      const buf = fs.readFileSync(found.fullPath);
      if (!buf.length || buf.length > MAX_VISION_BYTES) return "";
      return `data:${found.mime || "image/webp"};base64,${buf.toString("base64")}`;
    } catch {
      return "";
    }
  }

  async function callLlm({
    systemPrompt,
    userPrompt,
    overrideKey = "",
    overrideModel = "",
    maxTokens = 4096,
    temperature = 0.75,
    imageDataUrl = "",
  }) {
    const raw = getRawConfig();
    const key = String(overrideKey || "").trim() || resolveLlmKey(raw).key;
    const baseUrl = normalizeBaseUrl(raw.llmBaseUrl, config.llmBaseUrl);
    const model = String(overrideModel || "").trim() || resolveChatModelId(raw);
    if (!key) {
      const err = new Error("请先在「站点 AI 设置」中填入并保存文本大模型 API Key");
      err.status = 400;
      err.code = "AI_KEY_MISSING";
      throw err;
    }
    const endpoint = baseUrl.endsWith("/chat/completions") ? baseUrl : `${baseUrl}/chat/completions`;
    const userContent = imageDataUrl
      ? [
          { type: "text", text: userPrompt },
          { type: "image_url", image_url: { url: imageDataUrl, detail: "auto" } },
        ]
      : userPrompt;
    const retryDelayMs = fetchImpl === fetch ? 500 : 20;
    let curMaxTokens = Math.max(1024, Math.min(16384, Number(maxTokens || 4096)));
    let lastErr = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 90000);
      try {
        const res = await fetchImpl(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${key}`,
          },
          body: JSON.stringify({
            model,
            temperature: Number.isFinite(Number(temperature)) ? Number(temperature) : 0.75,
            max_tokens: curMaxTokens,
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: userContent },
            ],
          }),
          signal: controller.signal,
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          const msg = data?.error?.message || data?.message || `上游 LLM 返回 HTTP ${res.status}`;
          const err = new Error(`文本模型调用失败：${msg}`);
          err.status = 502;
          err.upstreamStatus = res.status;
          const retryableHttp = res.status === 429 || res.status === 502 || res.status === 503 || res.status === 504;
          if (attempt === 0 && retryableHttp) {
            lastErr = err;
            await new Promise((r) => setTimeout(r, retryDelayMs));
            continue;
          }
          throw err;
        }
        const choice = data?.choices?.[0];
        const text = String(choice?.message?.content || "").trim();
        const truncated = choice?.finish_reason === "length";
        if (!text) {
          const err = new Error("文本模型返回为空");
          err.status = 502;
          if (attempt === 0) {
            lastErr = err;
            curMaxTokens = Math.min(16384, Math.max(curMaxTokens * 2, 8192));
            await new Promise((r) => setTimeout(r, retryDelayMs));
            continue;
          }
          throw err;
        }
        if (attempt === 0 && truncated && curMaxTokens < 16384) {
          curMaxTokens = Math.min(16384, Math.max(curMaxTokens * 2, 8192));
          await new Promise((r) => setTimeout(r, retryDelayMs));
          continue;
        }
        return { text, model };
      } finally {
        clearTimeout(timer);
      }
    }
    throw lastErr || new Error("文本模型返回为空");
  }

  async function getYirBalance({ forceRefresh = false } = {}) {
    const raw = getRawConfig();
    const key = resolveYirKey(raw).key;
    if (!key) {
      return { configured: false, ok: false, balance: null, currency: "USD", formatted: "", message: "未配置 Yir.ai Key" };
    }
    const keyHash = crypto.createHash("sha256").update(key).digest("hex").slice(0, 16);
    const now = Date.now();
    if (!forceRefresh && yirBalanceCache.payload && yirBalanceCache.keyHash === keyHash && now < yirBalanceCache.expiresAt) {
      return yirBalanceCache.payload;
    }
    const baseUrl = normalizeBaseUrl(raw.yirBaseUrl, config.yirBaseUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetchImpl(`${baseUrl}/balance`, {
        headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
        signal: controller.signal,
      });
      if (!res.ok) {
        return {
          configured: true,
          ok: false,
          balance: null,
          currency: "USD",
          formatted: "",
          message: `查询余额失败（HTTP ${res.status}）`,
        };
      }
      const data = await res.json().catch(() => null);
      const balVal =
        data?.available_amount ??
        data?.data?.available_amount ??
        data?.total_amount ??
        data?.balance ??
        data?.data?.balance ??
        data?.remain_balance ??
        data?.data?.remain_balance ??
        data?.available_balance ??
        null;
      const heldVal = data?.held_amount ?? data?.data?.held_amount ?? null;
      const cur = String(data?.currency || data?.data?.currency || "USD").toUpperCase();
      const balNum = balVal !== null && balVal !== undefined && Number.isFinite(Number(balVal)) ? Number(balVal) : null;
      const heldNum = heldVal !== null && heldVal !== undefined && Number.isFinite(Number(heldVal)) ? Number(heldVal) : 0;
      const formatted = formatBalanceText(balVal, cur);
      const payload = {
        configured: true,
        ok: true,
        balance: balNum,
        held: heldNum,
        currency: cur,
        formatted: formatted || "--",
        updatedAt: new Date(now).toISOString(),
      };
      yirBalanceCache = { keyHash, expiresAt: now + 30_000, payload };
      return payload;
    } catch (err) {
      return {
        configured: true,
        ok: false,
        balance: null,
        currency: "USD",
        formatted: "",
        message: err?.message || "连接 Yir.ai 失败",
      };
    } finally {
      clearTimeout(timer);
    }
  }

  async function testKey({ provider = "runninghub_llm", apiKey = "", chatModelId = "" } = {}) {
    const raw = getRawConfig();
    if (provider === "yir") {
      const key = String(apiKey || "").trim() || resolveYirKey(raw).key;
      if (!key) return { ok: false, message: "请先输入 Yir.ai API Key" };
      const baseUrl = normalizeBaseUrl(raw.yirBaseUrl, config.yirBaseUrl);
      try {
        let res = await fetchImpl(`${baseUrl}/balance`, {
          headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
        });
        if (res.status === 404) {
          res = await fetchImpl(`${baseUrl}/models`, {
            headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
          });
        }
        if (!res.ok) {
          return { ok: false, message: `Yir.ai 返回 HTTP ${res.status}` };
        }
        const data = await res.json().catch(() => null);
        const balVal =
          data?.available_amount ??
          data?.data?.available_amount ??
          data?.total_amount ??
          data?.balance ??
          data?.data?.balance;
        const cur = String(data?.currency || data?.data?.currency || "USD").toUpperCase();
        const formatted = formatBalanceText(balVal, cur);
        return { ok: true, balance: formatted || "连通正常" };
      } catch (err) {
        return { ok: false, message: err?.message || "连接 Yir.ai 失败" };
      }
    }

    const key = String(apiKey || "").trim() || resolveLlmKey(raw).key;
    if (!key) return { ok: false, message: "请先输入文本大模型 API Key" };
    const testModelId = String(chatModelId || "").trim().slice(0, 140) || resolveChatModelId(raw);
    try {
      const out = await callLlm({
        systemPrompt: "Reply OK only.",
        userPrompt: "OK",
        overrideKey: key,
        overrideModel: testModelId,
      });
      return { ok: true, model: out.model || testModelId, message: out.text.slice(0, 40) };
    } catch (err) {
      return { ok: false, message: err?.message || "文本接口连通测试失败" };
    }
  }

  function parseLiveTokenPricePer1M(priceNode) {
    if (!priceNode || typeof priceNode !== "object") return { effective: null, list: null };
    const unit = String(priceNode.unit || "USD/1K").trim().toUpperCase();
    const multiplier = unit.includes("1M") ? 1 : unit.includes("1K") ? 1000 : 1000;
    const toPer1M = (rawVal) => {
      if (rawVal === null || rawVal === undefined || rawVal === "") return null;
      const n = Number(rawVal);
      if (!Number.isFinite(n) || n < 0) return null;
      return Math.round(n * multiplier * 10000) / 10000;
    };
    const list = toPer1M(priceNode.amount ?? priceNode.unitPrice);
    const disc = toPer1M(priceNode.discountAmount ?? priceNode.discountUnitPrice);
    return { effective: disc != null ? disc : list, list };
  }

  function normalizeLiveChatModel(m) {
    const id = String(m?.id || "").trim();
    if (!id) return null;
    const pricing = m?.pricing && typeof m.pricing === "object" ? m.pricing : {};
    let inPrice = parseLiveTokenPricePer1M(pricing.input);
    let outPrice = parseLiveTokenPricePer1M(pricing.output);
    // Support OpenRouter-style per-token prompt/completion pricing fallback
    if (inPrice.effective == null && pricing.prompt != null) {
      const n = Number(pricing.prompt);
      if (Number.isFinite(n) && n >= 0) {
        const val = Math.round(n * 1_000_000 * 10000) / 10000;
        inPrice = { effective: val, list: val };
      }
    }
    if (outPrice.effective == null && pricing.completion != null) {
      const n = Number(pricing.completion);
      if (Number.isFinite(n) && n >= 0) {
        const val = Math.round(n * 1_000_000 * 10000) / 10000;
        outPrice = { effective: val, list: val };
      }
    }
    const rawRate = Number(pricing.discountRate);
    const discountRate = Number.isFinite(rawRate) && rawRate > 0 && rawRate <= 1 ? Math.round(rawRate * 1000) / 1000 : null;
    const caps = m?.capabilities && typeof m.capabilities === "object" ? m.capabilities : {};
    // The gateway's capabilities.vision flag is unreliable (e.g. claude-sonnet-4.6 is reported
    // vision:false yet answers image questions correctly). Distill decides vision via
    // isVisionCapableChatModel, so the UI badge must reflect the same decision.
    const vision = caps.vision === true || isVisionCapableChatModel(id);
    const reasoning = Boolean(caps.reasoning || caps.thinking);
    const isFree = Boolean(caps.free || (inPrice.effective === 0 && outPrice.effective === 0));
    const hasPrice = inPrice.effective != null || outPrice.effective != null;
    return {
      id,
      ...(inPrice.effective != null ? { inputPer1M: inPrice.effective } : {}),
      ...(outPrice.effective != null ? { outputPer1M: outPrice.effective } : {}),
      ...(inPrice.list != null ? { listInputPer1M: inPrice.list } : {}),
      ...(outPrice.list != null ? { listOutputPer1M: outPrice.list } : {}),
      ...(discountRate != null ? { discountRate } : {}),
      vision,
      reasoning,
      ...(isFree ? { free: true } : {}),
      ...(hasPrice ? { priceSource: "live" } : {}),
    };
  }

  async function fetchChatModels() {
    const raw = getRawConfig();
    const key = resolveLlmKey(raw).key;
    const baseUrl = normalizeBaseUrl(raw.llmBaseUrl, config.llmBaseUrl);
    try {
      const headers = { Accept: "application/json" };
      if (key) headers.Authorization = `Bearer ${key}`;
      const res = await fetchImpl(`${baseUrl}/models`, { headers });
      const data = await res.json().catch(() => null);
      const list = Array.isArray(data?.data)
        ? data.data
            .filter((m) => m && m.id && m.capabilities?.chat !== false)
            .map((m) => normalizeLiveChatModel(m))
            .filter(Boolean)
        : [];
      return { models: list, recommended: RECOMMENDED_CHAT_MODELS };
    } catch {
      return { models: [], recommended: RECOMMENDED_CHAT_MODELS };
    }
  }

  let imagePriceCache = { baseUrl: "", expiresAt: 0, payload: null };

  function parseYirModelSpecificationPrices(specifications) {
    const specs = Array.isArray(specifications) ? specifications : [];
    const tiers = {};
    const providers = {};
    for (const sp of specs) {
      if (!sp || typeof sp !== "object") continue;
      if (sp.operation && sp.operation !== "generate_image") continue;
      const lbl = String(sp.specification_label || "");
      const m = lbl.match(/\b(1K|2K|4K)\b/i);
      if (!m) continue;
      const tier = m[1].toUpperCase();
      const channels = Array.isArray(sp.channels) ? sp.channels : [];
      for (const ch of channels) {
        if (!ch || ch.availability === "unavailable") continue;
        const micros = Number(ch.amount_micros);
        if (!Number.isFinite(micros) || micros <= 0) continue;
        const usd = Math.round((micros / 1_000_000) * 10000) / 10000;
        if (tiers[tier] === undefined || usd < tiers[tier]) {
          tiers[tier] = usd;
          providers[tier] = String(ch.provider_label || ch.provider_code || "").trim();
        }
      }
    }
    const foundTiers = Object.keys(tiers);
    if (!foundTiers.length) return null;
    const primaryProvider = providers["1K"] || providers["2K"] || providers["4K"] || "";
    return { tiers, provider: primaryProvider };
  }

  async function fetchImagePresetPrices({ forceRefresh = false } = {}) {
    const raw = getRawConfig();
    const yirKey = resolveYirKey(raw).key;
    const yirBase = normalizeBaseUrl(raw.yirBaseUrl, config.yirBaseUrl);
    const now = Date.now();
    if (!forceRefresh && imagePriceCache.payload && imagePriceCache.baseUrl === yirBase && now < imagePriceCache.expiresAt) {
      return imagePriceCache.payload;
    }
    const headers = { Accept: "application/json" };
    if (yirKey) headers.Authorization = `Bearer ${yirKey}`;
    let liveCount = 0;
    const updatedPresets = await Promise.all(
      (raw.imagePresets || []).map(async (preset) => {
        const modelId = String(preset.yirModel || "").trim();
        if (!modelId) return { ...preset, priceSource: preset.priceSource || "reference" };
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 10000);
        try {
          const res = await fetchImpl(`${yirBase}/models/${modelId}`, { headers, signal: controller.signal });
          if (!res.ok) return { ...preset, priceSource: preset.priceSource || "reference" };
          const data = await res.json().catch(() => null);
          const parsed = parseYirModelSpecificationPrices(data?.specifications);
          if (!parsed) return { ...preset, priceSource: preset.priceSource || "reference" };
          liveCount += 1;
          const mergedPrices = normalizePriceByResolution(
            {
              "1K": parsed.tiers["1K"] ?? preset.priceByResolution?.["1K"],
              "2K": parsed.tiers["2K"] ?? preset.priceByResolution?.["2K"],
              "4K": parsed.tiers["4K"] ?? preset.priceByResolution?.["4K"],
            },
            preset.priceByResolution
          );
          return {
            ...preset,
            priceByResolution: mergedPrices,
            priceSource: "live",
            priceProvider: parsed.provider || "",
            priceUpdatedAt: now,
          };
        } catch {
          return { ...preset, priceSource: preset.priceSource || "reference" };
        } finally {
          clearTimeout(timer);
        }
      })
    );
    if (liveCount > 0) {
      const latest = getRawConfig();
      const byKey = new Map(updatedPresets.map((p) => [p.key, p]));
      latest.imagePresets = (latest.imagePresets || []).map((orig) => {
        const synced = byKey.get(orig.key);
        if (!synced || synced.priceSource !== "live") return orig;
        return {
          ...orig,
          priceByResolution: synced.priceByResolution,
          priceSource: "live",
          priceProvider: synced.priceProvider || "",
          priceUpdatedAt: synced.priceUpdatedAt || now,
        };
      });
      store.setSetting("site_ai_config_v2", latest);
    }
    const payload = {
      ok: liveCount > 0,
      liveCount,
      totalCount: updatedPresets.length,
      updatedAt: now,
      imagePresets: updatedPresets,
    };
    if (liveCount > 0) {
      imagePriceCache = { baseUrl: yirBase, expiresAt: now + 10 * 60 * 1000, payload };
    }
    return payload;
  }

  function isSameOriginUrl(targetUrl, baseUrl) {
    try {
      const a = new URL(String(targetUrl || ""));
      const b = new URL(String(baseUrl || ""));
      return Boolean(a.protocol && a.host && a.protocol === b.protocol && a.host.toLowerCase() === b.host.toLowerCase());
    } catch {
      return false;
    }
  }

  function extractYirOutputUrl(obj) {
    if (!obj || typeof obj !== "object") return "";
    const result = obj.result;
    if (result && typeof result === "object") {
      if (Array.isArray(result.files) && result.files.length) {
        const first = result.files[0];
        if (typeof first === "string" && first.trim()) return first.trim();
        if (first && typeof first === "object" && first.url) return String(first.url).trim();
      }
      for (const k of ["url", "image_url", "imageUrl"]) {
        if (result[k]) return String(result[k]).trim();
      }
    }
    for (const key of ["outputs", "files", "data", "images"]) {
      const arr = obj[key];
      if (Array.isArray(arr) && arr.length) {
        const first = arr[0];
        if (typeof first === "string" && first.trim()) return first.trim();
        if (first && typeof first === "object") {
          for (const k of ["url", "image_url", "imageUrl"]) {
            if (first[k]) return String(first[k]).trim();
          }
        }
      }
    }
    return "";
  }

  async function callYirImage({ jobId = "", modelKey = "gpt-2", prompt, aspectRatio = "16:9", resolution = "1K" }) {
    const raw = getRawConfig();
    const key = resolveYirKey(raw).key;
    if (!key) {
      throw new Error("请先在「站点 AI 设置」中配置并保存 Yir.ai 生图 API Key");
    }
    const preset = raw.imagePresets.find((p) => p.key === modelKey) || raw.imagePresets[0] || DEFAULT_IMAGE_PRESETS[0];
    const baseUrl = normalizeBaseUrl(raw.yirBaseUrl, config.yirBaseUrl);
    const endpoint = baseUrl.endsWith("/images/generations") ? baseUrl : `${baseUrl}/images/generations`;
    const prefMap = { lowest_price: "cost", auto: "balanced", fastest: "speed" };
    const ar = String(aspectRatio || preset.aspectRatio || "16:9").trim();
    const rawRes = String(resolution || "1K").trim().toUpperCase();
    const resTier = ["1K", "2K", "4K"].includes(rawRes) ? rawRes : "1K";
    const body = {
      model: preset.yirModel || preset.key || "openai/gpt-image-2",
      input: { type: "text", prompt },
      parameters: { resolution: resTier, aspect_ratio: ar, n: 1 },
      routing: { preference: prefMap[raw.yirRoutingStrategy] || "cost" },
    };
    if (Number(raw.yirMaxCostUsd || 0) > 0) {
      body.max_cost = Math.round(Number(raw.yirMaxCostUsd) * 10000) / 10000;
    }

    const idempotencyKey = `jj-${String(jobId || crypto.randomBytes(8).toString("hex")).replace(/[^a-zA-Z0-9_-]/g, "")}`;
    const downloadFromYir = async (imgUrl) => {
      const headers = isSameOriginUrl(imgUrl, baseUrl) ? { Authorization: `Bearer ${key}` } : {};
      return await downloadAndSaveImage(store, config.mediaDir, imgUrl, fetchImpl, { headers });
    };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 120000);
    try {
      const res = await fetchImpl(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          Authorization: `Bearer ${key}`,
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const msg = data?.error?.message || data?.message || `HTTP ${res.status}`;
        throw new Error(`生图接口返回失败：${msg}`);
      }
      const firstB64 = data?.data?.[0]?.b64_json || data?.images?.[0]?.b64_json || "";
      if (firstB64) {
        return saveImageBuffer(store, config.mediaDir, Buffer.from(firstB64, "base64"), "generated");
      }
      const directUrl = extractYirOutputUrl(data);
      if (directUrl) {
        return await downloadFromYir(directUrl);
      }
      // Yir.ai async job polling: GET /v1/jobs/{id}
      const upstreamJobId = data?.id || data?.job_id || data?.data?.id || "";
      if (upstreamJobId) {
        const pollIntervalMs = fetchImpl === fetch ? 2500 : 20;
        let transientErrors = 0;
        for (let i = 0; i < 90; i++) {
          await new Promise((r) => setTimeout(r, pollIntervalMs));
          const pollRes = await fetchImpl(`${baseUrl}/jobs/${encodeURIComponent(upstreamJobId)}`, {
            headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
          });
          if (!pollRes.ok) {
            if ([429, 500, 502, 503, 504].includes(pollRes.status) && transientErrors < 5) {
              transientErrors += 1;
              continue;
            }
            const errJson = await pollRes.json().catch(() => null);
            const errMsg = errJson?.error?.message || errJson?.message || `HTTP ${pollRes.status}`;
            throw new Error(`Yir.ai 状态查询失败：${errMsg}`);
          }
          transientErrors = 0;
          const pollData = await pollRes.json().catch(() => null);
          const st = String(pollData?.status || pollData?.state || "").toLowerCase();
          if (st === "succeeded" || st === "completed" || st === "success") {
            const url = extractYirOutputUrl(pollData);
            if (!url) throw new Error("Yir.ai 任务完成但未返回图片链接");
            return await downloadFromYir(url);
          }
          if (st === "failed" || st === "error" || st === "cancelled" || st === "canceled") {
            throw new Error(pollData?.error?.message || pollData?.message || "Yir.ai 生图任务失败");
          }
        }
        throw new Error("Yir.ai 生图任务轮询超时");
      }
      throw new Error("无法解析生图返回的图片字段");
    } finally {
      clearTimeout(timer);
    }
  }

  function submitImageBatch({
    idempotencyKey = "",
    modelKey = "gpt-2",
    items = [],
    ownerUserKey = "",
    onTaskFailed = null,
  } = {}) {
    if (idempotencyKey) {
      const existing = store.findTasksByIdempotencyKey(idempotencyKey, ownerUserKey);
      if (existing.length) {
        return { replayed: true, jobs: existing, completions: [] };
      }
    }
    const cleanItems = (Array.isArray(items) ? items : []).slice(0, 10).filter((it) => String(it?.prompt || "").trim());
    if (!cleanItems.length) {
      const err = new Error("请至少勾选 1 张候选方案卡后再提交生图");
      err.status = 400;
      err.code = "BAD_REQUEST";
      throw err;
    }

    const jobs = [];
    const completions = [];
    for (const item of cleanItems) {
      const prompt = String(item.prompt || "").trim();
      const params = {
        prompt,
        title: String(item.title || "").trim().slice(0, 160),
        aspectRatio: String(item.aspectRatio || "16:9"),
        resolution: String(item.resolution || "1K").toUpperCase(),
        layoutKey: String(item.layoutKey || ""),
      };
      const job = store.createTask({
        idempotencyKey,
        ownerUserKey,
        mode: "image",
        status: "running",
        modelId: String(modelKey || "gpt-2"),
        params,
      });
      jobs.push(job);

      const p = (async () => {
        try {
          const media = await callYirImage({
            jobId: job.id,
            modelKey: job.modelId,
            prompt,
            aspectRatio: params.aspectRatio,
            resolution: params.resolution,
          });
          invalidateYirBalanceCache();
          return store.updateTask(job.id, {
            status: "succeeded",
            imageId: media.id,
            output: { imageId: media.id },
            errorMessage: "",
          });
        } catch (err) {
          if (typeof onTaskFailed === "function") {
            try {
              onTaskFailed(job, err);
            } catch {
              // ignore refund callback error
            }
          }
          return store.updateTask(job.id, {
            status: "failed",
            errorMessage: err?.message || String(err),
          });
        }
      })();
      completions.push(p);
    }

    return { replayed: false, jobs, completions };
  }

  function stripLayoutHeaderNoise(text) {
    let s = String(text || "").trim();
    // Strip accidental LLM-echoed layout markers, aspect ratios, dividers, bilingual annotations & panel breakdowns
    s = s.replace(/^[【\[]\s*(?:[RMSP]?\d{1,2})\s*[·・:：\-\s]*[^】\]]{1,28}[】\]]\s*/u, "");
    s = sanitizeSubjectBodyForLayout(s, { targetBackdropMode: "flexible" });
    return s.trim();
  }

  function cleanVariantText(raw) {
    let s = String(raw || "").trim();
    s = s.replace(/^```(?:json|text|markdown)?\s*/i, "").replace(/\s*```$/i, "").trim();
    s = s.replace(/^\[\s*"?/, "").replace(/"?\s*\]$/, "").trim();
    s = s.replace(/^["“]+/, "").replace(/["”]+,?\s*$/, "").trim();
    s = s.replace(/\\n/g, "\n").replace(/\\"/g, '"');
    s = s.replace(/^(?:(?:方案|组合|版本|Variant|Option)\s*#?\d+\s*[：:.\-—]*\s*|\d+[.、)]\s*)/i, "").trim();
    return s;
  }

  function sanitizeMatchedRecipeLabel(raw) {
    let val = String(raw || "").trim();
    if (!val) return "";
    const quoted = val.match(/^[《「『"“【\[]\s*([^》」』"”】\]]{1,36})\s*[》」』"”】\]]/u);
    if (quoted?.[1]) {
      val = quoted[1].trim();
    } else {
      val = val
        .replace(/\s*(?:[·・]\s*)?[\[(（【].*$/u, "")
        .replace(/\s*[：:].*$/u, "")
        .replace(/\s+[—–-]{1,2}\s+.*$/u, "")
        .replace(/^[《「『"“【\[]+|[》」』"”】\]]+$/gu, "")
        .trim();
    }
    if (!val || /^(?:无|none|null|不套用|自创|自由创作)$/iu.test(val)) return "";
    return val.slice(0, 32);
  }

  function splitVariantTitleAndPrompt(rawBlock) {
    const cleaned = cleanVariantText(rawBlock);
    if (!cleaned) return { title: "", matchedRecipeLabel: "", prompt: "" };
    const lines = cleaned.split(/\r?\n/);
    let title = "";
    let matchedRecipeLabel = "";
    let startIdx = 0;
    const normalizeMetaLine = (line) =>
      String(line || "")
        .trim()
        .replace(/^[#>*\s]+/u, "")
        .replace(/\*\*/gu, "")
        .trim();
    // Scan leading meta lines (title / matched recipe), tolerating blank lines and markdown emphasis between them
    for (let i = 0; i < Math.min(lines.length, 6); i += 1) {
      const meta = normalizeMetaLine(lines[i]);
      if (!meta) {
        if (title || matchedRecipeLabel) {
          startIdx = i + 1;
          continue;
        }
        startIdx = i + 1;
        continue;
      }
      const titleMatch = !title && meta.match(/^(?:标题|名称|名号|角色名|怪物名|场景名|道具名|器物名|Title)[：:]\s*(.+)$/iu);
      if (titleMatch) {
        title = stripLayoutHeaderNoise(titleMatch[1])
          .replace(/^[《「『"“【\[]+|[》」』"”】\]]+$/gu, "")
          .replace(/^(?:(?:角色|怪物|场景|道具)?方案\s*\d+\s*[·\-—：:]?\s*)/u, "")
          .trim()
          .slice(0, 32);
        startIdx = i + 1;
        continue;
      }
      const recipeMatch = meta.match(/^(?:参考配方|选用配方|匹配配方|Matched Recipe|Recipe)[：:]\s*(.*)$/iu);
      if (recipeMatch) {
        matchedRecipeLabel = sanitizeMatchedRecipeLabel(recipeMatch[1]);
        startIdx = i + 1;
        continue;
      }
      break;
    }
    if (startIdx >= lines.length) {
      // Defensive: never return an empty prompt when the model only sent meta-looking lines
      startIdx = title ? 1 : 0;
    }
    const prompt = stripLayoutHeaderNoise(lines.slice(startIdx).join("\n").trim());
    return { title, matchedRecipeLabel, prompt };
  }

  function recoverTruncatedJsonArrayStrings(raw) {
    const trimmed = String(raw || "").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
    if (!trimmed.startsWith("[")) return [];
    const items = [];
    let i = 1;
    const len = trimmed.length;
    while (i < len) {
      while (i < len && /[\s,]/.test(trimmed[i])) i += 1;
      if (i >= len || trimmed[i] === "]") break;
      if (trimmed[i] !== '"') break;
      i += 1;
      let buf = "";
      let escaped = false;
      while (i < len) {
        const ch = trimmed[i++];
        if (escaped) {
          if (ch === "n") buf += "\n";
          else if (ch === "t") buf += "\t";
          else buf += ch;
          escaped = false;
          continue;
        }
        if (ch === "\\") {
          escaped = true;
          continue;
        }
        if (ch === '"') break;
        buf += ch;
      }
      const clean = cleanVariantText(buf);
      if (clean.length >= 20) items.push(clean);
    }
    return items;
  }

  function parseAgentVariants(rawText, expectedCount = 4) {
    const raw = String(rawText || "").trim();
    if (!raw) return [];
    const maxN = Math.max(1, Math.min(8, Number(expectedCount || 4)));

    // 1. Primary delimiter format: ===VARIANT===
    if (/={3,}\s*VARIANT\s*={3,}/i.test(raw)) {
      const parts = raw
        .split(/\r?\n?\s*={3,}\s*VARIANT\s*={3,}\s*\r?\n?/i)
        .map(cleanVariantText)
        .filter((s) => s.length >= 16);
      if (parts.length) return parts.slice(0, maxN);
    }

    // 2. Clean JSON array
    const parsed = parseJsonLoose(raw);
    if (Array.isArray(parsed)) {
      const items = parsed
        .map((v) => cleanVariantText(typeof v === "string" ? v : v?.prompt || v?.text || ""))
        .filter((s) => s.length >= 16);
      if (items.length) return items.slice(0, maxN);
    }

    // 3. Truncated JSON array recovery (prevents raw '["...' leak into single card)
    if (raw.replace(/^```(?:json)?\s*/i, "").trim().startsWith("[")) {
      const recovered = recoverTruncatedJsonArrayStrings(raw);
      if (recovered.length) return recovered.slice(0, maxN);
    }

    // 4. Horizontal rule separator (---)
    if (/\r?\n\s*-{3,}\s*\r?\n/.test(raw)) {
      const parts = raw
        .split(/\r?\n\s*-{3,}\s*\r?\n/)
        .map(cleanVariantText)
        .filter((s) => s.length >= 16);
      if (parts.length) return parts.slice(0, maxN);
    }

    // 5. Title-line separated variants (each variant starts with "标题：")
    const titleStarts = raw.match(/^[ \t]*(?:标题|Title)[：:]/gimu) || [];
    if (titleStarts.length >= 2) {
      const parts = raw
        .split(/\r?\n(?=[ \t]*(?:标题|Title)[：:])/iu)
        .map(cleanVariantText)
        .filter((s) => s.length >= 16);
      if (parts.length) return parts.slice(0, maxN);
    }

    // 6. Single requested variant: keep the whole multi-paragraph answer instead of only its first paragraph
    if (maxN === 1) {
      const whole = cleanVariantText(raw);
      return whole ? [whole] : [];
    }

    // 7. Fallback paragraph split
    const paras = raw
      .split(/\n{2,}/)
      .map(cleanVariantText)
      .filter((s) => s.length >= 16);
    return (paras.length ? paras : [cleanVariantText(raw)].filter(Boolean)).slice(0, maxN);
  }

  function detectBlueprintTargetStyle(promptText = "") {
    const raw = String(promptText || "");
    const m =
      raw.match(/目标画风基线[（(]([^）)]+)[）)]/u) ||
      raw.match(/跨画风强制转译指令[^。\n]*锁定目标画风[「《]([^」》]+)[」》]/u) ||
      raw.match(/筛选条件[：:][^\n]*画风[：:]\s*([^\s/。\n]+)/u);
    return m ? normalizeCanonicalStyle(m[1]) : "";
  }

  async function enforceVariantStyleCompliance(variantItems, targetStyle) {
    const normStyle = normalizeCanonicalStyle(targetStyle);
    if (!normStyle || !Array.isArray(variantItems) || !variantItems.length) {
      return {
        items: variantItems,
        styleAudit: { targetStyle: normStyle, checked: Boolean(normStyle), autoFixedCount: 0, remainingViolations: [] },
      };
    }
    let autoFixedCount = 0;
    const remainingViolations = [];
    const checkedItems = [];

    for (const item of variantItems) {
      let curPrompt = String(item.prompt || "").trim();
      let audit = auditPromptStyleCompliance(curPrompt, normStyle);
      if (!audit.ok) {
        const issuesDesc = [
          ...audit.violations.map((v) => `含违规词「${v}」`),
          ...(audit.missingAnchor ? ["缺少明确的实拍摄影/真人自然肤质与物理材质锚点"] : []),
        ].join("、");
        try {
          const { text: rewritten } = await callLlm({
            temperature: 0.25,
            maxTokens: 4096,
            systemPrompt:
              `你是资深电影实拍与概念设定提示词质检总监。你正在对一段目标画风为「${normStyle}」的中文生图提示词做画风材质纠偏。\n` +
              `任务：完整保留原提示词的人物身份、服饰形制、配色色盘、工艺结构、构图与情绪，但彻底消除所有不符合「${normStyle}」的材质/渲染词，并强化「${normStyle}」的真实光学与物理质感描写。\n` +
              (normStyle === "真人写实"
                ? "特别铁律：严禁在正文中保留或肯定使用 BJD、伪BJD、冷白瓷肌、柔焦磨皮、次表面散射、SSS、PBR、3D国漫、半写实国漫、漫剧、玻璃瞳、人偶、九头身、CG渲染等非写实词；必须改为真人演员实拍自然肤质毛孔、真实发丝、真实布料金属玉石光学反射与 85mm/35mm 实拍摄影质感。\n"
                : "") +
              "只输出纠偏后的纯中文提示词正文，不要输出标题、解释、引号或版式编号。",
            userPrompt: `检测出的画风材质冲突：${issuesDesc}\n\n原提示词正文：\n${curPrompt}`,
          });
          const cleaned = stripLayoutHeaderNoise(cleanVariantText(rewritten));
          if (cleaned.length >= 16) {
            curPrompt = cleaned;
          }
        } catch {
          // Fall through to deterministic safety sanitizer below
        }
        audit = auditPromptStyleCompliance(curPrompt, normStyle);
        if (!audit.ok && normStyle === "真人写实") {
          curPrompt = sanitizePromptForRealismFallback(curPrompt);
          audit = auditPromptStyleCompliance(curPrompt, normStyle);
        }
        autoFixedCount += 1;
        if (!audit.ok) {
          remainingViolations.push(...audit.violations);
        }
      }
      checkedItems.push({ ...item, prompt: curPrompt });
    }

    return {
      items: checkedItems,
      styleAudit: {
        targetStyle: normStyle,
        checked: true,
        autoFixedCount,
        remainingViolations: [...new Set(remainingViolations)],
      },
    };
  }

  async function runAgentGoalGenerate({ prompt = "", goal = "", count = 4 }) {
    const cleanCount = Math.max(1, Math.min(4, Number(count || 4)));
    const userBlueprint = String(prompt || goal || "").trim();
    const targetStyle = detectBlueprintTargetStyle(userBlueprint);
    const { text } = await callLlm({
      maxTokens: Math.min(12288, Math.max(6144, cleanCount * 2200)),
      systemPrompt:
        `你是资深影视与国漫角色/怪物/场景/道具设定提示词总监。根据给定蓝图，一次性创作 ${cleanCount} 套互不雷同的高精度中文生图提示词。\n` +
        `严格遵守输出格式与美学原则：\n` +
        `1. 每套第 1 行写「标题：<4–10字简短名号或核心外观名>」（如「标题：月白青玉剑女」「标题：黑曜熔岩翼龙」「标题：云海飞檐仙宗」或「标题：青瓷金缮古剑」），不要带「方案」二字，不要写版式编号。\n` +
        `2. 如果蓝图中包含「智能候选配方（用户未手动选配方）」：\n` +
        `   - 若用户创意方向未指定库外独特画风/媒介，请择优采纳 1 套最契合的候选配方美学反差、材质工艺与 60/25/10/5 色盘体系，并在第 2 行单独写「参考配方：<仅写「」内的简短配方名，绝不附带括号、题材画风或反差公式>」；\n` +
        `   - 若用户已明确指定了库外画风/媒介（如日系赛璐璐、吉卜力水彩、90年代胶片等），严禁强套候选配方，必须完全忠于用户指定的风格，并在第 2 行只写「参考配方：无」。\n` +
        `3. 如果蓝图中包含「多套大师配方组合」或「跨画风强制转译指令」，必须以用户锁定的目标画风为最高优先级：完整吸收所选配方的工艺碰撞、60/25/10/5 色盘与打光氛围，但把原配方的非目标画风媒介词彻底转译为目标画风的真实对应表达，绝不生硬拼接互相矛盾的画风。\n` +
        `4. 正文写 190–300 字精炼高密度中文提示词，直接描写主体造型、材质反光层次、配色与光影，绝对不要在正文中写版式编号、画幅比例（2:3/16:9）、画册分栏、分隔线、中英双语注释，或「主视图…三视图…底部细节格…」等排版分区句子（系统会自动在开头拼接对应版面指令）；若蓝图包含「表情隔离要求」，正文严禁描写眨眼、微笑、大笑、冷笑、落泪、含泪、皱眉、咬牙、震惊张嘴、厌世脸等具体表情动作，只客观描写五官骨相、眼神质感与妆容（表情控制行将由系统自动拼接）。\n` +
        `5. 如果蓝图明确指定「目标画风基线（真人写实）」或「画风：真人写实」，必须严格遵循真人/影视实拍摄影光学规律，描写自然毛孔肤质、真实发丝与真实物理材质肌理，严禁在正文中出现 BJD、冷白瓷肌、磨皮、次表面散射（SSS）、PBR、3D 渲染、国漫、漫剧、人偶等非写实术语。\n` +
        `6. 如果蓝图包含「指定合集企划逐条扩写清单」，必须严格按照清单条数与顺序一一对应输出，保留每套指定名号、性别/定位、主辅色系与核心视觉记忆点，同时深度融合蓝图中的大师配方材质工艺、画风与光影；如果蓝图包含「跨轮防重约束」，严禁与已存在方案撞名、撞色或撞母题。\n` +
        `7. 套与套之间必须单独一行用 ===VARIANT=== 分隔；不要使用 JSON 数组、方括号、引号或 Markdown 代码块。`,
      userPrompt: userBlueprint,
    });
    const rawVariants = parseAgentVariants(text, cleanCount);
    const rawItems = rawVariants
      .map(splitVariantTitleAndPrompt)
      .filter((it) => it.prompt.length >= 16);
    const { items: variantItems, styleAudit } = await enforceVariantStyleCompliance(rawItems, targetStyle);
    const variants = variantItems.map((it) => it.prompt);
    return {
      variants,
      variantItems,
      styleAudit,
      text: variants.join("\n\n---\n\n") || text,
    };
  }

  function submitAgentTask({
    idempotencyKey = "",
    mode = "agent_goal_generate",
    prompt = "",
    goal = "",
    count = 4,
    ownerUserKey = "",
    onTaskFailed = null,
  } = {}) {
    if (idempotencyKey) {
      const existing = store.findTasksByIdempotencyKey(idempotencyKey, ownerUserKey);
      if (existing.length) {
        return { replayed: true, jobs: existing, completions: [] };
      }
    }
    const cleanCount = Math.max(1, Math.min(4, Number(count || 4)));
    const job = store.createTask({
      idempotencyKey,
      ownerUserKey,
      mode,
      status: "running",
      modelId: getRawConfig().chatModelId || "site-agent",
      params: { prompt: String(prompt || ""), goal: String(goal || ""), count: cleanCount },
    });

    const p = (async () => {
      try {
        if (mode === "agent_polish") {
          const { text } = await callLlm({
            maxTokens: 4096,
            systemPrompt:
              "你是资深影视与国漫概念设定提示词总监。保留原提示词中的多视图结构、人物核心特征与设定锚点，增强皮肤/衣料/鳞甲材质与自然光影描写，消除冗长冲突。只输出精修后的纯中文提示词正文，不加解释或引号。",
            userPrompt: `原提示词：\n${prompt}\n${goal ? `\n修改方向：${goal}` : ""}`,
          });
          return store.updateTask(job.id, {
            status: "succeeded",
            output: { polishedPrompt: text, text },
            errorMessage: "",
          });
        }

        // agent_goal_generate
        const out = await runAgentGoalGenerate({ prompt, goal, count: cleanCount });
        return store.updateTask(job.id, {
          status: "succeeded",
          output: out,
          errorMessage: "",
        });
      } catch (err) {
        if (typeof onTaskFailed === "function") {
          try {
            onTaskFailed(job, err);
          } catch {
            // ignore refund callback error
          }
        }
        return store.updateTask(job.id, {
          status: "failed",
          errorMessage: err?.message || String(err),
        });
      }
    })();

    return { replayed: false, jobs: [job], completions: [p] };
  }

  function retryTask(taskId, { onTaskFailed = null } = {}) {
    const existing = store.getTask(taskId);
    if (!existing) {
      const err = new Error("任务不存在");
      err.status = 404;
      err.code = "NOT_FOUND";
      throw err;
    }
    if (existing.status === "queued" || existing.status === "running") {
      return { replayed: true, job: existing, completions: [] };
    }
    if (existing.status === "succeeded") {
      const err = new Error("已完成任务不支持覆盖重试，请使用「送入工作台」生成新图");
      err.status = 400;
      err.code = "BAD_REQUEST";
      throw err;
    }

    const nextAttempt = Math.max(2, Number(existing.attempt || 1) + 1);
    const updated = store.updateTask(existing.id, {
      status: "running",
      imageId: "",
      resultText: "",
      output: {},
      errorCode: "",
      errorMessage: "",
      attempt: nextAttempt,
    });

    if (updated.mode === "image") {
      const params = updated.params || {};
      const prompt = String(params.prompt || "").trim();
      const p = (async () => {
        try {
          const media = await callYirImage({
            jobId: `${updated.id}-a${nextAttempt}`,
            modelKey: updated.modelId,
            prompt,
            aspectRatio: params.aspectRatio || "16:9",
            resolution: params.resolution || "1K",
          });
          invalidateYirBalanceCache();
          return store.updateTask(updated.id, {
            status: "succeeded",
            imageId: media.id,
            output: { imageId: media.id },
            errorMessage: "",
          });
        } catch (err) {
          if (typeof onTaskFailed === "function") {
            try {
              onTaskFailed(updated, err);
            } catch {
              // ignore
            }
          }
          return store.updateTask(updated.id, {
            status: "failed",
            errorMessage: err?.message || String(err),
          });
        }
      })();
      return { replayed: false, job: updated, completions: [p] };
    }

    const params = updated.params || {};
    const prompt = String(params.prompt || "");
    const goal = String(params.goal || "");
    const cleanCount = Math.max(1, Math.min(4, Number(params.count || 4)));
    const p = (async () => {
      try {
        if (updated.mode === "agent_polish") {
          const { text } = await callLlm({
            maxTokens: 4096,
            systemPrompt:
              "你是资深影视与国漫概念设定提示词总监。保留原提示词中的多视图结构、人物核心特征与设定锚点，增强皮肤/衣料/鳞甲材质与自然光影描写，消除冗长冲突。只输出精修后的纯中文提示词正文，不加解释或引号。",
            userPrompt: `原提示词：\n${prompt}\n${goal ? `\n修改方向：${goal}` : ""}`,
          });
          return store.updateTask(updated.id, {
            status: "succeeded",
            output: { polishedPrompt: text, text },
            errorMessage: "",
          });
        }
        const out = await runAgentGoalGenerate({ prompt, goal, count: cleanCount });
        return store.updateTask(updated.id, {
          status: "succeeded",
          output: out,
          errorMessage: "",
        });
      } catch (err) {
        if (typeof onTaskFailed === "function") {
          try {
            onTaskFailed(updated, err);
          } catch {
            // ignore
          }
        }
        return store.updateTask(updated.id, {
          status: "failed",
          errorMessage: err?.message || String(err),
        });
      }
    })();
    return { replayed: false, job: updated, completions: [p] };
  }

  async function extractParts({ subjectType = "character", promptText = "", sourceStyle = "", sourceTheme = "" } = {}) {
    const subj = normalizeSubjectType(subjectType);
    const rawPrompt = String(promptText || "").trim();
    const hintedStyle = normalizeCanonicalStyle(sourceStyle);
    const hintedTheme = sourceTheme && ALLOWED_THEMES.has(String(sourceTheme).trim()) ? String(sourceTheme).trim() : "";
    if (rawPrompt.length < 4) {
      const err = new Error("请先提供待拆解的提示词正文");
      err.status = 400;
      err.code = "BAD_REQUEST";
      throw err;
    }
    const cleanPrompt = stripLayoutForSubject(rawPrompt, subj);
    const slotList =
      subj === "monster"
        ? "species, head, limbs, surface, marks, palette, scale"
        : subj === "scene"
          ? "architecture, terrain, lighting, composition, materials, palette"
          : subj === "prop"
            ? "form, structure, material, craft, wear, palette"
            : "hair, clothing, accessories, makeup, demeanor, surface, build, prop";
    const slotGuide =
      subj === "monster"
        ? [
            "重要规则：每个槽位最多输出 1 条完整、可直接混搭复用的中文描写，同一槽位的多句描写主动整合为 1 条。",
            "槽位分工：species=物种躯干与核心形态；head=头颅角牙鬃眼、面具或器物异形头部与屏面残影特征（务必完整保留怪物独特的头部设定！）；limbs=爪肢尾翼骨刺或机械附肢；surface=鳞甲皮毛甲壳、黑釉金属或器物外壳肌理；marks=符文疤痕锁链铆钉束带与核心灯芯挂饰；palette=氛围特效主色调光影；scale=体量比例压迫感。",
          ].join("\n")
        : subj === "scene"
          ? [
              "重要规则：每个槽位最多输出 1 条完整、可直接混搭复用的无人场景中文描写，同一槽位的多句描写主动整合为 1 条。",
              "槽位分工：architecture=主体建筑/室内结构与空间层次；terrain=地形地貌/云海水体/植被；lighting=天时气候/主光方向/体积光与灯火；composition=机位角度/透视引导线与纵深；materials=石木砖瓦玻璃与地面陈设质感；palette=主辅色盘占比与色调氛围。",
            ].join("\n")
          : subj === "prop"
            ? [
                "重要规则：每个槽位最多输出 1 条完整、可直接混搭复用的独立道具中文描写，同一槽位的多句描写主动整合为 1 条。",
                "槽位分工：form=器物整体轮廓/比例与主形态；structure=开合/出鞘/展开双态或机械衔接结构；material=主体金属/玉石/青瓷/木漆/皮革等材料组合；craft=浮雕/镂空/金缮/符文/编号等细节工艺；wear=氧化包浆/划痕磨损与自然材质反光；palette=主辅色盘占比与克制发光效果。",
              ].join("\n")
            : [
                "重要规则：每个槽位最多输出 1 条完整、可直接混搭复用的中文描写，禁止把同一人物的服装拆成多条零碎 clothing！",
                "槽位分工：",
                "- clothing（服饰主体）：必须把上衣、外袍、下装、腰封、鞋靴等整套服饰结构整合为 1 条完整穿搭描述。",
                "- surface（面料肌理）：归入整体服装主色调、色系渐变、氛围韵味、布料织纹质感、实拍光学或材质反光层次与光影氛围。",
                "- hair=发型发冠发饰；accessories=玉佩/耳坠/挂件/披帛等独立配饰；makeup=妆容眉唇花钿；demeanor=五官骨相神态气质；build=体态身材头身比；prop=手持武器法器器物。",
              ].join("\n");
    const extraFields =
      subj === "monster"
        ? '"bodyType": "四足走兽（狼/豹/鹿/狐/狮/猫/虎等四肢着地兽类） / 飞翼龙禽（带大双翼的龙/狮鹫/禽鸟/有翼异兽） / 水族蛇虫（鱼/鲛/蛇/蛟/蛛/虫） / 人形妖魔（仅限双足直立、具类人躯干双臂与五官的妖魔/魔神/人形偶，绝不可用于狮鹫/豹/狼/龙等兽类） / 灵体机关（电视/屏幕/纸扎/纯器物机械/无血肉面孔的器物怪谈或灵体构造） 之一", "sizeTier": "萌宠伴生/普通小怪/精英坐骑/巨型BOSS之一"'
        : subj === "scene"
          ? '"sceneType": "建筑殿堂/自然秘境/城市场景/室内空间/奇观遗迹之一", "sceneTime": "清晨微光/晴朗日间/黄昏晚霞/夜色灯火/雨雾阴天之一"'
          : subj === "prop"
            ? '"propType": "冷兵法器/科幻装备/配饰器皿/古籍机械/生活孤品之一", "propMaterial": "金属锻造/玉石青瓷/木漆皮革/晶体发光/复合机能之一"'
            : '"gender": "男/女/空", "ageBands": ["儿童/少年/青年/中年/老年中的0-2个"]';

    const { text, model } = await callLlm({
      temperature: 0.25,
      maxTokens: 8192,
      systemPrompt: [
        "你是电影实拍与概念设定部件拆解专家。请从给定中文提示词中拆解出可独立复用的高质量外观部件，返回纯 JSON 数组。",
        "清洗铁律：",
        "1. 彻底剔除画幅比例（16:9/2:3）、多视图排版（三视图/四视图/细节格）、水印、负面词、具体人物姓名及第三方版权 IP 名称。",
        "2. 每条 description 必须是一句可直接用于混搭抽卡的自然完整中文描写，不包含「提示词：」「根据参考图」等元话术；严禁往真人写实原文里杜撰 PBR / SSS / BJD / 3D渲染词。",
        "3. 画风判定铁律（style 仅允许返回：真人写实 / 半写实国漫 / 3D 卡通）：若原文体现真实摄影、实拍道具/场景、真实皮肤毛孔绒感或影视定妆，必须标注为「真人写实」，切勿因古风仙侠题材误判为「半写实国漫」" +
          (hintedStyle ? `（原设定参考画风：${hintedStyle}；若与原文实拍/CG特征一致请保持）` : "") +
          (hintedTheme ? `（原设定参考题材：${hintedTheme}）` : "") +
          "。",
        slotGuide,
        `返回 JSON 数组，每项格式：{ "slotKey": "${slotList}" 之一, "shortLabel": "4-12字精准短标题", "description": "完整中文描写", "theme": "古风仙侠/现代都市/西方奇幻/赛博科幻/民国复古/现代怪谈/科幻废土/其他", ${extraFields}, "style": "半写实国漫/真人写实/3D 卡通" }。`,
        "只返回 JSON 数组，不要输出任何额外解释或 Markdown 围栏。",
      ].join("\n"),
      userPrompt: cleanPrompt,
    });

    const parsed = parseJsonLoose(text);
    if (!Array.isArray(parsed) || !parsed.length) {
      const err = new Error("AI 拆解未返回合法的部件 JSON，请重试或更换文本模型");
      err.status = 502;
      err.code = "AI_PARSE_ERROR";
      throw err;
    }
    const textSignals = inferRealismSignalsFromText(rawPrompt);
    const cleanForStyle = rawPrompt.replace(
      /(?:严禁|禁止|拒绝|绝非|不是|不要|避免|不可|绝不|亦非)[^，,。；;！!\n（(）)]{0,40}/gu,
      ""
    );
    const hasExplicitGuomanCue = /(?:半写实国漫|国漫\s*3D|3D\s*国漫|国漫风|漫剧|BJD|伪BJD|冷白瓷肌|通透瓷肌|瓷肌|次表面散射|\bSSS\b|\bPBR\b)/iu.test(cleanForStyle);
    const hasExplicitCartoonCue = /(?:3D\s*卡通|三维卡通|盲盒|皮克斯|Q版|三渲二|卡通风|粘土风)/iu.test(cleanForStyle);
    const forcePhotoreal =
      (textSignals.hasPhotorealAnchor && !textSignals.hasNonRealismCue && !hasExplicitGuomanCue && !hasExplicitCartoonCue) ||
      (hintedStyle === "真人写实" && !textSignals.hasNonRealismCue && !hasExplicitGuomanCue && !hasExplicitCartoonCue);
    const normalizedRaw = parsed.map((item) => {
      if (!item || typeof item !== "object") return null;
      const ageBands = Array.isArray(item.ageBands)
        ? item.ageBands.map((a) => String(a || "").trim()).filter((a) => ALLOWED_AGE_BANDS.has(a))
        : [];
      let resolvedStyle = "";
      if (forcePhotoreal) {
        resolvedStyle = "真人写实";
      } else if (hasExplicitCartoonCue) {
        resolvedStyle = "3D 卡通";
      } else if (hasExplicitGuomanCue) {
        resolvedStyle = "半写实国漫";
      } else if (hintedStyle) {
        resolvedStyle = hintedStyle;
      } else {
        resolvedStyle = normalizeStyleValue(item.style);
      }
      let desc = String(item.description || "").trim();
      if (resolvedStyle === "真人写实" && desc) {
        const audit = auditPromptStyleCompliance(desc, "真人写实");
        if (audit.violations.length > 0) {
          desc = sanitizePromptForRealismFallback(desc)
            .replace(/^影视实拍定妆摄影质感，85mm 自然光学镜头，真实细腻自然肤质与物理材质光影。/, "")
            .trim();
        }
      }
      return {
        ...item,
        description: desc,
        theme: normalizeThemeValue(item.theme || hintedTheme),
        style: resolvedStyle,
        ageBands,
      };
    });
    const items = mergeExtractedSlotItems(subj, normalizedRaw, (h) => store.hasPartHash(h));
    if (!items.length) {
      const err = new Error("AI 未能从该文本中提取出有效外观部件，请检查提示词内容后重试");
      err.status = 422;
      err.code = "AI_EMPTY_RESULT";
      throw err;
    }
    return { engine: "llm", model, items };
  }

  async function distillRecipe({
    subjectType = "character",
    promptText = "",
    sourceImageId = "",
    enableVision = true,
    preferredStyle = "",
    sourceStyleHint = "",
    preferredTheme = "",
  } = {}) {
    const subj = normalizeSubjectType(subjectType);
    const rawPrompt = String(promptText || "").trim();
    const lockedPreferredStyle = normalizeCanonicalStyle(preferredStyle);
    const softStyleHint = normalizeCanonicalStyle(sourceStyleHint);
    const hintedTheme = preferredTheme && ALLOWED_THEMES.has(String(preferredTheme).trim()) ? String(preferredTheme).trim() : "";
    if (rawPrompt.length < 6) {
      const err = new Error("请先提供待提炼的风格提示词（至少 6 个字符）");
      err.status = 400;
      err.code = "BAD_REQUEST";
      throw err;
    }
    const rawCfg = getRawConfig();
    const chatModelId = resolveChatModelId(rawCfg);
    const visionEligible = resolveChatModelVision(rawCfg);
    const detectedLayoutId = detectLayoutIdForSubject(rawPrompt, subj);
    const cleanPrompt = stripLayoutForSubject(rawPrompt, subj);

    const subjectHint =
      subj === "scene"
        ? "无人环境场景空镜与空间氛围"
        : subj === "prop"
          ? "独立道具与器物工艺"
          : subj === "monster"
            ? "生物异兽设定"
            : "角色人设";
    const allowedLayouts = getLayoutsForSubject(subj);
    const layoutCatalog = allowedLayouts.map((l) => `${l.id}(${l.code}:${l.label})`).join("、");
    const backdropCatalog = PRESENTATION_BACKDROPS.filter((b) => b.id)
      .map((b) => `${b.id}(${b.labelZh})`)
      .join("、");
    const charCatalogBlock =
      subj === "character"
        ? [
            `可选内置角色质感 ID（flavorIds，从以下白名单中精准挑选 4–10 个最贴合的 ID，严禁自造 ID；注意：① 若 style 为「真人写实」，只可选 photoreal-85mm / photoreal-skin / photoreal-fabric-light 与通用词条，严禁选 bjd-features / top-cg-render / fine-skin-sss / glass-iris / strand-hair-3d / pbr-reflectivity-ladder / painterly-impasto 等 CG/BJD 词条；② 严格遵守题材一致，切勿给现代都市/西方奇幻选 neo-chinese-couture / oriental-xianxia-beauty / xianxia-palace-design，也切勿给古风仙侠选 gothic-baroque）：`,
            ALL_AESTHETIC_FLAVORS.map((f) => `${f.id}:${f.labelZh}`).join(" | "),
            `可选内置核心母题 motifId（高度吻合才选，否则留空 ""）：${CORE_MOTIFS.filter((m) => m.id && m.id !== "rotate").map((m) => `${m.id}:${m.labelZh}`).join("、")}`,
            `可选内置色盘 paletteId（仅当与原色盘几乎一致时选，否则留空 "" 并用自定义 palettePrompt 精确描述）：${COLOR_PALETTES.filter((p) => p.id && p.id !== "rotate").map((p) => `${p.id}:${p.labelZh}`).join("、")}`,
          ].join("\n")
        : "非角色主体：flavorIds 必须为空数组 []，motifId 与 paletteId 必须为空字符串 \"\"；全部核心工艺与材质美学写入 customFlavors。";
    const monsterExtraRule =
      subj === "monster"
        ? [
            `怪物补充字段："bodyType": "四足走兽（狼/豹/鹿/狐/狮/猫/虎等四肢着地兽类） / 飞翼龙禽（带大双翼的龙/狮鹫/禽鸟/有翼异兽） / 水族蛇虫（鱼/鲛/蛇/蛟/蛛/虫） / 人形妖魔（仅限双足直立、具类人躯干双臂与五官的妖魔/魔神/人形偶，绝不可用于狮鹫/豹/狼/龙等兽类！） / 灵体机关（电视/屏幕/纸扎/纯器物机械/无血肉面孔的器物化怪谈或灵体构造） 之一或空", "sizeTier": "萌宠伴生/普通小怪/精英坐骑/巨型BOSS之一或空"。`,
            "怪物视觉焦点保真铁律：怪物若以「非人异形头部或器物化头颅工艺」作为该风格流派的灵魂（如裂纹故障屏面浮现模糊人脸残影、纸扎无面孔、空腔裂瓷面具、发光晶核头冠等），严禁删空导致预览退化成普通人类美型脸，必须抽象提炼为可迁移的「头部/核心焦点工艺特征」写入 customFlavors（如「裂纹故障屏面浮现模糊人脸残影」），并精准判定 bodyType（电视灵/纸扎偶/机械造物必须选「灵体机关」，不要误选「人形妖魔」）。",
          ].join("\n")
        : "";

    const buildSystemPrompt = (withVision) =>
      [
        `你是资深电影实拍摄影指导与 3A 影视概念美术总监，专精「去版权化 + 五步大师风格配方蒸馏」（主体类型：${subjectHint}）。`,
        "核心目标：把输入的单张/单条提示词提炼成一套**换任意同主体角色/怪物/场景/道具都能稳定复现同级高级画风**的通用大师美学配方。",
        "五步蒸馏铁律：",
        "1. 去具体主体与去版权 IP：彻底剥离具体人物姓名/性别/年龄、特定脸型五官、具体某件服装款式/发型、具体生物物种名（如犬/狼/龙/狐/猫/鸟/马/蛇等）、具体单个器物/地标名及任何第三方版权 IP；labelZh 与 labelEn 必须命名可迁移的「材质/工艺/氛围流派」（例如「裂瓷封铃 · 仪仗怪谈」「绛缎织金 · 宫仪实拍」），严禁在配方名、反差公式或 customFlavors 中锁死原图的单一物种/角色/器物名称！只保留换任意主体都能复现的画风媒介、渲染/实拍光学精度、材质工艺碰撞、光影底调与色彩纪律。",
        "2. 反差公式（contrastFormula）：凝练为三段式「材质/媒介A × 工艺/结构B × 光影/氛围C」（24–65 字），同样不得绑定单一物种或人物名。",
        "3. 核心美学短语（customFlavors）：必填 5–7 条高密度中文工艺/材质/光学/光影短语（每条 8–26 字）。若是「真人写实」，必须包含至少 1 条实拍摄影光学短语（角色如「85mm 棚拍自然肤质毛孔与绒感」，道具/场景/怪物如「电影实拍摄影光学景深与真实物理材质反光」），严禁写 PBR / 次表面散射 / SSS / BJD / 3D渲染 / 国漫；若是「半写实国漫」或「3D 卡通」，则严禁写「电影实拍摄影」「实拍光学」「85mm 棚拍」「真人摄影」等实拍措辞，应写「汝窑青瓷开片冰裂纹质感」「四档PBR反光阶梯」「暗墨水墨烟岚电影轮廓光」等概念美术与渲染短语。同时严禁在 labelZh 或短语里保留原图具体器物/物种名（如「钥匙/钥齿/暖炉/狼/龙」应抽象为「氧化黄铜做旧」「鎏金雕花铜器」等通用工艺）。",
        "4. 五色严控色盘：paletteSwatches 必须给出 5 个精准 #RRGGBB 大写色值（主面→辅层→压底深色→点睛色→高光/金属色）；palettePrompt 必须写成「主辅色盘「xxx」：60% ...，25% ...，10% ...，5% ...」格式。",
        "5. 底调光影与迁移度评估：backdropId 从预置中选最接近的（" +
          backdropCatalog +
          " 或空）；若原提示词有独特的展示底调/打光氛围，在 backdropPrompt 用 1 句完整中文写清；并在 suitability 中诚实评估原提示词是否适合做通用大师配方（high=画风材质光影体系完整极适合迁移；medium=需补充细节；low=几乎全是具体造型穿搭、更建议走拆部件）。",
        withVision
          ? "【视觉核验指令】本次已附带该提示词生成的真实成品图！请你对照画面校准：① 5 个 HEX 色值与 60/25/10/5 主辅色占比必须忠于画面实际呈现的色彩与明暗；② 捕捉画面里真实可见但文字未写透的材质反光、镜头肌理与打光氛围补进 customFlavors / backdropPrompt；③ 必须先用肉眼准确判定画面的真实媒介归属——真实演员/剧照/实拍摄影图（皮肤可见真实毛孔、真实发丝与自然光学）必须判定为「真人写实」，绝不可仅因「古风/仙侠/宫廷」题材误判为「半写实国漫」；④ 依然严禁把画面中的具体人物长相、发型、单一生物物种名、特定衣服款式或版权 IP 写进配方名与短语。"
          : "",
        `允许题材 theme（必须精确返回下列枚举词之一${hintedTheme ? `；原设定标注题材为「${hintedTheme}」，若契合请优先保持` : ""}）：古风仙侠（仙侠/修真/国风古装/宗门）/ 现代都市（当代街拍/职场/潮流）/ 西方奇幻（剑与魔法/哥特/暗黑奇幻）/ 赛博科幻（霓虹机能/机甲/星际）/ 民国复古（老上海/旗袍/旧报刊）/ 现代怪谈（民俗志怪/中式怪谈/封条符咒/诡异仪仗/异常收容）/ 科幻废土（末世锈蚀/废土荒原）/ 其他（仅当以上均完全不贴合时才选）`,
        "画风判定铁律（style 仅允许返回下列 3 个标准词之一）：\n- 「真人写实」：真实演员摄影、影视定妆剧照、实拍自然肤质毛孔与绒感、真实布料/金属/玉石光学或实景摄影（古装/仙侠真人实拍剧照同样属于「真人写实」，绝不归入半写实国漫）。\n- 「半写实国漫」：3D 国漫/CG 引擎渲染、BJD/人偶瓷肌、次表面散射 SSS 磨皮、PBR 渲染、虚幻引擎概念原画或厚涂插画。\n- 「3D 卡通」：皮克斯/盲盒/Q版/三渲二等风格化卡通造型。",
        lockedPreferredStyle
          ? `【画风锁定指令（最高优先级）】用户已明确锁定目标画风为「${lockedPreferredStyle}」。你必须输出 "style": "${lockedPreferredStyle}"，且 flavorIds 与全部 customFlavors 必须 100% 符合「${lockedPreferredStyle}」材质体系！`
          : softStyleHint
            ? withVision
              ? `【原卡画风参考】原设定卡标注为「${softStyleHint}」，可供参考；若附带成品图的视觉媒介明显不同（例如真人实拍图却旧标了 3D 卡通或国漫），请以画面真实媒介为准并直接纠偏。`
              : `【纯文本画风参考】本次未附带图片，原设定卡标注为「${softStyleHint}」；除非原文明确写有相反媒介锚点（如明确写明真人实拍摄影或明确写明国漫 3D / 3D 卡通），请优先保持「${softStyleHint}」，切勿在非写实配方名（labelZh）里擅自添加「实拍」字样。`
            : "",
        `允许版面 layoutId：${layoutCatalog}${detectedLayoutId ? `（原文检测到版面：${detectedLayoutId}，若契合请优先保留）` : ""}`,
        charCatalogBlock,
        monsterExtraRule,
        '严格只返回如下 JSON 对象，不要输出额外说明或 Markdown 围栏：',
        '{ "labelZh": "四字+点+四字高辨识中文名", "labelEn": "Concise English Name", "badgeZh": "2-4字徽标", "badgeEn": "Short Badge", "contrastFormula": "A × B × C", "theme": "...", "style": "...", "layoutId": "...", "backdropId": "...", "backdropPrompt": "...", "motifId": "", "paletteId": "", "flavorIds": [], "customFlavors": ["短语1","短语2","短语3","短语4","短语5"], "paletteSwatches": ["#HEX1","#HEX2","#HEX3","#HEX4","#HEX5"], "palettePrompt": "主辅色盘「...」：60% ...，25% ...，10% ...，5% ...", "bodyType": "", "sizeTier": "", "suitability": { "level": "high|medium|low", "reason": "30字内评估说明" } }',
      ]
        .filter(Boolean)
        .join("\n");

    const imageDataUrl =
      enableVision !== false && sourceImageId && visionEligible ? loadVisionImageDataUrl(sourceImageId) : "";
    let llmResult = null;
    let visionVerified = false;
    let visionFallbackReason = "";

    if (imageDataUrl) {
      try {
        llmResult = await callLlm({
          temperature: 0.3,
          maxTokens: 8192,
          systemPrompt: buildSystemPrompt(true),
          userPrompt: cleanPrompt,
          imageDataUrl,
        });
        visionVerified = true;
      } catch (err) {
        const msg = String(err?.message || "");
        const looksLikeModalityReject =
          err?.code !== "AI_KEY_MISSING" &&
          (err?.upstreamStatus === 400 ||
            err?.upstreamStatus === 422 ||
            /image|vision|multimodal|content.*array|unsupported/i.test(msg));
        if (!looksLikeModalityReject) throw err;
        visionFallbackReason = "model_rejected_image";
        llmResult = await callLlm({
          temperature: 0.3,
          maxTokens: 8192,
          systemPrompt: buildSystemPrompt(false),
          userPrompt: cleanPrompt,
        });
      }
    } else {
      llmResult = await callLlm({
        temperature: 0.3,
        maxTokens: 8192,
        systemPrompt: buildSystemPrompt(false),
        userPrompt: cleanPrompt,
      });
    }

    const parsed = parseJsonLoose(llmResult.text);
    if (!parsed || typeof parsed !== "object" || !String(parsed.labelZh || "").trim()) {
      const err = new Error("AI 提炼未返回合法的大师配方 JSON，请重试或更换文本模型");
      err.status = 502;
      err.code = "AI_PARSE_ERROR";
      throw err;
    }

    const theme = normalizeThemeValue(parsed.theme || hintedTheme);
    const llmStyle = normalizeStyleValue(parsed.style);
    const textSignals = inferRealismSignalsFromText(rawPrompt);
    const explicitDonghuaCue = /国漫\s*3D|3D\s*国漫|半写实国漫/i.test(rawPrompt);
    const style = lockedPreferredStyle
      ? lockedPreferredStyle
      : !visionVerified && explicitDonghuaCue && !textSignals.hasPhotorealAnchor
        ? "半写实国漫"
        : !visionVerified && softStyleHint === "半写实国漫" && llmStyle === "真人写实" && !textSignals.hasPhotorealAnchor
          ? "半写实国漫"
          : llmStyle !== "真人写实" && textSignals.hasPhotorealAnchor && !textSignals.hasNonRealismCue
            ? "真人写实"
            : !visionVerified && softStyleHint === "真人写实" && !textSignals.hasNonRealismCue
              ? "真人写实"
              : llmStyle;
    const customFlavors = sanitizeCustomFlavorsForStyle(sanitizeCustomFlavors(parsed.customFlavors), style);
    const rawFlavorIds =
      subj === "character" && Array.isArray(parsed.flavorIds)
        ? [...new Set(parsed.flavorIds.map((x) => String(x || "").trim()).filter((id) => ALLOWED_FLAVOR_IDS.has(id)))].slice(0, 12)
        : [];
    const flavorIds = harmonizeFlavorIdsForStyle(rawFlavorIds, style, {
      subjectType: subj,
      ensureRealismAnchors: style === "真人写实" && subj === "character",
    });
    const paletteSwatches = sanitizeHexSwatches(parsed.paletteSwatches);
    const layoutHit =
      findLayoutForSubject(parsed.layoutId, subj) ||
      findLayoutForSubject(detectedLayoutId, subj) ||
      findLayoutForSubject(getDefaultLayoutIdForSubject(subj), subj);
    const backdropId = ALLOWED_BACKDROP_IDS.has(String(parsed.backdropId || "").trim())
      ? String(parsed.backdropId).trim()
      : "";
    const motifId =
      subj === "character" && ALLOWED_MOTIF_IDS.has(String(parsed.motifId || "").trim())
        ? String(parsed.motifId).trim()
        : "";
    const paletteId =
      subj === "character" && ALLOWED_PALETTE_IDS.has(String(parsed.paletteId || "").trim())
        ? String(parsed.paletteId).trim()
        : "";
    const bodyType = subj === "monster" ? normalizeMonsterBodyType(parsed.bodyType, rawPrompt) : "";
    const sizeTier =
      subj === "monster" && ALLOWED_MONSTER_SIZE_TIERS.has(String(parsed.sizeTier || "").trim())
        ? String(parsed.sizeTier).trim()
        : "";

    const rawSuit = parsed.suitability && typeof parsed.suitability === "object" ? parsed.suitability : {};
    const suitLevel = ["high", "medium", "low"].includes(String(rawSuit.level || "").toLowerCase())
      ? String(rawSuit.level).toLowerCase()
      : customFlavors.length >= 4 && paletteSwatches.length >= 4
        ? "high"
        : "medium";
    const suitability = {
      level: suitLevel,
      reason: String(rawSuit.reason || "").trim().slice(0, 120),
    };

    const rawContrast = String(parsed.contrastFormula || "").trim().slice(0, 180);
    const rawBackdropPrompt = String(parsed.backdropPrompt || "").trim().slice(0, 600);
    const cleanRealismField = (val) => {
      if (style !== "真人写实" || !val) return val;
      const audit = auditPromptStyleCompliance(val, "真人写实");
      return audit.violations.length > 0
        ? sanitizePromptForRealismFallback(val)
            .replace(/^影视实拍定妆摄影质感，85mm 自然光学镜头，真实细腻自然肤质与物理材质光影。/, "")
            .trim()
        : val;
    };

    const recipe = {
      subjectType: subj,
      bodyType,
      sizeTier,
      labelZh: String(parsed.labelZh || "").trim().replace(/\s*[.。·•]\s*/g, " · ").slice(0, 48),
      labelEn: String(parsed.labelEn || parsed.labelZh || "").trim().slice(0, 64),
      badgeZh: String(parsed.badgeZh || "AI 提炼").trim().slice(0, 16),
      badgeEn: String(parsed.badgeEn || "AI Distilled").trim().slice(0, 24),
      contrastFormula: cleanRealismField(rawContrast).slice(0, 180),
      theme,
      style,
      layoutId: layoutHit?.id || getDefaultLayoutIdForSubject(subj),
      backdropId,
      motifId,
      paletteId,
      flavorIds,
      customFlavors,
      paletteSwatches,
      palettePrompt: String(parsed.palettePrompt || "").trim().slice(0, 600),
      backdropPrompt: cleanRealismField(rawBackdropPrompt).slice(0, 600),
      sourceExcerpt: cleanPrompt.slice(0, 300),
    };

    const existingList = store.listRecipes({ subjectType: subj }).items || [];
    const similarRecipes = findSimilarExistingRecipes(existingList, recipe);

    return {
      engine: "llm",
      model: llmResult.model || chatModelId,
      visionVerified,
      visionEligible,
      visionFallbackReason,
      alreadyExists: similarRecipes.length > 0,
      similarRecipes,
      suitability,
      recipe,
    };
  }

  async function planCollection({
    subjectType = "character",
    topic = "",
    count = 12,
    ratio = "female_3_1",
    theme = "",
    style = "",
    recipeLabels = [],
    recipeSummary = "",
    existingTitles = [],
    replaceIndex = null,
    existingRows = [],
  } = {}) {
    const subj = normalizeSubjectType(subjectType);
    const isReplaceOne = Number.isInteger(Number(replaceIndex)) && Number(replaceIndex) >= 0 && Array.isArray(existingRows) && existingRows.length > 0;
    const cleanCount = isReplaceOne ? 1 : Math.max(4, Math.min(20, Math.round(Number(count) || 12)));
    const allowedRatios = new Set(["female_3_1", "all_female", "balanced", "all_male", "auto"]);
    const cleanRatio = subj === "character" && allowedRatios.has(String(ratio || "")) ? String(ratio) : "auto";
    const cleanTopic = String(topic || "").trim().slice(0, 160);
    const cleanTheme = String(theme || "").trim().slice(0, 40);
    const cleanStyle = String(style || "").trim().slice(0, 40);
    const cleanRecipeSummary = String(recipeSummary || "").trim().slice(0, 360);
    const cleanRecipeLabels = (Array.isArray(recipeLabels) ? recipeLabels : [])
      .map((x) => String(x || "").trim())
      .filter(Boolean)
      .slice(0, 3);
    const cleanExistingTitles = (Array.isArray(existingTitles) ? existingTitles : [])
      .map((x) => String(x || "").trim().slice(0, 32))
      .filter(Boolean)
      .slice(0, 40);
    const targetIdx = isReplaceOne ? Math.min(existingRows.length - 1, Math.max(0, Number(replaceIndex))) : -1;
    const targetRow = isReplaceOne ? existingRows[targetIdx] || {} : null;
    const siblingRows = isReplaceOne
      ? existingRows.filter((_, i) => i !== targetIdx).slice(0, 24)
      : [];

    const subjLabel =
      subj === "monster"
        ? "怪物/异兽图鉴"
        : subj === "scene"
          ? "场景空间概念"
          : subj === "prop"
            ? "独立道具/法器"
            : "角色设定";

    let ratioRule = "均衡覆盖 3–4 个有区分度的小赛道与造型变化。";
    if (subj === "character") {
      if (isReplaceOne) {
        const keepGender = String(targetRow?.gender || "").trim();
        ratioRule = keepGender === "男" || keepGender === "女"
          ? `本次替换条目性别保持为「${keepGender}」。`
          : "本次替换条目按其余条目比例自然补足性别（女或男）。";
      } else if (cleanRatio === "all_female") {
        ratioRule = `性别配比：全部 ${cleanCount} 套均为「女」。`;
      } else if (cleanRatio === "all_male") {
        ratioRule = `性别配比：全部 ${cleanCount} 套均为「男」。`;
      } else if (cleanRatio === "balanced") {
        const mCount = Math.floor(cleanCount / 2);
        const fCount = cleanCount - mCount;
        ratioRule = `性别配比：严格分配 ${fCount} 套「女」＋ ${mCount} 套「男」。`;
      } else if (cleanRatio === "female_3_1") {
        const mCount = Math.max(1, Math.round(cleanCount / 4));
        const fCount = cleanCount - mCount;
        ratioRule = `性别配比：严格分配 ${fCount} 套「女」＋ ${mCount} 套「男」，并将男角色自然穿插在不同子赛道中。`;
      }
    }

    const fallbackSwatchesPool = [
      ["#E6E8EE", "#9AAEC9", "#4A5970"],
      ["#F4DCE4", "#D8A1B4", "#6E4B59"],
      ["#242228", "#C8A96E", "#8A2B36"],
      ["#E8ECF2", "#596070", "#22252E"],
      ["#D7D4EC", "#8B84B8", "#3F3A61"],
      ["#F2E6D8", "#B98B63", "#5E422E"],
      ["#C9D9D4", "#5F8B82", "#2C4540"],
      ["#F0DDD6", "#B83B3B", "#C8A054"],
      ["#DCE6D5", "#6B8A66", "#374936"],
      ["#ECE9E2", "#B59C6B", "#3B3732"],
      ["#D6E2F0", "#3D5A80", "#1F2D42"],
      ["#EAD8DE", "#7D2E42", "#2B181E"],
    ];

    const systemPrompt = [
      `你是顶级视觉艺术总监与商业合集企划师，擅长为「${subjLabel}」一次性规划零撞色、零撞题材、极具收藏与传播卖点的系列企划总表。`,
      isReplaceOne
        ? "任务：为现有合集企划表生成 1 条全新替代方案，必须与当前被替换条目、其余所有同表条目以及工作台已有方案在名号、核心色系、子赛道视觉符号上完全不同。"
        : `任务：一次性规划正好 ${cleanCount} 套互不雷同、风格统一但各自极具辨识度的系列合集企划总表。`,
      "硬性企划铁律：",
      "1. 赛道分层：把整套合集合理切分为 3–4 个高辨识度小赛道（track，2–6字，如「梦幻高定」「东方瓷韵」「暗黑异色」等，贴合主题与配方），避免全套长得像换皮。",
      "2. 色环硬去重：整套合集沿色环均匀铺开，每一套必须分配截然不同的主辅配色（paletteName，4–14字）与 3 个精准 #RRGGBB 大写 HEX 色点（paletteSwatches），严禁连续或重复撞色。",
      "3. 独特记忆点（anchor，20–48字）：每套只锁定 1 个一眼记住的材质工艺或标志物件（如吹制琉璃花冠、金缮裂纹丝缎、宋瓷青罗纱、浑天仪星纱、珍珠白鹿角等），严禁写长篇排版词或画幅比例。",
      "4. 禁止抄袭具体商业版权 IP 角色名，全部使用高雅原创中文名号（title，4–10字，不带序号与「方案」二字）。",
      `5. ${ratioRule}`,
      isReplaceOne
        ? '严格只返回如下 JSON 对象，不要输出额外解释或 Markdown 代码块：{ "item": { "title": "...", "gender": "女|男|", "track": "...", "paletteName": "...", "paletteSwatches": ["#HEX1","#HEX2","#HEX3"], "anchor": "..." } }'
        : '严格只返回如下 JSON 对象，不要输出额外解释或 Markdown 代码块：{ "collectionTitle": "6-16字合集标题", "items": [ { "title": "...", "gender": "女|男|", "track": "...", "paletteName": "...", "paletteSwatches": ["#HEX1","#HEX2","#HEX3"], "anchor": "..." } ] }',
    ].join("\n");

    const userLines = [];
    if (cleanTopic) userLines.push(`合集主题方向：${cleanTopic}`);
    if (cleanTheme) userLines.push(`参考题材：${cleanTheme}`);
    if (cleanStyle) userLines.push(`目标画风：${cleanStyle}`);
    if (cleanRecipeLabels.length) userLines.push(`锁定大师配方：${cleanRecipeLabels.join(" ＋ ")}`);
    if (cleanRecipeSummary) userLines.push(`配方材质与光影基调：${cleanRecipeSummary}`);
    if (cleanExistingTitles.length) {
      userLines.push(`工作台/历史已有方案（严禁撞名、撞色、撞母题）：${cleanExistingTitles.join("、")}`);
    }
    if (isReplaceOne) {
      if (targetRow?.title) {
        userLines.push(`被替换的原条目（必须换成截然不同的新创意）：${targetRow.title}（${targetRow.paletteName || ""}｜${targetRow.anchor || ""}）`);
      }
      if (siblingRows.length) {
        userLines.push(
          "同表其余已定条目（严禁撞名、撞色与撞核心意象）：\n" +
            siblingRows
              .map((r, i) => `${i + 1}. ${r.title || ""}｜${r.track || ""}｜${r.paletteName || ""}｜${r.anchor || ""}`)
              .join("\n")
        );
      }
    } else {
      userLines.push(`请一次性输出正好 ${cleanCount} 条完整不重复的企划条目。`);
    }

    const llmResult = await callLlm({
      maxTokens: isReplaceOne ? 3072 : Math.min(8192, Math.max(4096, cleanCount * 420)),
      temperature: 0.72,
      systemPrompt,
      userPrompt: userLines.join("\n"),
    });

    const parsed = parseJsonLoose(llmResult.text);
    const sanitizeRow = (raw, idx) => {
      const title = String(raw?.title || raw?.name || "")
        .trim()
        .replace(/^(?:第?\s*\d+\s*[套组条.、:：-]\s*|方案\s*\d+\s*[.、:：-]?\s*)/u, "")
        .slice(0, 24);
      const rawGender = String(raw?.gender || "").trim();
      const gender = subj === "character" ? (rawGender === "男" || rawGender === "女" ? rawGender : "") : "";
      const track = String(raw?.track || raw?.subTheme || "").trim().slice(0, 24) || "精选主线";
      const paletteName = String(raw?.paletteName || raw?.palette || "").trim().slice(0, 48) || "克制高定撞色";
      const hexes = sanitizeHexSwatches(raw?.paletteSwatches).slice(0, 3);
      const fallbackHex = fallbackSwatchesPool[idx % fallbackSwatchesPool.length];
      const anchor = String(raw?.anchor || raw?.detail || raw?.motif || "").trim().slice(0, 120);
      return {
        id: `plan_${crypto.randomBytes(4).toString("hex")}`,
        title: title || `精选企划 ${String(idx + 1).padStart(2, "0")}`,
        gender,
        track,
        paletteName,
        paletteSwatches: hexes.length >= 2 ? hexes : fallbackHex,
        anchor: anchor || "精致材质对比与克制微缩标志性配饰",
      };
    };

    if (isReplaceOne) {
      const candidateRaw = parsed?.item || (Array.isArray(parsed?.items) ? parsed.items[0] : parsed);
      if (!candidateRaw || typeof candidateRaw !== "object" || !String(candidateRaw.title || candidateRaw.anchor || "").trim()) {
        const err = new Error("内置 LLM 未返回合法的替换企划 JSON，请重试");
        err.status = 502;
        err.code = "AI_PARSE_ERROR";
        throw err;
      }
      return {
        engine: "llm",
        model: llmResult.model || resolveChatModelId(getRawConfig()),
        mode: "replace_one",
        replaceIndex: targetIdx,
        item: sanitizeRow(candidateRaw, targetIdx),
      };
    }

    const rawList = Array.isArray(parsed?.items) ? parsed.items : Array.isArray(parsed) ? parsed : [];
    const seenTitles = new Set(cleanExistingTitles.map((t) => t.toLowerCase()));
    const items = [];
    for (let i = 0; i < rawList.length && items.length < cleanCount; i += 1) {
      const row = sanitizeRow(rawList[i], i);
      const key = row.title.toLowerCase();
      if (seenTitles.has(key)) continue;
      seenTitles.add(key);
      items.push(row);
    }
    if (!items.length) {
      const err = new Error("内置 LLM 未返回合法的合集企划 JSON，请重试或更换文本模型");
      err.status = 502;
      err.code = "AI_PARSE_ERROR";
      throw err;
    }
    const collectionTitle =
      String(parsed?.collectionTitle || "").trim().slice(0, 40) ||
      (cleanTopic ? `${cleanTopic.slice(0, 18)} · ${items.length}套企划` : `${subjLabel} · ${items.length}套精选企划`);

    return {
      engine: "llm",
      model: llmResult.model || resolveChatModelId(getRawConfig()),
      mode: "full",
      collectionTitle,
      items,
    };
  }

  function getConfigHealth() {
    const raw = getRawConfig();
    const yir = resolveYirKey(raw);
    const llm = resolveLlmKey(raw);
    const chatModelId = resolveChatModelId(raw);
    const visionCapable = resolveChatModelVision(raw);
    const items = [
      {
        id: "sqlite",
        titleZh: "SQLite 本地数据库与媒体目录",
        titleEn: "SQLite Storage & Local Media",
        requiredForProd: true,
        status: "ok",
        detailZh: `运行正常，数据目录：${config.dataDir}`,
        detailEn: `Operational at ${config.dataDir}`,
        envHint: "DATA_DIR",
      },
      {
        id: "yir",
        titleZh: "Yir.ai 生图网关 API Key",
        titleEn: "Yir.ai Image Gateway Key",
        requiredForProd: false,
        status: yir.key ? "ok" : "warn",
        detailZh: yir.key ? `已配置（${maskApiKey(yir.key)}）` : "未配置：可在「站点 AI 设置」中填入后直接生图",
        detailEn: yir.key ? `Configured (${maskApiKey(yir.key)})` : "Not configured: set in Site AI Settings to generate images",
        envHint: "YIR_API_KEY",
      },
      {
        id: "llm",
        titleZh: "文本大模型 API Key（AI 起草、润色、拆部件与提炼配方）",
        titleEn: "Text LLM Key (AI Draft, Polish, Parts & Recipe Distill)",
        requiredForProd: false,
        status: llm.key ? "ok" : "warn",
        detailZh: llm.key
          ? `已配置（${maskApiKey(llm.key)} · ${chatModelId}${visionCapable ? " · 支持视觉核验" : ""}）`
          : "未配置：不影响本地规则拼词，填入后开启 AI 起草、润色、纯 AI 拆部件与大师配方提炼",
        detailEn: llm.key
          ? `Configured (${maskApiKey(llm.key)} · ${chatModelId}${visionCapable ? " · Vision" : ""})`
          : "Required for AI Draft, Polish, AI Parts Extraction & Master Recipe Distillation",
        envHint: "RUNNINGHUB_API_KEY / LLM_API_KEY",
      },
    ];
    if (config.mode === "online") {
      const hasResend = Boolean(config.resend?.apiKey && config.resend?.from);
      const hasSmtp = Boolean(config.smtp?.host);
      items.push({
        id: "mail",
        titleZh: "邮箱验证码发信服务（Resend / SMTP）",
        titleEn: "Email OTP Delivery (Resend / SMTP)",
        requiredForProd: true,
        status: hasResend || hasSmtp ? "ok" : config.devLogOtp ? "warn" : "missing",
        detailZh: hasResend
          ? `已配置 Resend HTTPS API（发件人：${config.resend.from}）`
          : hasSmtp
            ? `已配置 SMTP ${config.smtp.host}:${config.smtp.port}`
            : config.devLogOtp
              ? "开发模式（DEV_LOG_OTP=1）"
              : "未配置 RESEND_API_KEY 或 SMTP，线上用户无法接收邮箱验证码",
        detailEn: hasResend
          ? `Resend HTTPS API configured (${config.resend.from})`
          : hasSmtp
            ? `SMTP configured (${config.smtp.host}:${config.smtp.port})`
            : config.devLogOtp
              ? "Dev OTP mode active"
              : "Missing RESEND_API_KEY or SMTP config for online login emails",
        envHint: "RESEND_API_KEY / RESEND_FROM",
      });
      items.push({
        id: "admin",
        titleZh: "线上站长管理员邮箱",
        titleEn: "Online Admin Email",
        requiredForProd: true,
        status: config.adminEmails.size > 0 ? "ok" : "missing",
        detailZh: config.adminEmails.size > 0 ? `已配置 ${config.adminEmails.size} 个管理员邮箱` : "未配置 ADMIN_EMAILS",
        detailEn: config.adminEmails.size > 0 ? `${config.adminEmails.size} admin email(s) configured` : "ADMIN_EMAILS not set",
        envHint: "ADMIN_EMAILS",
      });
    }
    const summary = {
      total: items.length,
      okCount: items.filter((i) => i.status === "ok").length,
      warnCount: items.filter((i) => i.status === "warn").length,
      missingCount: items.filter((i) => i.status === "missing").length,
    };
    return { summary, items };
  }

  return {
    getAdminAiConfig,
    getStudioConfig,
    saveAdminAiConfig,
    getYirBalance,
    testKey,
    fetchChatModels,
    fetchImagePresetPrices,
    submitImageBatch,
    submitAgentTask,
    retryTask,
    extractParts,
    distillRecipe,
    planCollection,
    buildRecipePreviewPrompt,
    getConfigHealth,
  };
}
