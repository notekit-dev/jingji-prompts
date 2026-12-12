import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const BUILDER_PKG = path.join(ROOT, "tools", "desktop-builder", "package.json");

if (!fs.existsSync(path.join(ROOT, "tools", "desktop-builder", "node_modules"))) {
  console.error("Missing build tools. Run: npm --prefix tools/desktop-builder install");
  process.exit(1);
}

const builderRequire = createRequire(BUILDER_PKG);
const esbuild = builderRequire("esbuild");
const postjectPkgDir = path.dirname(builderRequire.resolve("postject/package.json"));
const postjectCli = path.join(postjectPkgDir, "dist", "cli.js");

function getArg(flag, fallback = "") {
  const exact = process.argv.find((a) => a.startsWith(`${flag}=`));
  if (exact) return exact.slice(flag.length + 1);
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && idx + 1 < process.argv.length) return process.argv[idx + 1];
  return fallback;
}

const authOriginRaw = getArg("--auth-origin", "https://jingji.creatplane.cn").trim().replace(/\/+$/, "");
const officialSiteRaw = getArg("--official-site", authOriginRaw).trim().replace(/\/+$/, "");
const outExeArg = getArg("--out", "");
const allowHttp = process.argv.includes("--allow-http-dev");

if (!authOriginRaw) {
  console.error("Missing --auth-origin (e.g. --auth-origin=https://jingji.creatplane.cn)");
  process.exit(1);
}
if (!allowHttp && !authOriginRaw.startsWith("https://")) {
  console.error(`Release desktop build requires an HTTPS --auth-origin, got: ${authOriginRaw}`);
  process.exit(1);
}

const OUT_EXE = outExeArg
  ? path.resolve(ROOT, outExeArg)
  : path.join(ROOT, "dist", "desktop-core", "jingji-core.exe");

const MIME_MAP = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

function stripOnlineOnlyBlocks(src) {
  return src.replace(/\/\* ONLINE_ONLY_START \*\/[\s\S]*?\/\* ONLINE_ONLY_END \*\//g, "");
}

function stripPeAuthenticodeSignature(buf) {
  const out = Buffer.from(buf);
  if (out.length < 0x100 || out.readUInt16LE(0) !== 0x5a4d) return out; // MZ
  const peOffset = out.readUInt32LE(0x3c);
  if (peOffset + 0x100 > out.length || out.readUInt32LE(peOffset) !== 0x00004550) return out; // PE\0\0
  const optOffset = peOffset + 24;
  const magic = out.readUInt16LE(optOffset);
  if (magic !== 0x20b) return out; // PE32+ (64-bit)
  const secDirOffset = optOffset + 112 + 4 * 8; // IMAGE_DIRECTORY_ENTRY_SECURITY
  const certOffset = out.readUInt32LE(secDirOffset);
  const certSize = out.readUInt32LE(secDirOffset + 4);
  if (certOffset > 0 && certSize > 0 && certOffset + certSize <= out.length) {
    out.writeUInt32LE(0, secDirOffset);
    out.writeUInt32LE(0, secDirOffset + 4);
    if (certOffset + certSize === out.length) {
      return out.subarray(0, certOffset);
    }
  }
  return out;
}

function packEmbeddedAssets(assetEntries) {
  const manifest = {};
  const chunks = [];
  let offset = 0;
  for (const { route, mime, body } of assetEntries) {
    const buf = Buffer.isBuffer(body) ? body : Buffer.from(body);
    manifest[route] = { offset, length: buf.byteLength, mime };
    chunks.push(buf);
    offset += buf.byteLength;
  }
  const headerBuf = Buffer.from(JSON.stringify(manifest), "utf8");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(headerBuf.byteLength, 0);
  return Buffer.concat([lenBuf, headerBuf, ...chunks]);
}

function createInlineStudioJsonPlugin() {
  return {
    name: "inline-studio-json",
    setup(build) {
      build.onLoad({ filter: /[\\/]studio-logic\.js$/ }, async (args) => {
        let contents = fs.readFileSync(args.path, "utf8");
        contents = contents.replace(
          /async function loadJsonAsset\([\s\S]*?const \[partsData, monsterPartsData\] = await Promise\.all\(\[\s*loadJsonAsset\("\.\/data\/parts\.json"\),\s*loadJsonAsset\("\.\/data\/monster-parts\.json"\),\s*\]\);/m,
          'import partsData from "./data/parts.json";\nimport monsterPartsData from "./data/monster-parts.json";'
        );
        return { contents, loader: "js" };
      });
    },
  };
}

async function buildFrontendAssets(workDir) {
  const publicDir = path.join(ROOT, "public");
  const appJsOut = path.join(workDir, "app.bundle.js");
  const cssOut = path.join(workDir, "app.bundle.css");

  // 1. Bundle all frontend JS into a single browser IIFE, inlining parts.json & monster-parts.json
  const inlineStudioJsonPlugin = createInlineStudioJsonPlugin();

  await esbuild.build({
    entryPoints: [path.join(publicDir, "main.js")],
    bundle: true,
    minify: true,
    format: "iife",
    target: ["chrome120", "edge120"],
    platform: "browser",
    outfile: appJsOut,
    plugins: [inlineStudioJsonPlugin],
    logLevel: "warning",
  });

  const frontendJs = fs.readFileSync(appJsOut, "utf8");
  // 2. Bundle & minify CSS (shell.css + styles.css)
  const cssEntry = path.join(workDir, "entry.css");
  fs.writeFileSync(
    cssEntry,
    `@import "${path.join(publicDir, "shared", "shell.css").replace(/\\/g, "/")}";\n@import "${path
      .join(publicDir, "styles.css")
      .replace(/\\/g, "/")}";\n`,
    "utf8"
  );
  await esbuild.build({
    entryPoints: [cssEntry],
    bundle: true,
    minify: true,
    outfile: cssOut,
    logLevel: "warning",
  });
  const bundledCss = fs.readFileSync(cssOut, "utf8");

  // 3. Rewrite index.html to point to single bundled CSS + single bundled JS
  let indexHtml = fs.readFileSync(path.join(publicDir, "index.html"), "utf8");
  indexHtml = indexHtml
    .replace(/<link\s+rel="stylesheet"\s+href="\.\/shared\/shell\.css"\s*\/>\s*/i, "")
    .replace(
      /<link\s+rel="stylesheet"\s+href="\.\/styles\.css"\s*\/>/i,
      '<link rel="stylesheet" href="./app.bundle.css" />'
    )
    .replace(
      /<script\s+type="module"\s+src="\.\/main\.js"><\/script>/i,
      '<script defer src="./app.bundle.js"></script>'
    );

  // 4. Collect static assets (bundled HTML/CSS/JS + preview WebP assets; NO plaintext data/*.json or .js!)
  const assetEntries = [
    { route: "/index.html", mime: MIME_MAP[".html"], body: Buffer.from(indexHtml, "utf8") },
    { route: "/app.bundle.css", mime: MIME_MAP[".css"], body: Buffer.from(bundledCss, "utf8") },
    { route: "/app.bundle.js", mime: MIME_MAP[".js"], body: Buffer.from(frontendJs, "utf8") },
  ];

  const assetsDir = path.join(publicDir, "assets");
  if (fs.existsSync(assetsDir)) {
    for (const entry of fs.readdirSync(assetsDir, { withFileTypes: true })) {
      if (!entry.isFile()) continue;
      const ext = path.extname(entry.name).toLowerCase();
      const full = path.join(assetsDir, entry.name);
      assetEntries.push({
        route: `/assets/${entry.name}`,
        mime: MIME_MAP[ext] || "application/octet-stream",
        body: fs.readFileSync(full),
      });
    }
  }

  return packEmbeddedAssets(assetEntries);
}

async function buildBackendBundle(workDir) {
  const backendRawOut = path.join(workDir, "server.bundle.cjs");

  const desktopServerPlugin = {
    name: "desktop-server-strip",
    setup(build) {
      build.onLoad({ filter: /[\\/]server[\\/][^\\/]+\.mjs$/ }, async (args) => {
        let contents = fs.readFileSync(args.path, "utf8");
        contents = stripOnlineOnlyBlocks(contents);
        if (args.path.endsWith("config.mjs")) {
          contents = contents
            .replace(/import\s+\{\s*fileURLToPath\s*\}\s+from\s+"node:url";\s*/g, "")
            .replace(
              /const __dirname = path\.dirname\(fileURLToPath\(import\.meta\.url\)\);/g,
              "const __dirname = path.dirname(process.execPath);"
            );
        }
        return { contents, loader: "js" };
      });
    },
  };

  await esbuild.build({
    entryPoints: [path.join(ROOT, "server", "desktop-entry.mjs")],
    bundle: true,
    minify: true,
    format: "cjs",
    platform: "node",
    target: "node24",
    outfile: backendRawOut,
    plugins: [desktopServerPlugin, createInlineStudioJsonPlugin()],
    define: {
      __JINGJI_LOCKED_MODE__: JSON.stringify("desktop"),
      __JINGJI_LOCKED_AUTH_ORIGIN__: JSON.stringify(authOriginRaw),
      __JINGJI_OFFICIAL_SITE_URL__: JSON.stringify(officialSiteRaw),
      __JINGJI_DESKTOP_BUILD__: JSON.stringify(!allowHttp),
    },
    logLevel: "warning",
  });

  const backendCode = fs.readFileSync(backendRawOut, "utf8");
  const finalOut = path.join(workDir, "server.final.cjs");
  fs.writeFileSync(finalOut, backendCode, "utf8");
  return finalOut;
}

async function main() {
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "jingji-desktop-core-"));
  try {
    console.log(`Building JingJi Desktop Core (Node ${process.version} SEA)...`);
    console.log(`  Auth origin (locked): ${authOriginRaw}`);
    console.log(`  Official site URL   : ${officialSiteRaw}`);

    console.log("  [1/5] Bundling frontend & static assets...");
    const staticBundle = await buildFrontendAssets(workDir);
    const staticBundlePath = path.join(workDir, "static-bundle.bin");
    fs.writeFileSync(staticBundlePath, staticBundle);

    const backendFinalPath = await buildBackendBundle(workDir);

    console.log("  [4/5] Generating Node 24 SEA blob (with V8 code cache)...");
    const seaBlobPath = path.join(workDir, "sea-prep.blob");
    const seaConfigPath = path.join(workDir, "sea-config.json");
    fs.writeFileSync(
      seaConfigPath,
      JSON.stringify(
        {
          main: backendFinalPath,
          output: seaBlobPath,
          disableExperimentalSEAWarning: true,
          useSnapshot: false,
          useCodeCache: true,
          assets: {
            "static-bundle.bin": staticBundlePath,
          },
        },
        null,
        2
      ),
      "utf8"
    );

    execFileSync(process.execPath, ["--experimental-sea-config", seaConfigPath], {
      cwd: workDir,
      stdio: "inherit",
    });

    console.log("  [5/5] Injecting SEA blob into standalone executable...");
    fs.mkdirSync(path.dirname(OUT_EXE), { recursive: true });
    const rawNodeExe = fs.readFileSync(process.execPath);
    const unsignedNodeExe = stripPeAuthenticodeSignature(rawNodeExe);
    fs.writeFileSync(OUT_EXE, unsignedNodeExe);

    execFileSync(
      process.execPath,
      [
        postjectCli,
        OUT_EXE,
        "NODE_SEA_BLOB",
        seaBlobPath,
        "--sentinel-fuse",
        "NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2",
        "--overwrite",
      ],
      { cwd: workDir, stdio: "inherit" }
    );

    const stat = fs.statSync(OUT_EXE);
    const sha256 = crypto.createHash("sha256").update(fs.readFileSync(OUT_EXE)).digest("hex").slice(0, 16);
    console.log(
      `✓ Built ${OUT_EXE} (${(stat.size / (1024 * 1024)).toFixed(1)} MB, embedded assets ${(
        staticBundle.byteLength /
        (1024 * 1024)
      ).toFixed(2)} MB, sha256=${sha256}...)`
    );
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
