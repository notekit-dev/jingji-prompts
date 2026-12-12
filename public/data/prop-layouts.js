/**
 * Dedicated multi-view layouts, style baselines, built-in pools, and 6-slot specs
 * for Prop / Weapon / Artifact customization in Prompt Studio.
 */
import { sanitizeSubjectBodyForLayout } from "./layout-clean.js";

export const propThemeOptions = Object.freeze([
  "古风仙侠",
  "西方奇幻",
  "赛博科幻",
  "民国复古",
  "现代都市",
  "其他",
]);

export const propTypeOptions = Object.freeze([
  "冷兵法器",
  "科幻装备",
  "配饰器皿",
  "古籍机械",
  "生活孤品",
]);

export const propMaterialOptions = Object.freeze([
  "金属锻造",
  "玉石青瓷",
  "木漆皮革",
  "晶体发光",
  "复合机能",
]);

export const propStyleOptions = Object.freeze(["半写实国漫", "真人写实", "3D 卡通"]);

export const propStyleWords = Object.freeze({
  "半写实国漫":
    "高精度 3D 半写实国漫道具概念资产，东方 3A 游戏级精细结构倒角、真实 PBR 金属玉石木漆材质层次与克制体积光。",
  "真人写实":
    "影视实拍级微距写实道具定妆摄影（Live-Action Studio Macro Prop Photography），85mm 商业影棚实拍镜头，真实氧化做旧划痕、自然光学材质反光与柔和接触阴影；严禁 3D 建模渲染或游戏 PBR 塑料质感。",
  "3D 卡通":
    "皮克斯电影级三维风格化道具设定图，饱满圆润的识别度剪影、精致手绘质感与干净高级色块。",
});

export const propSlotSpecs = Object.freeze([
  { key: "form", label: "器物轮廓", wide: true },
  { key: "structure", label: "构件双态", wide: false },
  { key: "material", label: "主体材质", wide: false },
  { key: "craft", label: "雕纹工艺", wide: true },
  { key: "wear", label: "做旧光泽", wide: false },
  { key: "palette", label: "配色光效", wide: false },
]);

export const propGoalPresets = Object.freeze([
  { id: "pr-celadon-sword", labelZh: "青瓷金缮古剑", labelEn: "Celadon Kintsugi Sword", text: "东方仙侠青瓷冰裂金缮剑鞘配寒铁长剑，出鞘与入鞘双态展示，玉质剑首与鎏金云纹护手" },
  { id: "pr-brass-astrolabe", labelZh: "黄铜星盘罗盘", labelEn: "Brass Astrolabe", text: "西方奇幻精密黄铜齿轮天球仪星盘罗盘，多层可转动刻度环与中央发光蓝宝石核心" },
  { id: "pr-scifi-holocore", labelZh: "白橙全息能源盒", labelEn: "White-Orange Holo Core", text: "未来工业纯白陶瓷配亮橙卡扣的模块化全息能源盒，闭合携带态与展开冰蓝聚能态对比" },
  { id: "pr-ebony-fan", labelZh: "黑檀山水折扇", labelEn: "Ebony Folding Fan", text: "古风乌木金漆山水折扇，合拢与半开并列呈现，暗金雕花金属扇骨与细丝流苏" },
  { id: "pr-gothic-grimoire", labelZh: "暗黑红宝魔导书", labelEn: "Crimson Grimoire", text: "黑皮黄铜链锁与红宝石封印的厚重暗黑魔导书，合拢封面与翻开鎏金星阵内页展示" },
  { id: "pr-vintage-camera", labelZh: "民国双反老相机", labelEn: "Vintage TLR Camera", text: "民国复古黑漆黄铜双反胶片老相机，真皮蒙皮磨损、镀膜玻璃镜头与刻度转盘" },
]);

export const propBuiltInParts = Object.freeze({
  form: [
    { id: "pr-form-1", short: "修长直刃古风佩剑", theme: "古风仙侠", propType: "冷兵法器", description: "比例修长克制的东方仙侠直刃单手长剑，剑身笔直起脊、收尖利落，配纤细贴合的硬质长剑鞘" },
    { id: "pr-form-2", short: "三足双耳古铜香炉", theme: "古风仙侠", propType: "配饰器皿", description: "圆腹三足双竖耳古风室内铜香炉，重心稳重，盖顶伏一只小巧瑞兽钮，轮廓古朴匀称" },
    { id: "pr-form-3", short: "模块化工业能源核心箱", theme: "赛博科幻", propType: "科幻装备", description: "八角倒角紧凑方盒形态的未来工业模块化能源箱，顶设折叠金属提手与环形聚能透镜" },
    { id: "pr-form-4", short: "高挑雕花骑士圣剑", theme: "西方奇幻", propType: "冷兵法器", description: "重心均衡的西方圣殿双手长剑，宽阔十字护手向两端优雅微翘，配多面切晶配重剑首" },
    { id: "pr-form-5", short: "精密多层黄铜星盘仪", theme: "西方奇幻", propType: "古籍机械", description: "同心嵌套的多环精密黄铜天球星盘仪，外圈设细密角度刻槽与指针，中心悬一颗切割水晶" },
    { id: "pr-form-6", short: "复古双反胶片相机", theme: "民国复古", propType: "生活孤品", description: "竖立双镜头经典复古双反胶片相机，顶部折叠取景罩、侧边金属过片摇柄与精密快门拨杆" },
  ],
  structure: [
    { id: "pr-str-1", short: "出鞘与入鞘双态并列", theme: "古风仙侠", description: "完整呈现入鞘收纳态与拔剑出鞘态两种状态，清晰交代护手卡口、剑鞘吞口与握柄缠绳衔接结构" },
    { id: "pr-str-2", short: "闭合携带与展开激活态", theme: "赛博科幻", description: "并排对比闭合便携收纳态与四翼装甲展开核心发光激活态，内部散热鳍片与卡扣机械联动一目了然" },
    { id: "pr-str-3", short: "合盖与开盖机芯内构", theme: "民国复古", description: "同时展示合拢外轮廓与打开盖板后的精密内部齿轮、游丝或书页内构，转轴铰链真实合理" },
  ],
  material: [
    { id: "pr-mat-1", short: "天青冰裂瓷与寒纹精钢", theme: "古风仙侠", description: "汝窑天青釉冰裂青瓷表面配金缮熔金填缝，搭配冷冽细密百炼折叠纹精钢与哑光素麻缠柄" },
    { id: "pr-mat-2", short: "航空白瓷与钛灰合金", theme: "赛博科幻", description: "纯白微磨砂航空陶瓷外壳拼接深钛灰拉丝铝合金骨架，关键受力卡扣采用亮橙工程聚合物" },
    { id: "pr-mat-3", short: "古旧锻银与深红丝绒", theme: "西方奇幻", description: "氧化做旧古银锻造金属件、复古黄铜铆钉、深酒红小牛皮蒙面与高折射切割红宝石镶嵌" },
    { id: "pr-mat-4", short: "做旧黑漆黄铜与植鞣革", theme: "民国复古", description: "边角微露铜底的黑漆黄铜机身、颗粒感深棕植鞣牛皮与多层镀膜光学玻璃镜片" },
  ],
  craft: [
    { id: "pr-crf-1", short: "浮雕卷云纹与金缮裂脉", theme: "古风仙侠", description: "护手与鞘口采用高浮雕如意卷云纹，瓷面自然走势的金缮金脉细窄高反光，细节克制不繁杂" },
    { id: "pr-crf-2", short: "激光蚀刻编号与散热格栅", theme: "赛博科幻", description: "外壳接缝齐整带微型六角螺钉、精密散热鳍片格栅与极克制微米级工业涂装指示线" },
    { id: "pr-crf-3", short: "哥特荆棘镂雕与符文铭刻", theme: "西方奇幻", description: "对称哥特荆棘缠绕镂空浮雕与凹刻古老星象符文，镶爪牢牢托住中央主宝石" },
  ],
  wear: [
    { id: "pr-wr-1", short: "边缘自然包浆与微细划痕", theme: "", description: "高频接触棱边呈自然磨亮金属高光，凹槽缝隙积聚克制暗色氧化包浆与极细微使用划痕" },
    { id: "pr-wr-2", short: "出厂级洁净高精度微光", theme: "", description: "崭新精工典藏品状态，表面无多余脏污，仅靠细腻粗糙度差异呈现丝绸/陶瓷/金属三阶反光" },
    { id: "pr-wr-3", short: "工业实战轻微掉漆磨损", theme: "赛博科幻", description: "边角护甲带克制工业实战微掉漆与拉丝金属露底，接缝处有细腻结构阴影与真实接触影" },
  ],
  palette: [
    { id: "pr-pal-1", short: "青瓷白灰与熔金点睛", theme: "古风仙侠", description: "60% 天青瓷白与冷铁银灰、25% 古铜暗灰、10% 熔金镶口与纹脉、5% 温润白玉光泽" },
    { id: "pr-pal-2", short: "纯白钛灰与冰蓝橙标", theme: "赛博科幻", description: "60% 哑光纯白、25% 深钛灰金属、10% 工业警示亮橙、5% 冰蓝通透能源微光" },
    { id: "pr-pal-3", short: "古银炭黑与深酒红宝石", theme: "西方奇幻", description: "60% 做旧古银与炭黑、25% 暗黄铜骨架、10% 深红宝石与皮革、5% 柔白棱边反光" },
  ],
});

const rawPropSpecs = [
  {
    id: "prop-hero-closeup",
    order: "P01",
    label: "孤品主视觉特写",
    summary: "16:9 电影级 3/4 主视角 · 质感与光影",
    detail: "宣传主图与封面推荐 · 单独以立体 3/4 视角展示这件精品道具，突出雕刻工艺、材质反光与氛围光影。",
    image: "multiview-prop-hero.webp",
    previewAspect: "16:9",
    views: ["3/4 立体主视觉", "微距材质光影"],
    instruction:
      "制作一张横向 16:9 电影级独立道具主视觉特写（Hero Prop Key Art）。画面中央以立体优雅的 3/4 视角单独呈现这一件完整道具，四周留出呼吸空间，通过柔和方向主光与清晰边缘轮廓光极致表现造型倒角、雕纹工艺、材质反光阶梯与自然接触阴影。画面采用单一连续构图，无人物手持、无分栏拼图、无文字或水印。",
  },
  {
    id: "prop-three",
    order: "P02",
    label: "道具标准三视图",
    summary: "1×3 正交 · 正 / 90° 侧 / 背全貌",
    detail: "3D 建模资产推荐 · 1×3 等宽正交三视图，纯浅灰影棚精确交代道具正面、侧面厚度与背面结构，便于直接建模。",
    image: "multiview-prop-three-v2.webp",
    previewAspect: "16:9",
    views: ["正面 0°", "90° 纯侧面", "背面 180°"],
    instruction:
      "制作一张横向 16:9 独立道具标准三视图（1×3 等宽正交展示）。从左到右等比例并排展示同一件道具的正面 0°、标准 90° 侧面和背面 180° 完整正交视图，上下边界严格对齐同一基准线。三视图保持同一件道具的比例、材质纹理、雕纹与做旧磨损完全一致，纯净浅灰无缝影棚背景与均匀柔光，无人物手持、无文字、编号或分隔线。",
  },
  {
    id: "prop-dual-state",
    order: "P03",
    label: "双态对比＋多角度",
    summary: "开合/出鞘双态并排 · 侧面与局部放大",
    detail: "武器与机关道具推荐 · 并排展示闭合/展开、入鞘/出鞘或关盖/开盖双态结构，并附侧面与核心工艺局部放大。",
    image: "multiview-prop-dual-v2.webp",
    previewAspect: "16:9",
    views: ["常态/收纳态", "展开/出鞘态", "侧面厚度", "工艺微距特写"],
    instruction:
      "制作一张横向 16:9 独立道具双态与多角度设定图（Prop Dual-State Sheet）。清晰并排展示同一件道具的常态/收纳态与展开/出鞘/激活态，并在旁侧附正侧视角及 2–3 处关键构件与材质纹样的微距局部放大。各区域严格保持同一件道具的比例、材质光泽、雕纹与结构衔接完全一致，纯净浅灰无缝影棚背景与均匀柔光，无人物手持、无文字、编号或水印。",
  },
  {
    id: "prop-breakdown",
    order: "P04",
    label: "道具详细资产设定板",
    summary: "上排双态主图 · 中排正交多视图 · 底排微距材质",
    detail: "顶级 3A 工业/游戏道具资产表 · 上排展示双态立体主图，中排正背侧顶多向正交图，底排 4–6 格锁扣/接口/材质微距。",
    image: "multiview-prop-breakdown-v2.webp",
    previewAspect: "16:9",
    views: ["双态立体主图", "多向正交视图", "6 格微距材质与机构拆解"],
    instruction:
      "制作一张横向 16:9 顶级 3A 道具详细资产设定板（AAA Prop Production Sheet）。上排大比例展示同一件道具的闭合/常态与展开/激活态立体 3/4 主图；中排依次排列正面、背面、左侧、右侧及俯视正交结构视图；底排横排 4–6 格卡扣、提手、雕纹、接口或核心材质的微距局部放大。全图严格保持同一件道具的工业/工艺结构、磨损做旧与配色一致，纯净浅灰无缝影棚背景与均匀柔光，无人物手持、无文字、编号或水印。",
  },
];

export const DEFAULT_PROP_LAYOUT_ID = "prop-hero-closeup";

export const propLayouts = Object.freeze(
  rawPropSpecs.map((spec) =>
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

export function findPropLayout(layoutId) {
  if (!layoutId) return null;
  return propLayouts.find((item) => item.id === layoutId) || null;
}

const knownPropPrefixes = propLayouts
  .map((item) => ({ id: item.id, block: item.instruction }))
  .concat([
    {
      id: "prop-dual-state",
      block:
        "制作一张横向 16:9 独立道具概念设定图（Prop Design Sheet）。将同一件道具的主视角全貌与侧面/局部结构细节清晰并排展示，材质纹理、金属光泽与结构接缝高度一致。纯浅灰无缝影棚背景与柔和均匀柔光，画面中不出现人物或手持，无文字、编号、框线或水印。",
    },
  ])
  .sort((a, b) => b.block.length - a.block.length);

function matchPrefixLen(text, block) {
  if (text.startsWith(block)) {
    const next = text[block.length];
    if (!next || next === "\n" || next === "\r" || next === " " || next === "\t") return block.length;
  }
  return 0;
}

export function detectPropLayout(text) {
  const sample = String(text || "");
  if (!sample.trim()) return null;
  for (const item of knownPropPrefixes) {
    if (matchPrefixLen(sample, item.block) > 0) return findPropLayout(item.id);
  }
  return null;
}

const propHeadingRe =
  /^(?:[ \t]*(?:请)?(?:制作|生成|创建|绘制)(?:一张)?[ \t]*(?:横向[ \t]*)?(?:16[ \t]*[:：∶][ \t]*9[ \t]*)?(?:的[ \t]*)?(?:电影级|顶级\s*3A|高清|独立)?[ \t]*道具(?:主视觉特写|标准三视图|双态与多角度设定图|详细资产设定板|概念设定图|设定[图板])[（(][^）)]*[）)]?[。！!：:]|[ \t]*拍一组写实的道具连续性参考图[。！!：:])/iu;

export function hasCustomPropLayoutWording(text) {
  const sample = String(text || "").trim();
  if (!sample || detectPropLayout(sample)) return false;
  return propHeadingRe.test(sample) || /(?:道具(?:标准)?三视图|道具详细资产设定板|道具双态|prop\s+(?:design|production|dual-state)\s+sheet)/iu.test(sample);
}

const FLEXIBLE_BACKDROP_PROP_LAYOUT_IDS = new Set(["prop-hero-closeup"]);

export function propPromptBody(text, options = {}) {
  const targetBackdropMode = options?.targetBackdropMode || "light_studio";
  const raw = String(text || "");
  for (const item of knownPropPrefixes) {
    const len = matchPrefixLen(raw, item.block);
    if (len > 0) {
      const rest = raw.slice(len).replace(/^(?:[ \t]*\r?\n){1,2}|^[ \t]+/u, "");
      return sanitizeSubjectBodyForLayout(rest, { targetBackdropMode });
    }
  }
  let body = raw;
  const matched = body.match(propHeadingRe)?.[0];
  if (matched) {
    body = body.slice(matched.length).replace(/^(?:[ \t]*\r?\n){1,2}|^[ \t]+/u, "");
  }
  return sanitizeSubjectBodyForLayout(body, { targetBackdropMode });
}

export function applyPropLayout(text, layoutId) {
  const preset = findPropLayout(layoutId);
  if (!preset || !String(text || "").trim()) return text;
  const targetBackdropMode = FLEXIBLE_BACKDROP_PROP_LAYOUT_IDS.has(preset.id) ? "flexible" : "light_studio";
  const body = propPromptBody(text, { targetBackdropMode });
  return body ? `${preset.instruction}\n\n${body}` : preset.instruction;
}
