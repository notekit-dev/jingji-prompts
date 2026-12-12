/**
 * Shared layout-conflict sanitizer for subject prompt bodies (character & monster).
 * Ensures that switching between any multiview/turnaround/sheet/hero layout cleanly
 * removes stale layout headers, aspect ratios, artbook/divider/bilingual framing,
 * panel-breakdown clauses, and contradictory background directives while preserving
 * 100% of the subject's identity, anatomy, hair, costume, accessories, palette, and craft.
 */

const LEADING_LAYOUT_CODE_RE =
  /^(?:[【\[]\s*(?:[RMSP]?\d{1,2})\s*[·・:：\-\s]*[^】\]]{1,28}[】\]]|(?:[RMSP]?\d{1,2})\s*[·・]\s*(?:典藏全案设定集|电影级氛围主立绘|电影级怪物主立绘|电影级全景空镜|四机位空间设定板|昼夜四态氛围板|场景详细概念设定板|孤品主视觉特写|道具标准三视图|双态对比＋多角度|道具详细资产设定板|角色详细设定板|怪物详细设定板|怪物全身三视图|怪物建模四视图|双头雕特写＋三视图|正脸特写＋三视图|标准三视图|全身三视图|人物四视图|紧凑多角度四视图|二特写＋三视图|三特写＋三视图|4\s*特写＋三视图|45°\s*正侧脸特写＋三视图|正面上半身特写＋三视图|45°\s*正侧上半身特写＋三视图))[，,。；;：:\s]*/iu;

const INLINE_PANEL_LABEL_PREFIX_RE =
  /^(?:左(?:侧|栏)?(?:主立体图|主视觉|主立绘|全身主图)|主视图|主体设定|正面主图)[：:]\s*/u;

// Guard: never drop a clause/sentence that carries core subject/outfit/anatomy descriptions
// (unless it is explicitly a layout panel breakdown like "三视图展示斗篷层次" or "右栏三视图：...").
const SUBJECT_CORE_GUARD_RE =
  /(?:原创造型|角色定位|角色原创设定|人物为|主角是|身穿|上身穿|下身穿|她穿|他穿|身着|发型为|服装为|配饰为|妆容|主色盘|主色(?:为|以|青|黑|白|红|蓝|紫|绿|金|银)|配色(?:为|以|黑|青|白|红|蓝|紫)|鹅蛋脸|瓜子脸|头身比|长发|短发|马尾|发髻|发冠|长裙|短衫|长袍|战衣|斗篷|剑鞘|四足|巨型飞翼|头骨|鳞片|翼膜|骨刺|獠牙)/u;

// Standalone sentence-level panel breakdowns that can always be dropped wholesale.
const PANEL_BREAKDOWN_SENTENCE_START_RE =
  /^(?:版面(?:中|采用|排版|布局|分区|呈现|安排|设计)|版式(?:安排|布局|分区|呈现|采用|设计)|右栏(?:三视图|四视图|五视图|顶部|下方|分区|为|依次)|右侧(?:与下方|三分之二|并排|从左到右|按|分区|三视图|四视图)|左栏(?:占|为|上方|下方|顶部|三分之一)|左侧(?:约三分之一|下方|上三分之二|并排|主立绘|全身主图|主图)|左主立绘|(?:上|中|下)半部|中部(?:用|为|两行)|下方(?:工艺|细节|特写|并排|展示)|(?:最)?底(?:部|栏)(?:并排|细节格|右侧|依次|展示)|辅助小图(?:包括|包含)|各(?:视图|分区|区域|图块)(?:保持|采用|均|严格保持)|所有(?:图块|局部拆解|区域)(?:使用|必须|均)|画面(?:左[边侧列]|右[边侧列]|从左到右|布局|包含|严格按|平均分为|采用)|整张图(?:只呈现|共|仅)|(?:三|四|五|六|七|两)个(?:角度|视角|视图|方向|身体视图)(?:共用|沿用|保持|先按|均)|全身(?:像|视图)(?:等高|头顶|从头顶|使用正交)|(?:左|右)半幅按|上排(?:依次为|从左到右|为)|下排(?:从左到右|为))/u;

const PANEL_BREAKDOWN_KEYWORD_RE =
  /(?:主立绘|主视图|三视图|四视图|五视图|六视图|七视图|多视图|细节格|细节区|工艺细节|特写|近景|全身|正身|左侧身|背身|正面|侧面|背面|灰模|线框|解剖版|材质拆解|鞋底|等高|对齐|正交|并排|宫格|留白|裁切|分栏|分隔线|色卡|姿态小稿|动态姿势|视角|角度|保持[^。]{0,16}一致|同一(?:人物|只怪物|张脸))/u;

const TRAILING_LAYOUT_SUFFIX_RE =
  /(?:立绘主视觉\s*[+＋]\s*(?:正侧背)?(?:三视图|四视图|五视图|六视图|七视图|多视图)(?:\s*[+＋]\s*(?:工艺细节分区|材质工艺页|服装工艺|细节拆解))?|(?:主立绘|正侧背)?\s*[+＋]\s*(?:三视图|四视图|五视图|六视图|七视图)(?:\s*[+＋]\s*[^，,；;。]{2,16})?)$/u;

const STANDALONE_BACKDROP_LINE_RE = /^展示底调与(?:光影|氛围)[：:]/u;

// Clause-level patterns (inside comma / semicolon runs) that are purely layout/framing/ratio/text directives.
const PURE_LAYOUT_CLAUSE_RE = new RegExp(
  [
    // Explicit layout code + name
    "^[【\\[]?(?:[RM]?\\d{1,2})\\s*[·・]\\s*[^，,；;。]{1,28}[】\\]]?$",
    // Aspect ratio + sheet/book/layout descriptor
    "^(?:横向|竖向|横版|竖版|方形)?\\s*(?:16\\s*[:：]\\s*9|2\\s*[:：]\\s*3|1\\s*[:：]\\s*1)\\s*(?:竖版|横版|横向|竖向|方形)?(?:画册(?:封面式版面|式角色总览页|式版面|装帧)?|角色(?:典藏全案)?设定[集板图页]|怪物(?:详细概念)?设定[集板图页]|立绘(?:海报)?|多视图|三视图|四视图|五视图|六视图|七视图|封面式版面).*$",
    // Sheet / book framing phrases
    "^(?:高端|专业|典藏级?|整体专业)?(?:角色|怪物)?(?:典藏全案)?设定[集板图页](?:质感)?$",
    "^(?:角色|人物|怪物)?(?:立绘主视觉\\s*[+＋]\\s*)?(?:三视图|四视图|五视图|六视图|七视图|多视图)(?:设定页)?(?:\\s*[+＋]\\s*(?:材质工艺页|工艺细节分区|细节拆解))?$",
    "^(?:材质工艺页|工艺细节分区|角色总览页|画册式严谨构图|画册封面式版面|画册式装帧|典雅东方古卷装帧气质)$",
    "^(?:极具?\\s*)?(?:3A\\s*)?(?:概念)?典藏画册质感$",
    "^(?:各分区采用)?(?:极细(?:\\s*1px\\s*)?灰金|灰金极细(?:\\s*1px\\s*)?)分[栏隔]线?(?:与克制中英双语编排)?$",
    "^(?:克制)?(?:中英)?双语(?:注释|排版|编排|标注|设定标注|栏目标题)$",
    "^双语设定标注$",
    "^无(?:文字|编号|水印|分隔线|相框线|框线)(?:标注|或分隔线|或水印)?$",
    // Panel-specific breakdown clauses inside comma/semicolon chains
    "^(?:版面中)?(?:主视图|三视图|四视图|五视图|六视图|七视图|右栏三视图|左栏|底部细节格|局部细节格|细节展示|服装拆解|材质参考|动作参考|模型参考)(?:突出|展示|排列|排布|包含|呈现|为|是|：|:).*$",
    "^并设[一二三四五六七八九十\\d]+格材质拆解特写.*$",
    "^(?:正视|俯视|侧视)(?:、(?:正视|俯视|侧视|背视))+灰模线框解剖版.*$",
    "^侧面突出[^，,；;。]{2,28}$",
  ].join("|"),
  "iu"
);

// Trailing artbook coda clauses that should be dropped when immediately following a stripped layout/panel clause.
const LAYOUT_CODA_CLAUSE_RE =
  /^(?:整体(?:专业)?(?:设定集|画册|典藏)质感|精确、克制、典藏级|典藏级|专业设定集质感)$/u;

// Flat studio neutral background clauses (redundant on light turnarounds, conflicting on cinematic/collector sheets).
const LIGHT_STUDIO_BG_CLAUSE_RE =
  /^(?:(?:使用|统一)?(?:连续的)?(?:纯色?|纯净)?浅灰(?:色)?(?:纯色|无缝)?(?:商业)?(?:影棚)?背景|统一浅色背景(?:与柔光)?|地面仅留自然淡灰接触影|无杂物干扰)$/u;

// Dark / ink / parchment / noir backdrop clauses that conflict with light-studio turnarounds (R01-R09, M02-M05).
const DARK_OR_THEMED_BG_CLAUSE_RE = new RegExp(
  [
    "^(?:背景为)?深(?:墨黑|炭黑|炭靛|靛黑)[^，,；;。]{0,20}(?:底色|背景|暗底|不死黑|映画)$",
    "^(?:背景为)?暗墨底色[^，,；;。]{0,20}$",
    "^(?:隐约)?(?:流动)?墨烟暗纹(?:流动)?$",
    "^暗部(?:灰阶通透|保留通透墨灰层次不死黑)$",
    "^温润古宣纸[^，,；;。]{0,18}(?:背景|底色|肌理)$",
    "^隐约晕染远山淡墨[^，,；;。]{0,16}$",
    "^(?:低明度)?水墨晕染[^，,；;。]{0,16}(?:底色|背景)$",
  ].join("|"),
  "iu"
);

function shouldDropClause(clause, { targetBackdropMode, prevWasLayoutPanel }) {
  const s = String(clause || "").trim();
  if (!s) return { drop: true, isLayoutPanel: false };

  // Strip explicit layout panel clauses even if they mention outfit nouns (e.g. "三视图展示斗篷层次")
  if (PURE_LAYOUT_CLAUSE_RE.test(s)) {
    return { drop: true, isLayoutPanel: true };
  }

  // Strip trailing artbook coda right after a layout-panel breakdown clause
  if (prevWasLayoutPanel && LAYOUT_CODA_CLAUSE_RE.test(s)) {
    return { drop: true, isLayoutPanel: true };
  }

  // Strip flat light-studio background phrases (layout header already controls background)
  if (LIGHT_STUDIO_BG_CLAUSE_RE.test(s)) {
    return { drop: true, isLayoutPanel: false };
  }

  // Strip dark/themed backdrop phrases when switching to light-studio turnaround layouts
  if (targetBackdropMode === "light_studio" && DARK_OR_THEMED_BG_CLAUSE_RE.test(s)) {
    return { drop: true, isLayoutPanel: false };
  }

  return { drop: false, isLayoutPanel: false };
}

function cleanSemicolonSegment(segment, { targetBackdropMode }) {
  let seg = String(segment || "").trim();
  if (!seg) return "";

  // Strip leading layout codes or panel labels while preserving any subject content after them
  seg = seg.replace(LEADING_LAYOUT_CODE_RE, "").trim();
  seg = seg.replace(INLINE_PANEL_LABEL_PREFIX_RE, "").trim();
  if (!seg) return "";

  // If the entire segment is a panel-breakdown sentence (e.g. "版面中主视图突出动作姿态，三视图展示...，底部细节格展示..."),
  // drop the entire segment cleanly so no orphan fragments remain.
  if (PANEL_BREAKDOWN_SENTENCE_START_RE.test(seg) && PANEL_BREAKDOWN_KEYWORD_RE.test(seg)) {
    return "";
  }

  // Handle standalone "展示底调与光影：..." / "展示底调与氛围：..." lines
  if (STANDALONE_BACKDROP_LINE_RE.test(seg)) {
    if (targetBackdropMode === "light_studio") {
      // If it describes a dark/parchment/noir/studio backdrop, remove the whole conflicting backdrop block
      if (/(?:深炭黑|深墨黑|暗墨|暗夜映画|深邃炭靛|宣纸|古卷|浅灰无缝|影棚背景)/u.test(seg)) {
        return "";
      }
    } else {
      // On flexible/cinematic layouts, strip flat light-studio backdrop line and any embedded divider/bilingual text
      if (/(?:浅灰无缝|影棚背景)/u.test(seg)) return "";
      seg = seg
        .replace(/[；;，,]\s*(?:各分区采用)?极细(?:\s*1px\s*)?灰金分[栏隔]线?[^。]*$/u, "")
        .trim();
      return seg;
    }
  }

  // Split by Chinese/ASCII commas to surgically drop only layout/ratio/divider/conflicting-bg clauses
  const parts = seg.split(/([，,])/u);
  const kept = [];
  let prevWasLayoutPanel = false;
  for (let i = 0; i < parts.length; i += 2) {
    let clause = String(parts[i] || "").trim();
    const sep = parts[i + 1] || "";
    if (!clause) continue;
    clause = clause.replace(LEADING_LAYOUT_CODE_RE, "").trim();
    clause = clause.replace(INLINE_PANEL_LABEL_PREFIX_RE, "").trim();
    clause = clause.replace(TRAILING_LAYOUT_SUFFIX_RE, "").trim();
    if (!clause) continue;

    // Never strip a clause that starts with a core subject descriptor unless it's explicitly a panel breakdown
    const verdict = shouldDropClause(clause, { targetBackdropMode, prevWasLayoutPanel });
    if (verdict.drop) {
      prevWasLayoutPanel = verdict.isLayoutPanel;
      continue;
    }
    prevWasLayoutPanel = false;
    kept.push({ text: clause, sep });
  }

  if (!kept.length) return "";
  let out = "";
  for (let i = 0; i < kept.length; i += 1) {
    out += kept[i].text;
    if (i < kept.length - 1) {
      out += kept[i].sep || "，";
    }
  }
  return out.replace(/^[，,、；;：:\s]+|[，,、；;：:\s]+$/gu, "").trim();
}

function cleanSentence(sentence, { targetBackdropMode }) {
  const raw = String(sentence || "").trim();
  if (!raw) return "";
  const endPunctMatch = raw.match(/([。！？!?]+)$/u);
  const endPunct = endPunctMatch ? endPunctMatch[1] : "";
  const core = endPunct ? raw.slice(0, -endPunct.length).trim() : raw;
  if (!core) return "";

  // Drop whole embedded layout/panel breakdown sentences
  if (
    PANEL_BREAKDOWN_SENTENCE_START_RE.test(core) &&
    PANEL_BREAKDOWN_KEYWORD_RE.test(core) &&
    !SUBJECT_CORE_GUARD_RE.test(core)
  ) {
    return "";
  }
  // Even if SUBJECT_CORE_GUARD_RE matched an anatomical noun inside an explicit "右栏三视图：..." or "版面中主视图..." sentence,
  // drop it when it starts explicitly with a panel-zone prefix!
  if (/^(?:版面中|右栏三视图|右侧与下方|底部细节格|辅助小图)/u.test(core) && PANEL_BREAKDOWN_KEYWORD_RE.test(core)) {
    return "";
  }

  // Split by semicolons (`；` / `;`) and clean each segment
  const segParts = core.split(/([；;])/u);
  const keptSegs = [];
  for (let i = 0; i < segParts.length; i += 2) {
    const cleaned = cleanSemicolonSegment(segParts[i], { targetBackdropMode });
    if (cleaned) {
      keptSegs.push({ text: cleaned, sep: segParts[i + 1] || "" });
    }
  }
  if (!keptSegs.length) return "";
  let out = "";
  for (let i = 0; i < keptSegs.length; i += 1) {
    out += keptSegs[i].text;
    if (i < keptSegs.length - 1) {
      out += keptSegs[i].sep || "；";
    }
  }
  out = out.replace(/^[，,；;：:\s]+|[，,；;：:\s]+$/gu, "").trim();
  if (!out) return "";
  return endPunct ? `${out}${endPunct}` : out;
}

/**
 * Clean stale layout headers, ratios, dividers, bilingual annotations, panel breakdowns,
 * and contradictory backdrop directives from a prompt body.
 * @param {string} body
 * @param {{ targetBackdropMode?: "light_studio" | "flexible" }} [options]
 */
export function sanitizeSubjectBodyForLayout(body, { targetBackdropMode = "light_studio" } = {}) {
  const text = String(body || "").trim();
  if (!text) return "";

  const paragraphs = text.split(/\r?\n/u);
  const outParas = [];
  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      if (outParas.length && outParas[outParas.length - 1] !== "") outParas.push("");
      continue;
    }
    const sentences = trimmed.match(/[^。！？!?]+[。！？!?]*/gu) || [trimmed];
    const keptSentences = [];
    for (const sent of sentences) {
      const cleaned = cleanSentence(sent, { targetBackdropMode });
      if (cleaned) keptSentences.push(cleaned);
    }
    const joined = keptSentences
      .join("")
      .replace(/[，,]{2,}/gu, "，")
      .replace(/[；;]{2,}/gu, "；")
      .replace(/。{2,}/gu, "。")
      .trim();
    if (joined) outParas.push(joined);
  }

  return outParas
    .join("\n")
    .replace(/\n{3,}/gu, "\n\n")
    .trim();
}
