import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sea from "node:sea";
import { runCli } from "./cli-core.mjs";
import { removeRuntimeInfo, writeRuntimeInfo } from "./runtime-file.mjs";

function parseArgs(argv) {
  const out = {};
  for (const arg of argv) {
    if (arg.startsWith("--port=")) out.port = Number(arg.slice(7));
    else if (arg.startsWith("--data-dir=")) out.dataDir = arg.slice(11);
    else if (arg.startsWith("--auth-origin=")) out.authServerUrl = arg.slice(14);
    else if (arg === "--exit-on-stdin-close") out.exitOnStdinClose = true;
  }
  return out;
}

function resolveDefaultDesktopDataDir() {
  if (process.platform === "win32") {
    const exeDir = path.dirname(process.execPath);
    const portableDir = path.join(exeDir, "data");
    try {
      fs.mkdirSync(portableDir, { recursive: true });
      const probe = path.join(portableDir, `.wtest-${process.pid}`);
      fs.writeFileSync(probe, "1");
      fs.unlinkSync(probe);
      return portableDir;
    } catch {
      const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
      return path.join(localAppData, "JingJiPrompts", "data");
    }
  }
  return path.join(os.homedir(), ".jingji-prompts", "data");
}

function loadEmbeddedBundle() {
  try {
    if (sea && typeof sea.isSea === "function" && sea.isSea()) {
      const raw = sea.getRawAsset("static-bundle.bin");
      if (raw) return Buffer.from(raw);
    }
  } catch {
    // Not running inside SEA or asset not embedded
  }
  return null;
}

function copyDirSync(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const ent of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, ent.name);
    const d = path.join(dst, ent.name);
    if (ent.isDirectory()) copyDirSync(s, d);
    else fs.copyFileSync(s, d);
  }
}

function copyStarterDataIfNeeded(targetDataDir) {
  try {
    const exeDir = path.dirname(process.execPath);
    const bundledDir = path.join(exeDir, "data");
    if (path.resolve(bundledDir) === path.resolve(targetDataDir)) return;
    if (fs.existsSync(path.join(targetDataDir, "jingji.sqlite"))) return;
    if (!fs.existsSync(path.join(bundledDir, "jingji.sqlite"))) return;
    fs.mkdirSync(targetDataDir, { recursive: true });
    fs.copyFileSync(path.join(bundledDir, "jingji.sqlite"), path.join(targetDataDir, "jingji.sqlite"));
    const bundledMedia = path.join(bundledDir, "media");
    if (fs.existsSync(bundledMedia)) {
      copyDirSync(bundledMedia, path.join(targetDataDir, "media"));
    }
  } catch {
    // Non-fatal fallback
  }
}

async function main() {
  if (process.argv[2] === "--cli") {
    const exitCode = await runCli(process.argv.slice(3));
    process.exitCode = exitCode;
    return;
  }

  if (process.argv[2] === "--import-pack") {
    const { mergeDataPack } = await import("./pack-merge.mjs");
    const packDir = process.argv[3];
    const cliOpts = parseArgs(process.argv.slice(4));
    const targetDataDir = cliOpts.dataDir || resolveDefaultDesktopDataDir();
    if (!packDir) {
      process.stderr.write("用法：jingji-core.exe --import-pack <数据包data目录> [--data-dir=<目标data目录>]\n");
      process.exitCode = 2;
      return;
    }
    const result = mergeDataPack({ packDataDir: packDir, targetDataDir });
    if (process.argv.includes("--json")) {
      process.stdout.write(`${JSON.stringify({ ok: true, data: result })}\n`);
    } else {
      process.stdout.write(
        `\n✓ 官方设定库数据包合并完成！\n  目标目录：${result.targetDataDir}\n  新增设定：${result.entriesAdded} 条\n  新增配方：${result.recipesAdded} 套\n  新增配件：${result.partsAdded} 条\n  同步媒体：${result.mediaFilesCopied} 个文件（跳过已有 ${result.mediaFilesSkipped} 个）\n  * 您原有的私有设定、API Key 与登录授权均已 100% 保留。\n\n`
      );
    }
    process.exitCode = 0;
    return;
  }

  const [{ createApp }, { createDesktopAuthService }] = await Promise.all([
    import("./app.mjs"),
    import("./desktop-auth.mjs"),
  ]);

  const cli = parseArgs(process.argv.slice(2));
  const dataDir = cli.dataDir || resolveDefaultDesktopDataDir();
  copyStarterDataIfNeeded(dataDir);
  const embeddedAssetsBundle = loadEmbeddedBundle();

  const app = await createApp({
    mode: "desktop",
    host: "127.0.0.1",
    port: Number.isInteger(cli.port) && cli.port >= 0 ? cli.port : 0,
    dataDir,
    authServerUrl: cli.authServerUrl,
    skipDotEnv: true,
    desktopAuthFactory: createDesktopAuthService,
    embeddedAssetsBundle,
  });

  const info = await app.start();
  writeRuntimeInfo({
    url: info.url,
    host: info.host,
    port: info.port,
    mode: "desktop",
    dataDir: app.config.dataDir,
  });
  process.stdout.write(`JINGJI_READY ${JSON.stringify({ url: info.url, port: info.port, dataDir: app.config.dataDir })}\n`);

  let shuttingDown = false;
  async function shutdown() {
    if (shuttingDown) return;
    shuttingDown = true;
    removeRuntimeInfo();
    try {
      await app.close();
    } catch {
      // ignore
    }
    process.exit(0);
  }

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
  if (cli.exitOnStdinClose) {
    process.stdin.resume();
    process.stdin.on("end", shutdown);
    process.stdin.on("close", shutdown);
  }
}

main().catch((err) => {
  process.stderr.write(`JINGJI_FATAL ${err?.stack || err?.message || String(err)}\n`);
  process.exit(1);
});
