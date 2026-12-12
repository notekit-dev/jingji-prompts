import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

function getTableColumns(db, schema, table) {
  const rows = db.prepare(`PRAGMA ${schema}.table_info(${table})`).all();
  return rows.map((r) => r.name);
}

function getCommonColumns(db, table) {
  const mainCols = getTableColumns(db, "main", table);
  const packSet = new Set(getTableColumns(db, "pack", table));
  return mainCols.filter((c) => packSet.has(c));
}

/**
 * Losslessly merge an optional official catalog data pack (packDir/jingji.sqlite + packDir/media)
 * into an existing user dataDir without touching user private entries, tasks, likes/favorites,
 * encrypted API keys (app_settings), or desktop session credentials.
 */
export function mergeDataPack({ packDataDir, targetDataDir }) {
  const srcRoot = path.resolve(String(packDataDir || ""));
  const dstRoot = path.resolve(String(targetDataDir || ""));
  const srcDbPath = path.join(srcRoot, "jingji.sqlite");
  if (!fs.existsSync(srcDbPath)) {
    throw new Error(`找不到数据包数据库文件：${srcDbPath}`);
  }
  fs.mkdirSync(dstRoot, { recursive: true });
  const dstDbPath = path.join(dstRoot, "jingji.sqlite");

  // Copy media files (never overwrite existing files with identical relative path)
  const srcMediaDir = path.join(srcRoot, "media");
  const dstMediaDir = path.join(dstRoot, "media");
  let mediaFilesCopied = 0;
  let mediaFilesSkipped = 0;
  function copyMissingTree(fromDir, toDir) {
    if (!fs.existsSync(fromDir)) return;
    fs.mkdirSync(toDir, { recursive: true });
    for (const ent of fs.readdirSync(fromDir, { withFileTypes: true })) {
      const s = path.join(fromDir, ent.name);
      const d = path.join(toDir, ent.name);
      if (ent.isDirectory()) {
        copyMissingTree(s, d);
      } else if (!fs.existsSync(d)) {
        fs.copyFileSync(s, d);
        mediaFilesCopied++;
      } else {
        mediaFilesSkipped++;
      }
    }
  }
  copyMissingTree(srcMediaDir, dstMediaDir);

  // If destination DB does not exist yet, simply copy sqlite cleanly
  if (!fs.existsSync(dstDbPath)) {
    fs.copyFileSync(srcDbPath, dstDbPath);
    const conn = new DatabaseSync(dstDbPath, { readOnly: true });
    try {
      const entriesAdded = Number(conn.prepare("SELECT COUNT(*) AS n FROM entries").get()?.n || 0);
      const recipesAdded = Number(conn.prepare("SELECT COUNT(*) AS n FROM custom_recipes").get()?.n || 0);
      const partsAdded = Number(conn.prepare("SELECT COUNT(*) AS n FROM custom_parts").get()?.n || 0);
      return {
        mode: "initialized",
        targetDataDir: dstRoot,
        entriesAdded,
        recipesAdded,
        partsAdded,
        mediaFilesCopied,
        mediaFilesSkipped,
      };
    } finally {
      conn.close();
    }
  }

  // Merge into existing DB using ATTACH DATABASE + dynamic common-column intersection
  const db = new DatabaseSync(dstDbPath);
  try {
    db.exec("PRAGMA busy_timeout = 5000;");
    const entryCols = new Set(getTableColumns(db, "main", "entries"));
    if (entryCols.size > 0 && !entryCols.has("guest_public")) {
      db.exec("ALTER TABLE entries ADD COLUMN guest_public INTEGER NOT NULL DEFAULT 0;");
    }

    const escaped = srcDbPath.replace(/'/g, "''");
    db.exec(`ATTACH DATABASE '${escaped}' AS pack;`);
    try {
      db.exec("BEGIN IMMEDIATE;");
      const mediaBefore = Number(db.prepare("SELECT COUNT(*) AS n FROM main.media_files").get()?.n || 0);
      const entriesBefore = Number(db.prepare("SELECT COUNT(*) AS n FROM main.entries").get()?.n || 0);
      const recipesBefore = Number(db.prepare("SELECT COUNT(*) AS n FROM main.custom_recipes").get()?.n || 0);
      const partsBefore = Number(db.prepare("SELECT COUNT(*) AS n FROM main.custom_parts").get()?.n || 0);

      const copyTable = (table, whereSql = "") => {
        const cols = getCommonColumns(db, table);
        if (!cols.length) return;
        const colList = cols.map((c) => `"${c}"`).join(", ");
        db.exec(`INSERT OR IGNORE INTO main.${table}(${colList}) SELECT ${colList} FROM pack.${table} ${whereSql};`);
      };

      // 1. Media files
      copyTable("media_files");
      // 2. Approved catalog entries
      copyTable("entries", "WHERE published = 1 AND moderation_status = 'approved'");
      // 3. Published master recipes
      copyTable("custom_recipes", "WHERE status = 'published'");
      // 4. Custom parts + restore source_ref provenance if previously detached in starter DB
      copyTable("custom_parts");
      const partCols = new Set(getCommonColumns(db, "custom_parts"));
      if (partCols.has("source_type") && partCols.has("source_ref")) {
        db.exec(`
          UPDATE main.custom_parts
          SET source_type = (SELECT p.source_type FROM pack.custom_parts p WHERE p.id = main.custom_parts.id),
              source_ref = (SELECT p.source_ref FROM pack.custom_parts p WHERE p.id = main.custom_parts.id)
          WHERE main.custom_parts.source_ref = ''
            AND EXISTS (
              SELECT 1 FROM pack.custom_parts p
              WHERE p.id = main.custom_parts.id AND p.source_ref <> ''
            );
        `);
      }

      // Mark seed_v1_done so first-boot dummy entries never trigger
      db.prepare(
        `INSERT OR REPLACE INTO main.app_settings(key, value_json, updated_at) VALUES ('seed_v1_done', 'true', ?)`
      ).run(Date.now());

      db.exec("COMMIT;");

      const mediaAdded = Number(db.prepare("SELECT COUNT(*) AS n FROM main.media_files").get()?.n || 0) - mediaBefore;
      const entriesAdded = Number(db.prepare("SELECT COUNT(*) AS n FROM main.entries").get()?.n || 0) - entriesBefore;
      const recipesAdded = Number(db.prepare("SELECT COUNT(*) AS n FROM main.custom_recipes").get()?.n || 0) - recipesBefore;
      const partsAdded = Number(db.prepare("SELECT COUNT(*) AS n FROM main.custom_parts").get()?.n || 0) - partsBefore;

      return {
        mode: "merged",
        targetDataDir: dstRoot,
        entriesAdded,
        recipesAdded,
        partsAdded,
        mediaAdded,
        mediaFilesCopied,
        mediaFilesSkipped,
      };
    } catch (err) {
      try {
        db.exec("ROLLBACK;");
      } catch {}
      throw err;
    } finally {
      db.exec("DETACH DATABASE pack;");
    }
  } finally {
    db.close();
  }
}
