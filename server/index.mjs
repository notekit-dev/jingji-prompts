import { execFile } from "node:child_process";
import { createApp } from "./app.mjs";
import { removeRuntimeInfo, writeRuntimeInfo } from "./runtime-file.mjs";

function parseCliArgs(argv) {
  const out = {};
  for (const arg of argv) {
    if (arg === "--open") out.open = true;
    else if (arg.startsWith("--mode=")) out.mode = arg.slice(7);
    else if (arg.startsWith("--port=")) out.port = Number(arg.slice(7));
    else if (arg.startsWith("--host=")) out.host = arg.slice(7);
    else if (arg.startsWith("--data-dir=")) out.dataDir = arg.slice(11);
    else if (arg.startsWith("--auth-origin=")) out.authServerUrl = arg.slice(14);
  }
  return out;
}

function openBrowser(url) {
  if (process.platform === "win32") {
    execFile("cmd", ["/c", "start", "", url], { windowsHide: true }, () => {});
  } else if (process.platform === "darwin") {
    execFile("open", [url], () => {});
  } else {
    execFile("xdg-open", [url], () => {});
  }
}

const cli = parseCliArgs(process.argv.slice(2));
const app = await createApp({
  mode: cli.mode,
  port: cli.port,
  host: cli.host,
  dataDir: cli.dataDir,
  authServerUrl: cli.authServerUrl,
});

const info = await app.start();
if (app.config.mode !== "online") {
  writeRuntimeInfo({
    url: info.url,
    host: info.host,
    port: info.port,
    mode: app.config.mode,
    dataDir: app.config.dataDir,
  });
}
const modeLabel =
  app.config.mode === "online"
    ? "线上模式（邮箱验证码登录）"
    : app.config.mode === "desktop"
      ? `桌面客户端模式（本地私库 · 官网邮箱鉴权：${app.config.authServerUrl || "未配置"}）`
      : "本地单机模式（免登录 · 数据全存本机）";
console.log(`\n================================================`);
console.log(`  ${app.config.siteName}`);
console.log(`  运行模式：${modeLabel}`);
console.log(`  访问地址：${info.url}`);
console.log(`  数据目录：${app.config.dataDir}`);
console.log(`================================================\n`);

if (cli.open) {
  openBrowser(info.url);
}

let shuttingDown = false;
async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  removeRuntimeInfo();
  console.log("\n正在关闭服务…");
  await app.close();
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
