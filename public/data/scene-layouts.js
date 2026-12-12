/**
 * Dedicated multi-view layouts, style baselines, built-in pools, and 6-slot specs
 * for Scene / Environment customization in Prompt Studio.
 */
import { sanitizeSubjectBodyForLayout } from "./layout-clean.js";

export const sceneThemeOptions = Object.freeze([
  "古风仙侠",
  "现代都市",
  "西方奇幻",
  "赛博科幻",
  "民国复古",
  "其他",
]);

export const sceneTypeOptions = Object.freeze([
  "建筑殿堂",
  "自然秘境",
  "城市场景",
  "室内空间",
  "奇观遗迹",
]);

export const sceneTimeOptions = Object.freeze([
  "清晨微光",
  "晴朗日间",
  "黄昏晚霞",
  "夜色灯火",
  "雨雾阴天",
]);

export const sceneStyleOptions = Object.freeze(["半写实国漫", "真人写实", "3D 卡通"]);

export const sceneStyleWords = Object.freeze({
  "半写实国漫":
    "高精度 3D 半写实国漫影视场景概念图，东方动画级清晰建筑剪影与空气透视层次，保留精细木石瓦片与自然体积光。",
  "真人写实":
    "电影实拍级超写实环境空镜摄影（Live-Action Cinema Location Photography），35mm 宽银幕电影镜头光学透视，真实物理自然光照、石木金属真实风化磨损与细腻大气散射；严禁 3D 游戏渲染、漫剧 CG 或绘画插画质感。",
  "3D 卡通":
    "皮克斯电影级三维风格化场景概念图，概括而精致的建筑体块、通透高级色彩光影与温暖童话层次感。",
});

export const sceneSlotSpecs = Object.freeze([
  { key: "architecture", label: "建筑结构", wide: true },
  { key: "terrain", label: "地形植被", wide: false },
  { key: "lighting", label: "天时光影", wide: false },
  { key: "composition", label: "机位纵深", wide: false },
  { key: "materials", label: "材质陈设", wide: true },
  { key: "palette", label: "主辅色调", wide: false },
]);

export const sceneGoalPresets = Object.freeze([
  { id: "sc-xianxia-temple", labelZh: "云海仙宗主殿", labelEn: "Cloud-Sea Xianxia Temple", text: "云海悬崖白玉石阶通向青瓦飞檐剑宗主殿，晨光破云而出，气势恢宏的东方仙侠宗门空镜" },
  { id: "sc-modern-rooftop", labelZh: "韩系天台黄昏", labelEn: "Sunset School Rooftop", text: "黄昏暖光斜照的韩系高校天台铁丝网与远方城市天际线，漫剧电影氛围空镜" },
  { id: "sc-gothic-cathedral", labelZh: "哥特彩窗教堂", labelEn: "Gothic Rose Cathedral", text: "彩色玻璃玫瑰窗透出耶稣光的宏伟哥特大教堂穹顶内景，石柱雕花与悬浮尘埃" },
  { id: "sc-cyber-rain", labelZh: "雨夜赛博街区", labelEn: "Rainy Cyber Street", text: "细雨湿滑反光的垂直立体中式赛博商业街区，全息招牌与悬浮高架纵深" },
  { id: "sc-republic-alley", labelZh: "民国烟雨老街", labelEn: "Misty Republic Street", text: "微雨薄雾中的民国十里洋场石库门老街、有轨电车轨道与暖黄复古路灯" },
  { id: "sc-bamboo-courtyard", labelZh: "竹林古风茶庭", labelEn: "Bamboo Courtyard", text: "斑驳日光穿过翠竹的宋代清雅木屋庭院、石井石阶与青苔枯山水" },
]);

export const sceneBuiltInParts = Object.freeze({
  architecture: [
    { id: "sc-arch-1", short: "云崖飞檐仙宗大殿", theme: "古风仙侠", sceneType: "建筑殿堂", description: "依悬崖而建的多重飞檐青瓦仙宗主殿，白玉雕栏环绕岩台，盘旋石阶层层向上引导至殿前牌楼" },
    { id: "sc-arch-2", short: "竹林宋式木构茶亭", theme: "古风仙侠", sceneType: "建筑殿堂", description: "原木榫卯单层宋制凉亭与回廊，深灰筒瓦与镂空木格花窗，庭院留出青石板开阔空地" },
    { id: "sc-arch-3", short: "韩系高校天台与教学楼", theme: "现代都市", sceneType: "城市场景", description: "浅灰清水混凝土现代校园天台，锈迹细铁丝围栏与楼梯间铁门，远处错落现代都市楼宇天际线" },
    { id: "sc-arch-4", short: "极简落地窗高层客厅", theme: "现代都市", sceneType: "室内空间", description: "挑高全景落地玻璃现代极简室内空间，浅米洞石墙面与隐藏灯带，几何线条克制干净" },
    { id: "sc-arch-5", short: "哥特尖拱大教堂穹顶", theme: "西方奇幻", sceneType: "建筑殿堂", description: "高耸肋架拱顶与巨型彩色玫瑰窗的哥特式石砌大教堂，两侧成排雕花飞扶壁与长石廊" },
    { id: "sc-arch-6", short: "立体赛博霓虹商业街", theme: "赛博科幻", sceneType: "城市场景", description: "多层垂直堆叠的未来都市立体街区，金属连廊、悬浮交通轨与密集发光全息灯箱交错" },
    { id: "sc-arch-7", short: "民国石库门骑楼老街", theme: "民国复古", sceneType: "城市场景", description: "青砖红瓦中西合璧的民国石库门骑楼街巷，拱形木百叶窗、铸铁路灯与路面有轨电车轨" },
  ],
  terrain: [
    { id: "sc-ter-1", short: "翻涌云海与孤峰瀑布", theme: "古风仙侠", description: "脚下云海翻涌缠绕嶙峋孤峰，远山数道银白瀑布直泻深谷，岩缝斜生苍劲迎客古松" },
    { id: "sc-ter-2", short: "翠竹溪涧与青苔石阶", theme: "古风仙侠", description: "挺拔翠竹密布院墙四周，石板缝隙点缀湿润青苔与落叶，浅溪绕石而过" },
    { id: "sc-ter-3", short: "梧桐树影与湿润柏油街", theme: "现代都市", description: "宽阔街边高大梧桐树冠洒下斑驳光影，刚落过小雨的深灰柏油路面清晰倒映城市灯光" },
    { id: "sc-ter-4", short: "荧光巨蕈与苔藓古林", theme: "西方奇幻", description: "遮天蔽日的参天古树盘根错节，林间点缀幽蓝发光蘑菇、藤蔓垂帘与薄雾溪谷" },
    { id: "sc-ter-5", short: "荒漠红沙与半埋星舰", theme: "赛博科幻", description: "连绵风蚀红岩沙丘延伸至地平线，半埋沙土中的巨型锈蚀星舰龙骨残骸形成震撼剪影" },
  ],
  lighting: [
    { id: "sc-lgt-1", short: "破云晨光与丁达尔光束", theme: "古风仙侠", description: "清晨第一缕暖金阳光刺破层云形成柔和丁达尔体积光，远景山峦笼罩通透冷蓝晨雾" },
    { id: "sc-lgt-2", short: "黄昏橘粉晚霞逆光", theme: "现代都市", description: "落日低角度橘粉与浅紫渐变晚霞逆光，拉出温暖柔和长影与空气金边漫射" },
    { id: "sc-lgt-3", short: "冷青雨夜与暖灯对比", theme: "赛博科幻", description: "深蓝冷雨夜色基调，冷青与暖琥珀霓虹灯光在湿滑地面交织出通透镜面反光" },
    { id: "sc-lgt-4", short: "彩窗斜射圣光尘埃", theme: "西方奇幻", description: "高窗斜射而入的柔和光柱照亮空气中微浮尘埃，暗部保留通透冷灰细节不死黑" },
    { id: "sc-lgt-5", short: "江南烟雨柔漫射光", theme: "民国复古", description: "阴雨薄雾天均匀柔和的冷灰自然漫射光，点缀檐下暖黄钨丝路灯与窗内微光" },
  ],
  composition: [
    { id: "sc-cmp-1", short: "广角仰拍强纵深引导", theme: "", description: "略低广角机位以石阶或长廊做强透视引导线，前景留呼吸空间，中景主体建筑挺拔清晰，远景层峦叠嶂" },
    { id: "sc-cmp-2", short: "高空 45° 鸟瞰总览", theme: "", description: "高空 45° 宏大鸟瞰镜头完整交代主次建筑群关系、道路动线与周边地形地貌，层次清晰不拥挤" },
    { id: "sc-cmp-3", short: "平视对称轴线构图", theme: "", description: "稳定平视单点透视对称构图，通道与门框层层嵌套形成极强空间纵深，方便角色走位" },
  ],
  materials: [
    { id: "sc-mat-1", short: "风化青石与包浆古木", theme: "古风仙侠", description: "风化裂纹青石板、深褐包浆原木柱梁、微泛釉光的筒瓦与铜绿石灯笼细节清晰可辨" },
    { id: "sc-mat-2", short: "细腻水泥玻璃与实木", theme: "现代都市", description: "细腻浅灰水泥墙面、干净低反光玻璃幕墙、温润浅橡木地板与简约布艺软装陈设" },
    { id: "sc-mat-3", short: "拉丝合金碳纤与全息屏", theme: "赛博科幻", description: "哑光拉丝钛灰合金板、外露工业管线、潮湿金属格栅与半透明全息界面纹理" },
    { id: "sc-mat-4", short: "精雕灰岩彩玻与锻铁", theme: "西方奇幻", description: "浅灰风化雕花石灰岩、彩色铅镶玻璃、暗棕橡木长椅与锻铁复古烛台陈设" },
  ],
  palette: [
    { id: "sc-pal-1", short: "天青瓷白与暖金晨曦", theme: "古风仙侠", description: "主辅色盘以 60% 冷蓝灰岩石云雾、25% 青瓦白玉建筑、10% 深松墨绿、5% 晨光暖金点缀" },
    { id: "sc-pal-2", short: "奶油低饱和漫剧暖灰", theme: "现代都市", style: "半写实国漫", description: "低饱和奶油米白、浅灰蓝天空与暖橘夕阳高光搭配，画面通透清澈有高级漫剧质感" },
    { id: "sc-pal-5", short: "电影自然胶片冷暖灰", theme: "现代都市", style: "真人写实", description: "35mm 院线实拍克制冷暖对比色盘：60% 自然灰白建筑与天空、25% 湿润深灰路面与树影、10% 暖白室内灯火、5% 自然金属反光" },
    { id: "sc-pal-3", short: "深靛冷青与琥珀霓虹", theme: "赛博科幻", description: "深靛炭黑夜色调配冷青电子光与暖琥珀街灯，严格控制荧光面积不脏乱" },
    { id: "sc-pal-4", short: "烟墨青砖与暖黄旧光", theme: "民国复古", description: "低饱和青灰石砖、旧红砖墙与焦糖老木色为主，配克制暖黄灯火营造复古电影胶片调" },
  ],
});

const rawSceneSpecs = [
  {
    id: "scene-hero-wide",
    order: "S01",
    label: "电影级全景空镜",
    summary: "16:9 单幅建立镜头 · 宏大纵深与光影",
    detail: "影视与漫剧建立镜头推荐 · 单幅完整 16:9 无人概念空镜，强调建筑剪影、空间纵深、空气透视与主光氛围。",
    image: "multiview-scene-hero.webp",
    previewAspect: "16:9",
    views: ["全景建立镜头", "空间纵深", "主光氛围"],
    instruction:
      "制作一张横向 16:9 电影级无人环境场景概念空镜图（Cinematic Environment Key Art）。整幅采用单一连续广角构图，清晰呈现主体建筑结构、前中后景纵深层次与空气透视关系，光影氛围饱满克制。画面中完全不出现任何人物或路人，无分栏拼图、无文字、Logo 或边框水印。",
  },
  {
    id: "scene-four-angles",
    order: "S02",
    label: "四机位空间设定板",
    summary: "2×2 连续机位 · 鸟瞰 / 入口 / 内部 / 回望",
    detail: "短剧与动画多镜头一致性推荐 · 2×2 等分展示同一场景的高空鸟瞰、正面入口、内部纵深与逆向回望四个连贯机位。",
    image: "multiview-scene-four-angles-v2.webp",
    previewAspect: "16:9",
    views: ["高空鸟瞰总览", "正面平视入口", "内部纵深中景", "逆向回望视角"],
    instruction:
      "制作一张横向 16:9 场景四机位空间设定板（2×2 等分宫格）。画面严格按两行两列呈现完全同一座场景的四个连贯机位：左上为高空 45° 鸟瞰总览清晰交代整体平面布局，右上为入口正面平视视角，左下为空间内部纵深中景，右下为反向回望视角。四个机位严格保持同一座建筑造型、材质颜色、陈设位置与统一天时光影一致，完全无人，画面干净，无文字、编号或水印。",
  },
  {
    id: "scene-lighting-moods",
    order: "S03",
    label: "昼夜四态氛围板",
    summary: "2×2 同机位 · 清晨 / 正午 / 黄昏 / 夜景",
    detail: "色彩脚本与打光参考推荐 · 锁定同一固定机位与建筑透视，2×2 并排呈现清晨、正午、黄昏、夜景四种天时光影方案。",
    image: "multiview-scene-lighting-v2.webp",
    previewAspect: "16:9",
    views: ["清晨薄雾微光", "正午晴空通透", "黄昏晚霞逆光", "深夜灯火夜景"],
    instruction:
      "制作一张横向 16:9 场景昼夜四态氛围色稿板（2×2 等分宫格）。四格严格锁定完全相同的相机机位、构图与建筑轮廓，仅变化天时与灯光氛围：左上为清晨薄雾冷调微光，右上为正午通透明亮日光，左下为黄昏橘粉晚霞逆光，右下为深夜深蓝夜色与温暖室内外灯火。四格空间结构一模一样，完全无人，无文字、编号或水印。",
  },
  {
    id: "scene-breakdown",
    order: "S04",
    label: "场景详细概念设定板",
    summary: "左全景主图 · 右建筑构件、材质样块与色卡",
    detail: "3D 场景建模资产推荐 · 左侧大比例全景主图定调，右侧单列建筑关键构件、石木瓦片材质样本、局部陈设放大与 5 色色卡。",
    image: "multiview-scene-breakdown-v2.webp",
    previewAspect: "16:9",
    views: ["全景主图", "建筑构件放大", "核心材质样本", "局部陈设", "5 色色卡"],
    instruction:
      "制作一张横向 16:9 场景详细概念设定板（Environment Design Sheet）。左侧约二分之一展示宏伟清晰的无人全景主图，右侧有序排布从本场景提取的关键建筑构件局部结构、地面/墙面/屋顶材质样块、代表性植被或陈设小图以及五色主辅色卡。右侧所有构件与材质严格对应左侧主图中的真实设计，完全无人，浅灰整洁底板。",
  },
];

export const DEFAULT_SCENE_LAYOUT_ID = "scene-hero-wide";

export const sceneLayouts = Object.freeze(
  rawSceneSpecs.map((spec) =>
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

export function findSceneLayout(layoutId) {
  if (!layoutId) return null;
  return sceneLayouts.find((item) => item.id === layoutId) || null;
}

const knownScenePrefixes = sceneLayouts
  .map((item) => ({ id: item.id, block: item.instruction }))
  .concat([
    {
      id: "scene-hero-wide",
      block:
        "制作一张横向 16:9 电影级无人环境场景概念空镜图。构图开阔富有纵深感，光影层次分明，画面中完全不出现人物，无任何文字、Logo 或边框水印。",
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

export function detectSceneLayout(text) {
  const sample = String(text || "");
  if (!sample.trim()) return null;
  for (const item of knownScenePrefixes) {
    if (matchPrefixLen(sample, item.block) > 0) return findSceneLayout(item.id);
  }
  return null;
}

const sceneHeadingRe =
  /^(?:[ \t]*(?:请)?(?:制作|生成|创建|绘制)(?:一张)?[ \t]*(?:横向[ \t]*)?(?:16[ \t]*[:：∶][ \t]*9[ \t]*)?(?:的[ \t]*)?(?:电影级|高精度|3D|国漫|写实)?[ \t]*(?:无人)?(?:环境)?场景(?:概念)?(?:空镜图|四机位空间设定板|昼夜四态氛围(?:色稿)?板|详细概念设定板|设定[图板])[（(][^）)]*[）)]?[。！!：:]|[ \t]*(?:横版)?(?:国漫|3D|电影级)?[^。\r\n]{0,20}(?:空镜|场景概念图)[。！!：:])/iu;

export function hasCustomSceneLayoutWording(text) {
  const sample = String(text || "").trim();
  if (!sample || detectSceneLayout(sample)) return false;
  return sceneHeadingRe.test(sample) || /(?:四机位空间设定板|昼夜四态氛围|场景详细概念设定板|environment\s+design\s+sheet)/iu.test(sample);
}

export function scenePromptBody(text) {
  const raw = String(text || "");
  for (const item of knownScenePrefixes) {
    const len = matchPrefixLen(raw, item.block);
    if (len > 0) {
      const rest = raw.slice(len).replace(/^(?:[ \t]*\r?\n){1,2}|^[ \t]+/u, "");
      return sanitizeSubjectBodyForLayout(rest, { targetBackdropMode: "flexible" });
    }
  }
  let body = raw;
  const matched = body.match(sceneHeadingRe)?.[0];
  if (matched) {
    body = body.slice(matched.length).replace(/^(?:[ \t]*\r?\n){1,2}|^[ \t]+/u, "");
  }
  return sanitizeSubjectBodyForLayout(body, { targetBackdropMode: "flexible" });
}

export function applySceneLayout(text, layoutId) {
  const preset = findSceneLayout(layoutId);
  if (!preset || !String(text || "").trim()) return text;
  const body = scenePromptBody(text);
  return body ? `${preset.instruction}\n\n${body}` : preset.instruction;
}
