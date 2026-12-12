import zlib from "node:zlib";

const CRC32_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    tbl[i] = c >>> 0;
  }
  return tbl;
})();

export function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC32_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function dosTimeDate(date = new Date()) {
  const year = Math.max(1980, Math.min(2107, date.getFullYear()));
  const dosTime =
    ((date.getHours() & 0x1f) << 11) |
    ((date.getMinutes() & 0x3f) << 5) |
    ((date.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((year - 1980) & 0x7f) << 9) |
    (((date.getMonth() + 1) & 0x0f) << 5) |
    (date.getDate() & 0x1f);
  return { dosTime, dosDate };
}

export function sanitizeZipSegment(raw, fallback = "item") {
  const cleaned = String(raw || "")
    .replace(/[\\/:*?"<>|\x00-\x1f]+/g, "_")
    .replace(/\.{2,}/g, "_")
    .replace(/^[\s._-]+|[\s._-]+$/g, "")
    .slice(0, 56);
  return cleaned || fallback;
}

/**
 * Zero-dependency pure-Node UTF-8 ZIP builder.
 * @param {Array<{ name: string, data: Buffer|string, compress?: boolean }>} entries
 * @returns {Buffer}
 */
export function buildZipBuffer(entries = []) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  const { dosTime, dosDate } = dosTimeDate(new Date());

  for (const entry of entries) {
    const rawName = String(entry?.name || "").replace(/^\/+/, "");
    if (!rawName) continue;
    const nameBuf = Buffer.from(rawName, "utf8");
    const rawBuf = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(String(entry.data ?? ""), "utf8");
    const useDeflate = entry.compress !== false && rawBuf.length > 64;
    const payload = useDeflate ? zlib.deflateRawSync(rawBuf, { level: 6 }) : rawBuf;
    const method = useDeflate ? 8 : 0;
    const checksum = crc32(rawBuf);
    const flags = 0x0800; // UTF-8 filename flag

    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(flags, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(dosTime, 10);
    local.writeUInt16LE(dosDate, 12);
    local.writeUInt32LE(checksum, 14);
    local.writeUInt32LE(payload.length, 18);
    local.writeUInt32LE(rawBuf.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    nameBuf.copy(local, 30);

    localParts.push(local, payload);

    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(flags, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt16LE(dosTime, 12);
    central.writeUInt16LE(dosDate, 14);
    central.writeUInt32LE(checksum, 16);
    central.writeUInt32LE(payload.length, 20);
    central.writeUInt32LE(rawBuf.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);

    centralParts.push(central);
    offset += local.length + payload.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(centralParts.length, 8);
  eocd.writeUInt16LE(centralParts.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuf, eocd]);
}

function escapeHtml(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function buildExportPromptTxt({ bundleTitle = "导出提示词清单", items = [] } = {}) {
  const lines = [
    "================================================================",
    `  ${bundleTitle}`,
    `  共 ${items.length} 条记录`,
    "================================================================",
    "",
  ];
  for (const item of items) {
    lines.push(`【No.${item.no}｜${item.title}】`);
    if (item.tags?.length) lines.push(`标签：${item.tags.join(" ｜ ")}`);
    if (item.imageRelPaths?.length) lines.push(`图片：${item.imageRelPaths.join("、")}`);
    lines.push("----------------------------------------------------------------");
    lines.push(item.prompt || "（无提示词文本）");
    lines.push("", "");
  }
  return lines.join("\n");
}

export function buildExportLookbookHtml({ bundleTitle = "图文对照预览", items = [] } = {}) {
  const safeJson = JSON.stringify(
    items.map((it) => ({
      no: it.no,
      title: it.title,
      tags: it.tags || [],
      images: it.imageRelPaths || [],
      prompt: it.prompt || "",
    }))
  ).replace(/</g, "\\u003c");

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escapeHtml(bundleTitle)}</title>
<style>
  :root { --bg:#f5f6f9; --card:#fff; --ink:#171923; --muted:#61687a; --line:#e4e7ef; --accent:#181b26; }
  * { box-sizing:border-box; }
  body { margin:0; font-family:"Microsoft YaHei","PingFang SC",system-ui,sans-serif; background:var(--bg); color:var(--ink); }
  .wrap { max-width:1280px; margin:0 auto; padding:24px 20px 60px; }
  .head { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px; margin-bottom:20px; }
  .head h1 { margin:0; font-size:22px; }
  .head .sub { margin:4px 0 0; font-size:13px; color:var(--muted); }
  .search { border:1px solid var(--line); background:#fff; border-radius:999px; padding:8px 15px; font-size:13px; width:260px; outline:none; }
  .grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:18px; }
  @media(max-width:860px){ .grid{ grid-template-columns:1fr; } }
  .card { background:var(--card); border:1px solid var(--line); border-radius:14px; overflow:hidden; display:flex; flex-direction:column; }
  .img-box { position:relative; aspect-ratio:16/9; background:#eaedf3; cursor:zoom-in; overflow:hidden; }
  .img-box img { width:100%; height:100%; object-fit:contain; display:block; background:#eaedf3; }
  .img-box.empty { display:flex; align-items:center; justify-content:center; color:var(--muted); font-size:13px; cursor:default; }
  .no-pill { position:absolute; top:10px; left:10px; background:rgba(24,27,38,.82); color:#fff; font-size:12px; font-weight:700; padding:3px 9px; border-radius:999px; }
  .body { padding:14px 16px 16px; display:flex; flex-direction:column; gap:10px; }
  .title-row { display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; }
  .title { margin:0; font-size:15.5px; font-weight:700; }
  .tags { display:flex; flex-wrap:wrap; gap:6px; }
  .tag { background:#f1f3f8; color:var(--muted); font-size:11.5px; padding:2px 8px; border-radius:999px; }
  .prompt { margin:0; font-size:12.5px; line-height:1.6; color:#333a4a; background:#f8f9fc; border:1px solid var(--line); border-radius:9px; padding:10px 12px; max-height:120px; overflow:auto; white-space:pre-wrap; }
  .foot { display:flex; align-items:center; justify-content:space-between; gap:8px; }
  .file-hint { font-size:11.5px; color:var(--muted); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; max-width:65%; }
  .btn { border:0; background:var(--accent); color:#fff; font-size:12.5px; font-weight:600; padding:7px 13px; border-radius:8px; cursor:pointer; }
  .btn.ok { background:#16794c; }
  .lb { position:fixed; inset:0; background:rgba(12,15,24,.9); display:none; align-items:center; justify-content:center; z-index:99; padding:20px; cursor:zoom-out; }
  .lb.open { display:flex; }
  .lb img { max-width:96vw; max-height:92vh; border-radius:8px; }
</style>
</head>
<body>
<div class="wrap">
  <div class="head">
    <div>
      <h1>${escapeHtml(bundleTitle)}</h1>
      <p class="sub">共 ${items.length} 条记录 · 点击图片放大查看，点击按钮一键复制完整提示词</p>
    </div>
    <input id="q" class="search" type="search" placeholder="搜索标题 / 标签 / 提示词..." />
  </div>
  <div class="grid" id="grid"></div>
</div>
<div class="lb" id="lb"><img id="lb-img" alt="" /></div>
<script>
const ITEMS = ${safeJson};
const grid = document.getElementById("grid");
const q = document.getElementById("q");
const lb = document.getElementById("lb");
const lbImg = document.getElementById("lb-img");
lb.onclick = () => lb.classList.remove("open");
function esc(s){ return String(s||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }
function render() {
  const kw = q.value.trim().toLowerCase();
  const list = ITEMS.filter(x => !kw || (x.title + " " + x.tags.join(" ") + " " + x.prompt).toLowerCase().includes(kw));
  grid.innerHTML = list.map(x => {
    const img = x.images[0] || "";
    return \`<article class="card">
      \${img ? \`<div class="img-box" data-src="\${esc(img)}"><img src="\${esc(img)}" alt="\${esc(x.title)}" loading="lazy" /><span class="no-pill">No.\${esc(x.no)}</span></div>\` : \`<div class="img-box empty">无图片<span class="no-pill">No.\${esc(x.no)}</span></div>\`}
      <div class="body">
        <div class="title-row">
          <h2 class="title">\${esc(x.title)}</h2>
          <div class="tags">\${x.tags.map(t => \`<span class="tag">\${esc(t)}</span>\`).join("")}</div>
        </div>
        <pre class="prompt">\${esc(x.prompt)}</pre>
        <div class="foot">
          <span class="file-hint">\${esc(x.images.join(" / ") || "纯文本")}</span>
          <button class="btn copy-btn" data-no="\${esc(x.no)}">复制提示词</button>
        </div>
      </div>
    </article>\`;
  }).join("");
  grid.querySelectorAll(".img-box[data-src]").forEach(el => el.onclick = () => { lbImg.src = el.dataset.src; lb.classList.add("open"); });
  grid.querySelectorAll(".copy-btn").forEach(btn => btn.onclick = async () => {
    const hit = ITEMS.find(i => i.no === btn.dataset.no);
    if (!hit) return;
    try { await navigator.clipboard.writeText(hit.prompt); } catch {
      const ta = document.createElement("textarea"); ta.value = hit.prompt; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove();
    }
    btn.textContent = "已复制 ✓"; btn.classList.add("ok");
    setTimeout(() => { btn.textContent = "复制提示词"; btn.classList.remove("ok"); }, 1400);
  });
}
q.oninput = render;
render();
</script>
</body>
</html>`;
}
