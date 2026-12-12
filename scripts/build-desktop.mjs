import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

function copyDirSync(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const ent of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, ent.name);
    const d = path.join(dst, ent.name);
    if (ent.isDirectory()) copyDirSync(s, d);
    else fs.copyFileSync(s, d);
  }
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

function getArg(flag, fallback = "") {
  const exact = process.argv.find((a) => a.startsWith(`${flag}=`));
  if (exact) return exact.slice(flag.length + 1);
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && idx + 1 < process.argv.length) return process.argv[idx + 1];
  return fallback;
}

const officialSite = getArg("--official-site", getArg("--auth-origin", "https://jingji.creatplane.cn")).trim().replace(/\/+$/, "");
const skipZip = process.argv.includes("--no-zip");
const skipTauri = process.argv.includes("--skip-tauri");
const allowHttp = process.argv.includes("--allow-http-dev");
const RELEASE_ROOT = path.join(ROOT, "dist", "desktop-release");
const APP_DIR = path.join(RELEASE_ROOT, "镜集桌面版");
const ZIP_PATH = path.join(RELEASE_ROOT, "镜集桌面版-win-x64.zip");
const TAURI_DIR = path.join(ROOT, "desktop-tauri", "src-tauri");
const targetDir = path.resolve(TAURI_DIR, process.env.CARGO_TARGET_DIR || "target");
const TAURI_EXE_SRC = path.join(targetDir, "release", "jingji-desktop.exe");

function sha256Short(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex").slice(0, 16);
}

function buildLicensesText() {
  return [
    "镜集桌面版 · 第三方开源组件许可声明 (Open Source Notices)",
    "================================================================",
    "",
    "",
    "1. Node.js Runtime (MIT License)",
    "   Copyright Node.js contributors. All rights reserved.",
    "   https://nodejs.org/",
    "",
    "2. Tauri v2 Framework (MIT / Apache-2.0 Dual License)",
    "   Copyright Tauri Programme within The Commons Conservancy.",
    "   https://tauri.app/",
    "",
    "3. SQLite (Public Domain)",
    "   https://www.sqlite.org/",
    "",
    "4. Microsoft Edge WebView2 Runtime",
    "   Uses system-installed Microsoft Edge WebView2 on Windows.",
    "",
    "5. windows-sys / serde / serde_json (MIT / Apache-2.0)",
    "   Rust standard ecosystem crates.",
    "",
    "上述组件的完整 MIT / Apache-2.0 协议文本详见各项目官方仓库。",
    "",
  ].join("\r\n");
}

function buildReadmeText() {
  return [
    "镜集 Windows 桌面版使用说明",
    "",
    "一、第一次打开",
    "完整解压 ZIP 到自己可写的目录，打开「镜集桌面版」，双击「镜集.exe」。请把它和 jingji-core.exe 放在一起。首次使用无需账号。公开下载包自带 6 张图文示例（角色 2、怪物 2、场景 1、道具 1），浏览、收藏、拼词和导出都可长期离线使用。",
    "",
    "界面语言 / Interface language: 简体中文 · English",
    "点击左侧栏最底部的头像卡片，再点「语言」切换。For English, click the profile card at the bottom of the sidebar and choose 语言 (Language). Open Guide & FAQ for the English instructions.",
    "",
    "二、做第一张漫剧角色设定",
    "1. 在「提示词工作台」的 01 选角色和版式。R01 是完整的正、侧、背三视图。R09 是四张脸部特写加三向穿搭，正面和侧面从领口起展示衣装，背面保留完整发型。",
    "2. 在 02 选择已有的风格配方。展开 03「造型与服装控制」，选好发型后点「锁定」，用「换一批造型」更换未锁定的部位。",
    "3. 在 04「表情与情绪」选择表情，例如 E14「强忍眼泪」。基础设定卡也可以选择 E00「无表情」。",
    "4. 在 05 选择「免费本地拼词」并生成方案，到 06「候选方案与出图」打开候选卡，复制提示词。怪物、场景和道具没有角色表情区，生成方案与候选区依次是 04、05。",
    "5. 也可以从设定库详情选择「送入工作台」，按提示完成后在候选区继续编辑。更多操作见左侧「使用说明 & FAQ」。",
    "",
    "三、按需配置 AI",
    "「站点 AI 设置」里的文本 Key 用于 AI 起草、润色、拆配件和提炼大师配方。生图 Key 用于直接出图和生成配方样图。按需填写其中一个或两个，点击「保存设置」。测试连通性不会自动保存。",
    "镜集官网不收集本地 Key。通过设置页保存的 Key 加密存入本机数据库。验证、查询余额或调用 AI 时，本机会向对应服务发起请求，生成请求会附上本次需要的提示词或参考图。",
    "",
    "四、导入已有的独立素材包",
    "先关闭镜集。将独立素材包完整解压，让含 data 和「合并导入到镜集桌面版.bat」的文件夹与桌面版文件夹同级，然后双击该 BAT。程序在别处时，把含 jingji-core.exe 的文件夹拖到 BAT 上。重复导入会跳过已有条目，个人收藏会保留。",
    "",
    "五、备份、升级和换机",
    "先关闭镜集，再备份整个 data 文件夹，包含 jingji.sqlite、media 和隐藏文件 .secret。默认位置是程序旁的 data。程序目录不可写时使用 %LOCALAPPDATA%\\JingJiPrompts\\data。",
    "原地升级时，更新镜集.exe、jingji-core.exe、jingji.cmd 和 agent-skills，保留已有数据目录。换机请在新电脑上先完整解压程序，再把备份恢复到它实际使用的数据目录。",
    "Windows 桌面窗口使用 Microsoft Edge WebView2 Runtime。启动失败时先检查 ZIP 是否完整解压、两个 EXE 是否在同一目录，再核对 WebView2 是否已安装。",
    "",
    "六、用 AI 助手操作本机工作台",
    "保持镜集运行，在程序目录的 PowerShell 输入 .\\jingji.cmd status --json 可查看连接状态。创作和养库技能位于 agent-skills，配置方法见其中的「使用说明.txt」。",
    "",
  ].join("\r\n");
}

function buildCliWrapperCmd() {
  return [
    "@echo off",
    "setlocal",
    "chcp 65001 >nul 2>&1",
    "\"%~dp0jingji-core.exe\" --cli %*",
    "exit /b %ERRORLEVEL%",
    "",
  ].join("\r\n");
}

function renderDesktopSkillMarkdown(srcPath) {
  const raw = fs.readFileSync(srcPath, "utf8");
  return raw
    .replace(/<!-- LOCAL_ONLY_START -->[\s\S]*?<!-- LOCAL_ONLY_END -->/g, "")
    .replace(/\r?\n{3,}/g, "\n\n")
    .trimEnd() + "\n";
}

function buildAgentSkillsReadmeText() {
  return [
    "镜集桌面版 · AI Agent 双专用技能包（使用说明）",
    "================================================================",
    "",
    "本目录内置 2 个按使用场景独立拆分的 AI Agent 技能（Skill），按需触发、互不干扰：",
    "",
    "1. jingji-studio\\SKILL.md   —— 【日常创作与生图技能】",
    "   适用：让 AI 帮你在本机私库里搜设定、无损切换四主体 25 套版式、导出高清参考图、",
    "         套用大师风格配方拼词或 AI 润色，并直接调用你本机配置的 API Key 批量生图落盘。",
    "",
    "2. jingji-curator\\SKILL.md  —— 【素材学习与养库技能】",
    "   适用：把你本地收集的 TXT / Markdown 提示词文档、参考图文文件夹或爆款画风笔记交给 AI，",
    "         自动清洗杂质、去重、录入设定库，并按主体拆出可复用的配件（角色 8 栏、怪物 7 栏、场景和道具各 6 栏），",
    "         并剥离第三方 IP 提炼为可直接套用的「大师风格配方」。",
    "",
    "----------------------------------------------------------------",
    "一、1 分钟安装方法（通用所有主流 AI Agent）",
    "----------------------------------------------------------------",
    "1. 先打开上级目录的「镜集.exe」并保持运行（无需记住端口，命令自动识别）。",
    "2. 把 jingji-studio 或 jingji-curator 文件夹放进你的 Agent 支持的技能目录。也可在对话中直接指定对应的 SKILL.md，请它按文件说明操作。",
    "3. 建议在软件目录（含 jingji.cmd 的目录）下打开终端/工作区，或直接告诉 AI「镜集目录在 D:\\镜集桌面版」。",
    "",
    "----------------------------------------------------------------",
    "二、可以直接复制给 AI 的对话示例",
    "----------------------------------------------------------------",
    "【示例 1 · 查库与换版面生图（自动触发 jingji-studio）】",
    "  「帮我调用镜集在私库里找一条古风仙侠女剑修参考，切换成七视图版面，套用青瓷类大师配方，",
    "   用我在工作台选好的生图模型生成 2 张 2K 成品图存到 ./outputs，满意后顺手上架到本地设定库。」",
    "",
    "【示例 2 · 喂素材文件夹自动养库学习（自动触发 jingji-curator）】",
    "  「我把 ./灵感素材 这个文件夹里的文字和参考图交给你，帮我清洗去重后按镜集规则分类入库：",
    "   完整角色直接录入设定库、精致的穿搭与发型顺手拆进配件词库、高质感画风去 IP 后提炼成大师配方，",
    "   最后给我一张入库清单。」",
    "",
    "----------------------------------------------------------------",
    "三、安全说明",
    "----------------------------------------------------------------",
    "- 全部命令通过本机 jingji.cmd 连接本机工作台（127.0.0.1）。工作台在进行模型调用时会连接相应服务，CLI 不返回明文 API Key。",
    "- 两个技能均不执行批量删库操作，保护你的私有资产安全。",
    "",
  ].join("\r\n");
}

function main() {
  fs.mkdirSync(RELEASE_ROOT, { recursive: true });
  const stageRoot = fs.mkdtempSync(path.join(os.tmpdir(), "jingji-desktop-stage-"));
  const stageAppDir = path.join(stageRoot, "镜集桌面版");
  const stageCoreExe = path.join(stageAppDir, "jingji-core.exe");
  const stageTauriExe = path.join(stageAppDir, "镜集.exe");
  fs.mkdirSync(stageAppDir, { recursive: true });

  try {
    console.log("=== [Step 1/4] Ensuring brand icons ===");
    if (!fs.existsSync(path.join(TAURI_DIR, "icons", "icon.ico"))) {
      execFileSync(process.execPath, [path.join(ROOT, "scripts", "generate-desktop-icon.mjs")], {
        cwd: ROOT,
        stdio: "inherit",
      });
    }

    console.log("=== [Step 2/4] Building Node 24 SEA core ===");
    const coreArgs = [
      path.join(ROOT, "scripts", "build-desktop-core.mjs"),
      `--official-site=${officialSite}`,
      `--out=${stageCoreExe}`,
    ];
    if (allowHttp) coreArgs.push("--allow-http-dev");
    execFileSync(process.execPath, coreArgs, { cwd: ROOT, stdio: "inherit" });

    if (!skipTauri) {
      console.log("=== [Step 3/4] Compiling Tauri 2 native Windows shell (Release, DevTools disabled) ===");
      execFileSync(
        "cargo",
        ["+stable-x86_64-pc-windows-msvc", "build", "--release", "--locked"],
        { cwd: TAURI_DIR, stdio: "inherit" }
      );
    }

    if (!fs.existsSync(TAURI_EXE_SRC)) {
      throw new Error(`Missing Tauri executable: ${TAURI_EXE_SRC}`);
    }

    console.log("=== [Step 4/4] Assembling clean release folder & zip ===");
    fs.copyFileSync(TAURI_EXE_SRC, stageTauriExe);
    fs.writeFileSync(path.join(stageAppDir, "jingji.cmd"), buildCliWrapperCmd(), "utf8");
    const agentSkillsDir = path.join(stageAppDir, "agent-skills");
    const studioSkillDst = path.join(agentSkillsDir, "jingji-studio");
    const curatorSkillDst = path.join(agentSkillsDir, "jingji-curator");
    fs.mkdirSync(studioSkillDst, { recursive: true });
    fs.mkdirSync(curatorSkillDst, { recursive: true });
    fs.writeFileSync(
      path.join(studioSkillDst, "SKILL.md"),
      renderDesktopSkillMarkdown(path.join(ROOT, "skills", "jingji-studio", "SKILL.md")),
      "utf8"
    );
    fs.writeFileSync(
      path.join(curatorSkillDst, "SKILL.md"),
      renderDesktopSkillMarkdown(path.join(ROOT, "skills", "jingji-curator", "SKILL.md")),
      "utf8"
    );
    fs.writeFileSync(path.join(agentSkillsDir, "使用说明.txt"), buildAgentSkillsReadmeText(), "utf8");
    fs.copyFileSync(path.join(ROOT, "LICENSE"), path.join(stageAppDir, "LICENSE"));
    fs.writeFileSync(path.join(stageAppDir, "LICENSES.txt"), buildLicensesText(), "utf8");
    fs.writeFileSync(path.join(stageAppDir, "使用说明.txt"), buildReadmeText(), "utf8");

    // Always produce clean distributable ZIP from staging (never blocked by a running local 镜集.exe!)
    if (!skipZip && process.platform === "win32") {
      if (fs.existsSync(ZIP_PATH)) fs.unlinkSync(ZIP_PATH);
      execFileSync(
        "powershell.exe",
        [
          "-NoProfile",
          "-Command",
          `Compress-Archive -Path '${stageAppDir.replace(/'/g, "''")}' -DestinationPath '${ZIP_PATH.replace(/'/g, "''")}' -CompressionLevel Optimal`,
        ],
        { stdio: "inherit" }
      );
    }

    // Sync unpacked release directory cleanly (if APP_DIR is currently running/in-use, preserve it and report cleanly)
    let syncedDir = APP_DIR;
    try {
      fs.mkdirSync(APP_DIR, { recursive: true });
      for (const name of ["镜集.exe", "jingji-core.exe", "jingji.cmd", "LICENSE", "LICENSES.txt", "使用说明.txt"]) {
        fs.copyFileSync(path.join(stageAppDir, name), path.join(APP_DIR, name));
      }
      copyDirSync(path.join(stageAppDir, "agent-skills"), path.join(APP_DIR, "agent-skills"));
    } catch (err) {
      if (err?.code === "EBUSY" || err?.code === "EPERM") {
        syncedDir = fs.mkdtempSync(`${APP_DIR}-新版-`);
        copyDirSync(stageAppDir, syncedDir);
        console.log(`  ℹ 检测到原目录「镜集桌面版」正在运行中，已保留原目录及数据，并同步输出解压版至：${syncedDir}`);
      } else {
        throw err;
      }
    }

    const exeMb = (fs.statSync(stageTauriExe).size / (1024 * 1024)).toFixed(2);
    const coreMb = (fs.statSync(stageCoreExe).size / (1024 * 1024)).toFixed(2);
    console.log("\n✓ 镜集桌面版打包完成！");
    console.log(`  发布目录      : ${syncedDir}`);
    console.log(`  桌面主程序    : 镜集.exe (${exeMb} MB, sha256=${sha256Short(stageTauriExe)}...)`);
    console.log(`  桌面核心引擎  : jingji-core.exe (${coreMb} MB, sha256=${sha256Short(stageCoreExe)}...)`);
    if (!skipZip && fs.existsSync(ZIP_PATH)) {
      const zipMb = (fs.statSync(ZIP_PATH).size / (1024 * 1024)).toFixed(2);
      console.log(`  分发压缩包    : ${ZIP_PATH} (${zipMb} MB)`);
    }
  } finally {
    fs.rmSync(stageRoot, { recursive: true, force: true });
  }
}

main();
