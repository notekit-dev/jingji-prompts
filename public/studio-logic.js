import {
  applyCharacterLayout,
  characterLayouts,
  characterPromptBody,
  DEFAULT_CHARACTER_LAYOUT_ID,
  detectCharacterLayout,
  findCharacterLayout,
  hasCustomLayoutWording,
} from "./data/character-layouts.js";
import {
  applyMonsterLayout,
  DEFAULT_MONSTER_LAYOUT_ID,
  detectMonsterLayout,
  findMonsterLayout,
  hasCustomMonsterLayoutWording,
  MONSTER_LAYOUT_EN_LABELS,
  MONSTER_SLOT_EN_LABELS,
  MONSTER_VALUE_EN_MAP,
  monsterBodyTypes,
  monsterLayouts,
  monsterPromptBody,
  monsterSizeTiers,
  monsterSlotSpecs,
  monsterStyleOptions,
  monsterStyleWords,
  monsterThemeOptions,
} from "./data/monster-layouts.js";
import {
  applySceneLayout,
  DEFAULT_SCENE_LAYOUT_ID,
  detectSceneLayout,
  findSceneLayout,
  hasCustomSceneLayoutWording,
  sceneBuiltInParts,
  sceneGoalPresets,
  sceneLayouts,
  scenePromptBody,
  sceneSlotSpecs,
  sceneStyleOptions,
  sceneStyleWords,
  sceneThemeOptions,
  sceneTimeOptions,
  sceneTypeOptions,
} from "./data/scene-layouts.js";
import {
  applyPropLayout,
  DEFAULT_PROP_LAYOUT_ID,
  detectPropLayout,
  findPropLayout,
  hasCustomPropLayoutWording,
  propBuiltInParts,
  propGoalPresets,
  propLayouts,
  propMaterialOptions,
  propPromptBody,
  propSlotSpecs,
  propStyleOptions,
  propStyleWords,
  propThemeOptions,
  propTypeOptions,
} from "./data/prop-layouts.js";
import {
  AESTHETIC_FLAVOR_GROUPS,
  ALL_AESTHETIC_FLAVORS,
  auditPromptStyleCompliance,
  buildAestheticPromptLines,
  CANONICAL_STYLE_OPTIONS,
  collectFlavorTexts,
  COLOR_PALETTES,
  CORE_MOTIFS,
  filterFlavorIdsForStyle,
  filterMasterRecipes,
  findBackdrop,
  findFlavorById,
  findMasterRecipe,
  findMotif,
  findPalette,
  isFlavorCompatibleWithStyle,
  MASTER_STYLE_RECIPES,
  mergeMasterRecipes,
  normalizeCanonicalStyle,
  parseCustomFlavorInput,
  PRESENTATION_BACKDROPS,
  resolveCardAnchors,
  sanitizeCustomFlavorsForStyle,
  sanitizePromptForRealismFallback,
  sortMasterRecipesForTheme,
} from "./data/aesthetic-flavors.js";
import {
  applyCharacterEmotion,
  clearCharacterEmotionCompletely,
  detectCharacterEmotion,
  EMOTION_ATLAS_COLS,
  EMOTION_ATLAS_ROWS,
  EMOTION_ATLAS_SRC,
  EMOTION_GROUPS,
  EMOTION_PRESETS,
  emotionAtlasBgPosition,
  findEmotion,
  formatEmotionPromptLine,
  inferCharacterLayoutIdFromPrompt,
  NO_EXPRESSION_PRESET,
  QUICK_EMOTION_IDS,
  resolveEmotionForCard,
  resolveEmotionLayoutScope,
  stripCharacterEmotionDirective,
  stripConflictingInlineExpression,
  syncTitleEmotionSuffix,
} from "./data/emotions.js";
import { apprenticeParts, drawOutfits, slotSpecs } from "./data/style-recipes.js";

async function loadJsonAsset(relPath) {
  const url = new URL(relPath, import.meta.url);
  if (typeof window !== "undefined" && typeof fetch === "function") {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Failed to load ${relPath}: ${res.status}`);
    return res.json();
  }
  const { readFileSync } = await import("node:fs");
  return JSON.parse(readFileSync(url, "utf8"));
}

const [partsData, monsterPartsData] = await Promise.all([
  loadJsonAsset("./data/parts.json"),
  loadJsonAsset("./data/monster-parts.json"),
]);

export const SCENE_SLOT_EN_LABELS = Object.freeze({
  architecture: "Architecture",
  terrain: "Terrain & Flora",
  lighting: "Time & Lighting",
  composition: "Camera & Depth",
  materials: "Materials & Decor",
  palette: "Color Palette",
});

export const SCENE_LAYOUT_EN_LABELS = Object.freeze({
  "scene-hero-wide": {
    label: "Cinematic Wide Key Art",
    summary: "16:9 single establishing shot · scale & atmosphere",
    detail: "Single wide 16:9 empty environment key art emphasizing silhouette, depth, and volumetric light.",
  },
  "scene-four-angles": {
    label: "4-Angle Space Sheet",
    summary: "2×2 coherent cameras · aerial / entry / interior / reverse",
    detail: "2×2 coherent camera grid of the exact same environment for multi-shot consistency.",
  },
  "scene-lighting-moods": {
    label: "Day-Night 4 Moods",
    summary: "2×2 locked camera · dawn / noon / dusk / night",
    detail: "Locked single camera with dawn, noon, sunset, and night lighting variations.",
  },
  "scene-breakdown": {
    label: "Environment Design Sheet",
    summary: "Wide key art · architecture callouts, swatches & palette",
    detail: "Left establishing view paired with architectural callouts, material swatches, props, and 5-color palette.",
  },
});

export const SCENE_VALUE_EN_MAP = Object.freeze({
  "建筑殿堂": "Architecture",
  "自然秘境": "Nature & Realm",
  "城市场景": "Urban & Street",
  "室内空间": "Interior",
  "奇观遗迹": "Ruins & Wonder",
  "清晨微光": "Dawn Mist",
  "晴朗日间": "Clear Day",
  "黄昏晚霞": "Golden Dusk",
  "夜色灯火": "Night Lights",
  "雨雾阴天": "Rain & Fog",
});

export const PROP_SLOT_EN_LABELS = Object.freeze({
  form: "Silhouette & Form",
  structure: "Dual-State & Parts",
  material: "Core Materials",
  craft: "Craft & Ornament",
  wear: "Wear & Sheen",
  palette: "Palette & Glow",
});

export const PROP_LAYOUT_EN_LABELS = Object.freeze({
  "prop-hero-closeup": {
    label: "Hero Prop Key Art",
    summary: "16:9 3/4 sculptural hero shot · craft & lighting",
    detail: "Standalone 3/4 sculptural hero render showcasing craft, bevels, and lighting.",
  },
  "prop-three": {
    label: "Orthographic 3-View",
    summary: "1×3 orthographic · front / 90° side / back",
    detail: "1×3 aligned orthographic front, side, and back sheet on clean studio gray for 3D modeling.",
  },
  "prop-dual-state": {
    label: "Dual-State & Callouts",
    summary: "Open/closed or unsheathed comparison + micro details",
    detail: "Side-by-side stowed vs. active/unsheathed states with side view and detail close-ups.",
  },
  "prop-breakdown": {
    label: "AAA Prop Production Sheet",
    summary: "Dual hero views · multi-angle ortho · 6 micro callouts",
    detail: "Full AAA asset sheet with dual hero views, orthographic row, and 4–6 micro craft & latch callouts.",
  },
});

export const PROP_VALUE_EN_MAP = Object.freeze({
  "冷兵法器": "Blades & Relics",
  "科幻装备": "Sci-Fi Gear",
  "配饰器皿": "Vessels & Adornments",
  "古籍机械": "Tomes & Mechanisms",
  "生活孤品": "Everyday Artifacts",
  "金属锻造": "Forged Metal",
  "玉石青瓷": "Jade & Celadon",
  "木漆皮革": "Wood, Lacquer & Leather",
  "晶体发光": "Crystal & Glow",
  "复合机能": "Tech Composite",
});

export {
  AESTHETIC_FLAVOR_GROUPS,
  ALL_AESTHETIC_FLAVORS,
  applyCharacterEmotion,
  applyCharacterLayout,
  applyMonsterLayout,
  applyPropLayout,
  applySceneLayout,
  auditPromptStyleCompliance,
  buildAestheticPromptLines,
  CANONICAL_STYLE_OPTIONS,
  characterLayouts,
  characterPromptBody,
  clearCharacterEmotionCompletely,
  collectFlavorTexts,
  COLOR_PALETTES,
  CORE_MOTIFS,
  DEFAULT_CHARACTER_LAYOUT_ID,
  DEFAULT_MONSTER_LAYOUT_ID,
  DEFAULT_PROP_LAYOUT_ID,
  DEFAULT_SCENE_LAYOUT_ID,
  detectCharacterEmotion,
  detectCharacterLayout,
  detectMonsterLayout,
  detectPropLayout,
  detectSceneLayout,
  EMOTION_ATLAS_COLS,
  EMOTION_ATLAS_ROWS,
  EMOTION_ATLAS_SRC,
  EMOTION_GROUPS,
  EMOTION_PRESETS,
  emotionAtlasBgPosition,
  filterFlavorIdsForStyle,
  filterMasterRecipes,
  findBackdrop,
  findCharacterLayout,
  findEmotion,
  findFlavorById,
  findMasterRecipe,
  findMonsterLayout,
  findMotif,
  findPalette,
  findPropLayout,
  findSceneLayout,
  formatEmotionPromptLine,
  hasCustomLayoutWording,
  hasCustomMonsterLayoutWording,
  hasCustomPropLayoutWording,
  hasCustomSceneLayoutWording,
  inferCharacterLayoutIdFromPrompt,
  isFlavorCompatibleWithStyle,
  MASTER_STYLE_RECIPES,
  mergeMasterRecipes,
  MONSTER_LAYOUT_EN_LABELS,
  MONSTER_SLOT_EN_LABELS,
  MONSTER_VALUE_EN_MAP,
  monsterBodyTypes,
  monsterLayouts,
  monsterPromptBody,
  monsterSizeTiers,
  monsterSlotSpecs,
  monsterStyleOptions,
  monsterStyleWords,
  monsterThemeOptions,
  NO_EXPRESSION_PRESET,
  normalizeCanonicalStyle,
  parseCustomFlavorInput,
  PRESENTATION_BACKDROPS,
  propBuiltInParts,
  propGoalPresets,
  propLayouts,
  propMaterialOptions,
  propPromptBody,
  propSlotSpecs,
  propStyleOptions,
  propStyleWords,
  propThemeOptions,
  propTypeOptions,
  QUICK_EMOTION_IDS,
  resolveCardAnchors,
  resolveEmotionForCard,
  resolveEmotionLayoutScope,
  sanitizeCustomFlavorsForStyle,
  sanitizePromptForRealismFallback,
  sceneBuiltInParts,
  sceneGoalPresets,
  sceneLayouts,
  scenePromptBody,
  sceneSlotSpecs,
  sceneStyleOptions,
  sceneStyleWords,
  sceneThemeOptions,
  sceneTimeOptions,
  sceneTypeOptions,
  slotSpecs,
  sortMasterRecipesForTheme,
  stripCharacterEmotionDirective,
  stripConflictingInlineExpression,
  syncTitleEmotionSuffix,
};

export const STUDIO_SUBJECT_TYPES = Object.freeze(["character", "monster", "scene", "prop"]);

export function normalizeStudioSubject(subjectType = "character") {
  const s = String(subjectType || "").trim().toLowerCase();
  return STUDIO_SUBJECT_TYPES.includes(s) ? s : "character";
}

export function getSlotSpecsForSubject(subjectType = "character") {
  const subj = normalizeStudioSubject(subjectType);
  if (subj === "monster") return monsterSlotSpecs;
  if (subj === "scene") return sceneSlotSpecs;
  if (subj === "prop") return propSlotSpecs;
  return slotSpecs;
}

export function getLayoutsForSubject(subjectType = "character") {
  const subj = normalizeStudioSubject(subjectType);
  if (subj === "monster") return monsterLayouts;
  if (subj === "scene") return sceneLayouts;
  if (subj === "prop") return propLayouts;
  return characterLayouts;
}

export function getDefaultLayoutId(subjectType = "character") {
  const subj = normalizeStudioSubject(subjectType);
  if (subj === "monster") return DEFAULT_MONSTER_LAYOUT_ID;
  if (subj === "scene") return DEFAULT_SCENE_LAYOUT_ID;
  if (subj === "prop") return DEFAULT_PROP_LAYOUT_ID;
  return DEFAULT_CHARACTER_LAYOUT_ID;
}

export function findAnyLayout(layoutId) {
  return (
    findCharacterLayout(layoutId) ||
    findMonsterLayout(layoutId) ||
    findSceneLayout(layoutId) ||
    findPropLayout(layoutId) ||
    null
  );
}

export function resolveRecommendedAspect(layoutId, subjectType = "character") {
  const subj = normalizeStudioSubject(subjectType);
  const bySubject =
    subj === "monster"
      ? findMonsterLayout(layoutId)
      : subj === "scene"
        ? findSceneLayout(layoutId)
        : subj === "prop"
          ? findPropLayout(layoutId)
          : findCharacterLayout(layoutId);
  const lay = bySubject || findAnyLayout(layoutId);
  if (lay) {
    return lay.recommendedAspect || lay.previewAspect || "16:9";
  }
  const fallback = findAnyLayout(getDefaultLayoutId(subj));
  return fallback?.recommendedAspect || fallback?.previewAspect || "16:9";
}

export function resolveEffectiveAspectRatio(selectedAspect, layoutId, subjectType = "character") {
  const clean = String(selectedAspect || "").trim();
  if (!clean || clean === "auto") {
    return resolveRecommendedAspect(layoutId, subjectType);
  }
  return clean;
}

export function classifyMediaOrientation(width, height, aspectHint = "") {
  const w = Number(width);
  const h = Number(height);
  let ratio = w > 0 && h > 0 ? w / h : 0;
  if (!ratio && aspectHint) {
    const m = String(aspectHint).trim().match(/^(\d+(?:\.\d+)?)\s*[:/]\s*(\d+(?:\.\d+)?)$/);
    if (m) {
      const aw = Number(m[1]);
      const ah = Number(m[2]);
      if (aw > 0 && ah > 0) ratio = aw / ah;
    }
  }
  if (!ratio) return "landscape";
  if (ratio < 0.92) return "portrait";
  if (ratio <= 1.2) return "square";
  return "landscape";
}

export function detectAnyLayout(prompt, subjectType = "") {
  const detectors = {
    character: detectCharacterLayout,
    monster: detectMonsterLayout,
    scene: detectSceneLayout,
    prop: detectPropLayout,
  };
  const order = subjectType && detectors[subjectType]
    ? [subjectType, ...STUDIO_SUBJECT_TYPES.filter((s) => s !== subjectType)]
    : ["monster", "scene", "prop", "character"];
  for (const subj of order) {
    const hit = detectors[subj](prompt);
    if (hit) return hit;
  }
  return null;
}

export function stripAnyLayout(prompt, subjectType = "") {
  if (subjectType === "monster" || (!subjectType && detectMonsterLayout(prompt))) {
    return monsterPromptBody(prompt);
  }
  if (subjectType === "scene" || (!subjectType && detectSceneLayout(prompt))) {
    return scenePromptBody(prompt);
  }
  if (subjectType === "prop" || (!subjectType && detectPropLayout(prompt))) {
    return propPromptBody(prompt);
  }
  return characterPromptBody(prompt);
}

export function applySubjectLayout(prompt, layoutId, subjectType = "character") {
  if (findMonsterLayout(layoutId) || subjectType === "monster") {
    return applyMonsterLayout(prompt, layoutId || DEFAULT_MONSTER_LAYOUT_ID);
  }
  if (findSceneLayout(layoutId) || subjectType === "scene") {
    return applySceneLayout(prompt, layoutId || DEFAULT_SCENE_LAYOUT_ID);
  }
  if (findPropLayout(layoutId) || subjectType === "prop") {
    return applyPropLayout(prompt, layoutId || DEFAULT_PROP_LAYOUT_ID);
  }
  return applyCharacterLayout(prompt, layoutId || DEFAULT_CHARACTER_LAYOUT_ID);
}

export function detectPromptSubjectType(prompt, fallback = "character") {
  const text = String(prompt || "").trim();
  if (!text) return fallback;
  if (detectMonsterLayout(text) || hasCustomMonsterLayoutWording(text)) return "monster";
  if (detectSceneLayout(text) || hasCustomSceneLayoutWording(text)) return "scene";
  if (detectPropLayout(text) || hasCustomPropLayoutWording(text)) return "prop";
  if (/(?:^|\n)\s*(?:怪物身份|怪物设定目标|物种骨架|头部特征|躯干附肢|体表材质|战损附着|配色发光|体量气场)[：:]/u.test(text)) {
    return "monster";
  }
  if (/(?:^|\n)\s*(?:场景身份|场景设定目标|建筑结构|地形植被|天时光影|机位纵深|材质陈设)[：:]/u.test(text)) {
    return "scene";
  }
  if (/(?:^|\n)\s*(?:道具身份|道具设定目标|器物轮廓|构件双态|主体材质|雕纹工艺|做旧光泽|配色光效)[：:]/u.test(text)) {
    return "prop";
  }
  if (/(?:怪物|异兽|妖魔|灵兽|四足走兽|人形妖魔|飞翼龙禽|水族蛇虫|灵体机关|巨型BOSS)/u.test(text) && !/(?:发型|妆容)[：:]/u.test(text)) {
    return "monster";
  }
  if (/(?:无人(?:环境)?场景|环境场景概念|电影级(?:宽银幕)?场景|四机位空间设定板|昼夜四态氛围)/u.test(text) && !/(?:发型|妆容|物种骨架)[：:]/u.test(text)) {
    return "scene";
  }
  if (/(?:独立道具|道具(?:标准)?三视图|道具详细资产设定板|道具双态|无人物手持)/u.test(text) && !/(?:发型|妆容|物种骨架)[：:]/u.test(text)) {
    return "prop";
  }
  return fallback;
}

export const AGE_BANDS = Object.freeze(["", "儿童", "少年", "青年", "中年", "老年"]);
export const MAX_CANDIDATES = 100;
export const MAX_COMBO_RECIPES = 3;
export const MAX_COMBO_FLAVOR_IDS = 12;
export const MAX_COMBO_CUSTOM_FLAVORS = 12;
export const PROMPT_LENGTH_WARN_CHARS = 2000;

export function blendMasterRecipes(recipes = [], subjectType = "character") {
  const subj = normalizeStudioSubject(subjectType);
  const validList = (Array.isArray(recipes) ? recipes : []).filter((r) => r && typeof r === "object").slice(0, MAX_COMBO_RECIPES);
  if (!validList.length) {
    return {
      primary: null,
      secondaries: [],
      recipeIds: [],
      theme: "",
      style: "",
      bodyType: "",
      sizeTier: "",
      layoutId: "",
      backdropId: "",
      backdropPrompt: "",
      motifId: "",
      paletteId: "",
      palettePrompt: "",
      paletteSwatches: [],
      flavorIds: [],
      customFlavors: [],
      contrastFormula: "",
      truncatedFlavorIds: 0,
      truncatedCustomFlavors: 0,
    };
  }
  const primary = validList[0];
  const secondaries = validList.slice(1);
  const firstNonEmpty = (getter) => {
    for (const r of validList) {
      const v = String(getter(r) || "").trim();
      if (v) return v;
    }
    return "";
  };
  const theme = firstNonEmpty((r) => r.theme);
  const style = normalizeCanonicalStyle(firstNonEmpty((r) => r.style));
  const bodyType = subj === "monster" ? firstNonEmpty((r) => r.bodyType) : "";
  const sizeTier = subj === "monster" ? firstNonEmpty((r) => r.sizeTier) : "";
  const layoutId = firstNonEmpty((r) => r.layoutId);

  let backdropId = String(primary.backdropId || primary.backdrop || "").trim();
  let backdropPrompt = String(primary.backdropPrompt || "").trim();
  if (!backdropId && !backdropPrompt) {
    for (const r of secondaries) {
      const bid = String(r.backdropId || r.backdrop || "").trim();
      const bpr = String(r.backdropPrompt || "").trim();
      if (bid || bpr) {
        backdropId = bid;
        backdropPrompt = bpr;
        break;
      }
    }
  }

  let paletteId = subj === "character" ? String(primary.paletteId || "").trim() : "";
  let palettePrompt = String(primary.palettePrompt || "").trim();
  let paletteSwatches = Array.isArray(primary.paletteSwatches) ? [...primary.paletteSwatches] : [];
  if (!paletteId && !palettePrompt) {
    for (const r of secondaries) {
      const pid = subj === "character" ? String(r.paletteId || "").trim() : "";
      const ppr = String(r.palettePrompt || "").trim();
      if (pid || ppr) {
        paletteId = pid;
        palettePrompt = ppr;
        if (!paletteSwatches.length && Array.isArray(r.paletteSwatches)) {
          paletteSwatches = [...r.paletteSwatches];
        }
        break;
      }
    }
  }

  const motifId = subj === "character" ? firstNonEmpty((r) => r.motifId) : "";

  const allFlavorIds = [];
  const seenFlavorIds = new Set();
  if (subj === "character") {
    for (const r of validList) {
      for (const fid of Array.isArray(r.flavorIds) ? r.flavorIds : []) {
        const clean = String(fid || "").trim();
        if (clean && !seenFlavorIds.has(clean)) {
          seenFlavorIds.add(clean);
          allFlavorIds.push(clean);
        }
      }
    }
  }
  const flavorCap = validList.length > 1 ? MAX_COMBO_FLAVOR_IDS : allFlavorIds.length;
  const flavorIds = allFlavorIds.slice(0, flavorCap);
  const truncatedFlavorIds = Math.max(0, allFlavorIds.length - flavorIds.length);

  const allCustomFlavors = [];
  const seenCustom = new Set();
  for (const r of validList) {
    for (const cf of Array.isArray(r.customFlavors) ? r.customFlavors : []) {
      const clean = String(cf || "").trim();
      if (clean && !seenCustom.has(clean)) {
        seenCustom.add(clean);
        allCustomFlavors.push(clean);
      }
    }
  }
  const customCap = validList.length > 1 ? MAX_COMBO_CUSTOM_FLAVORS : Math.max(allCustomFlavors.length, MAX_COMBO_CUSTOM_FLAVORS);
  const customFlavors = allCustomFlavors.slice(0, customCap);
  const truncatedCustomFlavors = Math.max(0, allCustomFlavors.length - customFlavors.length);

  const contrastFormula = validList
    .map((r) => String(r.contrastFormula || r.labelZh || "").trim())
    .filter(Boolean)
    .join(" ＋ ")
    .slice(0, 180);

  return {
    primary,
    secondaries,
    recipeIds: validList.map((r) => r.id || r.slug).filter(Boolean),
    theme,
    style,
    bodyType,
    sizeTier,
    layoutId,
    backdropId,
    backdropPrompt,
    motifId,
    paletteId,
    palettePrompt,
    paletteSwatches: paletteSwatches.slice(0, 5),
    flavorIds,
    customFlavors,
    contrastFormula,
    truncatedFlavorIds,
    truncatedCustomFlavors,
  };
}

function extractMatchTokens(text) {
  const clean = String(text || "").trim().toLowerCase();
  if (!clean) return [];
  const tokens = new Set();
  for (const word of clean.split(/[\s,，、。；;：:/|·\-—_+()（）【】]+/)) {
    if (word.length >= 2) tokens.add(word);
  }
  const hanOnly = clean.replace(/[^\u4e00-\u9fa5]/g, "");
  for (let i = 0; i < hanOnly.length - 1; i += 1) {
    tokens.add(hanOnly.slice(i, i + 2));
  }
  return Array.from(tokens);
}

export function shortlistRecipesForAiDraft({
  recipes = [],
  subjectType = "character",
  theme = "",
  style = "",
  bodyType = "",
  goal = "",
  limit = 8,
  allowCrossStyle = false,
} = {}) {
  const subj = normalizeStudioSubject(subjectType);
  const targetStyle = normalizeCanonicalStyle(style);
  const pool = (Array.isArray(recipes) ? recipes : []).filter((r) => {
    if (!r || normalizeStudioSubject(r.subjectType) !== subj || !(r.labelZh || r.labelEn)) return false;
    // Strict style boundary by default; when allowCrossStyle is true (AI Draft cross-style mode),
    // keep all styles eligible so AI can translate a great craft/palette recipe into targetStyle.
    if (!allowCrossStyle && targetStyle && normalizeCanonicalStyle(r.style) !== targetStyle) return false;
    return true;
  });
  if (!pool.length) return [];
  const goalTokens = extractMatchTokens(goal);
  const scored = pool.map((r, idx) => {
    let score = 0;
    const recStyle = normalizeCanonicalStyle(r.style);
    if (theme && r.theme === theme) score += 28;
    if (targetStyle && recStyle === targetStyle) score += allowCrossStyle ? 34 : 16;
    if (subj === "monster" && bodyType && r.bodyType === bodyType) score += 12;
    const hay = `${r.labelZh || ""} ${r.badgeZh || ""} ${r.theme || ""} ${recStyle || ""} ${r.contrastFormula || ""} ${(r.customFlavors || []).join(" ")} ${r.palettePrompt || ""}`.toLowerCase();
    for (const tok of goalTokens) {
      if (hay.includes(tok)) {
        score += tok.length >= 3 ? 12 : 6;
      }
    }
    if (Array.isArray(r.customFlavors) && r.customFlavors.length >= 3) score += 2;
    return { r, score, idx, recStyle };
  });
  scored.sort((a, b) => b.score - a.score || a.idx - b.idx);
  const maxN = Math.max(1, Math.min(12, Number(limit) || 8));
  return scored.slice(0, maxN).map(({ r, recStyle }) => ({
    id: r.id || r.slug || "",
    slug: r.slug || r.id || "",
    labelZh: String(r.labelZh || r.labelEn || "").trim(),
    theme: String(r.theme || "").trim(),
    style: recStyle || String(r.style || "").trim(),
    crossStyle: Boolean(targetStyle && recStyle && recStyle !== targetStyle),
    contrastFormula: String(r.contrastFormula || "").trim().slice(0, 120),
    customFlavors: (Array.isArray(r.customFlavors) ? r.customFlavors : []).slice(0, 4),
    palettePrompt: String(r.palettePrompt || "").trim().slice(0, 140),
  }));
}

export const characterStyleOptions = Object.freeze(["真人写实", "半写实国漫", "3D 卡通"]);

export const characterStyleWords = Object.freeze({
  "真人写实":
    "真人演员棚拍定妆摄影（Live-Action Photorealistic Portrait Photography），真实人类骨骼、头身比例与自然眼睑结构，皮肤保留细微毛孔、自然血色与光影过渡，真实单根发丝、物理布料织纹与落地接触阴影；严禁 3D 渲染、CG 游戏建模、BJD 人偶、冷白瓷肌磨皮或二次元插画质感。",
  "半写实国漫": "半写实三维国漫角色，东方动画的清晰轮廓与适度概括的五官，保留织物纹理、发束结构和柔和体积光。",
  "3D 卡通": "三维卡通角色，以清晰剪影、概括几何体、柔和色块和有表现力的五官呈现，保留标志性造型与配色。",
});

export function getStyleWordsForSubject(subjectType = "character") {
  const subj = normalizeStudioSubject(subjectType);
  if (subj === "monster") return monsterStyleWords;
  if (subj === "scene") return sceneStyleWords;
  if (subj === "prop") return propStyleWords;
  return characterStyleWords;
}

export function getStyleOptionsForSubject(subjectType = "character") {
  const subj = normalizeStudioSubject(subjectType);
  if (subj === "monster") return monsterStyleOptions;
  if (subj === "scene") return sceneStyleOptions;
  if (subj === "prop") return propStyleOptions;
  return characterStyleOptions;
}

const STYLE_DETECT_PATTERNS = [
  ["3D 卡通", /(?:3D\s*卡通|三维卡通|皮克斯|盲盒|Q版\s*3D|3D\s*cartoon|stylized\s*3D)/iu],
  ["真人写实", /(?:真人写实|真人演员|定妆摄影|棚拍定妆|人像摄影|电影实拍|VFX\s*实拍|实拍生物|超写实真人|photorealistic)/iu],
  ["半写实国漫", /(?:半写实国漫|半写实三维国漫|半写实\s*3D|3D\s*国漫|国漫角色|国风游戏角色|semi[- ]realistic\s*3D)/iu],
];

export function detectPromptStyle(text, fallback = "") {
  const sample = String(text || "").trim();
  if (sample) {
    for (const [label, re] of STYLE_DETECT_PATTERNS) {
      if (re.test(sample)) return label;
    }
  }
  return fallback || "";
}

export function applyStyleToPrompt(prompt, targetStyle, subjectType = "character") {
  const raw = String(prompt || "").trim();
  const style = String(targetStyle || "").trim();
  if (!raw || !style) return raw;
  const wordsMap = getStyleWordsForSubject(subjectType);
  const styleDesc = wordsMap[style] || "";
  const detectedLayout = detectAnyLayout(raw, subjectType);
  const body = stripAnyLayout(raw, subjectType);
  const allCanonicalDescs = new Set([
    ...Object.values(characterStyleWords),
    ...Object.values(monsterStyleWords),
    ...Object.values(sceneStyleWords),
    ...Object.values(propStyleWords),
  ]);
  const lines = body
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter((line) => {
      if (!line) return false;
      if (/^美术风格[（(][^）)]+[）)][：:]/u.test(line)) return false;
      if (/^(?:真人写实|半写实国漫|3D\s*卡通|三维卡通)$/u.test(line)) return false;
      if (allCanonicalDescs.has(line)) return false;
      return true;
    });
  const styleLine = styleDesc ? `美术风格（${style}）：${styleDesc}` : `美术风格：${style}`;
  const identityIdx = lines.findIndex((l) => /^(?:人物身份|怪物身份|场景身份|道具身份)[：:]/u.test(l));
  const goalIdx = lines.findIndex((l) => /^(?:主题与角色目标|怪物设定目标|场景设定目标|道具设定目标)[：:]/u.test(l));
  const insertAfter = Math.max(identityIdx, goalIdx);
  if (insertAfter >= 0) {
    lines.splice(insertAfter + 1, 0, styleLine);
  } else {
    lines.unshift(styleLine);
  }
  const nextBody = lines.join("\n");
  if (detectedLayout) {
    return applySubjectLayout(nextBody, detectedLayout.id, subjectType);
  }
  return nextBody;
}

const dynamicStudioParts = {
  character: {},
  monster: {},
  scene: {},
  prop: {},
  counts: { character: 0, monster: 0, scene: 0, prop: 0, total: 0 },
};

export function setDynamicStudioParts(payload = null) {
  const charIn = payload?.character && typeof payload.character === "object" ? payload.character : {};
  const monIn = payload?.monster && typeof payload.monster === "object" ? payload.monster : {};
  const sceneIn = payload?.scene && typeof payload.scene === "object" ? payload.scene : {};
  const propIn = payload?.prop && typeof payload.prop === "object" ? payload.prop : {};
  dynamicStudioParts.character = {};
  dynamicStudioParts.monster = {};
  dynamicStudioParts.scene = {};
  dynamicStudioParts.prop = {};
  let cCount = 0;
  let mCount = 0;
  let sCount = 0;
  let pCount = 0;
  for (const spec of slotSpecs) {
    const arr = Array.isArray(charIn[spec.key]) ? charIn[spec.key] : [];
    dynamicStudioParts.character[spec.key] = arr;
    cCount += arr.length;
  }
  for (const spec of monsterSlotSpecs) {
    const arr = Array.isArray(monIn[spec.key]) ? monIn[spec.key] : [];
    dynamicStudioParts.monster[spec.key] = arr;
    mCount += arr.length;
  }
  for (const spec of sceneSlotSpecs) {
    const arr = Array.isArray(sceneIn[spec.key]) ? sceneIn[spec.key] : [];
    dynamicStudioParts.scene[spec.key] = arr;
    sCount += arr.length;
  }
  for (const spec of propSlotSpecs) {
    const arr = Array.isArray(propIn[spec.key]) ? propIn[spec.key] : [];
    dynamicStudioParts.prop[spec.key] = arr;
    pCount += arr.length;
  }
  dynamicStudioParts.counts = {
    character: cCount,
    monster: mCount,
    scene: sCount,
    prop: pCount,
    total: cCount + mCount + sCount + pCount,
  };
}

export function getDynamicStudioPartsCounts() {
  return { ...dynamicStudioParts.counts };
}

function mergeSlotPartLists(learned = [], base = []) {
  if (!learned.length) return base;
  const seen = new Set();
  const merged = [];
  for (const item of [...learned, ...base]) {
    const desc = String(item?.description || "").trim();
    if (!desc || seen.has(desc)) continue;
    seen.add(desc);
    merged.push(item);
  }
  return merged;
}

function getMergedCharacterSlotRaw(slotKey) {
  const learned = Array.isArray(dynamicStudioParts.character[slotKey]) ? dynamicStudioParts.character[slotKey] : [];
  const base = Array.isArray(partsData[slotKey]) ? partsData[slotKey] : [];
  return mergeSlotPartLists(learned, base);
}

function getMergedMonsterSlotRaw(slotKey) {
  const learned = Array.isArray(dynamicStudioParts.monster[slotKey]) ? dynamicStudioParts.monster[slotKey] : [];
  const base = Array.isArray(monsterPartsData[slotKey]) ? monsterPartsData[slotKey] : [];
  return mergeSlotPartLists(learned, base);
}

function getMergedSceneSlotRaw(slotKey) {
  const learned = Array.isArray(dynamicStudioParts.scene[slotKey]) ? dynamicStudioParts.scene[slotKey] : [];
  const base = Array.isArray(sceneBuiltInParts[slotKey]) ? sceneBuiltInParts[slotKey] : [];
  return mergeSlotPartLists(learned, base);
}

function getMergedPropSlotRaw(slotKey) {
  const learned = Array.isArray(dynamicStudioParts.prop[slotKey]) ? dynamicStudioParts.prop[slotKey] : [];
  const base = Array.isArray(propBuiltInParts[slotKey]) ? propBuiltInParts[slotKey] : [];
  return mergeSlotPartLists(learned, base);
}

export function listPartThemes() {
  const themes = new Set();
  for (const spec of slotSpecs) {
    for (const item of getMergedCharacterSlotRaw(spec.key)) {
      if (item?.theme) themes.add(item.theme);
    }
  }
  const preferred = ["现代都市", "古风仙侠", "西方奇幻", "赛博科幻", "民国复古"];
  return Array.from(themes).sort((a, b) => {
    const ia = preferred.indexOf(a);
    const ib = preferred.indexOf(b);
    if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    return a.localeCompare(b, "zh-CN");
  });
}

export function isKnownSlotPreset(slotKey, value) {
  const clean = String(value || "").trim();
  if (!clean) return true;
  const raw = getMergedCharacterSlotRaw(slotKey);
  if (raw.some((item) => String(item?.description || "").trim() === clean)) return true;
  const fallback = apprenticeParts[slotKey] || [];
  return fallback.some((desc) => String(desc || "").trim() === clean);
}

const PHOTOREAL_DISALLOWED_PART_RE =
  /(?:BJD|伪BJD|人偶|娃娃|瓷肌|次表面散射|\bSSS\b|\bPBR\b|3D\s*国漫|半写实国漫|三维国漫|漫剧|玻璃瞳|玻璃感(?:双眸|眼眸|杏眼|瞳孔|琉璃)|柔焦磨皮|3D\s*卡通|三维卡通|盲盒|Q版|九头身|雕像级\s*CG|3A\s*游戏\s*CG)/iu;

const PART_NEGATION_STRIP_RE =
  /(?:严禁|拒绝|绝非|不是|不要|避免|无|亦非|不夸大成|绝不)[^，,。；;（(）)\n]{0,28}/gu;

export function isPartCompatibleWithStyle(item, style = "") {
  const target = normalizeCanonicalStyle(style);
  if (!target || !item) return true;
  const itemStyle = normalizeCanonicalStyle(item.style || "");
  if (itemStyle && itemStyle !== target) return false;
  if (target === "真人写实") {
    const rawText = `${item.title || ""} ${item.short || ""} ${item.description || ""}`;
    const affirmativeText = rawText.replace(PART_NEGATION_STRIP_RE, "");
    if (PHOTOREAL_DISALLOWED_PART_RE.test(affirmativeText)) return false;
  }
  return true;
}

function filterAndRankPartsForStyle(list, style = "") {
  const target = normalizeCanonicalStyle(style);
  if (!target || !Array.isArray(list) || !list.length) return list;
  const compatible = list.filter((item) => isPartCompatibleWithStyle(item, target));
  if (!compatible.length) return [];
  const exactStyle = [];
  const neutral = [];
  for (const item of compatible) {
    if (normalizeCanonicalStyle(item.style || "") === target) exactStyle.push(item);
    else neutral.push(item);
  }
  return [...exactStyle, ...neutral];
}

export function getPoolForSlot(slotKey, { theme = "", gender = "", ageBand = "", style = "", preferExplicitAge = false } = {}) {
  const raw = getMergedCharacterSlotRaw(slotKey);
  const targetStyle = normalizeCanonicalStyle(style);
  const styleScoped = targetStyle ? filterAndRankPartsForStyle(raw, targetStyle) : raw;
  const effectiveRaw = styleScoped.length > 0 ? styleScoped : raw;
  const effectiveGender = gender === "mix" ? "" : gender;
  const matchesAge = (item) => {
    if (!ageBand) return true;
    const bands = Array.isArray(item.ageBands) ? item.ageBands : [];
    return bands.length === 0 || bands.includes(ageBand);
  };
  const filtered = effectiveRaw.filter((item) => {
    if (theme && item.theme && item.theme !== theme) return false;
    if (effectiveGender && item.gender && item.gender !== effectiveGender) return false;
    if (!matchesAge(item)) return false;
    return true;
  });
  if (filtered.length > 0) {
    if (ageBand) {
      const explicit = filtered.filter((item) => Array.isArray(item.ageBands) && item.ageBands.includes(ageBand));
      if (explicit.length > 0) {
        if (preferExplicitAge) return explicit;
        const rest = filtered.filter((item) => !explicit.includes(item));
        return [...explicit, ...rest];
      }
    }
    return filtered;
  }
  const withoutAge = effectiveRaw.filter((item) => {
    if (theme && item.theme && item.theme !== theme) return false;
    if (effectiveGender && item.gender && item.gender !== effectiveGender) return false;
    return true;
  });
  if (withoutAge.length > 0) return withoutAge;
  if (effectiveRaw.length > 0) return effectiveRaw;
  return (apprenticeParts[slotKey] || []).map((desc, idx) => ({
    title: `${slotKey} #${idx + 1}`,
    description: desc,
  }));
}

export function createInitialSlotState() {
  const state = {};
  for (const spec of slotSpecs) {
    const pool = getPoolForSlot(spec.key);
    state[spec.key] = {
      value: pool[0]?.description || "",
      locked: false,
    };
  }
  return state;
}

export function randomizeUnlockedSlots(slotState, { theme = "", gender = "", ageBand = "", style = "" } = {}, rng = Math.random) {
  // When gender is "" (random), pick a coherent gender for this roll; when "mix", freely mix all genders per slot.
  const rollGender = gender === "" ? (rng() < 0.5 ? "女" : "男") : gender;
  const next = {};
  for (const spec of slotSpecs) {
    const curVal = String(slotState[spec.key]?.value || "");
    const locked = Boolean(slotState[spec.key]?.locked);
    if (locked) {
      next[spec.key] = { value: curVal, locked: true };
      continue;
    }
    const pool = [
      ...new Set(
        getPoolForSlot(spec.key, {
          theme,
          gender: rollGender,
          ageBand,
          style,
          preferExplicitAge: true,
        })
          .map((p) => String(p.description || "").trim())
          .filter(Boolean)
      ),
    ];
    if (!pool.length) {
      next[spec.key] = { value: curVal, locked: false };
      continue;
    }
    const freshChoices = pool.filter((desc) => desc !== curVal.trim());
    const pickFrom = freshChoices.length > 0 ? freshChoices : pool;
    const picked = pickFrom[Math.floor(rng() * pickFrom.length)] ?? pool[0];
    next[spec.key] = { value: picked, locked: false };
  }
  return next;
}

const CHARACTER_AGE_ANCHORS = Object.freeze({
  "儿童": { label: "儿童", detail: "约 7–10 岁，自然孩童稚嫩五官与比例" },
  "少年": { label: "少年", detail: "约 14–17 岁，清瘦灵动青少年面容" },
  "青年": { label: "青年", detail: "约 20–26 岁，自然年轻成人骨相" },
  "中年": { label: "中年", detail: "约 38–48 岁，沉稳成熟面容与自然肌理细节" },
  "老年": { label: "老年", detail: "约 65–75 岁，保留自然白发银丝、眼角细纹与长者气度" },
});

function plainSlotValues(slotState, specs) {
  const out = {};
  if (!slotState || typeof slotState !== "object") return out;
  for (const spec of specs) {
    const raw = slotState[spec.key];
    const val = String(typeof raw === "string" ? raw : raw?.value || "").trim();
    if (val) out[spec.key] = val;
  }
  return out;
}

export function buildCharacterIdentityLine(identity = null, slotState = null) {
  const rawTheme = String(identity?.theme || "").trim();
  const rawGender = String(identity?.gender || "").trim();
  const rawAge = String(identity?.ageBand || "").trim();
  const isCrossMix = rawGender === "mix" || rawGender === "自由混搭";

  const inferred = slotState
    ? inferTraitsFromSlots(plainSlotValues(slotState, slotSpecs), "")
    : { gender: "", theme: "", ageBand: "" };
  const theme = rawTheme || inferred.theme || "";
  const gender = isCrossMix
    ? "mix"
    : rawGender === "女" || rawGender === "男"
      ? rawGender
      : inferred.gender || "";
  const ageBand = CHARACTER_AGE_ANCHORS[rawAge]
    ? rawAge
    : CHARACTER_AGE_ANCHORS[inferred.ageBand]
      ? inferred.ageBand
      : "";
  const ageAnchor = ageBand ? CHARACTER_AGE_ANCHORS[ageBand] : null;

  if (!theme && !gender && !ageAnchor) return "";

  if (gender === "mix") {
    const prefix = `${theme}${ageAnchor ? ageAnchor.label : ""}`;
    const detail = ageAnchor
      ? `允许跨性别发型与服饰混搭，五官清隽立体、性别边界柔和自然；${ageAnchor.detail}`
      : "允许跨性别发型与服饰混搭，五官清隽立体、性别边界柔和自然";
    return `人物身份：${prefix}中性气质角色（${detail}）。`;
  }

  if (gender && ageAnchor) {
    if (ageBand === "儿童") {
      const noun = gender === "女" ? "女童" : "男童";
      return `人物身份：${theme}${noun}（儿童，${ageAnchor.detail}）。`;
    }
    if (ageBand === "少年") {
      const noun = gender === "女" ? "少女" : "少年";
      const genderLabel = gender === "女" ? "少年女性" : "少年男性";
      return `人物身份：${theme}${noun}（${genderLabel}，${ageAnchor.detail}）。`;
    }
    const genderWord = gender === "女" ? "女性" : "男性";
    return `人物身份：${theme}${ageAnchor.label}${genderWord}（${ageAnchor.detail}）。`;
  }

  if (gender) {
    const genderWord = gender === "女" ? "女性角色" : "男性角色";
    return `人物身份：${theme}${genderWord}。`;
  }

  if (ageAnchor) {
    return `人物身份：${theme}${ageAnchor.label}角色（${ageAnchor.detail}）。`;
  }

  return `人物身份：${theme}角色。`;
}

export function buildMonsterIdentityLine(identity = null, slotState = null) {
  const rawTheme = String(identity?.theme || "").trim();
  const rawBody = String(identity?.bodyType || "").trim();
  const rawSize = String(identity?.sizeTier || "").trim();
  const inferred = slotState
    ? inferMonsterTraitsFromSlots(plainSlotValues(slotState, monsterSlotSpecs), "")
    : { theme: "", bodyType: "", sizeTier: "" };
  const theme = rawTheme || inferred.theme || "";
  const bodyType = rawBody || inferred.bodyType || "";
  const sizeTier = rawSize || inferred.sizeTier || "";
  const parts = [theme, bodyType, sizeTier].filter(Boolean);
  if (!parts.length) return "";
  return `怪物身份：${parts.join(" · ")}。`;
}

export function assembleStudioPrompt(
  layoutId,
  slotState,
  goalText = "",
  styleName = "",
  identity = null,
  aesthetic = null
) {
  const segments = [];
  const cleanGoal = String(goalText || "").trim();
  if (cleanGoal) segments.push(`主题与角色目标：${cleanGoal}`);
  const identityLine = buildCharacterIdentityLine(identity, slotState);
  if (identityLine) segments.push(identityLine);
  const normStyle = normalizeCanonicalStyle(styleName);
  const styleDesc = normStyle && characterStyleWords[normStyle] ? characterStyleWords[normStyle] : "";
  if (normStyle && styleDesc) {
    segments.push(`美术风格（${normStyle}）：${styleDesc}`);
  }
  let resolvedMotif = null;
  if (aesthetic && typeof aesthetic === "object") {
    const safeFlavorIds = normStyle ? filterFlavorIdsForStyle(aesthetic.flavorIds, normStyle) : aesthetic.flavorIds;
    const safeCustomFlavors = normStyle
      ? sanitizeCustomFlavorsForStyle(aesthetic.customFlavors, normStyle)
      : aesthetic.customFlavors;
    const built = buildAestheticPromptLines({
      flavorIds: safeFlavorIds,
      customFlavors: safeCustomFlavors,
      backdropId: aesthetic.backdropId,
      motifId: aesthetic.motifId,
      paletteId: aesthetic.paletteId,
      emotionId: aesthetic.emotionId || "",
      layoutId: layoutId || DEFAULT_CHARACTER_LAYOUT_ID,
      customPalettePrompt: aesthetic.customPalettePrompt || "",
      customBackdropPrompt: aesthetic.customBackdropPrompt || "",
      cardIndex: aesthetic.cardIndex || 0,
      theme: identity?.theme || "",
    });
    resolvedMotif = built.resolvedMotif;
    if (built.emotionLine) segments.unshift(built.emotionLine);
    for (const line of built.lines) segments.push(line);
  }
  for (const spec of slotSpecs) {
    const raw = slotState?.[spec.key];
    const locked = Boolean(raw && typeof raw === "object" && raw.locked);
    let val = String(typeof raw === "string" ? raw : raw?.value || "").trim();
    if (spec.key === "prop" && resolvedMotif?.propHint && !locked && (aesthetic?.motifId === "rotate" || !val)) {
      val = resolvedMotif.propHint;
    }
    if (val) segments.push(`${spec.label}：${val}`);
  }
  const body = segments.join("\n");
  return applyCharacterLayout(body, layoutId || DEFAULT_CHARACTER_LAYOUT_ID);
}

export function isKnownMonsterSlotPreset(slotKey, value) {
  const clean = String(value || "").trim();
  if (!clean) return true;
  const raw = getMergedMonsterSlotRaw(slotKey);
  return raw.some((item) => String(item?.description || "").trim() === clean);
}

export function getMonsterPoolForSlot(slotKey, { theme = "", bodyType = "", sizeTier = "", style = "" } = {}) {
  const raw = getMergedMonsterSlotRaw(slotKey);
  const targetStyle = normalizeCanonicalStyle(style);
  const styleScoped = targetStyle ? filterAndRankPartsForStyle(raw, targetStyle) : raw;
  const effectiveRaw = styleScoped.length > 0 ? styleScoped : raw;
  const normalize = (list) =>
    list.map((item) => ({
      ...item,
      title: item.title || item.short || item.id,
      short: item.short || item.title || item.id,
    }));
  const exact = effectiveRaw.filter((item) => {
    if (theme && item.theme && item.theme !== theme) return false;
    if (bodyType && item.bodyType && item.bodyType !== bodyType) return false;
    if (sizeTier && item.sizeTier && item.sizeTier !== sizeTier) return false;
    return true;
  });
  if (exact.length > 0) return normalize(exact);
  const byBodyAndTheme = effectiveRaw.filter((item) => {
    if (theme && item.theme && item.theme !== theme) return false;
    if (bodyType && item.bodyType && item.bodyType !== bodyType) return false;
    return true;
  });
  if (byBodyAndTheme.length > 0) return normalize(byBodyAndTheme);
  const byTheme = effectiveRaw.filter((item) => !theme || !item.theme || item.theme === theme);
  if (byTheme.length > 0) return normalize(byTheme);
  return normalize(effectiveRaw);
}

export function createInitialMonsterSlotState() {
  const state = {};
  for (const spec of monsterSlotSpecs) {
    const pool = getMonsterPoolForSlot(spec.key);
    state[spec.key] = {
      value: pool[0]?.description || "",
      locked: false,
    };
  }
  return state;
}

export function randomizeUnlockedMonsterSlots(slotState, { theme = "", bodyType = "", sizeTier = "", style = "" } = {}, rng = Math.random) {
  const next = {};
  for (const spec of monsterSlotSpecs) {
    const curVal = String(slotState?.[spec.key]?.value || "");
    const locked = Boolean(slotState?.[spec.key]?.locked);
    if (locked) {
      next[spec.key] = { value: curVal, locked: true };
      continue;
    }
    const pool = [
      ...new Set(
        getMonsterPoolForSlot(spec.key, { theme, bodyType, sizeTier, style })
          .map((p) => String(p.description || "").trim())
          .filter(Boolean)
      ),
    ];
    if (!pool.length) {
      next[spec.key] = { value: curVal, locked: false };
      continue;
    }
    const fresh = pool.filter((desc) => desc !== curVal.trim());
    const pickFrom = fresh.length > 0 ? fresh : pool;
    next[spec.key] = { value: pickFrom[Math.floor(rng() * pickFrom.length)] ?? pool[0], locked: false };
  }
  return next;
}

export function assembleMonsterPrompt(
  layoutId,
  slotState,
  goalText = "",
  styleName = "",
  identity = null,
  aesthetic = null
) {
  const segments = [];
  const cleanGoal = String(goalText || "").trim();
  if (cleanGoal) segments.push(`怪物设定目标：${cleanGoal}`);
  const identityLine = buildMonsterIdentityLine(identity, slotState);
  if (identityLine) segments.push(identityLine);
  const normStyle = normalizeCanonicalStyle(styleName);
  const styleDesc = normStyle && monsterStyleWords[normStyle] ? monsterStyleWords[normStyle] : "";
  if (normStyle && styleDesc) {
    segments.push(`美术风格（${normStyle}）：${styleDesc}`);
  }
  if (aesthetic && typeof aesthetic === "object") {
    const safeCustomFlavors = normStyle
      ? sanitizeCustomFlavorsForStyle(aesthetic.customFlavors || [], normStyle)
      : aesthetic.customFlavors || [];
    const { lines: aesLines } = buildAestheticPromptLines({
      flavorIds: [],
      customFlavors: safeCustomFlavors,
      backdropId: aesthetic.backdropId || "",
      motifId: "",
      paletteId: "",
      customPalettePrompt: aesthetic.customPalettePrompt || "",
      customBackdropPrompt: aesthetic.customBackdropPrompt || "",
      theme: identity?.theme || "",
    });
    for (const line of aesLines) segments.push(line);
  }
  for (const spec of monsterSlotSpecs) {
    const raw = slotState?.[spec.key];
    const val = String(typeof raw === "string" ? raw : raw?.value || "").trim();
    if (val) segments.push(`${spec.label}：${val}`);
  }
  const body = segments.join("\n");
  return applyMonsterLayout(body, layoutId || DEFAULT_MONSTER_LAYOUT_ID);
}

export function buildSceneIdentityLine(identity = null, slotState = null) {
  const rawTheme = String(identity?.theme || "").trim();
  const rawType = String(identity?.sceneType || "").trim();
  const rawTime = String(identity?.sceneTime || "").trim();
  const inferred = slotState
    ? inferSceneTraitsFromSlots(plainSlotValues(slotState, sceneSlotSpecs), "")
    : { theme: "", sceneType: "", sceneTime: "" };
  const theme = rawTheme || inferred.theme || "";
  const sceneType = rawType || inferred.sceneType || "";
  const sceneTime = rawTime || inferred.sceneTime || "";
  const parts = [theme, sceneType, sceneTime].filter(Boolean);
  if (!parts.length) return "";
  return `场景身份：${parts.join(" · ")}（无人环境空镜）。`;
}

export function buildPropIdentityLine(identity = null, slotState = null) {
  const rawTheme = String(identity?.theme || "").trim();
  const rawType = String(identity?.propType || "").trim();
  const rawMat = String(identity?.propMaterial || "").trim();
  const inferred = slotState
    ? inferPropTraitsFromSlots(plainSlotValues(slotState, propSlotSpecs), "")
    : { theme: "", propType: "", propMaterial: "" };
  const theme = rawTheme || inferred.theme || "";
  const propType = rawType || inferred.propType || "";
  const propMaterial = rawMat || inferred.propMaterial || "";
  const parts = [theme, propType, propMaterial].filter(Boolean);
  if (!parts.length) return "";
  return `道具身份：${parts.join(" · ")}（独立无人物手持）。`;
}

export function isKnownSceneSlotPreset(slotKey, value) {
  const clean = String(value || "").trim();
  if (!clean) return true;
  return getMergedSceneSlotRaw(slotKey).some((item) => String(item?.description || "").trim() === clean);
}

export function getScenePoolForSlot(slotKey, { theme = "", sceneType = "", sceneTime = "", style = "" } = {}) {
  const raw = getMergedSceneSlotRaw(slotKey);
  const targetStyle = normalizeCanonicalStyle(style);
  const styleScoped = targetStyle ? filterAndRankPartsForStyle(raw, targetStyle) : raw;
  const effectiveRaw = styleScoped.length > 0 ? styleScoped : raw;
  const normalize = (list) =>
    list.map((item) => ({
      ...item,
      title: item.title || item.short || item.id,
      short: item.short || item.title || item.id,
      sceneType: item.sceneType || item.bodyType || "",
      sceneTime: item.sceneTime || item.sizeTier || "",
    }));
  const exact = effectiveRaw.filter((item) => {
    const itType = item.sceneType || item.bodyType || "";
    const itTime = item.sceneTime || item.sizeTier || "";
    if (theme && item.theme && item.theme !== theme) return false;
    if (sceneType && itType && itType !== sceneType) return false;
    if (sceneTime && itTime && itTime !== sceneTime) return false;
    return true;
  });
  if (exact.length > 0) return normalize(exact);
  const byTheme = effectiveRaw.filter((item) => !theme || !item.theme || item.theme === theme);
  if (byTheme.length > 0) return normalize(byTheme);
  return normalize(effectiveRaw);
}

export function createInitialSceneSlotState() {
  const state = {};
  for (const spec of sceneSlotSpecs) {
    const pool = getScenePoolForSlot(spec.key);
    state[spec.key] = { value: pool[0]?.description || "", locked: false };
  }
  return state;
}

export function randomizeUnlockedSceneSlots(slotState, { theme = "", sceneType = "", sceneTime = "", style = "" } = {}, rng = Math.random) {
  const next = {};
  for (const spec of sceneSlotSpecs) {
    const curVal = String(slotState?.[spec.key]?.value || "");
    const locked = Boolean(slotState?.[spec.key]?.locked);
    if (locked) {
      next[spec.key] = { value: curVal, locked: true };
      continue;
    }
    const pool = [
      ...new Set(
        getScenePoolForSlot(spec.key, { theme, sceneType, sceneTime, style })
          .map((p) => String(p.description || "").trim())
          .filter(Boolean)
      ),
    ];
    if (!pool.length) {
      next[spec.key] = { value: curVal, locked: false };
      continue;
    }
    const fresh = pool.filter((desc) => desc !== curVal.trim());
    const pickFrom = fresh.length > 0 ? fresh : pool;
    next[spec.key] = { value: pickFrom[Math.floor(rng() * pickFrom.length)] ?? pool[0], locked: false };
  }
  return next;
}

export function assembleScenePrompt(
  layoutId,
  slotState,
  goalText = "",
  styleName = "",
  identity = null,
  aesthetic = null
) {
  const segments = [];
  const cleanGoal = String(goalText || "").trim();
  if (cleanGoal) segments.push(`场景设定目标：${cleanGoal}`);
  const identityLine = buildSceneIdentityLine(identity, slotState);
  if (identityLine) segments.push(identityLine);
  const normStyle = normalizeCanonicalStyle(styleName);
  const styleDesc = normStyle && sceneStyleWords[normStyle] ? sceneStyleWords[normStyle] : "";
  if (normStyle && styleDesc) {
    segments.push(`美术风格（${normStyle}）：${styleDesc}`);
  }
  if (aesthetic && typeof aesthetic === "object") {
    const safeCustomFlavors = normStyle
      ? sanitizeCustomFlavorsForStyle(aesthetic.customFlavors || [], normStyle)
      : aesthetic.customFlavors || [];
    const { lines: aesLines } = buildAestheticPromptLines({
      flavorIds: [],
      customFlavors: safeCustomFlavors,
      backdropId: aesthetic.backdropId || "",
      motifId: "",
      paletteId: "",
      customPalettePrompt: aesthetic.customPalettePrompt || "",
      customBackdropPrompt: aesthetic.customBackdropPrompt || "",
      theme: identity?.theme || "",
    });
    for (const line of aesLines) segments.push(line);
  }
  for (const spec of sceneSlotSpecs) {
    const raw = slotState?.[spec.key];
    const val = String(typeof raw === "string" ? raw : raw?.value || "").trim();
    if (val) segments.push(`${spec.label}：${val}`);
  }
  const body = segments.join("\n");
  return applySceneLayout(body, layoutId || DEFAULT_SCENE_LAYOUT_ID);
}

export function isKnownPropSlotPreset(slotKey, value) {
  const clean = String(value || "").trim();
  if (!clean) return true;
  return getMergedPropSlotRaw(slotKey).some((item) => String(item?.description || "").trim() === clean);
}

export function getPropPoolForSlot(slotKey, { theme = "", propType = "", propMaterial = "", style = "" } = {}) {
  const raw = getMergedPropSlotRaw(slotKey);
  const targetStyle = normalizeCanonicalStyle(style);
  const styleScoped = targetStyle ? filterAndRankPartsForStyle(raw, targetStyle) : raw;
  const effectiveRaw = styleScoped.length > 0 ? styleScoped : raw;
  const normalize = (list) =>
    list.map((item) => ({
      ...item,
      title: item.title || item.short || item.id,
      short: item.short || item.title || item.id,
      propType: item.propType || item.bodyType || "",
      propMaterial: item.propMaterial || item.sizeTier || "",
    }));
  const exact = effectiveRaw.filter((item) => {
    const itType = item.propType || item.bodyType || "";
    const itMat = item.propMaterial || item.sizeTier || "";
    if (theme && item.theme && item.theme !== theme) return false;
    if (propType && itType && itType !== propType) return false;
    if (propMaterial && itMat && itMat !== propMaterial) return false;
    return true;
  });
  if (exact.length > 0) return normalize(exact);
  const byTheme = effectiveRaw.filter((item) => !theme || !item.theme || item.theme === theme);
  if (byTheme.length > 0) return normalize(byTheme);
  return normalize(effectiveRaw);
}

export function createInitialPropSlotState() {
  const state = {};
  for (const spec of propSlotSpecs) {
    const pool = getPropPoolForSlot(spec.key);
    state[spec.key] = { value: pool[0]?.description || "", locked: false };
  }
  return state;
}

export function randomizeUnlockedPropSlots(slotState, { theme = "", propType = "", propMaterial = "", style = "" } = {}, rng = Math.random) {
  const next = {};
  for (const spec of propSlotSpecs) {
    const curVal = String(slotState?.[spec.key]?.value || "");
    const locked = Boolean(slotState?.[spec.key]?.locked);
    if (locked) {
      next[spec.key] = { value: curVal, locked: true };
      continue;
    }
    const pool = [
      ...new Set(
        getPropPoolForSlot(spec.key, { theme, propType, propMaterial, style })
          .map((p) => String(p.description || "").trim())
          .filter(Boolean)
      ),
    ];
    if (!pool.length) {
      next[spec.key] = { value: curVal, locked: false };
      continue;
    }
    const fresh = pool.filter((desc) => desc !== curVal.trim());
    const pickFrom = fresh.length > 0 ? fresh : pool;
    next[spec.key] = { value: pickFrom[Math.floor(rng() * pickFrom.length)] ?? pool[0], locked: false };
  }
  return next;
}

export function assemblePropPrompt(
  layoutId,
  slotState,
  goalText = "",
  styleName = "",
  identity = null,
  aesthetic = null
) {
  const segments = [];
  const cleanGoal = String(goalText || "").trim();
  if (cleanGoal) segments.push(`道具设定目标：${cleanGoal}`);
  const identityLine = buildPropIdentityLine(identity, slotState);
  if (identityLine) segments.push(identityLine);
  const normStyle = normalizeCanonicalStyle(styleName);
  const styleDesc = normStyle && propStyleWords[normStyle] ? propStyleWords[normStyle] : "";
  if (normStyle && styleDesc) {
    segments.push(`美术风格（${normStyle}）：${styleDesc}`);
  }
  if (aesthetic && typeof aesthetic === "object") {
    const safeCustomFlavors = normStyle
      ? sanitizeCustomFlavorsForStyle(aesthetic.customFlavors || [], normStyle)
      : aesthetic.customFlavors || [];
    const { lines: aesLines } = buildAestheticPromptLines({
      flavorIds: [],
      customFlavors: safeCustomFlavors,
      backdropId: aesthetic.backdropId || "",
      motifId: "",
      paletteId: "",
      customPalettePrompt: aesthetic.customPalettePrompt || "",
      customBackdropPrompt: aesthetic.customBackdropPrompt || "",
      theme: identity?.theme || "",
    });
    for (const line of aesLines) segments.push(line);
  }
  for (const spec of propSlotSpecs) {
    const raw = slotState?.[spec.key];
    const val = String(typeof raw === "string" ? raw : raw?.value || "").trim();
    if (val) segments.push(`${spec.label}：${val}`);
  }
  const body = segments.join("\n");
  return applyPropLayout(body, layoutId || DEFAULT_PROP_LAYOUT_ID);
}

export function assembleSubjectPrompt(
  subjectType,
  layoutId,
  slotState,
  goalText = "",
  styleName = "",
  identity = null,
  aesthetic = null
) {
  const subj = normalizeStudioSubject(subjectType);
  if (subj === "monster") {
    return assembleMonsterPrompt(layoutId, slotState, goalText, styleName, identity, aesthetic);
  }
  if (subj === "scene") {
    return assembleScenePrompt(layoutId, slotState, goalText, styleName, identity, aesthetic);
  }
  if (subj === "prop") {
    return assemblePropPrompt(layoutId, slotState, goalText, styleName, identity, aesthetic);
  }
  return assembleStudioPrompt(layoutId, slotState, goalText, styleName, identity, aesthetic);
}

const SCENE_SLOT_ALIASES = Object.freeze({
  architecture: ["建筑结构", "主体建筑", "空间结构"],
  terrain: ["地形植被", "自然地形", "地貌植被"],
  lighting: ["天时光影", "光影氛围", "气候光照"],
  composition: ["机位纵深", "构图镜头", "空间纵深"],
  materials: ["材质陈设", "建筑材质", "细节陈设"],
  palette: ["主辅色调", "色盘配色", "色调"],
});

const PROP_SLOT_ALIASES = Object.freeze({
  form: ["器物轮廓", "主体形态", "器物造型"],
  structure: ["构件双态", "机械结构", "双态结构"],
  material: ["主体材质", "核心材料", "材质"],
  craft: ["雕纹工艺", "细节工艺", "纹饰工艺"],
  wear: ["做旧光泽", "表面磨损", "质感反光"],
  palette: ["配色光效", "主辅色盘", "色调光效"],
});

function extractSlotsBySpecs(prompt, specs, aliasMap = null) {
  const slots = {};
  const lines = String(prompt || "").split(/\r?\n/u);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    for (const spec of specs) {
      const aliases = (aliasMap && aliasMap[spec.key]) || spec.aliases || [spec.label];
      let matchedVal = null;
      for (const alias of aliases) {
        const prefixZh = `${alias}：`;
        const prefixAscii = `${alias}:`;
        if (trimmed.startsWith(prefixZh)) {
          matchedVal = trimmed.slice(prefixZh.length).trim();
          break;
        }
        if (trimmed.startsWith(prefixAscii)) {
          matchedVal = trimmed.slice(prefixAscii.length).trim();
          break;
        }
      }
      if (matchedVal !== null) {
        slots[spec.key] = matchedVal;
        break;
      }
    }
  }
  return slots;
}

export function extractMonsterSlotsFromPrompt(prompt) {
  return extractSlotsBySpecs(prompt, monsterSlotSpecs);
}

export function extractSceneSlotsFromPrompt(prompt) {
  return extractSlotsBySpecs(prompt, sceneSlotSpecs, SCENE_SLOT_ALIASES);
}

export function extractPropSlotsFromPrompt(prompt) {
  return extractSlotsBySpecs(prompt, propSlotSpecs, PROP_SLOT_ALIASES);
}

export function extractSlotsForSubject(prompt, subjectType = "character") {
  const subj = normalizeStudioSubject(subjectType);
  if (subj === "monster") return extractMonsterSlotsFromPrompt(prompt);
  if (subj === "scene") return extractSceneSlotsFromPrompt(prompt);
  if (subj === "prop") return extractPropSlotsFromPrompt(prompt);
  return extractSlotsFromPrompt(prompt);
}

export function summarizeSceneSlotValue(slotKey, value) {
  const clean = String(value || "").replace(/^[^：:]{1,10}[：:]\s*/u, "").trim();
  if (!clean) return "";
  const hit = getMergedSceneSlotRaw(slotKey).find((p) => {
    const d = String(p.description || "").trim();
    return d === String(value || "").trim() || d === clean;
  });
  if (hit) return hit.short || hit.title || "";
  const firstClause = clean.split(/[，,。；;（(]/u)[0].trim();
  return firstClause.length > 16 ? `${firstClause.slice(0, 16)}…` : firstClause;
}

export function summarizePropSlotValue(slotKey, value) {
  const clean = String(value || "").replace(/^[^：:]{1,10}[：:]\s*/u, "").trim();
  if (!clean) return "";
  const hit = getMergedPropSlotRaw(slotKey).find((p) => {
    const d = String(p.description || "").trim();
    return d === String(value || "").trim() || d === clean;
  });
  if (hit) return hit.short || hit.title || "";
  const firstClause = clean.split(/[，,。；;（(]/u)[0].trim();
  return firstClause.length > 16 ? `${firstClause.slice(0, 16)}…` : firstClause;
}

export function inferSceneTraitsFromSlots(slots = {}, prompt = "") {
  const themeVotes = {};
  const typeVotes = {};
  const timeVotes = {};
  for (const spec of sceneSlotSpecs) {
    const val = String(slots?.[spec.key] || "").trim();
    if (!val) continue;
    const hit = getMergedSceneSlotRaw(spec.key).find((p) => String(p.description || "").trim() === val);
    if (!hit) continue;
    if (hit.theme) themeVotes[hit.theme] = (themeVotes[hit.theme] || 0) + 1;
    const st = hit.sceneType || hit.bodyType || "";
    const tm = hit.sceneTime || hit.sizeTier || "";
    if (st) typeVotes[st] = (typeVotes[st] || 0) + 1;
    if (tm) timeVotes[tm] = (timeVotes[tm] || 0) + 1;
  }
  const topKey = (map) => Object.entries(map).sort((a, b) => b[1] - a[1])[0]?.[0] || "";
  let theme = topKey(themeVotes);
  let sceneType = topKey(typeVotes);
  let sceneTime = topKey(timeVotes);
  const body = scenePromptBody(String(prompt || ""));
  const idMatch = body.match(/(?:^|\n)\s*场景身份[：:]([^\n]+)/u);
  if (idMatch) {
    const t = idMatch[1];
    for (const v of sceneThemeOptions) if (v !== "其他" && t.includes(v)) { theme = v; break; }
    for (const v of sceneTypeOptions) if (t.includes(v)) { sceneType = v; break; }
    for (const v of sceneTimeOptions) if (t.includes(v)) { sceneTime = v; break; }
  }
  if (!theme && body) {
    if (/民国|石库门|老上海|洋房|骑楼/u.test(body)) theme = "民国复古";
    else if (/仙侠|古风|仙宗|剑宗|江南|宋代|青瓦|飞檐/u.test(body)) theme = "古风仙侠";
    else if (/哥特|教堂|魔幻|精灵|奇幻|圣殿/u.test(body)) theme = "西方奇幻";
    else if (/赛博|科幻|霓虹|全息|星舰|未来/u.test(body)) theme = "赛博科幻";
    else if (/现代|都市|韩系|天台|客厅|写字楼/u.test(body)) theme = "现代都市";
  }
  if (!sceneType && body) {
    if (/室内|客厅|书房|咖啡|大堂|内景/u.test(body)) sceneType = "室内空间";
    else if (/街区|老街|城市|天台|街道|巷/u.test(body)) sceneType = "城市场景";
    else if (/遗迹|残骸|奇观|废墟/u.test(body)) sceneType = "奇观遗迹";
    else if (/云海|竹林|森林|山谷|瀑布|秘境/u.test(body)) sceneType = "自然秘境";
    else if (/殿|阁|楼|亭|教堂|建筑|庭院/u.test(body)) sceneType = "建筑殿堂";
  }
  if (!sceneTime && body) {
    if (/清晨|晨光|朝霞/u.test(body)) sceneTime = "清晨微光";
    else if (/黄昏|晚霞|夕阳|落日/u.test(body)) sceneTime = "黄昏晚霞";
    else if (/夜|深夜|灯火|霓虹/u.test(body)) sceneTime = "夜色灯火";
    else if (/雨|雾|阴/u.test(body)) sceneTime = "雨雾阴天";
    else if (/正午|晴|日光/u.test(body)) sceneTime = "晴朗日间";
  }
  const style = detectPromptStyle(body, "");
  return { theme, sceneType, sceneTime, style };
}

export function inferPropTraitsFromSlots(slots = {}, prompt = "") {
  const themeVotes = {};
  const typeVotes = {};
  const matVotes = {};
  for (const spec of propSlotSpecs) {
    const val = String(slots?.[spec.key] || "").trim();
    if (!val) continue;
    const hit = getMergedPropSlotRaw(spec.key).find((p) => String(p.description || "").trim() === val);
    if (!hit) continue;
    if (hit.theme) themeVotes[hit.theme] = (themeVotes[hit.theme] || 0) + 1;
    const pt = hit.propType || hit.bodyType || "";
    const pm = hit.propMaterial || hit.sizeTier || "";
    if (pt) typeVotes[pt] = (typeVotes[pt] || 0) + 1;
    if (pm) matVotes[pm] = (matVotes[pm] || 0) + 1;
  }
  const topKey = (map) => Object.entries(map).sort((a, b) => b[1] - a[1])[0]?.[0] || "";
  let theme = topKey(themeVotes);
  let propType = topKey(typeVotes);
  let propMaterial = topKey(matVotes);
  const body = propPromptBody(String(prompt || ""));
  const idMatch = body.match(/(?:^|\n)\s*道具身份[：:]([^\n]+)/u);
  if (idMatch) {
    const t = idMatch[1];
    for (const v of propThemeOptions) if (v !== "其他" && t.includes(v)) { theme = v; break; }
    for (const v of propTypeOptions) if (t.includes(v)) { propType = v; break; }
    for (const v of propMaterialOptions) if (t.includes(v)) { propMaterial = v; break; }
  }
  if (!theme && body) {
    if (/民国|双反|怀表|留声机|老上海/u.test(body)) theme = "民国复古";
    else if (/仙侠|古风|青瓷|金缮|佩剑|折扇|宫灯|香炉/u.test(body)) theme = "古风仙侠";
    else if (/奇幻|哥特|魔导|圣剑|星盘|罗盘/u.test(body)) theme = "西方奇幻";
    else if (/赛博|科幻|全息|能源盒|工业模块|未来/u.test(body)) theme = "赛博科幻";
    else if (/现代|都市/u.test(body)) theme = "现代都市";
  }
  if (!propType && body) {
    if (/全息|能源|科幻|装置|模块/u.test(body)) propType = "科幻装备";
    else if (/星盘|罗盘|魔导书|书|齿轮|机械/u.test(body)) propType = "古籍机械";
    else if (/剑|刀|枪|弓|戟|杖|法器/u.test(body)) propType = "冷兵法器";
    else if (/相机|怀表|灯|扇|伞/u.test(body)) propType = "生活孤品";
    else if (/香炉|器皿|饰|印章|玉佩/u.test(body)) propType = "配饰器皿";
  }
  if (!propMaterial && body) {
    if (/青瓷|白玉|青玉|翡翠|玉石/u.test(body)) propMaterial = "玉石青瓷";
    else if (/水晶|宝石|发光|全息/u.test(body)) propMaterial = "晶体发光";
    else if (/黑檀|乌木|黑漆|皮革|牛皮/u.test(body)) propMaterial = "木漆皮革";
    else if (/航空陶瓷|碳纤|复合|聚合/u.test(body)) propMaterial = "复合机能";
    else if (/精钢|黄铜|古银|乌银|合金|金属/u.test(body)) propMaterial = "金属锻造";
  }
  const style = detectPromptStyle(body, "");
  return { theme, propType, propMaterial, style };
}

export function buildSceneCandidateHeadline({ slots = {}, prompt = "", title = "" } = {}) {
  const explicit = sanitizeCardTitle(title);
  if (explicit) return explicit;
  const slotSummary = ["architecture", "lighting"]
    .map((k) => summarizeSceneSlotValue(k, slots?.[k]))
    .filter(Boolean)
    .slice(0, 2);
  if (slotSummary.length) return slotSummary.join(" · ");
  const body = scenePromptBody(String(prompt || "")).trim();
  if (body) {
    const goalLine = body.split(/\r?\n/u).map((l) => l.trim()).find((l) => /^场景设定目标[：:]/u.test(l));
    const lines = body.split(/\r?\n/u).map((l) => l.trim()).filter((l) => l && !/^(?:场景设定目标|场景身份|美术风格)[：:（(]/u.test(l));
    const sourceLine = (goalLine ? goalLine.replace(/^场景设定目标[：:]\s*/u, "") : lines[0] || "")
      .replace(/^[^：:]{1,10}[：:]\s*/u, "")
      .trim();
    if (sourceLine) {
      const firstClause = sanitizeCardTitle(sourceLine.split(/[。！？!?；;]/u)[0]);
      if (firstClause) return firstClause.length > 26 ? `${firstClause.slice(0, 26)}…` : firstClause;
    }
  }
  return "未命名场景";
}

export function buildPropCandidateHeadline({ slots = {}, prompt = "", title = "" } = {}) {
  const explicit = sanitizeCardTitle(title);
  if (explicit) return explicit;
  const slotSummary = ["form", "material"]
    .map((k) => summarizePropSlotValue(k, slots?.[k]))
    .filter(Boolean)
    .slice(0, 2);
  if (slotSummary.length) return slotSummary.join(" · ");
  const body = propPromptBody(String(prompt || "")).trim();
  if (body) {
    const goalLine = body.split(/\r?\n/u).map((l) => l.trim()).find((l) => /^道具设定目标[：:]/u.test(l));
    const lines = body.split(/\r?\n/u).map((l) => l.trim()).filter((l) => l && !/^(?:道具设定目标|道具身份|美术风格)[：:（(]/u.test(l));
    const sourceLine = (goalLine ? goalLine.replace(/^道具设定目标[：:]\s*/u, "") : lines[0] || "")
      .replace(/^[^：:]{1,10}[：:]\s*/u, "")
      .trim();
    if (sourceLine) {
      const firstClause = sanitizeCardTitle(sourceLine.split(/[。！？!?；;]/u)[0]);
      if (firstClause) return firstClause.length > 26 ? `${firstClause.slice(0, 26)}…` : firstClause;
    }
  }
  return "未命名道具";
}

export function summarizeMonsterSlotValue(slotKey, value) {
  const clean = String(value || "")
    .replace(/^[^：:]{1,10}[：:]\s*/u, "")
    .trim();
  if (!clean) return "";
  const raw = getMergedMonsterSlotRaw(slotKey);
  const hit = raw.find((p) => {
    const d = String(p.description || "").trim();
    return d === String(value || "").trim() || d === clean;
  });
  if (hit) return hit.short || hit.title || "";
  const firstClause = clean.split(/[，,。；;（(]/u)[0].trim();
  return firstClause.length > 16 ? `${firstClause.slice(0, 16)}…` : firstClause;
}

export function inferMonsterTraitsFromSlots(slots = {}, prompt = "") {
  const themeVotes = {};
  const bodyVotes = {};
  const sizeVotes = {};
  for (const spec of monsterSlotSpecs) {
    const val = String(slots?.[spec.key] || "").trim();
    if (!val) continue;
    const raw = getMergedMonsterSlotRaw(spec.key);
    const hit = raw.find((p) => String(p.description || "").trim() === val);
    if (!hit) continue;
    const w = spec.weight || 1;
    if (hit.theme) themeVotes[hit.theme] = (themeVotes[hit.theme] || 0) + w;
    if (hit.bodyType) bodyVotes[hit.bodyType] = (bodyVotes[hit.bodyType] || 0) + w;
    if (hit.sizeTier) sizeVotes[hit.sizeTier] = (sizeVotes[hit.sizeTier] || 0) + w;
  }
  const pickTop = (map) => {
    let best = "";
    let score = 0;
    for (const [k, v] of Object.entries(map)) {
      if (v > score) {
        score = v;
        best = k;
      }
    }
    return best;
  };
  let theme = pickTop(themeVotes);
  let bodyType = pickTop(bodyVotes);
  let sizeTier = pickTop(sizeVotes);
  const body = monsterPromptBody(String(prompt || ""));
  const idMatch = body.match(/(?:^|\n)\s*怪物身份[：:]([^\n]+)/u);
  if (idMatch) {
    const idText = idMatch[1];
    for (const t of monsterThemeOptions) {
      if (t !== "其他" && idText.includes(t)) {
        theme = t;
        break;
      }
    }
    for (const b of monsterBodyTypes) {
      if (idText.includes(b)) {
        bodyType = b;
        break;
      }
    }
    for (const s of monsterSizeTiers) {
      if (idText.includes(s)) {
        sizeTier = s;
        break;
      }
    }
  }
  if (!theme && body) {
    if (/(?:仙侠|山海|东方|镇墓|古蛟|玄鸟|修罗|道符|青铜)/u.test(body)) theme = "古风仙侠";
    else if (/(?:西方|哥特|黑曜巨龙|骑士|深渊|奇幻|晶灵)/u.test(body)) theme = "西方奇幻";
    else if (/(?:怪谈|诡异|瓷偶|封条|雾巷)/u.test(body)) theme = "现代怪谈";
    else if (/(?:科幻|废土|异星|辐射|实验编号|生化|几丁质)/u.test(body)) theme = "科幻废土";
  }
  if (!bodyType && body) {
    if (/(?:四足|巨虎|灵狐|骸骨狼|走兽)/u.test(body)) bodyType = "四足走兽";
    else if (/(?:双翼|龙翼|飞羽|神禽|巨龙|飞翼)/u.test(body)) bodyType = "飞翼龙禽";
    else if (/(?:古蛟|巨蟒|节肢|虫王|六足|水族|蛇虫)/u.test(body)) bodyType = "水族蛇虫";
    else if (/(?:机关|齿轮|悬浮|灵体|晶灵)/u.test(body)) bodyType = "灵体机关";
    else if (/(?:人形|妖魔|魔将|骑士|诡异体)/u.test(body)) bodyType = "人形妖魔";
  }
  if (!sizeTier && body) {
    if (/(?:巨型|BOSS|8–15|超8米|史诗级压迫)/iu.test(body)) sizeTier = "巨型BOSS";
    else if (/(?:萌宠|伴生|肩头|0\.4米|0\.5米|灵宠)/u.test(body)) sizeTier = "萌宠伴生";
    else if (/(?:精英|坐骑|魔将|2\.5–2\.8)/u.test(body)) sizeTier = "精英坐骑";
    else if (/(?:小怪|潜行|1\.8–2\.1)/u.test(body)) sizeTier = "普通小怪";
  }
  let style = "";
  if (/(?:真人写实|VFX\s*实拍|实拍生物)/iu.test(body)) style = "真人写实";
  else if (/(?:3D\s*卡通|三维卡通)/iu.test(body)) style = "3D 卡通";
  else if (/(?:半写实国漫|半写实三维国漫)/u.test(body)) style = "半写实国漫";
  return { theme, bodyType, sizeTier, style };
}

export function sanitizeCardTitle(rawTitle) {
  let s = String(rawTitle || "").trim();
  if (!s) return "";
  s = s.replace(/^\[\s*"?/, "").replace(/"?\s*\]$/, "").trim();
  s = s.replace(/^["“「『《]+/, "").replace(/["”」』》]+$/, "").trim();
  s = s.replace(/^(?:标题|名称|名号|角色名|怪物名|场景名|道具名|器物名|Title)[：:]\s*/iu, "");
  // Strip accidental layout order/name prefixes like "【M04·怪物详细设定板】" or "11·典藏全案设定集，2:3竖版画册，"
  s = s.replace(/^[【\[]\s*(?:[RMSP]?\d{1,2})\s*[·・:：\-\s]*[^】\]]{1,24}[】\]]\s*/u, "");
  s = s.replace(
    /^(?:[RMSP]?\d{1,2})\s*[·・]\s*(?:典藏全案设定集|电影级氛围主立绘|电影级怪物主立绘|电影级全景空镜|四机位空间设定板|昼夜四态氛围板|场景详细概念设定板|孤品主视觉特写|道具标准三视图|双态对比＋多角度|道具详细资产设定板|角色详细设定板|怪物详细设定板|怪物全身三视图|怪物建模四视图|双头雕特写＋三视图|正脸特写＋三视图|标准三视图|紧凑多角度四视图)(?:[^。！？\n]*?[，,。；;：:]\s*|$)/u,
    ""
  );
  s = s.replace(/^(?:(?:2:3|16:9|1:1|3:4)\s*(?:竖版|横版)?(?:画册|设定板|设定集|总览页|封面式版面)[^，,。；;\n]*[，,。；;\s]*)+/u, "");
  s = s.replace(/^(?:高端)?(?:角色|怪物|异兽|场景|道具)(?:详细)?(?:概念)?(?:设定[板集图]|三视图|四视图|五视图|七视图)[^，,。；;\n]*[，,。；;\s]*/u, "");
  s = s.replace(/^(?:(?:角色|怪物|场景|道具)?方案\s*\d+\s*[·\-—：:]?\s*)/u, "");
  s = s.replace(/^[，,、；;：:\-—·\s]+|[，,、；;：:\-—·\s…]+$/gu, "").trim();
  if (!s || /^(?:真人写实|半写实国漫|3D\s*卡通|电影级\s*VFX|生物定妆摄影|古风仙侠|现代都市|西方奇幻|赛博科幻)$/iu.test(s)) {
    return "";
  }
  return s.length > 36 ? `${s.slice(0, 36)}…` : s;
}

export function buildMonsterCandidateHeadline({ slots = {}, prompt = "", title = "", seq = 1 } = {}) {
  const explicit = sanitizeCardTitle(title);
  if (explicit) {
    return explicit;
  }
  const slotSummary = ["species", "head", "surface"]
    .map((k) => summarizeMonsterSlotValue(k, slots?.[k]))
    .filter(Boolean)
    .slice(0, 3);
  if (slotSummary.length) {
    return slotSummary.join(" · ");
  }
  const body = monsterPromptBody(String(prompt || "")).trim();
  if (body) {
    const quotedName = body.match(/[「《]([^」》]{2,14})[」》]/u);
    if (quotedName?.[1]) return sanitizeCardTitle(quotedName[1]) || quotedName[1].trim();
    const lines = body
      .split(/\r?\n/u)
      .map((l) => l.trim())
      .filter((l) => l && !/^(?:怪物设定目标|怪物身份|美术风格)[：:（(]/u.test(l));
    const goalLine = body
      .split(/\r?\n/u)
      .map((l) => l.trim())
      .find((l) => /^怪物设定目标[：:]/u.test(l));
    const sourceLine = (goalLine ? goalLine.replace(/^怪物设定目标[：:]\s*/u, "") : lines[0] || "")
      .replace(/^[^：:]{1,10}[：:]\s*/u, "")
      .trim();
    if (sourceLine) {
      const firstClause = sanitizeCardTitle(sourceLine.split(/[。！？!?；;]/u)[0]);
      if (firstClause) {
        return firstClause.length > 26 ? `${firstClause.slice(0, 26)}…` : firstClause;
      }
    }
  }
  return "未命名怪物";
}

const SLOT_LINE_ALIASES = Object.freeze({
  hair: ["发型", "头发"],
  clothing: ["服装", "服饰", "穿搭"],
  accessories: ["配饰", "饰品", "头饰"],
  makeup: ["妆容", "妆面"],
  demeanor: ["神态骨相", "神态与骨相", "神态气质", "神态"],
  surface: ["面料肌理", "布料与质感", "面料质感", "材质肌理", "布料肌理"],
  build: ["体态比例", "比例与体态", "身材比例", "头身比例", "头身比"],
  prop: ["随身器物", "武器道具", "武器与道具", "武器", "器物", "道具", "手持"],
});

export function extractSlotsFromPrompt(prompt) {
  const slots = {};
  const lines = String(prompt || "").split(/\r?\n/u);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    for (const spec of slotSpecs) {
      const aliases = SLOT_LINE_ALIASES[spec.key] || [spec.label];
      let matchedVal = null;
      for (const alias of aliases) {
        const prefixZh = `${alias}：`;
        const prefixAscii = `${alias}:`;
        if (trimmed.startsWith(prefixZh)) {
          matchedVal = trimmed.slice(prefixZh.length).trim();
          break;
        }
        if (trimmed.startsWith(prefixAscii)) {
          matchedVal = trimmed.slice(prefixAscii.length).trim();
          break;
        }
      }
      if (matchedVal !== null) {
        slots[spec.key] = matchedVal;
        break;
      }
    }
  }
  return slots;
}

function normalizeBuildRatioText(rawRatio) {
  const cnDigits = { "二": "2", "三": "3", "四": "4", "五": "5", "六": "6", "七": "7", "八": "8", "九": "9" };
  let out = String(rawRatio || "")
    .replace(/点五/gu, ".5")
    .replace(/[二三四五六七八九]/gu, (ch) => cnDigits[ch] || ch)
    .replace(/至|到|-/gu, "–");
  return out;
}

export function summarizeSlotValue(slotKey, value, { preferShort = false } = {}) {
  const clean = String(value || "")
    .replace(/^[^：:]{1,10}[：:]\s*/u, "")
    .trim();
  if (!clean) return "";
  const raw = getMergedCharacterSlotRaw(slotKey);
  const hit = raw.find((p) => {
    const d = String(p.description || "").trim();
    return d === String(value || "").trim() || d === clean;
  });
  if (hit) {
    return preferShort ? hit.short || hit.title || "" : hit.title || hit.short || "";
  }
  if (slotKey === "build") {
    const ratio = clean.match(
      /(?:[2-9]|10|[四五六七八九])(?:\.\d+|点五)?(?:(?:至|到|–|-)(?:[2-9]|10|[四五六七八九])(?:\.\d+|点五)?)?头身/u
    );
    if (ratio) {
      const normRatio = normalizeBuildRatioText(ratio[0]);
      const tag = /少年|少女/u.test(clean)
        ? "清瘦少年"
        : /孩童|儿童/u.test(clean)
          ? "自然孩童"
          : /Q版/iu.test(clean)
            ? "Q版人偶"
            : /九头身|超模/u.test(clean)
              ? "漫剧超模"
              : /魁梧|健硕/u.test(clean)
                ? "魁梧健硕"
                : /长者|长辈|清癯|老年/u.test(clean)
                  ? "清癯长者"
                  : /修长|挺拔主角/u.test(clean)
                    ? "修长主角"
                    : "正常身材";
      return `${normRatio}·${tag}`;
    }
  }
  const firstClause = clean.split(/[，,。；;]/u)[0].trim();
  return firstClause.length > 16 ? `${firstClause.slice(0, 16)}…` : firstClause;
}

export function summarizeBuildShort(buildValue, prompt = "") {
  const direct = summarizeSlotValue("build", buildValue, { preferShort: true });
  if (direct) return direct;
  const text = String(prompt || "");
  if (!text) return "";
  const ratio = text.match(
    /(?:[2-9]|10|[四五六七八九])(?:\.\d+|点五)?(?:(?:至|到|–|-)(?:[2-9]|10|[四五六七八九])(?:\.\d+|点五)?)?头身/u
  );
  if (!ratio) return "";
  return summarizeSlotValue("build", text, { preferShort: true });
}

export function inferTraitsFromSlots(slots = {}, prompt = "") {
  const genderVotes = { 女: 0, 男: 0 };
  const themeVotes = {};
  const ageVotes = {};

  for (const spec of slotSpecs) {
    const val = String(slots?.[spec.key] || "").trim();
    if (!val) continue;
    const raw = getMergedCharacterSlotRaw(spec.key);
    const hit = raw.find((p) => String(p.description || "").trim() === val);
    if (!hit) continue;
    if (hit.gender === "女" || hit.gender === "男") {
      genderVotes[hit.gender] += spec.weight || 1;
    }
    if (hit.theme) {
      themeVotes[hit.theme] = (themeVotes[hit.theme] || 0) + (spec.weight || 1);
    }
    if (Array.isArray(hit.ageBands) && hit.ageBands.length) {
      // Person-identity slots (build/hair/demeanor/makeup) outweigh fabric surface tags.
      const isIdentitySlot = spec.key === "build" || spec.key === "hair" || spec.key === "demeanor" || spec.key === "makeup";
      const w = hit.ageBands.length === 1 ? (isIdentitySlot ? 5 : 1) : isIdentitySlot ? 2 : 0.5;
      for (const band of hit.ageBands) {
        ageVotes[band] = (ageVotes[band] || 0) + w;
      }
    }
  }

  let gender = "";
  if (genderVotes.女 > 0 && genderVotes.男 === 0) gender = "女";
  else if (genderVotes.男 > 0 && genderVotes.女 === 0) gender = "男";
  else if (genderVotes.女 > genderVotes.男) gender = "女";
  else if (genderVotes.男 > genderVotes.女) gender = "男";

  let theme = "";
  let bestThemeScore = 0;
  for (const [k, score] of Object.entries(themeVotes)) {
    if (score > bestThemeScore) {
      bestThemeScore = score;
      theme = k;
    }
  }

  let ageBand = "";
  const buildVal = String(slots?.build || "");
  if (/孩童|儿童|Q版|萌娃/u.test(buildVal)) ageBand = "儿童";
  else if (/少年|少女|青少年/u.test(buildVal)) ageBand = "少年";
  else if (/长者|长辈|清癯|老年/u.test(buildVal)) ageBand = "老年";
  else {
    let bestAgeScore = 0;
    for (const band of ["青年", "少年", "儿童", "中年", "老年"]) {
      const score = ageVotes[band] || 0;
      if (score > bestAgeScore) {
        bestAgeScore = score;
        ageBand = band;
      }
    }
    if (!ageBand && buildVal) ageBand = "青年";
  }

  const body = characterPromptBody(String(prompt || ""));
  const identityMatch = body.match(/(?:^|\n)\s*人物身份[：:]([^\n]+)/u);
  if (identityMatch) {
    const idText = identityMatch[1];
    if (/(?:中性气质|跨性别|自由混搭)/u.test(idText)) {
      gender = "自由混搭";
    } else if (/(?:女性|女童|少女)/u.test(idText)) {
      gender = "女";
    } else if (/(?:男性|男童|少年男性)/u.test(idText)) {
      gender = "男";
    }
    if (/(?:儿童|女童|男童)/u.test(idText)) ageBand = "儿童";
    else if (/(?:少年|少女)/u.test(idText)) ageBand = "少年";
    else if (/老年/u.test(idText)) ageBand = "老年";
    else if (/中年/u.test(idText)) ageBand = "中年";
    else if (/青年/u.test(idText)) ageBand = "青年";
    if (/古风仙侠/u.test(idText)) theme = "古风仙侠";
    else if (/现代都市/u.test(idText)) theme = "现代都市";
    else if (/西方奇幻/u.test(idText)) theme = "西方奇幻";
    else if (/赛博科幻/u.test(idText)) theme = "赛博科幻";
    else if (/民国复古/u.test(idText)) theme = "民国复古";
  }
  if (!gender && body) {
    const hasF = /(?:少女|女孩|女弟子|女侠|女性|女子|女主|女修|仙子|长裙|旗袍|汉服裙)/u.test(body);
    const hasM = /(?:少年|男孩|男弟子|少侠|男性|男子|男主|男修|公子|武将|剑眉|喉结)/u.test(body);
    if (hasF && !hasM) gender = "女";
    else if (hasM && !hasF) gender = "男";
  }
  if (!ageBand && body) {
    if (/(?:老年|长者|白发老|银发长辈)/u.test(body)) ageBand = "老年";
    else if (/(?:中年|大叔|长老|统领)/u.test(body)) ageBand = "中年";
    else if (/(?:孩童|儿童|萌娃|女童|男童)/u.test(body)) ageBand = "儿童";
    else if (/(?:少年|少女|高中|初中|见习)/u.test(body)) ageBand = "少年";
    else if (/(?:青年|成年)/u.test(body)) ageBand = "青年";
  }
  if (!theme && body) {
    if (/(?:仙侠|仙门|古风|剑修|宗门|汉服|云纹|玉佩|玄玉)/u.test(body)) theme = "古风仙侠";
    else if (/(?:西方奇幻|西幻|法师|圣殿|骑士|哥特|精灵)/u.test(body)) theme = "西方奇幻";
    else if (/(?:赛博|科幻|机能|星际|外骨骼|碳纤)/u.test(body)) theme = "赛博科幻";
    else if (/(?:民国|旗袍|手推波纹|复古怀表)/u.test(body)) theme = "民国复古";
    else if (/(?:都市|现代|西装|派克|冲锋|针织|牛仔)/u.test(body)) theme = "现代都市";
  }

  return { gender, theme, ageBand };
}

export function buildCandidateHeadline({ slots = {}, prompt = "", title = "", seq = 1 } = {}) {
  const explicit = sanitizeCardTitle(title);
  if (explicit) {
    return explicit;
  }
  const slotSummary = ["hair", "clothing", "accessories"]
    .map((k) => summarizeSlotValue(k, slots?.[k]))
    .filter(Boolean)
    .slice(0, 3);
  if (slotSummary.length) {
    return slotSummary.join(" · ");
  }
  const body = characterPromptBody(String(prompt || "")).trim();
  if (body) {
    const quotedName = body.match(/[「《]([^」》]{2,14})[」》]/u);
    if (quotedName?.[1]) return sanitizeCardTitle(quotedName[1]) || quotedName[1].trim();
    const lines = body
      .split(/\r?\n/u)
      .map((l) => l.trim())
      .filter(
        (l) =>
          l &&
          !/^(?:主题与角色目标|人物身份|美术风格|面部表情与情绪|面部神情与情绪|人物表情与情绪|人物神情与情绪|表情与情绪|神情与情绪|表情情绪|面部表情|面部神情|人物表情|人物神情|美学与质感|意象与配色|展示底调)[：:（(]/u.test(
            l
          )
      );
    const goalLine = body
      .split(/\r?\n/u)
      .map((l) => l.trim())
      .find((l) => /^主题与角色目标[：:]/u.test(l));
    const sourceLine = (goalLine ? goalLine.replace(/^主题与角色目标[：:]\s*/u, "") : lines[0] || "")
      .replace(/^[^：:]{1,10}[：:]\s*/u, "")
      .trim();
    if (sourceLine) {
      const firstClause = sanitizeCardTitle(sourceLine.split(/[。！？!?；;]/u)[0]);
      if (firstClause) {
        return firstClause.length > 26 ? `${firstClause.slice(0, 26)}…` : firstClause;
      }
    }
  }
  return "未命名角色";
}

export function buildCandidateDiffTags(
  slots = {},
  lockedSlots = [],
  baselineSlots = null,
  { aiDrafted = false, sourceTag = "", subjectType = "character" } = {}
) {
  if (sourceTag) {
    return [{ key: "src", locked: false, kind: "source", text: sourceTag }];
  }
  const specs = getSlotSpecsForSubject(subjectType);
  const lockedSet = new Set(Array.isArray(lockedSlots) ? lockedSlots : []);
  const diffTags = [];
  for (const spec of specs) {
    const val = String(slots?.[spec.key] || "").trim();
    if (!val) continue;
    if (lockedSet.has(spec.key)) {
      diffTags.push({
        key: `lock-${spec.key}`,
        locked: true,
        kind: "locked",
        slotKey: spec.key,
        text: `锁·${spec.label}`,
      });
    } else if (baselineSlots) {
      const refVal = String(baselineSlots?.[spec.key] || "").trim();
      if (refVal && refVal !== val) {
        diffTags.push({
          key: `diff-${spec.key}`,
          locked: false,
          kind: "diff",
          slotKey: spec.key,
          text: `变·${spec.label}`,
        });
      }
    }
  }
  if (!diffTags.length) {
    if (aiDrafted) {
      diffTags.push({ key: "ai", locked: false, kind: "ai", text: "AI 起草" });
    } else {
      diffTags.push({ key: "base", locked: false, kind: "base", text: "基准方案" });
    }
  }
  return diffTags.slice(0, 4);
}

export function deriveTaskDisplayTitle(job) {
  const explicit = sanitizeCardTitle(job?.params?.title);
  if (explicit) return explicit;
  if (job?.mode === "image") {
    const prompt = String(job?.params?.prompt || "").trim();
    if (prompt) {
      const explicitCat = String(job?.params?.category || "").trim();
      const layoutKey = String(job?.params?.layoutKey || "").trim();
      const subject = STUDIO_SUBJECT_TYPES.includes(explicitCat)
        ? explicitCat
        : findMonsterLayout(layoutKey)
          ? "monster"
          : findSceneLayout(layoutKey)
            ? "scene"
            : findPropLayout(layoutKey)
              ? "prop"
              : detectPromptSubjectType(prompt, "character");
      if (subject === "monster") {
        const mSlots = extractMonsterSlotsFromPrompt(prompt);
        const derived = buildMonsterCandidateHeadline({ slots: mSlots, prompt, seq: 1 });
        if (derived && derived !== "未命名怪物") return derived;
      } else if (subject === "scene") {
        const sSlots = extractSceneSlotsFromPrompt(prompt);
        const derived = buildSceneCandidateHeadline({ slots: sSlots, prompt });
        if (derived && derived !== "未命名场景") return derived;
      } else if (subject === "prop") {
        const pSlots = extractPropSlotsFromPrompt(prompt);
        const derived = buildPropCandidateHeadline({ slots: pSlots, prompt });
        if (derived && derived !== "未命名道具") return derived;
      } else {
        const slots = extractSlotsFromPrompt(prompt);
        const fromSlots = ["hair", "clothing", "accessories"]
          .map((k) => summarizeSlotValue(k, slots[k]))
          .filter(Boolean)
          .slice(0, 3);
        if (fromSlots.length) return fromSlots.join(" · ");
        const derived = buildCandidateHeadline({ slots, prompt, seq: 1 });
        if (derived && derived !== "未命名角色") return derived;
      }
    }
  }
  return "";
}

export function extractTaskCardMeta(job) {
  const prompt = String(job?.params?.prompt || job?.params?.goal || "").trim();
  const explicitCat = String(job?.params?.category || "").trim();
  const layout =
    (prompt ? detectAnyLayout(prompt, explicitCat) : null) ||
    (job?.params?.layoutKey ? findAnyLayout(job.params.layoutKey) : null) ||
    null;

  let category = explicitCat;
  if (!category && job?.mode === "image") {
    if (findMonsterLayout(layout?.id)) category = "monster";
    else if (findSceneLayout(layout?.id)) category = "scene";
    else if (findPropLayout(layout?.id)) category = "prop";
    else category = detectPromptSubjectType(prompt, "character");
  }

  const isMonster = category === "monster";
  const isScene = category === "scene";
  const isProp = category === "prop";
  const subj = isMonster ? "monster" : isScene ? "scene" : isProp ? "prop" : "character";
  const body = stripAnyLayout(prompt, subj).trim();
  const slots = prompt ? extractSlotsForSubject(prompt, subj) : {};
  const charTraits = subj === "character" && prompt ? inferTraitsFromSlots(slots, prompt) : { gender: "", theme: "", ageBand: "" };
  const monsterTraits = isMonster && prompt ? inferMonsterTraitsFromSlots(slots, prompt) : { theme: "", bodyType: "", sizeTier: "", style: "" };
  const sceneTraits = isScene && prompt ? inferSceneTraitsFromSlots(slots, prompt) : { theme: "", sceneType: "", sceneTime: "", style: "" };
  const propTraits = isProp && prompt ? inferPropTraitsFromSlots(slots, prompt) : { theme: "", propType: "", propMaterial: "", style: "" };

  const inferredStyle = isMonster ? monsterTraits.style : isScene ? sceneTraits.style : isProp ? propTraits.style : "";
  let style = String(job?.params?.style || inferredStyle || "").trim();
  if (!style && prompt) {
    if (/(?:真人写实|真人演员|写实摄影|人像摄影|棚拍定妆|实拍|VFX\s*实拍)/iu.test(prompt)) style = "真人写实";
    else if (/(?:3D\s*卡通|三维卡通|皮克斯|Q版人偶|盲盒手办)/iu.test(prompt)) style = "3D 卡通";
    else if (/(?:半写实国漫|半写实三维国漫|国漫|国风游戏角色|3D\s*国漫|半写实\s*3D)/iu.test(prompt)) style = "半写实国漫";
  }

  let ageText = "";
  if (subj === "character") {
    const ageRange = body.match(/(\d{1,3})\s*(?:至|到|~|～|-|–|—)\s*(\d{1,3})\s*岁/u);
    const ageSingle = !ageRange && body.match(/(\d{1,3})\s*岁/u);
    if (ageRange) ageText = `${ageRange[1]}–${ageRange[2]}岁`;
    else if (ageSingle) ageText = `${ageSingle[1]}岁`;
  }

  const snippet = (body || prompt).replace(/\s+/gu, " ").trim();
  const resolvedTheme =
    (isMonster ? monsterTraits.theme : isScene ? sceneTraits.theme : isProp ? propTraits.theme : charTraits.theme) || "";

  return {
    category,
    title: deriveTaskDisplayTitle(job),
    theme: resolvedTheme,
    gender: subj === "character" ? charTraits.gender || "" : "",
    ageBand: subj === "character" ? charTraits.ageBand || "" : "",
    ageText,
    bodyType: isMonster ? monsterTraits.bodyType || "" : "",
    sizeTier: isMonster ? monsterTraits.sizeTier || "" : "",
    sceneType: isScene ? sceneTraits.sceneType || "" : "",
    sceneTime: isScene ? sceneTraits.sceneTime || "" : "",
    propType: isProp ? propTraits.propType || "" : "",
    propMaterial: isProp ? propTraits.propMaterial || "" : "",
    style,
    layoutId: layout?.id || "",
    layoutOrder: layout?.order || "",
    layoutLabel: layout?.label || "",
    aspectRatio: String(job?.params?.aspectRatio || "").trim(),
    resolution: String(job?.params?.resolution || job?.output?.meta?.resolution || "").trim().toUpperCase(),
    snippet,
  };
}

let candidateSeq = 0;

function normalizeSlotMap(rawSlots, prompt, subjectType = "character") {
  const specs = getSlotSpecsForSubject(subjectType);
  const out = {};
  if (rawSlots && typeof rawSlots === "object") {
    for (const spec of specs) {
      const item = rawSlots[spec.key];
      const val = String(typeof item === "string" ? item : item?.value || "").trim();
      if (val) out[spec.key] = val;
    }
  }
  if (Object.keys(out).length === 0) {
    return extractSlotsForSubject(prompt, subjectType);
  }
  return out;
}

export function refreshCandidateMetadata(cand, { baselineSlots = null, preserveCustomTitle = false } = {}) {
  if (!cand) return cand;
  const subjectType = normalizeStudioSubject(cand.subjectType);
  cand.subjectType = subjectType;
  const parsed = extractSlotsForSubject(cand.prompt, subjectType);
  if (Object.keys(parsed).length > 0) {
    cand.slots = { ...(cand.slots || {}), ...parsed };
  }
  const detectedLayout = detectAnyLayout(cand.prompt, subjectType);
  if (detectedLayout) {
    cand.layoutId = detectedLayout.id;
  }
  const slots = cand.slots || {};
  if (subjectType === "monster") {
    cand.tags = ["species", "head", "surface"]
      .map((k) => summarizeMonsterSlotValue(k, slots[k]))
      .filter(Boolean)
      .slice(0, 3);
    cand.scaleShort = summarizeMonsterSlotValue("scale", slots.scale);
    cand.surfaceShort = summarizeMonsterSlotValue("surface", slots.surface);
    const inferred = inferMonsterTraitsFromSlots(slots, cand.prompt);
    cand.themeDisplay = cand.themeTag || inferred.theme || "";
    cand.bodyTypeDisplay = cand.bodyTypeTag || inferred.bodyType || "";
    cand.sizeTierDisplay = cand.sizeTierTag || inferred.sizeTier || "";
    cand.styleDisplay = cand.styleTag || inferred.style || "";
    if (!preserveCustomTitle || !cand.customTitle) {
      cand.headline = buildMonsterCandidateHeadline({
        slots,
        prompt: cand.prompt,
        title: preserveCustomTitle ? cand.customTitle : "",
        seq: cand.seq,
      });
    }
  } else if (subjectType === "scene") {
    cand.tags = ["architecture", "lighting", "materials"]
      .map((k) => summarizeSceneSlotValue(k, slots[k]))
      .filter(Boolean)
      .slice(0, 3);
    cand.surfaceShort = summarizeSceneSlotValue("materials", slots.materials);
    const inferred = inferSceneTraitsFromSlots(slots, cand.prompt);
    cand.themeDisplay = cand.themeTag || inferred.theme || "";
    cand.sceneTypeDisplay = cand.sceneTypeTag || inferred.sceneType || "";
    cand.sceneTimeDisplay = cand.sceneTimeTag || inferred.sceneTime || "";
    cand.bodyTypeDisplay = cand.sceneTypeDisplay;
    cand.sizeTierDisplay = cand.sceneTimeDisplay;
    cand.styleDisplay = detectPromptStyle(cand.prompt, cand.styleTag || inferred.style || "");
    if (!preserveCustomTitle || !cand.customTitle) {
      cand.headline = buildSceneCandidateHeadline({
        slots,
        prompt: cand.prompt,
        title: preserveCustomTitle ? cand.customTitle : "",
      });
    }
  } else if (subjectType === "prop") {
    cand.tags = ["form", "material", "craft"]
      .map((k) => summarizePropSlotValue(k, slots[k]))
      .filter(Boolean)
      .slice(0, 3);
    cand.surfaceShort = summarizePropSlotValue("material", slots.material);
    const inferred = inferPropTraitsFromSlots(slots, cand.prompt);
    cand.themeDisplay = cand.themeTag || inferred.theme || "";
    cand.propTypeDisplay = cand.propTypeTag || inferred.propType || "";
    cand.propMaterialDisplay = cand.propMaterialTag || inferred.propMaterial || "";
    cand.bodyTypeDisplay = cand.propTypeDisplay;
    cand.sizeTierDisplay = cand.propMaterialDisplay;
    cand.styleDisplay = detectPromptStyle(cand.prompt, cand.styleTag || inferred.style || "");
    if (!preserveCustomTitle || !cand.customTitle) {
      cand.headline = buildPropCandidateHeadline({
        slots,
        prompt: cand.prompt,
        title: preserveCustomTitle ? cand.customTitle : "",
      });
    }
  } else {
    cand.tags = ["hair", "clothing", "accessories"]
      .map((k) => summarizeSlotValue(k, slots[k]))
      .filter(Boolean)
      .slice(0, 3);
    cand.buildShort = summarizeBuildShort(slots.build, cand.prompt);
    cand.surfaceShort = summarizeSlotValue("surface", slots.surface, { preferShort: true });
    const inferred = inferTraitsFromSlots(slots, cand.prompt);
    cand.genderDisplay = cand.genderTag || inferred.gender || "";
    cand.ageDisplay = cand.ageBandTag || inferred.ageBand || "";
    cand.themeDisplay = cand.themeTag || inferred.theme || "";
    cand.styleDisplay = detectPromptStyle(cand.prompt, cand.styleTag || "");
    if (!preserveCustomTitle || !cand.customTitle) {
      cand.headline = buildCandidateHeadline({
        slots,
        prompt: cand.prompt,
        title: preserveCustomTitle ? cand.customTitle : "",
        seq: cand.seq,
      });
    }
  }
  if (cand.initialPrompt !== undefined) {
    cand.edited = cand.prompt !== cand.initialPrompt;
  }
  if (baselineSlots !== undefined) {
    cand.diffTags = buildCandidateDiffTags(slots, cand.lockedSlots, baselineSlots, {
      aiDrafted: cand.aiDrafted,
      sourceTag: cand.sourceTag,
      subjectType,
    });
  }
  return cand;
}

export function createCandidateFromPrompt({
  prompt,
  subjectType = "character",
  layoutId = "",
  tags = [],
  genderTag = "",
  themeTag = "",
  ageBandTag = "",
  bodyTypeTag = "",
  sizeTierTag = "",
  sceneTypeTag = "",
  sceneTimeTag = "",
  propTypeTag = "",
  propMaterialTag = "",
  styleTag = "",
  slots = null,
  lockedSlots = [],
  selected = false,
  aiDrafted = false,
  matchedRecipeLabel = "",
  title = "",
  baselineSlots = null,
  sourceTag = "",
}) {
  candidateSeq += 1;
  const resolvedSubject = normalizeStudioSubject(subjectType);
  const isMonster = resolvedSubject === "monster";
  const isScene = resolvedSubject === "scene";
  const isProp = resolvedSubject === "prop";
  const cleanPrompt = String(prompt || "").trim();
  const detected = detectAnyLayout(cleanPrompt, resolvedSubject);
  const resolvedLayoutId = detected?.id || layoutId || getDefaultLayoutId(resolvedSubject);
  const normalizedSlots = normalizeSlotMap(slots, cleanPrompt, resolvedSubject);
  const specs = getSlotSpecsForSubject(resolvedSubject);
  const validKeys = new Set(specs.map((s) => s.key));
  const cleanLocked = Array.isArray(lockedSlots) ? [...new Set(lockedSlots.filter((k) => validKeys.has(k)))] : [];
  const customTitle = sanitizeCardTitle(title);

  if (isScene) {
    const derivedTags =
      tags && tags.length
        ? tags.filter(Boolean).slice(0, 4)
        : ["architecture", "lighting", "materials"]
            .map((k) => summarizeSceneSlotValue(k, normalizedSlots[k]))
            .filter(Boolean)
            .slice(0, 3);
    const inferred = inferSceneTraitsFromSlots(normalizedSlots, cleanPrompt);
    const stTag = String(sceneTypeTag || bodyTypeTag || "");
    const tmTag = String(sceneTimeTag || sizeTierTag || "");
    const headline = buildSceneCandidateHeadline({ slots: normalizedSlots, prompt: cleanPrompt, title: customTitle });
    const diffTags = buildCandidateDiffTags(normalizedSlots, cleanLocked, baselineSlots, {
      aiDrafted: Boolean(aiDrafted),
      sourceTag: String(sourceTag || ""),
      subjectType: "scene",
    });
    return {
      id: `cand-${Date.now()}-${candidateSeq}`,
      seq: candidateSeq,
      subjectType: "scene",
      numberLabel: `#${candidateSeq}`,
      headline,
      customTitle,
      prompt: cleanPrompt,
      initialPrompt: cleanPrompt,
      edited: false,
      aiPolished: false,
      layoutId: resolvedLayoutId,
      tags: derivedTags,
      buildShort: "",
      scaleShort: "",
      surfaceShort: summarizeSceneSlotValue("materials", normalizedSlots.materials),
      genderTag: "",
      genderDisplay: "",
      ageBandTag: "",
      ageDisplay: "",
      themeTag: String(themeTag || ""),
      themeDisplay: String(themeTag || "") || inferred.theme || "",
      sceneTypeTag: stTag,
      sceneTypeDisplay: stTag || inferred.sceneType || "",
      sceneTimeTag: tmTag,
      sceneTimeDisplay: tmTag || inferred.sceneTime || "",
      bodyTypeTag: stTag,
      bodyTypeDisplay: stTag || inferred.sceneType || "",
      sizeTierTag: tmTag,
      sizeTierDisplay: tmTag || inferred.sceneTime || "",
      styleTag: String(styleTag || ""),
      styleDisplay: detectPromptStyle(cleanPrompt, String(styleTag || "") || inferred.style || ""),
      sourceTag: String(sourceTag || ""),
      diffTags,
      slots: normalizedSlots,
      lockedSlots: cleanLocked,
      selected: Boolean(selected),
      aiDrafted: Boolean(aiDrafted),
      matchedRecipeLabel: String(matchedRecipeLabel || "").trim(),
    };
  }

  if (isProp) {
    const derivedTags =
      tags && tags.length
        ? tags.filter(Boolean).slice(0, 4)
        : ["form", "material", "craft"]
            .map((k) => summarizePropSlotValue(k, normalizedSlots[k]))
            .filter(Boolean)
            .slice(0, 3);
    const inferred = inferPropTraitsFromSlots(normalizedSlots, cleanPrompt);
    const ptTag = String(propTypeTag || bodyTypeTag || "");
    const pmTag = String(propMaterialTag || sizeTierTag || "");
    const headline = buildPropCandidateHeadline({ slots: normalizedSlots, prompt: cleanPrompt, title: customTitle });
    const diffTags = buildCandidateDiffTags(normalizedSlots, cleanLocked, baselineSlots, {
      aiDrafted: Boolean(aiDrafted),
      sourceTag: String(sourceTag || ""),
      subjectType: "prop",
    });
    return {
      id: `cand-${Date.now()}-${candidateSeq}`,
      seq: candidateSeq,
      subjectType: "prop",
      numberLabel: `#${candidateSeq}`,
      headline,
      customTitle,
      prompt: cleanPrompt,
      initialPrompt: cleanPrompt,
      edited: false,
      aiPolished: false,
      layoutId: resolvedLayoutId,
      tags: derivedTags,
      buildShort: "",
      scaleShort: "",
      surfaceShort: summarizePropSlotValue("material", normalizedSlots.material),
      genderTag: "",
      genderDisplay: "",
      ageBandTag: "",
      ageDisplay: "",
      themeTag: String(themeTag || ""),
      themeDisplay: String(themeTag || "") || inferred.theme || "",
      propTypeTag: ptTag,
      propTypeDisplay: ptTag || inferred.propType || "",
      propMaterialTag: pmTag,
      propMaterialDisplay: pmTag || inferred.propMaterial || "",
      bodyTypeTag: ptTag,
      bodyTypeDisplay: ptTag || inferred.propType || "",
      sizeTierTag: pmTag,
      sizeTierDisplay: pmTag || inferred.propMaterial || "",
      styleTag: String(styleTag || ""),
      styleDisplay: detectPromptStyle(cleanPrompt, String(styleTag || "") || inferred.style || ""),
      sourceTag: String(sourceTag || ""),
      diffTags,
      slots: normalizedSlots,
      lockedSlots: cleanLocked,
      selected: Boolean(selected),
      aiDrafted: Boolean(aiDrafted),
      matchedRecipeLabel: String(matchedRecipeLabel || "").trim(),
    };
  }

  if (isMonster) {
    const derivedTags =
      tags && tags.length
        ? tags.filter(Boolean).slice(0, 4)
        : ["species", "head", "surface"]
            .map((k) => summarizeMonsterSlotValue(k, normalizedSlots[k]))
            .filter(Boolean)
            .slice(0, 3);
    const inferred = inferMonsterTraitsFromSlots(normalizedSlots, cleanPrompt);
    const scaleShort = summarizeMonsterSlotValue("scale", normalizedSlots.scale);
    const surfaceShort = summarizeMonsterSlotValue("surface", normalizedSlots.surface);
    const headline = buildMonsterCandidateHeadline({
      slots: normalizedSlots,
      prompt: cleanPrompt,
      title: customTitle,
      seq: candidateSeq,
    });
    const diffTags = buildCandidateDiffTags(normalizedSlots, cleanLocked, baselineSlots, {
      aiDrafted: Boolean(aiDrafted),
      sourceTag: String(sourceTag || ""),
      subjectType: "monster",
    });
    return {
      id: `cand-${Date.now()}-${candidateSeq}`,
      seq: candidateSeq,
      subjectType: "monster",
      numberLabel: `#${candidateSeq}`,
      headline,
      customTitle,
      prompt: cleanPrompt,
      initialPrompt: cleanPrompt,
      edited: false,
      aiPolished: false,
      layoutId: resolvedLayoutId,
      tags: derivedTags,
      buildShort: "",
      scaleShort,
      surfaceShort,
      genderTag: "",
      genderDisplay: "",
      ageBandTag: "",
      ageDisplay: "",
      themeTag: String(themeTag || ""),
      themeDisplay: String(themeTag || "") || inferred.theme || "",
      bodyTypeTag: String(bodyTypeTag || ""),
      bodyTypeDisplay: String(bodyTypeTag || "") || inferred.bodyType || "",
      sizeTierTag: String(sizeTierTag || ""),
      sizeTierDisplay: String(sizeTierTag || "") || inferred.sizeTier || "",
      styleTag: String(styleTag || ""),
      styleDisplay: String(styleTag || "") || inferred.style || "",
      sourceTag: String(sourceTag || ""),
      diffTags,
      slots: normalizedSlots,
      lockedSlots: cleanLocked,
      selected: Boolean(selected),
      aiDrafted: Boolean(aiDrafted),
      matchedRecipeLabel: String(matchedRecipeLabel || "").trim(),
    };
  }

  const derivedTags =
    tags && tags.length
      ? tags.filter(Boolean).slice(0, 4)
      : ["hair", "clothing", "accessories"]
          .map((k) => summarizeSlotValue(k, normalizedSlots[k]))
          .filter(Boolean)
          .slice(0, 3);
  const inferred = inferTraitsFromSlots(normalizedSlots, cleanPrompt);
  const buildShort = summarizeBuildShort(normalizedSlots.build, cleanPrompt);
  const surfaceShort = summarizeSlotValue("surface", normalizedSlots.surface, { preferShort: true });
  const headline = buildCandidateHeadline({
    slots: normalizedSlots,
    prompt: cleanPrompt,
    title: customTitle,
    seq: candidateSeq,
  });
  const diffTags = buildCandidateDiffTags(normalizedSlots, cleanLocked, baselineSlots, {
    aiDrafted: Boolean(aiDrafted),
    sourceTag: String(sourceTag || ""),
    subjectType: "character",
  });
  const detectedEm = detectCharacterEmotion(cleanPrompt);
  return {
    id: `cand-${Date.now()}-${candidateSeq}`,
    seq: candidateSeq,
    subjectType: "character",
    numberLabel: `#${candidateSeq}`,
    headline,
    customTitle,
    prompt: cleanPrompt,
    initialPrompt: cleanPrompt,
    edited: false,
    aiPolished: false,
    layoutId: resolvedLayoutId,
    emotionId: detectedEm?.id || "",
    emotionLabel: detectedEm?.labelZh || "",
    tags: derivedTags,
    buildShort,
    scaleShort: "",
    surfaceShort,
    genderTag: String(genderTag || ""),
    genderDisplay: String(genderTag || "") || inferred.gender || "",
    themeTag: String(themeTag || ""),
    themeDisplay: String(themeTag || "") || inferred.theme || "",
    ageBandTag: String(ageBandTag || ""),
    ageDisplay: String(ageBandTag || "") || inferred.ageBand || "",
    bodyTypeTag: "",
    bodyTypeDisplay: "",
    sizeTierTag: "",
    sizeTierDisplay: "",
    styleTag: String(styleTag || ""),
    styleDisplay: detectPromptStyle(cleanPrompt, String(styleTag || "")),
    sourceTag: String(sourceTag || ""),
    diffTags,
    slots: normalizedSlots,
    lockedSlots: cleanLocked,
    selected: Boolean(selected),
    aiDrafted: Boolean(aiDrafted),
    matchedRecipeLabel: String(matchedRecipeLabel || "").trim(),
  };
}

export function normalizeCollectionPlanItem(raw = {}, idx = 0, subjectType = "character") {
  const subj = normalizeStudioSubject(subjectType);
  const title = sanitizeCardTitle(raw?.title || raw?.name || "") || `企划方案 ${String(idx + 1).padStart(2, "0")}`;
  const rawGender = String(raw?.gender || "").trim();
  const gender = subj === "character" ? (rawGender === "男" || rawGender === "女" ? rawGender : "") : "";
  const track = String(raw?.track || raw?.subTheme || "").trim().slice(0, 24);
  const paletteName = String(raw?.paletteName || raw?.palette || "").trim().slice(0, 48);
  const rawSwatches = Array.isArray(raw?.paletteSwatches) ? raw.paletteSwatches : [];
  const swatches = [];
  for (const s of rawSwatches) {
    const m = String(s || "").trim().toUpperCase().match(/^#([0-9A-F]{6})$/);
    if (m && !swatches.includes(`#${m[1]}`)) swatches.push(`#${m[1]}`);
    if (swatches.length >= 3) break;
  }
  const anchor = String(raw?.anchor || raw?.detail || raw?.motif || "").trim().slice(0, 120);
  const id = String(raw?.id || "").trim() || `plan_row_${Date.now().toString(36)}_${idx}_${Math.random().toString(36).slice(2, 6)}`;
  return {
    id,
    title: title.slice(0, 24),
    gender,
    track,
    paletteName,
    paletteSwatches: swatches.length ? swatches : ["#D9DCE6", "#8F9BB3", "#3A4154"],
    anchor,
  };
}

export function buildCollectionAvoidList(candidates = [], extraTitles = []) {
  const seen = new Set();
  const out = [];
  const pushClean = (raw) => {
    const clean = sanitizeCardTitle(String(raw || "").trim()).slice(0, 32);
    if (!clean || clean.length < 2) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(clean);
  };
  for (const t of Array.isArray(extraTitles) ? extraTitles : []) pushClean(t);
  for (const c of Array.isArray(candidates) ? candidates : []) {
    if (typeof c === "string") {
      pushClean(c);
    } else if (c && typeof c === "object") {
      pushClean(c.title || c.headline || "");
    }
  }
  return out.slice(0, 40);
}

export function buildAiDraftBlueprint({
  subjectType = "character",
  layoutId = "",
  slotState = {},
  theme = "",
  gender = "",
  ageBand = "",
  bodyType = "",
  sizeTier = "",
  sceneType = "",
  sceneTime = "",
  propType = "",
  propMaterial = "",
  style = "",
  backdropId = "",
  flavorIds = [],
  customFlavors = [],
  motifId = "",
  paletteId = "",
  emotionId = "",
  customPalettePrompt = "",
  customBackdropPrompt = "",
  selectedRecipes = [],
  autoCandidateRecipes = [],
  goal = "",
  count = 1,
  avoidItems = [],
  plannedSlots = [],
} = {}) {
  const subj = normalizeStudioSubject(subjectType);
  const isMonster = subj === "monster";
  const isScene = subj === "scene";
  const isProp = subj === "prop";
  const cleanPlannedSlots = (Array.isArray(plannedSlots) ? plannedSlots : [])
    .filter((it) => it && (String(it.title || "").trim() || String(it.anchor || "").trim()))
    .slice(0, 10)
    .map((it, idx) => normalizeCollectionPlanItem(it, idx, subj));
  const hasPlannedSlots = cleanPlannedSlots.length > 0;
  const batchCount = hasPlannedSlots ? cleanPlannedSlots.length : Math.max(1, Math.min(10, Number(count) || 1));
  const effectiveGender = hasPlannedSlots && cleanPlannedSlots.some((s) => s.gender) ? "" : gender;
  const lines = [];
  if (isMonster) {
    lines.push("主体类型：怪物 / 异兽设定");
  } else if (isScene) {
    lines.push("主体类型：无人环境场景概念设定（严禁出现任何人物或路人）");
  } else if (isProp) {
    lines.push("主体类型：独立道具 / 武器 / 器物概念设定（严禁出现人物或手持画面）");
  }
  const resolvedLayoutId = layoutId || getDefaultLayoutId(subj);
  const layout = findAnyLayout(resolvedLayoutId);
  const isFlexibleBackdropLayout = isMonster
    ? resolvedLayoutId === "monster-hero-keyart"
    : isScene
      ? true
      : isProp
        ? resolvedLayoutId === "prop-hero-closeup"
        : resolvedLayoutId === "character-breakdown" ||
          resolvedLayoutId === "character-collector-bible" ||
          resolvedLayoutId === "character-hero-poster";
  if (layout) {
    const focusDetail = isScene
      ? "只专注描写主体建筑结构、地形植被、天时光影、机位纵深、建筑材质陈设与色盘氛围"
      : isProp
        ? "只专注描写器物轮廓比例、开合或出鞘结构、核心材质、雕纹工艺、氧化做旧与配色光效"
        : "只专注描写主体身份、五官骨相、发型、服饰/体表结构、配饰武器、配色与材质光影";
    lines.push(
      `版面隔离要求：画幅比例（如 16:9 / 2:3）、多视图排布、分栏与底色已由系统版式模板自动拼接在开头。正文严禁写任何版式编号、画幅比例、画册分栏、分隔线、中英双语注释、主视图/三视图/底部细节格等构图排版语句，${focusDetail}。`
    );
  }
  const filters = [];
  if (theme) filters.push(`题材：${theme}`);
  if (isMonster) {
    if (bodyType) filters.push(`体态纲目：${bodyType}`);
    if (sizeTier) filters.push(`体型定位：${sizeTier}`);
    if (style) filters.push(`画风：${style}`);
  } else if (isScene) {
    if (sceneType) filters.push(`场景类型：${sceneType}`);
    if (sceneTime) filters.push(`天时氛围：${sceneTime}`);
    if (style) filters.push(`画风：${style}`);
  } else if (isProp) {
    if (propType) filters.push(`道具品类：${propType}`);
    if (propMaterial) filters.push(`核心材质：${propMaterial}`);
    if (style) filters.push(`画风：${style}`);
  } else {
    if (effectiveGender) {
      filters.push(
        `性别：${effectiveGender === "mix" ? "自由混搭（中性气质角色，允许跨性别发型与服饰混搭）" : effectiveGender}`
      );
    }
    if (ageBand) filters.push(`年龄段：${ageBand}`);
    if (style) filters.push(`画风：${style}`);
  }
  if (filters.length) lines.push(`筛选条件：${filters.join(" / ")}`);
  const explicitIdentityLine = isMonster
    ? buildMonsterIdentityLine({ theme, bodyType, sizeTier }, null)
    : isScene
      ? buildSceneIdentityLine({ theme, sceneType, sceneTime }, null)
      : isProp
        ? buildPropIdentityLine({ theme, propType, propMaterial }, null)
        : buildCharacterIdentityLine({ theme, gender: effectiveGender, ageBand }, null);
  if (explicitIdentityLine) {
    lines.push(explicitIdentityLine);
  }
  const normStyle = normalizeCanonicalStyle(style);
  const styleWordsMap = getStyleWordsForSubject(subj);
  if (normStyle && styleWordsMap[normStyle]) {
    lines.push(`目标画风基线（${normStyle}）：${styleWordsMap[normStyle]}`);
    if (normStyle === "真人写实") {
      lines.push(
        "写实材质铁律：全篇必须严格遵循真人/影视实拍摄影光学规律，描写自然毛孔肤质、真实发丝与真实物理材质肌理，严禁出现 BJD、冷白瓷肌、磨皮、次表面散射（SSS）、PBR、3D 渲染、国漫、漫剧、人偶等非写实术语。"
      );
    }
  }

  if (isMonster || isScene || isProp) {
    if (isFlexibleBackdropLayout) {
      const backdrop = findBackdrop(backdropId);
      if (String(customBackdropPrompt || "").trim()) {
        lines.push(`展示底调与氛围：${String(customBackdropPrompt).trim()}`);
      } else if (backdrop?.promptText) {
        lines.push(`展示底调与氛围（${backdrop.labelZh}）：${backdrop.promptText}`);
      }
    }
    const safeCustom = normStyle ? sanitizeCustomFlavorsForStyle(customFlavors, normStyle) : customFlavors;
    const craftTexts = collectFlavorTexts([], safeCustom);
    if (craftTexts.length) {
      const craftLabel = isScene
        ? "场景美学与材质光影（必须深度融入每一组场景的建筑、植被、大气与光影刻画）"
        : isProp
          ? "道具美学与材质工艺（必须深度融入每一组道具的造型、雕纹、材料反光与微做旧刻画）"
          : "怪物美学与材质工艺（必须深度融入每一组怪物的骨架、表皮、鳞甲、毛发与光效刻画）";
      lines.push(`${craftLabel}：${craftTexts.join("，")}。`);
    }
    if (String(customPalettePrompt || "").trim()) {
      lines.push(String(customPalettePrompt).trim());
    }
  } else {
    if (isFlexibleBackdropLayout) {
      const backdrop = findBackdrop(backdropId);
      if (String(customBackdropPrompt || "").trim()) {
        lines.push(`展示底调与氛围：${String(customBackdropPrompt).trim()}`);
      } else if (backdrop?.promptText) {
        lines.push(`展示底调与氛围（${backdrop.labelZh}）：${backdrop.promptText}`);
      }
    }
    const safeFlavorIds = normStyle ? filterFlavorIdsForStyle(flavorIds, normStyle) : flavorIds;
    const safeCustom = normStyle ? sanitizeCustomFlavorsForStyle(customFlavors, normStyle) : customFlavors;
    const rawFlavorTexts = collectFlavorTexts(safeFlavorIds, safeCustom);
    const flavorTexts = emotionId
      ? rawFlavorTexts.map((t) => stripConflictingInlineExpression(t)).filter(Boolean)
      : rawFlavorTexts;
    if (flavorTexts.length) {
      lines.push(`美学与质感形容词（必须深度融入每一组方案的五官、衣料、工艺与光影刻画）：${flavorTexts.join("，")}。`);
    }
    if (!hasPlannedSlots && motifId === "rotate" && batchCount > 1) {
      lines.push(
        `核心意象母题（批量自动轮换）：请为全部 ${batchCount} 组方案分别分配截然不同的核心视觉母题（如山水红梅、霜雪冰莲、鎏金玄凤、青竹烟雨、孤月寒鹤、古寺银杏、白茶青瓷、星轨琉璃等），并让该意象贯通发饰、绣纹、眼角花钿/暗纹与随身器物！`
      );
    } else if (!hasPlannedSlots && motifId && motifId !== "rotate") {
      const m = findMotif(motifId);
      if (m?.promptText) lines.push(m.promptText);
      if (m?.propHint) lines.push(`意象呼应器物参考：${m.propHint}`);
    }
    if (!hasPlannedSlots && paletteId === "rotate" && batchCount > 1) {
      lines.push(
        `主辅色盘（批量自动轮换）：请为全部 ${batchCount} 组方案分别搭配不同但同样克制高级的 60/25/10/5 四色方案，杜绝单调同色。`
      );
    } else if (!hasPlannedSlots && paletteId && paletteId !== "rotate") {
      const p = findPalette(paletteId);
      if (p?.promptText) lines.push(p.promptText);
    } else if (!hasPlannedSlots && String(customPalettePrompt || "").trim()) {
      lines.push(String(customPalettePrompt).trim());
    }
    const emotionScope = resolveEmotionLayoutScope(layoutId || DEFAULT_CHARACTER_LAYOUT_ID);
    if (emotionId === NO_EXPRESSION_PRESET.id) {
      lines.push(
        `表情隔离要求（目标：${NO_EXPRESSION_PRESET.order} ${NO_EXPRESSION_PRESET.labelZh} / 中性基准）：系统将在出稿后自动插入独立「无表情」控制行。正文严禁描写任何微笑、眨眼、大笑、落泪、含泪、皱眉、冷笑或厌世表情动作，只客观描写五官骨相、瞳色与妆容质感。`
      );
    } else if (emotionId === "rotate" && batchCount > 1) {
      lines.push(
        `表情隔离要求（批量自动轮换）：系统将在出稿后自动为全部 ${batchCount} 组方案分别插入独立的不同微表情与情绪控制行（${emotionScope.blueprintHint}）。正文严禁自行编造或揉入任何具体表情动作（如眨眼、微笑、大笑、落泪、含泪、皱眉、冷笑、厌世脸等），只客观描写五官骨相、瞳色与妆容，确保后续可无损切换。`
      );
    } else if (emotionId) {
      const em = resolveEmotionForCard({ emotionId, index: 0 });
      if (em) {
        lines.push(
          `表情隔离要求（目标：${em.order} ${em.labelZh}）：系统将在出稿后自动在开头插入独立表情控制行（${emotionScope.blueprintHint}）。正文严禁把「${em.labelZh}」或任何眨眼、微笑、落泪、含泪、皱眉、冷笑、厌世脸等表情动作揉进段落，只客观描写五官骨相、眼神质感与妆容。`
        );
      }
    } else {
      lines.push(
        `表情隔离要求：正文专注描写五官骨相、眉眼结构与妆容质感，不要自行添加夸张表情动作（如眨眼、大笑、落泪、含泪、咬牙、震惊张嘴等），也不要把配方中的「厌世脸」演变为具体表情。`
      );
    }
  }

  const cleanSelectedRecipes = (Array.isArray(selectedRecipes) ? selectedRecipes : [])
    .filter((r) => r && (r.labelZh || r.contrastFormula))
    .slice(0, MAX_COMBO_RECIPES);
  const crossStyleSelected = normStyle
    ? cleanSelectedRecipes.filter((r) => {
        const rs = normalizeCanonicalStyle(r.style);
        return Boolean(rs && rs !== normStyle);
      })
    : [];
  if (crossStyleSelected.length > 0) {
    const names = crossStyleSelected.map((r) => `「${r.labelZh || ""}（原${normalizeCanonicalStyle(r.style)}）」`).join("、");
    lines.push(
      `跨画风强制转译指令（最高优先级）：用户已锁定目标画风「${normStyle}」，并借用原属其他画风的大师配方 ${names}。请完整吸收所选配方的材质工艺碰撞、服饰/器物结构、60/25/10/5 色盘纪律与打光氛围，但必须把原配方中的所有原媒介渲染术语全部转译为「${normStyle}」的真实对应表达！${
        normStyle === "真人写实"
          ? "（特别强调：将所有 BJD/人偶/冷白瓷肌/柔焦磨皮/次表面散射SSS/PBR/3D国漫/漫剧/玻璃瞳/九头身 等词彻底改写为真实演员自然骨相、真实毛孔肤质与血色、单根真实发丝、真实布料/金属/玉石物理光学反射与 85mm/35mm 电影实拍摄影质感！）"
          : ""
      }`
    );
  }
  if (cleanSelectedRecipes.length >= 2) {
    const primaryRec = cleanSelectedRecipes[0];
    const secondaryRecs = cleanSelectedRecipes.slice(1);
    const comboLines = [
      `多套大师配方组合（共 ${cleanSelectedRecipes.length} 套，${normStyle ? `统一收敛到目标画风「${normStyle}」` : "以主配方定画风与底调"}，有机融合各配方工艺与材质，重新收敛为一套不冲突的 60/25/10/5 色盘与光影）：`,
      `- 【主配方】${primaryRec.labelZh || ""}${primaryRec.contrastFormula ? `：${primaryRec.contrastFormula}` : ""}`,
    ];
    secondaryRecs.forEach((sec, idx) => {
      const rawSecCraft = (Array.isArray(sec.customFlavors) ? sec.customFlavors : []).slice(0, 4);
      const secCraft = (!isMonster && !isScene && !isProp && emotionId
        ? rawSecCraft.map((t) => stripConflictingInlineExpression(t)).filter(Boolean)
        : rawSecCraft
      ).join("、");
      comboLines.push(
        `- 【融合辅配方 ${idx + 2}】${sec.labelZh || ""}${sec.contrastFormula ? `：${sec.contrastFormula}` : ""}${secCraft ? `（吸纳工艺/材质：${secCraft}）` : ""}`
      );
    });
    lines.push(comboLines.join("\n"));
  } else if (cleanSelectedRecipes.length === 1 && crossStyleSelected.length === 1) {
    const rec = cleanSelectedRecipes[0];
    const rawCraftList = (Array.isArray(rec.customFlavors) ? rec.customFlavors : []).slice(0, 5);
    const craftList = (!isMonster && !isScene && !isProp && emotionId
      ? rawCraftList.map((t) => stripConflictingInlineExpression(t)).filter(Boolean)
      : rawCraftList
    ).join("、");
    lines.push(
      `跨画风参考配方「${rec.labelZh || ""}」${rec.contrastFormula ? `（反差公式：${rec.contrastFormula}）` : ""}${craftList ? `；吸纳的工艺与意境要素（须按「${normStyle}」转译表达）：${craftList}` : ""}`
    );
  } else if (
    cleanSelectedRecipes.length === 0 &&
    Array.isArray(autoCandidateRecipes) &&
    autoCandidateRecipes.length > 0
  ) {
    const candidateLines = [
      `智能候选配方（用户未手动选配方；若用户创意方向未明确指定库外独特画风/媒介，请择优采纳 1 套并在输出第 2 行只写「参考配方：<「」内的简短配方名>」，严禁附带括号、题材画风或反差公式；${
        normStyle ? `若采纳了原画风不是「${normStyle}」的候选配方，必须把其媒介质感彻底转译为「${normStyle}」；` : ""
      }若用户已明确指定库外画风，严禁硬套，忠于用户风格并写「参考配方：无」）：`,
    ];
    for (const c of autoCandidateRecipes.slice(0, 8)) {
      const tag = [c.theme, c.style].filter(Boolean).join("/");
      const crossNote = c.crossStyle && normStyle ? ` · 采纳须转为${normStyle}` : "";
      const formula =
        c.contrastFormula || (Array.isArray(c.customFlavors) && c.customFlavors.length ? c.customFlavors.join("、") : "");
      candidateLines.push(`- 「${c.labelZh}」${tag ? `（${tag}${crossNote}）` : ""}${formula ? `：${formula}` : ""}`);
    }
    lines.push(candidateLines.join("\n"));
  }

  const cleanGoal = String(goal || "").trim();
  if (cleanGoal) lines.push(`补充创意方向：${cleanGoal}`);

  const cleanAvoid = buildCollectionAvoidList([], avoidItems);
  if (cleanAvoid.length) {
    lines.push(
      `跨轮防重约束（严禁雷同）：工作台或合集中已存在以下方案，本批新方案必须在名号、核心视觉母题与主辅配色上与它们明显区分，绝不重复：${cleanAvoid.slice(0, 28).join("、")}。`
    );
  }

  if (hasPlannedSlots) {
    const slotLines = [
      `指定合集企划逐条扩写清单（最高优先级：必须严格按顺序一一对应输出共 ${cleanPlannedSlots.length} 套完整提示词，严禁合并、增删或调换顺序；每套须完整落实指定名号、性别/定位、主辅色系与视觉记忆点，同时深度融合上方大师配方工艺、画风基线与棚拍光影）：`,
    ];
    cleanPlannedSlots.forEach((slot, idx) => {
      const meta = [
        slot.gender ? `性别：${slot.gender}` : "",
        slot.track ? `子赛道：${slot.track}` : "",
        slot.paletteName ? `主辅色系：${slot.paletteName}` : "",
      ]
        .filter(Boolean)
        .join("｜");
      slotLines.push(
        `${idx + 1}. 标题：${slot.title}${meta ? `（${meta}）` : ""}${slot.anchor ? ` — 核心视觉记忆点：${slot.anchor}` : ""}`
      );
    });
    lines.push(slotLines.join("\n"));
  }

  const specs = getSlotSpecsForSubject(subjectType);
  if (batchCount === 1) {
    for (const spec of specs) {
      const entry = slotState?.[spec.key];
      let val = String(typeof entry === "string" ? entry : entry?.value || "").trim();
      const locked = Boolean(entry && typeof entry === "object" && entry.locked);
      if (!val) continue;
      if (!isMonster && !isScene && !isProp && spec.key === "demeanor" && emotionId) {
        val = stripConflictingInlineExpression(val);
        if (!val) continue;
      }
      lines.push(locked ? `${spec.label}（已锁定，必须严格保留）：${val}` : `${spec.label}：${val}`);
    }
  } else {
    const lockedLines = [];
    const unlockedLabels = [];
    for (const spec of specs) {
      const entry = slotState?.[spec.key];
      let val = String(typeof entry === "string" ? entry : entry?.value || "").trim();
      const locked = Boolean(entry && typeof entry === "object" && entry.locked);
      if (locked && val) {
        if (!isMonster && !isScene && !isProp && spec.key === "demeanor" && emotionId) {
          val = stripConflictingInlineExpression(val);
        }
        if (val) lockedLines.push(`${spec.label}（已锁定，必须严格保留）：${val}`);
      } else {
        unlockedLabels.push(spec.label);
      }
    }
    for (const l of lockedLines) lines.push(l);
    if (unlockedLabels.length) {
      lines.push(
        `未锁定自由原创栏位（${unlockedLabels.join(" / ")}）：请勿照搬旧预设，务必围绕上方身份、画风与创意方向，为全部 ${batchCount} 组方案原创截然不同、极具辨识度的外观、配色与材质细节！`
      );
    }
  }
  return lines.join("\n");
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

export function extractAgentDraftVariantItems(jobOutput, expectedCount = 1) {
  const maxN = Math.max(1, Math.min(10, Number(expectedCount || 1)));
  if (jobOutput && Array.isArray(jobOutput.variantItems) && jobOutput.variantItems.length) {
    const cleanItems = jobOutput.variantItems
      .map((it) => ({
        title: sanitizeCardTitle(it?.title || ""),
        matchedRecipeLabel: sanitizeMatchedRecipeLabel(it?.matchedRecipeLabel || ""),
        prompt: String(it?.prompt || "").trim(),
      }))
      .filter((it) => it.prompt);
    if (cleanItems.length) return cleanItems.slice(0, maxN);
  }
  const prompts = extractAgentDraftVariants(jobOutput, maxN);
  return prompts.map((p) => {
    const lines = String(p || "").split(/\r?\n/);
    let startIdx = 0;
    let title = "";
    let matchedRecipeLabel = "";
    const first = String(lines[0] || "").trim();
    const m = first.match(/^(?:标题|名称|名号|角色名|怪物名|场景名|道具名|器物名|Title)[：:]\s*(.+)$/iu);
    if (m && lines.length >= 2) {
      title = sanitizeCardTitle(m[1]);
      startIdx = 1;
    }
    const second = String(lines[startIdx] || "").trim();
    const rm = second.match(/^(?:参考配方|选用配方|匹配配方|Matched Recipe|Recipe)[：:]\s*(.+)$/iu);
    if (rm && lines.length > startIdx + 1) {
      matchedRecipeLabel = sanitizeMatchedRecipeLabel(rm[1]);
      startIdx += 1;
    }
    return {
      title,
      matchedRecipeLabel,
      prompt: lines.slice(startIdx).join("\n").trim(),
    };
  });
}

export function extractAgentDraftVariants(jobOutput, expectedCount = 1) {
  const maxN = Math.max(1, Math.min(10, Number(expectedCount || 1)));
  if (jobOutput && Array.isArray(jobOutput.variants)) {
    const clean = jobOutput.variants.map((v) => String(v || "").trim()).filter(Boolean);
    if (clean.length) return clean.slice(0, maxN);
  }
  const raw = String(jobOutput?.generatedPrompt || jobOutput?.text || "").trim();
  if (!raw) return [];
  if (maxN > 1 && raw.includes("\n\n---\n\n")) {
    const parts = raw
      .split(/\r?\n\r?\n---\r?\n\r?\n/u)
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length) return parts.slice(0, maxN);
  }
  return [raw];
}

export function appendCandidates(existing = [], incoming = [], maxCount = MAX_CANDIDATES) {
  const base = Array.isArray(existing) ? existing : [];
  const add = Array.isArray(incoming) ? incoming : [];
  const remaining = Math.max(0, maxCount - base.length);
  const accepted = add.slice(0, remaining);
  return {
    list: [...base, ...accepted],
    addedCount: accepted.length,
    truncatedCount: Math.max(0, add.length - accepted.length),
    atLimit: base.length + accepted.length >= maxCount,
  };
}

export function generateStudioCandidates({
  subjectType = "character",
  layoutId = "",
  slotState,
  goal = "",
  theme = "",
  gender = "",
  ageBand = "",
  bodyType = "",
  sizeTier = "",
  sceneType = "",
  sceneTime = "",
  propType = "",
  propMaterial = "",
  style = "",
  backdropId = "",
  flavorIds = [],
  customFlavors = [],
  motifId = "",
  paletteId = "",
  emotionId = "",
  customPalettePrompt = "",
  customBackdropPrompt = "",
  count = 4,
  baselineSlots = null,
  existingPrompts = [],
}) {
  const subj = normalizeStudioSubject(subjectType);
  const n = Math.max(1, Math.min(8, Number(count) || 4));
  const candidates = [];
  const resolvedLayoutId = layoutId || getDefaultLayoutId(subj);
  let refSlots = baselineSlots || null;
  const seenPrompts = new Set(
    (Array.isArray(existingPrompts) ? existingPrompts : []).map((p) => String(p || "").trim()).filter(Boolean)
  );
  const aestheticBase = {
    backdropId,
    flavorIds: Array.isArray(flavorIds) ? flavorIds : [],
    customFlavors: Array.isArray(customFlavors) ? customFlavors : [],
    motifId,
    paletteId,
    emotionId: subj === "character" ? String(emotionId || "").trim() : "",
    customPalettePrompt: String(customPalettePrompt || "").trim(),
    customBackdropPrompt: String(customBackdropPrompt || "").trim(),
  };
  const hasAestheticOverrides = Boolean(
    aestheticBase.backdropId ||
      aestheticBase.flavorIds.length ||
      aestheticBase.customFlavors.length ||
      aestheticBase.motifId ||
      aestheticBase.paletteId ||
      aestheticBase.emotionId ||
      aestheticBase.customPalettePrompt ||
      aestheticBase.customBackdropPrompt
  );
  const selectFreshOutfits = (specs, needed, buildPrompt) => {
    const extra = seenPrompts.size > 0 ? Math.min(24, seenPrompts.size + needed * 2) : 0;
    const rawOutfits = drawOutfits(specs, needed + extra);
    const freshEntries = [];
    const fallbackEntries = [];
    for (const values of rawOutfits) {
      const nextIdx = freshEntries.length;
      const prompt = buildPrompt(values, nextIdx).trim();
      if (!seenPrompts.has(prompt)) {
        seenPrompts.add(prompt);
        freshEntries.push({ values, prompt, cardIndex: nextIdx });
        if (freshEntries.length >= needed) break;
      } else {
        fallbackEntries.push({ values, prompt, cardIndex: nextIdx });
      }
    }
    if (freshEntries.length < needed) {
      for (const fb of fallbackEntries) {
        freshEntries.push(fb);
        if (freshEntries.length >= needed) break;
      }
    }
    return freshEntries.slice(0, needed);
  };

  if (subj === "scene" || subj === "prop") {
    const isScene = subj === "scene";
    const subjectSpecs = isScene ? sceneSlotSpecs : propSlotSpecs;
    const step2LockedKeys = subjectSpecs.filter((s) => Boolean(slotState?.[s.key]?.locked)).map((s) => s.key);
    const identityObj = isScene ? { theme, sceneType, sceneTime } : { theme, propType, propMaterial };
    const subjectAesthetic =
      aestheticBase.backdropId ||
      aestheticBase.customFlavors.length ||
      aestheticBase.customPalettePrompt ||
      aestheticBase.customBackdropPrompt
        ? aestheticBase
        : null;
    const assembleFn = isScene ? assembleScenePrompt : assemblePropPrompt;
    const poolFn = (key) =>
      isScene
        ? getScenePoolForSlot(key, { theme, sceneType, sceneTime, style })
        : getPropPoolForSlot(key, { theme, propType, propMaterial, style });
    const buildCardArgs = (prompt, plainSlots) => ({
      prompt,
      subjectType: subj,
      layoutId: resolvedLayoutId,
      themeTag: theme,
      sceneTypeTag: isScene ? sceneType : "",
      sceneTimeTag: isScene ? sceneTime : "",
      propTypeTag: !isScene ? propType : "",
      propMaterialTag: !isScene ? propMaterial : "",
      styleTag: style,
      slots: plainSlots,
      lockedSlots: step2LockedKeys,
      baselineSlots: refSlots,
    });
    if (n === 1) {
      const prompt = assembleFn(resolvedLayoutId, slotState, goal, style, identityObj, subjectAesthetic);
      const plainSlots = Object.fromEntries(subjectSpecs.map((s) => [s.key, String(slotState?.[s.key]?.value || "").trim()]));
      candidates.push(createCandidateFromPrompt(buildCardArgs(prompt, plainSlots)));
      return candidates;
    }
    const specs = subjectSpecs.map((spec) => {
      const pool = poolFn(spec.key).map((p) => p.description);
      const curVal = slotState?.[spec.key]?.value || "";
      const locked = Boolean(slotState?.[spec.key]?.locked);
      const startVal = locked || pool.includes(curVal) ? curVal : pool[0] || curVal;
      return { group: spec.key, value: startVal, locked, pool };
    });
    const toMap = (values) => {
      const map = {};
      subjectSpecs.forEach((spec, idx) => {
        map[spec.key] = { value: values[idx] || "", locked: false };
      });
      return map;
    };
    const picked = selectFreshOutfits(specs, n, (values) =>
      assembleFn(resolvedLayoutId, toMap(values), goal, style, identityObj, subjectAesthetic)
    );
    for (const { values, prompt } of picked) {
      const plainSlots = {};
      subjectSpecs.forEach((spec, idx) => {
        plainSlots[spec.key] = values[idx] || "";
      });
      const card = createCandidateFromPrompt(buildCardArgs(prompt, plainSlots));
      if (!refSlots) refSlots = plainSlots;
      candidates.push(card);
    }
    return candidates;
  }

  if (subj === "monster") {
    const step2LockedKeys = monsterSlotSpecs.filter((s) => Boolean(slotState?.[s.key]?.locked)).map((s) => s.key);
    const monsterIdentity = { theme, bodyType, sizeTier };
    const monsterAesthetic =
      aestheticBase.backdropId ||
      aestheticBase.customFlavors.length ||
      aestheticBase.customPalettePrompt ||
      aestheticBase.customBackdropPrompt
        ? aestheticBase
        : null;
    if (n === 1) {
      const prompt = assembleMonsterPrompt(resolvedLayoutId, slotState, goal, style, monsterIdentity, monsterAesthetic);
      const plainSlots = Object.fromEntries(monsterSlotSpecs.map((s) => [s.key, String(slotState?.[s.key]?.value || "").trim()]));
      candidates.push(
        createCandidateFromPrompt({
          prompt,
          subjectType: "monster",
          layoutId: resolvedLayoutId,
          themeTag: theme,
          bodyTypeTag: bodyType,
          sizeTierTag: sizeTier,
          styleTag: style,
          slots: plainSlots,
          lockedSlots: step2LockedKeys,
          baselineSlots: refSlots,
        })
      );
      return candidates;
    }
    const specs = monsterSlotSpecs.map((spec) => {
      const pool = getMonsterPoolForSlot(spec.key, { theme, bodyType, sizeTier, style }).map((p) => p.description);
      const curVal = slotState?.[spec.key]?.value || "";
      const locked = Boolean(slotState?.[spec.key]?.locked);
      const startVal = locked || pool.includes(curVal) ? curVal : pool[0] || curVal;
      return { group: spec.key, value: startVal, locked, pool };
    });
    const toMonsterMap = (values) => {
      const map = {};
      monsterSlotSpecs.forEach((spec, idx) => {
        map[spec.key] = { value: values[idx] || "", locked: false };
      });
      return map;
    };
    const picked = selectFreshOutfits(specs, n, (values) =>
      assembleMonsterPrompt(resolvedLayoutId, toMonsterMap(values), goal, style, monsterIdentity, monsterAesthetic)
    );
    for (const { values, prompt } of picked) {
      const plainSlots = {};
      monsterSlotSpecs.forEach((spec, idx) => {
        plainSlots[spec.key] = values[idx] || "";
      });
      const card = createCandidateFromPrompt({
        prompt,
        subjectType: "monster",
        layoutId: resolvedLayoutId,
        themeTag: theme,
        bodyTypeTag: bodyType,
        sizeTierTag: sizeTier,
        styleTag: style,
        slots: plainSlots,
        lockedSlots: step2LockedKeys,
        baselineSlots: refSlots,
      });
      if (!refSlots) refSlots = plainSlots;
      candidates.push(card);
    }
    return candidates;
  }

  const step2LockedKeys = slotSpecs.filter((s) => Boolean(slotState?.[s.key]?.locked)).map((s) => s.key);
  const toCharMap = (values) => {
    const map = {};
    slotSpecs.forEach((spec, idx) => {
      map[spec.key] = { value: values[idx] || "", locked: Boolean(slotState?.[spec.key]?.locked) };
    });
    return map;
  };
  const aestheticArgFor = (idx) => (hasAestheticOverrides ? { ...aestheticBase, cardIndex: idx } : null);
  const attachAestheticMeta = (card, idx) => {
    if (!hasAestheticOverrides) return card;
    const { motif, palette } = resolveCardAnchors({
      motifId: aestheticBase.motifId,
      paletteId: aestheticBase.paletteId,
      index: idx,
      theme,
    });
    const resolvedEmotion = resolveEmotionForCard({ emotionId: aestheticBase.emotionId, index: idx });
    card.motifLabel = motif?.labelZh || "";
    card.paletteLabel = palette?.labelZh || "";
    card.paletteSwatches = palette?.swatches ? [...palette.swatches] : [];
    card.emotionId = resolvedEmotion?.id || "";
    card.emotionLabel = resolvedEmotion?.labelZh || "";
    card.backdropId = aestheticBase.backdropId || "";
    card.flavorCount = aestheticBase.flavorIds.length + aestheticBase.customFlavors.length;
    return card;
  };

  if (n === 1) {
    const prompt = assembleStudioPrompt(
      resolvedLayoutId,
      slotState,
      goal,
      style,
      { theme, gender, ageBand },
      aestheticArgFor(0)
    );
    const parsedFromPrompt = extractSlotsForSubject(prompt, "character");
    const plainSlots = Object.fromEntries(
      slotSpecs.map((s) => [s.key, parsedFromPrompt[s.key] || String(slotState?.[s.key]?.value || "").trim()])
    );
    const tags = ["hair", "clothing", "accessories"].map((k) => summarizeSlotValue(k, plainSlots[k]));
    candidates.push(
      attachAestheticMeta(
        createCandidateFromPrompt({
          prompt,
          subjectType: "character",
          layoutId: resolvedLayoutId,
          tags,
          genderTag: gender === "mix" ? "自由混搭" : gender,
          themeTag: theme,
          ageBandTag: ageBand,
          styleTag: style,
          slots: plainSlots,
          lockedSlots: step2LockedKeys,
          baselineSlots: refSlots,
        }),
        0
      )
    );
    return candidates;
  }

  // Build candidate variations; if gender === "" (random), alternate Female/Male coherently across cards.
  // If gender === "mix", draw freely across both genders per slot!
  if (gender === "") {
    const fCount = Math.ceil(n / 2);
    const mCount = n - fCount;
    const batches = [
      { g: "女", cnt: fCount },
      { g: "男", cnt: mCount },
    ].filter((b) => b.cnt > 0);
    let globalIdx = 0;

    for (const batch of batches) {
      const specs = slotSpecs.map((spec) => {
        const pool = getPoolForSlot(spec.key, {
          theme,
          gender: batch.g,
          ageBand,
          style,
          preferExplicitAge: true,
        }).map((p) => p.description);
        const curVal = slotState[spec.key]?.value || "";
        const locked = Boolean(slotState[spec.key]?.locked);
        const startVal = locked || pool.includes(curVal) ? curVal : pool[0] || curVal;
        return { group: spec.key, value: startVal, locked, pool };
      });
      const batchIdentity = { theme, gender: batch.g, ageBand };
      const batchStartOffset = globalIdx;
      const picked = selectFreshOutfits(specs, batch.cnt, (values, localIdx) =>
        assembleStudioPrompt(
          resolvedLayoutId,
          toCharMap(values),
          goal,
          style,
          batchIdentity,
          aestheticArgFor(batchStartOffset + localIdx)
        )
      );
      for (const { values, prompt, cardIndex } of picked) {
        const parsedFromPrompt = extractSlotsForSubject(prompt, "character");
        const plainSlots = {};
        slotSpecs.forEach((spec, idx) => {
          plainSlots[spec.key] = parsedFromPrompt[spec.key] || values[idx] || "";
        });
        const tags = ["hair", "clothing", "accessories"].map((k) => summarizeSlotValue(k, plainSlots[k]));
        const card = attachAestheticMeta(
          createCandidateFromPrompt({
            prompt,
            subjectType: "character",
            layoutId: resolvedLayoutId,
            tags,
            genderTag: batch.g,
            themeTag: theme,
            ageBandTag: ageBand,
            styleTag: style,
            slots: plainSlots,
            lockedSlots: step2LockedKeys,
            baselineSlots: refSlots,
          }),
          batchStartOffset + cardIndex
        );
        if (!refSlots) refSlots = plainSlots;
        candidates.push(card);
        globalIdx += 1;
      }
    }
    return candidates;
  }

  const specs = slotSpecs.map((spec) => {
    const pool = getPoolForSlot(spec.key, {
      theme,
      gender,
      ageBand,
      style,
      preferExplicitAge: true,
    }).map((p) => p.description);
    const curVal = slotState[spec.key]?.value || "";
    const locked = Boolean(slotState[spec.key]?.locked);
    const startVal = locked || pool.includes(curVal) ? curVal : pool[0] || curVal;
    return {
      group: spec.key,
      value: startVal,
      locked,
      pool,
    };
  });
  const charIdentity = { theme, gender, ageBand };
  const picked = selectFreshOutfits(specs, n, (values, localIdx) =>
    assembleStudioPrompt(resolvedLayoutId, toCharMap(values), goal, style, charIdentity, aestheticArgFor(localIdx))
  );
  for (const { values, prompt, cardIndex } of picked) {
    const parsedFromPrompt = extractSlotsForSubject(prompt, "character");
    const plainSlots = {};
    slotSpecs.forEach((spec, idx) => {
      plainSlots[spec.key] = parsedFromPrompt[spec.key] || values[idx] || "";
    });
    const tags = ["hair", "clothing", "accessories"].map((k) => summarizeSlotValue(k, plainSlots[k]));
    const card = attachAestheticMeta(
      createCandidateFromPrompt({
        prompt,
        subjectType: "character",
        layoutId: resolvedLayoutId,
        tags,
        genderTag: gender === "mix" ? "自由混搭" : gender,
        themeTag: theme,
        ageBandTag: ageBand,
        styleTag: style,
        slots: plainSlots,
        lockedSlots: step2LockedKeys,
        baselineSlots: refSlots,
      }),
      cardIndex
    );
    if (!refSlots) refSlots = plainSlots;
    candidates.push(card);
  }
  return candidates;
}

export const CREATIVE_GOAL_PRESETS = Object.freeze([
  Object.freeze({
    id: "unify-style",
    zh: Object.freeze({
      label: "统一画风与质感",
      text: "统一画风与材质质感，把各栏细节收束到同一世界观体系",
    }),
    en: Object.freeze({
      label: "Unify Style & Craft",
      text: "Unify art style and PBR material craft across all slots into one cohesive world",
    }),
  }),
  Object.freeze({
    id: "same-world-distinct",
    zh: Object.freeze({
      label: "同世界观不同角色",
      text: "同一世界观下的不同身份角色，每组拉开剪影、职业与气场差异",
    }),
    en: Object.freeze({
      label: "Same World, Distinct Roles",
      text: "Distinct characters from the same world with clearly different silhouettes, roles, and presence",
    }),
  }),
  Object.freeze({
    id: "same-char-outfits",
    zh: Object.freeze({
      label: "同一角色多套换装",
      text: "保持同一位角色的骨相、五官与气质，多组方案仅变换服饰造型与配饰",
    }),
    en: Object.freeze({
      label: "Same Character, Alt Outfits",
      text: "Keep the same character's facial structure and aura while changing outfits and accessories across variants",
    }),
  }),
  Object.freeze({
    id: "four-seasons",
    zh: Object.freeze({
      label: "四季 / 昼夜系列",
      text: "多组按四季（春/夏/秋/冬）或昼夜主题成套排布，形成完整系列感",
    }),
    en: Object.freeze({
      label: "Seasons / Day-Night Series",
      text: "Arrange variants as a cohesive four-season or day-to-night thematic series",
    }),
  }),
  Object.freeze({
    id: "minimalist-tailoring",
    zh: Object.freeze({
      label: "极简克制剪裁",
      text: "剪裁利落克制，减少繁复花纹与多余配饰堆砌，突出留白与高级廓形",
    }),
    en: Object.freeze({
      label: "Minimalist Tailoring",
      text: "Crisp restrained tailoring with minimal ornament clutter, emphasizing clean silhouette and fabric drape",
    }),
  }),
  Object.freeze({
    id: "contrast-persona",
    zh: Object.freeze({
      label: "高反差人设张力",
      text: "制造鲜明人设反差（如清冷贵气配战损重器，或俊美骨相配跨性别柔美服饰）",
    }),
    en: Object.freeze({
      label: "High-Contrast Persona",
      text: "Build striking character contrast (e.g. poised elegance with battle-worn gear, or fluid cross-gender styling)",
    }),
  }),
]);

export const MONSTER_GOAL_PRESETS = Object.freeze([
  Object.freeze({
    id: "monster-unify",
    zh: Object.freeze({
      label: "统一写实生物质感",
      text: "统一生物解剖结构与表皮材质质感，强化真实生态可信度",
    }),
    en: Object.freeze({
      label: "Unify Creature Anatomy",
      text: "Unify biological anatomy and skin/scale material craft for grounded ecological realism",
    }),
  }),
  Object.freeze({
    id: "monster-subspecies",
    zh: Object.freeze({
      label: "同生态位不同亚种",
      text: "同一生态链下的不同亚种变体，每组拉开角翼、甲壳与配色特征",
    }),
    en: Object.freeze({
      label: "Distinct Subspecies",
      text: "Distinct subspecies within the same ecosystem with unique horns, appendages, carapace, and palettes",
    }),
  }),
  Object.freeze({
    id: "monster-evolution",
    zh: Object.freeze({
      label: "幼体→成体→终极进化",
      text: "多组按幼体、成体、觉醒、终极形态递增演进，逐步增强体量与威压",
    }),
    en: Object.freeze({
      label: "Evolutionary Stages",
      text: "Progress variants from juvenile to mature to apex awakened forms with escalating scale and presence",
    }),
  }),
  Object.freeze({
    id: "monster-sealed",
    zh: Object.freeze({
      label: "古遗迹封印战损态",
      text: "叠加古老封印锁链、风化符文铭刻与历战残损痕迹，增强史诗沧桑感",
    }),
    en: Object.freeze({
      label: "Sealed Ancient Relic",
      text: "Add weathered sealing chains, ancient engraved runes, and battle scars for mythic gravitas",
    }),
  }),
  Object.freeze({
    id: "monster-boss",
    zh: Object.freeze({
      label: "首领级压迫感",
      text: "强化头冠轮廓、发光能量脉络与视觉重心，呈现极具辨识度的 Boss 级威压",
    }),
    en: Object.freeze({
      label: "Apex Boss Presence",
      text: "Emphasize monumental crown silhouette, luminous energy veins, and unmistakable boss-tier intimidation",
    }),
  }),
]);

export const SCENE_GOAL_PRESETS = Object.freeze(
  sceneGoalPresets.map((p) =>
    Object.freeze({
      id: p.id,
      zh: Object.freeze({ label: p.labelZh, text: p.text }),
      en: Object.freeze({ label: p.labelEn || p.labelZh, text: p.text }),
    })
  )
);

export const PROP_GOAL_PRESETS = Object.freeze(
  propGoalPresets.map((p) =>
    Object.freeze({
      id: p.id,
      zh: Object.freeze({ label: p.labelZh, text: p.text }),
      en: Object.freeze({ label: p.labelEn || p.labelZh, text: p.text }),
    })
  )
);

export function getGoalPresetsForSubject(subjectType = "character") {
  const subj = normalizeStudioSubject(subjectType);
  if (subj === "monster") return MONSTER_GOAL_PRESETS;
  if (subj === "scene") return SCENE_GOAL_PRESETS;
  if (subj === "prop") return PROP_GOAL_PRESETS;
  return CREATIVE_GOAL_PRESETS;
}

export function getGoalPresetLabel(preset, locale = "zh") {
  if (!preset) return "";
  return locale === "en" ? preset.en?.label || preset.zh?.label || "" : preset.zh?.label || preset.en?.label || "";
}

export function getGoalPresetText(preset, locale = "zh") {
  if (!preset) return "";
  return locale === "en" ? preset.en?.text || preset.zh?.text || "" : preset.zh?.text || preset.en?.text || "";
}

function splitGoalSegments(goalText) {
  return String(goalText || "")
    .split(/[；;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function presetCandidateTexts(preset) {
  const texts = [];
  if (preset?.zh?.text) texts.push(preset.zh.text.trim());
  if (preset?.en?.text) texts.push(preset.en.text.trim());
  return texts;
}

export function isGoalPresetActive(goalText, preset) {
  const candidates = presetCandidateTexts(preset);
  if (!candidates.length) return false;
  const segments = splitGoalSegments(goalText);
  return segments.some((seg) => candidates.includes(seg));
}

export function toggleGoalPresetInText(currentGoal, preset, locale = "zh") {
  const candidates = presetCandidateTexts(preset);
  if (!candidates.length) return String(currentGoal || "").trim();
  const sep = locale === "en" ? "; " : "；";
  const segments = splitGoalSegments(currentGoal);
  const exists = segments.some((seg) => candidates.includes(seg));
  if (exists) {
    return segments.filter((seg) => !candidates.includes(seg)).join(sep);
  }
  const addition = getGoalPresetText(preset, locale).trim();
  if (!addition) return segments.join(sep);
  return [...segments, addition].join(sep);
}

/**
 * Resolve multiview layout switching state for a catalog entry or generated task detail modal.
 * Supports `character`, `monster`, `scene`, and `prop` prompts.
 */
export function resolveDetailLayoutState({ prompt = "", category = "", explicitLayoutId = "" } = {}) {
  const cleanPrompt = String(prompt || "").trim();
  const cleanCat = String(category || "").trim();
  const supportsMultiview = Boolean(cleanPrompt) && STUDIO_SUBJECT_TYPES.includes(cleanCat);
  if (!supportsMultiview) {
    return {
      supportsMultiview: false,
      subjectType: normalizeStudioSubject(cleanCat),
      originalLayoutId: "",
      originalEmotionId: "",
      hasOriginalOption: false,
    };
  }
  const subjectType = normalizeStudioSubject(cleanCat);
  const originalEmotionId = subjectType === "character" ? detectCharacterEmotion(cleanPrompt)?.id || "" : "";
  const layouts = getLayoutsForSubject(subjectType);
  const validIds = new Set(layouts.map((l) => l.id));

  const detected = detectAnyLayout(cleanPrompt, subjectType);
  if (detected && validIds.has(detected.id)) {
    return {
      supportsMultiview: true,
      subjectType,
      originalLayoutId: detected.id,
      originalEmotionId,
      hasOriginalOption: false,
    };
  }
  const explicit = explicitLayoutId ? findAnyLayout(explicitLayoutId) : null;
  if (explicit && validIds.has(explicit.id)) {
    return {
      supportsMultiview: true,
      subjectType,
      originalLayoutId: explicit.id,
      originalEmotionId,
      hasOriginalOption: false,
    };
  }
  return {
    supportsMultiview: true,
    subjectType,
    originalLayoutId: "",
    originalEmotionId,
    hasOriginalOption: true,
  };
}

/**
 * Build the preview/copy/Send-to-Studio prompt for the selected multiview layout & emotion in detail modals.
 * Always transforms from the immutable `basePrompt` and returns exact original wording when
 * both `targetLayoutId` and `targetEmotionId` match the original state.
 */
export function buildDetailPromptForLayout({
  basePrompt = "",
  targetLayoutId = "",
  originalLayoutId = "",
  subjectType = "character",
  targetEmotionId = "",
  originalEmotionId = undefined,
} = {}) {
  const cleanBase = String(basePrompt || "").trim();
  if (!cleanBase) return "";
  const target = String(targetLayoutId || "").trim();
  const layoutApplied =
    !target || target === String(originalLayoutId || "").trim()
      ? cleanBase
      : applySubjectLayout(cleanBase, target, subjectType);
  const cleanEmotion = String(targetEmotionId || "").trim();
  if (normalizeStudioSubject(subjectType) === "character") {
    const effectiveLayoutId = target || String(originalLayoutId || "").trim();
    const origEm =
      originalEmotionId !== undefined
        ? String(originalEmotionId || "").trim()
        : detectCharacterEmotion(cleanBase)?.id || "";
    if (cleanEmotion === "__clear__") {
      return clearCharacterEmotionCompletely(layoutApplied);
    }
    if (cleanEmotion && cleanEmotion !== origEm) {
      return applyCharacterEmotion(layoutApplied, cleanEmotion, { layoutId: effectiveLayoutId });
    }
  }
  return layoutApplied;
}

export function resolveCatalogModelFamily(modelId) {
  const key = String(modelId || "").trim().toLowerCase();
  if (!key) return "";
  if (key.startsWith("gpt")) return "GPT";
  if (key.startsWith("banana") || key.includes("nano-banana")) return "NanoBanana";
  if (key.startsWith("mj") || key.includes("midjourney")) return "MJ";
  return "";
}

/**
 * Build structured prompt-catalog submission prefill payload from a generated task.
 * Uses the original task prompt (`job.params.prompt`) so the published prompt matches the generated image.
 */
export function buildCatalogPrefillFromTask(job, { resolveModelLabel = null } = {}) {
  if (!job) return null;
  const meta = extractTaskCardMeta(job);
  const validCats = new Set(["character", "monster", "scene", "prop", "short_style", "voice"]);
  const category = validCats.has(meta.category) ? meta.category : "character";
  const rawPrompt = String(job?.params?.prompt || job?.output?.text || "").trim();
  const modelVersion =
    typeof resolveModelLabel === "function"
      ? String(resolveModelLabel(job.modelId) || "").trim()
      : String(job.modelId || "").trim();
  const model = resolveCatalogModelFamily(job.modelId);

  let age = null;
  let ageEnd = null;
  if (meta.ageText) {
    const rangeMatch = meta.ageText.match(/^(\d{1,3})\s*[–—-]\s*(\d{1,3})\s*岁?$/u);
    const singleMatch = !rangeMatch && meta.ageText.match(/^(\d{1,3})\s*岁?$/u);
    if (rangeMatch) {
      age = Number(rangeMatch[1]);
      ageEnd = Number(rangeMatch[2]);
    } else if (singleMatch) {
      age = Number(singleMatch[1]);
    }
  }

  const img = job?.output?.image || null;
  const imageId = String(img?.id || job?.output?.imageId || "").trim();
  return {
    category,
    title: meta.title || (modelVersion ? `${modelVersion} · ${category}` : ""),
    body: rawPrompt,
    theme: meta.theme || "",
    gender: category === "character" ? meta.gender || "" : "",
    ageBand: category === "character" ? meta.ageBand || "" : "",
    age,
    ageEnd,
    bodyType: category === "monster" ? meta.bodyType || "" : "",
    sizeTier: category === "monster" ? meta.sizeTier || "" : "",
    style: meta.style || "",
    model,
    modelVersion: model ? modelVersion : "",
    layoutId: meta.layoutId || "",
    aspectRatio: meta.aspectRatio || "",
    resolution: meta.resolution || "",
    sourceJobId: String(job.id || ""),
    attachedImage: imageId
      ? {
          id: imageId,
          url: img?.thumbUrl || img?.url || "",
          width: Number(img?.width || 0),
          height: Number(img?.height || 0),
        }
      : null,
  };
}
