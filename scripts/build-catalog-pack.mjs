import { execFile, execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { detectImageDimensions } from "../server/media.mjs";

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

function getArg(flag, fallback = "") {
  const exact = process.argv.find((a) => a.startsWith(`${flag}=`));
  if (exact) return exact.slice(flag.length + 1);
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && idx + 1 < process.argv.length) return process.argv[idx + 1];
  return fallback;
}

const srcDataArg = getArg("--source-data", "");
const SRC_DATA_DIR = srcDataArg ? path.resolve(ROOT, srcDataArg) : path.join(ROOT, "data");
const OUT_ROOT = path.resolve(ROOT, getArg("--out-dir", path.join("dist", "desktop-release")));
const packName = "镜集官方设定库数据包";
const skipZip = process.argv.includes("--no-zip");

const FORBIDDEN_PATTERNS = [
  /-----BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY-----/,
  /\bsk-[A-Za-z0-9]{25,}\b/,
];

function buildInstallReadme(stats) {
  return [
    "镜集素材包",
    "",
    `角色 ${stats.categories.character || 0} 条，怪物 ${stats.categories.monster || 0} 条，场景 ${stats.categories.scene || 0} 条，道具 ${stats.categories.prop || 0} 条。`,
    `内含 ${stats.entries} 条设定、${stats.recipes} 套配方、${stats.parts} 条配件和 ${stats.mediaCount} 组原图与缩略图。`,
    "",
    "已安装 Windows 桌面版",
    "1. 关闭镜集，将本包完整解压。",
    "2. 将解压出来的素材包文件夹与「镜集桌面版」文件夹放在同一级。",
    "3. 双击「合并导入到镜集桌面版.bat」，完成后打开镜集。重复导入会跳过已有条目。",
    "如果桌面程序放在其他位置，可将含 jingji-core.exe 的文件夹拖到上述 BAT 文件上。",
    "",
    "源码本地版",
    "关闭工作台，在开源项目根目录运行 npm run import:catalog -- \"解压出来的素材包文件夹路径\"。",
    "",
    "如果已经取得预装完整版，首次使用时解压到新目录，双击镜集.exe 即可浏览预装素材。GitHub 公开桌面版附带示例设定。",
    "素材使用条件见同目录「素材包使用条款.txt」。",
  ].join("\r\n");
}

function buildMergeBat() {
  return [
    "@echo off",
    "chcp 65001 >nul",
    "setlocal DisableDelayedExpansion",
    'set "APP_DIR=%~1"',
    'if defined APP_DIR goto check',
    'for %%D in ("%~dp0." "%~dp0.." "%~dp0..\\镜集桌面版" "%~dp0..\\镜集桌面版-win-x64\\镜集桌面版" "%~dp0..\\镜集完整版-win-x64\\镜集桌面版") do if exist "%%~fD\\jingji-core.exe" if not defined APP_DIR set "APP_DIR=%%~fD"',
    ':check',
    'if not defined APP_DIR goto missing',
    'if not exist "%APP_DIR%\\jingji-core.exe" goto missing',
    '"%APP_DIR%\\jingji-core.exe" --import-pack "%~dp0data"',
    'if errorlevel 1 goto failed',
    'echo 导入完成，现在可以打开镜集。',
    'pause',
    'exit /b 0',
    ':missing',
    'echo 请把包含 jingji-core.exe 的文件夹拖放到本 BAT 文件上，再运行导入。',
    'pause',
    'exit /b 1',
    ':failed',
    'echo 导入失败，请查看上方提示。',
    'pause',
    'exit /b 1',
    '',
  ].join("\r\n");
}

async function main() {
  const srcDbPath = path.join(SRC_DATA_DIR, "jingji.sqlite");
  const srcMediaDir = path.join(SRC_DATA_DIR, "media");
  if (!fs.existsSync(srcDbPath)) {
    throw new Error(`Source SQLite not found: ${srcDbPath}`);
  }

  fs.mkdirSync(OUT_ROOT, { recursive: true });
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), "jingji-catalog-"));
  try {
    await buildPack(stage, srcDbPath, srcMediaDir);
  } finally {
    fs.rmSync(stage, { recursive: true, force: true });
  }
}

async function buildPack(stage, srcDbPath, srcMediaDir) {
  const PACK_DIR = path.join(stage, packName);
  const dstDataDir = path.join(PACK_DIR, "data");
  const dstMediaDir = path.join(dstDataDir, "media");
  const dstThumbDir = path.join(dstMediaDir, "thumbs");
  fs.mkdirSync(dstThumbDir, { recursive: true });

  const dstDbPath = path.join(dstDataDir, "jingji.sqlite");
  const srcConn = new DatabaseSync(srcDbPath, { readOnly: true });
  try {
    srcConn.exec(`VACUUM INTO '${dstDbPath.replace(/'/g, "''")}';`);
  } finally {
    srcConn.close();
  }

  const db = new DatabaseSync(dstDbPath);
  const issues = [];
  let totalMediaBytes = 0;
  let stats = null;

  try {
    db.exec("PRAGMA journal_mode = DELETE;");
    const tables = new Set(["entries", "media_files", "custom_recipes", "custom_parts", "ai_tasks", "entry_likes", "entry_favorites", "app_settings"]);
    for (const { name } of db.prepare("SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT GLOB 'sqlite_*'").all()) {
      if (!tables.has(name)) db.exec(`DROP TABLE "${name.replaceAll('"', '""')}"`);
    }
    db.exec(`
      DELETE FROM ai_tasks;
      DELETE FROM entry_likes;
      DELETE FROM entry_favorites;
      UPDATE entries SET likes_count = 0;
      DELETE FROM entries WHERE published = 0 OR moderation_status <> 'approved'
        OR category NOT IN ('character', 'monster', 'scene', 'prop');
      DELETE FROM custom_recipes WHERE status <> 'published';
      DELETE FROM app_settings;
      UPDATE entries SET meta_json = json_remove(meta_json, '$.sourceJobId') WHERE json_valid(meta_json);
      UPDATE custom_parts SET source_ref = '' WHERE source_type = 'generated_task';
    `);
    db.prepare("INSERT INTO app_settings(key, value_json, updated_at) VALUES ('seed_v1_done', 'true', ?)").run(Date.now());

    // Exclude reviewed entries from the distribution copy before collecting its media.
    const exclusionsFile = path.join(SRC_DATA_DIR, "catalog-pack-exclusions.json");
    if (fs.existsSync(exclusionsFile)) {
      const ids = JSON.parse(fs.readFileSync(exclusionsFile, "utf8").replace(/^\uFEFF/, ""));
      if (!Array.isArray(ids) || !ids.every(id => typeof id === "string" && id.trim().length > 0)) {
        throw new Error("catalog-pack-exclusions.json 应为设定条目 ID 的 JSON 数组。");
      }
      const remove = db.prepare("DELETE FROM entries WHERE id = ?");
      const detach = db.prepare("UPDATE custom_parts SET source_ref = '' WHERE source_type = 'catalog_entry' AND source_ref = ?");
      for (const id of ids) {
        remove.run(id);
        detach.run(id);
      }
    }

    // Collect referenced media IDs & scan hygiene
    const refIds = new Set();
    const entryRows = db.prepare("SELECT id, title, summary, prompt, notes, images_json, meta_json FROM entries").all();
    for (const r of entryRows) {
      const blob = `${r.title}\n${r.summary}\n${r.prompt}\n${r.notes}\n${r.meta_json}`;
      for (const re of FORBIDDEN_PATTERNS) {
        if (re.test(blob)) issues.push(`entry(${r.id}) matched forbidden pattern ${re}`);
      }
      try {
        for (const id of JSON.parse(r.images_json || "[]")) {
          if (id && String(id).startsWith("img_")) refIds.add(String(id));
        }
      } catch {}
    }
    const recRows = db
      .prepare("SELECT id, label_zh, preview_image_id, preview_image_ids_json FROM custom_recipes WHERE status = 'published'")
      .all();
    for (const r of recRows) {
      if (r.preview_image_id && String(r.preview_image_id).startsWith("img_")) refIds.add(String(r.preview_image_id));
      try {
        for (const id of JSON.parse(r.preview_image_ids_json || "[]")) {
          if (id && String(id).startsWith("img_")) refIds.add(String(id));
        }
      } catch {}
    }

    const mediaIds = new Set(db.prepare("SELECT id FROM media_files").all().map(row => row.id));
    for (const id of refIds) {
      if (!mediaIds.has(id)) throw new Error(`设定或配方引用的图片缺少数据库记录：${id}`);
    }
    if (issues.length > 0) {
      throw new Error(`Hygiene audit failed:\n${issues.slice(0, 10).join("\n")}`);
    }

    // Filter media & convert any non-WebP / missing-thumb files to dual-variant WebP
    const delMediaStmt = db.prepare("DELETE FROM media_files WHERE id = ?");
    const toConvert = [];
    let copiedDirect = 0;
    for (const m of db.prepare("SELECT * FROM media_files").all()) {
      if (!refIds.has(m.id)) {
        delMediaStmt.run(m.id);
        continue;
      }
      const sOrig = path.join(srcMediaDir, m.filename);
      if (!fs.existsSync(sOrig)) {
        throw new Error(`Missing source media file: ${sOrig}`);
      }
      const sThumb = m.thumb_filename ? path.join(srcMediaDir, m.thumb_filename) : "";
      if (m.mime === "image/webp" && m.thumb_filename && fs.existsSync(sThumb)) {
        const dOrig = path.join(dstMediaDir, m.filename);
        const dThumb = path.join(dstMediaDir, m.thumb_filename);
        fs.mkdirSync(path.dirname(dThumb), { recursive: true });
        fs.copyFileSync(sOrig, dOrig);
        fs.copyFileSync(sThumb, dThumb);
        totalMediaBytes += fs.statSync(dOrig).size + fs.statSync(dThumb).size;
        copiedDirect++;
      } else {
        toConvert.push(m);
      }
    }

    console.log(`Catalog data pack media: ${copiedDirect} direct WebP+thumb, ${toConvert.length} to convert...`);
    const updateMediaStmt = db.prepare(`
      UPDATE media_files
      SET filename = ?, mime = 'image/webp', size_bytes = ?, width = ?, height = ?,
          thumb_filename = ?, thumb_mime = 'image/webp', thumb_size_bytes = ?
      WHERE id = ?
    `);

    const CONCURRENCY = 6;
    let idx = 0;
    async function worker() {
      while (idx < toConvert.length) {
        const m = toConvert[idx++];
        const sOrig = path.join(srcMediaDir, m.filename);
        const outFile = `${m.id}.webp`;
        const outThumb = `thumbs/${m.id}.webp`;
        const dOrig = path.join(dstMediaDir, outFile);
        const dThumb = path.join(dstMediaDir, outThumb);
        await execFileAsync("ffmpeg", [
          "-y",
          "-loglevel",
          "error",
          "-i",
          sOrig,
          "-c:v",
          "libwebp",
          "-quality",
          "90",
          "-compression_level",
          "5",
          dOrig,
        ]);
        await execFileAsync("ffmpeg", [
          "-y",
          "-loglevel",
          "error",
          "-i",
          sOrig,
          "-vf",
          "scale='min(560,iw)':-2",
          "-c:v",
          "libwebp",
          "-quality",
          "82",
          "-compression_level",
          "5",
          dThumb,
        ]);
        const fullBuf = fs.readFileSync(dOrig);
        const thumbSize = fs.statSync(dThumb).size;
        const dims = detectImageDimensions(fullBuf);
        updateMediaStmt.run(
          outFile,
          fullBuf.length,
          dims.width || m.width || 0,
          dims.height || m.height || 0,
          outThumb,
          thumbSize,
          m.id
        );
        totalMediaBytes += fullBuf.length + thumbSize;
      }
    }
    await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

    db.exec("VACUUM;");

    stats = {
      entries: entryRows.length,
      categories: Object.fromEntries(db.prepare("SELECT category, COUNT(*) AS n FROM entries GROUP BY category").all().map(row => [row.category, row.n])),
      recipes: recRows.length,
      parts: Number(db.prepare("SELECT COUNT(*) AS n FROM custom_parts").get()?.n || 0),
      mediaCount: Number(db.prepare("SELECT COUNT(*) AS n FROM media_files").get()?.n || 0),
      mediaMB: +(totalMediaBytes / (1024 * 1024)).toFixed(2),
      sqliteMB: +(fs.statSync(dstDbPath).size / (1024 * 1024)).toFixed(2),
    };
  } finally {
    db.close();
  }

  fs.writeFileSync(path.join(PACK_DIR, "数据包安装说明.txt"), buildInstallReadme(stats), "utf8");
  fs.writeFileSync(path.join(PACK_DIR, "合并导入到镜集桌面版.bat"), buildMergeBat(), "utf8");

  fs.copyFileSync(path.join(ROOT, "docs", "素材包使用条款.txt"), path.join(PACK_DIR, "素材包使用条款.txt"));
  if (skipZip) {
    const dest = path.join(OUT_ROOT, packName);
    if (fs.existsSync(dest)) throw new Error(`输出目录已存在，请选择空的 --out-dir：${dest}`);
    fs.cpSync(PACK_DIR, dest, { recursive: true });
    console.log(dest, stats);
    return;
  }
  const zipName = `镜集官方设定库数据包-${stats.entries}条.zip`;
  const zipPath = path.join(OUT_ROOT, zipName);
  const tar = process.platform === "win32" ? "tar.exe" : "bsdtar";
  function zipTool(action, file, folder = "") {
    if (process.platform !== "win32") {
      const args = action === "create" ? ["-a", "-cf", file, "-C", stage, folder]
        : action === "list" ? ["-tf", file] : ["-xf", file, "-C", stage];
      return execFileSync(tar, args, { encoding: "utf8" });
    }
    const commands = {
      create: `$base = [IO.Path]::GetDirectoryName($env:CATALOG_FOLDER)
$zip = [IO.Compression.ZipFile]::Open($env:CATALOG_ZIP, 'Create')
try {
  foreach ($item in [IO.Directory]::EnumerateFiles($env:CATALOG_FOLDER, '*', 'AllDirectories')) {
    $entry = $item.Substring($base.Length + 1).Replace([char]92, [char]47)
    [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $item, $entry, 'Fastest')
  }
} finally { $zip.Dispose() }`,
      list: `$zip = [IO.Compression.ZipFile]::OpenRead($env:CATALOG_ZIP)
try { $zip.Entries | ForEach-Object { $_.FullName } } finally { $zip.Dispose() }`,
      extract: "[IO.Compression.ZipFile]::ExtractToDirectory($env:CATALOG_ZIP, $env:CATALOG_FOLDER)",
    };
    return execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command",
      "$ErrorActionPreference='Stop'; [Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); Add-Type -AssemblyName System.IO.Compression.FileSystem; " + commands[action]],
      { encoding: "utf8", env: { ...process.env, CATALOG_ZIP: file, CATALOG_FOLDER: path.join(stage, folder) } });
  }
  const archive = (name, folder) => {
    const tmp = path.join(stage, name);
    zipTool("create", tmp, folder);
    const pending = fs.mkdtempSync(path.join(OUT_ROOT, ".catalog-release-"));
    try {
      const file = path.join(pending, name);
      fs.copyFileSync(tmp, file);
      fs.renameSync(file, path.join(OUT_ROOT, name));
    } finally {
      fs.rmSync(pending, { recursive: true, force: true });
    }
  };
  archive(zipName, packName);
  const desktopZip = getArg("--desktop-zip");
  if (desktopZip) {
    const desktopArchive = path.resolve(ROOT, desktopZip);
    const members = zipTool("list", desktopArchive).trim().split(/\r?\n/).map(name => name.replaceAll("\\", "/"));
    if (!members.includes("镜集桌面版/镜集.exe") || !members.includes("镜集桌面版/jingji-core.exe") ||
        members.some(name => !/^镜集桌面版\/(?:镜集\.exe|jingji-core\.exe|jingji\.cmd|LICENSE(?:S\.txt)?|使用说明\.txt|agent-skills\/[\w.\-/使用说明]+)?$/.test(name) || name.includes(".."))) {
      throw new Error("请使用 build:desktop 生成的纯程序 ZIP");
    }
    zipTool("extract", desktopArchive);
    const desktop = path.join(stage, "镜集桌面版");
    fs.renameSync(dstDataDir, path.join(desktop, "data"));
    fs.copyFileSync(path.join(PACK_DIR, "素材包使用条款.txt"), path.join(desktop, "素材包使用条款.txt"));
    fs.writeFileSync(path.join(desktop, "先看这里.txt"), [
      "将本包完整解压到一个新的可写文件夹，然后双击「镜集.exe」。",
      `启动后即可在本机浏览 ${stats.entries} 条设定、${stats.recipes} 套风格配方和 ${stats.parts} 条配件。`,
      "已有私库请下载独立素材包并运行其中的合并工具，保留原有数据。",
      "素材使用条件见「素材包使用条款.txt」，软件使用说明见「使用说明.txt」。",
    ].join("\r\n"), "utf8");
    archive("镜集完整版-win-x64.zip", "镜集桌面版");
  }
  const zipMB = fs.existsSync(zipPath) ? +(fs.statSync(zipPath).size / (1024 * 1024)).toFixed(2) : 0;
  console.log("\n✓ 官方设定库可选数据包打包完成！");
  console.log({
    zipPath: skipZip ? "(skipped)" : zipPath,
    zipMB,
    ...stats,
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
