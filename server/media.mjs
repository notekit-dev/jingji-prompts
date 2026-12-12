import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const MAX_IMAGE_BYTES = 16 * 1024 * 1024;
const SAFE_ID_RE = /^[a-zA-Z0-9_-]{4,64}$/;

export function detectImageFormat(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { ext: "png", mime: "image/png" };
  }
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: "jpg", mime: "image/jpeg" };
  }
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { ext: "webp", mime: "image/webp" };
  }
  return null;
}

export function detectImageDimensions(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 24) return { width: 0, height: 0 };
  const fmt = detectImageFormat(buf);
  if (!fmt) return { width: 0, height: 0 };
  try {
    if (fmt.ext === "png" && buf.length >= 24) {
      return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
    }
    if (fmt.ext === "jpg") {
      let off = 2;
      while (off + 9 < buf.length) {
        if (buf[off] !== 0xff) break;
        const marker = buf[off + 1];
        if (marker === 0xd8 || marker === 0xd9) {
          off += 2;
          continue;
        }
        const segLen = buf.readUInt16BE(off + 2);
        if (segLen < 2) break;
        if (
          marker === 0xc0 ||
          marker === 0xc1 ||
          marker === 0xc2 ||
          marker === 0xc3
        ) {
          return { width: buf.readUInt16BE(off + 7), height: buf.readUInt16BE(off + 5) };
        }
        off += 2 + segLen;
      }
    }
    if (fmt.ext === "webp" && buf.length >= 30) {
      const chunk = buf.subarray(12, 16).toString("ascii");
      if (chunk === "VP8X") {
        const w = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
        const h = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
        return { width: w, height: h };
      }
      if (chunk === "VP8 " && buf.length >= 30) {
        const w = buf.readUInt16LE(26) & 0x3fff;
        const h = buf.readUInt16LE(28) & 0x3fff;
        return { width: w, height: h };
      }
      if (chunk === "VP8L" && buf.length >= 25) {
        const bits = buf.readUInt32LE(21);
        const w = (bits & 0x3fff) + 1;
        const h = ((bits >> 14) & 0x3fff) + 1;
        return { width: w, height: h };
      }
    }
  } catch {
    // ignore malformed headers
  }
  return { width: 0, height: 0 };
}

export function extractMultipartFileBuffer(rawBuf, contentType = "") {
  const ct = String(contentType || "");
  const m = ct.match(/boundary=(?:"([^"]+)"|([^;\s]+))/i);
  if (!m) return null;
  const boundary = m[1] || m[2];
  if (!boundary) return null;
  const delim = Buffer.from(`--${boundary}`);
  const headerSep = Buffer.from("\r\n\r\n");

  let pos = rawBuf.indexOf(delim);
  while (pos !== -1) {
    let partStart = pos + delim.length;
    if (rawBuf.subarray(partStart, partStart + 2).toString("ascii") === "--") break;
    if (rawBuf[partStart] === 0x0d && rawBuf[partStart + 1] === 0x0a) partStart += 2;
    const nextPos = rawBuf.indexOf(delim, partStart);
    if (nextPos === -1) break;
    const sepPos = rawBuf.indexOf(headerSep, partStart);
    if (sepPos !== -1 && sepPos < nextPos) {
      const headersText = rawBuf.subarray(partStart, sepPos).toString("utf8");
      if (/filename=/i.test(headersText) || /name="file"/i.test(headersText)) {
        let end = nextPos;
        if (end >= 2 && rawBuf[end - 2] === 0x0d && rawBuf[end - 1] === 0x0a) {
          end -= 2;
        }
        return rawBuf.subarray(sepPos + 4, end);
      }
    }
    pos = nextPos;
  }
  return null;
}

export function saveImageBuffer(store, mediaDir, buf, source = "upload") {
  if (!Buffer.isBuffer(buf) || buf.length === 0) {
    const err = new Error("图片数据为空");
    err.status = 400;
    throw err;
  }
  if (buf.length > MAX_IMAGE_BYTES) {
    const err = new Error("单张图片大小不能超过 16 MiB");
    err.status = 413;
    throw err;
  }
  const fmt = detectImageFormat(buf);
  if (!fmt) {
    const err = new Error("仅支持静态 PNG、JPG 或 WebP 图片");
    err.status = 400;
    throw err;
  }
  const dims = detectImageDimensions(buf);
  const sha256 = crypto.createHash("sha256").update(buf).digest("hex");
  const existing = store.findMediaBySha(sha256);
  if (existing) {
    const filePath = path.join(mediaDir, existing.filename);
    if (fs.existsSync(filePath)) {
      return existing;
    }
  }
  const id = `img_${sha256.slice(0, 16)}`;
  const filename = `${id}.${fmt.ext}`;
  const fullPath = path.join(mediaDir, filename);
  fs.mkdirSync(mediaDir, { recursive: true });
  const tmpPath = `${fullPath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, buf);
  fs.renameSync(tmpPath, fullPath);

  return store.upsertMedia({
    id,
    filename,
    mime: fmt.mime,
    sizeBytes: buf.length,
    width: dims.width || 0,
    height: dims.height || 0,
    sha256,
    source,
  });
}

export async function downloadAndSaveImage(store, mediaDir, url, fetchImpl = fetch, { headers = {} } = {}) {
  const target = String(url || "").trim();
  if (!/^https?:\/\//i.test(target)) {
    throw new Error("无效的图片下载地址");
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  try {
    const res = await fetchImpl(target, { headers, signal: controller.signal });
    if (!res.ok) {
      throw new Error(`下载生成图片失败（HTTP ${res.status}）`);
    }
    const ab = await res.arrayBuffer();
    return saveImageBuffer(store, mediaDir, Buffer.from(ab), "generated");
  } finally {
    clearTimeout(timer);
  }
}

export function resolveMediaFile(store, mediaDir, id, { variant = "original" } = {}) {
  if (!SAFE_ID_RE.test(String(id || ""))) return null;
  const row = store.findMediaById(id);
  if (!row) return null;
  const root = path.resolve(mediaDir);

  if (variant === "thumb" && row.thumb_filename) {
    const thumbPath = path.resolve(mediaDir, row.thumb_filename);
    if (thumbPath.startsWith(root + path.sep) && fs.existsSync(thumbPath)) {
      const sizeBytes = Number(row.thumb_size_bytes || 0) || fs.statSync(thumbPath).size;
      return {
        row,
        fullPath: thumbPath,
        mime: row.thumb_mime || "image/webp",
        sizeBytes,
        isThumb: true,
      };
    }
  }

  const fullPath = path.resolve(mediaDir, row.filename);
  if (!fullPath.startsWith(root + path.sep)) return null;
  if (!fs.existsSync(fullPath)) return null;
  const sizeBytes = Number(row.size_bytes || 0) || fs.statSync(fullPath).size;
  return {
    row,
    fullPath,
    mime: row.mime || "image/webp",
    sizeBytes,
    isThumb: false,
  };
}

export function resolveImageRef(ref, store = null) {
  const s = String(ref || "").trim();
  if (!s) return null;
  if (s.startsWith("asset:")) {
    const name = s.slice(6).replace(/^\/+/, "");
    if (!/^[a-zA-Z0-9._-]+\.(webp|png|jpg|jpeg)$/i.test(name)) return null;
    const url = `/assets/${encodeURIComponent(name)}`;
    return { id: s, url, thumbUrl: url, thumb: url, original: url, width: 1408, height: 768, isBuiltin: true };
  }
  if (SAFE_ID_RE.test(s)) {
    const row = store ? store.findMediaById(s) : null;
    const url = `/api/media/${encodeURIComponent(s)}`;
    const hasThumb = Boolean(row?.thumb_filename);
    const thumbUrl = hasThumb ? `${url}?variant=thumb` : url;
    return {
      id: s,
      url,
      thumbUrl,
      thumb: thumbUrl,
      original: url,
      width: Number(row?.width || 0),
      height: Number(row?.height || 0),
      isBuiltin: false,
    };
  }
  return null;
}
