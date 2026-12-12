/**
 * Dedicated multi-view turnaround layouts, style baselines, and 7-slot specs
 * for Monster / Creature customization in Prompt Studio.
 */
import { sanitizeSubjectBodyForLayout } from "./layout-clean.js";

const FLEXIBLE_BACKDROP_MONSTER_LAYOUT_IDS = new Set(["monster-hero-keyart"]);

export const monsterThemeOptions = Object.freeze([
  "古风仙侠",
  "西方奇幻",
  "现代怪谈",
  "科幻废土",
  "其他",
]);

export const monsterBodyTypes = Object.freeze([
  "四足走兽",
  "人形妖魔",
  "飞翼龙禽",
  "水族蛇虫",
  "灵体机关",
]);

export const monsterSizeTiers = Object.freeze([
  "萌宠伴生",
  "普通小怪",
  "精英坐骑",
  "巨型BOSS",
]);

export const monsterStyleOptions = Object.freeze([
  "半写实国漫",
  "真人写实",
  "3D 卡通",
]);

export const monsterStyleWords = Object.freeze({
  "真人写实":
    "电影级 VFX 实拍生物定妆摄影（Live-Action Photorealistic Creature VFX），真实解剖骨骼与肌肉承重感，皮肤、鳞甲、毛发与角质保留微距自然纹理、湿润反光和真实接触阴影；严禁 3D 卡通、塑料手办或二次元插画质感。",
  "半写实国漫":
    "半写实三维国漫异兽、妖魔与怪谈造物设定，清晰高辨识剪影与雕刻感结构，细腻呈现对应生物肌理或器物构造材质与柔和体积光层次。",
  "3D 卡通":
    "三维卡通奇幻生物角色，概括有辨识度的剪影体块、灵动有表现力的五官与柔和色块，保留标志性角翼纹饰与配色。",
});

export const MONSTER_LAYOUT_EN_LABELS = Object.freeze({
  "monster-hero-keyart": { label: "Creature Hero Key Art", summary: "16:9 Single Full-Body · Cinematic Key & Rim Light" },
  "monster-three": { label: "Creature 3-View", summary: "1×3 Equal · Front / 90° Side / Back" },
  "monster-four": { label: "3D Creature 4-View", summary: "2×2 Equal · Front / Left / Back / Right" },
  "monster-head-three": { label: "Dual Head + 3-View", summary: "Left Calm & Roar Heads · Right 3-View" },
  "monster-breakdown": { label: "Creature Design Sheet", summary: "Hero 3/4 + 3-View + Scale/Claw Callouts" },
});

export const MONSTER_SLOT_EN_LABELS = Object.freeze({
  species: "Species & Anatomy",
  head: "Head & Horns",
  limbs: "Limbs, Wings & Tail",
  surface: "Hide, Scales & Fur",
  marks: "Scars & Relics",
  palette: "Palette & Glow",
  scale: "Scale & Presence",
});

export const MONSTER_VALUE_EN_MAP = Object.freeze({
  "古风仙侠": "Xianxia / Mythic",
  "西方奇幻": "Western Fantasy",
  "现代怪谈": "Urban Cryptid",
  "科幻废土": "Sci-Fi Wasteland",
  "其他": "Other",
  "四足走兽": "Quadruped Beast",
  "人形妖魔": "Humanoid Fiend",
  "飞翼龙禽": "Winged Dragon / Avian",
  "水族蛇虫": "Aquatic / Serpent / Insect",
  "灵体机关": "Spirit / Automaton",
  "萌宠伴生": "Companion Pet",
  "普通小怪": "Standard Creature",
  "精英坐骑": "Elite / Mount",
  "巨型BOSS": "Colossal Boss",
  "半写实国漫": "3D Semi-Realistic",
  "真人写实": "Photoreal VFX",
  "3D 卡通": "3D Stylized",
});

export const monsterSlotSpecs = Object.freeze([
  Object.freeze({
    key: "species",
    label: "物种骨架",
    weight: 4,
    aliases: ["物种骨架", "物种轮廓", "物种", "生物骨架", "怪物形态", "体态纲目", "异兽骨架"],
    prefixRe: /^(?:物种(?:骨架|轮廓)?|生物骨架|怪物形态|体态纲目|异兽骨架)/u,
  }),
  Object.freeze({
    key: "head",
    label: "头部特征",
    weight: 3,
    aliases: ["头部特征", "头部结构", "头雕", "兽首", "角与五官", "面部特征"],
    prefixRe: /^(?:头部(?:特征|结构)?|头雕|兽首|角与五官|面部特征)/u,
  }),
  Object.freeze({
    key: "limbs",
    label: "躯干附肢",
    weight: 3,
    aliases: ["躯干附肢", "躯干结构", "四肢与尾翼", "四肢", "附肢", "翼展与尾", "肢体结构"],
    prefixRe: /^(?:躯干(?:附肢|结构)?|四肢(?:与尾翼)?|附肢|翼展与尾|肢体结构)/u,
  }),
  Object.freeze({
    key: "surface",
    label: "体表材质",
    weight: 3,
    aliases: ["体表材质", "体表肌理", "鳞甲毛发", "鳞甲", "皮肤材质", "外壳肌理", "材质肌理"],
    prefixRe: /^(?:体表(?:材质|肌理)?|鳞甲(?:毛发)?|皮肤材质|外壳肌理|材质肌理)/u,
  }),
  Object.freeze({
    key: "marks",
    label: "战损附着",
    weight: 2,
    aliases: ["战损附着", "附着装饰", "封印与伤痕", "配饰附着", "身上装饰", "战损"],
    prefixRe: /^(?:战损(?:附着)?|附着装饰|封印与伤痕|配饰附着|身上装饰)/u,
  }),
  Object.freeze({
    key: "palette",
    label: "配色发光",
    weight: 2,
    aliases: ["配色发光", "主辅配色", "色彩与发光", "能量发光", "配色"],
    prefixRe: /^(?:配色(?:发光)?|主辅配色|色彩与发光|能量发光)/u,
  }),
  Object.freeze({
    key: "scale",
    label: "体量气场",
    weight: 2,
    wide: true,
    aliases: ["体量气场", "体量比例", "体型比例", "身高体量", "压迫感与站姿", "体量"],
    prefixRe: /^(?:体量(?:气场|比例)?|体型比例|身高体量|压迫感与站姿)/u,
  }),
]);

const legacyMonsterIntro = (title) => [
  `根据下方生物骨架、材质及风格描述设计原创怪物形象，为同一只怪物或异兽制作一张${title}参考图。`,
  "怪物的物种结构、肢体数量、体表材质、配色与美术风格均以下方描述为准；保持解剖结构合理且四肢/尾翼清晰不粘连，不套用示例形象。",
];

const rawMonsterSpecs = [
  {
    id: "monster-hero-keyart",
    order: "M01",
    label: "电影级怪物主立绘",
    summary: "16:9 单主体全身 · 史诗氛围与轮廓光",
    detail: "单主体全身概念主图 · 像神兽立绘海报一样只呈现这一只完整怪物，强调气场、骨骼结构、毛发鳞甲细节与电影光影。",
    image: "multiview-monster-hero.webp",
    previewAspect: "16:9",
    views: ["单主体全身", "45° 威严站姿", "主光与轮廓光"],
    instruction:
      "制作一张横向 16:9 电影级怪物单主体全身主立绘（Cinematic Creature Hero Key Art）。同一连续画面中只呈现这一只完整怪物，采用富有压迫感与神韵的 45° 侧前方站姿或蓄势姿态，头部、肢端及自带的翼尾或附肢完整入画不裁切，四周留出适当呼吸空间。采用高质感电影级方向主光与清晰逆光轮廓光，层次分明地展现主体结构、体表肌理、材质细节与自然接触阴影，低干扰史诗氛围背景衬托主体剪影。整幅为单一连续构图，无分栏拼图、无多视图、无文字或水印。",
    legacyBodyLines: [],
  },
  {
    id: "monster-three",
    order: "M02",
    label: "怪物全身三视图",
    summary: "1×3 等宽 · 正 / 90° 纯侧 / 背全身",
    detail: "四足异兽与带尾怪物推荐 · 1×3 等宽正交三视图，纯侧面清晰交代身长、背脊起伏、四肢落点与尾长。",
    image: "multiview-monster-three-v2.webp",
    previewAspect: "16:9",
    views: ["正面 0°", "90° 纯侧面", "背面 180°"],
    instruction:
      "制作一张横向 16:9 怪物全身三视图。从左到右等宽并排展示同一只怪物的正面 0°、标准 90° 左侧面和背面 180° 三个等高正交全身像。怪物采用自然均衡的中性站姿，如有双翼或尾巴则自然舒展不遮挡躯干轮廓，脚掌对齐同一地面基准线，头部、肢端与整体轮廓完整入画不裁切不重叠（绝不凭空添加设定之外的翼尾或头角）。各视图保持同一只怪物的物种结构、头部构造、体表肌理、战损附着、配色与发光位点一致，统一纯浅灰无缝影棚背景与柔光，无文字、编号或分隔线。",
    legacyBodyLines: [
      "画面严格按 1 行 3 列平均分为 3 个相同大小的单元；从左到右依次为：第 1 格正面全身、第 2 格 90° 标准左侧面全身、第 3 格 180° 背面全身",
      "正面 0°、左侧面 90°、背面 180°；全部使用正交视角与固定相机高度，每个视角只展示一次完整怪物，上下边界对齐地面基准线，头角、翼尖与尾梢四周留出安全距离，不裁切、不重叠",
      "采用自然均衡的中性站姿（四足稳立或人形/飞翼对称基准姿），双翼微张不遮挡躯干轮廓，尾巴自然舒展便于看清整体长度与形态，严禁出现多余肢体或结构粘连",
      "各视图保持同一只怪物的头角、五官、鳞甲/毛发排布、战损疤痕、配色与发光位点完全一致，侧面与背面合理补全而非镜像正面",
      "使用纯色浅灰无缝影棚背景与柔和均匀光线，不要强透视夸张、环境场景杂物、文字、编号、框线或分隔线",
    ],
  },
  {
    id: "monster-four",
    order: "M03",
    label: "怪物建模四视图",
    summary: "2×2 等分 · 正 / 左 / 背 / 右",
    detail: "3D 建模与游戏资产推荐 · 2×2 等分正交四视图，完整覆盖正面、左侧、背面与右侧结构，便于转 3D 资产。",
    image: "multiview-monster-four-v2.webp",
    previewAspect: "1:1",
    views: ["正面 0°", "左侧面 90°", "背面 180°", "右侧面 270°"],
    instruction:
      "制作一张 1:1 怪物建模四视图。画面按 2×2 等分依次呈现同一只怪物的正面 0°、左侧面 90°、背面 180° 与右侧面 270° 等高正交全身像。四肢与附肢略微离开躯干以清晰交代关节与轮廓，脚掌对齐同一水平线，整体轮廓完整入画不裁切，左右不对称战损在四视图中严格对应（绝不凭空添加设定之外的翼尾或头角）。统一纯浅灰无缝背景与均匀柔光，无环境杂物、文字或分隔线。",
    legacyBodyLines: [
      "画面严格按 2 行 2 列平均分为 4 个相同大小的单元；从左到右、从上到下依次为：左上正面全身、右上 90° 左侧面全身、左下 180° 背面全身、右下 270° 右侧面全身",
      "四个角度统一正交视角与等高尺度，每格只展示一次完整生物主体，脚掌/底缘对齐同一水平线，头角、翼展与尾梢完整入画不裁切、不越界",
      "保持对称或自然中性的基准站姿，四肢、触须与双翼略微离开躯干以清晰交代关节与剪影轮廓，左右不对称的疤痕/断角/饰物在四个视图中保持严谨的空间对应",
      "各视图保持身份、鳞片、毛发、材质与配色严格一致，使用纯色浅灰背景与均匀棚拍光，无环境杂物、强阴影、文字、编号或分隔框线",
    ],
  },
  {
    id: "monster-head-three",
    order: "M04",
    label: "双头雕特写＋三视图",
    summary: "左常态/咆哮双头雕 · 右正侧背全身",
    detail: "伴生灵兽与 BOSS 推荐 · 左列上下双头雕锁定眼眸、角冠与咬合表情，右侧并排正/侧/背全身。",
    image: "multiview-monster-head-three-v2.webp",
    previewAspect: "16:9",
    views: ["常态头雕特写", "咆哮/张口头雕", "正面全身", "左侧面全身", "背面全身"],
    instruction:
      "制作一张横向 16:9 怪物五视图设定板。左侧约三分之一上下叠放两幅同倍率头部特写（上为平静警觉常态头雕，下为张口咆哮展露獠牙或发光口器的侧前头雕）；右侧三分之二并排放置同一只怪物的正面、90° 左侧面和背面三个等高正交全身像，脚掌对齐地面基准线。双头雕与全身像保持物种结构、角形、鳞毛材质、配色与发光点完全一致，纯浅灰无缝影棚背景，无文字或分隔线。",
    legacyBodyLines: [
      "采用 16:9 横幅设定板，共五个视图。左侧约三分之一上下叠放两幅同倍率头部特写：左上为平静警觉状态的正面或微侧头雕，左下为张口咆哮/展露獠牙或发光口器的侧前头雕，清晰呈现眼睑、角质纹理、鼻吻与牙齿结构",
      "右侧三分之二并排放置同一只怪物的正面、90° 左侧面、180° 背面三个等高正交全身像，脚掌对齐同一地面基准线，完整展示躯干比例、四肢、背脊与尾部结构",
      "双头雕与三个全身视图保持完全一致的物种特征、角形、毛发/鳞甲排布、配色与发光点，采用自然基准站姿不遮挡关键轮廓",
      "使用连续的纯浅灰无缝影棚背景与柔和均匀光线，相邻视图留出清晰间距不重叠，画面中不添加文字、编号、比例尺或分隔线",
    ],
  },
  {
    id: "monster-breakdown",
    order: "M05",
    label: "怪物详细设定板",
    summary: "左主立体图 · 右三视图与鳞爪材质拆解",
    detail: "旗舰概念资产推荐 · 左侧大比例 45° 立体主图展示气场，右侧与下方附三视图、头部表情与鳞甲/爪翼材质放大。",
    image: "multiview-monster-breakdown-v2.webp",
    previewAspect: "16:9",
    views: ["45° 主全身", "正/侧/背三视图", "头部表情", "鳞甲/毛发放大", "爪翼/附着拆解", "色样"],
    instruction:
      "制作一张横向 16:9 怪物详细概念设定板（creature design sheet）。左侧约三分之一展示气势饱满的 45° 立体全身主图，右侧与下方有序排布同尺度的正面、90° 左侧面与背面正交全身像、1–2 张头部表情特写，以及取自本怪物的鳞甲毛发、利爪蹄足、角翼细节放大与主要色样。各区域严格保持同一只怪物的解剖结构、材质、战损与配色一致，纯浅灰无缝背景与柔光，无文字或相框线。",
    legacyBodyLines: [
      "采用横向 16:9 怪物详细概念设定板排版，不是死板四宫格：左侧约三分之一为气势饱满的 45° 立体全身主图，右侧与下方有序排布 6–10 张层次分明的辅助小图，按类别对齐、留白清晰不重叠",
      "辅助小图包含同尺度的正面、90° 左侧面与背面正交全身像、1–2 张头部情绪特写（平静/咆哮），以及从本怪物身上提取的鳞甲/毛发肌理、利爪/蹄足、角质/翼膜或符文锁链等局部放大与主要色样",
      "所有局部拆解必须严格对应主图同一部位的结构、材质、战损与颜色，不凭空新增主图没有的武器、杂物或无关纹饰",
      "各视图保持解剖结构合理、肢体数量一致且头尾完整入画，使用纯色浅灰无缝影棚背景与均匀柔光，无文字标注、编号、相框线或环境背景",
    ],
  },
];

export const DEFAULT_MONSTER_LAYOUT_ID = "monster-hero-keyart";

function buildLegacyMonsterTemplate(spec) {
  return [
    ...legacyMonsterIntro(spec.label),
    ...spec.legacyBodyLines.map((line) => (line.endsWith("。") ? line : `${line}。`)),
  ].join("\n");
}

export const monsterLayouts = Object.freeze(
  rawMonsterSpecs.map((spec) =>
    Object.freeze({
      id: spec.id,
      order: spec.order,
      label: spec.label,
      summary: spec.summary,
      detail: spec.detail,
      image: spec.image,
      previewAspect: spec.previewAspect || "16:9",
      recommendedAspect: spec.recommendedAspect || spec.previewAspect || "16:9",
      views: Object.freeze([...spec.views]),
      instruction: spec.instruction,
    })
  )
);

export function findMonsterLayout(layoutId) {
  if (!layoutId) return null;
  return monsterLayouts.find((item) => item.id === layoutId) || null;
}

const knownMonsterPrefixes = rawMonsterSpecs
  .flatMap((spec) => [
    { id: spec.id, block: spec.instruction },
    ...(spec.legacyBodyLines?.length ? [{ id: spec.id, block: buildLegacyMonsterTemplate(spec) }] : []),
  ])
  .sort((a, b) => b.block.length - a.block.length);

function matchPrefixLen(text, block) {
  if (text.startsWith(block)) {
    const next = text[block.length];
    if (!next || next === "\n" || next === "\r" || next === " " || next === "\t") return block.length;
  }
  if (text.includes("\r")) {
    const crlf = block.replace(/\n/gu, "\r\n");
    if (text.startsWith(crlf)) {
      const next = text[crlf.length];
      if (!next || next === "\n" || next === "\r" || next === " " || next === "\t") return crlf.length;
    }
  }
  return 0;
}

export function detectMonsterLayout(text) {
  const sample = String(text || "");
  if (!sample.trim()) return null;
  for (const item of knownMonsterPrefixes) {
    if (matchPrefixLen(sample, item.block) > 0) {
      return findMonsterLayout(item.id);
    }
  }
  return null;
}

const monsterHeadingRe =
  /^(?:[ \t]*根据下方生物骨架、材质及风格描述设计原创怪物形象[^。\r\n]*[。！!：:]|[ \t]*(?:(?:请)?(?:制作|生成|创建|绘制)(?:一张)?[ \t]*)?(?:横[向幅版][ \t]*)?(?:(?:16[ \t]*[:：∶][ \t]*9|1[ \t]*[:：∶][ \t]*1)[ \t]*)?(?:的[ \t]*)?(?:(?:电影级|高清|写实|国漫|古风|西方|暗黑|奇幻|科幻|半写实|3D|卡通)[ \t]*)*(?:怪物|异兽|妖魔|生物|灵兽|BOSS)(?:(?:单主体)?(?:全身)?主立绘|(?:详细概念|详细|建模)?设定[图板表]|(?:全身|建模)?[三四五六七34567]视图|多视图)(?:[ \t]*[（(](?:cinematic\s+)?(?:creature|monster)\s+(?:hero\s+key\s+art|design|turnaround)(?:\s+sheet)?[）)])?[ \t]*(?:[。！!：:]|(?=\r?\n|$))|[ \t]*(?:16\s*[:：∶]\s*9\s*)?(?:cinematic\s+)?(?:creature|monster)\s+(?:hero\s+key\s+art|design|turnaround)(?:\s+sheet)?[ \t]*(?:[。.!！：:]|(?=\r?\n|$)))/iu;

const monsterLayoutSentenceRe =
  /^(?:[ \t]*\r?\n)?[ \t]*(?:同一连续画面中只呈现这一只完整怪物|采用高质感电影级方向主光|整幅为单一连续构图|怪物的物种结构、肢体数量|从左到右等宽并排展示同一只怪物|画面按 2×2 等分依次呈现同一只怪物|画面严格按 [12] 行 [23] 列|采用 16:9 横幅设定板|采用横向 16:9 怪物详细概念设定板|左侧约三分之一上下叠放|左侧约三分之一展示气势饱满|右侧三分之二并排放置|辅助小图包含同尺度的正面|所有局部拆解必须严格对应|怪物采用自然均衡的中性站姿|采用自然均衡的中性站姿|四肢、触须与双翼略微离开躯干|四肢与附肢略微离开躯干|保持对称或自然中性的基准站姿|双头雕与全身像保持|双头雕与三个全身视图保持|各区域严格保持同一只怪物|各视图保持同一只怪物|各视图保持身份、鳞片|各视图保持解剖结构合理|统一纯浅灰无缝|使用纯色浅灰无缝影棚背景|使用连续的纯浅灰无缝影棚背景)[^。\r\n]*(?:。|(?=\r?\n|$))/u;

export function hasCustomMonsterLayoutWording(text) {
  const sample = String(text || "").trim();
  if (!sample || detectMonsterLayout(sample)) return false;
  return (
    monsterHeadingRe.test(sample) ||
    /(?:怪物(?:全身)?三视图|怪物建模四视图|怪物五视图|怪物详细(?:概念)?设定板|creature\s+design\s+sheet)/iu.test(sample)
  );
}

export function monsterPromptBody(text, options = {}) {
  const targetBackdropMode = options?.targetBackdropMode || "light_studio";
  const raw = String(text || "");
  for (const item of knownMonsterPrefixes) {
    const len = matchPrefixLen(raw, item.block);
    if (len > 0) {
      const rest = raw.slice(len).replace(/^(?:[ \t]*\r?\n){1,2}|^[ \t]+/u, "");
      return sanitizeSubjectBodyForLayout(rest, { targetBackdropMode });
    }
  }
  let body = raw;
  const matched = body.match(monsterHeadingRe)?.[0];
  if (matched) {
    body = body.slice(matched.length);
    while (!/^[ \t]*\r?\n[ \t]*\r?\n/u.test(body)) {
      const part = body.match(monsterLayoutSentenceRe);
      if (!part) break;
      body = body.slice(part[0].length);
    }
    body = body.replace(/^(?:[ \t]*\r?\n){1,2}|^[ \t]+/u, "");
  }
  return sanitizeSubjectBodyForLayout(body, { targetBackdropMode });
}

export function applyMonsterLayout(text, layoutId) {
  const preset = findMonsterLayout(layoutId);
  if (!preset || !String(text || "").trim()) return text;
  const targetBackdropMode = FLEXIBLE_BACKDROP_MONSTER_LAYOUT_IDS.has(preset.id) ? "flexible" : "light_studio";
  const body = monsterPromptBody(text, { targetBackdropMode });
  return body ? `${preset.instruction}\n\n${body}` : preset.instruction;
}
