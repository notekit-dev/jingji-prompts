import { LOCAL_SAMPLES } from "./local-samples.mjs";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import {
  harmonizeFlavorIdsForStyle,
  normalizeCanonicalStyle,
  sanitizeCustomFlavorsForStyle,
} from "../public/data/aesthetic-flavors.js";

export const VALID_CATEGORIES = new Set([
  "character",
  "monster",
  "scene",
  "prop",
  "short_style",
  "voice",
]);

const SEED_ENTRIES = [
  /* ONLINE_ONLY_START */
  {
    id: "seed_char_jianzong",
    title: "青岚剑宗 · 冰蓝仙门少年",
    category: "character",
    theme: "古风仙侠",
    gender: "男",
    ageBand: "少年",
    style: "半写实国漫",
    model: "GPT",
    modelVersion: "GPT Image 2.5",
    layoutId: "sheet-four-front-head",
    summary: "月白与浅冰蓝交领劲装，银边窄纹，清俊克制的剑门少年四视图角色设定。",
    prompt:
      "16:9横版角色四视图设定板，纯浅灰色无缝影棚背景，无文字水印边框。左侧正脸端正头肩胸像特写（头顶发冠距上沿留白不裁切），右侧依次是同一人物的正面、标准90度纯侧面、180度背面全身，发型服装与体态比例一致，双臂自然下垂五指完整分明。\n\n半写实三维国漫角色，清隽干净的少年鹅蛋脸骨相，墨黑长发上半部整齐束入窄型玄玉发冠，后脑余发顺直垂至肩胛下。身穿月白交领短衫配浅冰蓝窄袖内衫，腰带束紧，左侧悬一枚素绳青玉扣，下穿灰蓝直筒束脚裤与玄色软靴。主衣料保持消光柔顺的细密织纹，外覆轻透短纱，仅在袖缘窄银纹处保留克制微亮光，柔和棚拍体积光。",
    notes: "适合仙侠漫剧主角定妆参考，可直接在工作台切换七视图或替换为真人写实画风。",
    variants: [],
    images: ["asset:multiview-character-sheet.webp", "asset:multiview-character-face-three-quarter.webp"],
    meta: { age: 16, aspectRatio: "16:9" },
  },
  {
    id: "seed_char_academy",
    title: "暖灯书房 · 复古学院风少女",
    category: "character",
    theme: "现代都市",
    gender: "女",
    ageBand: "青年",
    style: "真人写实",
    model: "NanoBanana",
    modelVersion: "Nano Banana 2",
    layoutId: "sheet-detail-breakdown",
    summary: "米白粗针织开衫与深棕百褶裙，含衣料局部与配饰拆解的写实定妆设定板。",
    prompt:
      "16:9横版角色详细设定板，浅灰纯净影棚背景，无多余装饰边框。左侧包含正脸近景特写与服饰材质局部拆解，右侧为同一人物的正面、标准90度侧面、背面全身三视图。\n\n真人演员定妆摄影风格，自然东方少女骨相与清新裸妆，黑长直发配轻薄齐刘海。身穿米白色粗棒针织开衫、象牙白立领衬衫、深棕格纹百褶裙与哑光小皮鞋，佩戴细巧琥珀胸针。衣料表面消光、织纹清晰可见，棚拍柔和主光与轻微轮廓光，双臂自然下垂五指分明。",
    notes: "服饰结构清晰，适合现代都市短剧或竖屏口播角色立绘定妆。",
    variants: [],
    images: ["asset:multiview-character-breakdown.webp"],
    meta: { age: 21, aspectRatio: "16:9" },
  },
  {
    id: "seed_monster_xuanlin",
    title: "玄鳞霜角兽 · 山海四足异兽",
    category: "monster",
    theme: "山海志怪",
    gender: "",
    ageBand: "",
    style: "东方神话厚涂",
    model: "GPT",
    modelVersion: "GPT Image 2.6",
    layoutId: "monster-four-view",
    summary: "墨青玄鳞覆背、冰晶分叉古角的大型四足灵兽四视图解剖设定。",
    prompt:
      "16:9横版异兽四视图设定板，中性浅灰无缝影棚背景，无文字水印。左侧为玄鳞霜角兽威严头部四分之三近景特写，右侧依次为同一生物的正面、标准90度侧面、背面全身视图，比例与鳞甲排布完全一致。\n\n东方神话半写实三维质感，大型四足猛兽体态，肩背隆起覆盖层叠墨青色哑光玄鳞，额生一对半透明霜白分叉晶角，颈侧垂落寒雾般的银白长鬃，四肢粗壮配玄铁色利爪与骨刺尾锤。体表鳞片保留真实微粗糙肌理与接缝阴影，棚拍柔和漫射主光勾勒立体轮廓。",
    notes: "后续将持续在本分类补充山海妖兽、机械异兽、深渊巨兽等更多怪物设定。",
    variants: [],
    images: ["asset:multiview-monster-four.webp"],
    meta: { bodyType: "四足猛兽", sizeTier: "大型巨兽", aspectRatio: "16:9" },
  },
  {
    id: "seed_monster_chiyan",
    title: "赤岩骨甲魔 · 细节拆解怪物设定",
    category: "monster",
    theme: "暗黑奇幻",
    gender: "",
    ageBand: "",
    style: "电影写实生物",
    model: "NanoBanana",
    modelVersion: "Nano Banana Pro",
    layoutId: "monster-breakdown",
    summary: "火山玄武岩外骨骼与熔岩裂隙微光，附头骨、利爪、背甲局部拆解的影视级怪物卡。",
    prompt:
      "16:9横版影视级怪物详细拆解设定板，深浅适中的中性灰影棚背景，无文字与Logo。主视图展示直立驼背重装异兽的正面、侧面、背面全身，侧栏附带颚部獠牙、玄武岩背甲与前爪骨骼结构局部特写。\n\n电影级写实生物概念设计，体表覆盖风化玄武岩般的炭黑硬甲，甲缝深处透出克制的暗橘色余烬微光，肌腱紧绷、粗粝骨质纹理与风蚀划痕逼真，柔和顶光与侧逆轮廓光凸显厚重体量感。",
    notes: "重点展示怪物表面材质与硬壳解剖层次，可直接用于 3D 建模或视频参考图。",
    variants: [],
    images: ["asset:multiview-monster-breakdown.webp"],
    meta: { bodyType: "人形重甲魔物", sizeTier: "重型领主", aspectRatio: "16:9" },
  },
  {
    id: "seed_scene_rainroof",
    title: "雨夜戏楼飞檐 · 电影宽银幕场景",
    category: "scene",
    theme: "古风仙侠",
    gender: "",
    ageBand: "",
    style: "电影写实",
    model: "Seedream",
    modelVersion: "Seedream 4.0",
    layoutId: "scene-hero-wide",
    summary: "冷蓝暴雨夜色与暖橙灯笼冷暖对撞，湿润青瓦反光与远处层叠山影的高级武侠场景。",
    prompt:
      "电影级宽银幕场景概念图，16:9构图，深夜大雨中的江南古镇高耸戏楼飞檐与青石巷。冷青蓝色雨夜天幕与屋檐下随风轻晃的数盏暗橙纸灯笼形成克制冷暖对比，湿透的黑青琉璃瓦与青石板清晰反射暖色灯影，细密雨丝被檐下逆光照亮，远景隐入薄雾层山。变形宽银幕电影镜头质感，自然暗部细节与大气透视，无人物、无文字水印。",
    notes: "适合武侠/玄幻打戏开场定场空镜，可搭配中景追拍或慢速推镜视频提示词。",
    variants: [],
    images: ["asset:multiview-scene-hero.webp"],
    meta: { aspectRatio: "16:9" },
  },
  {
    id: "seed_prop_sword",
    title: "寒霜青玉佩剑 · 仙侠器物三视图",
    category: "prop",
    theme: "古风仙侠",
    gender: "",
    ageBand: "",
    style: "半写实国漫",
    model: "GPT",
    modelVersion: "GPT Image 2.5",
    layoutId: "prop-dual-state",
    summary: "哑光乌银剑格嵌月白羊脂玉，霜寒锻纹剑身，含出鞘与入鞘完整比例的道具设定。",
    prompt:
      "16:9横版影视道具设定板，纯浅灰无缝棚拍背景，无文字水印。居中横向并列展示同一柄古风仙侠长剑的完整出鞘正视、入鞘状态、剑格与剑首局部放大细节。剑身修长笔直呈冷银锻造流纹，护手为云纹哑光乌银镶嵌一枚温润浅青玉，剑柄缠深青细丝编绳，黑漆剑鞘配素银箍件。金属仅在棱角保留克制高光，PBR 真实材质与柔和影棚布光。",
    notes: "角色武器专属设定模板，替换配色与主材质即可批量拓展宗门法器。",
    variants: [],
    images: ["asset:multiview-prop-dual.webp"],
    meta: { aspectRatio: "16:9" },
  },
  {
    id: "seed_film_combat",
    title: "30秒玄幻屋脊对招 · 电影运镜分镜模板",
    category: "short_style",
    theme: "古风仙侠",
    gender: "",
    ageBand: "",
    style: "电影工业级",
    model: "即梦",
    modelVersion: "Seedance 2.5",
    layoutId: "",
    summary: "前中后三段节奏：静默拔剑蓄势 → 贴身高速跟拍过招 → 剑气震散雨幕慢镜收尾。",
    prompt:
      "电影级武侠玄幻实拍质感，雨夜古楼飞檐。\n[0-4秒] 低机位缓推近景，角色垂手立于湿润青瓦屋脊，雨水顺着衣摆滴落，右手食指轻弹剑格发出一声清脆金鸣。\n[4-10秒] 镜头瞬间切入贴身手持跟拍，两道身影在瓦面上高速逼近对撞，三记连环格挡火花四溅，借冲击力旋转甩镜拉远。\n[10-15秒] 高速升格慢动作，一记横斩带起半透明冰蓝气浪，将周身数米雨滴震碎为细密水雾，人物稳稳落于飞檐尽头，衣袂随风缓落。全程保持主体服饰一致、自然物理光影与电影胶片颗粒。",
    notes: "适配 Seedance / 可灵 / Wan 等主流视频模型，按括号时间码替换主角和招式即可复用。",
    variants: [],
    images: [],
    meta: { aspectRatio: "16:9" },
  },
  {
    id: "seed_voice_calm",
    title: "晚间书房低语 · 自然青年女声口播",
    category: "voice",
    theme: "现代都市",
    gender: "女",
    ageBand: "青年",
    style: "写实干声",
    model: "Seed Audio",
    modelVersion: "Seed Audio 1.5",
    layoutId: "",
    summary: "近距离单人干声，像隔着书桌和熟人聊天的克制、松弛且有呼吸感的口播音色设定。",
    prompt:
      "普通话，24岁青年女性，近距离室内安静书房单人干声，无背景音乐、无混响。嗓音清亮中带一点柔和温润的低频质感，吐字清晰但绝不播音腔。表演状态：像傍晚隔着书桌回复一位熟悉的朋友，前半句顺着说、语速自然平稳，关键转折词前轻停半拍并略微放慢，句尾轻轻收住不刻意上扬。",
    notes: "用于情绪价值/知识分享类竖屏口播配音，替换引号内台词即可保持稳定人设。",
    variants: [],
    images: [],
    meta: {},
  },
  /* ONLINE_ONLY_END */
];

// Fingerprints of untouched V2.0.0 examples, including their prompts, titles and image references.
const legacySampleDigests = {
  seed_char_jianzong: "4e5fd86dbded737be598abc9466e177b55d28dd5acd2bf060a5a1db6e176585a",
  seed_char_academy: "314ebf5925324f0607d7efbd8c1ad05e97daf95ed2847cd69ebfd8ad7de799c5",
  seed_monster_xuanlin: "50a46869bd6f5b7b9baa50b6a6b78ff97b0af8f8e1df4e551220e092cf916812",
  seed_monster_chiyan: "f3591af01a065c5f4a98da907acace9a082c207f0bb15d7f457af59c1374a145",
  seed_scene_rainroof: "e301c80da08c253fbb554bbc81035e527ed80457f746c7a44a16dfd97329ec60",
  seed_prop_sword: "2ef4120f130d9222c76f4f140434668618d832a26172e32ff51753ed8acb5bf9",
  seed_film_combat: "10d7fe895f99de9a237248bcda665efa7aedf698d2928cfc67144a80ca1394b3",
  seed_voice_calm: "7bffc6e94f7edd8587532585c2e444833876573d7d6243cbe60f9408409f4ee4",
};

const seedColumns = [
  "title", "category", "theme", "gender", "age_band", "style", "model", "model_version",
  "layout_id", "summary", "prompt", "notes", "variants_json", "images_json", "meta_json",
];

function seedValues(item) {
  return [
    item.title, item.category, item.theme, item.gender || "", item.ageBand || "", item.style,
    item.model, item.modelVersion, item.layoutId, item.summary, item.prompt, item.notes,
    JSON.stringify(item.variants || []), JSON.stringify(item.images || []), JSON.stringify(item.meta || {}),
  ];
}

function safeJsonParse(raw, fallback) {
  try {
    const val = JSON.parse(raw);
    return val ?? fallback;
  } catch {
    return fallback;
  }
}

function toIso(ts) {
  const n = Number(ts || 0);
  return n > 0 ? new Date(n).toISOString() : new Date().toISOString();
}

function normalizeModelKey(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  const low = s.toLowerCase();
  if (low === "gpt" || low === "gpt image" || low === "openai gpt image") return "GPT";
  if (low === "nanobanana" || low === "nano banana" || low === "google nano banana") return "NanoBanana";
  if (low === "seedream") return "Seedream";
  if (low === "mj" || low === "midjourney") return "";
  return s;
}

export const VALID_SUBJECT_TYPES = new Set(["character", "monster", "scene", "prop"]);

function normalizeSubjectType(raw) {
  const s = String(raw || "").trim().toLowerCase();
  return VALID_SUBJECT_TYPES.has(s) ? s : "character";
}

const CHARACTER_PART_SLOTS = new Set(["hair", "clothing", "accessories", "makeup", "demeanor", "surface", "build", "prop"]);
const MONSTER_PART_SLOTS = new Set(["species", "head", "limbs", "surface", "marks", "palette", "scale"]);
const SCENE_PART_SLOTS = new Set(["architecture", "terrain", "lighting", "composition", "materials", "palette"]);
const PROP_PART_SLOTS = new Set(["form", "structure", "material", "craft", "wear", "palette"]);

function normalizePartSlotKey(subjectType, rawKey) {
  const subj = normalizeSubjectType(subjectType);
  const k = String(rawKey || "").trim().toLowerCase();
  if (!k) return "";
  if (subj === "monster") {
    const alias = { body: "species", skin: "surface", aura: "palette", lighting: "palette" };
    const mapped = alias[k] || k;
    return MONSTER_PART_SLOTS.has(mapped) ? mapped : "";
  }
  if (subj === "scene") {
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
    const mapped = alias[k] || k;
    return SCENE_PART_SLOTS.has(mapped) ? mapped : "";
  }
  if (subj === "prop") {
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
    const mapped = alias[k] || k;
    return PROP_PART_SLOTS.has(mapped) ? mapped : "";
  }
  const alias = { face: "demeanor", top: "clothing", bottom: "clothing", accessory: "accessories", body: "build", lighting: "surface" };
  const mapped = alias[k] || k;
  return CHARACTER_PART_SLOTS.has(mapped) ? mapped : "";
}

export function createStore(dbPath, { mode = "local" } = {}) {
  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("PRAGMA busy_timeout = 5000;");

  function ensureColumn(table, column, defSql) {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all();
    if (!cols.some((c) => c.name === column)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${defSql};`);
    }
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS entries (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      theme TEXT NOT NULL DEFAULT '',
      gender TEXT NOT NULL DEFAULT '',
      age_band TEXT NOT NULL DEFAULT '',
      style TEXT NOT NULL DEFAULT '',
      model TEXT NOT NULL DEFAULT '',
      model_version TEXT NOT NULL DEFAULT '',
      layout_id TEXT NOT NULL DEFAULT '',
      summary TEXT NOT NULL DEFAULT '',
      prompt TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      variants_json TEXT NOT NULL DEFAULT '[]',
      images_json TEXT NOT NULL DEFAULT '[]',
      meta_json TEXT NOT NULL DEFAULT '{}',
      published INTEGER NOT NULL DEFAULT 1,
      moderation_status TEXT NOT NULL DEFAULT 'approved',
      revision INTEGER NOT NULL DEFAULT 1,
      author_username TEXT NOT NULL DEFAULT 'studio',
      likes_count INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_entries_cat_pub ON entries(category, published, updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_entries_likes ON entries(likes_count DESC, updated_at DESC);

    CREATE TABLE IF NOT EXISTS entry_likes (
      user_key TEXT NOT NULL,
      entry_id TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (user_key, entry_id),
      FOREIGN KEY (entry_id) REFERENCES entries(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS entry_favorites (
      user_key TEXT NOT NULL,
      entry_id TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (user_key, entry_id),
      FOREIGN KEY (entry_id) REFERENCES entries(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS media_files (
      id TEXT PRIMARY KEY,
      filename TEXT NOT NULL,
      mime TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      width INTEGER NOT NULL DEFAULT 0,
      height INTEGER NOT NULL DEFAULT 0,
      thumb_filename TEXT NOT NULL DEFAULT '',
      thumb_mime TEXT NOT NULL DEFAULT '',
      thumb_size_bytes INTEGER NOT NULL DEFAULT 0,
      sha256 TEXT NOT NULL UNIQUE,
      source TEXT NOT NULL DEFAULT 'upload',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ai_tasks (
      id TEXT PRIMARY KEY,
      idempotency_key TEXT NOT NULL DEFAULT '',
      task_type TEXT NOT NULL,
      status TEXT NOT NULL,
      title TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'character',
      prompt TEXT NOT NULL DEFAULT '',
      result_text TEXT NOT NULL DEFAULT '',
      image_id TEXT NOT NULL DEFAULT '',
      model TEXT NOT NULL DEFAULT '',
      meta_json TEXT NOT NULL DEFAULT '{}',
      error TEXT NOT NULL DEFAULT '',
      published_entry_id TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS custom_parts (
      id TEXT PRIMARY KEY,
      subject_type TEXT NOT NULL DEFAULT 'character',
      slot_key TEXT NOT NULL,
      short_label TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL,
      theme TEXT NOT NULL DEFAULT '',
      gender TEXT NOT NULL DEFAULT '',
      age_bands_json TEXT NOT NULL DEFAULT '[]',
      body_type TEXT NOT NULL DEFAULT '',
      size_tier TEXT NOT NULL DEFAULT '',
      style TEXT NOT NULL DEFAULT '',
      content_hash TEXT NOT NULL UNIQUE,
      source_type TEXT NOT NULL DEFAULT 'external_prompt',
      source_ref TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_custom_parts_subj ON custom_parts(subject_type, slot_key, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_custom_parts_source ON custom_parts(source_type, source_ref);

    CREATE TABLE IF NOT EXISTS custom_recipes (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      code TEXT NOT NULL DEFAULT '',
      subject_type TEXT NOT NULL DEFAULT 'character',
      body_type TEXT NOT NULL DEFAULT '',
      size_tier TEXT NOT NULL DEFAULT '',
      label_zh TEXT NOT NULL,
      label_en TEXT NOT NULL DEFAULT '',
      badge_zh TEXT NOT NULL DEFAULT '',
      badge_en TEXT NOT NULL DEFAULT '',
      contrast_formula TEXT NOT NULL DEFAULT '',
      theme TEXT NOT NULL DEFAULT '',
      style TEXT NOT NULL DEFAULT '',
      layout_id TEXT NOT NULL DEFAULT '',
      backdrop_id TEXT NOT NULL DEFAULT '',
      motif_id TEXT NOT NULL DEFAULT '',
      palette_id TEXT NOT NULL DEFAULT '',
      flavor_ids_json TEXT NOT NULL DEFAULT '[]',
      custom_flavors_json TEXT NOT NULL DEFAULT '[]',
      palette_swatches_json TEXT NOT NULL DEFAULT '[]',
      palette_prompt TEXT NOT NULL DEFAULT '',
      backdrop_prompt TEXT NOT NULL DEFAULT '',
      source_type TEXT NOT NULL DEFAULT 'manual',
      source_excerpt TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'published',
      sort_order INTEGER NOT NULL DEFAULT 100,
      preview_image_id TEXT NOT NULL DEFAULT '',
      preview_image_ids_json TEXT NOT NULL DEFAULT '[]',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_custom_recipes_status ON custom_recipes(status, subject_type, sort_order ASC);

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
  `);

  // Safe migrations for existing SQLite databases created by V1
  ensureColumn("entries", "moderation_status", "TEXT NOT NULL DEFAULT 'approved'");
  ensureColumn("entries", "revision", "INTEGER NOT NULL DEFAULT 1");
  ensureColumn("entries", "author_username", "TEXT NOT NULL DEFAULT 'studio'");
  ensureColumn("entries", "guest_public", "INTEGER NOT NULL DEFAULT 0");
  db.exec(
    "CREATE INDEX IF NOT EXISTS idx_entries_guest_public ON entries(guest_public, published, moderation_status, updated_at DESC);"
  );
  ensureColumn("media_files", "width", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn("media_files", "height", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn("media_files", "thumb_filename", "TEXT NOT NULL DEFAULT ''");
  ensureColumn("media_files", "thumb_mime", "TEXT NOT NULL DEFAULT ''");
  ensureColumn("media_files", "thumb_size_bytes", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn("custom_recipes", "code", "TEXT NOT NULL DEFAULT ''");
  ensureColumn("ai_tasks", "idempotency_key", "TEXT NOT NULL DEFAULT ''");
  ensureColumn("ai_tasks", "owner_user_key", "TEXT NOT NULL DEFAULT ''");
  db.exec("CREATE INDEX IF NOT EXISTS idx_ai_tasks_idem ON ai_tasks(idempotency_key);");
  db.exec("CREATE INDEX IF NOT EXISTS idx_ai_tasks_created ON ai_tasks(created_at DESC, id DESC);");
  db.exec("CREATE INDEX IF NOT EXISTS idx_ai_tasks_owner ON ai_tasks(owner_user_key, created_at DESC);");
  db.exec("CREATE INDEX IF NOT EXISTS idx_ai_tasks_type_created ON ai_tasks(task_type, created_at DESC, id DESC);");
  db.exec("CREATE INDEX IF NOT EXISTS idx_ai_tasks_status_created ON ai_tasks(status, created_at DESC, id DESC);");

  // Normalize legacy V1 model labels in existing SQLite databases so GPT/NanoBanana never duplicate and MJ is removed
  db.exec(`
    UPDATE entries SET model = 'GPT' WHERE model IN ('GPT Image', 'OpenAI GPT Image');
    UPDATE entries SET model = 'NanoBanana' WHERE model IN ('Nano Banana', 'Google Nano Banana');
    UPDATE entries SET model = 'Seedream', model_version = 'Seedream 4.0' WHERE model IN ('MJ', 'Midjourney') AND category = 'scene';
    UPDATE entries SET model = '', model_version = '' WHERE model IN ('MJ', 'Midjourney');
    UPDATE custom_parts SET slot_key = 'demeanor' WHERE subject_type = 'character' AND slot_key = 'face';
    UPDATE custom_parts SET slot_key = 'clothing' WHERE subject_type = 'character' AND slot_key IN ('top', 'bottom');
    UPDATE custom_parts SET slot_key = 'accessories' WHERE subject_type = 'character' AND slot_key = 'accessory';
    UPDATE custom_parts SET slot_key = 'build' WHERE subject_type = 'character' AND slot_key = 'body';
    UPDATE custom_parts SET slot_key = 'surface' WHERE subject_type = 'character' AND slot_key = 'lighting';
    UPDATE custom_parts SET slot_key = 'species' WHERE subject_type = 'monster' AND slot_key = 'body';
    UPDATE custom_parts SET slot_key = 'surface' WHERE subject_type = 'monster' AND slot_key = 'skin';
    UPDATE custom_parts SET slot_key = 'palette' WHERE subject_type = 'monster' AND slot_key IN ('aura', 'lighting');
    UPDATE custom_parts SET theme = '古风仙侠' WHERE theme = '东方古风仙侠';
    UPDATE custom_parts SET style = '真人写实' WHERE style IN ('电影写实', '真人写实电影级VFX', '电影写实生物', '电影实拍');
    UPDATE custom_recipes SET style = '真人写实' WHERE style IN ('电影写实', '真人写实电影级VFX', '电影写实生物', '电影实拍');
  `);

  /* ONLINE_ONLY_START */
  if (mode === "online") {
    db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT NOT NULL UNIQUE,
        nickname TEXT NOT NULL DEFAULT '',
        role TEXT NOT NULL DEFAULT 'member',
        status TEXT NOT NULL DEFAULT 'active',
        created_at INTEGER NOT NULL,
        last_login_at INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS email_otps (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT NOT NULL,
        code_hash TEXT NOT NULL,
        expires_at INTEGER NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        used_at INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_email_otps_email ON email_otps(email, created_at DESC);

      CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL,
        csrf_token TEXT NOT NULL,
        device_label TEXT NOT NULL DEFAULT '',
        ip TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL,
        last_seen_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id, created_at DESC);
    `);
    ensureColumn("users", "expires_at", "INTEGER NOT NULL DEFAULT 0");
    ensureColumn("users", "trial_image_limit", "INTEGER NOT NULL DEFAULT 0");
    ensureColumn("users", "trial_images_used", "INTEGER NOT NULL DEFAULT 0");
    ensureColumn("users", "trial_ai_limit", "INTEGER NOT NULL DEFAULT 0");
    ensureColumn("users", "trial_ai_used", "INTEGER NOT NULL DEFAULT 0");
  }
  /* ONLINE_ONLY_END */

  function getSetting(key, fallback = null) {
    const row = db.prepare("SELECT value_json FROM app_settings WHERE key = ?").get(key);
    if (!row) return fallback;
    return safeJsonParse(row.value_json, fallback);
  }

  function setSetting(key, value) {
    const now = Date.now();
    db.prepare(
      `INSERT INTO app_settings(key, value_json, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
    ).run(key, JSON.stringify(value), now);
  }

  function seedIfFirstBoot() {
    const local = mode !== "online";
    const marker = local ? "local_samples_v2_done" : "seed_v1_done";
    if (getSetting(marker, false)) return;
    db.exec("BEGIN IMMEDIATE");
    try {
      const firstBoot = !getSetting("seed_v1_done", false);
      if (firstBoot && !db.prepare("SELECT 1 FROM entries LIMIT 1").get()) {
        const items = local ? LOCAL_SAMPLES : SEED_ENTRIES;
        const insert = db.prepare(`
          INSERT INTO entries (id, ${seedColumns.join(", ")}, created_at, updated_at)
          VALUES (?, ${seedColumns.map(() => "?").join(", ")}, ?, ?)
        `);
        const baseTime = Date.now() - items.length * 1000;
        items.forEach((item, index) => {
          const time = baseTime + index * 1000;
          insert.run(item.id, ...seedValues(item), time, time);
        });
      } else if (local && !firstBoot && !getSetting(marker, false)) {
        // Only refresh original example content. Renamed, edited or deleted cards belong to the user.
        const lookup = db.prepare(`SELECT ${seedColumns.join(", ")} FROM entries
          WHERE id = ? AND author_username = 'studio' AND published = 1 AND revision = 1`);
        const update = db.prepare(`UPDATE entries SET ${seedColumns.map(column => column + " = ?").join(", ")} WHERE id = ?`);
        const retire = db.prepare(`DELETE FROM entries WHERE id = ? AND likes_count = 0
          AND NOT EXISTS (SELECT 1 FROM entry_favorites WHERE entry_id = entries.id)
          AND NOT EXISTS (SELECT 1 FROM entry_likes WHERE entry_id = entries.id)
          AND NOT EXISTS (SELECT 1 FROM custom_parts WHERE source_ref = entries.id)
          AND NOT EXISTS (SELECT 1 FROM ai_tasks WHERE published_entry_id = entries.id)`);
        for (const [id, expected] of Object.entries(legacySampleDigests)) {
          const row = lookup.get(id);
          if (!row) continue;
          const content = JSON.stringify(seedColumns.map(column => row[column]));
          if (crypto.createHash("sha256").update(content).digest("hex") !== expected) continue;
          const next = LOCAL_SAMPLES.find(item => item.id === id);
          if (next) update.run(...seedValues(next), next.id);
          else retire.run(id);
        }
      }
      setSetting("seed_v1_done", true);
      if (local) setSetting(marker, true);
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }

  seedIfFirstBoot();

  function getEntryLearnedPartCounts() {
    const rows = db
      .prepare(
        "SELECT source_ref, COUNT(*) AS n FROM custom_parts WHERE source_type = 'catalog_entry' AND source_ref <> '' GROUP BY source_ref"
      )
      .all();
    const map = new Map();
    for (const r of rows) {
      map.set(r.source_ref, Number(r.n || 0));
    }
    return map;
  }

  function formatEntryRow(
    row,
    userKey = "local",
    { includePrompt = true, likedSet = null, favSet = null, includePartStats = false, partCountsMap = null } = {}
  ) {
    if (!row) return null;
    const likedByMe = likedSet
      ? likedSet.has(row.id)
      : Boolean(
          userKey &&
            db.prepare("SELECT 1 AS ok FROM entry_likes WHERE user_key = ? AND entry_id = ?").get(userKey, row.id)
        );
    const favoritedByMe = favSet
      ? favSet.has(row.id)
      : Boolean(
          userKey &&
            db.prepare("SELECT 1 AS ok FROM entry_favorites WHERE user_key = ? AND entry_id = ?").get(userKey, row.id)
        );
    const imageIds = safeJsonParse(row.images_json, []);
    const rawMeta = safeJsonParse(row.meta_json, {});
    const meta = {
      ...rawMeta,
      theme: rawMeta.theme || row.theme || "",
      gender: rawMeta.gender || row.gender || "",
      ageBand: rawMeta.ageBand || row.age_band || "",
      style: rawMeta.style || row.style || "",
      model: rawMeta.model || row.model || "",
      modelVersion: rawMeta.modelVersion || row.model_version || "",
      layoutId: rawMeta.layoutId || row.layout_id || "",
      summary: rawMeta.summary || row.summary || "",
    };
    const moderationStatus = row.moderation_status || (row.published ? "approved" : "pending");
    const out = {
      id: row.id,
      title: row.title,
      category: row.category,
      body: includePrompt ? row.prompt : "",
      prompt: includePrompt ? row.prompt : "",
      summary: row.summary || "",
      notes: includePrompt ? row.notes || "" : "",
      meta,
      imageIds,
      published: Boolean(row.published),
      guestPublic: Boolean(row.guest_public),
      moderationStatus,
      revision: Number(row.revision || 1),
      authorUsername: row.author_username || "studio",
      likesCount: Number(row.likes_count || 0),
      likedByMe,
      favoritedByMe,
      createdAt: toIso(row.created_at),
      updatedAt: toIso(row.updated_at),
    };
    if (includePartStats) {
      out.learnedPartsCount = partCountsMap
        ? Number(partCountsMap.get(row.id) || 0)
        : Number(
            db
              .prepare(
                "SELECT COUNT(*) AS n FROM custom_parts WHERE source_type = 'catalog_entry' AND source_ref = ?"
              )
              .get(row.id)?.n || 0
          );
    }
    return out;
  }

  function listEntries(
    params = {},
    userKey = "local",
    { includeDrafts = false, includePrompt = true, includePartStats = false, guestPublicOnly = false } = {}
  ) {
    const clauses = [];
    const args = [];
    let joinSql = "";

    const modFilter = String(params.moderationStatus || "").trim();
    if (modFilter === "pending") {
      if (!includeDrafts) return { total: 0, items: [] };
      clauses.push("(e.moderation_status = 'pending' OR e.published = 0)");
    } else if (modFilter === "approved") {
      clauses.push("e.moderation_status = 'approved' AND e.published = 1");
    } else if (!includeDrafts) {
      clauses.push("e.published = 1 AND e.moderation_status = 'approved'");
    }

    if (guestPublicOnly) {
      clauses.push("e.guest_public = 1");
    } else if (params.guestPublic === "true" || params.guestPublic === "1") {
      clauses.push("e.guest_public = 1");
    } else if (params.guestPublic === "false" || params.guestPublic === "0") {
      clauses.push("e.guest_public = 0");
    }

    if (params.favorites === "true" && userKey) {
      joinSql = "INNER JOIN entry_favorites ef ON ef.entry_id = e.id AND ef.user_key = ?";
      args.push(userKey);
    }
    if (includePartStats) {
      const pf = String(params.partsFilter || "").trim();
      if (pf === "extracted") {
        clauses.push(
          "EXISTS (SELECT 1 FROM custom_parts cp WHERE cp.source_type = 'catalog_entry' AND cp.source_ref = e.id)"
        );
      } else if (pf === "unextracted") {
        clauses.push(
          "NOT EXISTS (SELECT 1 FROM custom_parts cp WHERE cp.source_type = 'catalog_entry' AND cp.source_ref = e.id)"
        );
      }
    }
    if (params.category && VALID_CATEGORIES.has(params.category)) {
      clauses.push("e.category = ?");
      args.push(params.category);
    }
    if (params.theme) {
      clauses.push("e.theme = ?");
      args.push(String(params.theme));
    }
    if (params.gender) {
      clauses.push("e.gender = ?");
      args.push(String(params.gender));
    }
    if (params.ageBand) {
      clauses.push("e.age_band = ?");
      args.push(String(params.ageBand));
    }
    if (params.style) {
      clauses.push("e.style = ?");
      args.push(String(params.style));
    }
    if (params.model) {
      clauses.push("e.model = ?");
      args.push(String(params.model));
    }
    if (params.modelVersion) {
      clauses.push("e.model_version = ?");
      args.push(String(params.modelVersion));
    }
    if (params.q) {
      const qLike = `%${String(params.q).trim()}%`;
      clauses.push("(e.title LIKE ? OR e.summary LIKE ? OR e.theme LIKE ? OR e.style LIKE ? OR e.model LIKE ? OR e.prompt LIKE ?)");
      args.push(qLike, qLike, qLike, qLike, qLike, qLike);
    }

    const whereSql = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    const orderSql =
      params.sort === "popular" || params.sort === "likes"
        ? "ORDER BY e.likes_count DESC, e.updated_at DESC"
        : "ORDER BY e.updated_at DESC, e.created_at DESC";

    const limit = Math.max(1, Math.min(200, Number(params.limit || 40)));
    const offset = Math.max(0, Number(params.offset || 0));
    const hasAgeMin = params.ageMin !== undefined && params.ageMin !== "";
    const hasAgeMax = params.ageMax !== undefined && params.ageMax !== "";
    const needsJsFilter = Boolean(params.bodyType || params.sizeTier || hasAgeMin || hasAgeMax);

    const likedSet = userKey
      ? new Set(db.prepare("SELECT entry_id FROM entry_likes WHERE user_key = ?").all(userKey).map((r) => r.entry_id))
      : new Set();
    const favSet = userKey
      ? new Set(db.prepare("SELECT entry_id FROM entry_favorites WHERE user_key = ?").all(userKey).map((r) => r.entry_id))
      : new Set();
    const partCountsMap = includePartStats ? getEntryLearnedPartCounts() : null;

    if (!needsJsFilter) {
      const countRow = db
        .prepare(`SELECT COUNT(*) AS n FROM entries e ${joinSql} ${whereSql}`)
        .get(...args);
      const total = Number(countRow?.n || 0);
      const pageRows = db
        .prepare(`SELECT e.* FROM entries e ${joinSql} ${whereSql} ${orderSql} LIMIT ? OFFSET ?`)
        .all(...args, limit, offset);
      return {
        total,
        items: pageRows.map((r) =>
          formatEntryRow(r, userKey, { includePrompt, likedSet, favSet, includePartStats, partCountsMap })
        ),
      };
    }

    const allRows = db
      .prepare(`SELECT e.* FROM entries e ${joinSql} ${whereSql} ${orderSql}`)
      .all(...args);

    let formatted = allRows.map((r) =>
      formatEntryRow(r, userKey, { includePrompt, likedSet, favSet, includePartStats, partCountsMap })
    );

    // JSON meta filters (bodyType, sizeTier, ageMin/ageMax)
    if (params.bodyType) {
      formatted = formatted.filter((it) => it.meta?.bodyType === params.bodyType);
    }
    if (params.sizeTier) {
      formatted = formatted.filter((it) => it.meta?.sizeTier === params.sizeTier);
    }
    if (hasAgeMin || hasAgeMax) {
      const lo = hasAgeMin ? Number(params.ageMin) : 0;
      const hi = hasAgeMax ? Number(params.ageMax) : 120;
      formatted = formatted.filter((it) => {
        const a = it.meta?.age;
        if (typeof a !== "number") return false;
        const aEnd = typeof it.meta?.ageEnd === "number" ? it.meta.ageEnd : a;
        return aEnd >= lo && a <= hi;
      });
    }

    const total = formatted.length;
    return { total, items: formatted.slice(offset, offset + limit) };
  }

  function getEntry(
    id,
    userKey = "local",
    { includeDrafts = false, includePrompt = true, includePartStats = false, guestPublicOnly = false } = {}
  ) {
    const row = guestPublicOnly
      ? db
          .prepare("SELECT * FROM entries WHERE id = ? AND published = 1 AND moderation_status = 'approved' AND guest_public = 1")
          .get(id)
      : includeDrafts
        ? db.prepare("SELECT * FROM entries WHERE id = ?").get(id)
        : db.prepare("SELECT * FROM entries WHERE id = ? AND published = 1 AND moderation_status = 'approved'").get(id);
    return formatEntryRow(row, userKey, { includePrompt, includePartStats });
  }

  function countGuestPublicEntries() {
    const row = db
      .prepare(
        `SELECT
          SUM(CASE WHEN guest_public = 1 THEN 1 ELSE 0 END) AS guest_public_count,
          COUNT(*) AS total_approved_count
         FROM entries
         WHERE published = 1 AND moderation_status = 'approved'`
      )
      .get();
    return {
      guestPublicCount: Number(row?.guest_public_count || 0),
      totalApprovedCount: Number(row?.total_approved_count || 0),
    };
  }

  function isMediaGuestPublic(mediaId) {
    const id = String(mediaId || "").trim();
    if (!id) return false;
    const rows = db
      .prepare(
        "SELECT images_json FROM entries WHERE published = 1 AND moderation_status = 'approved' AND guest_public = 1 AND images_json LIKE ?"
      )
      .all(`%${id}%`);
    for (const r of rows) {
      const arr = safeJsonParse(r.images_json, []);
      if (Array.isArray(arr) && arr.includes(id)) return true;
    }
    return false;
  }

  function isMediaOwnedByTaskUser(mediaId, ownerUserKey) {
    const id = String(mediaId || "").trim();
    const owner = String(ownerUserKey || "").trim();
    if (!id || !owner) return false;
    return Boolean(
      db.prepare("SELECT 1 FROM ai_tasks WHERE owner_user_key = ? AND image_id = ? LIMIT 1").get(owner, id)
    );
  }

  function isMediaUsedByPublishedRecipe(mediaId) {
    const id = String(mediaId || "").trim();
    if (!id) return false;
    const direct = db
      .prepare("SELECT 1 FROM custom_recipes WHERE status = 'published' AND preview_image_id = ? LIMIT 1")
      .get(id);
    if (direct) return true;
    const rows = db
      .prepare("SELECT preview_image_ids_json FROM custom_recipes WHERE status = 'published' AND preview_image_ids_json LIKE ?")
      .all(`%${id}%`);
    for (const r of rows) {
      const arr = safeJsonParse(r.preview_image_ids_json, []);
      if (Array.isArray(arr) && arr.some((x) => (typeof x === "string" ? x : x?.id) === id)) return true;
    }
    return false;
  }

  function getFacets({ includeDrafts = false, guestPublicOnly = false, userKey = "" } = {}) {
    const where = guestPublicOnly
      ? "WHERE published = 1 AND moderation_status = 'approved' AND guest_public = 1"
      : includeDrafts
        ? ""
        : "WHERE published = 1 AND moderation_status = 'approved'";
    const rows = db.prepare(`SELECT category, theme, gender, age_band, style, model, model_version, meta_json FROM entries ${where}`).all();
    const counts = countGuestPublicEntries();
    let favoritesCount = 0;
    if (userKey) {
      const favWhere = includeDrafts
        ? "WHERE ef.user_key = ?"
        : "WHERE ef.user_key = ? AND e.published = 1 AND e.moderation_status = 'approved'";
      const favRow = db
        .prepare(`SELECT COUNT(*) AS n FROM entry_favorites ef INNER JOIN entries e ON e.id = ef.entry_id ${favWhere}`)
        .get(userKey);
      favoritesCount = Number(favRow?.n || 0);
    }
    const categories = {};
    const themes = new Set();
    const genders = new Set();
    const ageBands = new Set();
    const bodyTypes = new Set();
    const sizeTiers = new Set();
    const styles = new Set();
    const models = new Set();
    const modelsByCategory = {};
    const modelVersions = new Set();
    const modelVersionsByModel = {};
    const modelVersionsByCategoryModel = {};

    for (const r of rows) {
      categories[r.category] = (categories[r.category] || 0) + 1;
      if (r.theme) themes.add(r.theme);
      if (r.gender) genders.add(r.gender);
      if (r.age_band) ageBands.add(r.age_band);
      if (r.style) styles.add(r.style);
      const normModel = normalizeModelKey(r.model);
      if (normModel) {
        models.add(normModel);
        if (!modelsByCategory[r.category]) modelsByCategory[r.category] = new Set();
        modelsByCategory[r.category].add(normModel);
        if (r.model_version) {
          modelVersions.add(r.model_version);
          if (!modelVersionsByModel[normModel]) modelVersionsByModel[normModel] = new Set();
          modelVersionsByModel[normModel].add(r.model_version);
          if (!modelVersionsByCategoryModel[r.category]) modelVersionsByCategoryModel[r.category] = {};
          if (!modelVersionsByCategoryModel[r.category][normModel]) {
            modelVersionsByCategoryModel[r.category][normModel] = new Set();
          }
          modelVersionsByCategoryModel[r.category][normModel].add(r.model_version);
        }
      }
      const meta = safeJsonParse(r.meta_json, {});
      if (meta.bodyType) bodyTypes.add(meta.bodyType);
      if (meta.sizeTier) sizeTiers.add(meta.sizeTier);
    }

    const mvByModelOut = {};
    for (const [m, set] of Object.entries(modelVersionsByModel)) {
      mvByModelOut[m] = [...set];
    }
    const modelsByCatOut = {};
    for (const [cat, set] of Object.entries(modelsByCategory)) {
      modelsByCatOut[cat] = [...set];
    }
    const mvByCatModelOut = {};
    for (const [cat, mMap] of Object.entries(modelVersionsByCategoryModel)) {
      mvByCatModelOut[cat] = {};
      for (const [m, set] of Object.entries(mMap)) {
        mvByCatModelOut[cat][m] = [...set];
      }
    }
    return {
      categories,
      favoritesCount,
      guestPublicCount: counts.guestPublicCount,
      totalApprovedCount: counts.totalApprovedCount,
      themes: [...themes],
      genders: [...genders],
      ageBands: [...ageBands],
      bodyTypes: [...bodyTypes],
      sizeTiers: [...sizeTiers],
      styles: [...styles],
      models: [...models],
      modelsByCategory: modelsByCatOut,
      modelVersions: [...modelVersions],
      modelVersionsByModel: mvByModelOut,
      modelVersionsByCategoryModel: mvByCatModelOut,
    };
  }

  function createEntry(payload, { authorUsername = "studio" } = {}) {
    const title = String(payload.title || "").trim().slice(0, 160);
    if (!title) {
      const err = new Error("请填写素材标题");
      err.status = 400;
      throw err;
    }
    const category = VALID_CATEGORIES.has(payload.category) ? payload.category : "character";
    const bodyText = String(payload.body ?? payload.prompt ?? "").trim().slice(0, 20000);
    if (!bodyText) {
      const err = new Error("请填写生成提示词");
      err.status = 400;
      throw err;
    }
    const meta = payload.meta && typeof payload.meta === "object" ? { ...payload.meta } : {};
    const now = Date.now();
    const id = `ent_${crypto.randomBytes(6).toString("hex")}`;
    const imageIds = Array.isArray(payload.imageIds)
      ? payload.imageIds.filter(Boolean).slice(0, 12)
      : Array.isArray(payload.images)
        ? payload.images.filter(Boolean).slice(0, 12)
        : [];
    const published = payload.published === false ? 0 : 1;
    const guestPublic = payload.guestPublic ? 1 : 0;
    const moderationStatus = published ? "approved" : "pending";

    db.prepare(`
      INSERT INTO entries(
        id, title, category, theme, gender, age_band, style, model, model_version,
        layout_id, summary, prompt, notes, variants_json, images_json, meta_json,
        published, guest_public, moderation_status, revision, author_username, likes_count, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, ?, ?, ?, ?, 1, ?, 0, ?, ?)
    `).run(
      id,
      title,
      category,
      String(payload.theme ?? meta.theme ?? "").trim().slice(0, 60),
      String(payload.gender ?? meta.gender ?? "").trim().slice(0, 20),
      String(payload.ageBand ?? meta.ageBand ?? "").trim().slice(0, 20),
      String(payload.style ?? meta.style ?? "").trim().slice(0, 60),
      normalizeModelKey(payload.model ?? meta.model ?? "").slice(0, 60),
      String(payload.modelVersion ?? meta.modelVersion ?? "").trim().slice(0, 80),
      String(payload.layoutId ?? meta.layoutId ?? "").trim().slice(0, 80),
      String(payload.summary ?? meta.summary ?? "").trim().slice(0, 400),
      bodyText,
      String(payload.notes || "").trim().slice(0, 1200),
      JSON.stringify(imageIds),
      JSON.stringify(meta),
      published,
      guestPublic,
      moderationStatus,
      String(authorUsername || "studio").slice(0, 64),
      now,
      now
    );

    if (meta.sourceJobId) {
      db.prepare("UPDATE ai_tasks SET published_entry_id = ?, updated_at = ? WHERE id = ?").run(id, now, String(meta.sourceJobId));
    }

    return getEntry(id, "local", { includeDrafts: true });
  }

  function moderateEntry(id, decision, expectedRevision = null) {
    const row = db.prepare("SELECT * FROM entries WHERE id = ?").get(id);
    if (!row) {
      const err = new Error("条目不存在");
      err.status = 404;
      throw err;
    }
    if (expectedRevision !== null && Number(row.revision || 1) !== Number(expectedRevision)) {
      const err = new Error("条目已被他人更新，请刷新后重试");
      err.status = 409;
      err.code = "CONFLICT";
      throw err;
    }
    const nextStatus = decision === "approved" ? "approved" : "rejected";
    const nextPub = nextStatus === "approved" ? 1 : 0;
    const now = Date.now();
    db.prepare(
      "UPDATE entries SET moderation_status = ?, published = ?, revision = revision + 1, updated_at = ? WHERE id = ?"
    ).run(nextStatus, nextPub, now, id);
    return getEntry(id, "local", { includeDrafts: true });
  }

  function updateEntry(id, patch = {}, userKey = "local", { includePartStats = true } = {}) {
    const row = db.prepare("SELECT * FROM entries WHERE id = ?").get(id);
    if (!row) {
      const err = new Error("条目不存在");
      err.status = 404;
      throw err;
    }
    const nextTitle =
      patch.title !== undefined ? String(patch.title || "").trim().slice(0, 160) : row.title;
    if (!nextTitle) {
      const err = new Error("请填写素材标题");
      err.status = 400;
      throw err;
    }
    const nextGuestPublic =
      patch.guestPublic !== undefined ? (patch.guestPublic ? 1 : 0) : Number(row.guest_public || 0);
    db.prepare("UPDATE entries SET title = ?, guest_public = ?, revision = revision + 1 WHERE id = ?").run(
      nextTitle,
      nextGuestPublic,
      id
    );
    return getEntry(id, userKey, { includeDrafts: true, includePartStats });
  }

  function batchSetGuestPublic(entryIds = [], guestPublic = true) {
    const ids = [...new Set((Array.isArray(entryIds) ? entryIds : []).map((x) => String(x || "").trim()).filter(Boolean))];
    const flag = guestPublic ? 1 : 0;
    let updated = 0;
    if (ids.length > 0) {
      db.exec("BEGIN IMMEDIATE");
      try {
        const stmt = db.prepare(
          "UPDATE entries SET guest_public = ?, revision = revision + 1 WHERE id = ? AND published = 1 AND moderation_status = 'approved'"
        );
        for (const id of ids) {
          updated += Number(stmt.run(flag, id).changes || 0);
        }
        db.exec("COMMIT");
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }
    }
    return { updated, ...countGuestPublicEntries() };
  }

  function setRecentGuestPublic(count = 20, guestPublic = true) {
    const n = Math.max(1, Math.min(200, Math.round(Number(count) || 20)));
    const rows = db
      .prepare(
        "SELECT id FROM entries WHERE published = 1 AND moderation_status = 'approved' ORDER BY updated_at DESC, created_at DESC LIMIT ?"
      )
      .all(n);
    return batchSetGuestPublic(
      rows.map((r) => r.id),
      guestPublic
    );
  }

  function setCategoryGuestPublic(category = "character", guestPublic = true) {
    const cat = String(category || "").trim().toLowerCase();
    if (!["character", "monster", "scene", "prop"].includes(cat)) {
      const err = new Error("无效的分类名称");
      err.status = 400;
      throw err;
    }
    const flag = guestPublic ? 1 : 0;
    const info = db
      .prepare(
        "UPDATE entries SET guest_public = ?, revision = revision + 1 WHERE category = ? AND published = 1 AND moderation_status = 'approved' AND guest_public <> ?"
      )
      .run(flag, cat, flag);
    return { category: cat, guestPublic: Boolean(flag), updated: Number(info.changes || 0), ...countGuestPublicEntries() };
  }

  function deleteEntry(id) {
    db.prepare("UPDATE ai_tasks SET published_entry_id = '' WHERE published_entry_id = ?").run(id);
    const res = db.prepare("DELETE FROM entries WHERE id = ?").run(id);
    return Number(res.changes || 0) > 0;
  }

  function setReaction(entryId, userKey, kind, active) {
    const row = db.prepare("SELECT id FROM entries WHERE id = ?").get(entryId);
    if (!row) {
      const err = new Error("条目不存在");
      err.status = 404;
      throw err;
    }
    if (kind === "favorite") {
      if (active) {
        db.prepare("INSERT OR IGNORE INTO entry_favorites(user_key, entry_id, created_at) VALUES (?, ?, ?)").run(
          userKey,
          entryId,
          Date.now()
        );
      } else {
        db.prepare("DELETE FROM entry_favorites WHERE user_key = ? AND entry_id = ?").run(userKey, entryId);
      }
      const cnt = db.prepare("SELECT likes_count FROM entries WHERE id = ?").get(entryId);
      const favCntRow = db
        .prepare(
          "SELECT COUNT(*) AS n FROM entry_favorites ef INNER JOIN entries e ON e.id = ef.entry_id WHERE ef.user_key = ? AND e.published = 1 AND e.moderation_status = 'approved'"
        )
        .get(userKey);
      return {
        active: Boolean(active),
        likesCount: Number(cnt?.likes_count || 0),
        favoritesCount: Number(favCntRow?.n || 0),
      };
    }
    db.exec("BEGIN IMMEDIATE");
    try {
      if (active) {
        db.prepare("INSERT OR IGNORE INTO entry_likes(user_key, entry_id, created_at) VALUES (?, ?, ?)").run(
          userKey,
          entryId,
          Date.now()
        );
      } else {
        db.prepare("DELETE FROM entry_likes WHERE user_key = ? AND entry_id = ?").run(userKey, entryId);
      }
      const cnt = db.prepare("SELECT COUNT(*) AS n FROM entry_likes WHERE entry_id = ?").get(entryId);
      const likesCount = Number(cnt?.n || 0);
      db.prepare("UPDATE entries SET likes_count = ? WHERE id = ?").run(likesCount, entryId);
      db.exec("COMMIT");
      return { active: Boolean(active), likesCount };
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
  }

  // ---------- MEDIA ----------

  function findMediaBySha(sha256) {
    return db.prepare("SELECT * FROM media_files WHERE sha256 = ?").get(sha256) || null;
  }

  function findMediaById(id) {
    return db.prepare("SELECT * FROM media_files WHERE id = ?").get(id) || null;
  }

  function upsertMedia({
    id,
    filename,
    mime,
    sizeBytes,
    width = 0,
    height = 0,
    thumbFilename = "",
    thumbMime = "",
    thumbSizeBytes = 0,
    sha256,
    source,
  }) {
    const now = Date.now();
    db.prepare(`
      INSERT INTO media_files(
        id, filename, mime, size_bytes, width, height,
        thumb_filename, thumb_mime, thumb_size_bytes, sha256, source, created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(sha256) DO UPDATE SET
        filename = excluded.filename,
        mime = excluded.mime,
        size_bytes = excluded.size_bytes,
        width = excluded.width,
        height = excluded.height,
        thumb_filename = CASE WHEN excluded.thumb_filename <> '' THEN excluded.thumb_filename ELSE media_files.thumb_filename END,
        thumb_mime = CASE WHEN excluded.thumb_mime <> '' THEN excluded.thumb_mime ELSE media_files.thumb_mime END,
        thumb_size_bytes = CASE WHEN excluded.thumb_size_bytes > 0 THEN excluded.thumb_size_bytes ELSE media_files.thumb_size_bytes END
    `).run(
      id,
      filename,
      mime,
      sizeBytes,
      Number(width || 0),
      Number(height || 0),
      String(thumbFilename || ""),
      String(thumbMime || ""),
      Number(thumbSizeBytes || 0),
      sha256,
      source,
      now
    );
    return findMediaBySha(sha256);
  }

  // ---------- AI TASKS ----------

  function formatTaskRow(row) {
    if (!row) return null;
    const meta = safeJsonParse(row.meta_json, {});
    const params = meta.params && typeof meta.params === "object"
      ? meta.params
      : {
          prompt: row.prompt || "",
          title: row.title || "",
          aspectRatio: meta.aspectRatio || "16:9",
          resolution: meta.resolution || "1K",
          layoutKey: meta.layoutKey || "",
          goal: meta.goal || "",
          count: meta.count || 1,
        };
    const output = meta.output && typeof meta.output === "object" ? { ...meta.output } : {};
    if (row.result_text && !output.text) output.text = row.result_text;
    if (row.image_id) output.imageId = row.image_id;
    let catalogEntry = null;
    if (row.published_entry_id) {
      const linked = db
        .prepare("SELECT id, published, moderation_status FROM entries WHERE id = ?")
        .get(row.published_entry_id);
      if (linked) {
        const modStatus = linked.moderation_status || (linked.published ? "approved" : "pending");
        const isPublished = Boolean(linked.published) || modStatus === "approved";
        catalogEntry = {
          id: linked.id,
          published: isPublished,
          moderationStatus: modStatus,
        };
      }
    }
    return {
      id: row.id,
      idempotencyKey: row.idempotency_key || "",
      mode: row.task_type || "image",
      status: row.status || "queued",
      modelId: row.model || "",
      params,
      output,
      imageId: row.image_id || "",
      attempt: Number(meta.attempt || 1),
      errorCode: meta.errorCode || "",
      errorMessage: row.error || "",
      catalogEntry,
      ownerUserKey: row.owner_user_key || "",
      createdAt: toIso(row.created_at),
      updatedAt: toIso(row.updated_at),
    };
  }

  function createTask(payload) {
    const id = `tsk_${crypto.randomBytes(6).toString("hex")}`;
    const now = Date.now();
    const meta = {
      params: payload.params || {},
      output: payload.output || {},
      errorCode: payload.errorCode || "",
    };
    db.prepare(`
      INSERT INTO ai_tasks(
        id, idempotency_key, owner_user_key, task_type, status, title, category, prompt, result_text, image_id,
        model, meta_json, error, published_entry_id, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?)
    `).run(
      id,
      String(payload.idempotencyKey || "").slice(0, 128),
      String(payload.ownerUserKey || "").slice(0, 64),
      String(payload.mode || payload.taskType || "image"),
      String(payload.status || "running"),
      String(payload.params?.title || payload.title || "").slice(0, 160),
      VALID_CATEGORIES.has(payload.category) ? payload.category : "character",
      String(payload.params?.prompt || payload.prompt || "").slice(0, 20000),
      String(payload.output?.text || payload.resultText || ""),
      String(payload.imageId || ""),
      String(payload.modelId || payload.model || "").slice(0, 120),
      JSON.stringify(meta),
      String(payload.errorMessage || payload.error || ""),
      now,
      now
    );
    return getTask(id);
  }

  function updateTask(id, patch) {
    const existing = db.prepare("SELECT * FROM ai_tasks WHERE id = ?").get(id);
    if (!existing) return null;
    const prevMeta = safeJsonParse(existing.meta_json, {});
    const nextMeta = {
      ...prevMeta,
      params: patch.params !== undefined ? patch.params : prevMeta.params || {},
      output: patch.output !== undefined ? patch.output : prevMeta.output || {},
      errorCode: patch.errorCode !== undefined ? patch.errorCode : prevMeta.errorCode || "",
      attempt: patch.attempt !== undefined ? Number(patch.attempt) : Number(prevMeta.attempt || 1),
    };
    const now = Date.now();
    const nextResultText =
      patch.resultText !== undefined
        ? patch.resultText
        : patch.output?.text !== undefined
          ? patch.output.text
          : existing.result_text;
    db.prepare(`
      UPDATE ai_tasks SET
        status = ?, result_text = ?, image_id = ?, error = ?,
        published_entry_id = ?, meta_json = ?, updated_at = ?
      WHERE id = ?
    `).run(
      patch.status ?? existing.status,
      nextResultText,
      patch.imageId ?? existing.image_id,
      patch.errorMessage ?? patch.error ?? existing.error,
      patch.publishedEntryId ?? existing.published_entry_id,
      JSON.stringify(nextMeta),
      now,
      id
    );
    return getTask(id);
  }

  function renameTask(id, title) {
    const existing = db.prepare("SELECT * FROM ai_tasks WHERE id = ?").get(id);
    if (!existing) {
      const err = new Error("任务不存在");
      err.status = 404;
      throw err;
    }
    const cleanTitle = String(title || "").trim().slice(0, 160);
    if (!cleanTitle) {
      const err = new Error("请填写任务标题");
      err.status = 400;
      throw err;
    }
    const prevMeta = safeJsonParse(existing.meta_json, {});
    const nextMeta = {
      ...prevMeta,
      params: { ...(prevMeta.params || {}), title: cleanTitle },
    };
    db.prepare("UPDATE ai_tasks SET title = ?, meta_json = ?, updated_at = ? WHERE id = ?").run(
      cleanTitle,
      JSON.stringify(nextMeta),
      Date.now(),
      id
    );
    return getTask(id);
  }

  function getTask(id) {
    const row = db.prepare("SELECT * FROM ai_tasks WHERE id = ?").get(id);
    return formatTaskRow(row);
  }

  function findTasksByIdempotencyKey(key, ownerUserKey = "") {
    const k = String(key || "").trim();
    if (!k) return [];
    const owner = String(ownerUserKey || "").trim();
    const rows = owner
      ? db.prepare("SELECT * FROM ai_tasks WHERE idempotency_key = ? AND owner_user_key = ? ORDER BY created_at ASC").all(k, owner)
      : db.prepare("SELECT * FROM ai_tasks WHERE idempotency_key = ? ORDER BY created_at ASC").all(k);
    return rows.map(formatTaskRow);
  }

  const ACTIVE_TASK_STATUSES = ["queued", "submitting", "running", "moderating_output", "saving"];

  function listTasks(params = {}) {
    const opts = typeof params === "number" ? { limit: params } : (params && typeof params === "object" ? params : {});
    const rawLimit = Number(opts.limit ?? 40);
    const limit = Math.max(1, Math.min(200, Number.isFinite(rawLimit) ? Math.trunc(rawLimit) : 40));
    const rawOffset = Number(opts.offset ?? 0);
    const offset = Math.max(0, Number.isFinite(rawOffset) ? Math.trunc(rawOffset) : 0);
    const filter = String(opts.filter || "all").trim();
    const ownerUserKey = String(opts.ownerUserKey || "").trim();

    const baseClauses = [];
    const baseArgs = [];
    if (ownerUserKey) {
      baseClauses.push("owner_user_key = ?");
      baseArgs.push(ownerUserKey);
    }

    const clauses = [...baseClauses];
    const args = [...baseArgs];
    if (filter === "image") {
      clauses.push("(task_type = 'image' OR task_type = '')");
    } else if (filter === "agent") {
      clauses.push("(task_type != 'image' AND task_type != '')");
    } else if (filter === "active") {
      const ph = ACTIVE_TASK_STATUSES.map(() => "?").join(",");
      clauses.push(`(status IN (${ph}) OR status = '')`);
      args.push(...ACTIVE_TASK_STATUSES);
    } else if (filter === "done") {
      clauses.push("status = 'succeeded'");
    }
    const whereSql = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    const baseWhereSql = baseClauses.length ? `WHERE ${baseClauses.join(" AND ")}` : "";

    const total = Number(db.prepare(`SELECT COUNT(*) AS n FROM ai_tasks ${whereSql}`).get(...args)?.n || 0);
    const allTotal =
      clauses.length !== baseClauses.length
        ? Number(db.prepare(`SELECT COUNT(*) AS n FROM ai_tasks ${baseWhereSql}`).get(...baseArgs)?.n || 0)
        : total;
    const activePh = ACTIVE_TASK_STATUSES.map(() => "?").join(",");
    const activeWhere = baseClauses.length
      ? `WHERE ${baseClauses.join(" AND ")} AND (status IN (${activePh}) OR status = '')`
      : `WHERE status IN (${activePh}) OR status = ''`;
    const hasActive = Boolean(
      db.prepare(`SELECT 1 FROM ai_tasks ${activeWhere} LIMIT 1`).get(...baseArgs, ...ACTIVE_TASK_STATUSES)
    );
    const rows = db
      .prepare(`SELECT * FROM ai_tasks ${whereSql} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`)
      .all(...args, limit, offset);
    return {
      total,
      allTotal,
      hasActive,
      items: rows.map(formatTaskRow),
    };
  }

  function deleteTask(id) {
    const res = db.prepare("DELETE FROM ai_tasks WHERE id = ?").run(id);
    return Number(res.changes || 0) > 0;
  }

  function cancelTask(id) {
    const row = db.prepare("SELECT * FROM ai_tasks WHERE id = ?").get(id);
    if (!row) return null;
    if (row.status === "queued" || row.status === "running") {
      return updateTask(id, { status: "cancelled", errorMessage: "已手动取消" });
    }
    return formatTaskRow(row);
  }

  // ---------- CUSTOM PARTS ----------

  function resolvePartSources(rows, { includeDrafts = true } = {}) {
    const entryIds = new Set();
    const taskIds = new Set();
    for (const r of rows) {
      const ref = String(r.source_ref || "").trim();
      if (!ref) continue;
      if (r.source_type === "catalog_entry") entryIds.add(ref);
      else if (r.source_type === "generated_task") taskIds.add(ref);
    }
    const taskMap = new Map();
    if (taskIds.size > 0) {
      const ids = [...taskIds];
      const ph = ids.map(() => "?").join(",");
      const tRows = db
        .prepare(`SELECT id, title, image_id, published_entry_id FROM ai_tasks WHERE id IN (${ph})`)
        .all(...ids);
      for (const t of tRows) {
        taskMap.set(t.id, t);
        if (t.published_entry_id) entryIds.add(t.published_entry_id);
      }
    }
    const entryMap = new Map();
    if (entryIds.size > 0) {
      const ids = [...entryIds];
      const ph = ids.map(() => "?").join(",");
      const eRows = db
        .prepare(`SELECT id, title, images_json, published, moderation_status FROM entries WHERE id IN (${ph})`)
        .all(...ids);
      for (const e of eRows) {
        if (!includeDrafts && (!e.published || e.moderation_status !== "approved")) continue;
        const imgs = safeJsonParse(e.images_json, []);
        entryMap.set(e.id, {
          id: e.id,
          title: e.title || "",
          imageId: Array.isArray(imgs) && imgs[0] ? String(imgs[0]) : "",
        });
      }
    }
    const out = new Map();
    for (const r of rows) {
      const ref = String(r.source_ref || "").trim();
      if (!ref) continue;
      if (r.source_type === "catalog_entry") {
        const entry = entryMap.get(ref);
        if (entry) {
          out.set(r.id, {
            sourceEntryId: entry.id,
            sourceEntryTitle: entry.title,
            sourceImageId: entry.imageId,
            sourceTaskId: "",
          });
        }
      } else if (r.source_type === "generated_task") {
        const task = taskMap.get(ref);
        if (task) {
          const pubEntry = task.published_entry_id ? entryMap.get(task.published_entry_id) : null;
          out.set(r.id, {
            sourceEntryId: pubEntry?.id || "",
            sourceEntryTitle: pubEntry?.title || task.title || "",
            sourceImageId: pubEntry?.imageId || (includeDrafts ? task.image_id || "" : ""),
            sourceTaskId: includeDrafts ? task.id : "",
          });
        }
      }
    }
    return out;
  }

  function formatPartRow(r, sourceInfo = null) {
    const subj = normalizeSubjectType(r.subject_type);
    const label = String(r.short_label || "").trim() || String(r.description || "").trim().slice(0, 18);
    return {
      id: r.id,
      subjectType: subj,
      slotKey: r.slot_key,
      shortLabel: label,
      short: label,
      title: label,
      description: r.description,
      theme: r.theme,
      gender: r.gender,
      ageBands: safeJsonParse(r.age_bands_json, []),
      bodyType: r.body_type,
      sizeTier: r.size_tier,
      sceneType: subj === "scene" ? r.body_type || "" : "",
      sceneTime: subj === "scene" ? r.size_tier || "" : "",
      propType: subj === "prop" ? r.body_type || "" : "",
      propMaterial: subj === "prop" ? r.size_tier || "" : "",
      style: normalizeCanonicalStyle(r.style || ""),
      contentHash: r.content_hash,
      sourceType: r.source_type,
      sourceRef: r.source_ref,
      sourceEntryId: sourceInfo?.sourceEntryId || "",
      sourceEntryTitle: sourceInfo?.sourceEntryTitle || "",
      sourceImageId: sourceInfo?.sourceImageId || "",
      sourceTaskId: sourceInfo?.sourceTaskId || "",
      createdAt: toIso(r.created_at),
    };
  }

  function listParts({ subjectType = "", slotKey = "", q = "" } = {}) {
    const clauses = [];
    const args = [];
    if (VALID_SUBJECT_TYPES.has(subjectType)) {
      clauses.push("subject_type = ?");
      args.push(subjectType);
    }
    if (q) {
      const like = `%${String(q).trim()}%`;
      clauses.push("(short_label LIKE ? OR description LIKE ? OR theme LIKE ? OR slot_key LIKE ? OR style LIKE ?)");
      args.push(like, like, like, like, like);
    }
    const whereSql = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    const allMatching = db
      .prepare(`SELECT * FROM custom_parts ${whereSql} ORDER BY created_at DESC LIMIT 1000`)
      .all(...args);
    const slotCounts = { all: allMatching.length };
    for (const r of allMatching) {
      slotCounts[r.slot_key] = (slotCounts[r.slot_key] || 0) + 1;
    }
    const cleanSlot = String(slotKey || "").trim();
    const filtered = cleanSlot ? allMatching.filter((r) => r.slot_key === cleanSlot) : allMatching;
    const page = filtered.slice(0, 500);
    const sourceMap = resolvePartSources(page, { includeDrafts: true });
    return {
      total: filtered.length,
      unfilteredTotal: allMatching.length,
      slotCounts,
      items: page.map((r) => formatPartRow(r, sourceMap.get(r.id))),
    };
  }

  function getGroupedPublicParts({ includeDrafts = false } = {}) {
    const rows = db.prepare("SELECT * FROM custom_parts ORDER BY created_at DESC").all();
    const sourceMap = resolvePartSources(rows, { includeDrafts });
    const grouped = { character: {}, monster: {}, scene: {}, prop: {} };
    for (const r of rows) {
      const subj = normalizeSubjectType(r.subject_type);
      const label = String(r.short_label || "").trim() || String(r.description || "").trim().slice(0, 16);
      const src = sourceMap.get(r.id);
      const item = {
        id: r.id,
        title: label,
        short: label,
        shortLabel: label,
        label,
        description: r.description,
        value: r.description,
        theme: r.theme || "",
        gender: r.gender || "",
        ageBands: safeJsonParse(r.age_bands_json, []),
        bodyType: r.body_type || "",
        sizeTier: r.size_tier || "",
        sceneType: subj === "scene" ? r.body_type || "" : "",
        sceneTime: subj === "scene" ? r.size_tier || "" : "",
        propType: subj === "prop" ? r.body_type || "" : "",
        propMaterial: subj === "prop" ? r.size_tier || "" : "",
        style: normalizeCanonicalStyle(r.style || ""),
        sourceEntryId: src?.sourceEntryId || "",
        sourceEntryTitle: src?.sourceEntryTitle || "",
        sourceImageId: src?.sourceImageId || "",
        learned: true,
      };
      const target = grouped[subj];
      if (!target[r.slot_key]) target[r.slot_key] = [];
      target[r.slot_key].push(item);
    }
    return grouped;
  }

  function insertPartsBatch({ items = [], sourceType = "external_prompt", sourceRef = "" } = {}) {
    const now = Date.now();
    let insertedCount = 0;
    let skippedDuplicates = 0;
    const stmt = db.prepare(`
      INSERT OR IGNORE INTO custom_parts(
        id, subject_type, slot_key, short_label, description, theme, gender, age_bands_json,
        body_type, size_tier, style, content_hash, source_type, source_ref, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const raw of Array.isArray(items) ? items.slice(0, 100) : []) {
      const desc = String(raw.description || "").trim().slice(0, 600);
      const subjectType = normalizeSubjectType(raw.subjectType);
      const slotKey = normalizePartSlotKey(subjectType, raw.slotKey) || String(raw.slotKey || "").trim().slice(0, 40);
      if (desc.length < 4 || !slotKey) continue;
      const hash = crypto
        .createHash("sha256")
        .update(`${subjectType}:${slotKey}:${desc.toLowerCase()}`)
        .digest("hex")
        .slice(0, 32);
      const isChar = subjectType === "character";
      const metaPrimary =
        subjectType === "monster"
          ? String(raw.bodyType || "").trim().slice(0, 40)
          : subjectType === "scene"
            ? String(raw.sceneType || raw.bodyType || "").trim().slice(0, 40)
            : subjectType === "prop"
              ? String(raw.propType || raw.bodyType || "").trim().slice(0, 40)
              : "";
      const metaSecondary =
        subjectType === "monster"
          ? String(raw.sizeTier || "").trim().slice(0, 40)
          : subjectType === "scene"
            ? String(raw.sceneTime || raw.sizeTier || "").trim().slice(0, 40)
            : subjectType === "prop"
              ? String(raw.propMaterial || raw.sizeTier || "").trim().slice(0, 40)
              : "";
      const res = stmt.run(
        `prt_${crypto.randomBytes(6).toString("hex")}`,
        subjectType,
        slotKey,
        String(raw.shortLabel || desc.slice(0, 16)).trim().slice(0, 40),
        desc,
        String(raw.theme || "").trim().slice(0, 40),
        isChar ? String(raw.gender || "").trim().slice(0, 16) : "",
        JSON.stringify(isChar && Array.isArray(raw.ageBands) ? raw.ageBands : []),
        metaPrimary,
        metaSecondary,
        normalizeCanonicalStyle(raw.style || "").slice(0, 40),
        hash,
        String(sourceType || "external_prompt").slice(0, 40),
        String(sourceRef || "").slice(0, 120),
        now
      );
      if (Number(res.changes || 0) > 0) insertedCount += 1;
      else skippedDuplicates += 1;
    }
    return { insertedCount, skippedDuplicates };
  }

  function updatePart(id, patch = {}) {
    const cur = db.prepare("SELECT * FROM custom_parts WHERE id = ?").get(id);
    if (!cur) {
      const err = new Error("配件不存在");
      err.status = 404;
      throw err;
    }
    const subjectType = normalizeSubjectType(cur.subject_type);
    const isChar = subjectType === "character";
    const nextSlotRaw = patch.slotKey !== undefined ? String(patch.slotKey || "").trim() : cur.slot_key;
    const nextSlotKey = normalizePartSlotKey(subjectType, nextSlotRaw);
    if (!nextSlotKey) {
      const err = new Error("槽位分类无效");
      err.status = 400;
      throw err;
    }
    const nextDesc = (patch.description !== undefined ? String(patch.description || "") : cur.description)
      .trim()
      .slice(0, 600);
    if (nextDesc.length < 4) {
      const err = new Error("部件描述至少需要 4 个字符");
      err.status = 400;
      throw err;
    }
    const nextShortLabel =
      (patch.shortLabel !== undefined ? String(patch.shortLabel || "") : cur.short_label).trim().slice(0, 40) ||
      nextDesc.slice(0, 16);
    const nextTheme = (patch.theme !== undefined ? String(patch.theme || "") : cur.theme).trim().slice(0, 40);
    const nextGender = isChar
      ? (patch.gender !== undefined ? String(patch.gender || "") : cur.gender).trim().slice(0, 16)
      : "";
    const nextAgeBands = isChar
      ? patch.ageBands !== undefined
        ? Array.isArray(patch.ageBands)
          ? patch.ageBands
          : []
        : safeJsonParse(cur.age_bands_json, [])
      : [];
    const primaryPatch =
      subjectType === "scene"
        ? (patch.sceneType !== undefined ? patch.sceneType : patch.bodyType)
        : subjectType === "prop"
          ? (patch.propType !== undefined ? patch.propType : patch.bodyType)
          : patch.bodyType;
    const secondaryPatch =
      subjectType === "scene"
        ? (patch.sceneTime !== undefined ? patch.sceneTime : patch.sizeTier)
        : subjectType === "prop"
          ? (patch.propMaterial !== undefined ? patch.propMaterial : patch.sizeTier)
          : patch.sizeTier;
    const nextBodyType = !isChar
      ? (primaryPatch !== undefined ? String(primaryPatch || "") : cur.body_type).trim().slice(0, 40)
      : "";
    const nextSizeTier = !isChar
      ? (secondaryPatch !== undefined ? String(secondaryPatch || "") : cur.size_tier).trim().slice(0, 40)
      : "";
    const nextStyle = normalizeCanonicalStyle(patch.style !== undefined ? String(patch.style || "") : cur.style).slice(0, 40);
    const contentHash = crypto
      .createHash("sha256")
      .update(`${subjectType}:${nextSlotKey}:${nextDesc.toLowerCase()}`)
      .digest("hex")
      .slice(0, 32);
    const dup = db
      .prepare("SELECT id FROM custom_parts WHERE content_hash = ? AND id <> ?")
      .get(contentHash, id);
    if (dup) {
      const err = new Error("同槽位已存在完全相同的部件描述");
      err.status = 409;
      err.code = "DUPLICATE_PART";
      throw err;
    }
    db.prepare(`
      UPDATE custom_parts SET
        slot_key = ?, short_label = ?, description = ?, theme = ?,
        gender = ?, age_bands_json = ?, body_type = ?, size_tier = ?,
        style = ?, content_hash = ?
      WHERE id = ?
    `).run(
      nextSlotKey,
      nextShortLabel,
      nextDesc,
      nextTheme,
      nextGender,
      JSON.stringify(nextAgeBands),
      nextBodyType,
      nextSizeTier,
      nextStyle,
      contentHash,
      id
    );
    const updated = db.prepare("SELECT * FROM custom_parts WHERE id = ?").get(id);
    const sourceMap = resolvePartSources(updated ? [updated] : [], { includeDrafts: true });
    return formatPartRow(updated, sourceMap.get(id));
  }

  function hasPartHash(hash) {
    return Boolean(db.prepare("SELECT 1 FROM custom_parts WHERE content_hash = ?").get(hash));
  }

  function deletePart(id) {
    const res = db.prepare("DELETE FROM custom_parts WHERE id = ?").run(id);
    return Number(res.changes || 0) > 0;
  }

  // ---------- CUSTOM RECIPES ----------

  function formatRecipeRow(r) {
    if (!r) return null;
    const previewIds = safeJsonParse(r.preview_image_ids_json, []);
    return {
      id: r.id,
      slug: r.slug,
      code: r.code || "",
      subjectType: r.subject_type,
      bodyType: r.body_type,
      sizeTier: r.size_tier,
      labelZh: r.label_zh,
      labelEn: r.label_en,
      badgeZh: r.badge_zh,
      badgeEn: r.badge_en,
      contrastFormula: r.contrast_formula,
      theme: r.theme,
      style: normalizeCanonicalStyle(r.style || ""),
      layoutId: r.layout_id,
      backdropId: r.backdrop_id,
      motifId: r.motif_id,
      paletteId: r.palette_id,
      flavorIds: safeJsonParse(r.flavor_ids_json, []),
      customFlavors: safeJsonParse(r.custom_flavors_json, []),
      paletteSwatches: safeJsonParse(r.palette_swatches_json, []),
      palettePrompt: r.palette_prompt,
      backdropPrompt: r.backdrop_prompt,
      sourceType: r.source_type,
      sourceExcerpt: r.source_excerpt,
      status: r.status,
      sortOrder: Number(r.sort_order ?? 100),
      previewImageId: r.preview_image_id || previewIds[0] || "",
      previewImageIds: previewIds,
      createdAt: toIso(r.created_at),
      updatedAt: toIso(r.updated_at),
    };
  }

  function listRecipes({ subjectType = "", status = "", q = "" } = {}) {
    const allRows = db.prepare("SELECT * FROM custom_recipes ORDER BY sort_order ASC, updated_at DESC").all();
    const counts = { pending: 0, published: 0, rejected: 0, archived: 0, all: allRows.length };
    const subjectCounts = { all: allRows.length, character: 0, monster: 0, scene: 0, prop: 0 };
    for (const r of allRows) {
      if (Object.hasOwn(counts, r.status)) counts[r.status] += 1;
      const st = normalizeSubjectType(r.subject_type);
      subjectCounts[st] = (subjectCounts[st] || 0) + 1;
    }
    let filtered = allRows;
    if (VALID_SUBJECT_TYPES.has(subjectType)) {
      filtered = filtered.filter((r) => normalizeSubjectType(r.subject_type) === subjectType);
    }
    if (status && status !== "all") {
      filtered = filtered.filter((r) => r.status === status);
    }
    if (q) {
      const low = String(q).trim().toLowerCase();
      filtered = filtered.filter(
        (r) =>
          r.label_zh.toLowerCase().includes(low) ||
          r.label_en.toLowerCase().includes(low) ||
          r.theme.toLowerCase().includes(low) ||
          r.contrast_formula.toLowerCase().includes(low)
      );
    }
    return {
      items: filtered.map(formatRecipeRow),
      counts,
      subjectCounts,
    };
  }

  function listPublicRecipes() {
    const rows = db.prepare("SELECT * FROM custom_recipes ORDER BY sort_order ASC, updated_at DESC").all();
    const managedSlugs = rows.map((r) => r.slug);
    const published = rows.filter((r) => r.status === "published").map(formatRecipeRow);
    return { items: published, managedSlugs };
  }

  function getRecipe(id) {
    const row = db.prepare("SELECT * FROM custom_recipes WHERE id = ?").get(id);
    return formatRecipeRow(row);
  }

  function hasRecipePreview(previewImageId, previewImageIds) {
    if (String(previewImageId || "").trim()) return true;
    return Array.isArray(previewImageIds) && previewImageIds.some((x) => Boolean(String(x || "").trim()));
  }

  function createRecipe(payload) {
    const labelZh = String(payload.labelZh || "").trim().slice(0, 80);
    if (!labelZh) {
      const err = new Error("请填写配方中文名称");
      err.status = 400;
      throw err;
    }
    const id = `rcp_${crypto.randomBytes(6).toString("hex")}`;
    const slug = String(payload.slug || id).trim().slice(0, 80);
    const now = Date.now();
    const previewIds = Array.isArray(payload.previewImageIds)
      ? payload.previewImageIds.map((x) => String(x || "").trim()).filter(Boolean)
      : [];
    const previewId = String(payload.previewImageId || previewIds[0] || "").trim();
    if (previewId && !previewIds.includes(previewId)) {
      previewIds.unshift(previewId);
    }
    const requestedStatus = ["pending", "published", "rejected", "archived"].includes(payload.status)
      ? payload.status
      : "pending";
    if (requestedStatus === "published" && !hasRecipePreview(previewId, previewIds)) {
      const err = new Error("大师配方必须先在「大师配方库」生成至少 1 张样图后才能上架");
      err.status = 400;
      err.code = "PREVIEW_REQUIRED";
      throw err;
    }
    const nextSubj = normalizeSubjectType(payload.subjectType);
    const nextStyle = normalizeCanonicalStyle(payload.style || "").slice(0, 40);
    const nextFlavorIds = harmonizeFlavorIdsForStyle(
      Array.isArray(payload.flavorIds) ? payload.flavorIds : [],
      nextStyle,
      { subjectType: nextSubj }
    );
    const nextCustomFlavors = sanitizeCustomFlavorsForStyle(
      Array.isArray(payload.customFlavors) ? payload.customFlavors : [],
      nextStyle
    );
    db.prepare(`
      INSERT INTO custom_recipes(
        id, slug, code, subject_type, body_type, size_tier, label_zh, label_en, badge_zh, badge_en,
        contrast_formula, theme, style, layout_id, backdrop_id, motif_id, palette_id,
        flavor_ids_json, custom_flavors_json, palette_swatches_json, palette_prompt, backdrop_prompt,
        source_type, source_excerpt, status, sort_order, preview_image_id, preview_image_ids_json,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      slug,
      String(payload.code || "").slice(0, 32),
      nextSubj,
      String(payload.bodyType || "").slice(0, 40),
      String(payload.sizeTier || "").slice(0, 40),
      labelZh,
      String(payload.labelEn || labelZh).slice(0, 80),
      String(payload.badgeZh || "").slice(0, 32),
      String(payload.badgeEn || "").slice(0, 32),
      String(payload.contrastFormula || "").slice(0, 200),
      String(payload.theme || "").slice(0, 40),
      nextStyle,
      String(payload.layoutId || "").slice(0, 60),
      String(payload.backdropId || "").slice(0, 60),
      String(payload.motifId || "").slice(0, 60),
      String(payload.paletteId || "").slice(0, 60),
      JSON.stringify(nextFlavorIds),
      JSON.stringify(nextCustomFlavors),
      JSON.stringify(Array.isArray(payload.paletteSwatches) ? payload.paletteSwatches : []),
      String(payload.palettePrompt || "").slice(0, 600),
      String(payload.backdropPrompt || "").slice(0, 600),
      String(payload.sourceType || "manual").slice(0, 32),
      String(payload.sourceExcerpt || "").slice(0, 600),
      requestedStatus,
      Number(payload.sortOrder ?? 100),
      previewId,
      JSON.stringify(previewIds),
      now,
      now
    );
    return getRecipe(id);
  }

  function updateRecipe(id, patch = {}) {
    const cur = db.prepare("SELECT * FROM custom_recipes WHERE id = ?").get(id);
    if (!cur) {
      const err = new Error("配方不存在");
      err.status = 404;
      throw err;
    }
    const curPreviewIds = safeJsonParse(cur.preview_image_ids_json, []);
    const nextPreviewIds =
      patch.previewImageIds !== undefined
        ? (Array.isArray(patch.previewImageIds) ? patch.previewImageIds : [])
            .map((x) => String(x || "").trim())
            .filter(Boolean)
        : curPreviewIds;
    const nextPreviewId =
      patch.previewImageId !== undefined
        ? String(patch.previewImageId || "").trim()
        : patch.previewImageIds !== undefined
          ? String(nextPreviewIds[0] || "")
          : String(cur.preview_image_id || "");
    const nextHasPreview = hasRecipePreview(nextPreviewId, nextPreviewIds);
    const hasStatusPatch =
      patch.status !== undefined && ["pending", "published", "rejected", "archived"].includes(patch.status);
    let nextStatus = hasStatusPatch ? patch.status : cur.status;
    if (hasStatusPatch && patch.status === "published" && !nextHasPreview) {
      if (cur.status !== "published" || patch.previewImageId !== undefined || patch.previewImageIds !== undefined) {
        const err = new Error("请先在「大师配方库」为该配方生成至少 1 张样图后再上架");
        err.status = 400;
        err.code = "PREVIEW_REQUIRED";
        throw err;
      }
    }
    // Removing the last preview image from a published recipe demotes it back to draft/pending
    if (
      !hasStatusPatch &&
      cur.status === "published" &&
      (patch.previewImageId !== undefined || patch.previewImageIds !== undefined) &&
      !nextHasPreview
    ) {
      nextStatus = "pending";
    }
    const now = Date.now();
    const nextSubj = patch.subjectType !== undefined ? normalizeSubjectType(patch.subjectType) : cur.subject_type;
    const nextStyle = normalizeCanonicalStyle(patch.style !== undefined ? String(patch.style || "") : cur.style);
    const rawNextFlavorIds =
      patch.flavorIds !== undefined
        ? Array.isArray(patch.flavorIds)
          ? patch.flavorIds
          : []
        : safeJsonParse(cur.flavor_ids_json, []);
    const rawNextCustomFlavors =
      patch.customFlavors !== undefined
        ? Array.isArray(patch.customFlavors)
          ? patch.customFlavors
          : []
        : safeJsonParse(cur.custom_flavors_json, []);
    const nextFlavorIds = harmonizeFlavorIdsForStyle(rawNextFlavorIds, nextStyle, { subjectType: nextSubj });
    const nextCustomFlavors = sanitizeCustomFlavorsForStyle(rawNextCustomFlavors, nextStyle);
    db.prepare(`
      UPDATE custom_recipes SET
        subject_type = ?, body_type = ?, size_tier = ?, label_zh = ?, label_en = ?,
        badge_zh = ?, badge_en = ?, contrast_formula = ?, theme = ?, style = ?,
        layout_id = ?, backdrop_id = ?, motif_id = ?, palette_id = ?,
        flavor_ids_json = ?, custom_flavors_json = ?, palette_swatches_json = ?,
        palette_prompt = ?, backdrop_prompt = ?, status = ?, sort_order = ?,
        preview_image_id = ?, preview_image_ids_json = ?, updated_at = ?
      WHERE id = ?
    `).run(
      nextSubj,
      patch.bodyType !== undefined ? String(patch.bodyType || "") : cur.body_type,
      patch.sizeTier !== undefined ? String(patch.sizeTier || "") : cur.size_tier,
      patch.labelZh !== undefined ? String(patch.labelZh || "").trim() || cur.label_zh : cur.label_zh,
      patch.labelEn !== undefined ? String(patch.labelEn || "") : cur.label_en,
      patch.badgeZh !== undefined ? String(patch.badgeZh || "") : cur.badge_zh,
      patch.badgeEn !== undefined ? String(patch.badgeEn || "") : cur.badge_en,
      patch.contrastFormula !== undefined ? String(patch.contrastFormula || "") : cur.contrast_formula,
      patch.theme !== undefined ? String(patch.theme || "") : cur.theme,
      nextStyle,
      patch.layoutId !== undefined ? String(patch.layoutId || "") : cur.layout_id,
      patch.backdropId !== undefined ? String(patch.backdropId || "") : cur.backdrop_id,
      patch.motifId !== undefined ? String(patch.motifId || "") : cur.motif_id,
      patch.paletteId !== undefined ? String(patch.paletteId || "") : cur.palette_id,
      JSON.stringify(nextFlavorIds),
      JSON.stringify(nextCustomFlavors),
      patch.paletteSwatches !== undefined
        ? JSON.stringify(Array.isArray(patch.paletteSwatches) ? patch.paletteSwatches : [])
        : cur.palette_swatches_json,
      patch.palettePrompt !== undefined ? String(patch.palettePrompt || "") : cur.palette_prompt,
      patch.backdropPrompt !== undefined ? String(patch.backdropPrompt || "") : cur.backdrop_prompt,
      nextStatus,
      patch.sortOrder !== undefined ? Number(patch.sortOrder) : cur.sort_order,
      nextPreviewId,
      JSON.stringify(nextPreviewIds),
      now,
      id
    );
    return getRecipe(id);
  }

  function batchUpdateRecipeStatus(ids, status) {
    if (!["pending", "published", "rejected", "archived"].includes(status)) {
      return { updated: 0, skippedNoPreview: 0 };
    }
    const now = Date.now();
    const getStmt = db.prepare("SELECT id, preview_image_id, preview_image_ids_json FROM custom_recipes WHERE id = ?");
    const stmt = db.prepare("UPDATE custom_recipes SET status = ?, updated_at = ? WHERE id = ?");
    let updated = 0;
    let skippedNoPreview = 0;
    for (const rawId of Array.isArray(ids) ? ids : []) {
      const id = String(rawId || "").trim();
      if (!id) continue;
      if (status === "published") {
        const row = getStmt.get(id);
        if (!row) continue;
        const previewIds = safeJsonParse(row.preview_image_ids_json, []);
        if (!hasRecipePreview(row.preview_image_id, previewIds)) {
          skippedNoPreview += 1;
          continue;
        }
      }
      updated += Number(stmt.run(status, now, id).changes || 0);
    }
    return { updated, skippedNoPreview };
  }

  function deleteRecipe(id) {
    const res = db.prepare("DELETE FROM custom_recipes WHERE id = ?").run(id);
    return Number(res.changes || 0) > 0;
  }

  function close() {
    db.close();
  }

  return {
    db,
    getSetting,
    setSetting,
    listEntries,
    getEntry,
    countGuestPublicEntries,
    isMediaGuestPublic,
    isMediaOwnedByTaskUser,
    isMediaUsedByPublishedRecipe,
    getFacets,
    createEntry,
    updateEntry,
    batchSetGuestPublic,
    setRecentGuestPublic,
    setCategoryGuestPublic,
    moderateEntry,
    deleteEntry,
    setReaction,
    findMediaBySha,
    findMediaById,
    upsertMedia,
    createTask,
    updateTask,
    renameTask,
    getTask,
    findTasksByIdempotencyKey,
    listTasks,
    deleteTask,
    cancelTask,
    listParts,
    getGroupedPublicParts,
    insertPartsBatch,
    updatePart,
    hasPartHash,
    deletePart,
    listRecipes,
    listPublicRecipes,
    getRecipe,
    createRecipe,
    updateRecipe,
    batchUpdateRecipeStatus,
    deleteRecipe,
    close,
  };
}
