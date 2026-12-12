import { applyCharacterEmotion, detectCharacterEmotion } from './emotions.js';
import { sanitizeSubjectBodyForLayout } from './layout-clean.js';

const FLEXIBLE_BACKDROP_CHARACTER_LAYOUT_IDS = new Set([
  'character-breakdown',
  'character-collector-bible',
  'character-hero-poster'
]);

const previousFourViews =
  '横版角色设定板，左侧正脸胸像，右侧依次是同一人物的正面、侧面、背面全身，发型服装一致。背景干净，无文字。';
const studioLegacyFourViews =
  '16:9横版角色四视图设定板，纯浅灰色无缝影棚背景，无文字水印边框。左侧正脸端正头肩胸像特写（头顶发冠距上沿留白不裁切），右侧依次是同一人物的正面、标准90度纯侧面（展示自身左侧结构时鼻尖朝画面左，展示自身右侧结构时鼻尖朝画面右）、180度背面全身，发型服装与体态比例一致，双臂自然下垂五指完整分明。';

const legacyShortPresets = [
  {
    aliasTo: 'character-breakdown',
    instruction:
      '制作一张横向 16:9 角色设定图（Character Design Sheet）。以人物面部特写和同尺度的正面、侧面、背面全身像展示造型。在旁侧单列从本角色取出的服装材质、配饰局部及主要色样。各区域保持同一张脸、发型、体态和穿搭，从头顶到脚底完整入画。'
  },
  {
    aliasTo: 'character-sheet',
    instruction:
      '制作一张横向 16:9 角色四视图。画面包含正脸半身特写，以及同一角色的正面、标准侧面和背面等高全身像。全身像头顶和脚底完整入画，各视图的脸、发型、体态和穿搭一致。背景干净，无文字。'
  },
  {
    aliasTo: 'character-three',
    instruction:
      '制作一张横向 16:9 角色三视图。只展示同一角色的正面、标准侧面和背面三个等高全身像，头顶和脚底完整入画，各视图的脸、发型、体态和穿搭一致。背景干净，无文字。'
  }
];

const waistFraming = '头顶贴近画面上缘，自然腰线位于画面高度约九成处，腰线以下保留约一成画高';
const closeUpLayout = closeUp =>
  `制作一张横向 16:9 角色四视图。左侧约三分之一为${closeUp}。右侧按正面、标准侧面、背面并排放置三个全身像。人物自然站立，全身像等高、脚底对齐，发型、五官、服装与配饰一致。整张图只呈现这四个视图。`;

const legacyTextIntro = (title, isObjectCapable = false) => [
  `根据下方主体、服装及风格描述设计原创形象，为同一个${isObjectCapable ? '主体（人物或物件）' : '人物'}制作一张${title}参考图。`,
  '人物外观、服装、配色与美术风格均以下方描述为准；未指定的细节保持协调，不套用预览示例的人物或服装。'
];

const legacyRefIntro = (title, isObjectCapable = false) => [
  `以参考图为依据，为同一个${isObjectCapable ? '主体（人物或物件）' : '人物'}制作一张${title}参考图。`,
  '沿用参考图的人物或主体设计、服装、材质和美术风格；不要套用预览示例的人物、配色或服装。'
];

function buildLegacyCanvasTemplate(spec, referenceMode = false) {
  const intro = referenceMode
    ? legacyRefIntro(spec.label, spec.id === 'meshy-four')
    : legacyTextIntro(spec.label, spec.id === 'meshy-four');
  const lines = [...intro, ...spec.legacyBodyLines.map(line => (line.endsWith('。') ? line : line + '。'))];
  return lines.join('\n');
}

const rawSpecs = [
  {
    id: 'character-three',
    order: 'R01',
    label: '全身三视图',
    summary: '1×3 等宽 · 正 / 左侧 / 背全身',
    detail: '一行三格等宽，依次展示正面、90° 左侧面和背面的等高全身像。',
    image: 'multiview-character-three.webp',
    views: ['正面', '左侧面', '背面'],
    instruction:
      '制作一张横向 16:9 角色全身三视图。从左到右等宽并排展示同一人物的正面、标准 90° 左侧面和背面三个等高全身像。人物自然站立、双臂稍离身体，头顶与脚底对齐，从头顶到脚底完整入画、不裁切不重叠。各视图保持同一张脸、发型、体态、服装、配饰与材质配色，侧面与背面合理补全，统一浅色背景与柔光，画面干净，无文字、编号或分隔线。',
    legacyBodyLines: [
      '画面严格按 1 行 3 列平均分为 3 个相同大小的单元；从左到右、从上到下依次为：第 1 格正面全身或完整主体、第 2 格左侧面全身或完整主体、第 3 格背面全身或完整主体',
      '正面 0°、左侧面 90°、背面 180°；全身视图使用正交视角，固定相机高度与主体比例，每个视角只展示一次完整主体，头顶与脚底或物件上下边界对齐，四周留出相同安全距离，不裁切、不重叠',
      '各视图保持人物身份、五官结构、发型、服装、配饰、材质和颜色一致，侧面与背面应合理补全而非镜像正面',
      '人物采用一致的自然站姿，双臂稍离身体，清楚展示服装与身体轮廓',
      '使用纯色浅灰背景、柔和均匀的光线，不要强阴影、透视夸张、背景道具、文字、编号、框线或分隔线；没有单元间隙，单元边界精确等分，便于后续宫格裁切'
    ]
  },
  {
    id: 'character-sheet',
    order: 'R02',
    label: '正脸特写＋三视图',
    summary: '左放大正脸 · 右正侧背全身',
    detail: '角色设定推荐 · 左侧放大正面特写，右侧依次为正面、侧面、背面全身像。',
    image: 'multiview-character-sheet.webp',
    views: ['正面特写', '正面', '左侧面', '背面'],
    instruction:
      '制作一张横向 16:9 角色四视图。左侧约三分之一为面部特写，右侧按正面、标准侧面、背面并排放置三个全身像。人物自然站立，全身像等高、脚底对齐，发型、五官、服装与配饰一致。整张图只呈现这四个视图。',
    legacyBodyLines: [
      '制作一张横向 16:9 角色四视图。左侧约三分之一为面部特写，右侧按正面、标准侧面、背面并排放置三个全身像。人物自然站立，全身像等高、脚底对齐，发型、五官、服装与配饰一致。整张图只呈现这四个视图',
      '各视图保持人物身份一致，背景和光线统一，留出清楚间隔，画面中不添加文字或分隔线'
    ]
  },
  {
    id: 'character-face-three-quarter',
    order: 'R03',
    label: '45° 正侧脸特写＋三视图',
    summary: '左朝右 45° 侧脸 · 右全身三视图',
    detail: '左侧放大朝画面右方转 45° 的正侧脸，右侧依次为正面、侧面、背面全身像。',
    image: 'multiview-character-face-three-quarter.webp',
    views: ['45° 正侧脸特写', '正面', '左侧面', '背面'],
    instruction: closeUpLayout('朝画面右方转 45° 的正侧脸特写，取景从头顶到肩部，双眼均可见，远侧眼略窄，鼻尖位于远侧脸颊轮廓内'),
    legacyBodyLines: [
      closeUpLayout('朝画面右方转 45° 的正侧脸特写，取景从头顶到肩部，双眼均可见，远侧眼略窄，鼻尖位于远侧脸颊轮廓内').slice(0, -1),
      '各视图保持人物身份一致，背景和光线统一，留出清楚间隔，画面中不添加文字或分隔线'
    ]
  },
  {
    id: 'character-bust',
    order: 'R04',
    label: '正面上半身特写＋三视图',
    summary: '左头至腰特写 · 右全身三视图',
    detail: '左侧放大正面上半身（清晰展示领口、肩线与腰线），右侧依次为正面、侧面、背面全身像。',
    image: 'multiview-character-bust.webp',
    views: ['上半身特写', '正面', '左侧面', '背面'],
    instruction: closeUpLayout(`正面上半身特写，从头顶画到腰部，清晰展示领口、肩线与腰线。${waistFraming}`),
    legacyBodyLines: [
      closeUpLayout(`正面上半身特写，从头顶画到腰部，清晰展示领口、肩线与腰线。${waistFraming}`).slice(0, -1),
      '各视图保持人物身份一致，背景和光线统一，留出清楚间隔，画面中不添加文字或分隔线'
    ]
  },
  {
    id: 'character-bust-three-quarter',
    order: 'R05',
    label: '45° 正侧上半身特写＋三视图',
    summary: '左 45° 半身至腰 · 右全身三视图',
    detail: '左侧从头顶到腰线展示朝画面右方转 45° 的上半身，右侧依次为正面、侧面、背面全身像。',
    image: 'multiview-character-bust-three-quarter.webp',
    views: ['45° 正侧上半身特写', '正面', '左侧面', '背面'],
    instruction: closeUpLayout(`45° 正侧上半身特写，头部和躯干一起朝画面右方转 45°，双眼均可见，从头顶画到腰部，展示近远两肩、前襟与腰线。${waistFraming}`),
    legacyBodyLines: [
      closeUpLayout(`45° 正侧上半身特写，头部和躯干一起朝画面右方转 45°，双眼均可见，从头顶画到腰部，展示近远两肩、前襟与腰线。${waistFraming}`).slice(0, -1),
      '各视图保持人物身份一致，背景和光线统一，留出清楚间隔，画面中不添加文字或分隔线'
    ]
  },
  {
    id: 'meshy-four',
    order: 'R06',
    label: '人物四视图',
    summary: '2×2 等分 · 正 / 左 / 背 / 右',
    detail: '3D 建模参考 · 2×2 等分宫格，依次为正面、左侧、背面、右侧全身像。',
    image: 'multiview-meshy-four.webp',
    previewAspect: '1:1',
    views: ['正面', '左侧面', '背面', '右侧面'],
    instruction:
      '制作一张 2×2 等分人物四视图。画面平均分为两行两列共四个等大区域，依次为左上正面、右上 90° 左侧面、左下 180° 背面、右下 270° 右侧面全身像。人物采用一致的自然 A 字站姿、双臂稍离身体，四个视角固定相机高度与比例，头顶与脚底对齐、四周留白不裁切。各视图保持同一张脸、发型、服装、配饰与材质配色，侧面与背面合理补全，统一浅色背景与柔光，画面干净，无文字、编号、框线或分隔线。',
    legacyBodyLines: [
      '画面严格按 2 行 2 列平均分为 4 个相同大小的单元；从左到右、从上到下依次为：左上正面全身或完整主体、右上左侧面全身或完整主体、左下背面全身或完整主体、右下右侧面全身或完整主体',
      '正面 0°、左侧面 90°、背面 180°、右侧面 270°；全身视图使用正交视角，固定相机高度与主体比例，每个视角只展示一次完整主体，头顶与脚底或物件上下边界对齐，四周留出相同安全距离，不裁切、不重叠',
      '各视图保持人物身份、五官结构、发型、服装、配饰、材质和颜色一致，侧面与背面应合理补全而非镜像正面',
      '如为人物，采用一致的自然 A 字站姿，手臂与身体分离；如为物件，保持同一结构与摆放姿态',
      '使用纯色浅灰背景、柔和均匀的光线，不要强阴影、透视夸张、背景道具、文字、编号、框线或分隔线；没有单元间隙，单元边界精确等分，便于后续宫格裁切'
    ]
  },
  {
    id: 'character-five-profile',
    order: 'R07',
    label: '二特写＋三视图',
    summary: '左正侧双脸 · 右颈下穿搭＋背面',
    detail: '左上正脸、左下侧脸；右侧三个人物同尺度对齐，正侧展示颈下穿搭，背面保留头顶与发型。',
    image: 'multiview-character-five-profile.webp',
    views: ['正面特写', '侧脸特写', '正面颈下至鞋底', '左侧面颈下至鞋底', '完整背面'],
    instruction:
      '制作一张横向 16:9 角色五视图。左列上下叠放同倍率面部特写：左上为平视正脸，左下为标准侧脸，清晰呈现鼻唇轮廓。右侧从左到右为正面穿搭、左侧面穿搭和完整背面。先排好三个等高全身视图，分别对齐肩线、手腕、衣摆和脚底，再仅对前两幅隐去头颈、头发与头饰，领口上方留白，身体保持原比例；背面保留完整头部和发型，长发按实际长度垂落。各视图保持同一人物的身份、五官、发型、服装与配饰一致，统一浅色背景与柔光，画面干净，无文字或分隔线。',
    legacyBodyLines: [
      '采用 16:9 横幅，共五个视图。左列上下叠放同倍率的面部特写：左上为平视正脸，左下为标准侧脸，清楚呈现鼻唇轮廓。右侧并排放置三个身体视图',
      '右侧从左到右为正面、左侧面、背面。正面和左侧面从领口起画至鞋底，只展示颈下身形和穿着。背面保留后脑，从头顶到鞋底完整入画',
      '三个方向先按同一全身比例、同一机距站在同一地面，肩线、手腕、衣摆和鞋底分别对齐，腰线也在同一高度。正面和侧面采用隐形人台式穿搭展示：隐去头颈、头发及头饰，露出完整领口和肩线，保留服装以下原有的手脚与穿着。领口上方留出约一个头高的背景。裁切后保持原倍率，背面自然高出一个头，完整呈现后脑、实际发型及其垂落长度',
      '保持人物身份、五官、发型、服装、配饰与原有风格一致。三个身体视图均重心居中，肩膀放松、手臂自然下垂。只转动视角，保持同一站姿',
      '使用连续的浅色背景和均匀光线。各视图四周留白，相邻视图之间不重叠，画面中不添加文字、编号或分隔线'
    ]
  },
  {
    id: 'character-six',
    order: 'R08',
    label: '三特写＋三视图',
    summary: '上排正侧后头肩 · 下排三向身形',
    detail: '上排正脸、90° 侧脸、后脑特写，下排对应同尺度的正面穿搭、侧面穿搭和完整背面。',
    image: 'multiview-character-six.webp',
    views: ['正面特写', '侧脸特写', '后脑特写', '正面颈下至鞋底', '左侧面颈下至鞋底', '完整背面'],
    instruction:
      '制作一张横向 16:9 角色六视图。上排依次为正脸、朝左的 90° 标准侧脸、后脑特写，同倍率、同景别。下排为正面穿搭、左侧面穿搭和完整背面。先排好三个等高全身视图，分别对齐肩线、手腕、衣摆和脚底，再仅对前两幅隐去头颈、头发与头饰，领口上方留白，身体保持原比例；背面保留完整头部和发型，长发按实际长度垂落。各视图保持同一人物的身份、五官、发型、服装与配饰一致，统一浅色背景与柔光，画面干净，无文字或分隔线。',
    legacyBodyLines: [
      '采用 16:9 横向两排构图，共六个视图。上排从左到右为正脸、90° 标准左侧脸、后脑的头肩特写。侧脸朝画面左侧，露出鼻尖、唇线和下颌轮廓。三幅特写同倍率，分别对应下排三个朝向',
      '下排从左到右为正面、左侧面、背面。正面和左侧面从领口起画至鞋底，只展示颈下身形和穿着。背面保留后脑，从头顶到鞋底完整入画',
      '三个方向先按同一全身比例、同一机距站在同一地面，肩线、手腕、衣摆和鞋底分别对齐，腰线也在同一高度。正面和侧面采用隐形人台式穿搭展示：隐去头颈、头发及头饰，露出完整领口和肩线，保留服装以下原有的手脚与穿着。领口上方留出约一个头高的背景。裁切后保持原倍率，背面自然高出一个头，完整呈现后脑、实际发型及其垂落长度',
      '保持人物身份、五官、发型、服装、配饰与原有风格一致。三个身体视图均重心居中，肩膀放松、手臂自然下垂。只转动视角，保持同一站姿',
      '使用连续的浅色背景和均匀光线。各视图四周留白，相邻视图之间不重叠，画面中不添加文字、编号或分隔线'
    ]
  },
  {
    id: 'character-seven',
    order: 'R09',
    label: '4 特写＋三视图',
    summary: '左 2×2 四角度脸 · 右三向身形',
    detail: '左半幅 2×2 排列正脸、朝左 45°、朝右 45°、90° 纯侧脸；右侧并排正侧穿搭与完整背面。',
    image: 'multiview-character-seven.webp',
    views: ['正面特写', '朝左 45° 正侧脸特写', '朝右 45° 正侧脸特写', '90° 纯侧脸特写', '正面颈下至鞋底', '左侧面颈下至鞋底', '完整背面'],
    instruction:
      '制作一张横向 16:9 角色七视图。左半幅按 2×2 排列四张同倍率、同景别的面部特写：左上平视正脸，右上朝画面左方转 45° 正侧脸，左下朝画面右方转 45° 正侧脸，右下朝画面左方 90° 纯侧脸，清晰呈现鼻尖、嘴唇和下巴轮廓。右侧并排正面穿搭、左侧面穿搭和完整背面，前两幅隐去头颈、头发与头饰、从领口起画至脚底，背面保留完整头部与发型，三幅各自占满展示高度且脚底对齐。各视图保持同一人物的身份、五官、发型、服装与配饰一致，统一浅色背景与柔光，画面干净，无文字或分隔线。',
    legacyBodyLines: [
      '采用 16:9 横幅，共七个视图。左半幅的四张面部特写按 2×2 排列：左上为平视正脸，右上为朝画面左方转 45° 的正侧脸，左下为朝画面右方转 45° 的正侧脸，右下为朝画面左方的 90° 纯侧脸。四张同倍率、同景别；两个 45° 正侧脸都能看到远侧眼，90° 纯侧脸只露一只眼，清晰呈现鼻尖、嘴唇和下巴的侧面轮廓',
      '右侧从左到右为正面、左侧面、背面。正面和左侧面从领口起画至鞋底，只展示颈下身形和穿着。背面保留后脑，从头顶到鞋底完整入画',
      '右侧三个视图并排展示，颈下穿搭与完整背面分别充满各自的展示高度，鞋底对齐',
      '保持人物身份、五官、发型、服装、配饰与原有风格一致。三个身体视图均重心居中，肩膀放松、手臂自然下垂。只转动视角，保持同一站姿',
      '使用连续的浅色背景和均匀光线。各视图四周留白，相邻视图之间不重叠，画面中不添加文字、编号或分隔线'
    ]
  },
  {
    id: 'character-breakdown',
    order: 'R10',
    label: '角色详细设定板',
    summary: '面部特写 · 正侧背全身 · 材质配饰色样',
    detail: '通用角色设定图 · 面部特写与同尺度正、侧、背全身像，旁侧单列服装材质、配饰局部及主要色样。',
    image: 'multiview-character-breakdown.webp',
    views: ['正面特写', '正面', '左侧面', '背面', '服装材质', '配饰局部', '主要色样'],
    instruction:
      '制作一张横向 16:9 角色设定图（character design sheet）。以人物面部特写和同尺度的正面、侧面、背面全身像展示造型。在旁侧单列从本角色取出的服装材质、配饰局部及主要色样。各区域保持同一张脸、发型、体态和穿搭，完整呈现鞋履。',
    legacyBodyLines: [
      '采用横向角色详细设定板的自由排版，不是四宫格：一张较大的正面全身主图占左侧约三分之一，右侧与下方有序安排 8–12 张大小有层次的辅助小图；主图突出，细节丰富，按类别成组对齐，保持清楚间距，不重叠，不要求等宽分区',
      '辅助小图包括左侧面与背面全身像、一组平静/微笑/专注的面部表情特写，以及发型结构、服装领口与接缝、层叠或闭合结构、配饰和鞋履等局部放大；另设少量材质纹理与配色色样',
      '根据当前人物实际服饰选择最有辨识度的细节，不凭空添加不存在的珠宝、武器或道具；细节图必须是主图同一部位的准确放大，结构、纹样、材质和颜色一一对应，不在小图中更换服装',
      '正面 0°、左侧面 90°、背面 180°；全身视图使用正交视角，固定相机高度与主体比例，每个视角只展示一次完整主体，头顶与脚底或物件上下边界对齐，四周留出相同安全距离，不裁切、不重叠',
      '正面特写单独放大到头肩构图，平视镜头，表情自然；面部与全身视图必须是同一人物，不要把特写也画成全身像',
      '各视图保持人物身份、五官结构、发型、服装、配饰、材质和颜色一致，侧面与背面应合理补全而非镜像正面',
      '人物采用一致的自然站姿，双臂稍离身体，清楚展示服装与身体轮廓',
      '使用纯色浅灰背景、柔和均匀的光线，不要强阴影、透视夸张、背景道具、文字、编号、框线或分隔线；全身像与特写之间保留呼吸空间，画面平衡，不要拼贴相框'
    ]
  },
  {
    id: 'character-collector-bible',
    order: 'R11',
    label: '典藏全案设定集',
    summary: '2:3 竖版画册 · 立绘、三视图与工艺细节',
    detail: '左侧全身主立绘，右侧同尺度正侧背三视图、三种表情和眼部特写。下方展示发型、服饰配件、材质、动态姿势与色卡。',
    image: 'multiview-character-collector-bible-v2.webp',
    previewAspect: '2:3',
    recommendedAspect: '2:3',
    recommendedResolution: '2K',
    recommendedBackdrop: 'dark-ink',
    views: ['全身主立绘', '正侧背三视图', '三种表情', '眼部微距', '发型结构', '服饰与配件', '材质样本', '动态姿势', '色卡'],
    instruction:
      '制作一张竖版 2:3 角色典藏全案设定集（Collector Character Design Sheet）。上半部左栏占约三分之一，放一张从头顶到鞋底完整入画的氛围主立绘；右栏顶部按正面、90° 左侧面、背面排列等高、脚底对齐的全身三视图，下方横排同倍率的三种表情特写，再加一条眼部微距。中部用两行局部图展示发型结构、衣领、腰线及实际佩戴的配饰和鞋履，旁边排列角色服装与配件的材质样本。底部并排放置数张动态姿势小稿和提取自角色的五色色卡。采用对齐的画册分栏、纤细分隔线与简短栏目标题，主图强调光影和轮廓，参考小图以均匀光线保留细节。所有图块使用同一人物的五官、身形、发型、服装、配饰和配色，局部图均取自主图中的实际设计。',
    previousInstruction:
      '制作一张竖版 2:3 电影级游戏角色典藏全案设定集（AAA Collector Character Design Sheet），采用精致装帧分栏与极细 1px 灰金分割线，搭配清晰克制的中英文双语栏目标题。左侧上三分之二为大幅氛围感全身主立绘（左上配竖排书法角色名号与两行判词，左下配极简英文标语），左侧下方为「武器与道具 PROPS」（完整形态、局部特写与收纳态）。右侧分区自上而下依次排列：顶部为「三视图 TURNAROUND」（正面、侧面、背面等高全身像）、「表情与头部 FACE & EXPRESSIONS」（大正脸加平静/微笑/忧郁/愤怒四款表情）与「眼部细节 EYE DETAIL」微距特写；中层为「细节展示 DETAILS」（8 格腰饰、纹样、玉佩、肩颈纹身、袖口、金属构件、布料与花瓣微距）与「发型结构 HAIR」（正侧、背面及发饰发丝特写）；下层为「服装拆解 COSTUME BREAKDOWN」（隐形人台式独立拆解外袍、里裙、腰封、飘带、袖饰与鞋履）与「材质参考 MATERIALS」（6 格丝绸、薄纱、金属、玉石、皮革、刺绣 PBR 材质样块）；底部右侧为「模型参考 MODEL REFERENCE」（高模、低模、线框、头部拓扑与 UV 布局）；最底栏依次排布 4 张「动作参考 POSE REFERENCE」动态分镜、5 色「色彩设定 COLOR PALETTE」色卡与「世界观关键词 KEYWORDS」。全图每一分区的五官骨相、发型、纹样、材质与配色严格统一。',
    legacyBodyLines: []
  },
  {
    id: 'character-hero-poster',
    order: 'R12',
    label: '电影级氛围主立绘',
    summary: '2:3 全身单人立绘 · 柔主光与轮廓光',
    detail: '单人全身竖版立绘，从头顶到鞋底完整入画。以柔主光和轮廓光呈现五官、发丝、服饰纹理与随身配饰。',
    image: 'multiview-character-hero-poster-v2.webp',
    previewAspect: '2:3',
    recommendedAspect: '2:3',
    recommendedResolution: '2K',
    recommendedBackdrop: 'dark-ink',
    views: ['单人全身', '服饰与配饰', '主光与轮廓光'],
    instruction:
      '制作一张竖版 2:3 电影级角色全身主立绘（Cinematic Hero Key Art）。同一连续场景中只出现一位角色，采用带轻微转体和自然重心变化的站姿，头顶、发饰及双脚完整入画，四周留出适当空间，脚下有自然的接触阴影。柔和的方向性主光塑造五官并呈现衣料纹理，轮廓光勾勒发丝和服饰边缘，低对比背景渐变衬托角色剪影。以主体设定为准呈现发型、服装和已有随身配饰或道具。画面采用一张连续的全身构图，无文字、拼图分栏或水印。',
    previousInstruction:
      '制作一张竖版 2:3 电影级角色氛围全身主立绘海报（AAA Hero Character Key Visual）。人物以富有故事张力的优雅站姿占据画面主体，头顶发冠与鞋履完整入画且四周留出呼吸空间，手持专属标志器物。采用电影级柔主光与清晰发丝薄纱逆光轮廓光，背景融入极克制的低明度意境烟雾与落瓣层次，无多余路人、杂乱边框或无关水印，极致呈现五官骨相、皮肤质感与重工服饰工艺。',
    legacyBodyLines: []
  }
];

export const DEFAULT_CHARACTER_LAYOUT_ID = 'character-sheet';

export const characterLayouts = Object.freeze(
  rawSpecs.map(spec =>
    Object.freeze({
      id: spec.id,
      order: spec.order,
      label: spec.label,
      summary: spec.summary,
      detail: spec.detail,
      image: spec.image,
      previewAspect: spec.previewAspect || '16:9',
      recommendedAspect: spec.recommendedAspect || spec.previewAspect || '16:9',
      recommendedResolution: spec.recommendedResolution || '',
      recommendedBackdrop: spec.recommendedBackdrop || '',
      views: Object.freeze([...spec.views]),
      instruction: spec.instruction,
      referenceInstruction: `以参考图为依据，${spec.instruction}`
    })
  )
);

const legacyAliases = {
  three: 'character-three',
  four: 'character-sheet',
  sheet: 'character-breakdown'
};

export function findCharacterLayout(layoutId) {
  if (!layoutId) return null;
  const resolvedId = legacyAliases[layoutId] || layoutId;
  return characterLayouts.find(item => item.id === resolvedId) || null;
}

const legacyCanvasPrefixes = rawSpecs
  .filter(spec => Array.isArray(spec.legacyBodyLines) && spec.legacyBodyLines.length > 0)
  .flatMap(spec => [
    { id: spec.id, block: buildLegacyCanvasTemplate(spec, false) },
    { id: spec.id, block: buildLegacyCanvasTemplate(spec, true) }
  ]);

const knownTemplatePrefixes = [
  ...characterLayouts.flatMap(item => [
    { id: item.id, block: item.instruction },
    { id: item.id, block: item.referenceInstruction }
  ]),
  ...rawSpecs
    .filter(spec => spec.previousInstruction)
    .flatMap(spec => [
      { id: spec.id, block: spec.previousInstruction },
      { id: spec.id, block: `以参考图为依据，${spec.previousInstruction}` }
    ]),
  ...legacyCanvasPrefixes,
  ...legacyShortPresets.map(item => ({ id: item.aliasTo, block: item.instruction }))
].sort((a, b) => b.block.length - a.block.length);

function matchExactBlockPrefix(text, block) {
  if (text.startsWith(block)) {
    const next = text[block.length];
    if (!next || next === '\n' || next === '\r' || next === ' ' || next === '\t') return block.length;
  }
  if (text.includes('\r')) {
    const crlfBlock = block.replace(/\n/gu, '\r\n');
    if (text.startsWith(crlfBlock)) {
      const next = text[crlfBlock.length];
      if (!next || next === '\n' || next === '\r' || next === ' ' || next === '\t') return crlfBlock.length;
    }
  }
  return 0;
}

export function detectCharacterLayout(text) {
  const sample = String(text || '');
  if (!sample.trim()) return null;
  for (const candidate of knownTemplatePrefixes) {
    if (matchExactBlockPrefix(sample, candidate.block) > 0) {
      return findCharacterLayout(candidate.id);
    }
  }
  return null;
}

const heading =
  /^(?:[ \t]*(?:根据下方主体、服装及风格描述设计原创形象|以参考图为依据)，为同一个(?:人物|主体（人物或物件）)制作一张[^。\r\n]{1,28}参考图[。！!：:]|[ \t]*(?:以参考图为依据，)?(?:(?:请)?(?:制作|生成|创建|绘制)(?:一张)?[ \t]*)?(?:(?:横[向幅版]|竖[向幅版]|2[ \t]*[×xX*][ \t]*2[ \t]*(?:等分)?)[ \t]*)?(?:(?:16[ \t]*[:：∶][ \t]*9|2[ \t]*[:：∶][ \t]*3|1[ \t]*[:：∶][ \t]*1)[ \t]*)?(?:的[ \t]*)?(?:(?:高清|高精度|电影级|写实|真人|国漫|古风|现代|仙侠|半写实|3D|三维|卡通|国风)[ \t]*)*(?:角色(?:详细|典藏全案)?设定[图板表集]|角色(?:氛围)?全身主立绘(?:海报)?|(?:角色|人物)?(?:全身)?[三四五六七34567]视图(?:角色设定[图板表])?|多视图(?:角色设定[图板表]|参考图)?)(?:[ \t]*[（(](?:(?:AAA\s+)?(?:collector\s+)?character\s+design\s+sheet|character\s+turnaround(?:\s+sheet)?|cinematic\s+hero\s+key\s+art|AAA\s+hero\s+character\s+key\s+visual)[）)])?[ \t]*(?:[。！!：:]|(?=\r?\n|$))|[ \t]*[（(]?(?:16\s*[:：∶]\s*9\s*)?(?:character design sheet|character turnaround(?: sheet)?)[）)]?[ \t]*(?:[。.!！：:]|(?=\r?\n|$)))/iu;

const namedSubjectLayoutHeading =
  /^[ \t]*(?:请)?(?:绘制|生成|制作|创建)(?:一张)?[ \t]*([^。\r\n，,]{2,24})的(?:(?:横[向幅版]|16[ \t]*[:：∶][ \t]*9)[ \t]*)?(?:角色)?(?:[三四五六七34567]视图|多视图|详细设定[图板表]|设定[图板表])[。！!：:]/u;

const genericLayoutSubjectRe = /^(?:一张|一幅|横[向幅版]|16\s*[:：∶]\s*9|角色|人物|国漫|写实|真人|3D|三维|卡通|古风|现代|仙侠|半写实|标准|完整)+$/iu;

const layoutSentence =
  /^(?:[ \t]*\r?\n)?[ \t]*(?:人物外观、服装、配色与美术风格均以下方描述为准|沿用参考图的人物或主体设计|制作一张横向 16:9 角色[三四五六七]视图|画面从左到右(?:安排|依次|展示|排列)|从左到右等宽并排|画面平均分为两行两列|画面布局为|画面左[边侧列](?:留给|约|为|是)|左侧约三分之一为|左列上下叠放|左半幅按|上排依次为|下排为|先排好三个等高全身视图|头顶贴近画面上缘，自然腰线位于|右侧按正面、标准侧面、背面并排放置|右侧从左到右为|右侧并排(?:正面|三个)|人物自然站立(?:，全身像等高|、双臂稍离身体)|整张图只呈现这四个视图|各视图保持(?:人物身份|同一张脸|同一人物)|画面严格按 [12] 行 [23] 列平均分为|正面 0°、左侧面 90°|人物采用一致的自然(?:站姿| A 字站姿)|如为人物，采用一致的自然 A 字站姿|使用纯色浅灰背景|使用连续的浅色背景和均匀光线|采用 16:9 横[幅向]|(?:右侧|下排)从左到右为正面、左侧面、背面|正面和左侧面从领口起画至|背面保留后脑，从头顶到|三个方向先按同一全身比例|正面和侧面采用隐形人台式穿搭展示|领口上方留出约一个头高的背景|裁切后保持原倍率|右侧三个视图并排展示|保持人物身份、五官、发型、服装、配饰与原有风格一致|三个身体视图均重心居中|只转动视角，保持同一站姿|采用横向角色详细设定板的自由排版|辅助小图包括左侧面与背面全身像|根据当前人物实际服饰选择最有辨识度的细节|正面特写单独放大到头肩构图|以人物面部特写和同尺度|将同一角色的正脸半身大特写|画面包含正脸半身特写|只展示同一角色的正面|在旁侧单列|各区域保持同一张脸|人物是主视觉|全身像(?:头顶和脚底|从头顶到鞋底)|占画面约三分之一|三个视角中|小标题简短清楚|背景干净，无文字)[^。\r\n]*(?:。|(?=\r?\n|$))/u;

const embeddedLayoutSentenceStartRe =
  /^(?:画面(?:左[边侧列]|右[边侧列]|从左到右|布局|包含|严格按|分为)|整张图(?:只呈现|共)|左[边侧列](?:约|为|是|上下|半幅|留给)|右[边侧列](?:按|并排|从左到右|依次|为|是|三个|把)|上排(?:从左到右|为)|下排(?:从左到右|为)|(?:三|四|五|六|七|两|各|每)个(?:角度|视角|视图|方向)(?:共用|沿用|保持|先按)|各(?:视图|区域)(?:保持|四周|的脸)|(?:全身像|全身视图)(?:等高|头顶|从头顶|使用正交)|三个身体视图|占画面约三分之一|三个视角中)/u;

const embeddedLayoutKeywordRe =
  /(?:特写|近景|全身|正身|左侧身|背身|正面|侧面|背面|三视图|四视图|五视图|六视图|七视图|视图|视角|角度|地线|鞋底|等高|对齐|正交|并排|宫格|留白|裁切|沿用同一|共用相同|保持[^。]{0,16}一致)/u;

const characterIdentityGuardRe =
  /(?:主角是|身穿|上身穿|下身穿|她穿|他穿|里层穿|外披|脚穿|配(?:浅色|深色|运动|布|皮)?鞋|深棕长发|银发一半|鹅蛋脸|头身比)/u;

function stripEmbeddedLayoutSentences(text) {
  const paragraphs = String(text || '').split(/\r?\n/u);
  const cleanedParagraphs = [];
  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      cleanedParagraphs.push('');
      continue;
    }
    const sentences = trimmed.match(/[^。！？!?]+[。！？!?]?/gu) || [trimmed];
    const kept = sentences.filter(raw => {
      const s = raw.trim();
      if (!s) return false;
      if (
        embeddedLayoutSentenceStartRe.test(s) &&
        embeddedLayoutKeywordRe.test(s) &&
        !characterIdentityGuardRe.test(s)
      ) {
        return false;
      }
      return true;
    });
    const joined = kept.join('').trim();
    if (joined) cleanedParagraphs.push(joined);
  }
  return cleanedParagraphs.join('\n').replace(/\n{3,}/gu, '\n\n').trim();
}

export function hasCustomLayoutWording(text) {
  const sample = String(text || '').trim();
  if (!sample || detectCharacterLayout(sample)) return false;
  return (
    heading.test(sample) ||
    namedSubjectLayoutHeading.test(sample) ||
    /(?:三视图|四视图|五视图|六视图|七视图|多视图|角色设定[图板表]|character\s+(?:design|turnaround)\s+sheet|画面左[边侧]|从左到右安排)/iu.test(sample)
  );
}

export function characterPromptBody(text, legacyLayout = previousFourViews, options = {}) {
  const targetBackdropMode = options?.targetBackdropMode || 'light_studio';
  for (const oldLayout of new Set([legacyLayout, previousFourViews, studioLegacyFourViews])) {
    if (oldLayout && text.endsWith('\n' + oldLayout)) {
      text = text.slice(0, -oldLayout.length - 1).replace(/\r$/u, '');
      break;
    }
  }

  for (const candidate of knownTemplatePrefixes) {
    const len = matchExactBlockPrefix(text, candidate.block);
    if (len > 0) {
      const rest = text.slice(len).replace(/^(?:[ \t]*\r?\n){1,2}|^[ \t]+/u, '');
      return sanitizeSubjectBodyForLayout(stripEmbeddedLayoutSentences(rest), { targetBackdropMode });
    }
  }

  let body = text;
  let preservedSubject = '';
  const prefix = body.match(heading)?.[0];
  if (prefix) {
    body = body.slice(prefix.length);
  } else {
    const named = body.match(namedSubjectLayoutHeading);
    if (named) {
      const subj = String(named[1] || '').trim();
      if (subj && !genericLayoutSubjectRe.test(subj)) {
        preservedSubject = `${subj}。`;
      }
      body = body.slice(named[0].length);
    }
  }

  if (prefix || preservedSubject || namedSubjectLayoutHeading.test(text)) {
    while (!/^[ \t]*\r?\n[ \t]*\r?\n/u.test(body)) {
      const part = body.match(layoutSentence);
      if (!part) break;
      body = body.slice(part[0].length);
    }
    body = body.replace(/^(?:[ \t]*\r?\n){1,2}|^[ \t]+/u, '');
  }

  body = sanitizeSubjectBodyForLayout(stripEmbeddedLayoutSentences(body), { targetBackdropMode });
  if (preservedSubject) {
    body = body ? `${preservedSubject}${body}` : preservedSubject;
  }
  return body;
}

export function applyCharacterLayout(text, layoutId, legacyLayout) {
  const preset = findCharacterLayout(layoutId);
  if (!preset || !text.trim()) return text;
  const targetBackdropMode = FLEXIBLE_BACKDROP_CHARACTER_LAYOUT_IDS.has(preset.id) ? 'flexible' : 'light_studio';
  const body = characterPromptBody(text, legacyLayout, { targetBackdropMode });
  const assembled = body ? preset.instruction + '\n\n' + body : preset.instruction;
  const detectedEmotion = body ? detectCharacterEmotion(body) : null;
  if (detectedEmotion) {
    return applyCharacterEmotion(assembled, detectedEmotion.id, { layoutId: preset.id });
  }
  return assembled;
}
