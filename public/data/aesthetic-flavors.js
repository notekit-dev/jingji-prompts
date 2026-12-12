/**
 * Multi-select aesthetic flavor workbench data for Prompt Studio (#studio):
 * - Presentation backdrops / lighting moods (展示底调与氛围)
 * - Grouped multi-select aesthetic & craft descriptors (多选美学与质感形容词)
 * - Core unifying visual motifs & disciplined 4-5 color palettes with batch rotation
 * - One-click Master Style Recipes (大师风格配方)
 */

import { formatEmotionPromptLine, resolveEmotionForCard, stripConflictingInlineExpression } from "./emotions.js";

export const CANONICAL_STYLE_OPTIONS = Object.freeze(["真人写实", "半写实国漫", "3D 卡通"]);

export function normalizeCanonicalStyle(raw = "") {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (CANONICAL_STYLE_OPTIONS.includes(s)) return s;
  if (/真人|电影写实|实拍|摄影|VFX|超写实|photoreal/iu.test(s)) return "真人写实";
  if (/3D\s*卡通|三维卡通|卡通|盲盒|皮克斯|Q版|三渲二/iu.test(s)) return "3D 卡通";
  if (/半写实|国漫|CG|概念原画|厚涂|BJD/iu.test(s)) return "半写实国漫";
  return s;
}

export const PRESENTATION_BACKDROPS = Object.freeze([
  Object.freeze({
    id: "",
    labelZh: "版面默认",
    labelEn: "Layout Default",
    hintZh: "跟随所选版面默认底色与光照",
    hintEn: "Follow selected layout default",
    promptText: "",
  }),
  Object.freeze({
    id: "dark-ink",
    labelZh: "暗墨典藏（墨华风）",
    labelEn: "Dark Ink Collector",
    hintZh: "深炭黑水墨烟雾底 · 戏剧轮廓光 · 3A 典藏画册装帧",
    hintEn: "Deep charcoal ink-mist ground · dramatic rim light · AAA artbook framing",
    promptText:
      "展示底调与光影：深炭黑水墨晕染低明度典藏底色，隐约流动墨烟暗纹，电影级柔主光精细塑形，叠加清晰冷白发丝轮廓光与薄纱透光边光，暗部保留通透墨灰层次不死黑。",
  }),
  Object.freeze({
    id: "light-studio",
    labelZh: "浅灰影棚",
    labelEn: "Neutral Light Studio",
    hintZh: "纯净浅灰无缝影棚 · 均匀柔光 · 适合 3D 建模打样",
    hintEn: "Clean neutral light-gray cyclorama · even softbox lighting",
    promptText:
      "展示底调与光影：纯净浅灰无缝商业影棚背景，左前大型柔光箱均匀主光配合低反差柔补光与轻柔轮廓光，地面仅留自然淡灰接触影，全局深景深清晰合焦，无杂物干扰。",
  }),
  Object.freeze({
    id: "parchment-ink",
    labelZh: "宣纸古卷",
    labelEn: "Aged Ink Parchment",
    hintZh: "温润古宣纸米黄底 · 淡墨山水留白 · 工笔重彩质感",
    hintEn: "Warm aged Xuan-paper texture · ink-wash negative space · Gongbi tone",
    promptText:
      "展示底调与光影：温润古宣纸米白微肌理背景，隐约晕染远山淡墨与留白意境，柔和漫射散光衬托工笔重彩刺绣与温润玉石光泽，典雅东方古卷装帧气质。",
  }),
  Object.freeze({
    id: "neon-noir",
    labelZh: "暗夜映画",
    labelEn: "Noir Cinema",
    hintZh: "深靛黑映画暗底 · 冷暖双色轮廓光 · 强戏剧反差",
    hintEn: "Deep midnight cinema backdrop · dual-tone rim light · high contrast",
    promptText:
      "展示底调与光影：深邃炭靛暗夜映画背景，冷青与暖琥珀双色侧逆轮廓光勾勒人物剪影与金属边缘，高反差电影主光塑造强烈立体纵深与神秘氛围。",
  }),
]);

export const AESTHETIC_FLAVOR_GROUPS = Object.freeze([
  Object.freeze({
    id: "genre",
    labelZh: "风格美学",
    labelEn: "Aesthetics",
    items: Object.freeze([
      Object.freeze({
        id: "oriental-xianxia-beauty",
        labelZh: "东方古风玄幻绝色美人",
        labelEn: "Oriental Xianxia Beauty",
        promptText: "东方古风玄幻绝色主角气韵，出尘绝艳而极具故事张力",
      }),
      Object.freeze({
        id: "xianxia-palace-design",
        labelZh: "仙侠宫廷美人设计风格",
        labelEn: "Xianxia Imperial Design",
        promptText: "仙侠宫廷高定角色设计风格，仪态矜贵华美、层叠规制考究",
      }),
      Object.freeze({
        id: "gongbi-aesthetics",
        labelZh: "东方古典工笔画美学",
        labelEn: "Classical Gongbi Aesthetics",
        promptText: "融合东方古典工笔画美学与水墨留白意境，线面婉转、设色清雅沉厚",
      }),
      Object.freeze({
        id: "ethereal-fragile",
        labelZh: "清冷疏离破碎感",
        labelEn: "Ethereal Poise",
        promptText: "清冷孤高与克制破碎感交融，眼神深邃内敛、绝非呆板网红脸",
      }),
      Object.freeze({
        id: "neo-chinese-couture",
        labelZh: "新中式高定剪裁",
        labelEn: "Neo-Chinese Couture",
        promptText: "新中式高定礼服剪裁与建筑感立体廓形，古典纹样与现代高级时装融合",
      }),
      Object.freeze({
        id: "gothic-baroque",
        labelZh: "华丽暗黑哥特",
        labelEn: "Opulent Dark Gothic",
        promptText: "华丽暗黑哥特美学与神秘仪式感，精巧巴洛克雕花与深沉剪影张力",
      }),
      Object.freeze({
        id: "dunhuang-splendor",
        labelZh: "敦煌飞天华彩",
        labelEn: "Dunhuang Splendor",
        promptText: "敦煌壁画矿物重彩审美与流动藻井纹样韵律，披帛飘逸华贵",
      }),
      Object.freeze({
        id: "imperial-drama",
        labelZh: "电影权谋肃杀感",
        labelEn: "Cinematic Intrigue",
        promptText: "电影级东方权谋美学，克制深沉、风骨凛然，充满叙事厚重感",
      }),
      Object.freeze({
        id: "epic-fantasy-concept",
        labelZh: "3A 史诗概念原画",
        labelEn: "AAA Epic Concept Art",
        styles: Object.freeze(["半写实国漫"]),
        promptText: "顶级 3A 奇幻大作首席概念原画水准，宏大世界观细节与结构可信度极高",
      }),
      Object.freeze({
        id: "cyber-industrial",
        labelZh: "赛博精密机能",
        labelEn: "Precision Techwear",
        promptText: "硬核未来机能美学与精密工业结构设计，接口接缝与模块化细节严谨",
      }),
    ]),
  }),
  Object.freeze({
    id: "render",
    labelZh: "骨相渲染",
    labelEn: "Sculpt & Render",
    items: Object.freeze([
      Object.freeze({
        id: "photoreal-85mm",
        labelZh: "85mm 电影实拍肌理",
        labelEn: "85mm Cinema Portrait",
        styles: Object.freeze(["真人写实"]),
        promptText: "85mm 中长焦电影棚拍实拍质感，保留真实细腻皮肤微纹理、自然毛流与光学景深过渡",
      }),
      Object.freeze({
        id: "photoreal-skin",
        labelZh: "真实自然肤质毛孔",
        labelEn: "Natural Photographic Skin",
        styles: Object.freeze(["真人写实"]),
        promptText: "真实演员实拍自然肤质，保留细微毛孔、自然皮下血色、真实眼睑与表情纹过渡，严禁冷白瓷肌磨皮、塑料光泽或3D渲染感",
      }),
      Object.freeze({
        id: "bjd-features",
        labelZh: "BJD 人偶五官",
        labelEn: "BJD Sculpted Face",
        styles: Object.freeze(["半写实国漫"]),
        promptText: "精雕 BJD 人偶感立体五官骨相，鹅蛋微 V 脸流畅颌线，精致窄直高鼻梁与柔润唇峰",
      }),
      Object.freeze({
        id: "top-cg-render",
        labelZh: "融合顶级 CG 角色渲染",
        labelEn: "AAA CG Rendering",
        styles: Object.freeze(["半写实国漫"]),
        promptText: "融合顶级 3A 游戏 CG 角色渲染引擎精度，超高清 8K 细节密度与物理全局光照",
      }),
      Object.freeze({
        id: "fine-skin-sss",
        labelZh: "冷白瓷肌与次表面散射",
        labelEn: "Porcelain SSS Skin",
        styles: Object.freeze(["半写实国漫"]),
        promptText: "真实细腻冷白瓷肌皮肤材质，柔和次表面散射（SSS）与克制骨点柔光，拒绝僵硬塑料磨皮",
      }),
      Object.freeze({
        id: "glass-iris",
        labelZh: "高透琉璃玻璃瞳",
        labelEn: "Glass-Like Iris",
        styles: Object.freeze(["半写实国漫"]),
        promptText: "高透玻璃质感琉璃虹膜，细腻放射状瞳纹、清澈水膜折射与通透眼神高光",
      }),
      Object.freeze({
        id: "strand-hair-3d",
        labelZh: "极致三维独立发丝",
        labelEn: "3D Strand Hair",
        styles: Object.freeze(["半写实国漫"]),
        promptText: "影视级三维毛发系统，丝缎般弧形发束高光带搭配耳畔额前轻柔独立飞丝",
      }),
      Object.freeze({
        id: "eye-floral-makeup",
        labelZh: "眼尾花钿与微距妆容",
        labelEn: "Macro Floral Makeup",
        promptText: "微距级精致眼妆，柔晕烟灰豆沙眼影、纤长根根分明上下睫毛与眉心/眼尾精巧朱砂花钿",
      }),
      Object.freeze({
        id: "painterly-impasto",
        labelZh: "大师厚涂体积塑造",
        labelEn: "Master Painterly Volume",
        styles: Object.freeze(["半写实国漫"]),
        promptText: "高级概念厚涂笔触与凝练体积光影塑造，笔法松弛有力且核心五官珠宝精雕细琢",
      }),
    ]),
  }),
  Object.freeze({
    id: "craft",
    labelZh: "材质光影",
    labelEn: "Material & Light",
    items: Object.freeze([
      Object.freeze({
        id: "photoreal-fabric-light",
        labelZh: "实拍面料与真实光影层次",
        labelEn: "Real Fabric & Optical Light",
        styles: Object.freeze(["真人写实"]),
        promptText: "真实物理织物垂坠与微距经纬肌理，自然区分哑光棉麻、柔光真丝、精纺羊毛、拉丝金属与温润玉石的实拍光学反射，严禁3D游戏PBR渲染或塑料感",
      }),
      Object.freeze({
        id: "translucent-ink-gauze",
        labelZh: "半透水墨刺绣薄纱",
        labelEn: "Translucent Ink Gauze",
        promptText: "多层轻盈半透真丝欧根纱叠搭，隐约透肤并呈现细腻水墨山水晕染与立体刺绣花瓣",
      }),
      Object.freeze({
        id: "aged-bronze-carving",
        labelZh: "做旧古铜/黑金浮雕",
        labelEn: "Aged Bronze Relief",
        promptText: "重工做旧古铜与暗黑精铁浮雕腰封/护件，凹处古旧暗沉、凸缘呈现克制窄边金属微光",
      }),
      Object.freeze({
        id: "jade-and-tassel",
        labelZh: "温润玉佩与朱红流苏",
        labelEn: "Jade & Silk Tassels",
        promptText: "通透温润雕花和田玉佩、细密珍珠镶嵌与垂坠丝绒流苏飘带，动静皆有层次",
      }),
      Object.freeze({
        id: "cinematic-rim-light",
        labelZh: "暗调电影轮廓光",
        labelEn: "Cinematic Rim Light",
        promptText: "伦勃朗式电影主光与清晰发丝肩线逆光轮廓光，暗底强反差托出半透薄纱与金属锐度",
      }),
      Object.freeze({
        id: "brocade-gold-thread",
        labelZh: "极繁织金云锦刺绣",
        labelEn: "Gold-Thread Brocade",
        promptText: "高密度提花云锦与重工盘金绣暗纹，亮部经纬织理与立体绣线丝丝分明",
      }),
      Object.freeze({
        id: "pbr-reflectivity-ladder",
        labelZh: "四档 PBR 反光阶梯",
        labelEn: "4-Tier PBR Contrast",
        styles: Object.freeze(["半写实国漫"]),
        promptText: "严格拉开四档 PBR 光学反光阶梯：柔哑光大面真丝 + 半透叠层纱 + 窄边高反光金工 + 温润半透玉石",
      }),
      Object.freeze({
        id: "ink-petals-atmosphere",
        labelZh: "水墨烟雾与落瓣意境",
        labelEn: "Ink Mist & Petals",
        promptText: "画面深处点缀轻淡流动水墨烟岚与零星飘落花瓣，营造空灵东方幻想沉浸感",
      }),
      Object.freeze({
        id: "body-motif-tattoo",
        labelZh: "肩颈精致意象纹身",
        labelEn: "Subtle Shoulder Motif",
        promptText: "肩头或锁骨一侧隐约绘制细腻工笔意象暗纹/花枝纹身，与主服刺绣遥相呼应",
      }),
    ]),
  }),
]);

export const CORE_MOTIFS = Object.freeze([
  Object.freeze({
    id: "",
    labelZh: "不指定",
    labelEn: "Auto",
    promptText: "",
    propHint: "",
  }),
  Object.freeze({
    id: "rotate",
    labelZh: "🎲 批量自动轮换",
    labelEn: "🎲 Rotate per Card",
    promptText: "",
    propHint: "",
  }),
  Object.freeze({
    id: "ink-plum",
    labelZh: "山水红梅",
    labelEn: "Ink & Red Plum",
    promptText: "核心意象母题「山水红梅」：虬劲墨枝、傲雪朱红梅瓣与远山淡墨贯穿外袍绣纹、发钗、肩头暗纹、眼尾花钿与武器纹样。",
    propHint: "折梅伞（乌木古铜长柄嵌红梅雕花，伞面晕染水墨山水与红梅，可作长刃武器与收纳态）",
  }),
  Object.freeze({
    id: "frost-lotus",
    labelZh: "霜雪冰莲",
    labelEn: "Frost & Ice Lotus",
    promptText: "核心意象母题「霜雪冰莲」：晶莹冰棱、重瓣冰莲银绣与霜雾纹样贯通发冠、透纱衣摆、玉佩与随身法器。",
    propHint: "霜莲寒玉长剑（半透冰晶剑刃配镂空银莲护手与银丝长穗）",
  }),
  Object.freeze({
    id: "gilded-phoenix",
    labelZh: "鎏金玄凤",
    labelEn: "Gilded Dark Phoenix",
    promptText: "核心意象母题「鎏金玄凤」：玄黑长翎、赤金盘金凤羽与炽焰卷云纹贯穿凤冠步摇、重工腰甲、袖口刺绣与器物。",
    propHint: "玄金凤羽折扇（黑檀鎏金扇骨，扇面工笔金线绘展翼玄凤，缀赤玉流苏）",
  }),
  Object.freeze({
    id: "mist-bamboo",
    labelZh: "青竹烟雨",
    labelEn: "Misty Jade Bamboo",
    promptText: "核心意象母题「青竹烟雨」：水墨修竹、细雨青岚与温润碧玉竹节贯穿发簪、交领暗绣、腰间玉佩与器物。",
    propHint: "苍玉湘妃长笛（通透青白玉雕竹节笛身，垂墨青丝绦与双环玉坠）",
  }),
  Object.freeze({
    id: "crimson-spiderlily",
    labelZh: "幽冥彼岸",
    labelEn: "Crimson Spider Lily",
    promptText: "核心意象母题「幽冥彼岸」：炽红曼珠沙华纤细花蕊、暗银细链与幽冥雾纹贯穿发饰、暗纱长摆、护腕与武器。",
    propHint: "彼岸赤焰提灯（镂空黑铁雕花六角古灯，内燃暗红灵焰，垂细银链与红梅丝穗）",
  }),
  Object.freeze({
    id: "moon-crane",
    labelZh: "孤月寒鹤",
    labelEn: "Lone Moon & Crane",
    promptText: "核心意象母题「孤月寒鹤」：冷银残月、仙鹤展翼羽纹与松影水墨贯穿云肩、广袖暗织、月牙发钗与器物。",
    propHint: "松月古琴（断纹黑漆仲尼式古琴，嵌螺钿残月飞鹤徽位，配银丝琴囊）",
  }),
  Object.freeze({
    id: "dunhuang-apsara",
    labelZh: "敦煌飞天",
    labelEn: "Dunhuang Apsara",
    promptText: "核心意象母题「敦煌飞天」：藻井莲花卷草、青金朱砂重彩与金铃璎珞贯穿宝冠、披帛飘带、臂钏与器物。",
    propHint: "鎏金曲项琵琶（嵌青金石与螺钿忍冬花纹，弦轴缀细小金铃与朱红彩绶）",
  }),
  Object.freeze({
    id: "ginkgo-temple",
    labelZh: "古寺银杏",
    labelEn: "Autumn Ginkgo",
    promptText: "核心意象母题「古寺银杏」：深秋鎏金银杏叶、古铜云雷香纹与温润琥珀贯穿步摇、对襟绣缘、腰封与器物。",
    propHint: "古铜莲瓣香杖（镂空鎏金球形香薰杖首，雕刻银杏卷枝，垂琥珀珠串）",
  }),
  Object.freeze({
    id: "celadon-camellia",
    labelZh: "白茶青瓷",
    labelEn: "Celadon & Camellia",
    promptText: "核心意象母题「白茶青瓷」：汝窑天青冰裂开片纹、素雅白山茶与温润珍珠贯穿发梳、领襟滚边、玉饰与器物。",
    propHint: "天青冰裂玉柄团扇（素绢扇面工笔白山茶，配青瓷釉色嵌珠扇柄）",
  }),
  Object.freeze({
    id: "star-astrolabe",
    labelZh: "星轨琉璃",
    labelEn: "Astral Astrolabe",
    promptText: "核心意象母题「星轨琉璃」：黄道星盘镂空金丝、深蓝琉璃星尘与日月符号贯穿发冠、半透星纱斗篷与器物。",
    propHint: "黄铜浑天星仪杖（多层可旋转镂空黄铜星环，中央悬浮深蓝琉璃星核）",
  }),
  Object.freeze({
    id: "thorns-bloodmoon",
    labelZh: "血月荆棘",
    labelEn: "Blood Moon Thorns",
    promptText: "核心意象母题「血月荆棘」：暗红丝绒玫瑰、做旧黑银荆棘缠枝与哥特尖拱纹贯穿蕾丝领、束腰甲件与器物。",
    propHint: "黑银荆棘细剑（镂空玫瑰荆棘护手，镶暗红石榴石剑首，配压纹黑革剑鞘）",
  }),
  Object.freeze({
    id: "bronze-thunder",
    labelZh: "玄铁雷纹",
    labelEn: "Bronze Thunder",
    promptText: "核心意象母题「玄铁雷纹」：商周青铜夔龙云雷纹、锻打暗铁甲片与幽蓝雷光缝隙贯穿护肩、腰甲与武器。",
    propHint: "玄铁夔纹长枪（黑铁锻打枪杆缠暗金丝绳，枪刃阴刻云雷纹透出克制幽蓝微光）",
  }),
]);

export const COLOR_PALETTES = Object.freeze([
  Object.freeze({
    id: "",
    labelZh: "不指定",
    labelEn: "Auto",
    swatches: Object.freeze([]),
    promptText: "",
  }),
  Object.freeze({
    id: "rotate",
    labelZh: "🎲 批量自动轮换",
    labelEn: "🎲 Rotate per Card",
    swatches: Object.freeze(["#EAE4DA", "#8B1E24", "#5D7B6F", "#C89B3C"]),
    promptText: "",
  }),
  Object.freeze({
    id: "ink-plum-bronze",
    labelZh: "墨白·朱砂·古铜",
    labelEn: "Ink White · Cinnabar · Bronze",
    swatches: Object.freeze(["#EAE4DA", "#6E7074", "#1C1D20", "#8B1E24", "#9B7A4B"]),
    promptText:
      "主辅色盘（60/25/10/5 严控）：月白宣纸浅灰占 60% 大面，深炭墨黑占 25% 压住发色与腰甲结构，朱砂暗红占 10% 点睛红梅绣纹、流苏与花钿，做旧古铜金占 5% 窄边提亮金属构件。",
  }),
  Object.freeze({
    id: "moon-ice-silver",
    labelZh: "月白·冰青·冷银",
    labelEn: "Moonlight · Frost Cyan · Silver",
    swatches: Object.freeze(["#F2F6FA", "#9EC7D8", "#2B3A4A", "#CBD5E1", "#5E8DA8"]),
    promptText:
      "主辅色盘（60/25/10/5 严控）：冷月白与浅霜青占 60% 主体层次，深黛青灰占 25% 稳住内衬与发色，通透冰蓝占 10% 渐变点缀纱层，冷调拉丝银占 5% 勾勒窄边饰件。",
  }),
  Object.freeze({
    id: "obsidian-gold-plum",
    labelZh: "玄黑·鎏金·绛紫",
    labelEn: "Obsidian · Gilded Gold · Plum",
    swatches: Object.freeze(["#17161B", "#3B2848", "#C89B3C", "#8A2438", "#DDD5C7"]),
    promptText:
      "主辅色盘（60/25/10/5 严控）：深邃玄黑与烟墨占 60% 沉稳主调，暗绛紫占 25% 丰富内裙层次，象牙浅金白占 10% 过渡提亮，赤金鎏金占 5% 精工刺绣与金属高光。",
  }),
  Object.freeze({
    id: "celadon-bamboo-ink",
    labelZh: "宣纸·竹青·墨茶",
    labelEn: "Parchment · Bamboo · Ink Tea",
    swatches: Object.freeze(["#EDE6D6", "#5D7B6F", "#2B302C", "#8A6B4E", "#C9B99B"]),
    promptText:
      "主辅色盘（60/25/10/5 严控）：温润宣纸米白与浅青灰占 60%，沉静黛绿竹青占 25% 作外披与腰封，深墨茶占 10% 压住轮廓，温润青玉与暖铜占 5% 细节点睛。",
  }),
  Object.freeze({
    id: "ivory-burgundy-pearl",
    labelZh: "象牙·酒红·珍珠",
    labelEn: "Ivory · Burgundy · Pearl",
    swatches: Object.freeze(["#F4EDE4", "#731826", "#241C1E", "#D8C3A5", "#A89078"]),
    promptText:
      "主辅色盘（60/25/10/5 严控）：暖象牙白占 60% 柔哑衣料主面，深酒红丝绒占 25% 打造视觉焦点与飘带，深栗黑占 10% 压住发丝与鞋履，温润珍珠白与浅香槟金占 5% 提亮。",
  }),
  Object.freeze({
    id: "dunhuang-mineral",
    labelZh: "石青·朱磦·泥金",
    labelEn: "Azurite · Vermilion · Gold",
    swatches: Object.freeze(["#1F4E5F", "#C84B31", "#D4AF37", "#EFE6D5", "#242830"]),
    promptText:
      "主辅色盘（60/25/10/5 严控）：敦煌矿彩石青与暖素白占 60% 平衡大面，朱磦暖红占 25% 营造飞天华彩，墨黛压边占 10%，泥金重工璎珞与金箔纹样占 5% 提亮。",
  }),
  Object.freeze({
    id: "crow-indigo-silver",
    labelZh: "寒鸦·幽蓝·银灰",
    labelEn: "Raven · Midnight Blue · Silver",
    swatches: Object.freeze(["#141821", "#2C6E91", "#C9D6E3", "#505868", "#8AB8D0"]),
    promptText:
      "主辅色盘（60/25/10/5 严控）：寒鸦墨黑与深烟灰占 60%，深海幽蓝占 25% 过渡透纱，冷银白占 10% 提亮发丝与襟缘，寒银金属构件占 5% 锐利收边。",
  }),
  Object.freeze({
    id: "mist-rose-lotus",
    labelZh: "烟粉·藕荷·银灰",
    labelEn: "Misty Rose · Lotus · Ash",
    swatches: Object.freeze(["#F3E8EE", "#B58392", "#4A424D", "#D4C5CB", "#8E7A85"]),
    promptText:
      "主辅色盘（60/25/10/5 严控）：灰调烟粉与浅月白占 60% 低饱和柔美主面，藕荷暮紫占 25% 压出裙摆层叠，深炭紫灰占 10% 稳住轮廓，细银与粉晶占 5% 点睛。",
  }),
  Object.freeze({
    id: "cyber-titanium-cyan",
    labelZh: "钛灰·霓虹青·橙",
    labelEn: "Titanium · Cyber Cyan · Amber",
    swatches: Object.freeze(["#1E242B", "#394652", "#2CE6D2", "#E85D2A", "#D7E0E8"]),
    promptText:
      "主辅色盘（60/25/10/5 严控）：哑光深钛灰与炭黑占 60% 主甲面，冷白银灰占 25% 拉开结构分件，霓虹青微光导光条占 10%，警示橙战术标牌占 5% 局部点睛。",
  }),
]);

export const MASTER_STYLE_RECIPES = Object.freeze([
  Object.freeze({
    id: "ink-xianxia-collector",
    labelZh: "墨韵仙侠 · 典藏 CG",
    labelEn: "Ink Xianxia Collector",
    badgeZh: "墨华同款",
    badgeEn: "Collector",
    theme: "古风仙侠",
    style: "半写实国漫",
    backdrop: "dark-ink",
    layoutId: "character-collector-bible",
    flavorIds: Object.freeze([
      "oriental-xianxia-beauty",
      "xianxia-palace-design",
      "gongbi-aesthetics",
      "bjd-features",
      "top-cg-render",
      "fine-skin-sss",
      "glass-iris",
      "strand-hair-3d",
      "translucent-ink-gauze",
      "aged-bronze-carving",
      "jade-and-tassel",
      "cinematic-rim-light",
    ]),
    motifId: "ink-plum",
    paletteId: "ink-plum-bronze",
  }),
  Object.freeze({
    id: "batch-xianxia-cast",
    labelZh: "仙侠批量群像 · 百花齐放",
    labelEn: "Xianxia Batch Cast",
    badgeZh: "大量设计",
    badgeEn: "Batch",
    theme: "古风仙侠",
    style: "半写实国漫",
    backdrop: "dark-ink",
    layoutId: "character-collector-bible",
    flavorIds: Object.freeze([
      "oriental-xianxia-beauty",
      "gongbi-aesthetics",
      "bjd-features",
      "top-cg-render",
      "fine-skin-sss",
      "glass-iris",
      "translucent-ink-gauze",
      "pbr-reflectivity-ladder",
      "cinematic-rim-light",
    ]),
    motifId: "rotate",
    paletteId: "rotate",
  }),
  Object.freeze({
    id: "palace-gongbi-luxury",
    labelZh: "盛唐宫廷 · 工笔重彩",
    labelEn: "Imperial Gongbi",
    badgeZh: "华贵古卷",
    badgeEn: "Gongbi",
    theme: "古风仙侠",
    style: "半写实国漫",
    backdrop: "parchment-ink",
    layoutId: "character-breakdown",
    flavorIds: Object.freeze([
      "xianxia-palace-design",
      "gongbi-aesthetics",
      "dunhuang-splendor",
      "bjd-features",
      "top-cg-render",
      "fine-skin-sss",
      "eye-floral-makeup",
      "brocade-gold-thread",
      "jade-and-tassel",
    ]),
    motifId: "gilded-phoenix",
    paletteId: "dunhuang-mineral",
  }),
  Object.freeze({
    id: "gothic-dark-statue",
    labelZh: "暗黑哥特 · 雕像级 CG",
    labelEn: "Opulent Dark Gothic",
    badgeZh: "暗黑华丽",
    badgeEn: "Gothic",
    theme: "西方奇幻",
    style: "半写实国漫",
    backdrop: "neon-noir",
    layoutId: "character-collector-bible",
    flavorIds: Object.freeze([
      "gothic-baroque",
      "ethereal-fragile",
      "bjd-features",
      "top-cg-render",
      "fine-skin-sss",
      "glass-iris",
      "aged-bronze-carving",
      "cinematic-rim-light",
      "pbr-reflectivity-ladder",
    ]),
    motifId: "thorns-bloodmoon",
    paletteId: "obsidian-gold-plum",
  }),
  Object.freeze({
    id: "cinema-real-editorial",
    labelZh: "东方权谋 · 电影实拍",
    labelEn: "Cinematic Photoreal",
    badgeZh: "实拍大片",
    badgeEn: "Cinema",
    theme: "古风仙侠",
    style: "真人写实",
    backdrop: "dark-ink",
    layoutId: "character-sheet",
    flavorIds: Object.freeze([
      "imperial-drama",
      "neo-chinese-couture",
      "photoreal-85mm",
      "photoreal-skin",
      "photoreal-fabric-light",
      "brocade-gold-thread",
      "cinematic-rim-light",
    ]),
    motifId: "mist-bamboo",
    paletteId: "celadon-bamboo-ink",
  }),
  Object.freeze({
    id: "cyber-3a-hardcore",
    labelZh: "赛博机能 · 3A 硬核概念",
    labelEn: "AAA Cyber Techwear",
    badgeZh: "科幻概念",
    badgeEn: "Cyber",
    theme: "赛博科幻",
    style: "半写实国漫",
    backdrop: "neon-noir",
    layoutId: "character-collector-bible",
    flavorIds: Object.freeze([
      "cyber-industrial",
      "epic-fantasy-concept",
      "top-cg-render",
      "fine-skin-sss",
      "pbr-reflectivity-ladder",
      "cinematic-rim-light",
    ]),
    motifId: "star-astrolabe",
    paletteId: "cyber-titanium-cyan",
  }),
]);

export const ALL_AESTHETIC_FLAVORS = Object.freeze(
  AESTHETIC_FLAVOR_GROUPS.flatMap((group) => group.items.map((item) => Object.freeze({ ...item, groupId: group.id })))
);

export function findBackdrop(id) {
  return PRESENTATION_BACKDROPS.find((b) => b.id === id) || PRESENTATION_BACKDROPS[0];
}

export function findFlavorById(id) {
  return ALL_AESTHETIC_FLAVORS.find((f) => f.id === id) || null;
}

const PHOTOREAL_DISALLOWED_CUSTOM_FLAVOR_RE =
  /(?:BJD|伪BJD|人偶脸|人偶五官|收藏娃娃|高定人偶|冷白瓷肌|奶油瓷肌|柔焦磨皮|次表面散射|\bSSS\b|\bPBR\b|3D\s*国漫|半写实国漫|三维国漫|漫剧|玻璃瞳|玻璃感(?:双眸|眼眸|杏眼|瞳孔|琉璃)|玻璃珠(?:般)?(?:眼眸|瞳)|3D\s*卡通|三维卡通|盲盒手办|雕像级\s*CG|顶级\s*CG|3A\s*游戏\s*CG|三维毛发系统|大师厚涂|九头身)/iu;

const AUDIT_NEGATION_STRIP_RE =
  /(?:严禁|禁止|拒绝|绝非|不是|不要|避免|杜绝|无|亦非|不夸大成|绝不|并非)[^，,。；;（(）)\n]{0,44}/gu;

const PHOTOREAL_AUDIT_RULES = Object.freeze([
  Object.freeze({ label: "BJD/人偶", re: /(?:伪?BJD|人偶(?:五官|脸|体态|感)|收藏(?:级)?娃娃|娃娃风)/iu }),
  Object.freeze({ label: "冷白瓷肌/磨皮", re: /(?:冷白(?:象牙|通透|细腻)?瓷肌|奶油(?:象牙)?(?:冷白)?瓷肌|瓷肌(?:磨皮|柔焦|微光)|柔焦磨皮|奶油柔焦)/iu }),
  Object.freeze({ label: "次表面散射/SSS", re: /(?:次表面散射|\bSSS\b)/iu }),
  Object.freeze({ label: "PBR渲染术语", re: /\bPBR\b/iu }),
  Object.freeze({ label: "3D国漫/漫剧/CG", re: /(?:3D\s*国漫|半写实(?:三维)?国漫|三维国漫|漫剧|雕像级\s*CG|顶级(?:\s*3A\s*游戏)?\s*CG|3A\s*游戏\s*CG|三维毛发系统|大师厚涂)/iu }),
  Object.freeze({ label: "玻璃瞳/玻璃感眼眸", re: /(?:玻璃瞳|琉璃(?:玻璃)?瞳|玻璃感(?:双眸|眼眸|杏眼|瞳孔)|眼眸如玻璃珠)/iu }),
  Object.freeze({ label: "卡通/盲盒/九头身", re: /(?:3D\s*卡通|三维卡通|盲盒手办|Q版(?:萌娃|人偶)?|九头身)/iu }),
]);

const PHOTOREAL_ANCHOR_RE =
  /(?:真人|实拍|摄影|电影镜头|85mm|50mm|35mm|中画幅|胶片|定妆|棚拍|演员|毛孔|真实(?:自然)?肤质|自然(?:人体|骨骼|皮肤)|物理(?:织物|光学|材质)|photoreal|live-action)/iu;

const CARTOON_CONFLICT_RE = /(?:真人演员定妆摄影|85mm\s*中长焦|真实皮肤毛孔|胶片颗粒实拍)/iu;

export function auditPromptStyleCompliance(promptText = "", targetStyle = "") {
  const normStyle = normalizeCanonicalStyle(targetStyle);
  const raw = String(promptText || "").trim();
  if (!normStyle || !raw) {
    return { ok: true, targetStyle: normStyle, violations: [], missingAnchor: false };
  }
  const affirmative = raw.replace(AUDIT_NEGATION_STRIP_RE, "");
  const violations = [];
  let missingAnchor = false;

  if (normStyle === "真人写实") {
    for (const rule of PHOTOREAL_AUDIT_RULES) {
      if (rule.re.test(affirmative)) {
        violations.push(rule.label);
      }
    }
    if (raw.length >= 24 && !PHOTOREAL_ANCHOR_RE.test(raw)) {
      missingAnchor = true;
    }
  } else if (normStyle === "3D 卡通") {
    if (CARTOON_CONFLICT_RE.test(affirmative)) {
      violations.push("真人实拍摄影术语");
    }
  }

  return {
    ok: violations.length === 0 && !missingAnchor,
    targetStyle: normStyle,
    violations,
    missingAnchor,
  };
}

export function sanitizePromptForRealismFallback(promptText = "") {
  let out = String(promptText || "").trim();
  if (!out) return out;
  const replacements = [
    [/伪?BJD(?:式|感|精雕|人偶)?/giu, "精致影视实拍"],
    [/冷白(?:象牙|通透|细腻)?瓷肌/gu, "自然清透偏白真人肤质（保留细微毛孔与自然血色）"],
    [/奶油(?:象牙)?(?:冷白)?瓷肌/gu, "自然柔和偏白真人肤质（保留真实皮肤纹理）"],
    [/瓷肌(?:柔焦)?(?:磨皮)?/gu, "真实细腻自然肤质"],
    [/奶油柔焦磨皮|柔焦磨皮/gu, "自然柔光真实肤质"],
    [/柔和次表面散射[（(]SSS[）)]|次表面散射[（(]SSS[）)]|次表面散射|\bSSS\b/giu, "自然皮下血色与柔和透光"],
    [/四档\s*PBR\s*(?:光学)?反光阶梯/giu, "真实物理材质反光层次"],
    [/\bPBR\b/giu, "物理实拍"],
    [/半写实(?:三维)?国漫|3D\s*国漫|三维国漫/giu, "真人影视实拍"],
    [/雕像级\s*CG|顶级(?:\s*3A\s*游戏)?\s*CG|3A\s*游戏\s*CG/giu, "院线级电影实拍"],
    [/漫剧(?:男主|女主|主角|质感|风格)?/gu, "影视剧实拍"],
    [/高透玻璃质感琉璃虹膜|高透琉璃玻璃瞳|玻璃感(?:双眸|眼眸|杏眼|瞳孔)|眼眸如玻璃珠/gu, "清澈有神的真实深邃眼眸与自然眼神光"],
    [/影视级三维毛发系统/gu, "真实单根自然发丝与蓬松发流"],
    [/收藏(?:级)?娃娃感?|高定人偶(?:般)?/gu, "高级电影定妆实拍感"],
    [/九头身/gu, "真实自然的八头身"],
  ];
  for (const [re, rep] of replacements) {
    out = out.replace(re, rep);
  }
  if (!PHOTOREAL_ANCHOR_RE.test(out)) {
    out = `影视实拍定妆摄影质感，85mm 自然光学镜头，真实细腻自然肤质与物理材质光影。${out}`;
  }
  return out;
}

export function isFlavorCompatibleWithStyle(flavorOrId, style = "") {
  const target = normalizeCanonicalStyle(style);
  if (!target) return true;
  const item = typeof flavorOrId === "string" ? findFlavorById(flavorOrId) : flavorOrId;
  if (!item) return true;
  const allowed = Array.isArray(item.styles) ? item.styles : [];
  if (!allowed.length) return true;
  return allowed.includes(target);
}

export function filterFlavorIdsForStyle(flavorIds = [], style = "") {
  const target = normalizeCanonicalStyle(style);
  const list = Array.isArray(flavorIds) ? flavorIds : [];
  if (!target) return [...list];
  return list.filter((id) => isFlavorCompatibleWithStyle(id, target));
}

const REALISM_FLAVOR_UPGRADE_MAP = Object.freeze({
  "top-cg-render": "photoreal-85mm",
  "fine-skin-sss": "photoreal-skin",
  "pbr-reflectivity-ladder": "photoreal-fabric-light",
});

export function harmonizeFlavorIdsForStyle(
  flavorIds = [],
  style = "",
  { subjectType = "character", ensureRealismAnchors = false } = {}
) {
  const target = normalizeCanonicalStyle(style);
  const list = Array.isArray(flavorIds) ? flavorIds.map((id) => String(id || "").trim()).filter(Boolean) : [];
  if (subjectType && subjectType !== "character") return [];
  if (!target) return [...new Set(list)];
  const remapped = target === "真人写实" ? list.map((id) => REALISM_FLAVOR_UPGRADE_MAP[id] || id) : list;
  const filtered = filterFlavorIdsForStyle([...new Set(remapped)], target);
  if (target === "真人写实" && ensureRealismAnchors) {
    for (const anchorId of ["photoreal-85mm", "photoreal-skin"]) {
      if (!filtered.includes(anchorId)) filtered.push(anchorId);
    }
  }
  return filtered;
}

const TEXT_STRONG_PHOTOREAL_RE =
  /(?:真人实拍|实拍摄影|电影实拍|真人摄影|真实演员|真实毛孔|真皮肤|真实肤质|皮肤毛孔可见|保留真实毛孔|细微绒感|85mm|35mm|中画幅|胶片摄影|棚拍人像|真人定妆|影视剧照|photorealistic|live-action)/iu;
const TEXT_NON_REALISM_CUE_RE =
  /(?:BJD|伪BJD|人偶脸|冷白瓷肌|奶油柔焦磨皮|次表面散射|\bSSS\b|\bPBR\b|3D\s*渲染|三维渲染|半写实国漫|3D\s*国漫|国漫\s*3D|国漫风格|国漫|漫剧|虚幻引擎|UE5|Octane|赛璐璐|盲盒|皮克斯|Q版|三渲二|卡通风格|厚涂插画|二次元)/iu;

export function inferRealismSignalsFromText(promptText = "") {
  const raw = String(promptText || "");
  const withoutNegations = raw.replace(
    /(?:严禁|禁止|拒绝|绝非|不是|不要|避免|不可|绝不|亦非|切忌|无任何|摒弃|去除)[^，,。；;！!\n（(）)]{0,48}/gu,
    ""
  );
  return {
    hasPhotorealAnchor: TEXT_STRONG_PHOTOREAL_RE.test(withoutNegations),
    hasNonRealismCue: TEXT_NON_REALISM_CUE_RE.test(withoutNegations),
  };
}

export function sanitizeCustomFlavorsForStyle(customFlavors = [], style = "") {
  const target = normalizeCanonicalStyle(style);
  const list = Array.isArray(customFlavors) ? customFlavors : [];
  if (!target) return [...list];
  if (target === "真人写实") {
    return list.filter((raw) => {
      const clean = String(raw || "").trim();
      if (!clean) return false;
      // Allow explicit negations like "严禁冷白瓷肌磨皮" or "非3D渲染"
      const withoutNegations = clean.replace(/(?:严禁|拒绝|绝非|不是|不要|避免|无)[^，,。；;]{0,28}/gu, "");
      return !PHOTOREAL_DISALLOWED_CUSTOM_FLAVOR_RE.test(withoutNegations);
    });
  }
  if (target === "半写实国漫" || target === "3D 卡通") {
    return list
      .map((raw) => {
        const clean = String(raw || "").trim();
        if (!clean) return "";
        return clean
          .replace(/电影实拍摄影光学景深与真实物理材质反光/g, "电影级镜头景深与高精细层次材质反光")
          .replace(/电影实拍摄影光学景深/g, "电影级镜头景深")
          .replace(/实拍摄影光学/g, "电影级光学")
          .replace(/85mm\s*棚拍自然肤质毛孔与绒感/g, "细腻通透的柔光肌理与立体层次")
          .replace(/85mm\s*棚拍/g, "棚拍级柔光")
          .trim();
      })
      .filter(Boolean);
  }
  return [...list];
}

export function findMotif(id) {
  return CORE_MOTIFS.find((m) => m.id === id) || CORE_MOTIFS[0];
}

export function findPalette(id) {
  return COLOR_PALETTES.find((p) => p.id === id) || COLOR_PALETTES[0];
}

export function findMasterRecipe(id, extraRecipes = [], managedSlugs = []) {
  const all = mergeMasterRecipes(extraRecipes, managedSlugs, { subjectType: "all" });
  return all.find((r) => r.id === id || r.slug === id) || null;
}

const VALID_RECIPE_SUBJECTS = new Set(["character", "monster", "scene", "prop"]);

export function mergeMasterRecipes(
  dynamicRecipes = [],
  managedSlugs = [],
  { subjectType = "character" } = {}
) {
  const cleanSubj = String(subjectType || "character").toLowerCase();
  const targetSubject =
    cleanSubj === "all" ? "all" : VALID_RECIPE_SUBJECTS.has(cleanSubj) ? cleanSubj : "character";
  const merged = [];
  const seenKeys = new Set();
  const managedSet = new Set(
    (Array.isArray(managedSlugs) ? managedSlugs : []).map((s) => String(s || "").trim().toLowerCase()).filter(Boolean)
  );
  const builtInBySlug = new Map(MASTER_STYLE_RECIPES.map((r) => [String(r.id || "").toLowerCase(), r]));

  // DB-published recipes take priority so built-in recipes seeded in DB inherit live preview images & admin edits.
  for (const raw of Array.isArray(dynamicRecipes) ? dynamicRecipes : []) {
    if (!raw || typeof raw !== "object") continue;
    const rawSubjKey = String(raw.subjectType || "character").toLowerCase();
    const rawSubj = VALID_RECIPE_SUBJECTS.has(rawSubjKey) ? rawSubjKey : "character";
    if (targetSubject !== "all" && rawSubj !== targetSubject) continue;
    const key = String(raw.slug || raw.id || "").toLowerCase();
    if (!key || seenKeys.has(key)) continue;
    seenKeys.add(key);
    const fallback = rawSubj === "character" ? builtInBySlug.get(key) : null;
    merged.push({
      id: String(raw.id || raw.slug),
      slug: String(raw.slug || raw.id),
      code: String(raw.code || ""),
      subjectType: rawSubj,
      bodyType: String(raw.bodyType || ""),
      sizeTier: String(raw.sizeTier || ""),
      labelZh: String(raw.labelZh || fallback?.labelZh || raw.labelEn || ""),
      labelEn: String(raw.labelEn || fallback?.labelEn || raw.labelZh || ""),
      badgeZh: String(raw.badgeZh || fallback?.badgeZh || "精选"),
      badgeEn: String(raw.badgeEn || fallback?.badgeEn || raw.badgeZh || "Curated"),
      contrastFormula: String(raw.contrastFormula || ""),
      theme: String(raw.theme || fallback?.theme || ""),
      style: normalizeCanonicalStyle(raw.style || fallback?.style || ""),
      backdrop: String(raw.backdrop || raw.backdropId || fallback?.backdrop || ""),
      backdropId: String(raw.backdropId || raw.backdrop || fallback?.backdrop || ""),
      layoutId: String(raw.layoutId || fallback?.layoutId || ""),
      flavorIds: Array.isArray(raw.flavorIds) ? [...raw.flavorIds] : [...(fallback?.flavorIds || [])],
      customFlavors: Array.isArray(raw.customFlavors) ? [...raw.customFlavors] : [],
      motifId: String(raw.motifId ?? fallback?.motifId ?? ""),
      paletteId: String(raw.paletteId ?? fallback?.paletteId ?? ""),
      paletteSwatches: Array.isArray(raw.paletteSwatches) ? [...raw.paletteSwatches] : [],
      palettePrompt: String(raw.palettePrompt || ""),
      backdropPrompt: String(raw.backdropPrompt || ""),
      previewImageId: String(raw.previewImageId || ""),
      previewThumbUrl: String(raw.previewThumbUrl || ""),
      previewOriginalUrl: String(raw.previewOriginalUrl || raw.previewThumbUrl || ""),
      previewImages: Array.isArray(raw.previewImages) ? raw.previewImages : [],
      previewStatus: String(raw.previewStatus || ""),
      status: String(raw.status || "published"),
      sortOrder: Number.isFinite(Number(raw.sortOrder)) ? Number(raw.sortOrder) : 100,
      isBuiltIn: Boolean(fallback),
    });
  }

  // Keep unmanaged built-in character defaults as offline/pre-load fallback (skip if explicitly managed/archived in DB).
  if (targetSubject === "all" || targetSubject === "character") {
    for (let i = 0; i < MASTER_STYLE_RECIPES.length; i += 1) {
      const builtIn = MASTER_STYLE_RECIPES[i];
      const k = String(builtIn.id || "").toLowerCase();
      if (seenKeys.has(k) || managedSet.has(k)) continue;
      seenKeys.add(k);
      merged.push({ ...builtIn, subjectType: "character", bodyType: "", sizeTier: "", isBuiltIn: true, slug: builtIn.id, sortOrder: i + 1 });
    }
  }
  merged.sort((a, b) => (a.sortOrder ?? 100) - (b.sortOrder ?? 100));
  return merged;
}

export function sortMasterRecipesForTheme(recipes = [], activeTheme = "") {
  const list = Array.isArray(recipes) ? [...recipes] : [];
  const cleanTheme = String(activeTheme || "").trim();
  if (!cleanTheme) return list;
  const matched = [];
  const rest = [];
  for (const r of list) {
    if (r.theme === cleanTheme) matched.push(r);
    else rest.push(r);
  }
  return [...matched, ...rest];
}

export function filterMasterRecipes(
  recipes = [],
  { theme = "", style = "", showAllThemes = false, allowCrossStyle = false } = {}
) {
  const list = Array.isArray(recipes) ? [...recipes] : [];
  const targetStyle = normalizeCanonicalStyle(style);
  const cleanTheme = String(theme || "").trim();
  const byStyle = targetStyle
    ? list.filter((r) => normalizeCanonicalStyle(r?.style) === targetStyle)
    : list;

  const sortNativeStyleFirst = (arr) => {
    if (!targetStyle) return arr;
    const native = [];
    const cross = [];
    for (const r of arr) {
      if (normalizeCanonicalStyle(r?.style) === targetStyle) native.push(r);
      else cross.push(r);
    }
    return [...native, ...cross];
  };

  const basePool = allowCrossStyle && targetStyle ? sortNativeStyleFirst(list) : byStyle;
  const exactNativeCount = cleanTheme
    ? byStyle.filter((r) => !r?.theme || r.theme === cleanTheme).length
    : byStyle.length;
  const exactBase = cleanTheme ? basePool.filter((r) => !r?.theme || r.theme === cleanTheme) : basePool;

  if (!cleanTheme) {
    return {
      items: basePool,
      styleMatchedCount: byStyle.length,
      exactMatchedCount: exactBase.length,
      exactNativeCount,
      allThemesCount: basePool.length,
      crossStyleCount: Math.max(0, list.length - byStyle.length),
    };
  }
  if (showAllThemes) {
    const sorted = allowCrossStyle && targetStyle
      ? sortNativeStyleFirst(sortMasterRecipesForTheme(list, cleanTheme))
      : sortMasterRecipesForTheme(byStyle, cleanTheme);
    return {
      items: sorted,
      styleMatchedCount: byStyle.length,
      exactMatchedCount: exactBase.length,
      exactNativeCount,
      allThemesCount: sorted.length,
      crossStyleCount: Math.max(0, list.length - byStyle.length),
    };
  }
  return {
    items: exactBase,
    styleMatchedCount: byStyle.length,
    exactMatchedCount: exactBase.length,
    exactNativeCount,
    allThemesCount: basePool.length,
    crossStyleCount: Math.max(0, list.length - byStyle.length),
  };
}

export function parseCustomFlavorInput(rawText = "") {
  return String(rawText || "")
    .split(/[,，、;；\r\n]+/u)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2 && s.length <= 48);
}

const CONCRETE_MOTIFS = CORE_MOTIFS.filter((m) => m.id && m.id !== "rotate");
const CONCRETE_PALETTES = COLOR_PALETTES.filter((p) => p.id && p.id !== "rotate");

const MOTIF_DEFAULT_PALETTE = Object.freeze({
  "ink-plum": "ink-plum-bronze",
  "frost-lotus": "moon-ice-silver",
  "gilded-phoenix": "obsidian-gold-plum",
  "mist-bamboo": "celadon-bamboo-ink",
  "crimson-spiderlily": "obsidian-gold-plum",
  "moon-crane": "crow-indigo-silver",
  "dunhuang-apsara": "dunhuang-mineral",
  "ginkgo-temple": "celadon-bamboo-ink",
  "celadon-camellia": "mist-rose-lotus",
  "star-astrolabe": "crow-indigo-silver",
  "thorns-bloodmoon": "ivory-burgundy-pearl",
  "bronze-thunder": "cyber-titanium-cyan",
});

export function resolveCardAnchors({ motifId = "", paletteId = "", index = 0, theme = "" } = {}) {
  let themeMotifs = CONCRETE_MOTIFS;
  if (theme === "西方奇幻") {
    themeMotifs = CONCRETE_MOTIFS.filter((m) => ["thorns-bloodmoon", "star-astrolabe", "frost-lotus", "gilded-phoenix", "crimson-spiderlily"].includes(m.id));
  } else if (theme === "赛博科幻") {
    themeMotifs = CONCRETE_MOTIFS.filter((m) => ["star-astrolabe", "bronze-thunder", "frost-lotus", "thorns-bloodmoon"].includes(m.id));
  } else if (theme === "古风仙侠") {
    themeMotifs = CONCRETE_MOTIFS.filter((m) => m.id !== "thorns-bloodmoon");
  }
  const motifPool = themeMotifs.length ? themeMotifs : CONCRETE_MOTIFS;
  const motif =
    motifId === "rotate"
      ? motifPool[Math.abs(Number(index) || 0) % motifPool.length]
      : motifId
        ? findMotif(motifId)
        : null;

  let palette = null;
  if (paletteId === "rotate") {
    if (motif && MOTIF_DEFAULT_PALETTE[motif.id] && index < motifPool.length) {
      palette = findPalette(MOTIF_DEFAULT_PALETTE[motif.id]);
    } else {
      palette = CONCRETE_PALETTES[Math.abs(Number(index) || 0) % CONCRETE_PALETTES.length];
    }
  } else if (paletteId) {
    palette = findPalette(paletteId);
  }
  return {
    motif: motif && motif.id ? motif : null,
    palette: palette && palette.id ? palette : null,
  };
}

export function collectFlavorTexts(flavorIds = [], customFlavors = []) {
  const picked = [];
  const seen = new Set();
  for (const id of Array.isArray(flavorIds) ? flavorIds : []) {
    const found = findFlavorById(id);
    if (found && !seen.has(found.promptText)) {
      seen.add(found.promptText);
      picked.push(found.promptText);
    }
  }
  for (const raw of Array.isArray(customFlavors) ? customFlavors : []) {
    const clean = String(raw || "").trim();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      picked.push(clean);
    }
  }
  return picked;
}

export function buildAestheticPromptLines({
  flavorIds = [],
  customFlavors = [],
  backdropId = "",
  motifId = "",
  paletteId = "",
  emotionId = "",
  layoutId = "",
  customPalettePrompt = "",
  customBackdropPrompt = "",
  cardIndex = 0,
  theme = "",
} = {}) {
  const lines = [];
  const resolvedEmotion = resolveEmotionForCard({ emotionId, index: cardIndex });
  const emotionLine = resolvedEmotion ? formatEmotionPromptLine(resolvedEmotion, { layoutId }) : "";
  const rawFlavorTexts = collectFlavorTexts(flavorIds, customFlavors);
  const flavorTexts = resolvedEmotion
    ? rawFlavorTexts.map((t) => stripConflictingInlineExpression(t)).filter(Boolean)
    : rawFlavorTexts;
  if (flavorTexts.length) {
    lines.push(`美学与质感：${flavorTexts.join("，")}。`);
  }
  const { motif, palette } = resolveCardAnchors({ motifId, paletteId, index: cardIndex, theme });
  const anchorParts = [];
  if (motif?.promptText) anchorParts.push(motif.promptText);
  if (palette?.promptText) anchorParts.push(palette.promptText);
  else if (String(customPalettePrompt || "").trim()) anchorParts.push(String(customPalettePrompt).trim());
  if (anchorParts.length) {
    lines.push(`意象与配色：${anchorParts.join(" ")}`);
  }
  const backdrop = findBackdrop(backdropId);
  const customBackdrop = String(customBackdropPrompt || "").trim();
  if (customBackdrop) {
    lines.push(customBackdrop.startsWith("展示底调") ? customBackdrop : `展示底调与光影：${customBackdrop}`);
  } else if (backdrop?.promptText) {
    lines.push(backdrop.promptText);
  }
  return { lines, emotionLine, resolvedMotif: motif, resolvedPalette: palette, resolvedEmotion };
}
