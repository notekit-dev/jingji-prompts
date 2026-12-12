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

const authOrigin = getArg("--auth-origin", "https://jingji.creatplane.cn").trim().replace(/\/+$/, "");
const officialSite = getArg("--official-site", authOrigin).trim().replace(/\/+$/, "");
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
    "镜集桌面版 · 本地私有提示词设定工作台（使用说明）",
    "================================================================",
    "",
    "一、首次启动",
    "1. 请先将压缩包完整解压到任意本地目录（例如 D:\\镜集桌面版\\），切勿在压缩软件内直接双击运行。",
    "2. 双击文件夹内的「镜集.exe」即可启动独立桌面窗口（无需安装 Node.js，无黑框命令行）。",
    "   请确认压缩包来自你信任的发布者。",
    "3. 在登录界面输入您的官网邮箱，点击获取 6 位验证码完成登录：",
    `   - 官网地址：${officialSite}`,
    "   - 首次验证成功后自动创建账号。更换电脑时使用同一邮箱登录。",
    "   - 同一邮箱最多同时保持 2 台设备在线（官网与桌面端共享同一账号）。",
    "",
    "二、数据存储与内置资产说明",
    "- 本软件为您的「本地私有设定库与 AI 批量生图工作台」。",
    "- 您新建/导入的私有设定词条、本地图片、生成记录、自定义大师配方、配件词库以及您填写的个人 API Key（Yir.ai / RunningHub）均 100% 保存在程序同级 data\\ 文件夹内，绝不上传至服务器。",
    "- 如需浏览持续更新的官方设定库，点击左侧栏底部「官网官方设定库 ↗」即可在浏览器中直达官网。",
    "- 偶发无网环境下支持最长 72 小时离线宽限期，本地私库照常可用；恢复联网后自动续期。",
    "",
    "三、AI Agent 与命令行调用（双专用技能 · 进阶功能）",
    "- 本软件内置命令行入口「jingji.cmd」（复用 jingji-core.exe，无需安装 Node.js，自动发现运行中的镜集端口），并在 agent-skills\\ 目录内提供 2 个面向桌面用户的独立 AI 技能：",
    "  1. agent-skills\\jingji-studio\\SKILL.md —— 日常创作与生图（检索私库、切换 12+5 多视图版面、套大师配方拼词/AI 润色、调用本机 API Key 批量生图落盘）。",
    "  2. agent-skills\\jingji-curator\\SKILL.md —— 素材学习与养库（把本机 TXT / Markdown / 参考图文文件夹交给 AI，自动清洗、去重、录入设定卡、拆解 8/7 栏配件词库，并去 IP 提炼大师风格配方）。",
    "- 详细安装与对话示例见：agent-skills\\使用说明.txt（支持 Claude Code、Cursor、Codex、OpenClaw、Antigravity）。",
    "- 使用前需先打开「镜集.exe」完成官网邮箱登录；命令行仅限访问本机回环服务，绝不读取明文 API Key。",
    "- 快速测试：在软件目录打开终端运行 `jingji.cmd status --json` 或 `jingji.cmd --help`。",
    "",
    "四、日后升级如何保留数据",
    "- 升级新版桌面端时，只需保留原来的 data\\ 文件夹，覆盖替换「镜集.exe」、「jingji-core.exe」、「jingji.cmd」和「agent-skills\\」即可无损继承全部本地数据与配置。",
    "",
    "五、联系与账号注销",
    "- 如遇登录或账号注销问题，请联系所用登录网站的管理员。",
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
    "   适用：让 AI 帮你在本机私库里搜设定、无损切换 12+5 套多视图版面、导出高清参考图、",
    "         套用大师风格配方拼词或 AI 润色，并直接调用你本机配置的 API Key 批量生图落盘。",
    "",
    "2. jingji-curator\\SKILL.md  —— 【素材学习与养库技能】",
    "   适用：把你本地收集的 TXT / Markdown 提示词文档、参考图文文件夹或爆款画风笔记交给 AI，",
    "         自动清洗杂质、去重、直接录入本地设定库、拆解可复用 8/7 栏配件词库，",
    "         并剥离第三方 IP 提炼为可直接套用的「大师风格配方」。",
    "",
    "----------------------------------------------------------------",
    "一、1 分钟安装方法（通用所有主流 AI Agent）",
    "----------------------------------------------------------------",
    "1. 先打开上级目录的「镜集.exe」并保持官网邮箱登录状态（无需记住端口，命令自动识别）。",
    "2. 将本目录下的两个文件夹「jingji-studio」和「jingji-curator」直接复制到你所用工具的技能目录：",
    "   - Claude Code ：~/.claude/skills/ （或当前项目的 .claude/skills/）",
    "   - Codex       ：~/.codex/skills/  （或当前项目的 .codex/skills/）",
    "   - Cursor      ：当前项目的 .cursor/skills/ （或直接 @ 引用 SKILL.md）",
    "   - Antigravity ：~/.gemini/antigravity/skills/ （或项目 .agents/skills/）",
    "   - OpenClaw 等 ：放入对应 skills 目录，或直接在对话开头让它阅读对应的 SKILL.md",
    "3. 建议在软件目录（含 jingji.cmd 的目录）下打开终端/工作区，或直接告诉 AI「镜集目录在 D:\\镜集桌面版」。",
    "",
    "----------------------------------------------------------------",
    "二、可以直接复制给 AI 的对话示例",
    "----------------------------------------------------------------",
    "【示例 1 · 查库与换版面生图（自动触发 jingji-studio）】",
    "  「帮我调用镜集在私库里找一条古风仙侠女剑修参考，切换成七视图版面，套用青瓷类大师配方，",
    "   用 GPT-2 生成 2 张 2K 成品图存到 ./outputs，满意后顺手上架到本地设定库。」",
    "",
    "【示例 2 · 喂素材文件夹自动养库学习（自动触发 jingji-curator）】",
    "  「我把 ./灵感素材 这个文件夹里的文字和参考图交给你，帮我清洗去重后按镜集规则分类入库：",
    "   完整角色直接录入设定库、精致的穿搭与发型顺手拆进配件词库、高质感画风去 IP 后提炼成大师配方，",
    "   最后给我一张入库清单。」",
    "",
    "----------------------------------------------------------------",
    "三、安全说明",
    "----------------------------------------------------------------",
    "- 全部命令通过本机 jingji.cmd 仅连接本机回环地址（127.0.0.1），绝不访问公网或泄露明文 API Key。",
    "- 桌面端退出登录或被官网停用时，所有 CLI 调用自动拦截（AUTH_REQUIRED）。",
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
      `--auth-origin=${authOrigin}`,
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
    console.log(`  锁定官网鉴权  : ${authOrigin}`);
    if (!skipZip && fs.existsSync(ZIP_PATH)) {
      const zipMb = (fs.statSync(ZIP_PATH).size / (1024 * 1024)).toFixed(2);
      console.log(`  分发压缩包    : ${ZIP_PATH} (${zipMb} MB)`);
    }
  } finally {
    fs.rmSync(stageRoot, { recursive: true, force: true });
  }
}

main();
