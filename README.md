<div align="center">

# 镜集 · JingJi Prompts

**运行期零第三方依赖的本地 AI 角色 / 怪物 / 场景 / 道具四主体提示词设定库与多视图工作台**

*Zero-Dependency Local-First AI Prompt Asset Vault & Multiview Design Studio*

![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22.13%20%7C%2024%20LTS-111111?style=flat-square)
![Dependencies](https://img.shields.io/badge/Runtime%20Deps-0-111111?style=flat-square)
![Database](https://img.shields.io/badge/Storage-node%3Asqlite%20(Built--in)-111111?style=flat-square)
![License](https://img.shields.io/badge/License-MIT-111111?style=flat-square)

[下载 Windows 版](https://github.com/notekit-dev/jingji-prompts/releases/latest) · [观看操作演示](https://jingji.creatplane.cn/assets/online/jingji-demo.mp4) · [使用教程](docs/01-先看使用教程.md) · [从源码启动](#启动本地工作台) · [镜集官网](https://jingji.creatplane.cn)

</div>

---

第一次使用镜集，可以下载 Windows 程序包 `jingji-windows-x64.zip`，完整解压，双击 **镜集.exe**。输入邮箱和 6 位验证码即可登录。浏览示例、拼词和复制提示词都可以直接用。调用 AI 服务时，再填写自己的 API Key。

[![镜集工作台操作演示，点击观看](public/assets/online/jingji-demo-poster.webp)](https://jingji.creatplane.cn/assets/online/jingji-demo.mp4)

视频约 1 分 21 秒，演示如何选多视图版式、锁定发型与服装、复制提示词，以及从成图提取配件和风格配方。画面录自早期版本，当前界面的操作步骤见[使用教程](docs/01-先看使用教程.md)。

---

## 界面预览

<table>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/01-catalog-gallery.webp" alt="设定库画册视图" />
      <p align="center"><sub><b>设定库画册视图</b> · 16:9 大图优先、多维联动筛选与多选 ZIP 导出</sub></p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/02-entry-detail-modal.webp" alt="宽幅双栏展板详情" />
      <p align="center"><sub><b>双栏展板详情</b> · 无损多视图/36 情绪切换、页内全屏缩放鸟瞰图</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/03-prompt-studio.webp" alt="提示词工作台 01-06 流程" />
      <p align="center"><sub><b>提示词工作台（01–06）</b> · 25 套版式、大师配方、纸娃娃槽位与三模式出方案</sub></p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/04-dark-mode-parts.webp" alt="深色主题与按来源卡分组配件库" />
      <p align="center"><sub><b>深色主题 · 配件词库</b> · 按来源设定卡分组溯源、原地编辑不断焦点</sub></p>
    </td>
  </tr>
</table>

---

## 核心功能一览

- **四主体设定资产库**：覆盖 **角色 / 怪物异兽 / 场景 / 道具 / 短片样式 / 音色**，内置双规格 WebP 媒体管理（列表轻量缩略图 + 详情高清原图）、页内全屏缩放查看器（鼠标指针锚点缩放 10%–800%、拖拽平移与可交互鸟瞰图）、一键多选打包标准 UTF-8 ZIP（含提示词清单 + 离线 HTML 图文预览 + 编号原图）。
- **提示词工作台（`01–06` 渐进式分区流程）**：
  - `01` **版面与定位**：内置 **25 套四主体多视图与主图版式**（角色 `R01–R12` / 怪物 `M01–M05` / 场景 `S01–S04` / 道具 `P01–P04`），切换版面自动剥离冲突前缀与底色，单选直切题材 / 性别 / 年龄 / 画风。
  - `02` **风格选定**：支持大师风格配方多套组合与画风强隔离，配置文本模型后解锁「`✨ AI 转画风`」跨画风转译与写实材质合规核查；底色、40 项工艺词、意象与色盘收纳在可折叠微调区。
  - `03` **造型与服装控制（独立可折叠纸娃娃器）**：角色 8 栏 / 怪物 7 栏 / 场景 6 栏 / 道具 6 栏槽位，支持单槽锁定、多选叠加与来源图溯源；收起态直接展示可一键解锁的锁定芯片，并对免费拼词、AI 直出与合集企划全局生效。
  - `04` **表情与情绪（角色专属）**：36 种行内可视化表情卡片（`E00–E36`）与批量自动轮换，详情页与生成记录页均可无损切情绪。
  - `05` **三模式方案生成**：支持 **`🎲 免费本地拼词`**（0 额度离线秒拼）、**`✨ AI 灵感直出`**（跨轮防重发散）与 **`📋 系列合集企划 (8–20 套)`**（内置 LLM 赛道分层、色环去重与批量扩写）。
  - `06` **候选精修与批量生图队列**：支持原地改名、精修、多图并发生成与 3×3 九宫格任务进度追踪。
- **纯 AI 拆解与五步视觉蒸馏**：一键从成品设定卡或生成结果拆解通用配件入库（支持按来源设定卡分组管理），或通过五步蒸馏流程（接入视觉模型时自动视觉校色与材质核验）去 IP 提炼可复用的「大师美学配方」。
- **内置本地 CLI 与 AI Agent 技能**：通过 `node server/cli.mjs` 自动发现本机回环服务端口，配合 `skills/jingji-studio` 与 `skills/jingji-curator` 技能文件，支持外部 AI Agent 自动化查库、拼词、批量出图与素材归档。

---

## 工程与架构亮点

```mermaid
flowchart LR
  subgraph UI["原生 ES Module 前端 (零框架零构建)"]
    SHARED["public/shared/<br/>continuity.js + theme + i18n + api-client"]
    STUDIO["public/main.js + studio-logic.js<br/>01-06 工作台 + Keyed DOM 局部复用"]
    VIEWER["public/image-viewer.js<br/>页内全屏锚点缩放 + 鸟瞰图"]
    DATA["public/data/<br/>25 版式 + 36 情绪 + 审美风味 + 配件池"]
  end

  subgraph Core["零第三方运行期依赖后端 (Node.js >= 22.13)"]
    HTTP["server/app.mjs<br/>原生 HTTP 静态资源 + REST API"]
    DB["server/db.mjs<br/>node:sqlite 本地数据层"]
    MEDIA["server/media.mjs<br/>SHA-256 去重 + 双规格媒体"]
    AI["server/ai.mjs<br/>多模型网关编排 + 合集企划 + 视觉蒸馏"]
    ZIP["server/zip-writer.mjs<br/>纯手工 UTF-8 ZIP 打包器"]
    CLI["server/cli-core.mjs<br/>回环安全 CLI + runtime.json 自动发现"]
  end

  UI <--> HTTP
  HTTP --> DB
  HTTP --> MEDIA
  HTTP --> AI
  HTTP --> ZIP
  CLI <--> HTTP
  DB --> SQLITE[("data/jingji.sqlite<br/>AES-256-GCM 密钥库")]
  MEDIA --> DISK[("data/media/<br/>原图 + 缩略图")]
```

| 维度 | 实现亮点 |
| :--- | :--- |
| **零运行期第三方依赖** | 彻底不依赖 `node_modules`，直接基于 Node.js 22+/24 内置 `node:sqlite`、`node:crypto`、`node:http`、`node:zlib` 实现 SQLite 存储、AES-256-GCM API Key 本地加密库、标准 UTF-8 ZIP 打包器与异步任务队列。 |
| **全局界面连续性引擎** | `public/shared/continuity.js` 结合 keyed DOM 局部协调，保证筛选、折叠、输入、轮询、批量勾选等高频状态变更不触发整根重建；完整保持滚动位置、输入焦点选区与 IME 输入法组合态，所有异步加载绑定 epoch 防迟到响应覆盖。 |
| **AI 工程化与质量护栏** | 支持自由接入图像网关与 OpenAI 兼容文本模型，内置写实材质防串味规则纠偏、跨画风配方转译、五步视觉校色蒸馏、草稿配方样图验真上架门禁与合集企划色环去重。 |
| **零依赖自动化测试体系** | 不依赖 Jest / Playwright，直接使用 `node:test` + 原生 WebSocket 驱动无头 **Chrome DevTools Protocol (CDP)** 完成端到端后端接口、CLI 安全边界、ZIP 完整性与 `1280×790` / `720×520` 双视口 UI 连续性回归。 |

---

## 30 秒快速启动

### 环境要求
- **Node.js `>= 22.13.0`**（推荐 **Node.js 24 LTS**，内置 `node:sqlite` 与原生 `WebSocket`）
- **零 `npm install` 步骤**，无需配置外部数据库

### 启动本地工作台

```bash
git clone https://github.com/notekit-dev/jingji-prompts.git
cd jingji-prompts
npm start
```

打开浏览器访问 `http://127.0.0.1:8787` 即可使用（Windows 也可直接双击根目录 `一键启动.bat`）。  
首次启动会自动在 `./data/` 初始化 SQLite 数据库与覆盖四主体的示例设定卡。  
浏览、换版面、免费本地拼词、收藏与 ZIP 导出 **100% 离线可用**；如需使用 AI 起草、系列合集企划、拆部件、提炼配方或直接生图，在左侧栏「站点 AI 设置」填入兼容的网关 API Key 即可（保存后以本机随机密钥 AES-256-GCM 加密落盘）。

如需自定义端口或数据目录：

```bash
node server/index.mjs --port=8899 --data-dir=./my-data --open
```

---

## 自建网站与邮箱登录

1. 复制 `.env.example` 为 `.env`。填写 `SITE_URL`、`SUPPORT_EMAIL` 和自己的 `ADMIN_EMAILS`。
2. 配置 `RESEND_API_KEY` 和已验证的 `RESEND_FROM`，或填写 SMTP 配置。生产站点使用 HTTPS 反向代理，设置 `COOKIE_SECURE=1`、`DEV_LOG_OTP=0`。
3. 运行 `npm run start:online`。访客可浏览站点公开的设定。任何人首次通过 6 位邮箱验证码验证后即可成为普通成员，收藏和访问完整库。普通成员使用站点 AI 服务的权限由服务端控制。

源码联调时，可以在另一个终端启动桌面模式。两个服务使用不同的端口和数据目录。

```bash
npm run start:desktop -- --port=8788 --data-dir=./data-desktop --auth-origin=http://127.0.0.1:8787
```

## Windows 桌面发行包

官方发行包使用 [镜集官网](https://jingji.creatplane.cn) 的邮箱登录服务。

下载 Releases 中的 **jingji-windows-x64.zip**，完整解压后双击 **镜集.exe**。首次使用需要联网，通过打包时指定网站的邮箱验证码登录。验证后可离线使用最多 72 小时，超过宽限期需联网重新验证。普通用户无需安装 Node.js 和 Rust。

自行打包需要 Windows x64、Node.js 24、Rust stable 的 MSVC x64 工具链、Visual Studio C++ 构建工具及 Windows SDK。运行桌面窗口需要 WebView2 Runtime。在项目根目录运行下列命令，将域名换成自己的登录网站。

```powershell
npm ci --prefix tools/desktop-builder
npm run build:desktop -- --auth-origin=https://prompts.example.org
```

发行文件位于 `dist/desktop-release/镜集桌面版-win-x64.zip`。构建脚本只打包程序、内置界面资源、CLI、Agent 技能和许可文件。登录网站的数据库、发信配置和用户工作台数据独立存放。发布时可将 ZIP 附在对应源码版本的 Release 下。

## 素材下载与导入

当前公开发行版提供 Windows 程序和内置示例。1,837 条设定的独立素材包及预装完整版正在复核公开分发授权，暂未上架。

| 手上的文件 | 用法 |
| --- | --- |
| GitHub Release 里的 `jingji-windows-x64.zip` | 完整解压，双击 `镜集.exe`，输入邮箱验证码登录。 |
| 已取得独立素材包 | 关闭镜集，把解压出来的素材包文件夹放在桌面版文件夹旁边，双击「合并导入到镜集桌面版.bat」。重复导入会跳过已有设定。 |
| 源码工作台和独立素材包 | 关闭工作台，在源码根目录运行 `npm run import:catalog -- "解压出来的素材包文件夹路径"`。 |

发布者在 Windows 上可使用已整理的本地库生成独立素材 ZIP 和预装桌面 ZIP。先运行上面的桌面构建命令，再执行下列命令。转换图片时需要 FFmpeg。

```powershell
npm run build:catalog-pack -- --source-data="D:/镜集素材库/data" --desktop-zip="dist/desktop-release/镜集桌面版-win-x64.zip"
```

软件源码采用 MIT 许可。素材包暂按禁止转售处理，详见[素材包使用条款](docs/素材包使用条款.txt)。

## 本地 CLI 与 AI Agent 技能

服务启动后会在系统临时目录写入回环发现文件 `runtime.json`，可直接在终端或 AI Agent（Claude Code / Cursor / Codex / Antigravity）中调用：

```bash
node server/cli.mjs status --json
node server/cli.mjs search "仙侠" --json
node server/cli.mjs show seed_char_jianzong --layout character-seven --json
node server/cli.mjs compose --subject character --layout character-sheet --count 4 --json
```

配套技能文件位于 `skills/`：
- `skills/jingji-studio/SKILL.md`：查库、无损换版面/情绪、套大师配方拼词与批量出图入库
- `skills/jingji-curator/SKILL.md`：清洗外部图文/TXT 目录、去重入库、拆配件与提炼大师配方
- `skills/jingji-misty-bjd/SKILL.md`：雾瓷伪 BJD 风格提示词专精示例技能

---

## 运行自动化测试

```bash
npm test
```

- `tests/backend.test.mjs`：覆盖 SQLite 设定库 CRUD、multipart 传图、双规格媒体、AI 网关/合规纠偏/视觉提炼/合集企划、36 情绪、样图门禁、UTF-8 ZIP 打包与 CLI 回环安全边界。
- `tests/browser-ui.test.mjs`：自动发现本机 Chrome / Edge（支持通过 `CHROME_BIN` 指定），以无头 CDP 在 `1280×790` 与 `720×520` 双视口验证核心工作流与 DOM 连续性。

---

## 目录结构

```text
.
├── server/                 # Node.js 零依赖后端（HTTP / node:sqlite / AI / Media / ZIP / CLI）
├── public/                 # 原生 ES Module 前端、四主体版式/情绪数据与 shared 连续性引擎
├── skills/                 # 配套 AI Agent 技能文档（Studio / Curator / BJD 专精）
├── tests/                  # 后端 + 无头 CDP 浏览器端到端自动化测试套件
├── docs/                   # 本地使用指南与界面截图
├── .env.example            # 可选环境变量配置模板
└── 一键启动.bat            # Windows 一键启动脚本
```

---

## 开源协议

项目源码基于 [MIT License](LICENSE) 开源。
