/**
 * Character facial expression & emotion presets (6 groups × 6 = 36 expressions)
 * for Jingji Prompt Studio, Detail Modals, and CLI.
 * Atlas grid: 6 columns × 6 rows (`./assets/emotion-atlas-36.webp`).
 */

export const EMOTION_ATLAS_SRC = "./assets/emotion-atlas-36.webp";
export const EMOTION_ATLAS_COLS = 6;
export const EMOTION_ATLAS_ROWS = 6;

const RAW_EMOTION_GROUPS = [
  [
    "joy",
    "开心喜悦",
    "Joyful",
    "开心",
    [
      ["smile", "温柔微笑", "Gentle Smile", "眉眼放松，嘴角轻轻上扬，露出自然温柔的笑意。"],
      ["grin", "眯眼欢笑", "Beaming Grin", "双眼笑弯，脸颊抬起，露齿微笑。"],
      ["laugh", "开怀大笑", "Hearty Laugh", "眼睛弯起，嘴巴张开，笑容明朗舒展。"],
      ["pleased", "得意满足", "Pleased Smirk", "眉梢稍扬，嘴角含笑，眼神流露满足感。"],
      ["relieved", "释然轻笑", "Relieved Smile", "眉间舒展，眼神柔和，唇边浮现放松的浅笑。"],
      ["excited", "期待兴奋", "Excited", "眼睛明亮睁大，眉毛上扬，嘴角展开。"],
    ],
  ],
  [
    "shy",
    "害羞温柔",
    "Shy & Soft",
    "害羞",
    [
      ["blush", "羞涩脸红", "Shy Blush", "脸颊泛红，目光轻轻避开，嘴唇微抿。"],
      ["tender", "温柔含情", "Tender Gaze", "目光柔软专注，眉眼舒展，嘴角轻扬。"],
      ["bashful", "低眸害羞", "Bashful Downcast", "眼帘微垂，脸颊泛红，带着克制的浅笑。"],
      ["wink", "俏皮眨眼", "Playful Wink", "轻闭一只眼，另一只眼明亮，唇边带着俏皮笑意。"],
      ["coy", "含蓄浅笑", "Coy Smile", "目光略带羞意，嘴角收敛上扬，神情含蓄。"],
      ["grateful", "感激微笑", "Grateful Smile", "眼神真诚柔和，面部放松，带着温暖的微笑。"],
    ],
  ],
  [
    "sad",
    "难过委屈",
    "Sad & Tender",
    "委屈",
    [
      ["hurt", "受伤委屈", "Hurt & Pouting", "内眉微抬，眼眶含泪，嘴角轻轻下垂。"],
      ["teary", "强忍眼泪", "Holding Back Tears", "眼眶湿润，嘴唇紧抿，努力维持平静。"],
      ["cry", "难过落泪", "Crying", "眉头收紧，泪水滑落脸颊，嘴唇微张颤抖。"],
      ["disappointed", "失落低眸", "Disappointed", "眼帘下垂，眉间松散，嘴角低落。"],
      ["wistful", "落寞惆怅", "Wistful", "目光黯淡而悠远，眉梢轻垂，神情若有所失。"],
      ["grief", "悲伤哽咽", "Grief", "眉心向上收拢，眼中含泪，嘴唇微颤。"],
    ],
  ],
  [
    "angry",
    "生气不满",
    "Fierce & Cool",
    "不满",
    [
      ["irritated", "克制不悦", "Irritated", "眉间轻皱，嘴唇收紧，眼神透出不耐烦。"],
      ["anger", "皱眉生气", "Angry Frown", "眉头下压，双眼直视，嘴角绷紧。"],
      ["furious", "咬牙愤怒", "Furious", "双眉紧锁，眼神凌厉，咬紧牙齿。"],
      ["contempt", "轻蔑冷笑", "Cold Smirk", "一侧嘴角上挑，双眼微眯，神情带着轻蔑。"],
      ["resentful", "不满侧目", "Side-Eye Pout", "眉头皱起，目光偏向一侧，嘴唇紧抿。"],
      ["defiant", "倔强不服", "Defiant", "眼神坚定，眉间收紧，嘴角下压而不退让。"],
    ],
  ],
  [
    "surprised",
    "惊讶紧张",
    "Surprised",
    "惊讶",
    [
      ["surprise", "惊讶微张嘴", "Mild Surprise", "双眉扬起，眼睛睁大，嘴巴微微张开。"],
      ["shock", "震惊失语", "Shocked", "眼睛明显睁大，眉毛高抬，嘴巴张开。"],
      ["fear", "害怕不安", "Fearful", "眉心上提，眼睛紧张睁大，嘴唇不安地微张。"],
      ["anxious", "担忧焦虑", "Anxious", "眉心微皱，目光犹疑，嘴唇轻轻抿紧。"],
      ["startled", "突然受惊", "Startled", "眼睑骤然张开，眉毛扬起，嘴唇紧张张开。"],
      ["hesitant", "犹豫忐忑", "Hesitant", "视线轻轻偏移，眉间微蹙，嘴角显得迟疑。"],
    ],
  ],
  [
    "calm",
    "思考平静",
    "Calm & Poised",
    "平静",
    [
      ["thoughtful", "认真思索", "Thoughtful", "眉头轻拧，目光专注，嘴唇自然收拢。"],
      ["skeptical", "怀疑审视", "Skeptical", "一侧眉毛微挑，目光审视，嘴角略微收紧。"],
      ["confused", "疑惑不解", "Confused", "眉间轻皱，双眼带着疑问，嘴唇微张。"],
      ["focused", "坚定专注", "Focused", "目光集中，眉眼有力，双唇平稳闭合。"],
      ["neutral", "平静自然", "Neutral Calm", "眉眼和嘴角自然放松，保持平和中性的表情。"],
      ["cool", "冷淡疏离", "Aloof & Cool", "眼帘稍低，嘴角平直，神情克制冷静。"],
    ],
  ],
];

export const EMOTION_GROUPS = Object.freeze(
  RAW_EMOTION_GROUPS.map(([id, labelZh, labelEn, badgeZh, entries], row) =>
    Object.freeze({
      id,
      labelZh,
      labelEn,
      badgeZh,
      row,
      items: Object.freeze(
        entries.map(([eid, eZh, eEn, description], column) => {
          const order = `E${String(row * EMOTION_ATLAS_COLS + column + 1).padStart(2, "0")}`;
          return Object.freeze({
            id: eid,
            order,
            code: order,
            labelZh: eZh,
            labelEn: eEn,
            description,
            groupId: id,
            groupLabelZh: labelZh,
            groupLabelEn: labelEn,
            groupBadgeZh: badgeZh,
            row,
            column,
            atlasSrc: EMOTION_ATLAS_SRC,
            atlasCols: EMOTION_ATLAS_COLS,
            atlasRows: EMOTION_ATLAS_ROWS,
          });
        })
      ),
    })
  )
);

export const EMOTION_PRESETS = Object.freeze(EMOTION_GROUPS.flatMap((group) => group.items));

export const NO_EXPRESSION_PRESET = Object.freeze({
  id: "no-expression",
  order: "E00",
  code: "E00",
  labelZh: "无表情",
  labelEn: "No Expression",
  summaryZh: "清除正文与配方残留表情词，统一保持平静放松的中性基准神情",
  summaryEn: "Strip residual inline expressions and enforce a calm, neutral baseline expression",
  description: "面部神情完全平静放松，眉眼自然平视、双唇轻合无刻意情绪动作，保持标准中性基准神情。",
  groupId: "base",
  groupLabelZh: "中性基准",
  groupLabelEn: "Neutral Base",
  groupBadgeZh: "基准",
  isNoExpression: true,
  row: -1,
  column: -1,
  atlasSrc: "",
  atlasCols: EMOTION_ATLAS_COLS,
  atlasRows: EMOTION_ATLAS_ROWS,
});

const NO_EXPRESSION_ALIASES = new Set([
  "no-expression",
  "e00",
  "无表情",
  "无表情（中性基准）",
  "中性基准",
  "基准无表情",
  "expressionless",
  "no expression",
]);

// Curated popular micro-expressions for Step 2 collapsed row (9 sleek cards = 1 full desktop row; 36 ÷ 9 = 4 exact rows)
export const QUICK_EMOTION_IDS = Object.freeze([
  "smile",
  "laugh",
  "blush",
  "wink",
  "tender",
  "teary",
  "contempt",
  "thoughtful",
  "cool",
]);

// High-aesthetic rotation order for batch generation (`emotionId === "rotate"`):
// interleaves groups so a 4-card batch gets 4 visually distinct, compelling expressions.
const ROTATE_EMOTION_ORDER = Object.freeze([
  "smile",
  "blush",
  "contempt",
  "wink",
  "tender",
  "teary",
  "wistful",
  "defiant",
  "thoughtful",
  "bashful",
  "pleased",
  "hurt",
  "coy",
  "skeptical",
  "relieved",
  "resentful",
  "cool",
  "excited",
  "surprise",
  "focused",
  "disappointed",
  "irritated",
  "hesitant",
  "neutral",
  "grin",
  "grateful",
  "confused",
  "anxious",
  "anger",
  "cry",
  "laugh",
  "fear",
  "startled",
  "grief",
  "furious",
  "shock",
]);

const EMOTION_BY_ID = new Map(EMOTION_PRESETS.map((item) => [item.id, item]));
const EMOTION_BY_ORDER = new Map(EMOTION_PRESETS.map((item) => [item.order.toLowerCase(), item]));

export function findEmotion(idOrQuery) {
  const raw = String(idOrQuery || "").trim();
  if (!raw || raw === "rotate") return null;
  const low = raw.toLowerCase();
  if (NO_EXPRESSION_ALIASES.has(low)) return NO_EXPRESSION_PRESET;
  if (EMOTION_BY_ID.has(low)) return EMOTION_BY_ID.get(low);
  if (EMOTION_BY_ORDER.has(low)) return EMOTION_BY_ORDER.get(low);
  return (
    EMOTION_PRESETS.find(
      (item) =>
        item.labelZh === raw ||
        item.labelEn.toLowerCase() === low ||
        item.labelZh.includes(raw) ||
        item.labelEn.toLowerCase().includes(low)
    ) || null
  );
}

export function resolveEmotionForCard({ emotionId = "", index = 0 } = {}) {
  const clean = String(emotionId || "").trim();
  if (!clean) return null;
  if (clean === "rotate") {
    const pickId = ROTATE_EMOTION_ORDER[Math.abs(Number(index) || 0) % ROTATE_EMOTION_ORDER.length];
    return EMOTION_BY_ID.get(pickId) || EMOTION_PRESETS[0];
  }
  return findEmotion(clean);
}

const EMOTION_LAYOUT_ALIASES = Object.freeze({
  three: "character-three",
  four: "character-sheet",
  sheet: "character-breakdown",
});

const LEFT_CLOSEUP_TURNAROUND_LAYOUTS = new Set([
  "character-sheet",
  "character-face-three-quarter",
  "character-bust",
  "character-bust-three-quarter",
]);

const MULTI_CLOSEUP_HEADLESS_LAYOUTS = new Set([
  "character-five-profile",
  "character-six",
  "character-seven",
]);

const TURNAROUND_ONLY_LAYOUTS = new Set([
  "character-three",
  "meshy-four",
]);

export function inferCharacterLayoutIdFromPrompt(text) {
  const raw = String(text || "").trim();
  if (!raw) return "";
  const breakIdx = raw.indexOf("\n\n");
  const head = (breakIdx > 0 ? raw.slice(0, breakIdx) : raw.split(/\r?\n/u).slice(0, 3).join("\n")).trim();
  if (!head) return "";
  if (/典藏全案设定集|Collector Character Design Sheet/i.test(head)) return "character-collector-bible";
  if (/电影级角色(?:氛围)?全身主立绘|Cinematic Hero Key Art|AAA Hero Character Key Visual/i.test(head)) {
    return "character-hero-poster";
  }
  if (/角色详细设定板|在旁侧单列从本角色取出的|character design sheet/i.test(head)) return "character-breakdown";
  if (/角色七视图|左半幅按\s*2×2\s*排列|左半幅的四张面部特写/u.test(head)) return "character-seven";
  if (/角色六视图|上排依次为正脸|上排从左到右为正脸/u.test(head)) return "character-six";
  if (/角色五视图|左列上下叠放同倍率/u.test(head)) return "character-five-profile";
  if (/2×2\s*等分人物四视图|按\s*2\s*行\s*2\s*列平均分为\s*4\s*个/u.test(head)) return "meshy-four";
  if (/角色全身三视图|角色三视图|按\s*1\s*行\s*3\s*列平均分为\s*3\s*个/u.test(head)) return "character-three";
  if (/45°\s*正侧上半身特写/u.test(head)) return "character-bust-three-quarter";
  if (/正面上半身特写/u.test(head)) return "character-bust";
  if (/朝画面右方转\s*45°\s*的正侧脸特写/u.test(head)) return "character-face-three-quarter";
  if (/角色四视图|左侧约三分之一为面部特写|左侧正脸/u.test(head)) return "character-sheet";
  return "";
}

export function resolveEmotionLayoutScope(layoutId = "") {
  const raw = String(layoutId || "").trim();
  const resolved = EMOTION_LAYOUT_ALIASES[raw] || raw;
  if (LEFT_CLOSEUP_TURNAROUND_LAYOUTS.has(resolved)) {
    return {
      key: "left-closeup-only",
      layoutId: resolved,
      promptSuffix:
        "仅应用于左侧放大特写人物的面部表情；右侧正面、侧面与背面全身三视图保持平静自然的中性神情，以确保五官结构与三视图基准稳定。",
      blueprintHint:
        "仅在左侧放大特写人物中呈现该微表情，右侧正面、侧面与背面全身三视图保持平静自然的中性神情",
    };
  }
  if (resolved === "character-breakdown") {
    return {
      key: "breakdown-closeup-only",
      layoutId: resolved,
      promptSuffix:
        "仅应用于人物面部特写视图；同尺度的正面、侧面与背面全身像保持平静自然的中性神情，以确保设定板五官基准稳定。",
      blueprintHint:
        "仅在人物面部特写视图中呈现该微表情，同尺度的正面、侧面与背面全身像保持平静自然的中性神情",
    };
  }
  if (MULTI_CLOSEUP_HEADLESS_LAYOUTS.has(resolved)) {
    return {
      key: "multi-closeup-only",
      layoutId: resolved,
      promptSuffix: "仅应用于各面部特写视图并保持一致的自然微表情，不改变颈下穿搭与背面视图结构。",
      blueprintHint: "仅在各角度面部特写视图中呈现一致的自然微表情，不改变颈下穿搭与背面视图结构",
    };
  }
  if (resolved === "character-collector-bible") {
    return {
      key: "collector-hero-only",
      layoutId: resolved,
      promptSuffix:
        "仅应用于左栏氛围主立绘的人物面部神情；右栏全身三视图保持平静自然的中性神情，下方三种表情特写仍保留各自独立的情绪变化。",
      blueprintHint:
        "仅在左栏氛围主立绘中呈现该微表情，右栏全身三视图保持平静自然中性，且保留下方三种表情特写的多表情变化",
    };
  }
  if (resolved === "character-hero-poster") {
    return {
      key: "single-hero",
      layoutId: resolved,
      promptSuffix: "应用于单人全身主立绘的人物面部神情，与整体光影氛围和自然体态呼应。",
      blueprintHint: "自然呈现在单人全身主立绘的人物面部神情中，与整体光影氛围和体态呼应",
    };
  }
  if (TURNAROUND_ONLY_LAYOUTS.has(resolved)) {
    return {
      key: "turnaround-front-only",
      layoutId: resolved,
      promptSuffix: "应用于全身正面视图的人物面部神情，其余角度自然延续且不过度夸张变形，确保人物五官结构稳定。",
      blueprintHint: "自然呈现在全身正面视图的人物面部神情中，其余角度自然收敛且保持五官结构稳定",
    };
  }
  return {
    key: "generic-closeup-first",
    layoutId: "",
    promptSuffix: "若画面包含面部特写与全身三视图，仅应用于面部特写，全身三视图保持平静自然的中性神情。",
    blueprintHint: "若版面包含面部特写与全身三视图，请仅在面部特写中呈现该微表情，全身三视图保持平静自然的中性神情",
  };
}

export function formatEmotionPromptLine(preset, options = {}) {
  if (!preset) return "";
  const layoutId = typeof options === "string" ? options : options?.layoutId || "";
  const scope = resolveEmotionLayoutScope(layoutId);
  if (preset.isNoExpression) {
    let neutralSuffix =
      "画面人物统一保持平静自然的中性基准神情，不带微笑、眨眼、落泪或夸张情绪。";
    if (scope.key === "left-closeup-only" || scope.key === "breakdown-closeup-only") {
      neutralSuffix =
        "面部特写与全身三视图统一保持平静自然的中性基准神情，不带微笑、眨眼、落泪或夸张情绪。";
    } else if (scope.key === "multi-closeup-only") {
      neutralSuffix =
        "各面部特写视图统一保持平静自然的中性基准神情，不带微笑、眨眼、落泪或夸张情绪，不改变颈下穿搭与背面视图结构。";
    } else if (scope.key === "collector-hero-only") {
      neutralSuffix =
        "左栏氛围主立绘与右栏全身三视图统一保持平静自然的中性基准神情，不带刻意情绪动作，仅下方三种表情特写保留独立变化。";
    } else if (scope.key === "single-hero") {
      neutralSuffix =
        "单人全身主立绘保持平静自然的中性基准神情，不带微笑、眨眼、落泪或夸张情绪。";
    } else if (scope.key === "turnaround-front-only") {
      neutralSuffix =
        "各全身视图统一保持平静自然的中性基准神情，不带微笑、眨眼、落泪或夸张情绪，确保建模与设定基准稳定。";
    }
    return `面部表情与情绪（${preset.labelZh}）：${preset.description}${neutralSuffix}`;
  }
  return `面部表情与情绪（${preset.labelZh}）：${preset.description}${scope.promptSuffix}`;
}

const EMOTION_LINE_RE =
  /^(?:面部表情与情绪|面部神情与情绪|人物表情与情绪|人物神情与情绪|表情与情绪|神情与情绪|表情情绪|面部表情|面部神情|人物表情|人物神情)(?:[（(][^）)\r\n]{1,80}[）)])?[：:].*$/u;

const EMOTION_LABELS_LONGEST_FIRST = Object.freeze(
  [...EMOTION_PRESETS].sort((a, b) => b.labelZh.length - a.labelZh.length)
);

const ALL_KNOWN_EMOTIONS_LONGEST_FIRST = Object.freeze(
  [NO_EXPRESSION_PRESET, ...EMOTION_PRESETS].sort((a, b) => b.labelZh.length - a.labelZh.length)
);

const INLINE_ACTION_EMOTION_PRESETS = Object.freeze(
  EMOTION_PRESETS.filter((p) => p.id !== "neutral" && p.id !== "focused" && p.id !== "cool")
);

const INLINE_EXPLICIT_EMOTION_LABELS_PATTERN = INLINE_ACTION_EMOTION_PRESETS.map((p) =>
  p.labelZh.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
)
  .sort((a, b) => b.length - a.length)
  .join("|");

const INLINE_EXPLICIT_EMOTION_RE = new RegExp(
  `(?:她|他|人物|角色)?(?:正|正在|微微|轻轻)?(${INLINE_EXPLICIT_EMOTION_LABELS_PATTERN})(?=[：:，。；;\\s]|$)`,
  "u"
);

const LAYOUT_LINE_HINT_RE =
  /(?:视图|立绘|定妆|概念设定|设定图|设定板|海报|特写|半身|全身|横版|竖版|16:9|9:16|2:3|3:4|1:1)/u;

const CONFLICTING_INLINE_EXPRESSION_RES = [
  // Legacy poker-face / frozen-expression clauses
  /眼神微蒙清冷发呆[、，]?双唇轻合微启绝不微笑[，、；;]?/gu,
  /清冷发呆[、，]?双唇轻合微启绝不微笑[，、；;]?/gu,
  /双唇轻合微启绝不微笑[，、；;]?/gu,
  /面无表情空洞疏离平视镜头[，、；;]?/gu,
  /面无表情空洞疏离[，、；;]?/gu,
  /面无表情冷漠疏离[，、；;]?/gu,
  /保持面无表情[，、；;]?/gu,
  /面无表情[，、；;]?/gu,
  /绝不微笑[，、；;]?/gu,
  /神情空灵安静[，、；;]?/gu,
  // Inline AI-drafted expression lead-ins (e.g. "她正俏皮眨眼：轻闭左眼，右眼明亮有神，")
  new RegExp(
    `(?:她|他|人物|角色)?(?:正|正在|微微|轻轻)?(?:${INLINE_EXPLICIT_EMOTION_LABELS_PATTERN})(?:[：:][^，。！？!?；;\\r\\n]{0,36})?[，、；;]?`,
    "gu"
  ),
  // Wink / eye-closing sub-clauses
  /(?:轻轻|微)?闭(?:着|起|上)?(?:左眼|右眼|一只眼)[，、；;]?/gu,
  /(?:另)?(?:一只眼|左眼|右眼)明亮(?:有神)?[，、；;]?/gu,
  // Tear / crying sub-clauses (e.g. "眼眶微红却强忍泪意", "湿润眼尾压着将落未落的泪", "强忍泪意使下眼睑泛出淡红")
  /[^，、。！？!?；;\r\n]{0,14}(?:强忍泪意|强忍眼泪|眼眶含泪|眼中含泪|泪水滑落|难过落泪|将落未落的泪|泪光闪烁|眼眶微红|悲伤哽咽)[^，、。！？!?；;\r\n]{0,14}[，、；;]?/gu,
  // Longer specific mouth/eye smile clauses FIRST (before shorter modifier clauses)
  /[^，、。！？!?；;\r\n]{0,10}(?:嘴角|唇角|唇边|双唇)(?:微微|轻轻|略微|收敛|含笑|轻扬|微扬|上扬|上挑|下垂|下压|展开|弯起|噙着|带着|带|含|浮现|勾起|挂着|绷紧)[^，、。！？!?；;\r\n]{0,16}[，、；;]?/gu,
  /双眸微垂时带[^，、。！？!?；;\r\n]{0,10}笑意[，、；;]?/gu,
  /(?:像|仿佛|似)含着[^，、。！？!?；;\r\n]{0,14}的笑[，、；;]?/gu,
  /(?:与|带|带着|含|含着|微含|露|露出|噙着|浮现|透出|挂着)(?:一抹|一丝|一点)?[^，、。！？!?；;\r\n]{0,14}(?:笑意|浅笑|微笑|冷笑|轻笑|大笑|笑容|的笑)[，、；;]?/gu,
  /微笑极浅[^，、。！？!?；;\r\n]{0,10}[，、；;]?/gu,
  // Full standalone lip-tension clauses vs inline suffix modifiers (preserve comma when stripping suffix like "唇峰柔润而紧抿，")
  /[，、；;]?(?:嘴唇|双唇)(?:紧抿|微抿|微张颤抖|不安地微张|紧张张开)[，、；;]?/gu,
  /(?:而|却)(?:紧抿|微抿)/gu,
  // Frown / anger / shock / blush sub-clauses
  // Frozen-mouth guards that contradict open-mouth emotions (e.g. "双唇自然轻闭绝不张嘴露缝")
  /[，、；;]?绝不(?:张嘴露缝|张嘴|露齿)(?=[，、；;。！？!?]|$)/gu,
  /(?:咬紧牙齿|双眉紧锁|眉头(?:紧锁|收紧|下压|皱起|轻拧|微皱|微蹙)|内眉微抬|眉心(?:上提|微皱|微蹙|向上收拢))[，、；;]?/gu,
  /(?:脸颊泛红|嘴巴(?:微微)?张开|神情(?:温柔克制|冷傲|冷漠|疏离|轻蔑|委屈|悲伤|愤怒|惊恐|含蓄|若有所失|不耐烦|迟疑|克制冷静|带着轻蔑))[，、；;]?/gu,
];

/**
 * Detect an existing character emotion preset from an explicit emotion/expression line in a prompt,
 * with a targeted fallback for legacy AI-drafted inline expression lead-ins (e.g. "她正俏皮眨眼：...").
 */
export function detectCharacterEmotion(text) {
  const raw = String(text || "").trim();
  if (!raw) return null;
  const lines = raw.split(/\r?\n/u);
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const line = lines[i].trim();
    if (!line || !EMOTION_LINE_RE.test(line)) continue;
    const parenMatch = line.match(
      /^(?:面部表情与情绪|面部神情与情绪|人物表情与情绪|人物神情与情绪|表情与情绪|神情与情绪|表情情绪|面部表情|面部神情|人物表情|人物神情)[（(]([^）)\r\n]{1,24})[）)][：:]/u
    );
    if (parenMatch?.[1]) {
      const hit = findEmotion(parenMatch[1]);
      if (hit) return hit;
    }
    const bracketMatches = line.matchAll(/[【\[]([^】\]\r\n]{1,24})[】\]]/gu);
    for (const bm of bracketMatches) {
      if (bm?.[1]) {
        const hit = findEmotion(bm[1]);
        if (hit) return hit;
      }
    }
    const lowLine = line.toLowerCase();
    for (const preset of ALL_KNOWN_EMOTIONS_LONGEST_FIRST) {
      if (line.includes(preset.labelZh) || lowLine.includes(preset.labelEn.toLowerCase())) {
        return preset;
      }
    }
  }
  const inlineHit = raw.match(INLINE_EXPLICIT_EMOTION_RE);
  if (inlineHit?.[1]) {
    return findEmotion(inlineHit[1]);
  }
  return null;
}

/**
 * Clean legacy poker-face clauses, recipe mood words (e.g. "厌世脸"), and inline AI-drafted
 * expression clauses while preserving bone structure, eye color, hair, makeup, and clothing.
 */
export function stripConflictingInlineExpression(text) {
  let out = String(text || "");
  if (!out) return "";
  out = out.replace(/厌世脸/gu, "面容");
  out = out.replace(/眼神(?:清冷孤傲|冷漠疏离|冷峻疏离|高冷疏离)/gu, "眼神清澈");
  for (const re of CONFLICTING_INLINE_EXPRESSION_RES) {
    out = out.replace(re, "");
  }
  return out
    .replace(/([：:])[，、；;]+/gu, "$1")
    .replace(/([。！？!?])[，、；;]+/gu, "$1")
    .replace(/(^|\n)[ \t]*[，、；;]+/gu, "$1")
    .replace(/[，、]{2,}/gu, "，")
    .replace(/[，、]?(?:嘴角|唇角|唇边)(?=[，、；;。！？!?]|$)/gu, "")
    .replace(/[，、；;]+([。！？!?])/gu, "$1")
    .replace(/(?:^|[。！？!?\n])[ \t]*(?:她|他)(?:正|正在)?[。！？!?]/gu, (m) =>
      m.startsWith("\n") ? "\n" : m.startsWith("。") ? "。" : ""
    )
    .replace(/。{2,}/gu, "。")
    .trim();
}

/**
 * Strip previously injected or legacy standalone emotion directive line(s) so switching emotions is idempotent and lossless.
 */
export function stripCharacterEmotionDirective(text) {
  const raw = String(text || "").trim();
  if (!raw) return "";
  const kept = raw
    .split(/\r?\n/u)
    .filter((line) => !EMOTION_LINE_RE.test(line.trim()));
  return kept.join("\n").replace(/\n{3,}/gu, "\n\n").trim();
}

/**
 * Clear both standalone emotion directives and residual inline expression clauses (used by "Clear Emotion").
 */
export function clearCharacterEmotionCompletely(text) {
  const stripped = stripCharacterEmotionDirective(text);
  if (!stripped) return "";
  return stripConflictingInlineExpression(stripped);
}

/**
 * Losslessly apply or clear a character emotion directive on a prompt string.
 * Places the emotion directive right after the opening view-layout paragraph so image models attend to it immediately,
 * automatically tailoring the view scope clause (e.g. left close-up only on R02-R05) to the active character layout.
 */
export function applyCharacterEmotion(text, emotionId, options = {}) {
  const cleanBase = stripCharacterEmotionDirective(text);
  if (!cleanBase) return "";
  const cleanId = String(emotionId || "").trim();
  if (!cleanId) return cleanBase;
  if (cleanId === "__clear__") return stripConflictingInlineExpression(cleanBase);
  const preset = findEmotion(cleanId);
  if (!preset) return cleanBase;

  const explicitLayoutId = typeof options === "string" ? options : options?.layoutId || "";
  const resolvedLayoutId = explicitLayoutId || inferCharacterLayoutIdFromPrompt(cleanBase);
  const prepared = stripConflictingInlineExpression(cleanBase);
  const line = formatEmotionPromptLine(preset, { layoutId: resolvedLayoutId });

  const paraBreakIdx = prepared.indexOf("\n\n");
  if (paraBreakIdx > 0) {
    const firstPara = prepared.slice(0, paraBreakIdx);
    const rest = prepared.slice(paraBreakIdx + 2);
    return `${firstPara}\n\n${line}\n${rest}`;
  }

  const lines = prepared.split(/\r?\n/u);
  if (lines.length > 1) {
    let insertAfterIdx = 0;
    const scanLimit = Math.min(3, lines.length);
    for (let i = 0; i < scanLimit; i += 1) {
      if (LAYOUT_LINE_HINT_RE.test(lines[i])) {
        insertAfterIdx = i;
      }
    }
    const next = [...lines];
    next.splice(insertAfterIdx + 1, 0, line);
    return next.join("\n");
  }

  return `${prepared}\n${line}`;
}

/**
 * If a title contains a bracketed known emotion tag such as `【认真思索】`, update or remove it
 * when the user switches emotions so newly generated tasks never carry a stale emotion label in their title.
 */
export function syncTitleEmotionSuffix(title, nextEmotionId = "") {
  const raw = String(title || "").trim();
  if (!raw) return "";
  const rawPreset = nextEmotionId && nextEmotionId !== "__clear__" ? findEmotion(nextEmotionId) : null;
  const nextPreset = rawPreset && !rawPreset.isNoExpression ? rawPreset : null;
  let updated = raw;
  let replaced = false;
  for (const preset of ALL_KNOWN_EMOTIONS_LONGEST_FIRST) {
    const token = `【${preset.labelZh}】`;
    if (updated.includes(token)) {
      updated = updated.replace(token, nextPreset ? `【${nextPreset.labelZh}】` : "").trim();
      replaced = true;
      break;
    }
  }
  return replaced ? updated.replace(/\s{2,}/g, " ").trim() : raw;
}

/**
 * Compute CSS background-position percentage for a sprite cell in the 6x6 emotion atlas.
 */
export function emotionAtlasBgPosition(preset) {
  const cols = Math.max(2, Number(preset?.atlasCols || EMOTION_ATLAS_COLS));
  const rows = Math.max(2, Number(preset?.atlasRows || EMOTION_ATLAS_ROWS));
  const col = Math.max(0, Math.min(cols - 1, Number(preset?.column || 0)));
  const row = Math.max(0, Math.min(rows - 1, Number(preset?.row || 0)));
  const xPct = (col / (cols - 1)) * 100;
  const yPct = (row / (rows - 1)) * 100;
  return `${xPct.toFixed(2)}% ${yPct.toFixed(2)}%`;
}
