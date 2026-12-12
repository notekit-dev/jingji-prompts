// Each observation refers to one inspected gallery image, not every image in its album.
export const guides = [
  { key: '7638890840756314725/1', title: '冰蓝仙门 · 半写实国漫', label: '半写实国漫', theme: '古风仙侠',
    evidence: ['3D国漫人物提示词', '衣摆半透明渐变冰蓝', '细腻发光的刺绣纹理'],
    notes: ['上眼睑细长，虹膜上深下浅；面颊靠连续明暗转面，颧下只压一层浅灰。','月白与浅冰蓝占大面，银色只在窄边提亮。','鼻翼和下颌下方的阴影柔和，发束的亮带沿束面弯曲。','纱层相叠处冰青更深，能透出内衬；白绸形成宽而柔的珍珠色亮面，银边只在迎光弯角出现窄亮线。'] },
  { key: '7704265591528087162/1', title: '奶油针织 · 半写实国漫', label: '半写实国漫', theme: '现代都市',
    evidence: ['真实PBR针织材质','左上方柔和主光与右侧弱补光','服装纤维细节清晰'],
    notes: ['角色以平滑的三维体积塑形，发束外侧有零星散发。','奶油黄与柔粉只小面积提色，灰紫背景压低饱和度。','面颊阴影宽而淡，深色发束的亮带沿发丝方向展开。','针织物在亮部仍看得见线圈，珍珠的亮点小而集中。'] },
  { key: '7637031997140248549/1', title: '象牙白布料 · 写实定妆', label: '真人写实', theme: '现代都市',
    evidence: ['专业人像摄影风格','浅灰色纯净背景'],
    notes: ['接近棚拍定妆，眉毛和碎发保留单根边缘。','暖白与灰色构成大面，肤色与背景有轻微冷暖分离。','鼻侧、下巴和落地处有渐软的灰影。','衣料表面消光，明暗跟着纵向垂褶走，小件珠饰单独反光。'] }
].map(item => ({...item, binding: '文案为作品级或同款描述；看图笔记只对应图 1', provenance: '项目归档'}));

const dimensions = [
  ['画法', /半写实|写实摄影|人像摄影|棚拍|水彩|水墨晕染|赛璐璐|厚涂|描边|平涂|三维渲染|3D渲染|PBR/iu],
  ['色调', /整体配色|主色调|冷暖|低饱和|高饱和|色彩倾向|色调/u],
  ['光影', /主光|补光|侧逆光|漫射|暗部|阴影|轮廓光|影棚布光/u],
  ['材质', /透出|透光|哑光|消光|反光|织纹|纤维|高光|半透明|粗糙度|笔触|肌理|针织材质/u]
];
export function profileFromEntry(entry) {
  const evidence = [], unknowns = [];
  // Take short affirmative clauses. Preserve their original words for the operator to review.
  const clauses = String(entry.body || '').split(/[。；;！？!?\n]/u)
    .filter(sentence => !/禁止|不要|避免|负面|反向|忽略|替换为|不(?:要|得|应|使用|采用|出现|呈现)|negative/iu.test(sentence))
    .flatMap(sentence => sentence.split(/[，,]/u)).map(t => t.trim())
    .filter(t => t && t.length <= 90 && !/岁|少年|少女|男童|女童|成年|头身|身高\s*\d|超模比例|大头娃娃|Q版|身穿|佩戴|发型|神态骨相|面部骨相|角色设定图|四视图|三视图|武器|执行指令/u.test(t));
  for (const [group, matches] of dimensions) {
    const picks = [...new Set(clauses.filter(t => matches.test(t)))].slice(0,2);
    if (!picks.length) unknowns.push(group);
    for (const prompt of picks) if (!evidence.some(e => e.prompt === prompt)) evidence.push({group,prompt});
  }
  return {key:entry.id + '@' + entry.revision, title:entry.title, binding:'库内条目修订版，文案未逐图绑定', provenance:'库内正文', evidence, notes:[], unknowns};
}
export function styleLines(profile) {
  return [...new Set([...(profile.evidence || []).map(e => typeof e === 'string' ? e : e.prompt), ...(profile.notes || [])].filter(Boolean))];
}

// Filter out donor-specific garment colors/items when an outfit explicitly specifies a contrasting palette,
// while preserving lighting, shading, and edge-highlight rules.
export function compatibleStyleNotes(notes = [], clothingText = '') {
  const cloth = String(clothingText || '');
  const hasWarmOrDarkPrimary = /绛红|酒红|墨黑|玄青|松霜灰绿|钛灰|炭黑|深炭|藏青|卡其|橄榄绿/u.test(cloth);
  const isKnitOrPearl = /针织|毛衣|珍珠/u.test(cloth);
  return notes.map(line => {
    if (hasWarmOrDarkPrimary && /月白与浅冰蓝占大面，银色只在窄边提亮/u.test(line)) {
      return '大面积主布保持消光克制，银色与金属只在窄边提亮。';
    }
    if (hasWarmOrDarkPrimary && /纱层相叠处冰青更深/u.test(line)) {
      return '纱层相叠处色阶更深，能透出内衬；绸面形成宽而柔的亮面，金属边只在迎光弯角出现窄亮线。';
    }
    if (hasWarmOrDarkPrimary && /奶油黄与柔粉只小面积提色/u.test(line)) {
      return '点缀色只小面积提色，浅灰影棚背景压低杂色干扰。';
    }
    if (!isKnitOrPearl && cloth && /针织物在亮部仍看得见线圈，珍珠的亮点小而集中/u.test(line)) {
      return '主面料在亮部仍看得见清晰织纹，小件硬质饰品的亮点小而集中。';
    }
    return line;
  });
}

export const slotSpecs = Object.freeze([
  Object.freeze({ key: 'hair', label: '发型', weight: 3, prefixRe: /^(?:发型|头发|发色|乌黑长发|银白长发|黑色短发|墨黑)/u }),
  Object.freeze({ key: 'clothing', label: '服装', weight: 4, prefixRe: /^(?:服装|服饰|穿搭|身穿|上身穿|下身穿|内穿|外披)/u }),
  Object.freeze({ key: 'accessories', label: '配饰', weight: 2, prefixRe: /^(?:配饰|头饰|发饰|首饰|饰品|佩戴|腰间佩|腰封右侧|左腰侧|右侧腰|头戴|随身佩)/u }),
  Object.freeze({ key: 'makeup', label: '妆容', weight: 1, prefixRe: /^(?:妆容|妆面|底妆|眼妆|唇妆|眉妆)/u }),
  Object.freeze({ key: 'demeanor', label: '神态骨相', weight: 2, prefixRe: /^(?:神态(?:骨相|气质)?|骨相(?:神态|气质)?|气质(?:神态)?|面部骨相|五官骨相|神情)/u }),
  Object.freeze({ key: 'surface', label: '面料肌理', weight: 2, prefixRe: /^(?:面料(?:肌理|质感|层次)?|材质(?:肌理|层次|质感)?|衣料(?:肌理|质感)|织物肌理|反光层次)/u }),
  Object.freeze({ key: 'build', label: '体态比例', weight: 2, prefixRe: /^(?:体态(?:比例)?|身材(?:比例)?|头身比?|人物身材|人物身形)/u }),
  Object.freeze({ key: 'prop', label: '随身器物', weight: 2, prefixRe: /^(?:随身器物|武器道具|武器与道具|武器|器物|道具|手持)/u })
]);
const slotWeights = Object.fromEntries(slotSpecs.map(s => [s.key, s.weight]));

export function assetSlots(text) {
  const found=[];
  for (const sentence of text.split(/[。；;！？!?\n]+/u)) {
    if (/负面|禁止|不要|避免|反向/u.test(sentence)) continue;
    for (const clause of sentence.split(/[，,]/u).map(s=>s.trim())) {
      const group=slotSpecs.find(s=>s.prefixRe.test(clause))?.key;
      if(group && clause.length>3 && !found.some(p=>p.prompt===clause)) found.push({group,prompt:clause});
    }
  }
  return found;
}

// A small set of original variations adapted from the ice-blue reference for the demo.
export const apprenticeParts = {
  hair:['黑发以窄带在后脑半束，额前留两缕短碎发。','乌发束成低马尾，鬓角几缕短发自然垂下。'],
  clothing:['月白交领短衫前后下缘停在胯部，窄袖冰蓝内衫，袖外局部覆短纱；腰带以下可见两条灰蓝直筒裤腿。','浅冰蓝斜襟练功袍下缘到膝，腰侧开衩，露出束脚裤。月白袖缘只绣一列细银纹。'],
  accessories:['腰侧系一枚小青玉扣，用素绳收紧。','领口一枚窄银扣，腰间垂一根编绳。'],
  makeup:['眉毛保留自然毛流，面颊留一点淡淡血色。','肤色清透，鼻梁和下颌之间的明暗转折柔和。'],
  demeanor:[
    '清隽干净的少年鹅蛋脸骨相，眉目明朗舒展，双眸清澈专注平视前方，薄唇自然微抿，透出初入山门的澄澈朝气与克制礼数。',
    '清瘦利落的少年颌线与平直修眉，眼神清亮有神、端正平视，神情沉静认真不呆板，具灵秀剑门弟子气韵。'
  ],
  surface:[
    '主衣料保持消光柔顺的细密织纹，外覆短纱轻透自然，仅在袖缘窄细银纹与小玉扣处保留克制微亮光，无塑料珠光感。',
    '布面干爽挺括、垂褶明暗柔和连续，暗部保留清晰布纹层次，金属与玉石小件呈点状内敛光泽。'
  ],
  build:[
    '清瘦轻捷的见习少年体态，呈自然真实的七点五头身青少年比例，肩膀清瘦平正尚未夸张长开，保留完整躯干与腰胯长度，双腿利落自然不过度拉长；双臂自然下垂，双手五指完整分明。',
    '匀称挺拔的少年身形，约七至七点五头身自然比例，头肩协调无大头感亦不拔高成九头身成年男模，动作舒展干净；双手五指自然微曲完整。'
  ],
  prop:[
    '手持乌木古铜柄折梅油纸伞，伞柄嵌精工红梅雕花与雕玉流苏，伞面晕染水墨山水与红梅，兼作武器形态与收纳态。',
    '随身佩一柄月白银鞘细长剑，剑格镂空云纹配一枚青白玉剑穗，比例修长精致。'
  ]
};

export function drawOutfits(slots, count = 4, rng = Math.random) {
  const target = Math.max(1, Math.min(100, Number(count) || 4));
  const first = slots.map(s=>s.value);
  const candidates = new Map();
  const sampleAttempts = Math.max(120, target * 28);
  // Sample the unlocked pools, then give silhouettes, hairstyles, demeanor/surface, and proportions priority.
  for (let i=0; i<sampleAttempts; i++) {
    const values=slots.map(s=>s.locked || !s.pool.length ? s.value : s.pool[Math.floor(rng()*s.pool.length)]);
    candidates.set(JSON.stringify(values),values);
  }
  const picked=[first];
  candidates.delete(JSON.stringify(first));
  while (picked.length<target && candidates.size) {
    let best, bestDistance=-1;
    for (const values of candidates.values()) {
      const distance=Math.min(...picked.map(other=>values.reduce((total,value,i)=>
        total+(value!==other[i] ? (slotWeights[slots[i].group] || 1) : 0),0)));
      if (distance>bestDistance) {best=values;bestDistance=distance;}
    }
    candidates.delete(JSON.stringify(best)); picked.push(best);
  }
  return picked;
}
